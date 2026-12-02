'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { when } from '@/lib/format';

const ROTATING_LINES = [
  'Meetings, mails.',
  'Notes, follow-ups.',
  'Promises, tasks.',
  'Decisions, context.',
];

export default function HomePage() {
  const { data, error } = useAsync(api.dashboard);
  const [lineIndex, setLineIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setLineIndex((curr) => {
        setPrevIndex(curr);
        return (curr + 1) % ROTATING_LINES.length;
      });
    }, 4000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className='page'>
      <div className='lb' style={{ marginBottom: 16 }}>Overview</div>
      <h1>
        <span className='rot-wrap'>
          {prevIndex !== null && (
            <span key={`out-${prevIndex}-${lineIndex}`} className='rot-word rot-out' aria-hidden='true'>
              {ROTATING_LINES[prevIndex]}
            </span>
          )}
          <span key={`in-${lineIndex}`} className={`rot-word ${prevIndex !== null ? 'rot-in' : ''}`}>
            {ROTATING_LINES[lineIndex]}
          </span>
        </span>
        <br />
        <em>Handled.</em>
      </h1>
      <p className='lede'>
        One place for scheduling, meetings, email and everything your organisation knows. The AI sets up the
        meetings, writes the emails, takes the notes, tracks who promised what, and remembers why each decision was
        made.
      </p>
      <Link className='btn' href='/meetings/new'>New meeting →</Link>{' '}
      <Link className='btn o' href='/broadcast'>New broadcast</Link>

      {error && <p className='err'>{error}</p>}
      {data && (
        <>
          <div className='stats'>
            <div className='stat'><b>{data.stats.meetingsToday}</b><span className='lb'>Meetings today</span></div>
            <div className='stat'><b>{data.stats.emailsThisWeek.toLocaleString()}</b><span className='lb'>Emails sent this week</span></div>
            <div className='stat'><b>{data.stats.notesWritten}</b><span className='lb'>Notes written by AI</span></div>
          </div>
          <div className='g2'>
            <div className='card'>
              <h2>Upcoming meetings</h2>
              {data.upcoming.map((m) => (
                <div className='row' key={m.id}>
                  <div>
                    {m.title}
                    <small>{when(m.startsAt)}</small>
                  </div>
                  {m.status === 'live' ? (
                    <Link className='tag live' href={`/meetings/${m.id}/live`}>Live now</Link>
                  ) : (
                    <Link className='tag' href={`/meetings/${m.id}/live`}>Upcoming</Link>
                  )}
                </div>
              ))}
            </div>
            <div className='card'>
              <h2>Recent broadcasts</h2>
              {data.broadcasts.map((b) => (
                <div className='row' key={b.id}>
                  <div>
                    {b.title}
                    <small>{b.audience} · Email</small>
                  </div>
                  <span className={`tag ${b.status === 'sent' ? 'ok' : ''}`}>{b.status === 'sent' ? 'Sent' : 'Scheduled'}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
