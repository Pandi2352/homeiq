import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { User, type UserDocument } from '../models/User.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please try again later.' },
});

const ROLE_PERMISSIONS: Record<string, string[]> = {
  admin: ['users.read', 'users.write', 'users.delete', 'settings.manage'],
  editor: ['users.read', 'users.write'],
  viewer: ['users.read'],
};

function toAuthUser(user: UserDocument) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl || undefined,
    permissions: ROLE_PERMISSIONS[user.role] || ROLE_PERMISSIONS.viewer,
  };
}

function issueTokens(user: UserDocument) {
  const payload = { sub: user._id.toString(), email: user.email, role: user.role };
  const accessToken = jwt.sign(payload, env.jwtAccessSecret, { expiresIn: '15m' });
  const refreshToken = jwt.sign(payload, env.jwtRefreshSecret, { expiresIn: '7d' });
  return { accessToken, refreshToken };
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie('homenet_refresh', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function sendZodErrors(res: Response, error: z.ZodError): void {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] || 'form');
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  res.status(422).json({ message: 'Please check the highlighted fields', fieldErrors });
}

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

router.post('/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodErrors(res, parsed.error);
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = await User.findOne({ email });
  if (!user) {
    res.status(401).json({ message: 'Email or password is incorrect' });
    return;
  }

  const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!ok) {
    res.status(401).json({ message: 'Email or password is incorrect' });
    return;
  }

  const { accessToken, refreshToken } = issueTokens(user);
  setRefreshCookie(res, refreshToken);
  res.json({ accessToken });
});

const registerSchema = z.object({
  name: z.string().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

router.post('/register', authLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodErrors(res, parsed.error);
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    res.status(409).json({
      message: 'An account with this email already exists',
      fieldErrors: { email: 'Email is already registered' },
    });
    return;
  }

  const totalUsers = await User.countDocuments();
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = await User.create({
    name: parsed.data.name.trim(),
    email,
    passwordHash,
    role: totalUsers === 0 ? 'admin' : 'viewer',
  });

  const { refreshToken } = issueTokens(user);
  setRefreshCookie(res, refreshToken);
  res.status(201).json({ verificationRequired: false });
});

router.post('/refresh', async (req, res) => {
  const token = req.cookies?.homenet_refresh as string | undefined;
  if (!token) {
    res.status(401).json({ message: 'No active session' });
    return;
  }

  try {
    const payload = jwt.verify(token, env.jwtRefreshSecret) as { sub: string };
    const user = await User.findById(payload.sub);
    if (!user) {
      res.status(401).json({ message: 'Session no longer valid' });
      return;
    }
    const next = issueTokens(user);
    setRefreshCookie(res, next.refreshToken);
    res.json({ accessToken: next.accessToken });
  } catch {
    res.status(401).json({ message: 'Refresh token expired' });
  }
});

router.post('/logout', (_req, res) => {
  res.clearCookie('homenet_refresh', { path: '/api/auth' });
  res.status(204).end();
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = await User.findById(req.auth?.sub);
  if (!user) {
    res.status(401).json({ message: 'User not found' });
    return;
  }
  res.json(toAuthUser(user));
});

router.post('/verify-email', (_req, res) => {
  res.json({ verified: true });
});

router.post('/resend-code', (_req, res) => {
  res.json({ sent: true });
});

router.post('/forgot-password', authLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
  if (email) {
    const user = await User.findOne({ email });
    if (user) {
      const token = crypto.randomBytes(24).toString('hex');
      user.resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');
      user.resetTokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();
    }
  }
  res.json({ message: 'If that email exists, a reset link has been prepared.' });
});

const resetSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

router.post('/reset-password', authLimiter, async (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodErrors(res, parsed.error);
    return;
  }

  const hash = crypto.createHash('sha256').update(parsed.data.token).digest('hex');
  const user = await User.findOne({
    resetTokenHash: hash,
    resetTokenExpiresAt: { $gt: new Date() },
  });
  if (!user) {
    res.status(400).json({ message: 'Reset link is invalid or has expired' });
    return;
  }

  user.passwordHash = await bcrypt.hash(parsed.data.password, 10);
  user.resetTokenHash = null;
  user.resetTokenExpiresAt = null;
  await user.save();
  res.status(204).end();
});

const changePasswordSchema = z.object({
  current: z.string().min(1, 'Enter your current password'),
  password: z.string().min(8, 'New password must be at least 8 characters'),
});

router.post('/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodErrors(res, parsed.error);
    return;
  }

  const user = await User.findById(req.auth?.sub);
  if (!user) {
    res.status(401).json({ message: 'User not found' });
    return;
  }

  const ok = await bcrypt.compare(parsed.data.current, user.passwordHash);
  if (!ok) {
    res.status(422).json({
      message: 'Current password is incorrect',
      fieldErrors: { current: 'Current password is incorrect' },
    });
    return;
  }

  user.passwordHash = await bcrypt.hash(parsed.data.password, 10);
  await user.save();
  res.status(204).end();
});

export { toAuthUser };
export default router;
