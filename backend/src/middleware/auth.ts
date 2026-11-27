import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AuthPayload {
  sub: string;
  email: string;
  role: 'admin' | 'editor' | 'viewer';
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Authentication required' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const payload = jwt.verify(token, env.jwtAccessSecret) as AuthPayload;
    req.auth = payload;
    next();
  } catch {
    res.status(401).json({ message: 'Session expired or invalid token' });
  }
}

export function requireRole(...roles: Array<'admin' | 'editor' | 'viewer'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ message: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.auth.role)) {
      res.status(403).json({ message: 'You do not have permission for this action' });
      return;
    }
    next();
  };
}

export function requireAgentKey(req: Request, res: Response, next: NextFunction): void {
  const key = req.headers['x-agent-key'];
  if (typeof key !== 'string' || key !== env.agentApiKey) {
    res.status(401).json({ message: 'Invalid monitoring agent API key' });
    return;
  }
  next();
}
