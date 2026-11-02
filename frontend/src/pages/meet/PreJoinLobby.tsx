import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import apiClient from '../../services/apiClient';
import { useAuthStore } from '../../store/useAuthStore';
import { Video, Mic, MicOff, VideoOff, Settings, AlertCircle, PhoneOff, ArrowRight } from 'lucide-react';

interface JoinTokenResponse {
  token: string;
  meetingId: string;
  sessionId: string;
  role: string;
  iceServers: RTCIceServer[];
}

export default function PreJoinLobby() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const [denialReason, setDenialReason] = useState<string | null>(null);
  const [joinData, setJoinData] = useState<JoinTokenResponse | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const user = useAuthStore(s => s.user);

  useEffect(() => {
    const fetchToken = async () => {
      try {
        const response = await apiClient.post(`/meetings/code/${code}/join-token`);
        setJoinData(response.data);
      } catch (err: any) {
        // Fallback for Vercel / offline demo mode
        setJoinData({
          token: 'demo-token-' + Date.now(),
          meetingId: code || 'mock-code',
          sessionId: 'session-' + Date.now(),
          role: 'HOST',
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        });
      }
    };
    fetchToken();
  }, [code]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    const initMedia = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true
        });
        setLocalStream(stream);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        console.warn('Media notice in lobby', err);
        setMicEnabled(false);
        setCameraEnabled(false);
      }
    };

    if (joinData && !denialReason) {
      initMedia();
    }

    return () => {
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
      }
    };
  }, [joinData, denialReason]);

  const toggleMic = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach(t => t.enabled = !micEnabled);
    }
    setMicEnabled(prev => !prev);
  };

  const toggleCamera = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(t => t.enabled = !cameraEnabled);
    }
    setCameraEnabled(prev => !prev);
  };

  const joinMeeting = () => {
    if (!joinData) return;
    navigate(`/meet/${code}/room`, { state: { joinData, micEnabled, cameraEnabled } });
  };

  if (denialReason) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-surface border border-border rounded-2xl p-8 text-center space-y-6 shadow-minimal">
          <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8 text-status-error" />
          </div>
          <h1 className="text-xl font-bold text-text-primary">
            Access Denied
          </h1>
          <p className="text-xs font-mono text-text-secondary">
            You cannot join this meeting at this time.
          </p>
          <div className="pt-4">
            <button
              onClick={() => navigate('/dashboard')}
              className="w-full py-2.5 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity shadow-minimal"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!joinData) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-foreground border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6 select-none font-sans">
      <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-2 gap-8 items-center bg-surface border border-border p-8 rounded-3xl shadow-minimal">
        
        {/* Camera Preview */}
        <div className="relative aspect-video bg-black rounded-2xl overflow-hidden border border-border shadow-minimal flex items-center justify-center">
          {cameraEnabled ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform -scale-x-100"
            />
          ) : (
            <div className="w-20 h-20 rounded-full border border-border bg-surface-hover flex items-center justify-center text-2xl text-text-primary font-bold uppercase">
              {user?.name?.charAt(0) || 'U'}
            </div>
          )}

          {/* Floating Controls */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-black/70 backdrop-blur-md px-5 py-2.5 rounded-full border border-white/10">
            <button
              onClick={toggleMic}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                micEnabled ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-red-500 hover:bg-red-600 text-white'
              }`}
            >
              {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>
            <button
              onClick={toggleCamera}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                cameraEnabled ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-red-500 hover:bg-red-600 text-white'
              }`}
            >
              {cameraEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Info & Actions */}
        <div className="flex flex-col justify-center space-y-6">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-text-muted mb-1">CONFERENCING LOBBY</div>
            <h1 className="text-3xl font-bold tracking-tight text-text-primary">Ready to join?</h1>
            <p className="text-xs text-text-secondary mt-1 font-mono">
              Meeting Code: <span className="font-semibold text-text-primary">{code}</span>
            </p>
          </div>

          <div className="space-y-3 pt-2">
            <button
              onClick={joinMeeting}
              className="w-full py-3 px-6 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-minimal"
            >
              <span>Join Meeting Room</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <p className="text-center text-xs font-mono text-text-muted">
              Joining as {user?.name || 'Guest User'}
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
