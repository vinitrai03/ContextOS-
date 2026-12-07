'use client';
import { memo, useEffect, useState } from 'react';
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
import { Mic, MicOff, MonitorUp, Video, VideoOff } from 'lucide-react';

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
}: {
  stageNote: string;
  connError: string;
  onRetry: () => void;
  ending: boolean;
  onEnd: () => void;
  onMicChange?: (enabled: boolean) => void;
}) {
  const connState = useConnectionState();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const [mediaError, setMediaError] = useState('');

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

  return (
    <>
      <div
        className='tiles'
        style={{
          gridTemplateColumns: tracks.length <= 1 ? '1fr' : '1fr 1fr',
        }}
      >
        {tracks.map((t, idx) => {
          const p = t.participant;
          const isLocal = p.identity === localParticipant.identity;
          const displayName = isLocal ? 'You' : p.name || p.identity || 'Participant';
          const isScreen = t.source === Track.Source.ScreenShare;
          const hasVideo = isTrackReference(t) && Boolean(t.publication?.track) && !t.publication.isMuted;

          return (
            <div
              key={`${p.identity}-${t.source}-${idx}`}
              className={`tile ${p.isSpeaking ? 'sp' : ''}`}
              style={{ overflow: 'hidden', gridColumn: isScreen ? '1 / -1' : undefined }}
            >
              {hasVideo && isTrackReference(t) ? (
                <VideoTrack
                  trackRef={t}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: isScreen ? 'contain' : 'cover',
                    transform: isLocal && !isScreen ? 'scaleX(-1)' : undefined,
                  }}
                />
              ) : (
                <div className='av'>{initialsOf(p.name || p.identity || 'U')}</div>
              )}
              <span>
                {isScreen ? `${displayName} (screen)` : displayName}
                {!p.isMicrophoneEnabled && !isScreen ? ' · Muted' : ''}
              </span>
            </div>
          );
        })}
        <RoomAudioRenderer />
      </div>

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
        <button className='btn s' type='button' onClick={onEnd} disabled={ending}>
          {ending ? 'Ending…' : 'End meeting'}
        </button>
      </div>

      <p className='lb' style={{ textAlign: 'center', marginTop: 8 }}>
        {connected ? 'Video connected' : stageNote || `Video: ${connState}…`}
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
}: {
  token: string;
  url: string;
  ending: boolean;
  onEnd: () => void;
  onMicChange?: (enabled: boolean) => void;
}) {
  const [room] = useState(() => new Room({ adaptiveStream: true, dynacast: true }));
  const [stageNote, setStageNote] = useState('Connecting signal…');
  const [connError, setConnError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [useRelay, setUseRelay] = useState(false);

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

    room
      .on(RoomEvent.SignalConnected, onSignal)
      .on(RoomEvent.Connected, onConnected)
      .on(RoomEvent.Disconnected, onDisconnected);

    room
      .connect(url, token, {
        autoSubscribe: true,
        peerConnectionTimeout: 8000,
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
        .off(RoomEvent.Disconnected, onDisconnected);
      room.disconnect().catch(() => {});
    };
  }, [room, token, url, useRelay, attempt]);

  return (
    <RoomContext.Provider value={room}>
      <RoomStage
        stageNote={stageNote}
        connError={connError}
        onRetry={() => setAttempt((a) => a + 1)}
        ending={ending}
        onEnd={onEnd}
        onMicChange={onMicChange}
      />
    </RoomContext.Provider>
  );
});

export default VideoStage;
