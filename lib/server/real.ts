/**
 * REAL BACKEND (Supabase). Used once real Supabase keys are in .env.local.
 * Same request/response shapes as the mock (lib/types.ts), so the screens don't change.
 *
 *   GET    /api/dashboard
 *   GET    /api/meetings                  POST /api/meetings         (create + invitations)
 *   POST   /api/meetings/join             { code }
 *   GET    /api/meetings/:id              (meeting + participants; opening it joins you)
 *   GET    /api/meetings/:id/live         (Server-Sent Events: transcript, notes, chat, end)
 *   POST   /api/meetings/:id/chat         { text }
 *   POST   /api/meetings/:id/end          (host only: ends call, saves notes, emails them)
 *   GET    /api/meetings/:id/recap
 *   GET    /api/tasks                     PATCH /api/tasks/:id       { done }
 *   GET    /api/broadcast/sample          POST /api/broadcast/parse  (multipart "file")
 *   POST   /api/broadcast/draft           { instruction, recipients }
 *   POST   /api/broadcast/send            { draft, recipients }
 *   GET    /api/knowledge/suggestions     POST /api/knowledge/ask    { question }
 *
 * Every handler runs as the signed-in user, so the database's row level security
 * (supabase/migrations/0002) decides what they can see and change. The admin client is
 * used only for joining a meeting and writing the email log, after checks done here.
 */
