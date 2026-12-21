import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import type { ObjectId } from 'mongodb';
import { getDb } from '../utils/db.js';
import { emailReady, sendEmail } from '../utils/mailer.js';
import { serializeStore } from '../utils/storeHosts.js';
import { MIN_PASSWORD, setAuthCookie, signToken } from './authController.js';

// Forgotten passwords: an emailed link, good for one hour and one use. Only a
// hash of its secret is stored, so a copy of the database can't open accounts.

const LINK_MINUTES = 60;
const WAIT_BETWEEN_MS = 60 * 1000;
const MAX_LIVE_LINKS = 5;

interface PasswordReset {
  tokenHash: string;
  userId: ObjectId;
  createdAt: Date;
  expiresAt: Date;
}

const resets = () => getDb().collection<PasswordReset>('password_resets');
const hashOf = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
const adminUrl = () => (process.env.FRONTEND_URL || process.env.PUBLIC_APP_URL || 'http://localhost:3100').replace(/\/+$/, '');

async function sendResetLink(email: string) {
  const user = await getDb().collection('users').findOne({ email });
  if (!user) return;

  // Keeps someone else from filling a merchant's inbox.
  const recent = await resets().find({ userId: user._id, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).toArray();
  if (recent.length >= MAX_LIVE_LINKS || (recent[0] && Date.now() - recent[0].createdAt.getTime() < WAIT_BETWEEN_MS)) return;

  const token = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const tokenHash = hashOf(token);
  await resets().insertOne({ tokenHash, userId: user._id, createdAt: now, expiresAt: new Date(now.getTime() + LINK_MINUTES * 60_000) });
  try {
    await sendEmail({
      to: user.email,
      subject: 'Reset your zetsite password',
      heading: 'Reset your password',
      lines: ['Press the button to choose a new password for your zetsite store.', 'The link works once, for one hour.'],
      // After the #, so the secret never reaches server logs or other sites.
      button: { label: 'Choose a new password', url: `${adminUrl()}/reset-password#${token}` },
      footer: 'If you didn’t ask for this, ignore this email. Your password stays the same.',
    });
  } catch (error) {
    // Nothing arrived, so let them ask again straight away.
    await resets().deleteOne({ tokenHash });
    throw error;
  }
}

export async function forgotPassword(req: Request, res: Response) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ success: false, message: 'Enter the email you signed up with' });
    return;
  }
  if (!emailReady()) {
    console.error('Password reset asked for, but RESEND_API_KEY is not set, so no email can be sent.');
    res.status(503).json({ success: false, message: 'We can’t send emails right now. Please contact zetsite support.' });
    return;
  }
  // Answers before looking anything up, and always the same way, so neither
  // the reply nor its timing tells a stranger who has an account.
  res.json({ success: true });
  sendResetLink(email).catch((error) => console.error('Could not send a password reset email:', (error as Error).message));
}

const findReset = (token: unknown) =>
  typeof token === 'string' && token.length < 200 ? resets().findOne({ tokenHash: hashOf(token), expiresAt: { $gt: new Date() } }) : null;

const EXPIRED = { success: false, expired: true, message: 'This link has expired or was already used. Ask for a new one.' };

/** Lets the page say that a link has expired before anyone types a password. */
export async function checkReset(req: Request, res: Response) {
  if (!(await findReset(req.body?.token))) {
    res.status(410).json(EXPIRED);
    return;
  }
  res.json({ success: true });
}

export async function resetPassword(req: Request, res: Response) {
  const { token, password } = req.body ?? {};
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    res.status(400).json({ success: false, message: `Password must be at least ${MIN_PASSWORD} characters` });
    return;
  }
  const reset = await findReset(token);
  if (!reset) {
    res.status(410).json(EXPIRED);
    return;
  }
  const hashed = await bcrypt.hash(password, 10);
  // Deleting claims the link, so two requests at once can't both use it.
  const claimed = await resets().deleteOne({ _id: reset._id });
  if (!claimed.deletedCount) {
    res.status(410).json(EXPIRED);
    return;
  }

  const db = getDb();
  const user = await db
    .collection('users')
    // Logins from before this moment stop working (see both requireAuth middlewares).
    .findOneAndUpdate({ _id: reset.userId }, { $set: { password: hashed, passwordChangedAt: new Date() } }, { returnDocument: 'after' });
  if (!user) {
    res.status(410).json(EXPIRED);
    return;
  }
  await resets().deleteMany({ userId: user._id });

  const store = await db.collection('stores').findOne({ _id: user.storeId });
  setAuthCookie(res, signToken(user._id.toString(), user.email, user.storeId?.toString() ?? ''));
  res.json({ success: true, user: { id: user._id.toString(), email: user.email, store: store ? serializeStore(store) : null } });

  sendEmail({
    to: user.email,
    subject: 'Your zetsite password was changed',
    heading: 'Your password was changed',
    lines: ['You can log in with your new password. Every other device has been logged out.'],
    button: { label: 'Open zetsite', url: adminUrl() },
    footer: 'If this wasn’t you, use “Forgot password?” on the login page now to take your account back.',
  }).catch((error) => console.error('Could not send a password changed email:', (error as Error).message));
}
