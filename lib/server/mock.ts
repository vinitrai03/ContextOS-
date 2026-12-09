/**
 * MOCK BACKEND, used only while Supabase keys are missing from .env.local.
 * The real backend is lib/server/real.ts.
 * The request and response shapes are defined in lib/types.ts and must stay the same,
 * so the screens keep working. Every real handler should first check the signed-in user.
 *
 *   GET    /api/dashboard
 *   GET    /api/meetings                  POST /api/meetings         (create + AI sends invitations)
 *   POST   /api/meetings/join             { code }
 *   GET    /api/meetings/:id              (meeting + participants)
 *   GET    /api/meetings/:id/live         (Server-Sent Events: transcript, notes, chat)
 *   POST   /api/meetings/:id/chat         { text }
 *   POST   /api/meetings/:id/end          (ends call; AI writes recap and emails everyone)
 *   GET    /api/meetings/:id/recap
 *   GET    /api/tasks                     PATCH /api/tasks/:id       { done }
 *   GET    /api/broadcast/sample          POST /api/broadcast/parse  (multipart "file")
 *   POST   /api/broadcast/draft           { instruction, recipients }
 *   POST   /api/broadcast/send            { draft, recipients }
 *   GET    /api/knowledge/suggestions     POST /api/knowledge/ask    { question }
 */
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import readXlsxFile from 'read-excel-file/node';
import type {
  CreateMeetingInput,
  Dashboard,
  EmailDraft,
  KnowledgeAnswer,
  LiveEvent,
  Meeting,
  Participant,
  Recap,
  Recipient,
  Task,
} from '@/lib/types';


// ---------- mock data ----------
const at = (h: number, m = 0, plusDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + plusDays);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

const meetings: Meeting[] = [
  { id: 'm1', title: 'Placement briefing', startsAt: at(10, 30), status: 'live', attendees: 48, code: 'plc-mnts-brf' },
  { id: 'm2', title: 'Department review', startsAt: at(14), status: 'upcoming', attendees: 12, code: 'dep-revw-mtg' },
  { id: 'm3', title: 'Internship orientation', startsAt: at(11, 0, 2), status: 'upcoming', attendees: 0, code: 'int-orin-tat' },
  { id: 'm4', title: 'Semester planning', startsAt: at(15, 0, -7), status: 'past', attendees: 31, code: 'sem-plan-ing', notesReady: true },
  { id: 'm5', title: 'Alumni talk, cloud careers', startsAt: at(16, 0, -10), status: 'past', attendees: 140, code: 'alu-talk-clo', notesReady: true },
];

const participants: Participant[] = [
  { id: 'p1', name: 'Placement cell', initials: 'PC' },
  { id: 'p2', name: 'HOD, CSE', initials: 'HD' },
  { id: 'p3', name: 'Rohan', initials: 'RO' },
  { id: 'p4', name: 'You', initials: 'ME' },
];

const tasks: Task[] = [
  { id: 't1', title: 'Send your resume to the placement cell', owner: 'You', mine: true, due: at(17, 0, 3), source: 'Placement briefing', sourceMeetingId: 'm1', done: false },
  { id: 't2', title: 'Confirm your attendance by reply', owner: 'You', mine: true, due: at(17, 0, 4), source: 'Placement briefing', sourceMeetingId: 'm1', done: false },
  { id: 't3', title: 'Share the confirmed list with Infosys', owner: 'Placement cell', mine: false, due: at(17, 0, 5), source: 'Placement briefing', sourceMeetingId: 'm1', reminded: 'AI reminded them today', done: false },
  { id: 't4', title: 'Book the main auditorium for 12 November', owner: 'Admin office', mine: false, due: at(17, 0, 1), source: 'Placement briefing', sourceMeetingId: 'm1', reminded: 'AI reminded them yesterday', done: false },
  { id: 't5', title: 'Prepare the mock interview schedule', owner: 'Rohan', mine: false, due: at(17, 0, 6), source: 'Semester planning', sourceMeetingId: 'm4', done: false },
];

const mockProfile = {
  email: 'you@example.edu',
  fullName: 'You',
  role: 'Placement cell',
  initials: 'ME',
  avatarUrl: null as string | null,
  provider: 'email',
  hasPassword: true,
  stats: { meetingsHosted: 2, meetingsAttended: 4, tasksDone: 3, tasksOpen: 2 },
};