import { after, NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { AccessToken, RoomServiceClient, TrackType } from 'livekit-server-sdk';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';
import { fillTemplate, isEmailConfigured, sendEmails, type OutgoingEmail } from './email';
import { parseRecipients } from './mock';
import { aiDraftEmail, aiExtractLiveNote, aiPickDecision, aiResolveInvitees, aiSummarizeMeeting, isAIConfigured } from './ai';
import type {
  BroadcastLog,
  BroadcastMeetingInput,
  CreateDecisionInput,
  CreateMeetingInput,
  CreateMeetingResult,
  CreateTaskInput,
  Dashboard,
  EmailDraft,
  KnowledgeAnswer,
  LiveEvent,
  LiveKitTokenResult,
  Meeting,
  MeetingDetail,
  Participant,
  Profile,
  Recap,
  RecentDecision,
  Recipient,
  RsvpStatus,
  SendResult,
  Task,
  WaitingPerson,
} from '@/lib/types';

// ---------- database row shapes ----------
type MeetingRow = {
  id: string;
  title: string;
  code: string;
  starts_at: string;
  ended_at: string | null;
  status: 'upcoming' | 'live' | 'past';
  host_id: string | null;
  attendees_count: number;
  require_sign_in: boolean;
  waiting_room: boolean;
  expire_link: boolean;
  automation: Partial<CreateMeetingInput['automation']> | null;
};
type ParticipantRow = {
  id: string;
  user_id: string | null;
  name: string;
  initials: string;
  email: string;
  attended: boolean;
  access_status?: 'pending' | 'admitted' | 'denied';
};
type TaskRow = {
  id: string;
  meeting_id: string;
  title: string;
  owner_email: string;
  owner_name: string;
  due_at: string | null;
  done: boolean;
  reminded_text: string | null;
  created_at: string;
  meetings?: { title: string } | null;
};
type NotesRow = { conclusion: string; key_points: string[]; follow_up_subject: string | null; follow_up_body: string | null };
type DecisionRow = {
  id: string;
  question: string | null;
  decision: string;
  why: string;
  alternatives: string;
  history: KnowledgeAnswer['history'] | null;
  decided_at: string;
  meetings?: { title: string } | null;
};

type Ctx = { req: NextRequest; db: SupabaseClient; user: User; email: string; name: string };

// ---------- helpers ----------
const ok = (data: unknown) => NextResponse.json(data);
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

const rateBuckets = new Map<string, number[]>();
function isRateLimited(userId: string, action: string, max = 20, windowMs = 60_000): boolean {
  const key = `${action}:${userId}`;
  const now = Date.now();
  const hits = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    rateBuckets.set(key, hits);
    return true;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return false;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

function initialsOf(name: string) {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (!parts.length) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
const nameFromEmail = (e: string) =>
  e.split('@')[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

function toMeeting(m: MeetingRow, notesReady = false): Meeting {
  return {
    id: m.id,
    title: m.title,
    startsAt: m.starts_at,
    status: m.status,
    attendees: m.attendees_count,
    code: m.code,
    notesReady: notesReady || undefined,
  };
}

function toTask(t: TaskRow, myEmail: string, source?: string): Task {
  return {
    id: t.id,
    title: t.title,
    owner: t.owner_email === myEmail ? 'You' : t.owner_name || t.owner_email,
    mine: t.owner_email === myEmail,
    due: t.due_at ?? t.created_at,
    source: source ?? t.meetings?.title ?? 'Meeting',
    sourceMeetingId: t.meeting_id,
    reminded: t.reminded_text ?? undefined,
    done: t.done,
  };
}

function parseInputDate(raw: string) {
  const hasTz = /(Z|[+-]\d{2}:\d{2})$/i.test(raw.trim());
  return new Date(hasTz ? raw.trim() : `${raw.trim()}+05:30`);
}

function makeCode() {
  const r = (n: number) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('');
  return `${r(3)}-${r(4)}-${r(3)}`;
}

/** Ids of meetings the user hosts or is on the list for. */
async function myMeetingIds(c: Ctx) {
  const hosted = check(await c.db.from('meetings').select('id').eq('host_id', c.user.id)) as { id: string }[];
  const joined = check(
    await c.db.from('meeting_participants').select('meeting_id').or(`user_id.eq.${c.user.id},email.eq."${c.email.replace(/"/g, '')}"`),
  ) as { meeting_id: string }[];
  return [...new Set([...hosted.map((m) => m.id), ...joined.map((p) => p.meeting_id)])];
}

async function notesReadySet(c: Ctx, ids: string[]) {
  if (!ids.length) return new Set<string>();
  const rows = check(await c.db.from('meeting_notes').select('meeting_id').in('meeting_id', ids)) as { meeting_id: string }[];
  return new Set(rows.map((r) => r.meeting_id));
}

async function getMeeting(c: Ctx, id: string) {
  if (!UUID.test(id)) return null;
  return check(await c.db.from('meetings').select('*').eq('id', id).maybeSingle()) as MeetingRow | null;
}

/** Writes sent/failed emails to the log (admin client: the log is append-only from the server). */
async function logEmails(kind: string, refId: string, createdBy: string, subject: string, results: { to: string; ok: boolean; error?: string }[]) {
  if (!results.length) return;
  const rows = results.map((r) => ({
    kind,
    ref_id: refId,
    to_email: r.to,
    subject,
    status: r.ok ? 'sent' : 'failed',
    error: r.error ?? null,
    created_by: createdBy,
  }));
  const { error } = await supabaseAdmin().from('email_log').insert(rows);
  if (error) console.error('[email_log]', error.message);
}

/**
 * Every user needs a profile row (meetings point at it). The sign-up trigger should make one,
 * but if it's missing we create it here, once per server run.
 */
const profileChecked = new Set<string>();
async function ensureProfile(c: Ctx) {
  if (profileChecked.has(c.user.id)) return;
  const admin = supabaseAdmin();
  const { data } = await admin.from('profiles').select('id').eq('id', c.user.id).maybeSingle();
  if (!data) {
    const { error } = await admin.from('profiles').insert({
      id: c.user.id,
      email: c.email,
      full_name: c.name,
      initials: initialsOf(c.name),
      avatar_url: (c.user.user_metadata?.avatar_url as string | undefined) ?? null,
    });
    if (error && error.code !== '23505') throw new Error(`Could not create your profile: ${error.message}`);
  }
  profileChecked.add(c.user.id);
}

// ---------- router ----------
export async function handleReal(req: NextRequest, path: string[]) {
  const db = await supabaseServer();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return fail('Please sign in again.', 401);

  const email = (user.email ?? '').toLowerCase();
  const name = (user.user_metadata?.full_name as string | undefined) || nameFromEmail(email) || 'You';
  const c: Ctx = { req, db, user, email, name };
  await ensureProfile(c);
  const [a, b, d] = path;
  const method = req.method;

  if (method === 'GET') {
    if (a === 'dashboard') return dashboard(c);
    if (a === 'meetings' && !b) return listMeetings(c);
    if (a === 'meetings' && b && !d) return meetingDetail(c, b);
    if (a === 'meetings' && b && d === 'live') return live(c, b);
    if (a === 'meetings' && b && d === 'recap') return recap(c, b);
    if (a === 'tasks' && !b) return listTasks(c);
    if (a === 'broadcast' && b === 'sample') return ok(SAMPLE);
    if (a === 'broadcast' && b === 'logs') return broadcastLogs(c);
    if (a === 'knowledge' && b === 'suggestions') return suggestions(c);
    if (a === 'knowledge' && b === 'recent') return recentDecisions(c);
    if (a === 'profile' && !b) return getProfile(c);
  }
  if (method === 'POST') {
    if (a === 'meetings' && !b) return createMeeting(c);
    if (a === 'meetings' && b === 'join') return joinByCode(c);
    if (a === 'meetings' && b && d === 'chat') return chat(c, b);
    if (a === 'meetings' && b && d === 'transcript') return addTranscript(c, b);
    if (a === 'meetings' && b && d === 'transcribe') return transcribeAudio(c, b);
    if (a === 'meetings' && b && d === 'end') return endMeeting(c, b);
    if (a === 'meetings' && b && d === 'token') return livekitToken(c, b);
    if (a === 'meetings' && b && d === 'admit') return admitParticipant(c, b);
    if (a === 'meetings' && b && d === 'moderate') return moderateParticipant(c, b);
    if (a === 'meetings' && b && d === 'rsvp') return setRsvp(c, b);
    if (a === 'tasks' && !b) return createTask(c);
    if (a === 'broadcast' && b === 'parse') return parse(c);
    if (a === 'broadcast' && b === 'draft') return draft(c);
    if (a === 'broadcast' && b === 'send') return sendBroadcast(c);
    if (a === 'knowledge' && b === 'ask') return ask(c);
    if (a === 'knowledge' && !b) return createDecision(c);
  }
  if (method === 'PATCH' && a === 'meetings' && b && d === 'notes') return setAiNotes(c, b);
  if (method === 'PATCH' && a === 'tasks' && b) return setTaskDone(c, b);
  if (method === 'PATCH' && a === 'profile' && !b) return updateProfile(c);
  if (method === 'DELETE' && a === 'tasks' && b) return deleteTask(c, b);
  return fail('Not found', 404);
}

// ---------- home ----------
async function dashboard(c: Ctx) {
  const ids = await myMeetingIds(c);
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(startOfDay.getTime() + 86_400_000);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();

  const [meetings, todayMeetings, emails, notes, broadcasts] = await Promise.all([
    ids.length
      ? c.db.from('meetings').select('*').in('id', ids).neq('status', 'past').order('starts_at').limit(20)
      : Promise.resolve({ data: [], error: null }),
    ids.length
      ? c.db
          .from('meetings')
          .select('id', { count: 'exact', head: true })
          .in('id', ids)
          .gte('starts_at', startOfDay.toISOString())
          .lt('starts_at', endOfDay.toISOString())
      : Promise.resolve({ count: 0, error: null }),
    c.db.from('email_log').select('id', { count: 'exact', head: true }).eq('status', 'sent').gte('created_at', weekAgo),
    c.db.from('meeting_notes').select('meeting_id', { count: 'exact', head: true }),
    c.db.from('broadcasts').select('id,title,audience,status').in('status', ['sent', 'scheduled']).order('created_at', { ascending: false }).limit(3),
  ]);
  const all = check(meetings) as MeetingRow[];
  const live = all.filter((m) => m.status === 'live');
  const upcoming = [...live, ...all.filter((m) => m.status !== 'live')].slice(0, 3);

  const data: Dashboard = {
    stats: { meetingsToday: todayMeetings.count ?? 0, emailsThisWeek: emails.count ?? 0, notesWritten: notes.count ?? 0 },
    upcoming: upcoming.map((m) => toMeeting(m)),
    broadcasts: (check(broadcasts) as { id: string; title: string; audience: string; status: 'sent' | 'scheduled' }[]) ?? [],
  };
  return ok(data);
}

// ---------- meetings ----------
async function listMeetings(c: Ctx) {
  const ids = await myMeetingIds(c);
  if (!ids.length) return ok([]);
  const [rowsRes, partRes, ready] = await Promise.all([
    c.db.from('meetings').select('*').in('id', ids),
    supabaseAdmin()
      .from('meeting_participants')
      .select('meeting_id,user_id,email,rsvp')
      .in('meeting_id', ids),
    notesReadySet(c, ids),
  ]);
  const rows = check(rowsRes) as MeetingRow[];
  const parts = (check(partRes) as { meeting_id: string; user_id: string | null; email: string; rsvp: RsvpStatus }[]) ?? [];

  const rank = { live: 0, upcoming: 1, past: 2 } as const;
  rows.sort((x, y) => {
    if (x.status !== y.status) return rank[x.status] - rank[y.status];
    const dt = new Date(x.starts_at).getTime() - new Date(y.starts_at).getTime();
    return x.status === 'past' ? -dt : dt; // past: newest first
  });

  return ok(
    rows.map((m) => {
      const mParts = parts.filter((p) => p.meeting_id === m.id);
      const mine = mParts.find((p) => p.user_id === c.user.id || p.email === c.email);
      const counts = {
        yes: mParts.filter((p) => p.rsvp === 'yes').length,
        no: mParts.filter((p) => p.rsvp === 'no').length,
        pending: mParts.filter((p) => p.rsvp === 'pending').length,
      };
      return {
        ...toMeeting(m, ready.has(m.id)),
        repliesEnabled: m.automation?.replies !== false,
        myRsvp: mine?.rsvp ?? (m.host_id === c.user.id ? 'yes' : 'pending'),
        rsvp: counts,
      } satisfies Meeting;
    }),
  );
}

async function createMeeting(c: Ctx) {
  if (isRateLimited(c.user.id, 'createMeeting', 15, 60_000)) {
    return fail('Too many meetings created. Please wait a minute.', 429);
  }
  const input = (await c.req.json()) as CreateMeetingInput;
  const title = (input.title ?? '').trim().slice(0, 200) || 'Untitled meeting';
  const later = input.when === 'later' && input.startsAt;
  const startsAt = later ? parseInputDate(input.startsAt!) : new Date();
  if (Number.isNaN(startsAt.getTime())) return fail('That start time is not a valid date.');

  // Insert with a fresh code; retry if the code is already taken
  let meeting: MeetingRow | null = null;
  for (let i = 0; i < 5 && !meeting; i++) {
    const res = await c.db
      .from('meetings')
      .insert({
        title,
        code: makeCode(),
        starts_at: startsAt.toISOString(),
        status: later ? 'upcoming' : 'live',
        host_id: c.user.id,
        invite_prompt: input.invite?.slice(0, 2000) ?? null,
        require_sign_in: !!input.access?.requireSignIn,
        waiting_room: !!input.access?.waitingRoom,
        expire_link: input.access?.expireLink !== false,
        automation: input.automation ?? {},
      })
      .select('*')
      .single();
    if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
    meeting = (res.data as MeetingRow) ?? null;
  }
  if (!meeting) throw new Error('Could not create a meeting code. Please try again.');

  // The host is always on the list
  const inviteText = (input.invite ?? '').trim();
  let invitees = [...new Set(inviteText.match(EMAIL)?.map((e) => e.toLowerCase()) ?? [])].filter((e) => e !== c.email);

  // Group names ("all CSE third year"): the AI picks matching people from the signed-up users
  let resolvedByAI = false;
  const groupText = inviteText.replace(EMAIL, '').replace(/[,;]/g, ' ').trim();
  if (groupText.length > 2 && isAIConfigured) {
    const dir = check(await supabaseAdmin().from('profiles').select('email,full_name,role').limit(2000)) as {
      email: string;
      full_name: string;
      role: string;
    }[];
    const picked = await aiResolveInvitees(
      groupText,
      dir.filter((p) => p.email !== c.email).map((p) => ({ email: p.email, name: p.full_name, role: p.role })),
    );
    if (picked?.length) {
      resolvedByAI = true;
      invitees = [...new Set([...invitees, ...picked])];
    }
  }
  const people = [
    {
      meeting_id: meeting.id,
      user_id: c.user.id,
      email: c.email,
      name: c.name,
      initials: initialsOf(c.name),
      role: 'host',
      access_status: 'admitted',
      rsvp: 'yes',
    },
    ...invitees.slice(0, 500).map((e) => {
      const n = nameFromEmail(e);
      return {
        meeting_id: meeting!.id,
        user_id: null,
        email: e,
        name: n,
        initials: initialsOf(n),
        role: 'attendee',
        access_status: meeting!.waiting_room ? 'pending' : 'admitted',
        rsvp: 'pending',
      };
    }),
  ];
  check(await c.db.from('meeting_participants').upsert(people, { onConflict: 'meeting_id,email', ignoreDuplicates: true }));

  const joinUrl = `${c.req.nextUrl.origin}/meetings/${meeting.id}/live`;
  const steps = [`Secure link created${meeting.require_sign_in ? ', sign-in required' : ''}`];

  // Check if host has another active meeting within +-60 minutes
  const minT = new Date(startsAt.getTime() - 3600_000).toISOString();
  const maxT = new Date(startsAt.getTime() + 3600_000).toISOString();
  const { data: conflicts } = await c.db
    .from('meetings')
    .select('title,starts_at')
    .eq('host_id', c.user.id)
    .neq('id', meeting.id)
    .neq('status', 'past')
    .gte('starts_at', minT)
    .lte('starts_at', maxT)
    .limit(1);
  if (conflicts?.length) {
    const cf = conflicts[0] as { title: string; starts_at: string };
    const tStr = new Date(cf.starts_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
    steps.push(`Heads up: overlaps with "${cf.title}" (${tStr})`);
  }
  if (resolvedByAI) steps.push(`The AI worked out who "${groupText.slice(0, 60)}" means`);
  if (invitees.length) steps.push(`${invitees.length} ${invitees.length === 1 ? 'person' : 'people'} added to the invite list`);
  else if (inviteText)
    steps.push(
      isAIConfigured
        ? `Nobody matched "${groupText.slice(0, 60)}" yet: only people who have signed up can be found. Paste email addresses to invite others`
        : 'Invite list is empty: paste email addresses to invite people (group names need the AI key)',
    );

  let invited = 0;
  if (input.automation?.invitations && invitees.length) {
    if (isEmailConfigured) {
      const when = startsAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
      const subject = `Invitation: ${title}`;
      const rsvpLine = input.automation?.replies ? `\nConfirm your attendance: ${c.req.nextUrl.origin}/meetings` : '';
      const mails: OutgoingEmail[] = invitees.map((to) => ({
        to,
        subject,
        text: `Hi ${nameFromEmail(to)},\n\n${c.name} invited you to "${title}" on ${when}.\n\nJoin here: ${joinUrl}\nMeeting code: ${meeting!.code}${rsvpLine}\n\nSent with ContextOS`,
      }));
      const results = await sendEmails(mails);
      await logEmails('invitation', meeting.id, c.user.id, subject, results);
      invited = results.filter((r) => r.ok).length;
      steps.push(`Invitation sent to ${invited} ${invited === 1 ? 'person' : 'people'}`);
      const failed = results.length - invited;
      if (failed) steps.push(`${failed} invitation${failed === 1 ? '' : 's'} could not be delivered`);
    } else {
      steps.push('Invitations saved; they will be emailed once email is set up');
    }
  }
  if (input.automation?.replies) steps.push('Replies are being collected automatically');
  if (input.automation?.notes) steps.push('Notes will be saved while the meeting runs');

  const result: CreateMeetingResult = { meeting: toMeeting(meeting), joinUrl, invited, steps };
  return ok(result);
}

async function joinByCode(c: Ctx) {
  const { code } = (await c.req.json()) as { code?: string };
  const clean = (code ?? '').trim().toLowerCase();
  if (!clean) return fail('Enter a meeting code.');
  const m = check(await c.db.from('meetings').select('id,status,expire_link').eq('code', clean).maybeSingle()) as {
    id: string;
    status: string;
    expire_link: boolean;
  } | null;
  if (!m) return fail('No meeting found with that code', 404);
  if (m.status === 'past' && m.expire_link) return fail('This meeting has ended and its code has expired.', 410);
  return ok({ id: m.id });
}

/** Opening a meeting adds you to it (or places you in the waiting room if enabled). */
async function meetingDetail(c: Ctx, id: string) {
  const m = await getMeeting(c, id);
  if (!m) return fail('Meeting not found', 404);

  const admin = supabaseAdmin();
  const list = check(
    await admin
      .from('meeting_participants')
      .select('id,user_id,name,initials,email,attended,access_status')
      .eq('meeting_id', id)
      .order('created_at'),
  ) as ParticipantRow[];
  const me = list.find((p) => p.user_id === c.user.id || p.email === c.email);
  const isHost = m.host_id === c.user.id;

  if (!me && !isHost) {
    if (m.status === 'past' && m.expire_link) return fail('This meeting has ended and its link no longer works.', 410);
    const hasInviteList = list.some((p) => p.user_id !== m.host_id);
    if (m.require_sign_in && hasInviteList) return fail("You're not on the invite list for this meeting.", 403);
  }

  // Waiting room check for non-host visitors while the meeting is open
  let myStatus: 'admitted' | 'pending' | 'denied' = 'admitted';
  if (!isHost && m.status !== 'past' && m.waiting_room) {
    myStatus = me?.access_status ?? 'pending';
    if (!me || !me.user_id) {
      const pendingRow = {
        meeting_id: id,
        user_id: c.user.id,
        email: c.email,
        name: me?.name || c.name,
        initials: me?.initials || initialsOf(c.name),
        attended: false,
        access_status: myStatus,
      };
      check(await admin.from('meeting_participants').upsert(pendingRow, { onConflict: 'meeting_id,email' }));
    }
    if (myStatus !== 'admitted') {
      const ready = await notesReadySet(c, [id]);
      const data: MeetingDetail = {
        meeting: toMeeting(m, ready.has(id)),
        participants: [],
        isHost: false,
        accessStatus: myStatus,
      };
      return ok(data);
    }
  }

  // Join (or mark yourself present) while the meeting is on
  if (m.status !== 'past' && (!me || !me.attended || !me.user_id)) {
    const row = {
      meeting_id: id,
      user_id: c.user.id,
      email: c.email,
      name: me?.name || c.name,
      initials: me?.initials || initialsOf(c.name),
      attended: true,
      access_status: 'admitted' as const,
      joined_at: new Date().toISOString(),
    };
    check(await admin.from('meeting_participants').upsert(row, { onConflict: 'meeting_id,email' }));
    const { count } = await admin.from('meeting_participants').select('id', { count: 'exact', head: true }).eq('meeting_id', id).eq('attended', true);
    await admin.from('meetings').update({ attendees_count: count ?? 0 }).eq('id', id);
    if (!me) list.push({ id: 'me', ...row });
    else Object.assign(me, row);
  }

  const shown = list.filter((p) => (p.attended || p.user_id === m.host_id) && p.access_status !== 'pending' && p.access_status !== 'denied');
  const participants: Participant[] = shown.map((p) => ({
    id: p.id,
    name: p.user_id === c.user.id ? 'You' : p.name,
    initials: p.initials || initialsOf(p.name),
  }));
  const waiting: WaitingPerson[] = isHost
    ? list
        .filter((p) => p.access_status === 'pending')
        .map((p) => ({
          id: p.id,
          name: p.name,
          email: p.email,
          initials: p.initials || initialsOf(p.name),
        }))
    : [];
  const ready = await notesReadySet(c, [id]);
  const data: MeetingDetail = {
    meeting: toMeeting(m, ready.has(id)),
    participants,
    isHost,
    accessStatus: myStatus,
    waiting,
    aiNotes: m.automation?.notes !== false,
  };
  return ok(data);
}

/** Server-Sent Events. Sends what's already there, then checks for new rows every 2 seconds. */
async function live(c: Ctx, id: string) {
  const m = await getMeeting(c, id);
  if (!m) return fail('Meeting not found', 404);

  const enc = new TextEncoder();
  const last = { tr: 0, item: 0, chat: 0 };
  let timer: ReturnType<typeof setInterval> | undefined;
  let closed = false;
  const started = Date.now();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (ev: LiveEvent) => !closed && controller.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`));
      const close = () => {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        try {
          controller.close();
        } catch {}
      };

      const poll = async (first: boolean) => {
        const [tr, items, chat, meeting] = await Promise.all([
          c.db.from('transcript_lines').select('id,speaker,text,highlight').eq('meeting_id', id).gt('id', last.tr).order('id').limit(200),
          c.db.from('live_items').select('id,kind,text').eq('meeting_id', id).gt('id', last.item).order('id').limit(200),
          c.db.from('chat_messages').select('id,user_id,sender_name,text').eq('meeting_id', id).gt('id', last.chat).order('id').limit(200),
          c.db.from('meetings').select('status').eq('id', id).maybeSingle(),
        ]);
        for (const l of (tr.data ?? []) as { id: number; speaker: string; text: string; highlight: boolean }[]) {
          last.tr = l.id;
          send({ type: 'transcript', line: { id: String(l.id), speaker: l.speaker, text: l.text, highlight: l.highlight } });
        }
        for (const it of (items.data ?? []) as { id: number; kind: 'keypoint' | 'action'; text: string }[]) {
          last.item = it.id;
          send({ type: it.kind, text: it.text });
        }
        for (const msg of (chat.data ?? []) as { id: number; user_id: string | null; sender_name: string; text: string }[]) {
          last.chat = msg.id;
          const mine = msg.user_id === c.user.id;
          // The page shows your own new messages straight away, so only replay them on first load
          if (first || !mine) send({ type: 'chat', from: mine ? 'You' : msg.sender_name, text: msg.text });
        }
        if ((meeting.data as { status?: string } | null)?.status === 'past') {
          send({ type: 'end' });
          close();
        }
      };

      c.req.signal.addEventListener('abort', close);
      try {
        await poll(true);
      } catch (e) {
        console.error('[live]', e);
      }
      timer = setInterval(() => {
        if (Date.now() - started > 3 * 3600_000) return close(); // stop after 3 hours
        poll(false).catch((e) => console.error('[live]', e));
      }, 2000);
    },
    cancel() {
      closed = true;
      clearInterval(timer);
    },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
  });
}

async function chat(c: Ctx, id: string) {
  const { text } = (await c.req.json()) as { text?: string };
  const clean = (text ?? '').trim().slice(0, 2000);
  if (!clean) return fail('Message is empty.');
  if (!UUID.test(id)) return fail('Meeting not found', 404);
  const { error } = await c.db.from('chat_messages').insert({ meeting_id: id, user_id: c.user.id, sender_name: c.name, text: clean });
  if (error) return fail(error.code === '42501' ? 'Join the meeting before chatting.' : error.message, 403);
  return ok({ ok: true });
}

async function requireTranscriber(c: Ctx, id: string) {
  if (isRateLimited(c.user.id, 'addTranscript', 60, 60_000)) {
    return { err: fail('Too many transcript updates. Please wait a moment.', 429) };
  }
  const m = await getMeeting(c, id);
  if (!m) return { err: fail('Meeting not found', 404) };
  if (m.status === 'past') return { err: fail('This meeting has already ended.', 400) };
  if (m.automation?.notes === false) return { paused: true as const };

  const admin = supabaseAdmin();
  if (m.host_id !== c.user.id) {
    const { data: me } = await admin
      .from('meeting_participants')
      .select('access_status')
      .eq('meeting_id', id)
      .or(`user_id.eq.${c.user.id},email.eq."${c.email.replace(/"/g, '')}"`)
      .maybeSingle();
    const st = (me as { access_status?: string } | null)?.access_status;
    if (st !== 'admitted') return { err: fail('Join the meeting before transcribing.', 403) };
  }
  return { admin };
}

async function saveTranscriptLine(admin: ReturnType<typeof supabaseAdmin>, id: string, speaker: string, clean: string) {
  const inserted = check(
    await admin
      .from('transcript_lines')
      .insert({
        meeting_id: id,
        speaker,
        text: clean,
        highlight: false,
      })
      .select('id')
      .single(),
  ) as { id: number };

  if (clean.length >= 25) {
    after(async () => {
      try {
        const extracted = await aiExtractLiveNote(speaker, clean);
        if (!extracted) return;
        if (extracted.highlight) {
          await admin.from('transcript_lines').update({ highlight: true }).eq('id', inserted.id);
        }
        const items: { meeting_id: string; kind: 'keypoint' | 'action'; text: string }[] = [];
        if (extracted.keypoint?.trim()) {
          items.push({ meeting_id: id, kind: 'keypoint', text: extracted.keypoint.trim().slice(0, 300) });
        }
        if (extracted.action?.trim()) {
          items.push({ meeting_id: id, kind: 'action', text: extracted.action.trim().slice(0, 300) });
        }
        if (items.length) {
          const { error } = await admin.from('live_items').insert(items);
          if (error) console.error('[live_items]', error.message);
        }
      } catch (e) {
        console.error('[transcript_ai]', e);
      }
    });
  }
}

/** Saves a live spoken transcript line and extracts any key point or action item into live_items. */
async function addTranscript(c: Ctx, id: string) {
  const gate = await requireTranscriber(c, id);
  if ('err' in gate) return gate.err;
  if ('paused' in gate) return ok({ ok: true, paused: true });

  const { text } = (await c.req.json()) as { text?: string };
  const clean = (text ?? '').trim().slice(0, 1000);
  if (!clean) return fail('Transcript text is empty.');

  await saveTranscriptLine(gate.admin, id, c.name, clean);
  return ok({ ok: true });
}

/** Cross-browser fallback: transcribes a recorded audio chunk using Deepgram Nova-2. */
async function transcribeAudio(c: Ctx, id: string) {
  const key = process.env.DEEPGRAM_API_KEY ?? '';
  if (!key || /^your-/i.test(key)) {
    return ok({ ok: true, transcript: '', configured: false });
  }
  const gate = await requireTranscriber(c, id);
  if ('err' in gate) return gate.err;
  if ('paused' in gate) return ok({ ok: true, transcript: '', paused: true, configured: true });

  const form = await c.req.formData();
  const audio = form.get('audio');
  if (!(audio instanceof File)) return fail('No audio chunk received.');
  if (audio.size < 256) return ok({ ok: true, transcript: '', configured: true });
  if (audio.size > 5 * 1024 * 1024) return fail('Audio chunk too large.');

  const buf = await audio.arrayBuffer();
  const res = await fetch('https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&punctuate=true', {
    method: 'POST',
    headers: {
      Authorization: `Token ${key}`,
      'Content-Type': audio.type || 'audio/webm',
    },
    body: buf,
  });
  if (!res.ok) {
    console.error('[deepgram]', res.status, await res.text().catch(() => ''));
    return ok({ ok: false, transcript: '', configured: true });
  }
  const data = (await res.json()) as {
    results?: { channels?: { alternatives?: { transcript?: string }[] }[] };
  };
  const clean = (data.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? '').trim().slice(0, 1000);
  if (clean) await saveTranscriptLine(gate.admin, id, c.name, clean);
  return ok({ ok: true, transcript: clean, configured: true });
}

/** Records whether the signed-in user can attend a meeting (yes / no). */
async function setRsvp(c: Ctx, id: string) {
  const m = await getMeeting(c, id);
  if (!m) return fail('Meeting not found', 404);
  if (m.status === 'past') return fail('This meeting has already ended.', 400);

  const { rsvp } = (await c.req.json()) as { rsvp?: string };
  if (rsvp !== 'yes' && rsvp !== 'no') return fail('Reply must be "yes" or "no".');

  const admin = supabaseAdmin();
  const { data: existing } = await admin
    .from('meeting_participants')
    .select('id')
    .eq('meeting_id', id)
    .or(`user_id.eq.${c.user.id},email.eq."${c.email.replace(/"/g, '')}"`)
    .maybeSingle();

  if (existing) {
    check(
      await admin
        .from('meeting_participants')
        .update({ rsvp, user_id: c.user.id })
        .eq('id', (existing as { id: string }).id),
    );
  } else {
    check(
      await admin.from('meeting_participants').insert({
        meeting_id: id,
        user_id: c.user.id,
        email: c.email,
        name: c.name,
        initials: initialsOf(c.name),
        role: 'attendee',
        rsvp,
        access_status: m.waiting_room ? 'pending' : 'admitted',
      }),
    );
  }

  const all = check(await admin.from('meeting_participants').select('rsvp').eq('meeting_id', id)) as { rsvp: RsvpStatus }[];
  return ok({
    rsvp,
    counts: {
      yes: all.filter((p) => p.rsvp === 'yes').length,
      no: all.filter((p) => p.rsvp === 'no').length,
      pending: all.filter((p) => p.rsvp === 'pending').length,
    },
  });
}

/** Host only: turns AI notes on or off for the meeting. */
async function setAiNotes(c: Ctx, id: string) {
  const m = await getMeeting(c, id);
  if (!m) return fail('Meeting not found', 404);
  if (m.host_id !== c.user.id) return fail('Only the host can change AI notes settings.', 403);

  const { enabled } = (await c.req.json()) as { enabled?: boolean };
  const next = Boolean(enabled);
  check(
    await c.db
      .from('meetings')
      .update({ automation: { ...(m.automation ?? {}), notes: next } })
      .eq('id', id),
  );
  return ok({ aiNotes: next });
}

async function livekitToken(c: Ctx, id: string) {
  const apiKey = process.env.LIVEKIT_API_KEY ?? '';
  const apiSecret = process.env.LIVEKIT_API_SECRET ?? '';
  const url = process.env.NEXT_PUBLIC_LIVEKIT_URL ?? process.env.LIVEKIT_URL ?? '';
  const placeholder = (v: string) => !v || /^your-/i.test(v);
  if (placeholder(apiKey) || placeholder(apiSecret) || placeholder(url)) {
    return ok({ configured: false } satisfies LiveKitTokenResult);
  }

  const m = await getMeeting(c, id);
  if (!m) return fail('Meeting not found', 404);
  if (m.status === 'past' && m.expire_link) return fail('This meeting has ended.', 410);

  if (m.host_id !== c.user.id && m.waiting_room) {
    const { data: me } = await supabaseAdmin()
      .from('meeting_participants')
      .select('access_status')
      .eq('meeting_id', id)
      .or(`user_id.eq.${c.user.id},email.eq."${c.email.replace(/"/g, '')}"`)
      .maybeSingle();
    if ((me as { access_status?: string } | null)?.access_status !== 'admitted') {
      return fail('Waiting for host admission.', 403);
    }
  }

  const roomName = `contextos-${m.id}`;
  const at = new AccessToken(apiKey, apiSecret, {
    identity: c.user.id,
    name: c.name,
    metadata: JSON.stringify({ isHost: m.host_id === c.user.id }),
    ttl: '4h',
  });
  at.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  const token = await at.toJwt();
  return ok({ configured: true, token, url, roomName } satisfies LiveKitTokenResult);
}

/** Host only: admits or denies one participant (or all pending) in the waiting room. */
async function admitParticipant(c: Ctx, id: string) {
  const m = await getMeeting(c, id);
  if (!m) return fail('Meeting not found', 404);
  if (m.host_id !== c.user.id) return fail('Only the host can admit participants.', 403);

  const { participantId, all, allow } = (await c.req.json()) as {
    participantId?: string;
    all?: boolean;
    allow?: boolean;
  };
  const status = allow ? 'admitted' : 'denied';

  if (all) {
    check(
      await supabaseAdmin()
        .from('meeting_participants')
        .update({ access_status: status })
        .eq('meeting_id', id)
        .eq('access_status', 'pending'),
    );
    return ok({ ok: true });
  }

  if (!UUID.test(participantId ?? '')) return fail('Participant not found', 404);
  check(
    await supabaseAdmin()
      .from('meeting_participants')
      .update({ access_status: status })
      .eq('id', participantId!)
      .eq('meeting_id', id),
  );
  return ok({ ok: true });
}

/** Host only: mutes one/all participants or removes a participant from LiveKit and denies re-entry. */
async function moderateParticipant(c: Ctx, id: string) {
  const m = await getMeeting(c, id);
  if (!m) return fail('Meeting not found', 404);
  if (m.host_id !== c.user.id) return fail('Only the host can control meeting participants.', 403);

  const { action, identity } = (await c.req.json()) as {
    action?: 'mute' | 'mute_all' | 'remove';
    identity?: string;
  };
  if (action !== 'mute' && action !== 'mute_all' && action !== 'remove') {
    return fail('Invalid moderation action.');
  }
  if ((action === 'mute' || action === 'remove') && (!identity || identity === c.user.id)) {
    return fail('Pick a valid participant.');
  }

  const apiKey = process.env.LIVEKIT_API_KEY ?? '';
  const apiSecret = process.env.LIVEKIT_API_SECRET ?? '';
  const url = process.env.NEXT_PUBLIC_LIVEKIT_URL ?? process.env.LIVEKIT_URL ?? '';
  const roomName = `contextos-${m.id}`;

  if (apiKey && apiSecret && url && !/^your-/i.test(apiKey)) {
    const lkHost = url.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');
    const rsc = new RoomServiceClient(lkHost, apiKey, apiSecret);
    if (action === 'mute_all') {
      const participants = await rsc.listParticipants(roomName).catch(() => []);
      for (const p of participants) {
        if (p.identity === c.user.id) continue;
        for (const t of p.tracks ?? []) {
          if (t.type === TrackType.AUDIO && !t.muted) {
            await rsc.mutePublishedTrack(roomName, p.identity, t.sid, true).catch(() => {});
          }
        }
      }
    } else if (action === 'mute' && identity) {
      const p = await rsc.getParticipant(roomName, identity).catch(() => null);
      for (const t of p?.tracks ?? []) {
        if (t.type === TrackType.AUDIO && !t.muted) {
          await rsc.mutePublishedTrack(roomName, identity, t.sid, true).catch(() => {});
        }
      }
    } else if (action === 'remove' && identity) {
      await rsc.removeParticipant(roomName, identity).catch(() => {});
    }
  }

  if (action === 'remove' && identity) {
    await supabaseAdmin()
      .from('meeting_participants')
      .update({ access_status: 'denied' })
      .eq('meeting_id', id)
      .eq('user_id', identity);
  }

  return ok({ ok: true });
}
async function endMeeting(c: Ctx, id: string) {
  const m = await getMeeting(c, id);
  if (!m) return fail('Meeting not found', 404);
  if (m.host_id !== c.user.id) return fail('Only the host can end this meeting.', 403);
  if (m.status === 'past') return ok({ ok: true });
  const endedAt = new Date().toISOString();

  const [itemsRes, trRes, chatRes, peopleRes] = await Promise.all([
    c.db.from('live_items').select('kind,text').eq('meeting_id', id).order('id'),
    c.db.from('transcript_lines').select('speaker,text').eq('meeting_id', id).order('id').limit(5000),
    c.db.from('chat_messages').select('sender_name,text').eq('meeting_id', id).order('id').limit(2000),
    c.db.from('meeting_participants').select('name,email,attended').eq('meeting_id', id),
  ]);
  const items = (check(itemsRes) as { kind: string; text: string }[]) ?? [];
  const transcript = ((check(trRes) as { speaker: string; text: string }[]) ?? []).map((l) => `${l.speaker}: ${l.text}`);
  const chatLines = ((check(chatRes) as { sender_name: string; text: string }[]) ?? []).map((l) => `${l.sender_name}: ${l.text}`);
  const people = (check(peopleRes) as { name: string; email: string; attended: boolean }[]) ?? [];
  let keyPoints = items.filter((i) => i.kind === 'keypoint').map((i) => i.text);
  const actions = items.filter((i) => i.kind === 'action').map((i) => i.text);

  // The AI writes the notes from everything said in the meeting
  const wantNotes = m.automation?.notes !== false;
  const hasContent = transcript.length + chatLines.length + items.length > 0;
  const meetingDate = new Date(m.starts_at).toISOString().slice(0, 10);
  const ai =
    wantNotes && hasContent
      ? await aiSummarizeMeeting({
          title: m.title,
          date: meetingDate,
          host: c.name,
          participants: people.map((p) => ({ name: p.name, email: p.email })),
          transcript,
          chat: chatLines,
          notes: items.map((i) => `${i.kind === 'action' ? 'Action' : 'Key point'}: ${i.text}`),
        })
      : null;

  if (ai) {
    keyPoints = ai.keyPoints.length ? ai.keyPoints : keyPoints;
    const byEmail = new Map(people.map((p) => [p.email.toLowerCase(), p]));
    const taskRows = ai.tasks.slice(0, 100).map((t) => {
      const owner = t.ownerEmail ? byEmail.get(t.ownerEmail.toLowerCase()) : undefined;
      const due = t.due && /^\d{4}-\d{2}-\d{2}$/.test(t.due) ? `${t.due}T17:00:00+05:30` : null;
      return {
        meeting_id: id,
        title: t.title.slice(0, 300),
        owner_email: owner?.email ?? c.email, // unclear owner: the host follows up
        owner_name: owner?.name ?? 'Unassigned (host)',
        due_at: due,
        created_by_ai: true,
      };
    });
    if (taskRows.length) {
      const { error } = await c.db.from('tasks').insert(taskRows);
      if (error) console.error('[end] tasks:', error.message);
    }
    const when = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const decisionRows = ai.decisions.slice(0, 50).map((d) => ({
      meeting_id: id,
      question: d.question.slice(0, 300),
      decision: d.decision,
      why: d.why,
      alternatives: d.alternatives,
      history: [{ date: when, kind: 'Meeting', text: `Decided in ${m.title}` }],
    }));
    if (decisionRows.length) {
      const { error } = await c.db.from('decisions').insert(decisionRows);
      if (error) console.error('[end] decisions:', error.message);
    }
  }

  const subject = ai?.followUp.subject || `Notes from ${m.title}`;
  const body = ai?.followUp.body || [
    'Hi {{name}},',
    '',
    `Here are the notes from "${m.title}".`,
    keyPoints.length ? `\nKey points:\n${keyPoints.map((k) => `- ${k}`).join('\n')}` : '',
    actions.length ? `\nAction items:\n${actions.map((k) => `- ${k}`).join('\n')}` : '',
    '',
    'Sent with ContextOS',
  ]
    .filter((l) => l !== '')
    .join('\n');

  check(
    await c.db.from('meeting_notes').upsert({
      meeting_id: id,
      conclusion: ai?.conclusion ?? '',
      key_points: keyPoints,
      ai_generated: !!ai,
      follow_up_subject: subject,
      follow_up_body: body,
      status: 'draft',
    }),
  );

  // Mark it ended only now, so everyone's live page moves to a recap that is already written
  check(await c.db.from('meetings').update({ status: 'past', ended_at: endedAt }).eq('id', id));

  // Email the notes (only if there is something to send and the host left it switched on)
  const wantEmail = m.automation?.emailNotes !== false;
  if (wantEmail && isEmailConfigured && (ai || keyPoints.length || actions.length)) {
    const results = await sendEmails(
      people.map((p) => ({ to: p.email, subject, text: fillTemplate(body, { name: p.name.split(' ')[0] || 'there' }) })),
    );
    await logEmails('recap', id, c.user.id, subject, results);
    if (results.some((r) => r.ok)) {
      await c.db.from('meeting_notes').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('meeting_id', id);
    }
  }
  return ok({ ok: true });
}

async function recap(c: Ctx, id: string) {
  const m = await getMeeting(c, id);
  if (!m) return fail('Meeting not found', 404);
  const notes = check(await c.db.from('meeting_notes').select('*').eq('meeting_id', id).maybeSingle()) as NotesRow | null;
  if (!notes) return fail('The notes for this meeting are not ready yet.', 404);

  const [people, tasks, log] = await Promise.all([
    c.db.from('meeting_participants').select('email,attended').eq('meeting_id', id),
    c.db.from('tasks').select('*').eq('meeting_id', id).order('due_at'),
    c.db.from('email_log').select('to_email').eq('ref_id', id).eq('kind', 'recap').eq('status', 'sent'),
  ]);
  const list = (check(people) as { email: string; attended: boolean }[]) ?? [];
  const sentTo = new Set(((log.data ?? []) as { to_email: string }[]).map((r) => r.to_email));
  const attended = list.filter((p) => p.attended);
  const end = m.ended_at ? new Date(m.ended_at).getTime() : Date.now();

  const data: Recap = {
    meeting: toMeeting(m, true),
    durationMin: Math.max(1, Math.round((end - new Date(m.starts_at).getTime()) / 60_000)),
    attended: attended.length,
    conclusion:
      notes.conclusion ||
      (notes.key_points.length
        ? isAIConfigured
          ? 'Key points below.'
          : 'Summary below. A written conclusion will appear here once the AI is connected.'
        : 'No notes were captured in this meeting.'),
    keyPoints: notes.key_points ?? [],
    actions: ((check(tasks) as TaskRow[]) ?? []).map((t) => toTask(t, c.email, m.title)),
    followUp: { subject: notes.follow_up_subject ?? `Notes from ${m.title}`, body: notes.follow_up_body ?? '' },
    autoSent: {
      attendees: attended.filter((p) => sentTo.has(p.email)).length,
      missed: list.filter((p) => !p.attended && sentTo.has(p.email)).length,
    },
  };
  return ok(data);
}

// ---------- tasks ----------
async function listTasks(c: Ctx) {
  const rows = check(await c.db.from('tasks').select('*, meetings(title)').order('due_at', { ascending: true, nullsFirst: false })) as TaskRow[];
  return ok(rows.map((t) => toTask(t, c.email)));
}

async function setTaskDone(c: Ctx, id: string) {
  if (!UUID.test(id)) return fail('Task not found', 404);
  const body = (await c.req.json()) as { done?: boolean; title?: string; due?: string | null };
  const updates: Record<string, unknown> = {};
  if (typeof body.done === 'boolean') updates.done = body.done;
  if (typeof body.title === 'string') {
    const clean = body.title.trim().slice(0, 300);
    if (!clean) return fail('Task title cannot be empty.');
    updates.title = clean;
  }
  if (body.due !== undefined) {
    if (!body.due) updates.due_at = null;
    else {
      const d = new Date(body.due);
      if (Number.isNaN(d.getTime())) return fail('Invalid due date.');
      updates.due_at = d.toISOString();
    }
  }
  if (!Object.keys(updates).length) return fail('Nothing to update.');

  const row = check(
    await c.db.from('tasks').update(updates).eq('id', id).select('*, meetings(title)').maybeSingle(),
  ) as TaskRow | null;
  return row ? ok(toTask(row, c.email)) : fail("Task not found, or you can't change it.", 404);
}

async function createTask(c: Ctx) {
  const input = (await c.req.json()) as CreateTaskInput;
  const title = (input.title ?? '').trim().slice(0, 300);
  if (!title) return fail('Task title is required.');
  if (!UUID.test(input.meetingId ?? '')) return fail('Pick a valid meeting for this task.');

  const ownerEmail = (input.ownerEmail ?? '').trim().toLowerCase() || c.email;
  if (!/\S+@\S+\.\S+/.test(ownerEmail)) return fail('Enter a valid owner email.');

  const dueAt = input.due ? new Date(input.due) : null;
  if (dueAt && Number.isNaN(dueAt.getTime())) return fail('Invalid due date.');

  const { data: prof } = await c.db.from('profiles').select('full_name').eq('email', ownerEmail).maybeSingle();
  const ownerName = (prof as { full_name?: string } | null)?.full_name || nameFromEmail(ownerEmail);

  const { data: row, error } = await c.db
    .from('tasks')
    .insert({
      meeting_id: input.meetingId,
      title,
      owner_email: ownerEmail,
      owner_name: ownerName,
      due_at: dueAt ? dueAt.toISOString() : null,
      created_by_ai: false,
    })
    .select('*, meetings(title)')
    .single();

  if (error) {
    return fail(
      error.code === '42501' ? 'Only the meeting host can add tasks to that meeting.' : error.message,
      error.code === '42501' ? 403 : 400,
    );
  }
  return ok(toTask(row as TaskRow, c.email));
}

async function deleteTask(c: Ctx, id: string) {
  if (!UUID.test(id)) return fail('Task not found', 404);
  const { data, error } = await c.db.from('tasks').delete().eq('id', id).select('id').maybeSingle();
  if (error) return fail(error.message, 403);
  return data ? ok({ ok: true }) : fail('Only the meeting host can delete this task.', 403);
}

// ---------- broadcast ----------
const SAMPLE: Recipient[] = [
  { name: 'Aarav Sharma', email: 'aarav.sharma@example.edu' },
  { name: 'Diya Mehta', email: 'diya.mehta@example.edu' },
  { name: 'Kabir Singh', email: 'kabir.singh@example.edu' },
];

async function parse(c: Ctx) {
  const file = (await c.req.formData()).get('file');
  if (!(file instanceof File)) return fail('No file received');
  if (file.size > 5 * 1024 * 1024) return fail('The file is larger than 5 MB.');
  try {
    return ok(await parseRecipients(file));
  } catch (e) {
    return fail((e as Error).message);
  }
}

/** The AI writes the email (keeping {{name}} so every copy is personal); plain template without it. */
async function draft(c: Ctx) {
  if (isRateLimited(c.user.id, 'draft', 20, 60_000)) {
    return fail('Too many AI draft requests. Please wait a minute.', 429);
  }
  const { instruction, recipients } = (await c.req.json()) as { instruction?: string; recipients?: Recipient[] };
  const text = (instruction ?? '').trim();
  if (!text) return fail('Tell the AI what the email should say.');
  if (text.length > 4000) return fail('Keep the instruction under 4,000 characters.');

  const columns = Object.keys(recipients?.[0]?.extra ?? {}).map((k) => k.toLowerCase());
  const ai = await aiDraftEmail(text, columns, c.name);
  if (ai?.subject && ai.body) return ok({ subject: ai.subject.slice(0, 200), body: ai.body } satisfies EmailDraft);

  const data: EmailDraft = {
    subject: text.split(/[.!?\n]/)[0].slice(0, 80) || 'Message from ContextOS',
    body: `Hi {{name}},\n\n${text}\n\nThank you,\n${c.name}`,
  };
  return ok(data);
}

async function sendBroadcast(c: Ctx) {
  if (isRateLimited(c.user.id, 'sendBroadcast', 5, 60_000)) {
    return fail('Too many broadcast sends. Please wait a minute.', 429);
  }
  const { draft, recipients, scheduledAt, meeting } = (await c.req.json()) as {
    draft?: EmailDraft;
    recipients?: Recipient[];
    scheduledAt?: string;
    meeting?: BroadcastMeetingInput;
  };
  if (!draft?.subject?.trim() || !draft.body?.trim()) return fail('The email needs a subject and a message.');
  const list = (recipients ?? []).filter((r) => /\S+@\S+\.\S+/.test(r.email ?? ''));
  if (!list.length) return fail('There is nobody to send to.');
  if (list.length > 2000) return fail('Send to at most 2,000 people at a time.');
  if (!isEmailConfigured) return fail('Email is not set up yet. Add EMAIL_USER and EMAIL_PASS to .env.local.', 503);

  let finalBody = draft.body;
  let attachedMeeting: SendResult['meeting'];
  if (meeting?.startsAt) {
    const meetingAt = parseInputDate(meeting.startsAt);
    if (Number.isNaN(meetingAt.getTime())) return fail('Pick a valid date and time for the meeting.');
    const mTitle = (meeting.title ?? '').trim().slice(0, 200) || draft.subject.trim().slice(0, 200);
    let created: MeetingRow | null = null;
    for (let i = 0; i < 5 && !created; i++) {
      const res = await c.db
        .from('meetings')
        .insert({
          title: mTitle,
          code: makeCode(),
          starts_at: meetingAt.toISOString(),
          status: meetingAt.getTime() <= Date.now() + 60_000 ? 'live' : 'upcoming',
          host_id: c.user.id,
          require_sign_in: true,
          waiting_room: false,
          expire_link: true,
          automation: { invitations: false, replies: true, reminders: true, notes: true, emailNotes: true },
        })
        .select('*')
        .single();
      if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
      created = (res.data as MeetingRow) ?? null;
    }
    if (!created) throw new Error('Could not create a meeting code. Please try again.');

    const seenEmails = new Set<string>([c.email]);
    const people = [
      {
        meeting_id: created.id,
        user_id: c.user.id,
        email: c.email,
        name: c.name,
        initials: initialsOf(c.name),
        role: 'host',
        access_status: 'admitted',
        rsvp: 'yes',
      },
    ];
    for (const r of list) {
      const em = r.email.trim().toLowerCase();
      if (!em || seenEmails.has(em)) continue;
      seenEmails.add(em);
      const n = (r.name || nameFromEmail(em)).trim();
      people.push({
        meeting_id: created.id,
        user_id: null as unknown as string,
        email: em,
        name: n,
        initials: initialsOf(n),
        role: 'attendee',
        access_status: 'admitted',
        rsvp: 'pending',
      });
    }
    check(await c.db.from('meeting_participants').upsert(people, { onConflict: 'meeting_id,email', ignoreDuplicates: true }));

    const joinUrl = `${c.req.nextUrl.origin}/meetings/${created.id}/live`;
    const whenStr = meetingAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
    attachedMeeting = { id: created.id, code: created.code, joinUrl };
    if (!finalBody.includes(joinUrl)) {
      finalBody = `${finalBody.trimEnd()}\n\nMeeting: ${mTitle}\nWhen: ${whenStr}\nJoin here: ${joinUrl}\nMeeting code: ${created.code}`;
    }
  }

  if (scheduledAt) {
    const when = parseInputDate(scheduledAt);
    if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
      return fail('Pick a valid future date and time to schedule this broadcast.');
    }
    check(
      await c.db.from('broadcasts').insert({
        title: draft.subject.slice(0, 200),
        subject: draft.subject,
        body: finalBody,
        audience: `${list.length} recipients`,
        recipients_count: list.length,
        recipients: list,
        status: 'scheduled',
        scheduled_at: when.toISOString(),
        created_by: c.user.id,
      }),
    );
    return ok({
      sent: 0,
      failed: 0,
      scheduled: true,
      scheduledAt: when.toISOString(),
      ...(attachedMeeting ? { meeting: attachedMeeting } : {}),
    } satisfies SendResult);
  }

  const bc = check(
    await c.db
      .from('broadcasts')
      .insert({ title: draft.subject.slice(0, 200), subject: draft.subject, body: finalBody, audience: `${list.length} recipients`, recipients_count: 0, status: 'draft', created_by: c.user.id })
      .select('id')
      .single(),
  ) as { id: string };

  const results = await sendEmails(
    list.map((r) => {
      const vars: Record<string, string> = { name: (r.name || nameFromEmail(r.email)).split(' ')[0] };
      for (const [k, v] of Object.entries(r.extra ?? {})) vars[k.toLowerCase()] = v;
      return { to: r.email.trim(), subject: fillTemplate(draft.subject, vars), text: fillTemplate(finalBody, vars) };
    }),
  );
  await logEmails('broadcast', bc.id, c.user.id, draft.subject, results);
  const sent = results.filter((r) => r.ok).length;
  await c.db
    .from('broadcasts')
    .update({ recipients_count: sent, status: sent ? 'sent' : 'draft', sent_at: new Date().toISOString() })
    .eq('id', bc.id);

  const data: SendResult = { sent, failed: results.length - sent, ...(attachedMeeting ? { meeting: attachedMeeting } : {}) };
  return ok(data);
}

async function broadcastLogs(c: Ctx) {
  const rows = check(
    await c.db
      .from('broadcasts')
      .select('id,title,audience,status,sent_at,recipients_count')
      .order('created_at', { ascending: false })
      .limit(10),
  ) as { id: string; title: string; audience: string; status: 'draft' | 'scheduled' | 'sent'; sent_at: string; recipients_count: number }[];

  const ids = rows.map((r) => r.id);
  const failedMap = new Map<string, number>();
  if (ids.length) {
    const { data: logs } = await c.db
      .from('email_log')
      .select('ref_id')
      .eq('kind', 'broadcast')
      .eq('status', 'failed')
      .in('ref_id', ids);
    for (const l of (logs ?? []) as { ref_id: string }[]) {
      failedMap.set(l.ref_id, (failedMap.get(l.ref_id) ?? 0) + 1);
    }
  }

  const data: BroadcastLog[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    audience: r.audience,
    status: r.status,
    sentAt: r.sent_at,
    sentCount: r.recipients_count,
    failedCount: failedMap.get(r.id) ?? 0,
  }));
  return ok(data);
}

