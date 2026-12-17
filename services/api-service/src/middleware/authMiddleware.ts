import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import { env } from '@zetsite/config/validateEnv';
import { getDb } from '../utils/db.js';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    storeId: string;
  };
}

// A password reset logs out every other device, so each login is checked
// against the last reset. Remembered briefly to keep requests fast.
const REMEMBER_MS = 15_000;
const resets = new Map<string, { changedAt: number; until: number }>();

async function passwordChangedAt(userId: string): Promise<number> {
  const known = resets.get(userId);
  if (known && known.until > Date.now()) return known.changedAt;
  const user = await getDb()
    .collection('users')
    .findOne({ _id: new ObjectId(userId) }, { projection: { passwordChangedAt: 1 } });
  const changedAt = user?.passwordChangedAt ? Math.floor(user.passwordChangedAt.getTime() / 1000) : 0;
  if (resets.size > 5000) resets.clear();
  resets.set(userId, { changedAt, until: Date.now() + REMEMBER_MS });
  return changedAt;
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    let token = req.cookies?.token;

    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      res.status(401).json({ success: false, message: 'Unauthorized: No token provided' });
      return;
    }

    const payload = jwt.verify(token, env.JWT_SECRET) as {
      id: string;
      email: string;
      storeId?: string;
      iat: number;
    };

    if (!payload.storeId) {
      res.status(401).json({ success: false, message: 'Unauthorized: No store on account' });
      return;
    }

    if (payload.iat < (await passwordChangedAt(payload.id))) {
      res.status(401).json({ success: false, message: 'Your password was changed. Log in again.' });
      return;
    }

    req.user = { id: payload.id, email: payload.email, storeId: payload.storeId };
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Unauthorized: Invalid token' });
  }
}
