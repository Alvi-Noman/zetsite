import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../utils/db.js';
import { emailReady, sendEmail } from '../utils/mailer.js';
import { serializeStore } from '../utils/storeHosts.js';
import { claimCode, CODE_MINUTES, EMAIL_PATTERN, issueCode, WAIT_BETWEEN_S } from '../utils/emailCodes.js';
import { MIN_PASSWORD, setAuthCookie, signToken } from './authController.js';

// Forgotten passwords: a 6-digit code is emailed (see utils/emailCodes.ts),
// and typing it back with a new password sets it and signs the merchant in.

const adminUrl = () => (process.env.FRONTEND_URL || process.env.PUBLIC_APP_URL || 'http://localhost:3100').replace(/\/+$/, '');
const emailOf = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

async function sendResetCode(email: string) {
  const user = await getDb().collection('users').findOne({ email });
  if (!user) return;
  const issued = await issueCode('reset', email);
  // Too soon or too many: nothing is sent, and the reply doesn't say so.
  if (!('code' in issued)) return;
  try {
    await sendEmail({
      to: user.email,
      subject: `${issued.code} is your zetsite password reset code`,
      heading: 'Reset your password',
      lines: ['Enter this code on zetsite to choose a new password.'],
      code: issued.code,
      footer: `The code works for ${CODE_MINUTES} minutes. If you didn’t ask for this, ignore this email. Your password stays the same.`,
    });
  } catch (error) {
    await issued.discard();
    throw error;
  }
}

export async function forgotPassword(req: Request, res: Response) {
  const email = emailOf(req.body?.email);
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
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
  res.json({ success: true, resendIn: WAIT_BETWEEN_S, expiresInMinutes: CODE_MINUTES });
  sendResetCode(email).catch((error) => console.error('Could not send a password reset code:', (error as Error).message));
}

export async function resetPassword(req: Request, res: Response) {
  const { code, password } = req.body ?? {};
  const email = emailOf(req.body?.email);
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    res.status(400).json({ success: false, message: `Password must be at least ${MIN_PASSWORD} characters` });
    return;
  }
  const db = getDb();
  // No account means no code was sent, which reads the same as a wrong code.
  const exists = EMAIL_PATTERN.test(email) && (await db.collection('users').findOne({ email }, { projection: { _id: 1 } }));
  const problem = exists ? await claimCode('reset', email, code) : { status: 410, expired: true, message: 'This code has expired. Ask for a new one.' };
  if (problem) {
    res.status(problem.status).json({ success: false, expired: problem.expired, message: problem.message });
    return;
  }

  const hashed = await bcrypt.hash(password, 10);
  const user = await db
    .collection('users')
    // Logins from before this moment stop working (see both requireAuth middlewares).
    .findOneAndUpdate({ email }, { $set: { password: hashed, passwordChangedAt: new Date() } }, { returnDocument: 'after' });
  if (!user) {
    res.status(410).json({ success: false, expired: true, message: 'This code has expired. Ask for a new one.' });
    return;
  }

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
