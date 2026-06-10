// Email sending. nodemailer talks SMTP. Locally we point it at Mailhog
// (port 1025); in production at AWS SES (which exposes SMTP on port 587).
//
// Templates are inline strings on purpose: keep the system simple, no template
// engine until we genuinely need one. When we do, swap to MJML or React Email.
//
// Failure mode: emails are best-effort. If sendMail throws, we log + return.
// We DO NOT block the user-facing request on email delivery success — that
// would make signup brittle. Email delivery uses retries at the SES layer.
import nodemailer, { type Transporter } from 'nodemailer';

import { env } from '../env.js';

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    // Mailhog has no auth and no TLS. SES uses both — env vars cover it.
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  return transporter;
}

interface SendArgs {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

async function send({ to, subject, text, html }: SendArgs): Promise<void> {
  try {
    await getTransporter().sendMail({ from: env.EMAIL_FROM, to, subject, text, html });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[email] send failed:', err instanceof Error ? err.message : err);
  }
}

// Helpers that build the actual user-facing emails. Each one composes the URL
// from APP_URL + a token route — links must stay aligned with the web router.

export async function sendVerifyEmail(to: string, name: string, token: string): Promise<void> {
  const url = `${env.APP_URL}/verify-email?token=${token}`;
  await send({
    to,
    subject: 'Verify your email',
    text: `Hi ${name},\n\nClick this link to verify your email: ${url}\n\nThe link expires in 24 hours.`,
    html: `<p>Hi ${escapeHtml(name)},</p>
<p>Click below to verify your email. The link expires in 24 hours.</p>
<p><a href="${url}">Verify email</a></p>`,
  });
}

export async function sendPasswordResetEmail(
  to: string,
  name: string,
  token: string,
): Promise<void> {
  const url = `${env.APP_URL}/reset-password?token=${token}`;
  await send({
    to,
    subject: 'Reset your password',
    text: `Hi ${name},\n\nReset your password: ${url}\n\nThe link expires in 1 hour. If you didn't request this, ignore this email.`,
    html: `<p>Hi ${escapeHtml(name)},</p>
<p>Reset your password by clicking below. The link expires in 1 hour. If you didn't request this, ignore this email.</p>
<p><a href="${url}">Reset password</a></p>`,
  });
}

// Tiny HTML escaper — never insert untrusted data into HTML without escaping.
// The user's name is technically untrusted (we don't sanitize at signup).
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
