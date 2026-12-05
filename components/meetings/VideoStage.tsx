'use client';
import { memo, useCallback, useState } from 'react';
import {
  isTrackReference,
  LiveKitRoom,
  RoomAudioRenderer,
  useConnectionState,
  useLocalParticipant,
  useTracks,
  VideoTrack,
} from '@livekit/components-react';
import { ConnectionState, DisconnectReason, Track } from 'livekit-client';
import { Mic, MicOff, MonitorUp, Video, VideoOff } from 'lucide-react';

function initialsOf(name: string) {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (!parts.length) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function RoomStage({
  ending,
  onEnd,
}: {
  ending: boolean;
  onEnd: () => void;
}) {
  const connState = useConnectionState();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const [mediaError, setMediaError] = useState('');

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

      {mediaError && <p className='err' style={{ textAlign: 'center', marginTop: 10 }}>{mediaError}</p>}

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
        {connected ? 'Video connected' : `Video: ${connState}…`}
      </p>
    </>
  );
}

const VideoStage = memo(function VideoStage({
  token,
  url,
  ending,
  onEnd,
}: {
  token: string;
  url: string;
  ending: boolean;
  onEnd: () => void;
}) {
  const [connError, setConnError] = useState('');

  const handleConnected = useCallback(() => setConnError(''), []);
  const handleError = useCallback((err: Error) => setConnError(err.message), []);
  const handleDisconnected = useCallback((reason?: DisconnectReason) => {
    if (reason && reason !== DisconnectReason.CLIENT_INITIATED) {
      setConnError(`Video disconnected (${DisconnectReason[reason] ?? reason})`);
    }
  }, []);

  return (
    <div>
      <LiveKitRoom
        connect={true}
        video={false}
        audio={false}
        token={token}
        serverUrl={url}
        onConnected={handleConnected}
        onError={handleError}
        onDisconnected={handleDisconnected}
      >
        <RoomStage ending={ending} onEnd={onEnd} />
      </LiveKitRoom>
      {connError && <p className='err' style={{ textAlign: 'center' }}>{connError}</p>}
    </div>
  );
});

export default VideoStage;
