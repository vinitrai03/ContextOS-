export type MeetingStatus = 'live' | 'upcoming' | 'past';
export type RsvpStatus = 'pending' | 'yes' | 'no';

export type Meeting = {
  id: string;
  title: string;
  startsAt: string; // ISO date
  status: MeetingStatus;
  attendees: number;
  code: string;
  notesReady?: boolean;
  repliesEnabled?: boolean;
  myRsvp?: RsvpStatus;
  rsvp?: { yes: number; no: number; pending: number };
};

export type Participant = { id: string; name: string; initials: string };
export type WaitingPerson = { id: string; name: string; email: string; initials: string };
export type MeetingDetail = {
  meeting: Meeting;
  participants: Participant[];
  isHost?: boolean;
  accessStatus?: 'admitted' | 'pending' | 'denied';
  waiting?: WaitingPerson[];
  aiNotes?: boolean;
  livekit?: LiveKitTokenResult;
};

export type Task = {
  id: string;
  title: string;
  owner: string;
  mine: boolean;
  due: string; // ISO date
  source: string; // e.g. "Placement briefing"
  sourceMeetingId?: string;
  reminded?: string; // e.g. "AI reminded them today"
  done: boolean;
};

export type Recap = {
  meeting: Meeting;
  durationMin: number;
  attended: number;
  conclusion: string;
  keyPoints: string[];
  actions: Task[];
  followUp: { subject: string; body: string };
  autoSent: { attendees: number; missed: number };
};

export type Dashboard = {
  stats: { meetingsToday: number; emailsThisWeek: number; notesWritten: number };
  upcoming: Meeting[];
  broadcasts: { id: string; title: string; audience: string; status: 'sent' | 'scheduled' }[];
};

export type CreateMeetingInput = {
  title: string;
  when: 'now' | 'later';
  startsAt?: string;
  invite: string; // free text ("all CSE third year") or pasted emails; the AI resolves it
  access: { requireSignIn: boolean; waitingRoom: boolean; expireLink: boolean };
  automation: {
    invitations: boolean;
    replies: boolean;
    reminders: boolean;
    notes: boolean;
    emailNotes: boolean;
  };
};

export type CreateMeetingResult = {
  meeting: Meeting;
  joinUrl: string;
  invited: number;
  steps: string[]; // what the AI did, in order
};

export type LiveEvent =
  | { type: 'transcript'; line: { id: string; speaker: string; text: string; highlight?: boolean } }
  | { type: 'keypoint'; text: string }
  | { type: 'action'; text: string }
  | { type: 'chat'; from: string; text: string }
  | { type: 'end' };

export type Recipient = { name: string; email: string; extra?: Record<string, string> };
export type EmailDraft = { subject: string; body: string }; // body may contain {{name}}
export type BroadcastMeetingInput = { title?: string; startsAt: string };
export type SendResult = {
  sent: number;
  failed: number;
  scheduled?: boolean;
  scheduledAt?: string;
  meeting?: { id: string; code: string; joinUrl: string };
};

export type RecentDecision = { id: string; question: string; decision: string; meeting: string };

export type KnowledgeAnswer = {
  decision: string;
  why: string;
  alternatives: string;
  history: { date: string; kind: 'Email' | 'Meeting' | 'Task'; text: string }[];
};

export type Profile = {
  email: string;
  fullName: string;
  role: string;
  initials: string;
  avatarUrl?: string | null;
  provider?: string;
  hasPassword?: boolean;
  stats?: {
    meetingsHosted: number;
    meetingsAttended: number;
    tasksDone: number;
    tasksOpen: number;
  };
};

export type BroadcastLog = {
  id: string;
  title: string;
  audience: string;
  status: 'draft' | 'scheduled' | 'sent';
  sentAt: string;
  sentCount: number;
  failedCount: number;
};

export type CreateTaskInput = {
  title: string;
  meetingId: string;
  ownerEmail?: string;
  due?: string;
};

export type CreateDecisionInput = {
  meetingId: string;
  question?: string;
  decision: string;
  why: string;
  alternatives?: string;
};

export type LiveKitTokenResult =
  | { configured: false }
  | { configured: true; token: string; url: string; roomName: string };
