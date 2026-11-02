import React from 'react';
import { GlassCard } from '../components/ui/GlassCard';
import { Handshake, Clock, User, CheckCircle2 } from 'lucide-react';
import apiClient from '../services/apiClient';

const MOCK_COMMITMENTS = [
  {
    id: 'c1',
    person: 'Priya Sharma',
    description: 'Deliver finalized ERD and System Architecture documentation before Monday 10:00 AM.',
    status: 'IN_PROGRESS',
    deadline: 'Next Monday, 10:00 AM',
    meeting: 'Q3 Architecture Review',
    confidence: 0.95,
  },
  {
    id: 'c2',
    person: 'Abhed Tyagi',
    description: 'Deploy docker-compose configuration with Postgres 16 and pgvector for integration testing.',
    status: 'FULFILLED',
    deadline: 'Friday, 6:00 PM',
    meeting: 'Sprint 3 Design Session',
    confidence: 0.91,
  },
  {
    id: 'c3',
    person: 'Rahul Verma',
    description: 'Review STOMP signaling broker security rules with the faculty evaluator.',
    status: 'PENDING',
    deadline: 'Wednesday, 2:00 PM',
    meeting: 'Faculty Review Preparation',
    confidence: 0.89,
  }
];

export const CommitmentsPage: React.FC = () => {
  const [commitments, setCommitments] = React.useState<any[]>(MOCK_COMMITMENTS);

  React.useEffect(() => {
    const fetchCommitments = async () => {
      try {
        const res = await apiClient.get('/commitments');
        if (res.data && res.data.length > 0) {
          setCommitments(res.data);
        }
      } catch (err) {
        // Fallback to demo commitments
      }
    };
    fetchCommitments();
  }, []);

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">02 / COMMITMENT LEDGER</div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Tracked Commitments.
          </h1>
          <p className="text-xs text-text-secondary mt-1 font-mono">Verbal pledges and deliverable promises detected by AI from meeting audio.</p>
        </div>
      </div>

      {/* Commitments List */}
      <div className="space-y-4">
        {commitments.map((c) => {
          const isFulfilled = c.status === 'FULFILLED';
          return (
            <GlassCard key={c.id} className="p-6 space-y-4 hover:border-foreground/30 transition-all">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/50 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full border border-border bg-surface-hover flex items-center justify-center font-bold text-xs text-text-primary">
                    {c.person.charAt(0)}
                  </div>
                  <span className="font-semibold text-xs text-text-primary">{c.person}</span>
                  <span className="text-[10px] font-mono text-text-muted">Origin: {c.meeting}</span>
                </div>

                <div className="flex items-center gap-3 text-xs font-mono text-text-muted">
                  <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full border border-border bg-surface-hover text-text-secondary flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${isFulfilled ? 'bg-status-success' : 'bg-status-warning'}`} />
                    {c.status}
                  </span>
                  <span>Confidence: {(c.confidence * 100).toFixed(0)}%</span>
                </div>
              </div>

              <div>
                <p className="text-xs text-text-secondary leading-relaxed font-mono bg-surface-hover/40 p-3.5 rounded-xl border border-border">
                  "{c.description}"
                </p>
                <div className="flex items-center gap-2 text-xs font-mono text-text-muted mt-3">
                  <Clock className="w-3.5 h-3.5 text-text-muted" />
                  <span>Agreed Deadline: <strong className="text-text-primary">{c.deadline}</strong></span>
                </div>
              </div>
            </GlassCard>
          );
        })}
      </div>
    </div>
  );
};

export default CommitmentsPage;
