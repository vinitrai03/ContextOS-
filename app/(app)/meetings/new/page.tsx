'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import type { CreateMeetingInput, CreateMeetingResult } from '@/lib/types';

const SHORTCUTS = ['CSE third year (212 students)', 'All faculty (38 people)', 'Placement cell (6 people)'];

const AUTOMATION: { key: keyof CreateMeetingInput['automation']; title: string; note: string }[] = [
  { key: 'invitations', title: 'Write and send the invitations', note: 'By email, to everyone you named' },
  { key: 'replies', title: 'Collect replies', note: "Who can attend and who can't" },
  { key: 'reminders', title: 'Send reminders', note: '1 day and 15 minutes before' },
  { key: 'notes', title: 'Take notes and write the conclusion', note: 'While the meeting is running' },
  { key: 'emailNotes', title: 'Email the notes to everyone afterwards', note: "Including people who couldn't join" },
];

const ACCESS: { key: keyof CreateMeetingInput['access']; title: string; note: string }[] = [
  { key: 'requireSignIn', title: 'Secure link, sign-in required', note: 'Only invited people can join' },
  { key: 'waitingRoom', title: 'Waiting room', note: 'You admit each person yourself' },
  { key: 'expireLink', title: 'Link stops working after the meeting', note: 'Nobody can reuse it' },
];

export default function NewMeetingPage() {
  const [title, setTitle] = useState('Placement briefing');
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [startsAt, setStartsAt] = useState('');
  const [invite, setInvite] = useState('');
  const [access, setAccess] = useState<CreateMeetingInput['access']>({ requireSignIn: true, waitingRoom: false, expireLink: true });
  const [automation, setAutomation] = useState<CreateMeetingInput['automation']>({ invitations: true, replies: true, reminders: true, notes: true, emailNotes: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CreateMeetingResult | null>(null);
  const [shown, setShown] = useState(0);
  const [copied, setCopied] = useState('Copy');

  // Reveal the AI's steps one by one after the meeting is created
  useEffect(() => {
    if (!result || shown >= result.steps.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), 650);
    return () => clearTimeout(t);
  }, [result, shown]);

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.createMeeting({ title, when, startsAt: startsAt || undefined, invite: invite.trim() || SHORTCUTS[0], access, automation });
      setShown(0);
      setResult(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result?.joinUrl ?? '');
      setCopied('Copied');
    } catch {
      setCopied('Select and copy');
    }
  };

  const done = result && shown >= result.steps.length;

  return (
    <div className='page'>
      <div className='lb' style={{ marginBottom: 16 }}>New meeting</div>
      <h1>
        Start a meeting.
        <br />
        <em>The AI does the rest.</em>
      </h1>
      <p className='lede'>
        Anyone can create a meeting. Say who should join, and the AI sends the invitations, the reminders and the
        notes. Nothing to send by hand.
      </p>

      {!result ? (
        <div className='g2'>
          <div className='card'>
            <h2>Meeting details</h2>
            <label className='lb' htmlFor='mt'>Title</label>
            <input className='in' id='mt' value={title} onChange={(e) => setTitle(e.target.value)} style={{ margin: '6px 0 18px' }} />
            <div className='lb'>When</div>
            <div className='seg'>
              <button type='button' aria-pressed={when === 'now'} onClick={() => setWhen('now')}>Start now</button>
              <button type='button' aria-pressed={when === 'later'} onClick={() => setWhen('later')}>Schedule</button>
            </div>
            {when === 'later' && (
              <input className='in' type='datetime-local' value={startsAt} onChange={(e) => setStartsAt(e.target.value)} aria-label='Date and time' style={{ marginBottom: 18 }} />
            )}
            <label className='lb' htmlFor='who' style={{ display: 'block', marginTop: 14 }}>Who should join?</label>
            <input
              className='in'
              id='who'
              value={invite}
              onChange={(e) => setInvite(e.target.value)}
              placeholder='Tell the AI, like “all CSE third year”, or paste emails'
              style={{ margin: '6px 0 10px' }}
            />
            <div className='chips'>
              {SHORTCUTS.map((s) => (
                <button key={s} type='button' onClick={() => setInvite(s)}>{s.replace(/ \(.*\)/, '')}</button>
              ))}
            </div>
            {error && <p className='err'>{error}</p>}
            <button className='btn' type='button' onClick={create} disabled={busy} style={{ marginTop: 22 }}>
              {busy ? 'Creating…' : 'Create meeting and invite everyone →'}
            </button>
          </div>

          <div className='card'>
            <h2>The AI will automatically</h2>
            {AUTOMATION.map((o) => (
              <label className='opt' key={o.key}>
                <input type='checkbox' checked={automation[o.key]} onChange={(e) => setAutomation({ ...automation, [o.key]: e.target.checked })} />
                <div>{o.title}<small>{o.note}</small></div>
              </label>
            ))}
            <h2 style={{ marginTop: 24 }}>Who can get in</h2>
            {ACCESS.map((o) => (
              <label className='opt' key={o.key}>
                <input type='checkbox' checked={access[o.key]} onChange={(e) => setAccess({ ...access, [o.key]: e.target.checked })} />
                <div>{o.title}<small>{o.note}</small></div>
              </label>
            ))}
          </div>
        </div>
      ) : (
        <div className='card' style={{ maxWidth: 640 }}>
          <div className='lb'>Meeting ready</div>
          <h2 style={{ marginTop: 6 }}>{result.meeting.title}</h2>
          <div className='url'>
            <span>{result.joinUrl}</span>
            <button className='btn o s' type='button' onClick={copy}>{copied}</button>
          </div>
          <p className='lb' style={{ margin: '14px 0 0' }}>Code: <b style={{ color: 'var(--fg)' }}>{result.meeting.code}</b></p>
          <div className='bar'><i style={{ width: `${(shown / result.steps.length) * 100}%` }} /></div>
          {result.steps.slice(0, shown).map((s) => (
            <div className='row' key={s} style={{ padding: '8px 0' }}>
              <span>{s}</span>
              <span className='tag ok'>Done</span>
            </div>
          ))}
          {done && (
            <div style={{ marginTop: 18 }}>
              {when === 'now' ? (
                <Link className='btn' href={`/meetings/${result.meeting.id}/live`}>Start meeting now →</Link>
              ) : (
                <p style={{ margin: '0 0 12px' }}>Scheduled. Everyone has the details.</p>
              )}{' '}
              <Link className='btn o' href='/meetings'>Back to meetings</Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