// ---------- knowledge ----------
async function suggestions(c: Ctx) {
  const rows = check(await c.db.from('decisions').select('question,decision').order('decided_at', { ascending: false }).limit(4)) as Pick<DecisionRow, 'question' | 'decision'>[];
  return ok(rows.map((r) => r.question || `Why: ${r.decision}`));
}

async function recentDecisions(c: Ctx) {
  const rows = check(
    await c.db.from('decisions').select('id,question,decision,meetings(title)').order('decided_at', { ascending: false }).limit(5),
  ) as unknown as Pick<DecisionRow, 'id' | 'question' | 'decision' | 'meetings'>[];
  const data: RecentDecision[] = rows.map((r) => ({
    id: r.id,
    question: r.question || `Why: ${r.decision}`,
    decision: r.decision,
    meeting: r.meetings?.title ?? 'Meeting',
  }));
  return ok(data);
}

/** Keyword match over saved decisions. The AI (step 5) will replace this with real search. */
async function ask(c: Ctx) {
  if (isRateLimited(c.user.id, 'ask', 30, 60_000)) {
    return fail('Too many questions. Please wait a minute.', 429);
  }
  const { question } = (await c.req.json()) as { question?: string };
  const words = (question ?? '').toLowerCase().split(/\W+/).filter((w) => w.length > 3 && w !== 'why:');
  if (!words.length) return ok(null);
  const rows = check(await c.db.from('decisions').select('*, meetings(title)').order('decided_at', { ascending: false }).limit(500)) as DecisionRow[];

  let best: DecisionRow | null = null;

  // The AI understands the question even when the words differ; keyword match is the fallback
  const picked = await aiPickDecision(
    question!.slice(0, 1000),
    rows.map((r) => ({ id: r.id, text: `${r.question ?? ''} ${r.decision} — ${r.why}`.slice(0, 400) })),
  );
  if (picked !== undefined) {
    best = rows.find((r) => r.id === picked) ?? null;
    if (!best) return ok(null);
  }

  let score = 0;
  for (const r of best ? [] : rows) {
    const hay = `${r.question ?? ''} ${r.decision} ${r.why}`.toLowerCase();
    const s = words.filter((w) => hay.includes(w)).length;
    if (s > score) {
      score = s;
      best = r;
    }
  }
  if (!best) return ok(null);
  const history = best.history?.length
    ? best.history
    : [{ date: new Date(best.decided_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), kind: 'Meeting' as const, text: `Decided in ${best.meetings?.title ?? 'a meeting'}` }];
  const answer: KnowledgeAnswer = { decision: best.decision, why: best.why, alternatives: best.alternatives, history };
  return ok(answer);
}

