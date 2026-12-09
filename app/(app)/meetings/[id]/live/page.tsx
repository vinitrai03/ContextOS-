'use client';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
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
  const [micActive, setMicActive] = useState(false);
  const [captionNote, setCaptionNote] = useState('');
  const [showCaptions, setShowCaptions] = useState(true);
  const [railOpen, setRailOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [localCaption, setLocalCaption] = useState<{ text: string; final: boolean; seq: number } | null>(null);
  const [liveCaption, setLiveCaption] = useState<{ speaker: string; text: string; final: boolean } | null>(null);
  const [ending, setEnding] = useState(false);
  const [notesBusy, setNotesBusy] = useState(false);
  const [lkError, setLkError] = useState('');
  const trRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const lastInterimAtRef = useRef(0);
  const recentFinalRef = useRef<Set<string>>(new Set());

  const aiNotesActive = data?.aiNotes ?? true;

  const status = data?.accessStatus ?? 'admitted';
  const admitted = Boolean(data) && status === 'admitted';

  // Poll waiting room status (for pending guests and for the host to see new arrivals)
  useEffect(() => {
    if (!data || (status !== 'pending' && !data.isHost)) return;
    const ms = status === 'pending' ? 2500 : 3000;
    const t = setInterval(() => {
      api.meeting(id).then(setData).catch(() => { });
    }, ms);
    return () => clearInterval(t);
  }, [id, status, data?.isHost, Boolean(data), setData]);

  // Use the LiveKit token bundled with meetingDetail, or fetch it once admitted
  useEffect(() => {
    if (!admitted || lk) return;
    if (data?.livekit) {
      setLk(data.livekit);
      return;
    }
    api.meetingToken(id).then(setLk).catch((e) => setLkError((e as Error).message));
  }, [id, admitted, data?.livekit, lk]);

  // Capture spoken audio via browser Web Speech API when admitted, AI notes are ON, and mic is active
  const micListening = Boolean(lk?.configured ? micActive : on.mute);
  useEffect(() => {
    if (!admitted || !aiNotesActive || !micListening) {
      setCaptionNote(aiNotesActive ? 'Unmute mic to capture live transcript' : 'AI notes paused');
      return;
    }
    type SpeechRec = {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
      onend: (() => void) | null;
      onerror: ((e: { error?: string }) => void) | null;
      start: () => void;
      stop: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCaptionNote('Voice captions unavailable in this browser');
        return;
      }
      let stopped = false;
      let seq = 0;
      let stream: MediaStream | null = null;
      let recorder: MediaRecorder | null = null;
      let chunkTimer: ReturnType<typeof setTimeout> | undefined;

      const startChunk = () => {
        if (stopped || !stream) return;
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
        const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        recorder = rec;
        const chunks: Blob[] = [];
        rec.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          if (blob.size >= 512) {
            api
              .transcribeAudio(id, blob)
              .then((res) => {
                if (stopped) return;
                if (!res.configured) {
                  stopped = true;
                  setCaptionNote('Add DEEPGRAM_API_KEY for Firefox/Safari captions');
                  return;
                }
                const text = res.transcript?.trim();
                if (text) {
                  seq += 1;
                  setLocalCaption({ text, final: true, seq });
                  setLiveCaption({ speaker: 'You', text, final: true });
                  recentFinalRef.current.add(text);
                  setLines((l) => [...l, { id: `dg-${Date.now()}-${seq}`, speaker: 'You', text, highlight: false }]);
                }
              })
              .catch(() => {});
          }
          if (!stopped) startChunk();
        };
        rec.start();
        chunkTimer = setTimeout(() => {
          if (rec.state === 'recording') rec.stop();
        }, 3500);
      };

      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((s) => {
          if (stopped) {
            s.getTracks().forEach((t) => t.stop());
            return;
          }
          stream = s;
          setCaptionNote('Listening (Deepgram)');
          startChunk();
        })
        .catch(() => {
          if (!stopped) setCaptionNote('Microphone permission needed for captions');
        });

      return () => {
        stopped = true;
        clearTimeout(chunkTimer);
        if (recorder && recorder.state === 'recording') {
          try {
            recorder.stop();
          } catch {}
        }
        stream?.getTracks().forEach((t) => t.stop());
      };
    }

    let stopped = false;
    let seq = 0;
    let restartTimer: ReturnType<typeof setTimeout> | undefined;
    let errorDelay = 250;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';
    rec.onresult = (e) => {
      errorDelay = 250;
      setCaptionNote('Listening to your mic');
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res[0]?.transcript?.trim();
        if (!text) continue;
        if (res.isFinal) {
          seq += 1;
          setLocalCaption({ text, final: true, seq });
          setLiveCaption({ speaker: 'You', text, final: true });
          recentFinalRef.current.add(text);
          setLines((l) => [...l, { id: `local-${Date.now()}-${seq}`, speaker: 'You', text, highlight: false }]);
          api.sendTranscript(id, text).catch(() => {});
        } else {
          interim = text;
        }
      }
      if (interim) {
        setLiveCaption({ speaker: 'You', text: interim, final: false });
        const now = Date.now();
        if (now - lastInterimAtRef.current > 180) {
          lastInterimAtRef.current = now;
          seq += 1;
          setLocalCaption({ text: interim, final: false, seq });
        }
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        stopped = true;
        setCaptionNote('Microphone permission needed for captions');
      } else if (e.error === 'network' || e.error === 'audio-capture') {
        errorDelay = 1200;
        setCaptionNote(e.error === 'network' ? 'Speech service reconnecting…' : 'Mic busy — retrying captions…');
      }
    };
    rec.onend = () => {
      if (stopped) return;
      clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        if (stopped) return;
        try {
          rec.start();
          setCaptionNote('Listening to your mic');
        } catch {}
      }, errorDelay);
    };
    try {
      rec.start();
      setCaptionNote('Listening to your mic');
    } catch {
      setCaptionNote('Retrying voice captions…');
      restartTimer = setTimeout(() => {
        if (stopped) return;
        try {
          rec.start();
          setCaptionNote('Listening to your mic');
        } catch {
          setCaptionNote('Could not start voice captions');
        }
      }, 400);
    }
    return () => {
      stopped = true;
      clearTimeout(restartTimer);
      rec.onresult = null;
      rec.onend = null;
      rec.onerror = null;
      try {
        rec.stop();
      } catch {}
    };
  }, [id, admitted, aiNotesActive, micListening]);

  // Live stream from the backend (only after admitted)
  useEffect(() => {
    if (!admitted) return;
    const es = new EventSource(api.liveUrl(id));
    es.onmessage = (e) => {
      const ev = JSON.parse(e.data) as LiveEvent;
      if (ev.type === 'transcript') {
        if (recentFinalRef.current.has(ev.line.text)) {
          recentFinalRef.current.delete(ev.line.text);
          return;
        }
        setLines((l) => [...l, ev.line]);
        setSpeaker(ev.line.speaker);
      } else if (ev.type === 'keypoint') setPoints((p) => [...p, ev.text]);
      else if (ev.type === 'action') setActions((a) => [...a, ev.text]);
      else if (ev.type === 'chat') setChat((c) => [...c, { from: ev.from, text: ev.text }]);
      else if (ev.type === 'end') {
        es.close();
        router.push(`/meetings/${id}/recap`);
      }
    };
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
    } catch { }
  };

  const handleRemoteCaption = useCallback((c: { speaker: string; text: string; final: boolean }) => {
    setLiveCaption(c);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    if (next) setRailOpen(false);
    try {
      if (next && rootRef.current && !document.fullscreenElement) {
        await rootRef.current.requestFullscreen?.();
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen?.();
      }
    } catch {}
  }, [isFullscreen]);

  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const handleModerate = useCallback(
    async (action: 'mute' | 'mute_all' | 'remove', identity?: string) => {
      try {
        await api.moderate(id, action, identity);
        if (action === 'remove') {
          const fresh = await api.meeting(id);
          setData(fresh);
        }
      } catch {}
    },
    [id, setData],
  );

  const end = useCallback(async () => {
    setEnding(true);
    try {
      await api.endMeeting(id); // backend writes the recap and emails everyone
    } finally {
      router.push(`/meetings/${id}/recap`);
    }
  }, [id, router]);

  const toggle = (k: keyof typeof on) => setOn({ ...on, [k]: !on[k] });

  const decide = async (participantId: string, allow: boolean) => {
    setData((d) => d && { ...d, waiting: (d.waiting ?? []).filter((w) => w.id !== participantId) });
    try {
      await api.admitParticipant(id, participantId, allow);
      const fresh = await api.meeting(id);
      setData(fresh);
    } catch { }
  };

  const decideAll = async (allow: boolean) => {
    setData((d) => d && { ...d, waiting: [] });
    try {
      await api.admitAll(id, allow);
      const fresh = await api.meeting(id);
      setData(fresh);
    } catch { }
  };

  if (status === 'pending') {
    return (
      <div className='page'>
        <div className='lb' style={{ marginBottom: 16 }}>
          Waiting room &nbsp;·&nbsp; {data?.meeting.title ?? ''}
        </div>
        <h1>
          Waiting for
          <br />
          <em>approval.</em>
        </h1>
        <p className='lede'>
          The host has turned on the waiting room for this meeting. You&apos;ll enter automatically as soon as they
          admit you.
        </p>
        <div className='card' style={{ maxWidth: 520, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <span className='ai-banner-badge'>
            <span className='ai-banner-dot' />
            Waiting for host
          </span>
          <Link className='btn o s' href='/meetings'>Back to meetings</Link>
        </div>
      </div>
    );
  }

  if (status === 'denied') {
    return (
      <div className='page'>
        <div className='lb' style={{ marginBottom: 16 }}>
          Waiting room &nbsp;·&nbsp; {data?.meeting.title ?? ''}
        </div>
        <h1>
          Entry
          <br />
          <em>declined.</em>
        </h1>
        <p className='lede'>
          The host did not admit you to this meeting. Contact the host if you think this was a mistake.
        </p>
        <Link className='btn o' href='/meetings'>Back to meetings</Link>
      </div>
    );
  }

  const toggleAiNotes = async () => {
    if (!data?.isHost || notesBusy) return;
    const next = !aiNotesActive;
    setNotesBusy(true);
    setData((d) => d && { ...d, aiNotes: next });
    try {
      const res = await api.setAiNotes(id, next);
      setData((d) => d && { ...d, aiNotes: res.aiNotes });
    } catch {
      setData((d) => d && { ...d, aiNotes: !next });
    } finally {
      setNotesBusy(false);
    }
  };

  const waiting = data?.waiting ?? [];

  return (
    <div ref={rootRef} className={`page sw-live-root ${isFullscreen ? 'fs' : ''}`}>
      <div className='lb' style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span className='tag live'>Live</span>
        {data?.isHost && <span className='tag ok'>Host</span>}
        <span>{data?.meeting.title ?? ''}</span>
      </div>
      {(error || lkError) && <p className='err'>{error || lkError}</p>}

      <aside
        className='ai-banner'
        aria-label='AI Notes Status'
        style={{ border: '1px solid var(--line)', borderRadius: 14, marginBottom: 16 }}
      >
        <div className='ai-banner-content'>
          <span className='ai-banner-badge'>
            <span className={`ai-banner-dot ${aiNotesActive ? '' : 'off'}`} />
            {aiNotesActive ? 'AI Notes: ON' : 'AI Notes: PAUSED'}
          </span>
          <span className='ai-banner-text'>
            <ShieldCheck size={14} aria-hidden='true' />
            {aiNotesActive
              ? 'Encrypted in Transit & At Rest • Row-Level Security Active'
              : 'AI note-taking & post-meeting summary paused for this call'}
          </span>
          {data?.isHost && (
            <button type='button' className='ai-banner-toggle' onClick={toggleAiNotes} disabled={notesBusy}>
              {notesBusy ? 'Saving…' : aiNotesActive ? 'Turn off' : 'Turn on'}
            </button>
          )}
        </div>
      </aside>

      {data?.isHost && waiting.length > 0 && (
        <div className='card' style={{ marginBottom: 20, borderColor: 'var(--fg)' }} role='region' aria-label='Waiting room requests'>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className='ai-banner-dot' />
              <h2 style={{ margin: 0 }}>
                {waiting.length} {waiting.length === 1 ? 'person' : 'people'} waiting to join
              </h2>
            </div>
            {waiting.length > 1 && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button className='btn s' type='button' onClick={() => decideAll(true)}>
                  Admit all ({waiting.length})
                </button>
                <button className='tg' type='button' onClick={() => decideAll(false)}>
                  Deny all
                </button>
              </div>
            )}
          </div>
          <div style={{ maxHeight: 220, overflowY: 'auto' }}>
            {waiting.map((w) => (
              <div className='row' key={w.id} style={{ padding: '10px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: '50%',
                      background: 'var(--soft)',
                      border: '1px solid var(--line)',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 12,
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    {w.initials}
                  </div>
                  <div>
                    {w.name}
                    <small>{w.email}</small>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className='btn s' type='button' onClick={() => decide(w.id, true)}>Admit</button>
                  <button className='tg' type='button' onClick={() => decide(w.id, false)}>Deny</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className={`sw-theater ${railOpen ? '' : 'wide'}`}>
        <div className='sw-stage-col' style={{ minWidth: 0 }}>
          {lk?.configured ? (
            <>
              <VideoStage
                token={lk.token}
                url={lk.url}
                ending={ending}
                onEnd={end}
                onMicChange={setMicActive}
                localCaption={localCaption}
                onRemoteCaption={handleRemoteCaption}
                liveCaption={liveCaption}
                showCaptions={showCaptions}
                onToggleCaptions={() => setShowCaptions((v) => !v)}
                railOpen={railOpen}
                onToggleRail={() => setRailOpen((v) => !v)}
                isFullscreen={isFullscreen}
                onToggleFullscreen={toggleFullscreen}
                isHost={Boolean(data?.isHost)}
                onModerate={handleModerate}
              />
              <p className='lb' style={{ textAlign: 'center', marginTop: 4 }}>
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

        <div className='sw-rail'>
          <div className='ai sw-rail-inner'>
          <div className='card'>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
              <h2 style={{ margin: 0 }}>AI is listening</h2>
              {captionNote && <span className='lb'>{captionNote}</span>}
            </div>
            <div className='tr' ref={trRef} aria-live='polite'>
              {lines
                .reduce<{ id: string; speaker: string; segments: Line[] }[]>((acc, l) => {
                  const prev = acc[acc.length - 1];
                  if (prev && prev.speaker.toLowerCase() === l.speaker.toLowerCase()) {
                    prev.segments.push(l);
                  } else {
                    acc.push({ id: l.id, speaker: l.speaker, segments: [l] });
                  }
                  return acc;
                }, [])
                .map((g) => (
                  <p key={g.id}>
                    <b>{g.speaker}</b>
                    {g.segments.map((s, idx) => (
                      <span key={s.id}>
                        {idx > 0 ? ' ' : ''}
                        {s.highlight ? <mark>{s.text}</mark> : s.text}
                      </span>
                    ))}
                  </p>
                ))}
              {liveCaption && !liveCaption.final && (
                <p style={{ color: 'var(--mut)', fontStyle: 'italic' }}>
                  <b>{liveCaption.speaker}</b>
                  {liveCaption.text}
                </p>
              )}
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
    </div>
  );
}
