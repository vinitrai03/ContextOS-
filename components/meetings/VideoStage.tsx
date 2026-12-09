'use client';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  isTrackReference,
  RoomAudioRenderer,
  RoomContext,
  useConnectionState,
  useLocalParticipant,
  useTracks,
  VideoTrack,
} from '@livekit/components-react';
import { ConnectionState, DisconnectReason, Room, RoomEvent, Track } from 'livekit-client';
import { Captions, Maximize2, Mic, MicOff, Minimize2, MonitorUp, PanelRight, Pin, PinOff, UserX, Video, VideoOff } from 'lucide-react';

function initialsOf(name: string) {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (!parts.length) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function RoomStage({
  stageNote,
  connError,
  onRetry,
  ending,
  onEnd,
  onMicChange,
  liveCaption,
  showCaptions,
  onToggleCaptions,
  railOpen,
  onToggleRail,
  isFullscreen,
  onToggleFullscreen,
  isHost,
  onModerate,
}: {
  stageNote: string;
  connError: string;
  onRetry: () => void;
  ending: boolean;
  onEnd: () => void;
  onMicChange?: (enabled: boolean) => void;
  liveCaption?: { speaker: string; text: string; final: boolean } | null;
  showCaptions: boolean;
  onToggleCaptions: () => void;
  railOpen: boolean;
  onToggleRail: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  isHost?: boolean;
  onModerate?: (action: 'mute' | 'mute_all' | 'remove', identity?: string) => Promise<void> | void;
}) {
  const connState = useConnectionState();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const [mediaError, setMediaError] = useState('');
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);
  const lastSpeakerRef = useRef<string | null>(null);

  useEffect(() => {
    onMicChange?.(isMicrophoneEnabled);
  }, [isMicrophoneEnabled, onMicChange]);

  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );

  const keyOf = (t: (typeof tracks)[number]) => `${t.participant.identity}-${t.source}`;
  const activeSpeakerTrack = tracks.find((t) => t.participant.isSpeaking && t.source === Track.Source.Camera);
  if (activeSpeakerTrack) lastSpeakerRef.current = keyOf(activeSpeakerTrack);

  const spotlightTrack = useMemo(() => {
    if (!tracks.length) return null;
    const screen = tracks.find((t) => t.source === Track.Source.ScreenShare);
    if (screen && !pinnedKey) return screen;
    if (pinnedKey) {
      const pinned = tracks.find((t) => keyOf(t) === pinnedKey);
      if (pinned) return pinned;
    }
    if (lastSpeakerRef.current) {
      const sp = tracks.find((t) => keyOf(t) === lastSpeakerRef.current);
      if (sp) return sp;
    }
    const remote = tracks.find((t) => t.participant.identity !== localParticipant.identity);
    return remote ?? tracks[0];
  }, [tracks, pinnedKey, localParticipant.identity]);

  const spotlightKey = spotlightTrack ? keyOf(spotlightTrack) : '';
  const deckTracks = tracks.length > 1 ? tracks.filter((t) => keyOf(t) !== spotlightKey) : [];

  const connected = connState === ConnectionState.Connected;

  const toggleMic = async () => {
    setMediaError('');
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch (e) {
      setMediaError((e as Error).message || 'Could not access microphone. Check browser permissions.');
    }
  };

  const toggleCam = async () => {
    setMediaError('');
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    } catch (e) {
      setMediaError((e as Error).message || 'Could not access camera. Check browser permissions.');
    }
  };

  const toggleShare = async () => {
    setMediaError('');
    try {
      await localParticipant.setScreenShareEnabled(!isScreenShareEnabled);
    } catch (e) {
      setMediaError((e as Error).message || 'Could not share screen.');
    }
  };

  const renderTileMedia = (t: (typeof tracks)[number], big: boolean) => {
    const p = t.participant;
    const isLocal = p.identity === localParticipant.identity;
    const isScreen = t.source === Track.Source.ScreenShare;
    const hasVideo = isTrackReference(t) && Boolean(t.publication?.track) && !t.publication.isMuted;

    if (hasVideo && isTrackReference(t)) {
      return (
        <VideoTrack
          trackRef={t}
          style={{
            width: '100%',
            height: '100%',
            objectFit: isScreen ? 'contain' : 'cover',
            transform: isLocal && !isScreen ? 'scaleX(-1)' : undefined,
          }}
        />
      );
    }
    return (
      <div
        className='av'
        style={{
          width: big ? 84 : 40,
          height: big ? 84 : 40,
          fontSize: big ? 26 : 14,
          borderRadius: '50%',
          background: '#FAFAFA',
          color: '#0A0A0A',
          display: 'grid',
          placeItems: 'center',
          fontWeight: 700,
        }}
      >
        {initialsOf(p.name || p.identity || 'U')}
      </div>
    );
  };

  const spotParticipant = spotlightTrack?.participant;
  const spotIsLocal = spotParticipant?.identity === localParticipant.identity;
  const spotIsScreen = spotlightTrack?.source === Track.Source.ScreenShare;
  const spotName = spotParticipant ? (spotIsLocal ? 'You' : spotParticipant.name || spotParticipant.identity || 'Participant') : 'Waiting';
  const hasRemote = tracks.some((t) => t.participant.identity !== localParticipant.identity);
  const isParticipantHost = (p: NonNullable<typeof spotParticipant>) => {
    if (isHost && p.identity === localParticipant.identity) return true;
    try {
      return Boolean((JSON.parse(p.metadata || '{}') as { isHost?: boolean }).isHost);
    } catch {
      return false;
    }
  };
  const spotIsHost = spotParticipant ? isParticipantHost(spotParticipant) : false;

  return (
    <>
      {spotlightTrack && (
        <div className={`sw-spotlight ${spotParticipant?.isSpeaking ? 'sp' : ''}`}>
          {renderTileMedia(spotlightTrack, true)}
          <div className='sw-spot-badge'>
            {spotIsHost && (
              <span style={{ background: '#FAFAFA', color: '#0A0A0A', padding: '1px 7px', borderRadius: 99, fontSize: 10, fontWeight: 700 }}>
                Host
              </span>
            )}
            <span>{spotIsScreen ? 'Screen share' : pinnedKey === spotlightKey ? 'Pinned' : spotParticipant?.isSpeaking ? 'Speaking' : 'Spotlight'}</span>
            {pinnedKey === spotlightKey && (
              <button
                type='button'
                onClick={() => setPinnedKey(null)}
                style={{ background: 'none', border: 0, color: '#FAFAFA', padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                title='Unpin'
              >
                <PinOff size={12} />
              </button>
            )}
          </div>
          {isHost && onModerate && spotParticipant && !spotIsLocal && (
            <div style={{ position: 'absolute', top: 14, right: 14, display: 'flex', gap: 6, zIndex: 2 }}>
              <button
                type='button'
                onClick={() => onModerate('mute', spotParticipant.identity)}
                style={{ background: 'rgba(10,10,10,.78)', color: '#FAFAFA', border: '1px solid rgba(255,255,255,.22)', borderRadius: 99, padding: '5px 10px', fontSize: 11, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                title='Mute participant'
              >
                <MicOff size={12} /> Mute
              </button>
              <button
                type='button'
                onClick={() => onModerate('remove', spotParticipant.identity)}
                style={{ background: 'rgba(229,72,77,.88)', color: '#FAFAFA', border: 0, borderRadius: 99, padding: '5px 10px', fontSize: 11, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                title='Remove participant'
              >
                <UserX size={12} /> Remove
              </button>
            </div>
          )}
          <div className='sw-spot-name'>
            {spotIsScreen ? `${spotName} (screen)` : spotName}
            {spotParticipant && !spotParticipant.isMicrophoneEnabled && !spotIsScreen ? ' · Muted' : ''}
          </div>
          {showCaptions && liveCaption?.text && (
            <div className='sw-caption' style={{ opacity: liveCaption.final ? 1 : 0.88 }}>
              <b>{liveCaption.speaker}</b>
              {liveCaption.text}
            </div>
          )}
        </div>
      )}

      {deckTracks.length > 0 && (
        <div className='sw-deck' aria-label='Participant deck'>
          {deckTracks.map((t, idx) => {
            const p = t.participant;
            const k = keyOf(t);
            const isLocal = p.identity === localParticipant.identity;
            const isScreen = t.source === Track.Source.ScreenShare;
            const displayName = isLocal ? 'You' : p.name || p.identity || 'Participant';
            const pHost = isParticipantHost(p);

            return (
              <div
                key={k}
                role='button'
                tabIndex={0}
                onClick={() => setPinnedKey((cur) => (cur === k ? null : k))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPinnedKey((cur) => (cur === k ? null : k));
                  }
                }}
                className={`sw-deck-card ${p.isSpeaking ? 'sp' : ''}`}
                title='Pin to spotlight'
              >
                {renderTileMedia(t, false)}
                <span className='sw-deck-idx'>
                  {String(idx + 1).padStart(2, '0')}
                  {pHost ? ' · HOST' : ''}
                </span>
                {isHost && onModerate && !isLocal && (
                  <div
                    style={{ position: 'absolute', top: 6, right: 6, display: 'flex', gap: 4, zIndex: 2 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type='button'
                      onClick={() => onModerate('mute', p.identity)}
                      style={{ background: 'rgba(10,10,10,.78)', color: '#FAFAFA', border: '1px solid rgba(255,255,255,.22)', borderRadius: 99, width: 22, height: 22, display: 'grid', placeItems: 'center', cursor: 'pointer', padding: 0 }}
                      title={`Mute ${displayName}`}
                    >
                      <MicOff size={11} />
                    </button>
                    <button
                      type='button'
                      onClick={() => onModerate('remove', p.identity)}
                      style={{ background: 'rgba(229,72,77,.88)', color: '#FAFAFA', border: 0, borderRadius: 99, width: 22, height: 22, display: 'grid', placeItems: 'center', cursor: 'pointer', padding: 0 }}
                      title={`Remove ${displayName}`}
                    >
                      <UserX size={11} />
                    </button>
                  </div>
                )}
                <span className='sw-deck-name'>
                  <Pin size={10} style={{ marginRight: 4, verticalAlign: 'middle', opacity: 0.7 }} />
                  {isScreen ? `${displayName} (screen)` : displayName}
                  {!p.isMicrophoneEnabled && !isScreen ? ' · Muted' : ''}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <RoomAudioRenderer />

      {(mediaError || connError) && (
        <p className='err' style={{ textAlign: 'center', marginTop: 10 }}>
          {mediaError || connError}
        </p>
      )}

      <div className='ctl'>
        <button className='t' type='button' aria-pressed={isMicrophoneEnabled} onClick={toggleMic} disabled={!connected}>
          {isMicrophoneEnabled ? <Mic size={15} /> : <MicOff size={15} />}
          {' '}{isMicrophoneEnabled ? 'Mute' : 'Unmute'}
        </button>
        <button className='t' type='button' aria-pressed={isCameraEnabled} onClick={toggleCam} disabled={!connected}>
          {isCameraEnabled ? <Video size={15} /> : <VideoOff size={15} />}
          {' '}{isCameraEnabled ? 'Stop video' : 'Start video'}
        </button>
        <button className='t' type='button' aria-pressed={isScreenShareEnabled} onClick={toggleShare} disabled={!connected}>
          <MonitorUp size={15} />
          {' '}{isScreenShareEnabled ? 'Stop sharing' : 'Share screen'}
        </button>
        <button className='t' type='button' aria-pressed={showCaptions} onClick={onToggleCaptions}>
          <Captions size={15} />
          {' '}Captions
        </button>
        <button className='t' type='button' aria-pressed={railOpen} onClick={onToggleRail}>
          <PanelRight size={15} />
          {' '}{railOpen ? 'Hide notes' : 'Show notes'}
        </button>
        <button className='t' type='button' aria-pressed={isFullscreen} onClick={onToggleFullscreen}>
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          {' '}{isFullscreen ? 'Exit full screen' : 'Full screen'}
        </button>
        {isHost && onModerate && hasRemote && (
          <button className='t' type='button' onClick={() => onModerate('mute_all')}>
            <MicOff size={15} />
            {' '}Mute all
          </button>
        )}
        <button className='btn s' type='button' onClick={onEnd} disabled={ending}>
          {ending ? 'Ending…' : 'End meeting'}
        </button>
      </div>

      <p className='lb' style={{ textAlign: 'center', marginTop: 8 }}>
        {connected ? 'Video connected · Click any deck tile to spotlight' : stageNote || `Video: ${connState}…`}
        {!connected && (
          <>
            {' · '}
            <button
              type='button'
              onClick={onRetry}
              style={{ background: 'none', border: 0, padding: 0, textDecoration: 'underline', cursor: 'pointer', font: 'inherit', color: 'inherit' }}
            >
              Retry
            </button>
          </>
        )}
      </p>
    </>
  );
}

const VideoStage = memo(function VideoStage({
  token,
  url,
  ending,
  onEnd,
  onMicChange,
  localCaption,
  onRemoteCaption,
  liveCaption,
  showCaptions,
  onToggleCaptions,
  railOpen,
  onToggleRail,
  isFullscreen,
  onToggleFullscreen,
  isHost,
  onModerate,
}: {
  token: string;
  url: string;
  ending: boolean;
  onEnd: () => void;
  onMicChange?: (enabled: boolean) => void;
  localCaption?: { text: string; final: boolean; seq: number } | null;
  onRemoteCaption?: (c: { speaker: string; text: string; final: boolean }) => void;
  liveCaption?: { speaker: string; text: string; final: boolean } | null;
  showCaptions: boolean;
  onToggleCaptions: () => void;
  railOpen: boolean;
  onToggleRail: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  isHost?: boolean;
  onModerate?: (action: 'mute' | 'mute_all' | 'remove', identity?: string) => Promise<void> | void;
}) {
  const [room] = useState(() => new Room({ adaptiveStream: true, dynacast: true }));
  const [stageNote, setStageNote] = useState('Connecting signal…');
  const [connError, setConnError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [useRelay, setUseRelay] = useState(false);

  useEffect(() => {
    if (!localCaption?.text || room.state !== ConnectionState.Connected) return;
    const payload = JSON.stringify({
      type: 'caption',
      speaker: room.localParticipant.name || 'Participant',
      text: localCaption.text,
      final: localCaption.final,
    });
    room.localParticipant
      .publishData(new TextEncoder().encode(payload), { reliable: localCaption.final })
      .catch(() => {});
  }, [room, localCaption]);

  useEffect(() => {
    let cancelled = false;
    setConnError('');
    setStageNote(useRelay ? 'Retrying via TURN relay…' : 'Connecting signal…');

    const onSignal = () => {
      if (!cancelled) setStageNote('Signal connected, starting WebRTC…');
    };
    const onConnected = () => {
      if (!cancelled) {
        setStageNote('');
        setConnError('');
      }
    };
    const onDisconnected = (reason?: DisconnectReason) => {
      if (!cancelled && reason && reason !== DisconnectReason.CLIENT_INITIATED) {
        setConnError(`Disconnected (${DisconnectReason[reason] ?? reason})`);
      }
    };
    const onData = (payload: Uint8Array) => {
      if (cancelled || !onRemoteCaption) return;
      try {
        const msg = JSON.parse(new TextDecoder().decode(payload)) as {
          type?: string;
          speaker?: string;
          text?: string;
          final?: boolean;
        };
        if (msg.type === 'caption' && msg.text) {
          onRemoteCaption({
            speaker: msg.speaker || 'Participant',
            text: msg.text,
            final: Boolean(msg.final),
          });
        }
      } catch {}
    };

    room
      .on(RoomEvent.SignalConnected, onSignal)
      .on(RoomEvent.Connected, onConnected)
      .on(RoomEvent.Disconnected, onDisconnected)
      .on(RoomEvent.DataReceived, onData);

    room
      .connect(url, token, {
        autoSubscribe: true,
        peerConnectionTimeout: 3000,
        ...(useRelay ? { rtcConfig: { iceTransportPolicy: 'relay' } } : {}),
      })
      .catch((err: Error) => {
        if (cancelled) return;
        if (!useRelay) {
          setUseRelay(true);
          setAttempt((a) => a + 1);
        } else {
          setConnError(err.message || 'Could not connect to LiveKit video server.');
          setStageNote('Video connection failed');
        }
      });

    return () => {
      cancelled = true;
      room
        .off(RoomEvent.SignalConnected, onSignal)
        .off(RoomEvent.Connected, onConnected)
        .off(RoomEvent.Disconnected, onDisconnected)
        .off(RoomEvent.DataReceived, onData);
      room.disconnect().catch(() => {});
    };
  }, [room, token, url, useRelay, attempt, onRemoteCaption]);

  return (
    <RoomContext.Provider value={room}>
      <RoomStage
        stageNote={stageNote}
        connError={connError}
        onRetry={() => setAttempt((a) => a + 1)}
        ending={ending}
        onEnd={onEnd}
        onMicChange={onMicChange}
        liveCaption={liveCaption}
        showCaptions={showCaptions}
        onToggleCaptions={onToggleCaptions}
        railOpen={railOpen}
        onToggleRail={onToggleRail}
        isFullscreen={isFullscreen}
        onToggleFullscreen={onToggleFullscreen}
        isHost={isHost}
        onModerate={onModerate}
      />
    </RoomContext.Provider>
  );
});

export default VideoStage;