async function createDecision(c: Ctx) {
  const input = (await c.req.json()) as CreateDecisionInput;
  const decision = (input.decision ?? '').trim().slice(0, 1000);
  const why = (input.why ?? '').trim().slice(0, 2000);
  const alternatives = (input.alternatives ?? '').trim().slice(0, 1000);
  const question = (input.question ?? '').trim().slice(0, 300) || `Why: ${decision.slice(0, 120)}`;
  if (!decision || !why) return fail('Decision and reasoning are required.');
  if (!UUID.test(input.meetingId ?? '')) return fail('Pick a valid meeting.');

  const m = await getMeeting(c, input.meetingId);
  if (!m) return fail('Meeting not found', 404);
  const when = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

  const { data: row, error } = await c.db
    .from('decisions')
    .insert({
      meeting_id: input.meetingId,
      question,
      decision,
      why,
      alternatives,
      history: [{ date: when, kind: 'Meeting', text: `Recorded from ${m.title}` }],
    })
    .select('id,question,decision,meetings(title)')
    .single();

  if (error) {
    return fail(
      error.code === '42501' ? 'Only the meeting host can record decisions for that meeting.' : error.message,
      error.code === '42501' ? 403 : 400,
    );
  }
  const r = row as unknown as Pick<DecisionRow, 'id' | 'question' | 'decision' | 'meetings'>;
  return ok({
    id: r.id,
    question: r.question || question,
    decision: r.decision,
    meeting: r.meetings?.title ?? m.title,
  } satisfies RecentDecision);
}

