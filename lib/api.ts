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
  LiveKitTokenResult,
  Meeting,
  MeetingDetail,
  Profile,
  RecentDecision,
  Recap,
  Recipient,
  RsvpStatus,
  SendResult,
  Task,
} from './types';

/**
 * Every call the frontend makes to the backend lives here.
 * To connect a real backend, either replace the handlers in app/api/[...path]/route.ts
 * or change BASE to your server's URL. The screens never need to change.
 */
const BASE = '/api';

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    let message = `${init?.method ?? 'GET'} ${path} failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {}
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  // Home
  dashboard: () => req<Dashboard>('/dashboard'),

  // Meetings
  meetings: () => req<Meeting[]>('/meetings'),
  meeting: (id: string) => req<MeetingDetail>(`/meetings/${id}`),
  meetingToken: (id: string) => req<LiveKitTokenResult>(`/meetings/${id}/token`, json('POST', {})),
  admitParticipant: (id: string, participantId: string, allow: boolean) =>
    req<{ ok: true }>(`/meetings/${id}/admit`, json('POST', { participantId, allow })),
  admitAll: (id: string, allow: boolean) =>
    req<{ ok: true }>(`/meetings/${id}/admit`, json('POST', { all: true, allow })),
  moderate: (id: string, action: 'mute' | 'mute_all' | 'remove', identity?: string) =>
    req<{ ok: true }>(`/meetings/${id}/moderate`, json('POST', { action, identity })),
  setAiNotes: (id: string, enabled: boolean) =>
    req<{ aiNotes: boolean }>(`/meetings/${id}/notes`, json('PATCH', { enabled })),
  setRsvp: (id: string, rsvp: 'yes' | 'no') =>
    req<{ rsvp: RsvpStatus; counts: { yes: number; no: number; pending: number } }>(`/meetings/${id}/rsvp`, json('POST', { rsvp })),
  joinByCode: (code: string) => req<{ id: string }>('/meetings/join', json('POST', { code })),
  createMeeting: (input: CreateMeetingInput) =>
    req<CreateMeetingResult>('/meetings', json('POST', input)),
  endMeeting: (id: string) => req<{ ok: true }>(`/meetings/${id}/end`, json('POST', {})),
  sendChat: (id: string, text: string) =>
    req<{ ok: true }>(`/meetings/${id}/chat`, json('POST', { text })),
  sendTranscript: (id: string, text: string) =>
    req<{ ok: true; paused?: boolean }>(`/meetings/${id}/transcript`, json('POST', { text })),
  transcribeAudio: (id: string, audio: Blob) => {
    const form = new FormData();
    form.append('audio', audio, 'chunk.webm');
    return req<{ ok: true; transcript: string; configured: boolean; paused?: boolean }>(`/meetings/${id}/transcribe`, {
      method: 'POST',
      body: form,
    });
  },
  recap: (id: string) => req<Recap>(`/meetings/${id}/recap`),
  /** Server-Sent Events stream: transcript, key points, action items, chat. */
  liveUrl: (id: string) => `${BASE}/meetings/${id}/live`,

  // Tasks
  tasks: () => req<Task[]>('/tasks'),
  createTask: (input: CreateTaskInput) => req<Task>('/tasks', json('POST', input)),
  setTaskDone: (id: string, done: boolean) => req<Task>(`/tasks/${id}`, json('PATCH', { done })),
  updateTask: (id: string, patch: { title?: string; due?: string | null }) =>
    req<Task>(`/tasks/${id}`, json('PATCH', patch)),
  deleteTask: (id: string) => req<{ ok: true }>(`/tasks/${id}`, { method: 'DELETE' }),

  // Broadcast
  sampleRecipients: () => req<Recipient[]>('/broadcast/sample'),
  broadcastLogs: () => req<BroadcastLog[]>('/broadcast/logs'),
  parseRecipients: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return req<Recipient[]>('/broadcast/parse', { method: 'POST', body: form });
  },
  draftEmail: (instruction: string, recipients: Recipient[]) =>
    req<EmailDraft>('/broadcast/draft', json('POST', { instruction, recipients })),
  sendBroadcast: (draft: EmailDraft, recipients: Recipient[], scheduledAt?: string, meeting?: BroadcastMeetingInput) =>
    req<SendResult>('/broadcast/send', json('POST', { draft, recipients, scheduledAt, meeting })),

  // Knowledge
  suggestions: () => req<string[]>('/knowledge/suggestions'),
  recentDecisions: () => req<RecentDecision[]>('/knowledge/recent'),
  ask: (question: string) => req<KnowledgeAnswer | null>('/knowledge/ask', json('POST', { question })),
  createDecision: (input: CreateDecisionInput) => req<RecentDecision>('/knowledge', json('POST', input)),

  // Profile
  profile: () => req<Profile>('/profile'),
  updateProfile: (input: { fullName: string; role: string; avatarUrl?: string | null }) =>
    req<Profile>('/profile', json('PATCH', input)),
};
