import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '@zetsite/config/validateEnv';

// Email goes out through any provider's SMTP server (SMTP_* in .env).
// Without one, a development machine prints emails to the console instead.

let transport: Transporter | null = null;

export function emailReady(): boolean {
  return !!process.env.SMTP_HOST?.trim() || env.NODE_ENV !== 'production';
}

function getTransport(): Transporter {
  const port = Number(process.env.SMTP_PORT) || 587;
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST!.trim(),
    port,
    secure: port === 465,
    // Never hand over the password or a reset link unencrypted.
    requireTLS: port !== 465 && env.NODE_ENV === 'production',
    ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER.trim(), pass: process.env.SMTP_PASS ?? '' } } : {}),
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  return transport;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface Email {
  to: string;
  subject: string;
  heading: string;
  /** One paragraph each. */
  lines: string[];
  button?: { label: string; url: string };
  footer?: string;
}

// Email apps can't load our stylesheet, so this is the one place outside
// tokens.css with raw colours. They are the light store look plus our lime.
function html({ heading, lines, button, footer }: Email): string {
  const p = (text: string, style: string) => `<p style="margin:0 0 16px;${style}">${escapeHtml(text)}</p>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;background:#f4f4f2;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border:1px solid #e4e4e0;border-radius:12px"><tr><td style="padding:32px">
<p style="margin:0 0 28px;font-size:20px;font-weight:800;font-style:italic">zetsite</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25">${escapeHtml(heading)}</h1>
${lines.map((l) => p(l, 'font-size:16px;line-height:1.55;color:#333')).join('\n')}
${
  button
    ? `<p style="margin:28px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#c8ff2e;color:#0b0c0c;font-size:16px;font-weight:600;text-decoration:none;padding:14px 24px;border-radius:8px">${escapeHtml(button.label)}</a></p>
<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#666">If the button doesn’t work, open this link:<br><a href="${escapeHtml(button.url)}" style="color:#333;word-break:break-all">${escapeHtml(button.url)}</a></p>`
    : ''
}
${footer ? p(footer, 'margin-bottom:0;font-size:13px;line-height:1.5;color:#666') : ''}
</td></tr></table></td></tr></table></body></html>`;
}

const plain = ({ heading, lines, button, footer }: Email) =>
  [heading, ...lines, button ? `${button.label}: ${button.url}` : '', footer ?? ''].filter(Boolean).join('\n\n');

export async function sendEmail(email: Email): Promise<void> {
  if (!process.env.SMTP_HOST?.trim()) {
    if (env.NODE_ENV === 'production') throw new Error('SMTP_HOST is not set');
    console.log(`\n--- Email to ${email.to} (not sent: SMTP_HOST is not set) ---\nSubject: ${email.subject}\n\n${plain(email)}\n---\n`);
    return;
  }
  await getTransport().sendMail({
    from: process.env.MAIL_FROM?.trim() || `zetsite <${process.env.SMTP_USER}>`,
    to: email.to,
    subject: email.subject,
    text: plain(email),
    html: html(email),
  });
}
