'use client';
import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { when } from '@/lib/format';

export default function MeetingsPage() {
  const router = useRouter();
  const { data, setData, error } = useAsync(api.meetings);
  const [code, setCode] = useState('');
  const [joinError, setJoinError] = useState('');

  const rsvp = async (meetingId: string, reply: 'yes' | 'no') => {
    setData((d) => d && d.map((m) => (m.id === meetingId ? { ...m, myRsvp: reply } : m)));
    try {
      const res = await api.setRsvp(meetingId, reply);
      setData((d) => d && d.map((m) => (m.id === meetingId ? { ...m, myRsvp: res.rsvp, rsvp: res.counts } : m)));
    } catch {}
  };

  const join = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    try {
      const { id } = await api.joinByCode(code.trim());
      router.push(`/meetings/${id}/live`);
    } catch (err) {
      setJoinError((err as Error).message);
    }
  };

  return (
    <div className='page'>
      <div className='lb' style={{ marginBottom: 16 }}>Meetings</div>
      <h1>
        Every call,
        <br />
        <em>written up.</em>
      </h1>
      <p className='lede'>
        Anyone can start a meeting. The AI listens, keeps the key points, and writes the conclusion when you end the
        call.
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: joinError ? 8 : 28 }}>
        <Link className='btn' href='/meetings/new'>+ New meeting</Link>
        <form className='jn' onSubmit={join}>
          <input value={code} onChange={(e) => { setCode(e.target.value); setJoinError(''); }} placeholder='Enter a meeting code' aria-label='Meeting code' />
          <button className='btn o' type='submit'>Join</button>
        </form>
      </div>
      {joinError && <p className='err' style={{ marginBottom: 20 }}>{joinError}</p>}
      {error && <p className='err'>{error}</p>}

      {data && (
        <div className='card'>
          {data.map((m) => (
            <div className='row' key={m.id}>
              <div>
                {m.title}
                <small>
                  {when(m.startsAt)}
                  {m.attendees > 0 ? ` · ${m.attendees} ${m.status === 'past' ? 'attended' : 'attending'}` : ''}
                  {m.status !== 'past' && m.repliesEnabled !== false && m.rsvp
                    ? ` · ${m.rsvp.yes} going${m.rsvp.no ? `, ${m.rsvp.no} declined` : ''}${m.rsvp.pending ? `, ${m.rsvp.pending} pending` : ''}`
                    : ''}
                </small>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {m.status === 'live' && <span className='tag live'>Live now</span>}
                {m.status === 'past' && m.notesReady && <span className='tag ok'>Notes ready</span>}
                {m.status !== 'past' && m.repliesEnabled !== false && (
                  <>
                    <button
                      type='button'
                      className={m.myRsvp === 'yes' ? 'tag ok' : 'tg'}
                      style={{ cursor: 'pointer', background: 'transparent' }}
                      onClick={() => rsvp(m.id, 'yes')}
                    >
                      Going
                    </button>
                    <button
                      type='button'
                      className={m.myRsvp === 'no' ? 'tag live' : 'tg'}
                      style={{ cursor: 'pointer', background: 'transparent' }}
                      onClick={() => rsvp(m.id, 'no')}
                    >
                      Can&apos;t go
                    </button>
                  </>
                )}
                {m.status === 'past' ? (
                  <Link className='btn o s' href={`/meetings/${m.id}/recap`}>Read notes</Link>
                ) : (
                  <Link className={`btn s ${m.status === 'live' ? '' : 'o'}`} href={`/meetings/${m.id}/live`}>Join</Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
