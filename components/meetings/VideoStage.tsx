'use client';
import '@livekit/components-styles';
import { useState } from 'react';
import {
  GridLayout,
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  useLocalParticipant,
  useTracks,
} from '@livekit/components-react';
import { Track } from 'livekit-client';
import { Mic, MicOff, MonitorUp, Video, VideoOff } from 'lucide-react';

function RoomStage({
  ending,
  onEnd,
}: {
  ending: boolean;
  onEnd: () => void;
}) {
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const [mediaError, setMediaError] = useState('');

  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );

  const toggleMic = async () => {
    setMediaError('');
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch (e) {
      setMediaError((e as Error).message || 'Could not toggle microphone.');
    }
  };

  const toggleCam = async () => {
    setMediaError('');
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    } catch (e) {
      setMediaError((e as Error).message || 'Could not toggle camera.');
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
      <div style={{ borderRadius: 20, overflow: 'hidden', background: '#0A0A0A', border: '1px solid var(--line)' }}>
        <GridLayout tracks={tracks} style={{ height: 420 }}>
          <ParticipantTile />
        </GridLayout>
        <RoomAudioRenderer />
      </div>

      {mediaError && <p className='err' style={{ textAlign: 'center' }}>{mediaError}</p>}

      <div className='ctl'>
        <button className='t' type='button' aria-pressed={!isMicrophoneEnabled} onClick={toggleMic}>
          {isMicrophoneEnabled ? <Mic size={15} /> : <MicOff size={15} />}
          {' '}{isMicrophoneEnabled ? 'Mute' : 'Unmute'}
        </button>
        <button className='t' type='button' aria-pressed={!isCameraEnabled} onClick={toggleCam}>
          {isCameraEnabled ? <Video size={15} /> : <VideoOff size={15} />}
          {' '}{isCameraEnabled ? 'Stop video' : 'Start video'}
        </button>
        <button className='t' type='button' aria-pressed={isScreenShareEnabled} onClick={toggleShare}>
          <MonitorUp size={15} />
          {' '}{isScreenShareEnabled ? 'Stop sharing' : 'Share screen'}
        </button>
        <button className='btn s' type='button' onClick={onEnd} disabled={ending}>
          {ending ? 'Ending…' : 'End meeting'}
        </button>
      </div>
    </>
  );
}

export default function VideoStage({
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

  return (
    <div>
      <LiveKitRoom
        video={true}
        audio={true}
        token={token}
        serverUrl={url}
        data-lk-theme='default'
        onError={(err) => setConnError(err.message)}
      >
        <RoomStage ending={ending} onEnd={onEnd} />
      </LiveKitRoom>
      {connError && <p className='err' style={{ textAlign: 'center' }}>{connError}</p>}
    </div>
  );
}