// ---------- profile ----------
async function profileStats(c: Ctx) {
  const [hosted, attended, doneTasks, openTasks] = await Promise.all([
    c.db.from('meetings').select('id', { count: 'exact', head: true }).eq('host_id', c.user.id),
    c.db.from('meeting_participants').select('id', { count: 'exact', head: true }).eq('user_id', c.user.id).eq('attended', true),
    c.db.from('tasks').select('id', { count: 'exact', head: true }).eq('owner_email', c.email).eq('done', true),
    c.db.from('tasks').select('id', { count: 'exact', head: true }).eq('owner_email', c.email).eq('done', false),
  ]);
  return {
    meetingsHosted: hosted.count ?? 0,
    meetingsAttended: attended.count ?? 0,
    tasksDone: doneTasks.count ?? 0,
    tasksOpen: openTasks.count ?? 0,
  };
}

async function getProfile(c: Ctx) {
  const [row, stats] = await Promise.all([
    c.db.from('profiles').select('email,full_name,role,initials,avatar_url').eq('id', c.user.id).single(),
    profileStats(c),
  ]);
  const p = check(row) as { email: string; full_name: string; role: string; initials: string; avatar_url: string | null };
  const hasPassword =
    c.user.identities?.some((i) => i.provider === 'email') ?? c.user.app_metadata?.provider === 'email';
  const data: Profile = {
    email: p.email,
    fullName: p.full_name,
    role: p.role,
    initials: p.initials,
    avatarUrl: p.avatar_url,
    provider: (c.user.app_metadata?.provider as string | undefined) || 'email',
    hasPassword,
    stats,
  };
  return ok(data);
}

