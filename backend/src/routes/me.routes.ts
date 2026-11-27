import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { toAuthUser } from './auth.routes.js';

const router = Router();
router.use(requireAuth);

router.get('/profile', async (req: AuthenticatedRequest, res) => {
  const user = await User.findById(req.auth?.sub);
  if (!user) {
    res.status(404).json({ message: 'Profile not found' });
    return;
  }
  res.json({
    name: user.name,
    phone: user.phone,
    email: user.email,
    avatarUrl: user.avatarUrl,
  });
});

const profileSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().optional().default(''),
});

router.patch('/profile', async (req: AuthenticatedRequest, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ message: parsed.error.issues[0]?.message || 'Invalid profile data' });
    return;
  }

  const user = await User.findById(req.auth?.sub);
  if (!user) {
    res.status(404).json({ message: 'Profile not found' });
    return;
  }
  user.name = parsed.data.name.trim();
  user.phone = parsed.data.phone.trim();
  await user.save();
  res.json(toAuthUser(user));
});

router.post('/avatar', async (req: AuthenticatedRequest, res) => {
  const user = await User.findById(req.auth?.sub);
  if (!user) {
    res.status(404).json({ message: 'Profile not found' });
    return;
  }
  res.json(toAuthUser(user));
});

router.delete('/avatar', async (req: AuthenticatedRequest, res) => {
  const user = await User.findById(req.auth?.sub);
  if (!user) {
    res.status(404).json({ message: 'Profile not found' });
    return;
  }
  user.avatarUrl = null;
  await user.save();
  res.json(toAuthUser(user));
});

router.get('/preferences', async (req: AuthenticatedRequest, res) => {
  const user = await User.findById(req.auth?.sub);
  if (!user) {
    res.status(404).json({ message: 'User not found' });
    return;
  }
  res.json(user.preferences);
});

const preferencesSchema = z.object({
  timezone: z.string().optional(),
  emailNews: z.boolean().optional(),
  emailActivity: z.boolean().optional(),
  desktopAlerts: z.boolean().optional(),
});

router.patch('/preferences', async (req: AuthenticatedRequest, res) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ message: 'Invalid preferences' });
    return;
  }

  const user = await User.findById(req.auth?.sub);
  if (!user) {
    res.status(404).json({ message: 'User not found' });
    return;
  }

  user.preferences = { ...user.preferences, ...parsed.data };
  await user.save();
  res.json(user.preferences);
});

export default router;
