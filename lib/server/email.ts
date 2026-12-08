import nodemailer from 'nodemailer';

/**
 * Email delivery. Prefers Resend (RESEND_API_KEY + optional EMAIL_FROM) when configured for high
 * inbox deliverability, and falls back to SMTP (EMAIL_USER + EMAIL_PASS, e.g. Gmail app password).
 */
const RESEND_KEY = process.env.RESEND_API_KEY ?? '';
const EMAIL_FROM = process.env.EMAIL_FROM ?? '';
const USER = process.env.EMAIL_USER ?? '';
const PASS = process.env.EMAIL_PASS ?? '';
const HOST = process.env.EMAIL_HOST || 'smtp.gmail.com';
const PORT = Number(process.env.EMAIL_PORT || 465);
const FROM_NAME = process.env.EMAIL_FROM_NAME || 'ContextOS';

const placeholder = (v: string) => !v || /^(your-|paste|re_your)/i.test(v);
const isResendConfigured = !placeholder(RESEND_KEY);
const isSmtpConfigured = !placeholder(USER) && !placeholder(PASS);
export const isEmailConfigured = isResendConfigured || isSmtpConfigured;
export const emailProvider = isResendConfigured ? 'resend' : isSmtpConfigured ? 'smtp' : 'unconfigured';

function getTransport() {
  return nodemailer.createTransport({
    host: HOST,
    port: PORT,
    secure: PORT === 465,
    auth: { user: USER, pass: PASS },
  });
}

function toHtml(text: string) {
  const esc = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const linked = esc.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" style="color:#0A0A0A;font-weight:600;text-decoration:underline">$1</a>',
  );
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px 16px;color:#0A0A0A;font-size:15px;line-height:1.6">${linked.replace(/\n/g, '<br/>')}</div>`;
}

export type OutgoingEmail = { to: string; subject: string; text: string };
export type EmailResult = { to: string; ok: boolean; error?: string };

async function sendViaResend(e: OutgoingEmail): Promise<EmailResult> {
  const from = EMAIL_FROM || `${FROM_NAME} <onboarding@resend.dev>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [e.to],
      subject: e.subject,
      text: e.text,
      html: toHtml(e.text),
      ...(isSmtpConfigured ? { reply_to: USER } : {}),
    }),
  });
  if (res.ok) return { to: e.to, ok: true };
  const body = await res.text().catch(() => '');
  return { to: e.to, ok: false, error: `Resend ${res.status}: ${body.slice(0, 120)}` };
}

/** Sends each email separately (so every person gets their own copy), 5 at a time. */
export async function sendEmails(emails: OutgoingEmail[]): Promise<EmailResult[]> {
  if (!isEmailConfigured) {
    return emails.map((e) => ({ to: e.to, ok: false, error: 'Email is not set up (RESEND_API_KEY or EMAIL_USER / EMAIL_PASS)' }));
  }

  if (isResendConfigured) {
    const results: EmailResult[] = [];
    for (let i = 0; i < emails.length; i += 5) {
      const batch = emails.slice(i, i + 5);
      const settled = await Promise.allSettled(batch.map(sendViaResend));
      settled.forEach((s, j) =>
        results.push(
          s.status === 'fulfilled'
            ? s.value
            : { to: batch[j].to, ok: false, error: (s.reason as Error)?.message ?? 'Send failed' },
        ),
      );
    }
    return results;
  }

  const t = getTransport();
  const results: EmailResult[] = [];
  for (let i = 0; i < emails.length; i += 5) {
    const batch = emails.slice(i, i + 5);
    const settled = await Promise.allSettled(
      batch.map((e) =>
        t.sendMail({
          from: `"${FROM_NAME}" <${USER}>`,
          replyTo: USER,
          to: e.to,
          subject: e.subject,
          text: e.text,
          html: toHtml(e.text),
        }),
      ),
    );
    settled.forEach((s, j) =>
      results.push(
        s.status === 'fulfilled'
          ? { to: batch[j].to, ok: true }
          : { to: batch[j].to, ok: false, error: (s.reason as Error)?.message ?? 'Send failed' },
      ),
    );
  }
  t.close();
  return results;
}

/** Replaces {{name}} and any {{column}} from the uploaded sheet. */
export function fillTemplate(text: string, vars: Record<string, string>) {
  return text.replace(/\{\{\s*([\w ]+?)\s*\}\}/g, (m, key: string) => vars[key.toLowerCase()] ?? m);
}
