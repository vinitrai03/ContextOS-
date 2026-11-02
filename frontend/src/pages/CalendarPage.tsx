import React from 'react';
import { useQuery } from '@tanstack/react-query';
import apiClient from '../services/apiClient';
import { GlassCard } from '../components/ui/GlassCard';
import { Badge } from '../components/ui/Badge';
import { Video, Calendar as CalendarIcon, Clock, Users, Plus, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const MOCK_MEETINGS = [
  {
    id: 'm1',
    code: 'CTX-7F82K91P',
    title: 'Q3 Architecture Review & Vector RAG',
    description: 'Review system design, STOMP signaling, pgvector schema, and LLM context extraction pipeline.',
    status: 'IN_PROGRESS',
    startTime: new Date().toISOString(),
    durationMinutes: 45,
    hostId: 'Admin User',
    isLocked: false,
  },
  {
    id: 'm2',
    code: 'CTX-2B91A44X',
    title: 'Sprint 4 Planning & Task Assignment',
    description: 'Weekly team sprint sync to track Kanban tasks and commitment deadlines.',
    status: 'SCHEDULED',
    startTime: new Date(Date.now() + 3600000 * 24).toISOString(),
    durationMinutes: 30,
    hostId: 'Abhed Tyagi',
    isLocked: false,
  },
  {
    id: 'm3',
    code: 'CTX-9L55M18Z',
    title: 'PostgreSQL pgvector Optimization',
    description: 'Benchmarking HNSW vs IVFFlat indexing for organizational context graph vector embeddings.',
    status: 'COMPLETED',
    startTime: new Date(Date.now() - 3600000 * 48).toISOString(),
    durationMinutes: 60,
    hostId: 'Vinit Rai',
    isLocked: false,
  }
];

export const CalendarPage: React.FC = () => {
  const navigate = useNavigate();
  const { data: meetings = MOCK_MEETINGS, isLoading } = useQuery({
    queryKey: ['meetings'],
    queryFn: async () => {
      try {
        const response = await apiClient.get('/meetings');
        return response.data && response.data.length > 0 ? response.data : MOCK_MEETINGS;
      } catch (err) {
        return MOCK_MEETINGS;
      }
    }
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-foreground border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">01 / SCHEDULE & CONFERENCING</div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Meeting Calendar.
          </h1>
          <p className="text-xs text-text-secondary mt-1 font-mono">View, schedule, and join active WebRTC video sessions.</p>
        </div>
        <button
          onClick={() => navigate('/meetings/new')}
          className="px-4 py-2 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center gap-1.5 shadow-minimal w-fit"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Meeting</span>
        </button>
      </div>

      {/* Meetings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {meetings?.length === 0 ? (
          <div className="col-span-full p-12 text-center text-text-muted border border-dashed border-border rounded-2xl bg-surface/50 font-mono text-xs">
            No meetings scheduled yet. Schedule one to get started.
          </div>
        ) : (
          meetings?.map((meeting: any) => {
            const isLive = meeting.status === 'IN_PROGRESS';
            return (
              <GlassCard key={meeting.id} className="p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-3.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-mono uppercase tracking-widest px-2.5 py-0.5 rounded-full border border-border bg-surface-hover text-text-secondary flex items-center gap-1.5">
                      {isLive && <span className="w-1.5 h-1.5 rounded-full bg-status-error animate-pulse" />}
                      {meeting.status}
                    </span>
                    <span className="text-[10px] font-mono text-text-muted">{meeting.code}</span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-text-primary line-clamp-1">{meeting.title}</h3>
                    <p className="text-xs text-text-secondary line-clamp-2 mt-1 leading-relaxed">{meeting.description || 'No agenda notes specified.'}</p>
                  </div>
                  
                  <div className="space-y-1.5 pt-2 border-t border-border/60 text-xs font-mono text-text-muted">
                    <div className="flex items-center gap-2">
                      <Clock className="w-3 h-3 text-text-muted" />
                      <span>{new Date(meeting.startTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })} ({meeting.durationMinutes} min)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-3 h-3 text-text-muted" />
                      <span>Host: {meeting.hostId}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-border flex items-center gap-2">
                  <button
                    onClick={() => navigate(`/meet/${meeting.code || 'CTX-7F82K91P'}`)}
                    disabled={meeting.status === 'COMPLETED' || meeting.status === 'CANCELLED'}
                    className="flex-1 px-4 py-2 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 disabled:opacity-40 transition-opacity flex items-center justify-center gap-2 shadow-minimal"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Join Room</span>
                  </button>
                  <button
                    onClick={() => navigate(`/meetings/${meeting.id || 'm1'}`)}
                    className="px-4 py-2 rounded-full border border-border text-xs font-semibold uppercase tracking-wider hover:border-foreground/40 transition-colors"
                  >
                    Details
                  </button>
                </div>
              </GlassCard>
            );
          })
        )}
      </div>
    </div>
  );
};

export default CalendarPage;
