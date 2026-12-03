'use client';
import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import VideoStage from '@/components/meetings/VideoStage';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import type { LiveEvent, LiveKitTokenResult } from '@/lib/types';

type Line = Extract<LiveEvent, { type: 'transcript' }>['line'];
type Msg = { from: string; text: string };

export default function LiveMeetingPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, setData, error } = useAsync(() => api.meeting(id), [id]);
  const [lk, setLk] = useState<LiveKitTokenResult | null>(null);

  const [lines, setLines] = useState<Line[]>([]);
  const [points, setPoints] = useState<string[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [chat, setChat] = useState<Msg[]>([]);
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [on, setOn] = useState({ mute: false, video: false, share: false });
  const [ending, setEnding] = useState(false);
  const trRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);

  const status = data?.accessStatus ?? 'admitted';
  const admitted = Boolean(data) && status === 'admitted';

  // Poll waiting room status (for pending guests and for the host to see new arrivals)
  useEffect(() => {
    if (!data || (status !== 'pending' && !data.isHost)) return;
    const ms = status === 'pending' ? 2500 : 3000;
    const t = setInterval(() => {
      api.meeting(id).then(setData).catch(() => {});
    }, ms);
    return () => clearInterval(t);
  }, [id, status, data?.isHost, Boolean(data), setData]);

  // Fetch LiveKit token only after admitted
  useEffect(() => {
    if (!admitted) return;
    api.meetingToken(id).then(setLk).catch(() => {});
  }, [id, admitted]);

  // Live stream from the backend (only after admitted)
  useEffect(() => {
    if (!admitted) return;
    const es = new EventSource(api.liveUrl(id));
    es.onmessage = (e) => {
      const ev = JSON.parse(e.data) as LiveEvent;
      if (ev.type === 'transcript') {
        setLines((l) => [...l, ev.line]);
        setSpeaker(ev.line.speaker);
      } else if (ev.type === 'keypoint') setPoints((p) => [...p, ev.text]);
      else if (ev.type === 'action') setActions((a) => [...a, ev.text]);
      else if (ev.type === 'chat') setChat((c) => [...c, { from: ev.from, text: ev.text }]);
      else if (ev.type === 'end') router.push(`/meetings/${id}/recap`);
    };
    es.onerror = () => es.close();
    return () => es.close();
  }, [id, router, admitted]);

  useEffect(() => {
    trRef.current?.scrollTo({ top: trRef.current.scrollHeight });
  }, [lines]);
  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight });
  }, [chat]);

  const sendChat = async (e: FormEvent) => {
    e.preventDefault();
    const text = msg.trim();
    if (!text) return;
    setChat((c) => [...c, { from: 'You', text }]); // if your backend echoes your own messages, remove this line
    setMsg('');
    try {
      await api.sendChat(id, text);
    } catch {}
  };

  const end = async () => {
    setEnding(true);
    try {
      await api.endMeeting(id); // backend writes the recap and emails everyone
    } finally {
      router.push(`/meetings/${id}/recap`);
    }
  };

  const toggle = (k: keyof typeof on) => setOn({ ...on, [k]: !on[k] });

  const decide = async (participantId: string, allow: boolean) => {
    setData((d) => d && { ...d, waiting: (d.waiting ?? []).filter((w) => w.id !== participantId) });
    try {
      await api.admitParticipant(id, participantId, allow);
      const fresh = await api.meeting(id);
      setData(fresh);
    } catch {}
  };

  if (status === 'pending') {
    return (
      <div className='page'>
        <div className='lb' style={{ marginBottom: 12 }}>Waiting room &nbsp;·&nbsp; {data?.meeting.title ?? ''}</div>
        <div className='card' style={{ maxWidth: 520 }}>
          <h2>Waiting for the host to let you in</h2>
          <p className='lede' style={{ margin: '8px 0 18px' }}>
            The host has enabled the waiting room for this meeting. You&apos;ll enter automatically as soon as they admit you.
          </p>
          <Link className='btn o s' href='/meetings'>Back to meetings</Link>
        </div>
      </div>
    );
  }

  if (status === 'denied') {
    return (
      <div className='page'>
        <div className='lb' style={{ marginBottom: 12 }}>Access denied &nbsp;·&nbsp; {data?.meeting.title ?? ''}</div>
        <div className='card' style={{ maxWidth: 520 }}>
          <h2>You were not admitted to this meeting</h2>
          <p className='lede' style={{ margin: '8px 0 18px' }}>
            The host declined your request to join.
          </p>
          <Link className='btn o s' href='/meetings'>Back to meetings</Link>
        </div>
      </div>
    );
  }

  return (
    <div className='page'>
      <div className='lb' style={{ marginBottom: 12 }}>
        <span className='tag live'>Live</span> &nbsp;{data?.meeting.title ?? ''}
      </div>
      {error && <p className='err'>{error}</p>}
      <div className='stage'>
        <div>
          {lk?.configured ? (
            <>
              <VideoStage token={lk.token} url={lk.url} ending={ending} onEnd={end} />
              <p className='lb' style={{ textAlign: 'center', marginTop: 8 }}>
                The AI emails the notes to everyone when you end it
              </p>
            </>
          ) : (
            <>
              <div className='tiles'>
                {(data?.participants ?? []).map((p) => (
                  <div key={p.id} className={`tile ${speaker === p.name ? 'sp' : ''}`}>
                    <div className='av'>{p.initials}</div>
                    <span>{p.name}</span>
                  </div>
                ))}
              </div>
              <div className='ctl'>
                <button className='t' type='button' aria-pressed={on.mute} onClick={() => toggle('mute')}>Mute</button>
                <button className='t' type='button' aria-pressed={on.video} onClick={() => toggle('video')}>Stop video</button>
                <button className='t' type='button' aria-pressed={on.share} onClick={() => toggle('share')}>Share screen</button>
                <button className='btn s' type='button' onClick={end} disabled={ending}>End meeting</button>
                <span className='lb' style={{ width: '100%', textAlign: 'center', marginTop: 4 }}>
                  The AI emails the notes to everyone when you end it
                </span>
              </div>
            </>
          )}
        </div>

        <div className='ai'>
          {data?.isHost && (data.waiting?.length ?? 0) > 0 && (
            <div className='card'>
              <div className='lb' style={{ marginBottom: 8 }}>Waiting room ({data.waiting!.length})</div>
              {data.waiting!.map((w) => (
                <div className='row' key={w.id} style={{ padding: '8px 0' }}>
                  <div>
                    {w.name}
                    <small>{w.email}</small>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className='btn s' type='button' onClick={() => decide(w.id, true)}>Admit</button>
                    <button className='tg' type='button' onClick={() => decide(w.id, false)}>Deny</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className='card'>
            <h2>AI is listening</h2>
            <div className='tr' ref={trRef} aria-live='polite'>
              {lines.map((l) => (
                <p key={l.id}>
                  <b>{l.speaker}</b>
                  {l.highlight ? <mark>{l.text}</mark> : l.text}
                </p>
              ))}
            </div>
          </div>
          <div className='card'>
            <div className='lb' style={{ marginBottom: 8 }}>Key points so far</div>
            <ul className='pts'>
              {points.length ? points.map((p) => <li key={p}>{p}</li>) : <li className='dots'>Waiting for the first key point.</li>}
            </ul>
          </div>
          <div className='card'>
            <div className='lb' style={{ marginBottom: 8 }}>Action items</div>
            <ul className='pts'>
              {actions.length ? actions.map((a) => <li key={a}>{a}</li>) : <li className='dots'>None yet.</li>}
            </ul>
          </div>
          <div className='card'>
            <div className='lb' style={{ marginBottom: 8 }}>Chat</div>
            <div className='tr' ref={chatRef} style={{ height: 110 }}>
              {chat.map((c, i) => (
                <p key={i}><b>{c.from}</b>{c.text}</p>
              ))}
            </div>
            <form className='jn' onSubmit={sendChat} style={{ marginTop: 10 }}>
              <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder='Message everyone' aria-label='Chat message' style={{ flex: 1, minWidth: 0 }} />
              <button className='btn o s' type='submit'>Send</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
