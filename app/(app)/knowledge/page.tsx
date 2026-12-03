'use client';
import { FormEvent, useState } from 'react';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import type { KnowledgeAnswer } from '@/lib/types';

export default function KnowledgePage() {
  const { data: suggestions, setData: setSuggestions } = useAsync(api.suggestions);
  const { data: recent, setData: setRecent } = useAsync(api.recentDecisions);
  const { data: meetings } = useAsync(api.meetings);
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState<KnowledgeAnswer | null>(null);
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [decision, setDecision] = useState('');
  const [why, setWhy] = useState('');
  const [alternatives, setAlternatives] = useState('');
  const [question, setQuestion] = useState('');
  const [meetingId, setMeetingId] = useState('');
  const [saving, setSaving] = useState(false);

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

  const addDecision = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const chosenMeeting = meetingId || meetings?.[0]?.id || '';
    if (!decision.trim() || !why.trim() || !chosenMeeting) {
      setError('Enter the decision, why it was made, and pick a meeting.');
      return;
    }
    setSaving(true);
    try {
      const created = await api.createDecision({
        meetingId: chosenMeeting,
        decision: decision.trim(),
        why: why.trim(),
        alternatives: alternatives.trim() || undefined,
        question: question.trim() || undefined,
      });
      setRecent((r) => (r ? [created, ...r] : [created]));
      setSuggestions((s) => (s ? [created.question, ...s.slice(0, 3)] : [created.question]));
      setDecision('');
      setWhy('');
      setAlternatives('');
      setQuestion('');
      setShowAdd(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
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

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', maxWidth: 760 }}>
        <form className='jn' onSubmit={submit} style={{ flex: 1, minWidth: 260 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder='Ask anything, like “Why is the minimum CGPA 6.5?”' aria-label='Ask a question' style={{ flex: 1, minWidth: 0 }} />
          <button className='btn' type='submit' disabled={busy}>{busy ? 'Asking…' : 'Ask'}</button>
        </form>
        <button className='btn o s' type='button' onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? 'Cancel' : '+ Add decision'}
        </button>
      </div>
      <div className='chips' style={{ margin: '14px 0 26px' }}>
        {(suggestions ?? []).map((s) => (
          <button key={s} type='button' onClick={() => { setQ(s); ask(s); }}>{s}</button>
        ))}
      </div>
      {error && <p className='err'>{error}</p>}

      {showAdd && (
        <form className='card' onSubmit={addDecision} style={{ maxWidth: 760, marginBottom: 24 }}>
          <h2>Record a decision</h2>
          <div style={{ display: 'grid', gap: 12 }}>
            <div>
              <label className='lb' htmlFor='kd-dec'>What was decided?</label>
              <input id='kd-dec' className='in' value={decision} onChange={(e) => setDecision(e.target.value)} placeholder='e.g. Minimum CGPA is 6.5 with no active backlogs' style={{ marginTop: 6 }} />
            </div>
            <div>
              <label className='lb' htmlFor='kd-why'>Why?</label>
              <textarea id='kd-why' value={why} onChange={(e) => setWhy(e.target.value)} placeholder='Explain the reasoning behind this decision' style={{ minHeight: 90, marginTop: 6 }} />
            </div>
            <div className='g2' style={{ gap: 12 }}>
              <div>
                <label className='lb' htmlFor='kd-alt'>Other options rejected (optional)</label>
                <input id='kd-alt' className='in' value={alternatives} onChange={(e) => setAlternatives(e.target.value)} placeholder='e.g. 7.0 cutoff rejected' style={{ marginTop: 6 }} />
              </div>
              <div>
                <label className='lb' htmlFor='kd-mtg'>Meeting</label>
                <select id='kd-mtg' className='in' value={meetingId || meetings?.[0]?.id || ''} onChange={(e) => setMeetingId(e.target.value)} style={{ marginTop: 6 }}>
                  {(meetings ?? []).map((m) => (
                    <option key={m.id} value={m.id}>{m.title}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className='lb' htmlFor='kd-q'>Question it answers (optional)</label>
              <input id='kd-q' className='in' value={question} onChange={(e) => setQuestion(e.target.value)} placeholder='e.g. Why is the minimum CGPA 6.5?' style={{ marginTop: 6 }} />
            </div>
            <div>
              <button className='btn s' type='submit' disabled={saving || !(meetings?.length)}>
                {saving ? 'Saving…' : 'Save decision'}
              </button>
            </div>
          </div>
        </form>
      )}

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
