'use client';
import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { day } from '@/lib/format';
import type { Task } from '@/lib/types';

type Filter = 'all' | 'mine' | 'wait';

export default function TasksPage() {
  const { data, setData, error } = useAsync(api.tasks);
  const { data: meetings } = useAsync(api.meetings);
  const [filter, setFilter] = useState<Filter>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [meetingId, setMeetingId] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const toggle = async (t: Task) => {
    const patch = (done: boolean) => setData((d) => d && d.map((x) => (x.id === t.id ? { ...x, done } : x)));
    patch(!t.done);
    try {
      await api.setTaskDone(t.id, !t.done);
    } catch {
      patch(t.done);
    }
  };

  const addTask = async (e: FormEvent) => {
    e.preventDefault();
    setActionError('');
    const chosenMeeting = meetingId || meetings?.[0]?.id || '';
    if (!title.trim() || !chosenMeeting) {
      setActionError('Enter a task title and select a meeting.');
      return;
    }
    setBusy(true);
    try {
      const created = await api.createTask({
        title: title.trim(),
        meetingId: chosenMeeting,
        ownerEmail: ownerEmail.trim() || undefined,
        due: due || undefined,
      });
      setData((d) => (d ? [created, ...d] : [created]));
      setTitle('');
      setOwnerEmail('');
      setDue('');
      setShowAdd(false);
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setActionError('');
    try {
      await api.deleteTask(id);
      setData((d) => d && d.filter((x) => x.id !== id));
    } catch (err) {
      setActionError((err as Error).message);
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
      {(error || actionError) && <p className='err'>{error || actionError}</p>}
      <div className='stats'>
        <div className='stat'><b>{open}</b><span className='lb'>Open</span></div>
        <div className='stat'><b>{soon}</b><span className='lb'>Due this week</span></div>
        <div className='stat'><b>{done}</b><span className='lb'>Done</span></div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div className='seg' style={{ margin: 0 }}>
          {(['all', 'mine', 'wait'] as Filter[]).map((f) => (
            <button key={f} type='button' aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f === 'mine' ? 'Mine' : 'Waiting on others'}
            </button>
          ))}
        </div>
        <button className='btn o s' type='button' onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? 'Cancel' : '+ Add task'}
        </button>
      </div>

      {showAdd && (
        <form className='card' onSubmit={addTask} style={{ marginBottom: 18 }}>
          <h2>New task</h2>
          <div style={{ display: 'grid', gap: 12 }}>
            <div>
              <label className='lb' htmlFor='tk-title'>Task</label>
              <input id='tk-title' className='in' value={title} onChange={(e) => setTitle(e.target.value)} placeholder='e.g. Share final schedule with students' style={{ marginTop: 6 }} />
            </div>
            <div className='g2' style={{ gap: 12 }}>
              <div>
                <label className='lb' htmlFor='tk-mtg'>Meeting</label>
                <select id='tk-mtg' className='in' value={meetingId || meetings?.[0]?.id || ''} onChange={(e) => setMeetingId(e.target.value)} style={{ marginTop: 6 }}>
                  {(meetings ?? []).map((m) => (
                    <option key={m.id} value={m.id}>{m.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className='lb' htmlFor='tk-due'>Due date (optional)</label>
                <input id='tk-due' className='in' type='date' value={due} onChange={(e) => setDue(e.target.value)} style={{ marginTop: 6 }} />
              </div>
            </div>
            <div>
              <label className='lb' htmlFor='tk-owner'>Assignee email (leave blank for yourself)</label>
              <input id='tk-owner' className='in' type='email' value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder='teammate@example.com' style={{ marginTop: 6 }} />
            </div>
            <div>
              <button className='btn s' type='submit' disabled={busy || !(meetings?.length)}>
                {busy ? 'Adding…' : 'Add task'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className='card'>
        {list.length === 0 && <p className='empty' style={{ margin: 0 }}>Nothing here.</p>}
        {list.map((t) => (
          <div className='task' key={t.id} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flex: 1, cursor: 'pointer' }}>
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
            <button className='tg' type='button' onClick={() => remove(t.id)} aria-label={`Delete ${t.title}`}>
              Delete
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