const sample: Recipient[] = [
  { name: 'Aarav Sharma', email: 'aarav.sharma@example.edu' },
  { name: 'Diya Mehta', email: 'diya.mehta@example.edu' },
  { name: 'Kabir Singh', email: 'kabir.singh@example.edu' },
  { name: 'Meera Nair', email: 'meera.nair@example.edu' },
  { name: 'Rohan Gupta', email: 'rohan.gupta@example.edu' },
  { name: 'Sana Khan', email: 'sana.khan@example.edu' },
];

const KB: (KnowledgeAnswer & { q: string })[] = [
  {
    q: 'Why is the minimum CGPA 6.5?',
    decision: 'Minimum CGPA is 6.5 with no active backlogs.',
    why: 'Infosys sets 6.5 as its own cutoff. The placement cell chose the same number for everyone, so no student is shortlisted by the college and then turned down by the company.',
    alternatives: 'A cutoff of 7.0 was suggested and rejected. It would have left out about 60 students who qualify for the company.',
    history: [
      { date: '20 Oct', kind: 'Email', text: 'Infosys sends its eligibility criteria' },
      { date: '24 Oct', kind: 'Meeting', text: 'Placement cell sync agrees on 6.5' },
      { date: 'Today', kind: 'Meeting', text: 'Announced in the placement briefing' },
      { date: 'Today', kind: 'Task', text: 'Students confirm attendance by Friday' },
    ],
  },
  {
    q: 'Why is confirmation due on Friday?',
    decision: 'Students confirm their attendance by Friday.',
    why: 'Infosys needs the final list on Saturday. Friday leaves one day for the placement cell to check the names and send the list.',
    alternatives: 'Confirming on Saturday morning was rejected because the list would reach the company late.',
    history: [
      { date: '22 Oct', kind: 'Email', text: 'Infosys asks for the final list by Saturday' },
      { date: 'Today', kind: 'Meeting', text: 'Deadline set in the placement briefing' },
      { date: 'Today', kind: 'Task', text: 'Placement cell shares the list on Saturday' },
    ],
  },
  {
    q: 'Why is the drive on 12 November?',
    decision: 'The drive is held on 12 November in the main auditorium.',
    why: 'It is after the mid-semester exams, so students are free, and the main auditorium is the only hall that fits the expected 200 students.',
    alternatives: '5 November was rejected because it clashes with the exams.',
    history: [
      { date: '18 Oct', kind: 'Email', text: 'Infosys offers three possible dates' },
      { date: '24 Oct', kind: 'Meeting', text: 'Placement cell picks 12 November' },
      { date: 'Today', kind: 'Task', text: 'Admin office books the auditorium' },
    ],
  },
];

const SCRIPT: { who: string; text: string; kp?: string; act?: string }[] = [
  { who: 'Placement cell', text: 'Welcome everyone. Today we cover the Infosys placement drive.' },
  { who: 'Placement cell', text: 'The drive is on 12 November in the main auditorium.', kp: 'The drive is on 12 November in the main auditorium.' },
  { who: 'Rohan', text: 'Is there a minimum CGPA?' },
  { who: 'Placement cell', text: 'Minimum CGPA is 6.5 with no active backlogs.', kp: 'Minimum CGPA is 6.5 with no active backlogs.' },
  { who: 'Placement cell', text: 'Everyone must confirm attendance by Friday.', act: 'Confirm attendance by Friday (all students)' },
  { who: 'HOD, CSE', text: 'Send resumes to the placement cell by Thursday.', act: 'Send resumes to the placement cell by Thursday' },
];

// ---------- helpers ----------
const ok = (data: unknown) => NextResponse.json(data);
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

