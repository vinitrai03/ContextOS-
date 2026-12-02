'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { day } from '@/lib/format';
import type { Task } from '@/lib/types';

type Filter = 'all' | 'mine' | 'wait';

export default function TasksPage() {
  const { data, setData, error } = useAsync(api.tasks);
  const [filter, setFilter] = useState<Filter>('all');

  const toggle = async (t: Task) => {
    const patch = (done: boolean) => setData((d) => d && d.map((x) => (x.id === t.id ? { ...x, done } : x)));
    patch(!t.done);
    try {
      await api.setTaskDone(t.id, !t.done);
    } catch {
      patch(t.done);
    }
  };

  const list = (data ?? []).filter((t) => filter === 'all' || (filter === 'mine' ? t.mine : !t.mine));
  const open = (data ?? []).filter((t) => !t.done).length;
  const soon = (data ?? []).filter((t) => !t.done && new Date(t.due).getTime() - Date.now() < 7 * 864e5).length;
  const done = (data ?? []).filter((t) => t.done).length;

  return (
    <div className='page'>
      <div className='lb' style={{ marginBottom: 16 }}>Tasks and commitments</div>
      <h1>
        Who promised
        <br />
        <em>what.</em>
      </h1>
      <p className='lede'>
        The AI picks out every task and promise from your meetings, assigns it to the right person, and reminds them
        by email before it&apos;s due.
      </p>
      {error && <p className='err'>{error}</p>}
      <div className='stats'>
        <div className='stat'><b>{open}</b><span className='lb'>Open</span></div>
        <div className='stat'><b>{soon}</b><span className='lb'>Due this week</span></div>
        <div className='stat'><b>{done}</b><span className='lb'>Done</span></div>
      </div>
      <div className='seg'>
        {(['all', 'mine', 'wait'] as Filter[]).map((f) => (
          <button key={f} type='button' aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'mine' ? 'Mine' : 'Waiting on others'}
          </button>
        ))}
      </div>
      <div className='card'>
        {list.length === 0 && <p className='empty' style={{ margin: 0 }}>Nothing here.</p>}
        {list.map((t) => (
          <label className='task' key={t.id}>
            <input type='checkbox' checked={t.done} onChange={() => toggle(t)} />
            <div>
              {t.title}
              <small>
                {t.owner} · due {day(t.due)} · from{' '}
                {t.sourceMeetingId ? (
                  <Link href={`/meetings/${t.sourceMeetingId}/recap`} style={{ textDecoration: 'underline', color: 'inherit' }}>
                    {t.source}
                  </Link>
                ) : (
                  t.source
                )}
                {t.reminded ? ` · ${t.reminded}` : ''}
              </small>
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}
