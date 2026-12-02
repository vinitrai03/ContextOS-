'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { day } from '@/lib/format';

export default function RecapPage() {
  const { id } = useParams<{ id: string }>();
  const { data, setData, error } = useAsync(() => api.recap(id), [id]);

  const toggle = async (taskId: string, done: boolean) => {
    setData((d) => d && { ...d, actions: d.actions.map((t) => (t.id === taskId ? { ...t, done } : t)) });
    try {
      await api.setTaskDone(taskId, done);
    } catch {
      setData((d) => d && { ...d, actions: d.actions.map((t) => (t.id === taskId ? { ...t, done: !done } : t)) });
    }
  };

  return (
    <div className='page'>
      {error && <p className='err'>{error}</p>}
      {data && (
        <>
          <div className='lb' style={{ marginBottom: 16 }}>
            {data.meeting.title} · {day(data.meeting.startsAt)} · {data.durationMin} min · {data.attended} attended
          </div>
          <h1>
            The
            <br />
            <em>conclusion.</em>
          </h1>
          <p className='concl'>{data.conclusion}</p>

          <div className='g2'>
            <div className='card'>
              <h2>Key points</h2>
              {data.keyPoints.map((k) => (
                <div className='row' key={k}><div>{k}</div></div>
              ))}
            </div>
            <div className='card'>
              <h2>What you need to do</h2>
              {data.actions.map((t) => (
                <label className='task' key={t.id}>
                  <input type='checkbox' checked={t.done} onChange={(e) => toggle(t.id, e.target.checked)} />
                  <div>{t.title}<small>{t.owner} · by {day(t.due)}</small></div>
                </label>
              ))}

              {data.autoSent.attendees + data.autoSent.missed > 0 ? (
                <div className='auto'>
                  <span className='tag ok'>Sent automatically</span>
                  <p style={{ margin: '10px 0 0' }}>
                    The notes and conclusion were emailed to all {data.autoSent.attendees} attendees and the {data.autoSent.missed} invitees
                    who couldn&apos;t join. The tasks were added to everyone&apos;s list. Nobody had to send anything.
                  </p>
                </div>
              ) : (
                <div className='auto'>
                  <span className='tag'>Not emailed</span>
                  <p style={{ margin: '10px 0 0' }}>
                    These notes have not been emailed to anyone yet.
                  </p>
                </div>
              )}
              <details className='auto'>
                <summary>See the follow-up email the AI wrote</summary>
                <div className='mail' style={{ marginTop: 12 }}>{`Subject: ${data.followUp.subject}\n\n${data.followUp.body}`}</div>
              </details>
              <p style={{ margin: '18px 0 0' }}>
                <Link className='btn o' href='/knowledge'>See why these were decided</Link>
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