function countInvited(text: string) {
  const m = /\((\d+)/.exec(text);
  if (m) return Number(m[1]);
  if (text.includes('@')) return text.split(/[,\s;]+/).filter((s) => s.includes('@')).length;
  return 212; // real backend: ask the AI / your directory who "all CSE third year" means
}

function makeCode() {
  const r = (n: number) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('');
  return `${r(3)}-${r(4)}-${r(3)}`;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export async function parseRecipients(file: File): Promise<Recipient[]> {
  let rows: unknown[][];
  if (file.name.toLowerCase().endsWith('.csv')) {
    rows = (await file.text()).split(/\r?\n/).filter((l) => l.trim().length > 0).map(splitCsvLine);
  } else {
    rows = (await readXlsxFile(Buffer.from(await file.arrayBuffer()))) as unknown[][];
  }
  if (rows.length < 2) throw new Error('The file has no rows');
  const head = rows[0].map((c) => String(c ?? '').trim().toLowerCase());
  const emailCol = head.findIndex((h) => h.includes('mail'));
  const nameCol = head.findIndex((h) => h.includes('name'));
  if (emailCol < 0) throw new Error('No email column found. Add a column named Email.');
  return rows
    .slice(1)
    .map((r) => {
      const email = String(r[emailCol] ?? '').trim();
      const extra: Record<string, string> = {};
      head.forEach((h, i) => {
        if (i !== emailCol && i !== nameCol && h) extra[h] = String(r[i] ?? '');
      });
      return { name: nameCol >= 0 ? String(r[nameCol] ?? '').trim() || email.split('@')[0] : email.split('@')[0], email, extra };
    })
    .filter((r) => /\S+@\S+\.\S+/.test(r.email));
}

function live(req: NextRequest) {
  const enc = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream({
    start(controller) {
      let i = 0;
      const send = (ev: LiveEvent) => controller.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`));
      const step = () => {
        const s = SCRIPT[i++];
        if (!s) return clearInterval(timer);
        send({ type: 'transcript', line: { id: String(i), speaker: s.who, text: s.text, highlight: Boolean(s.kp || s.act) } });
        if (s.kp) send({ type: 'keypoint', text: s.kp });
        if (s.act) send({ type: 'action', text: s.act });
      };
      step();
      timer = setInterval(step, 2600);
      req.signal.addEventListener('abort', () => {
        clearInterval(timer);
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      clearInterval(timer);
    },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
  });
}

// ---------- router ----------
export async function handleMock(req: NextRequest, path: string[]) {
  const [a, b, c] = path;
  const method = req.method;

  try {
    if (method === 'GET') {
      if (a === 'dashboard') {
        const data: Dashboard = {
          stats: { meetingsToday: 3, emailsThisWeek: 1284, notesWritten: 42 },
          upcoming: meetings.filter((m) => m.status !== 'past').slice(0, 3),
          broadcasts: [
            { id: 'b1', title: 'Infosys drive invitation', audience: '612 students', status: 'sent' },
            { id: 'b2', title: 'Fee reminder, semester 5', audience: '480 students', status: 'sent' },
            { id: 'b3', title: 'Exam timetable update', audience: '192 students', status: 'scheduled' },
          ],
        };
        return ok(data);
      }
      if (a === 'meetings' && !b) return ok(meetings);
      if (a === 'meetings' && b && !c) {
        const meeting = meetings.find((m) => m.id === b);
        return meeting ? ok({ meeting, participants, isHost: true, accessStatus: 'admitted', waiting: [], aiNotes: true }) : fail('Meeting not found', 404);
      }
      if (a === 'meetings' && b && c === 'live') return live(req);
      if (a === 'meetings' && b && c === 'recap') {
        const meeting = meetings.find((m) => m.id === b);
        if (!meeting) return fail('Meeting not found', 404);
        const recap: Recap = {
          meeting,
          durationMin: 35,
          attended: 48,
          conclusion: 'The Infosys drive is on 12 November. Eligible students (CGPA 6.5 or above, no backlogs) must confirm by Friday, and resumes go to the placement cell by Thursday.',
          keyPoints: SCRIPT.filter((s) => s.kp).map((s) => s.kp as string).concat('Resumes go to the placement cell by Thursday.'),
          actions: tasks.filter((t) => t.sourceMeetingId === 'm1'),
          followUp: {
            subject: 'Notes from the Placement briefing',
            body: 'Hi everyone,\n\nThanks for joining. Here is what we agreed:\n\n- The Infosys drive is on 12 November in the main auditorium.\n- You need a CGPA of 6.5 or above and no active backlogs.\n- Send your resume to the placement cell by Thursday.\n- Confirm your attendance by Friday.\n\nThe full notes and the reasoning are in ContextOS.\n\nPlacement Cell',
          },
          autoSent: { attendees: 48, missed: 12 },
        };
        return ok(recap);
      }
      if (a === 'tasks') return ok(tasks);
      if (a === 'broadcast' && b === 'sample') return ok(sample);
      if (a === 'broadcast' && b === 'logs')
        return ok([
          { id: 'b1', title: 'Infosys drive invitation', audience: '612 recipients', status: 'sent', sentAt: at(9, 0), sentCount: 612, failedCount: 0 },
        ]);
      if (a === 'knowledge' && b === 'suggestions') return ok(KB.map((k) => k.q));
      if (a === 'knowledge' && b === 'recent')
        return ok(KB.map((k, i) => ({ id: `d${i}`, question: k.q, decision: k.decision, meeting: k.history.find((h) => h.kind === 'Meeting')?.text ?? 'Meeting' })));
      if (a === 'profile') return ok(mockProfile);
    }

    if (method === 'POST') {
      if (a === 'meetings' && !b) {
        const input = (await req.json()) as CreateMeetingInput;
        const code = makeCode();
        const meeting: Meeting = {
          id: `m${meetings.length + 1}`,
          title: input.title.trim() || 'Untitled meeting',
          startsAt: input.when === 'later' && input.startsAt ? new Date(input.startsAt).toISOString() : new Date().toISOString(),
          status: input.when === 'now' ? 'live' : 'upcoming',
          attendees: 0,
          code,
        };
        meetings.unshift(meeting);
        const invited = countInvited(input.invite);
        const steps = [`Secure link created${input.access.requireSignIn ? ', sign-in required' : ''}`];
        if (input.automation.invitations) steps.push('Invitation written by the AI', `Invitation sent to ${invited} ${invited === 1 ? 'person' : 'people'}`);
        if (input.automation.replies) steps.push('Replies are being collected automatically');
        if (input.automation.reminders) steps.push('Reminders scheduled for 1 day and 15 minutes before');
        return ok({ meeting, joinUrl: `${req.nextUrl.origin}/meetings/${meeting.id}/live`, invited, steps });
      }
      if (a === 'meetings' && b === 'join') {
        const { code } = (await req.json()) as { code: string };
        const meeting = meetings.find((m) => m.code === code.trim().toLowerCase());
        if (!meeting) return fail('No meeting found with that code', 404);
        if (meeting.status === 'past') return fail('This meeting has ended and its code has expired.', 410);
        return ok({ id: meeting.id });
      }
      if (a === 'meetings' && b && c === 'chat') return ok({ ok: true }); // real: broadcast to the room
      if (a === 'meetings' && b && c === 'transcript') return ok({ ok: true });
      if (a === 'meetings' && b && c === 'transcribe') return ok({ ok: true, transcript: '', configured: false });
      if (a === 'meetings' && b && c === 'token') return ok({ configured: false });
      if (a === 'meetings' && b && c === 'admit') return ok({ ok: true });
      if (a === 'meetings' && b && c === 'moderate') return ok({ ok: true });
      if (a === 'meetings' && b && c === 'rsvp') {
        const { rsvp } = (await req.json()) as { rsvp?: 'yes' | 'no' };
        const meeting = meetings.find((m) => m.id === b);
        if (meeting && (rsvp === 'yes' || rsvp === 'no')) {
          meeting.myRsvp = rsvp;
          meeting.rsvp = meeting.rsvp ?? { yes: 1, no: 0, pending: 2 };
        }
        return ok({ rsvp: rsvp ?? 'yes', counts: meeting?.rsvp ?? { yes: 1, no: 0, pending: 0 } });
      }
      if (a === 'meetings' && b && c === 'end') {
        const meeting = meetings.find((m) => m.id === b);
        if (meeting) {
          meeting.status = 'past';
          meeting.notesReady = true;
        }
        return ok({ ok: true }); // real: stop recording, write the recap, email everyone
      }
      if (a === 'broadcast' && b === 'parse') {
        const file = (await req.formData()).get('file');
        if (!(file instanceof File)) return fail('No file received');
        return ok(await parseRecipients(file));
      }
      if (a === 'broadcast' && b === 'draft') {
        const { instruction } = (await req.json()) as { instruction: string };
        const draft: EmailDraft = {
          subject: instruction.split(/[.!?\n]/)[0].slice(0, 80) || 'Message from ContextOS',
          body: `Hi {{name}},\n\n${instruction.trim()}\n\nThank you,\nPlacement Cell`, // real: call your AI model here
        };
        return ok(draft);
      }
      if (a === 'broadcast' && b === 'send') {
        const { recipients, scheduledAt } = (await req.json()) as {
          draft: EmailDraft;
          recipients: Recipient[];
          scheduledAt?: string;
        };
        if (scheduledAt) return ok({ sent: 0, failed: 0, scheduled: true, scheduledAt });
        return ok({ sent: recipients.length, failed: 0 }); // real: send one email per recipient via Gmail API / SMTP
      }
      if (a === 'tasks' && !b) {
        const input = (await req.json()) as { title?: string; meetingId?: string; ownerEmail?: string; due?: string };
        const meeting = meetings.find((m) => m.id === input.meetingId);
        const task: Task = {
          id: `t${Date.now()}`,
          title: (input.title ?? '').trim() || 'Untitled task',
          owner: input.ownerEmail ? input.ownerEmail.split('@')[0] : 'You',
          mine: !input.ownerEmail || input.ownerEmail === mockProfile.email,
          due: input.due ? new Date(input.due).toISOString() : at(17, 0, 3),
          source: meeting?.title ?? 'Meeting',
          sourceMeetingId: meeting?.id,
          done: false,
        };
        tasks.unshift(task);
        return ok(task);
      }
      if (a === 'knowledge' && !b) {
        const input = (await req.json()) as { meetingId?: string; question?: string; decision?: string; why?: string; alternatives?: string };
        const meeting = meetings.find((m) => m.id === input.meetingId);
        const decision = (input.decision ?? '').trim();
        const question = (input.question ?? '').trim() || `Why: ${decision}`;
        KB.unshift({
          q: question,
          decision,
          why: (input.why ?? '').trim(),
          alternatives: (input.alternatives ?? '').trim(),
          history: [{ date: 'Today', kind: 'Meeting', text: `Recorded from ${meeting?.title ?? 'Meeting'}` }],
        });
        return ok({ id: `d${Date.now()}`, question, decision, meeting: meeting?.title ?? 'Meeting' });
      }
      if (a === 'knowledge' && b === 'ask') {
        const { question } = (await req.json()) as { question: string };
        const words = question.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
        let best: (typeof KB)[number] | null = null;
        let score = 0;
        for (const k of KB) {
          const hay = `${k.q} ${k.decision} ${k.why}`.toLowerCase();
          const s = words.filter((w) => hay.includes(w)).length;
          if (s > score) {
            score = s;
            best = k;
          }
        }
        if (!best) return ok(null);
        const { q: _q, ...answer } = best;
        void _q;
        return ok(answer);
      }
    }

    if (method === 'PATCH' && a === 'meetings' && b && c === 'notes') {
      const { enabled } = (await req.json()) as { enabled?: boolean };
      return ok({ aiNotes: Boolean(enabled) });
    }
    if (method === 'PATCH' && a === 'tasks' && b) {
      const task = tasks.find((t) => t.id === b);
      if (!task) return fail('Task not found', 404);
      const body = (await req.json()) as { done?: boolean; title?: string; due?: string | null };
      if (typeof body.done === 'boolean') task.done = body.done;
      if (typeof body.title === 'string' && body.title.trim()) task.title = body.title.trim();
      if (body.due) task.due = new Date(body.due).toISOString();
      return ok(task);
    }
    if (method === 'PATCH' && a === 'profile') {
      const { fullName, role, avatarUrl } = (await req.json()) as {
        fullName?: string;
        role?: string;
        avatarUrl?: string | null;
      };
      if (fullName?.trim()) mockProfile.fullName = fullName.trim();
      if (role !== undefined) mockProfile.role = role.trim() || 'member';
      if (avatarUrl !== undefined) mockProfile.avatarUrl = avatarUrl;
      return ok(mockProfile);
    }
    if (method === 'DELETE' && a === 'tasks' && b) {
      const idx = tasks.findIndex((t) => t.id === b);
      if (idx < 0) return fail('Task not found', 404);
      tasks.splice(idx, 1);
      return ok({ ok: true });
    }

    return fail('Not found', 404);
  } catch (e) {
    return fail((e as Error).message, 400);
  }
}

