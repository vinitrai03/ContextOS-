import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { fillTemplate, isEmailConfigured, sendEmails, type OutgoingEmail } from '@/lib/server/email';
import type { Recipient } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Reminder emails. Call this every 5-15 minutes from a scheduler (Vercel Cron, cron-job.org,
 * Windows Task Scheduler...). Each reminder is sent once; the email log remembers what went out.
 *
 *   GET /api/cron/reminders   with header  Authorization: Bearer <CRON_SECRET>
 *   Add ?dry=1 to see what would be sent without sending anything.
 *
 * Sends: tasks due in the next 24 hours (to the owner), meetings starting tomorrow
 * (within 24 hours) and meetings starting within 15 minutes (to everyone invited).
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? '';
  if (secret.length < 16) return NextResponse.json({ error: 'Set CRON_SECRET (16+ characters) in .env.local' }, { status: 503 });
  if (req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  if (!isSupabaseConfigured) return NextResponse.json({ error: 'Supabase is not connected' }, { status: 503 });

  const dry = req.nextUrl.searchParams.get('dry') === '1';
  const db = supabaseAdmin();
  const now = Date.now();
  const in24h = new Date(now + 24 * 3600_000).toISOString();
  const origin = req.nextUrl.origin;
  const fmt = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

  type Planned = OutgoingEmail & { kind: 'task' | 'meeting'; refId: string; createdBy: string | null };
  const planned: Planned[] = [];

  // 1. Tasks due within 24 hours that haven't been reminded yet
  const { data: tasks, error: tErr } = await db
    .from('tasks')
    .select('id,title,owner_email,owner_name,due_at,meeting_id,meetings(title,host_id)')
    .eq('done', false)
    .is('reminded_at', null)
    .gte('due_at', new Date(now).toISOString())
    .lte('due_at', in24h)
    .limit(500);
  if (tErr) return NextResponse.json({ error: tErr.message }, { status: 500 });
  for (const t of (tasks ?? []) as unknown as { id: string; title: string; owner_email: string; owner_name: string; due_at: string; meetings: { title: string; host_id: string | null } | null }[]) {
    planned.push({
      kind: 'task',
      refId: t.id,
      createdBy: t.meetings?.host_id ?? null,
      to: t.owner_email,
      subject: `Reminder: ${t.title}`,
      text: `Hi ${(t.owner_name || '').split(' ')[0] || 'there'},\n\nA quick reminder that this is due ${fmt(t.due_at)}:\n\n- ${t.title}\n\nIt came from "${t.meetings?.title ?? 'a meeting'}". Mark it done here: ${origin}/tasks\n\nSent with ContextOS`,
    });
  }

  // 2. Meetings starting within 24 hours (one "tomorrow" reminder) or within 15 minutes ("starting soon")
  const { data: meetings, error: mErr } = await db
    .from('meetings')
    .select('id,title,code,starts_at,host_id,automation')
    .eq('status', 'upcoming')
    .gte('starts_at', new Date(now).toISOString())
    .lte('starts_at', in24h)
    .limit(200);
  if (mErr) return NextResponse.json({ error: mErr.message }, { status: 500 });

  const meetingIds = (meetings ?? []).map((m) => m.id as string);
  const [{ data: people }, { data: already }] = await Promise.all([
    meetingIds.length ? db.from('meeting_participants').select('meeting_id,name,email').in('meeting_id', meetingIds) : Promise.resolve({ data: [] }),
    meetingIds.length
      ? db.from('email_log').select('ref_id,to_email,subject').eq('kind', 'reminder').eq('status', 'sent').in('ref_id', meetingIds)
      : Promise.resolve({ data: [] }),
  ]);
  const sent = new Set(((already ?? []) as { ref_id: string; to_email: string; subject: string }[]).map((r) => `${r.ref_id}|${r.to_email}|${r.subject}`));

  for (const m of (meetings ?? []) as { id: string; title: string; code: string; starts_at: string; host_id: string | null; automation: { reminders?: boolean } | null }[]) {
    if (m.automation?.reminders === false) continue;
    const soon = new Date(m.starts_at).getTime() - now <= 15 * 60_000;
    const subject = soon ? `Starting soon: ${m.title}` : `Tomorrow: ${m.title}`;
    for (const p of ((people ?? []) as { meeting_id: string; name: string; email: string }[]).filter((x) => x.meeting_id === m.id)) {
      if (sent.has(`${m.id}|${p.email}|${subject}`)) continue;
      planned.push({
        kind: 'meeting',
        refId: m.id,
        createdBy: m.host_id,
        to: p.email,
        subject,
        text: `Hi ${p.name.split(' ')[0] || 'there'},\n\n"${m.title}" starts ${fmt(m.starts_at)}.\n\nJoin here: ${origin}/meetings/${m.id}/live\nMeeting code: ${m.code}\n\nSent with ContextOS`,
      });
    }
  }

  const summary = { tasks: planned.filter((p) => p.kind === 'task').length, meetingEmails: planned.filter((p) => p.kind === 'meeting').length };
  if (dry) return NextResponse.json({ dryRun: true, wouldSend: summary, to: planned.map((p) => ({ to: p.to, subject: p.subject })) });
  if (!isEmailConfigured) return NextResponse.json({ sent: 0, waiting: summary, note: 'Email is not set up (EMAIL_USER / EMAIL_PASS); nothing was sent.' });

  const results = await sendEmails(planned);
  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

  await db.from('email_log').insert(
    results.map((r, i) => ({
      kind: 'reminder',
      ref_id: planned[i].refId,
      to_email: r.to,
      subject: planned[i].subject,
      status: r.ok ? 'sent' : 'failed',
      error: r.error ?? null,
      created_by: planned[i].createdBy,
    })),
  );
  const remindedTasks = planned.map((p, i) => (p.kind === 'task' && results[i].ok ? p.refId : null)).filter(Boolean) as string[];
  if (remindedTasks.length) {
    await db.from('tasks').update({ reminded_at: new Date().toISOString(), reminded_text: `Reminder emailed ${today}` }).in('id', remindedTasks);
  }

  // 3. Due scheduled broadcasts
  let scheduledSent = 0;
  const { data: dueBroadcasts } = await db
    .from('broadcasts')
    .select('id,subject,body,recipients,created_by')
    .eq('status', 'scheduled')
    .lte('scheduled_at', new Date(now).toISOString())
    .limit(20);

  for (const bc of (dueBroadcasts ?? []) as {
    id: string;
    subject: string;
    body: string;
    recipients: Recipient[];
    created_by: string | null;
  }[]) {
    const list = (bc.recipients ?? []).filter((r) => /\S+@\S+\.\S+/.test(r.email ?? ''));
    if (!list.length) continue;
    const bcResults = await sendEmails(
      list.map((r) => {
        const vars: Record<string, string> = { name: (r.name || r.email.split('@')[0]).split(' ')[0] };
        for (const [k, v] of Object.entries(r.extra ?? {})) vars[k.toLowerCase()] = v;
        return { to: r.email.trim(), subject: fillTemplate(bc.subject, vars), text: fillTemplate(bc.body, vars) };
      }),
    );
    await db.from('email_log').insert(
      bcResults.map((r) => ({
        kind: 'broadcast',
        ref_id: bc.id,
        to_email: r.to,
        subject: bc.subject,
        status: r.ok ? 'sent' : 'failed',
        error: r.error ?? null,
        created_by: bc.created_by,
      })),
    );
    const okCount = bcResults.filter((r) => r.ok).length;
    scheduledSent += okCount;
    await db
      .from('broadcasts')
      .update({ recipients_count: okCount, status: okCount ? 'sent' : 'draft', sent_at: new Date().toISOString() })
      .eq('id', bc.id);
  }

  return NextResponse.json({
    sent: results.filter((r) => r.ok).length + scheduledSent,
    failed: results.filter((r) => !r.ok).length,
    scheduledBroadcasts: (dueBroadcasts ?? []).length,
    ...summary,
  });
}
