'use client';
import { FormEvent, useState } from 'react';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import type { KnowledgeAnswer } from '@/lib/types';

export default function KnowledgePage() {
  const { data: suggestions } = useAsync(api.suggestions);
  const { data: recent } = useAsync(api.recentDecisions);
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState<KnowledgeAnswer | null>(null);
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const ask = async (question: string) => {
    if (!question.trim()) return;
    setBusy(true);
    setError('');
    try {
      setAnswer(await api.ask(question));
      setAsked(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    ask(q);
  };

  return (
    <div className='page'>
      <div className='lb' style={{ marginBottom: 16 }}>Organisational knowledge</div>
      <h1>
        Not just what.
        <br />
        <em>Why.</em>
      </h1>
      <p className='lede'>
        Every meeting, email, decision and task is connected. Ask a question and get the answer, the reasoning behind
        it, and the full history.
      </p>

      <form className='jn' onSubmit={submit} style={{ maxWidth: 640 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder='Ask anything, like “Why is the minimum CGPA 6.5?”' aria-label='Ask a question' style={{ flex: 1, minWidth: 0 }} />
        <button className='btn' type='submit' disabled={busy}>{busy ? 'Asking…' : 'Ask'}</button>
      </form>
      <div className='chips' style={{ margin: '14px 0 26px' }}>
        {(suggestions ?? []).map((s) => (
          <button key={s} type='button' onClick={() => { setQ(s); ask(s); }}>{s}</button>
        ))}
      </div>
      {error && <p className='err'>{error}</p>}

      <div style={{ maxWidth: 760 }}>
        {answer ? (
          <div className='card'>
            <div className='lb'>Decision</div>
            <p className='concl' style={{ fontSize: 26, margin: '6px 0 22px' }}>{answer.decision}</p>
            <div className='lb'>Why</div>
            <p style={{ margin: '4px 0 16px' }}>{answer.why}</p>
            <div className='lb'>Other options considered</div>
            <p style={{ margin: '4px 0 16px' }}>{answer.alternatives}</p>
            <div className='lb' style={{ marginBottom: 2 }}>History</div>
            {answer.history.map((h, i) => (
              <div className='tlr' key={i}>
                <span className='lb'>{h.date}</span>
                <div>{h.text}<span className='tag'>{h.kind}</span></div>
              </div>
            ))}
          </div>
        ) : asked ? (
          <div className='card'><p style={{ margin: 0 }}>No decision found for that. Try one of the questions above.</p></div>
        ) : (
          <div className='card'>
            <h2>Recent decisions</h2>
            {recent === null ? (
              <p className='dots' style={{ margin: 0 }}>Loading…</p>
            ) : recent.length === 0 ? (
              <p style={{ margin: 0 }}>No decisions yet. They appear here after a meeting ends and the AI writes its notes.</p>
            ) : (
              recent.map((r) => (
                <button
                  key={r.id}
                  type='button'
                  className='row'
                  onClick={() => { setQ(r.question); ask(r.question); }}
                  style={{ width: '100%', background: 'none', border: 0, borderTop: '1px solid var(--line, #8883)', textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }}
                >
                  <div>{r.decision}<small>{r.meeting}</small></div>
                  <span className='tag'>Decision</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
