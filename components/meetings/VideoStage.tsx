'use client';
import '@livekit/components-styles';
import {
  ControlBar,
  GridLayout,
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  useTracks,
} from '@livekit/components-react';
import { Track } from 'livekit-client';

function RoomGrid() {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );

  return (
    <GridLayout tracks={tracks} style={{ height: 420 }}>
      <ParticipantTile />
    </GridLayout>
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
  return (
    <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line, #8883)' }}>
      <LiveKitRoom
        video={true}
        audio={true}
        token={token}
        serverUrl={url}
        data-lk-theme='default'
        style={{ background: '#0a0a0a' }}
      >
        <RoomGrid />
        <RoomAudioRenderer />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '10px 14px', borderTop: '1px solid rgba(255,255,255,.1)' }}>
          <ControlBar controls={{ microphone: true, camera: true, screenShare: true, chat: false, leave: false }} />
          <button className='btn s' type='button' onClick={onEnd} disabled={ending}>
            {ending ? 'Ending…' : 'End meeting'}
          </button>
        </div>
      </LiveKitRoom>
    </div>
  );
}
