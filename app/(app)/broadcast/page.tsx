'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { when } from '@/lib/format';
import type { EmailDraft, Recipient } from '@/lib/types';

export default function BroadcastPage() {
  const { data: logs, setData: setLogs } = useAsync(api.broadcastLogs);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [fileName, setFileName] = useState('');
  const [instruction, setInstruction] = useState('');
  const [draft, setDraft] = useState<EmailDraft | null>(null);
  const [sendWhen, setSendWhen] = useState<'now' | 'later'>('now');
  const [scheduledAt, setScheduledAt] = useState('');
  const [attachMeeting, setAttachMeeting] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingStartsAt, setMeetingStartsAt] = useState('');
  const [createdMeeting, setCreatedMeeting] = useState<{ id: string; code: string; joinUrl: string } | null>(null);
  const [state, setState] = useState<'idle' | 'drafting' | 'sending' | 'sent' | 'scheduled'>('idle');
  const [error, setError] = useState('');
  const [sentCount, setSentCount] = useState(0);

  const run = async <T,>(fn: () => Promise<T>) => {
    setError('');
    try {
      return await fn();
    } catch (e) {
      setError((e as Error).message);
      setState('idle');
      return null;
    }
  };

  const load = async (name: string, get: () => Promise<Recipient[]>) => {
    const rows = await run(get);
    if (!rows) return;
    setRecipients(rows);
    setFileName(name);
    setDraft(null);
    setState('idle');
  };

  const writeEmails = async () => {
    setState('drafting');
    const d = await run(() => api.draftEmail(instruction, recipients));
    if (d) {
      setDraft(d);
      setState('idle');
    }
  };

  const send = async () => {
    if (!draft) return;
    if (attachMeeting && !meetingStartsAt) {
      setError('Pick a date and time for the ContextOS meeting.');
      return;
    }
    if (sendWhen === 'later' && !scheduledAt) {
      setError('Pick a date and time to schedule this broadcast.');
      return;
    }
    setState('sending');
    const isoSchedule = sendWhen === 'later' ? new Date(scheduledAt).toISOString() : undefined;
    const meetingOpt = attachMeeting
      ? { title: meetingTitle.trim() || undefined, startsAt: new Date(meetingStartsAt).toISOString() }
      : undefined;
    const res = await run(() => api.sendBroadcast(draft, recipients, isoSchedule, meetingOpt));
    if (res) {
      setSentCount(res.scheduled ? recipients.length : res.sent);
      setCreatedMeeting(res.meeting ?? null);
      setState(res.scheduled ? 'scheduled' : 'sent');
      api.broadcastLogs().then(setLogs).catch(() => {});
    }
  };

  const preview = draft
    ? `Subject: ${draft.subject}\n\n${draft.body.replace(/\{\{name\}\}/g, recipients[0]?.name.split(' ')[0] ?? '')}`
    : '';

  return (
    <div className='page'>
      <div className='lb' style={{ marginBottom: 16 }}>Broadcast</div>
      <h1>
        One list.
        <br />
        <em>One instruction.</em>
      </h1>
      <p className='lede'>
        Upload your Excel or CSV list, tell the AI what to say, and it writes a personal email for every recipient and
        sends them.
      </p>
      {error && <p className='err'>{error}</p>}

      <div className='steps'>
        <div className='card step'>
          <div className='n'>1</div>
          <h2>Upload the list</h2>
          <label className='drop'>
            <input
              type='file'
              accept='.xlsx,.csv'
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) load(f.name, () => api.parseRecipients(f));
              }}
            />
            <span>{fileName || 'Drop an Excel or CSV file here, or click to choose'}</span>
          </label>
          {recipients.length > 0 && (
            <>
              <table>
                <thead>
                  <tr><th>Name</th><th>Email</th></tr>
                </thead>
                <tbody>
                  {recipients.slice(0, 8).map((r) => (
                    <tr key={r.email}><td>{r.name}</td><td>{r.email}</td></tr>
                  ))}
                </tbody>
              </table>
              <p className='lb' style={{ margin: '12px 0 0' }}>{recipients.length} {recipients.length === 1 ? 'recipient' : 'recipients'} found</p>
            </>
          )}
        </div>

        <div className='card step'>
          <div className='n'>2</div>
          <h2>Tell the AI</h2>
          <textarea
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder='Tell the AI what this email is about, key dates, and any action needed…'
            aria-label='Instruction for the AI'
          />
          <p style={{ margin: '12px 0 0' }}>
            <button className='btn' type='button' onClick={writeEmails} disabled={!recipients.length || !instruction.trim() || state === 'drafting' || state === 'sending'}>
              {state === 'drafting' ? 'Writing…' : 'Write the emails'}
            </button>
          </p>
        </div>

        <div className='card step'>
          <div className='n'>3</div>
          <h2>Check and send</h2>
          {draft ? (
            <>
              <label className='lb' htmlFor='bc-subj'>Subject</label>
              <input
                id='bc-subj'
                className='in'
                value={draft.subject}
                onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                disabled={state === 'sending' || state === 'sent'}
                style={{ margin: '6px 0 12px' }}
              />
              <label className='lb' htmlFor='bc-body'>Message (keep {'{{name}}'})</label>
              <textarea
                id='bc-body'
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                disabled={state === 'sending' || state === 'sent'}
                style={{ marginTop: 6 }}
              />
              {recipients[0] && (
                <details style={{ marginTop: 10 }}>
                  <summary className='lb' style={{ cursor: 'pointer' }}>
                    Preview for {recipients[0].name}
                  </summary>
                  <div className='mail' style={{ marginTop: 8 }}>{preview}</div>
                </details>
              )}
              <p className='lb' style={{ margin: '12px 0 0' }}>Each recipient gets their own name in the email.</p>
              <div className='lb' style={{ marginTop: 14 }}>ContextOS meeting</div>
              <div className='seg'>
                <button type='button' aria-pressed={!attachMeeting} onClick={() => setAttachMeeting(false)} disabled={state === 'sending' || state === 'sent' || state === 'scheduled'}>
                  Email only
                </button>
                <button type='button' aria-pressed={attachMeeting} onClick={() => setAttachMeeting(true)} disabled={state === 'sending' || state === 'sent' || state === 'scheduled'}>
                  Schedule meeting
                </button>
              </div>
              {attachMeeting && (
                <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
                  <input
                    className='in'
                    value={meetingTitle}
                    onChange={(e) => setMeetingTitle(e.target.value)}
                    placeholder='Meeting title (optional — defaults to subject)'
                    disabled={state === 'sending' || state === 'sent' || state === 'scheduled'}
                  />
                  <label className='lb' htmlFor='bc-meeting-at' style={{ marginTop: 2 }}>Meeting date &amp; time</label>
                  <input
                    id='bc-meeting-at'
                    className='in'
                    type='datetime-local'
                    value={meetingStartsAt}
                    onChange={(e) => setMeetingStartsAt(e.target.value)}
                    disabled={state === 'sending' || state === 'sent' || state === 'scheduled'}
                    aria-label='Meeting date and time'
                  />
                  <p className='lb' style={{ margin: 0 }}>Adds everyone to the invite list and appends the join link &amp; code.</p>
                </div>
              )}
              <label className='opt' style={{ marginTop: 10 }}>
                <input
                  type='checkbox'
                  checked={sendWhen === 'later'}
                  onChange={(e) => setSendWhen(e.target.checked ? 'later' : 'now')}
                  disabled={state === 'sending' || state === 'sent' || state === 'scheduled'}
                />
                <div>
                  Schedule email send for later
                  <small>Leave unchecked to send the invitation email right now</small>
                </div>
              </label>
              {sendWhen === 'later' && (
                <div style={{ display: 'grid', gap: 6, marginBottom: 6 }}>
                  <label className='lb' htmlFor='bc-send-at'>Send email at</label>
                  <input
                    id='bc-send-at'
                    className='in'
                    type='datetime-local'
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    disabled={state === 'sending' || state === 'sent' || state === 'scheduled'}
                    aria-label='Schedule email send date and time'
                  />
                </div>
              )}
            </>
          ) : (
            <div className='mail'><span className='empty'>The email preview will appear here.</span></div>
          )}
          <div className='bar'><i style={{ width: state === 'sent' || state === 'scheduled' ? '100%' : state === 'sending' ? '60%' : '0%' }} /></div>
          <p style={{ margin: 0 }}>
            <button className='btn' type='button' onClick={send} disabled={!draft || state === 'sending' || state === 'sent' || state === 'scheduled'}>
              {state === 'sending'
                ? sendWhen === 'later' ? 'Scheduling…' : 'Sending…'
                : sendWhen === 'later' ? 'Schedule broadcast' : 'Send to everyone'}
            </button>
          </p>
          {state === 'sent' && <p style={{ margin: '12px 0 0' }}><b>All {sentCount} emails sent.</b></p>}
          {state === 'scheduled' && (
            <p style={{ margin: '12px 0 0' }}>
              <b>Scheduled for {sentCount} recipients.</b>
            </p>
          )}
          {createdMeeting && (
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
              <div className='lb'>Meeting scheduled · Code: <b style={{ color: 'var(--fg)' }}>{createdMeeting.code}</b></div>
              <div style={{ marginTop: 8 }}>
                <Link className='btn o s' href={`/meetings/${createdMeeting.id}/live`}>Open meeting →</Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {logs && logs.length > 0 && (
        <div className='card' style={{ marginTop: 24 }}>
          <h2>Recent broadcasts &amp; delivery log</h2>
          {logs.map((l) => (
            <div className='row' key={l.id}>
              <div>
                {l.title}
                <small>
                  {when(l.sentAt)} · {l.audience} · {l.sentCount} sent
                  {l.failedCount > 0 ? `, ${l.failedCount} failed` : ''}
                </small>
              </div>
              <span className={`tag ${l.failedCount > 0 ? '' : l.status === 'sent' ? 'ok' : ''}`}>
                {l.failedCount > 0 ? `${l.failedCount} failed` : l.status === 'sent' ? 'Sent' : l.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