async function updateProfile(c: Ctx) {
  const { fullName, role, avatarUrl } = (await c.req.json()) as {
    fullName?: string;
    role?: string;
    avatarUrl?: string | null;
  };
  const cleanName = (fullName ?? '').trim().slice(0, 120);
  const cleanRole = (role ?? '').trim().slice(0, 120);
  if (!cleanName) return fail('Name cannot be empty.');

  const updates: Record<string, unknown> = {
    full_name: cleanName,
    initials: initialsOf(cleanName),
    role: cleanRole || 'member',
    updated_at: new Date().toISOString(),
  };

  if (avatarUrl !== undefined) {
    if (avatarUrl === null || avatarUrl === '') {
      updates.avatar_url = null;
    } else if (
      typeof avatarUrl === 'string' &&
      avatarUrl.length <= 250_000 &&
      (/^(https:\/\/|data:image\/(png|jpeg|jpg|webp);base64,)/i.test(avatarUrl))
    ) {
      updates.avatar_url = avatarUrl;
    } else {
      return fail('Invalid profile photo format or size.');
    }
  }

  const [row, stats] = await Promise.all([
    c.db
      .from('profiles')
      .update(updates)
      .eq('id', c.user.id)
      .select('email,full_name,role,initials,avatar_url')
      .single(),
    profileStats(c),
  ]);
  const p = check(row) as { email: string; full_name: string; role: string; initials: string; avatar_url: string | null };
  const hasPassword =
    c.user.identities?.some((i) => i.provider === 'email') ?? c.user.app_metadata?.provider === 'email';

  const data: Profile = {
    email: p.email,
    fullName: p.full_name,
    role: p.role,
    initials: p.initials,
    avatarUrl: p.avatar_url,
    provider: (c.user.app_metadata?.provider as string | undefined) || 'email',
    hasPassword,
    stats,
  };
  return ok(data);
}
