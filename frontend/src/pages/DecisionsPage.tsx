import React from 'react';
import { GlassCard } from '../components/ui/GlassCard';
import { GitFork, Search, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import apiClient from '../services/apiClient';

const MOCK_DECISIONS = [
  {
    id: 'd1',
    title: 'Adopt PostgreSQL with pgvector for Unified Organizational Memory',
    reason: 'Eliminates separate vector store infrastructure while guaranteeing ACID compliance and unified SQL joins for context queries.',
    status: 'CONFIRMED',
    meeting: 'Q3 Architecture Review',
    date: 'Oct 24, 2026',
    confidence: 0.96,
  },
  {
    id: 'd2',
    title: 'P2P Mesh WebRTC Signaling via Spring STOMP WebSockets',
    reason: 'Keeps audio/video streams low-latency and private while meeting session metadata is persisted in Redis.',
    status: 'CONFIRMED',
    meeting: 'Real-time Infrastructure Sync',
    date: 'Oct 22, 2026',
    confidence: 0.92,
  },
  {
    id: 'd3',
    title: 'Client-Side Web Speech STT with Server-Side LLM Normalization',
    reason: 'Bypasses expensive third-party audio streaming APIs, keeping capstone project running zero-cost in offline demo mode.',
    status: 'PROPOSED',
    meeting: 'Sprint 3 Design Session',
    date: 'Oct 19, 2026',
    confidence: 0.88,
  }
];

export const DecisionsPage: React.FC = () => {
  const [decisions, setDecisions] = React.useState<any[]>(MOCK_DECISIONS);
  const [searchQuery, setSearchQuery] = React.useState('');

  React.useEffect(() => {
    const fetchDecisions = async () => {
      try {
        const res = await apiClient.get('/decisions');
        if (res.data && res.data.length > 0) {
          setDecisions(res.data);
        }
      } catch (err) {
        // Fallback to demo mock
      }
    };
    fetchDecisions();
  }, []);

  const filteredDecisions = decisions.filter(d => 
    d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.reason.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.meeting?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">02 / DECISION LEDGER</div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            AI Decision Register.
          </h1>
          <p className="text-xs text-text-secondary mt-1 font-mono">Structured architectural and strategic decisions extracted automatically from meetings.</p>
        </div>

        {/* Minimal Pill Search */}
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search decisions or rationales..."
            className="w-full bg-surface border border-border rounded-full pl-9 pr-4 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-foreground/40 transition-colors shadow-minimal"
          />
        </div>
      </div>

      {/* Decisions List */}
      <div className="space-y-4">
        {filteredDecisions.length === 0 ? (
          <div className="p-12 text-center text-text-muted border border-dashed border-border rounded-2xl bg-surface/50 font-mono text-xs">
            No decisions match your search criteria.
          </div>
        ) : (
          filteredDecisions.map((decision) => (
            <GlassCard key={decision.id} className="p-6 space-y-4 hover:border-foreground/30 transition-all">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/50 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-widest px-2.5 py-0.5 rounded-full border border-border bg-surface-hover text-text-secondary flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
                    {decision.status}
                  </span>
                  <span className="text-xs font-mono text-text-muted">Origin: {decision.meeting}</span>
                </div>
                <div className="text-xs font-mono text-text-muted flex items-center gap-3">
                  <span>Confidence: {(decision.confidence * 100).toFixed(0)}%</span>
                  <span>{decision.date}</span>
                </div>
              </div>

              <div>
                <h3 className="text-base font-bold text-text-primary">{decision.title}</h3>
                <div className="mt-2.5 p-3.5 rounded-xl bg-surface-hover/40 border border-border">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-text-muted block mb-1">
                    AI EXTRACTED RATIONALE:
                  </span>
                  <p className="text-xs text-text-secondary leading-relaxed font-mono">{decision.reason}</p>
                </div>
              </div>
            </GlassCard>
          ))
        )}
      </div>
    </div>
  );
};

export default DecisionsPage;
