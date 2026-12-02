import nodemailer, { type Transporter } from 'nodemailer';

/**
 * Email over SMTP. Defaults to Gmail: set EMAIL_USER to the Gmail address and EMAIL_PASS to a
 * Google "app password" (Google Account > Security > 2-Step Verification > App passwords).
 * For a college or other SMTP server also set EMAIL_HOST and EMAIL_PORT.
 */
const USER = process.env.EMAIL_USER ?? '';
const PASS = process.env.EMAIL_PASS ?? '';
const HOST = process.env.EMAIL_HOST || 'smtp.gmail.com';
const PORT = Number(process.env.EMAIL_PORT || 465);
const FROM_NAME = process.env.EMAIL_FROM_NAME || 'ContextOS';

const placeholder = (v: string) => !v || /^(your-|paste)/i.test(v);
export const isEmailConfigured = !placeholder(USER) && !placeholder(PASS);

let transport: Transporter | null = null;
function getTransport() {
  transport ??= nodemailer.createTransport({
    host: HOST,
    port: PORT,
    secure: PORT === 465,
    pool: true,
    maxConnections: 3,
    auth: { user: USER, pass: PASS },
  });
  return transport;
}

export type OutgoingEmail = { to: string; subject: string; text: string };
export type EmailResult = { to: string; ok: boolean; error?: string };

/** Sends each email separately (so every person gets their own copy), 5 at a time. */
export async function sendEmails(emails: OutgoingEmail[]): Promise<EmailResult[]> {
  if (!isEmailConfigured) {
    return emails.map((e) => ({ to: e.to, ok: false, error: 'Email is not set up (EMAIL_USER / EMAIL_PASS)' }));
  }
  const t = getTransport();
  const results: EmailResult[] = [];
  for (let i = 0; i < emails.length; i += 5) {
    const batch = emails.slice(i, i + 5);
    const settled = await Promise.allSettled(
      batch.map((e) => t.sendMail({ from: `"${FROM_NAME}" <${USER}>`, to: e.to, subject: e.subject, text: e.text })),
    );
    settled.forEach((s, j) =>
      results.push(
        s.status === 'fulfilled'
          ? { to: batch[j].to, ok: true }
          : { to: batch[j].to, ok: false, error: (s.reason as Error)?.message ?? 'Send failed' },
      ),
    );
  }
  return results;
}

/** Replaces {{name}} and any {{column}} from the uploaded sheet. */
export function fillTemplate(text: string, vars: Record<string, string>) {
  return text.replace(/\{\{\s*([\w ]+?)\s*\}\}/g, (m, key: string) => vars[key.toLowerCase()] ?? m);
}
