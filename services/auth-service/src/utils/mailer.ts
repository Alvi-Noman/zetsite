import { Resend } from 'resend';
import { env } from '@zetsite/config/validateEnv';

// Email goes out through Resend (RESEND_API_KEY and EMAIL_FROM in .env), the
// same account ZetSales sends from. Without a key, a development machine
// prints emails to the console instead.

let client: Resend | null = null;

const apiKey = () => process.env.RESEND_API_KEY?.trim() ?? '';

export function emailReady(): boolean {
  return !!apiKey() || env.NODE_ENV !== 'production';
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface Email {
  to: string;
  subject: string;
  heading: string;
  /** One paragraph each. */
  lines: string[];
  button?: { label: string; url: string };
  /** A one-time code, shown large under the lines. */
  code?: string;
  footer?: string;
}

// Email apps can't load our stylesheet, so this is the one place outside
// tokens.css with raw colours. They are the light store look plus our lime.
function html({ heading, lines, button, code, footer }: Email): string {
  const p = (text: string, style: string) => `<p style="margin:0 0 16px;${style}">${escapeHtml(text)}</p>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;background:#f4f4f2;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border:1px solid #e4e4e0;border-radius:12px"><tr><td style="padding:32px">
<p style="margin:0 0 28px;font-size:20px;font-weight:800;font-style:italic">zetsite</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25">${escapeHtml(heading)}</h1>
${lines.map((l) => p(l, 'font-size:16px;line-height:1.55;color:#333')).join('\n')}
${code ? `<p style="margin:8px 0 28px;font-size:36px;font-weight:700;letter-spacing:8px;font-family:ui-monospace,Menlo,Consolas,monospace">${escapeHtml(code)}</p>` : ''}
${
  button
    ? `<p style="margin:28px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#c8ff2e;color:#0b0c0c;font-size:16px;font-weight:600;text-decoration:none;padding:14px 24px;border-radius:8px">${escapeHtml(button.label)}</a></p>
<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#666">If the button doesn’t work, open this link:<br><a href="${escapeHtml(button.url)}" style="color:#333;word-break:break-all">${escapeHtml(button.url)}</a></p>`
    : ''
}
${footer ? p(footer, 'margin-bottom:0;font-size:13px;line-height:1.5;color:#666') : ''}
</td></tr></table></td></tr></table></body></html>`;
}

const plain = ({ heading, lines, button, code, footer }: Email) =>
  [heading, ...lines, code ?? '', button ? `${button.label}: ${button.url}` : '', footer ?? ''].filter(Boolean).join('\n\n');

export async function sendEmail(email: Email): Promise<void> {
  if (!apiKey()) {
    if (env.NODE_ENV === 'production') throw new Error('RESEND_API_KEY is not set');
    console.log(`\n--- Email to ${email.to} (not sent: RESEND_API_KEY is not set) ---\nSubject: ${email.subject}\n\n${plain(email)}\n---\n`);
    return;
  }
  client ??= new Resend(apiKey());
  const { error } = await client.emails.send({
    // Must be an address on a domain verified in Resend.
    from: process.env.EMAIL_FROM?.trim() || 'zetsite <noreply@zetsite.com>',
    to: email.to,
    subject: email.subject,
    text: plain(email),
    html: html(email),
  });
  if (error) throw new Error(`Resend: ${error.message}`);
}
