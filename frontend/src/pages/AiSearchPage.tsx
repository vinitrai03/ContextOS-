import React, { useState } from 'react';
import { GlassCard } from '../components/ui/GlassCard';
import { Badge } from '../components/ui/Badge';
import { 
  Sparkles, Search, ArrowRight, CornerDownLeft, Clock, 
  Video, GitFork, Copy, Check, FileText, SlidersHorizontal, ArrowUpRight 
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface SearchResult {
  id: string;
  query: string;
  answer: string;
  similarity: number;
  sources: {
    meetingTitle: string;
    meetingCode: string;
    speaker: string;
    timestamp: string;
    quote: string;
  }[];
  relatedEntities: { type: string; label: string; route: string }[];
}

const SAMPLE_QUERIES = [
  'What did we decide about PostgreSQL and pgvector?',
  'What are the open commitments due by next week?',
  'Explain our WebRTC peer-to-peer signaling architecture.',
  'Summarize the key takeaways from the Q3 Architecture Review.',
];

const PRESET_RESULTS: Record<string, SearchResult> = {
  postgres: {
    id: 'res-1',
    query: 'What did we decide about PostgreSQL and pgvector?',
    answer:
      'The engineering team unanimously decided to adopt PostgreSQL 16 with the native pgvector extension for ContextOS organizational memory. This guarantees ACID compliance and unified SQL joins for context queries, avoiding the operational overhead and synchronicity risks of running a disconnected third-party vector database.',
    similarity: 0.96,
    sources: [
      {
        meetingTitle: 'Q3 Architecture Review',
        meetingCode: 'CTX-7F82K91P',
        speaker: 'Abhed Tyagi',
        timestamp: '00:05:12',
        quote: 'PostgreSQL has native pgvector support now, which is ideal for relational consistency and fast vector similarity search without extra network hops.',
      },
      {
        meetingTitle: 'Sprint 3 Design Session',
        meetingCode: 'CTX-9L55M18Z',
        speaker: 'Rahul Verma',
        timestamp: '00:18:40',
        quote: 'Using pgvector eliminates the need for separate Pinecone/Milvus cluster maintenance for our university demo environment.',
      },
    ],
    relatedEntities: [
      { type: 'DECISION', label: 'PostgreSQL with pgvector Adopted', route: '/decisions' },
      { type: 'COMMITMENT', label: 'Priya schema migrations due Monday', route: '/commitments' },
      { type: 'MEETING', label: 'Q3 Architecture Review', route: '/calendar' },
    ],
  },
  commitments: {
    id: 'res-2',
    query: 'What are the open commitments due by next week?',
    answer:
      'Currently, there are two high-priority commitments tracked in the ledger: 1) Priya Sharma is committed to delivering the finalized ERD diagrams and system documentation by Monday 10:00 AM. 2) Abhed Tyagi has committed to configuring Docker Compose with Postgres 16 and pgvector for integration tests by Friday 6:00 PM.',
    similarity: 0.94,
    sources: [
      {
        meetingTitle: 'Q3 Architecture Review',
        meetingCode: 'CTX-7F82K91P',
        speaker: 'Priya Sharma',
        timestamp: '00:41:20',
        quote: 'I will complete the schema migrations, ERD documentation, and pull request before Monday 10:00 AM.',
      },
    ],
    relatedEntities: [
      { type: 'COMMITMENT', label: 'Deliver Finalized ERD Diagram', route: '/commitments' },
      { type: 'TASK', label: 'Prepare project documentation', route: '/tasks' },
    ],
  },
  webrtc: {
    id: 'res-3',
    query: 'Explain our WebRTC peer-to-peer signaling architecture.',
    answer:
      'ContextOS uses a P2P WebRTC mesh design where video and audio media streams flow directly between participants. Signaling (SDP Offer, Answer, and ICE candidates) is coordinated in real-time over Spring Boot WebSockets using the STOMP protocol, ensuring lightweight sub-20ms negotiation without expensive media server infrastructure.',
    similarity: 0.92,
    sources: [
      {
        meetingTitle: 'Real-time Infrastructure Sync',
        meetingCode: 'CTX-7F82K91P',
        speaker: 'Abhed Tyagi',
        timestamp: '00:12:05',
        quote: 'By leveraging Spring STOMP topics for signaling and browser-native WebRTC, we get zero media server hosting costs and minimal stream latency.',
      },
    ],
    relatedEntities: [
      { type: 'DECISION', label: 'P2P Mesh WebRTC Signaling via Spring STOMP', route: '/decisions' },
      { type: 'GRAPH', label: 'Real-Time Signaling Topic Node', route: '/graph' },
    ],
  },
};

export const AiSearchPage: React.FC = () => {
  const navigate = useNavigate();
  const [inputQuery, setInputQuery] = useState('');
  const [activeResult, setActiveResult] = useState<SearchResult>(PRESET_RESULTS['postgres']);
  const [isSearching, setIsSearching] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleSearch = (queryText: string) => {
    if (!queryText.trim()) return;
    setIsSearching(true);
    setInputQuery(queryText);

    setTimeout(() => {
      const lower = queryText.toLowerCase();
      if (lower.includes('commit') || lower.includes('priya') || lower.includes('task') || lower.includes('week')) {
        setActiveResult(PRESET_RESULTS['commitments']);
      } else if (lower.includes('webrtc') || lower.includes('signal') || lower.includes('video') || lower.includes('stomp')) {
        setActiveResult(PRESET_RESULTS['webrtc']);
      } else {
        setActiveResult({
          ...PRESET_RESULTS['postgres'],
          query: queryText,
        });
      }
      setIsSearching(false);
    }, 450);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(activeResult.answer);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">05 / VECTOR RAG INTELLIGENCE</div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            AI Assistant & Search.
          </h1>
          <p className="text-xs text-text-secondary mt-1 font-mono">
            Natural language query over all organizational transcripts, extracted decisions, and knowledge memory.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono uppercase px-3 py-1 rounded-full border border-border bg-surface text-text-muted">
            text-embedding-3-small • HNSW
          </span>
        </div>
      </div>

      {/* Query Search Bar */}
      <div className="bg-surface border border-border rounded-3xl p-4 md:p-6 shadow-minimal space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch(inputQuery);
          }}
          className="relative flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              placeholder="Ask anything about past meetings, decisions, or commitments..."
              className="w-full pl-11 pr-4 py-3 text-sm rounded-full bg-surface-hover border border-border text-text-primary placeholder:text-text-muted focus:outline-none focus:border-foreground/40 font-sans"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching}
            className="px-6 py-3 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 disabled:opacity-50 transition-all flex items-center gap-2 shrink-0 shadow-minimal"
          >
            <span>{isSearching ? 'Querying...' : 'Ask AI'}</span>
            <CornerDownLeft className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Suggested Queries Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[10px] font-mono uppercase tracking-widest text-text-muted mr-1">
            SUGGESTIONS:
          </span>
          {SAMPLE_QUERIES.map((q) => (
            <button
              key={q}
              onClick={() => handleSearch(q)}
              className="px-3 py-1 rounded-full text-xs font-mono border border-border bg-surface hover:border-foreground/30 hover:bg-surface-hover text-text-secondary transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Query Result Card */}
      {activeResult && (
        <div className="space-y-6">
          <GlassCard className="p-6 md:p-8 space-y-6">
            {/* Query & Confidence Meta */}
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full border border-border bg-surface-hover flex items-center justify-center text-text-primary">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    {activeResult.query}
                  </h3>
                  <div className="text-[10px] font-mono text-text-muted flex items-center gap-2 mt-0.5">
                    <span>Synthesized via Context Engine</span>
                    <span>•</span>
                    <span className="text-status-success font-medium">
                      {Math.round(activeResult.similarity * 100)}% Cosine Match
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleCopy}
                className="p-2 rounded-full border border-border hover:border-foreground/40 text-text-muted hover:text-text-primary transition-colors flex items-center gap-1.5 text-xs font-mono"
                title="Copy Answer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-status-success" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {/* Synthesized Answer Body */}
            <div className="text-sm text-text-primary leading-relaxed bg-surface-hover/30 p-5 rounded-2xl border border-border/60">
              <p>{activeResult.answer}</p>
            </div>

            {/* Connected Knowledge Entities */}
            {activeResult.relatedEntities.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-border">
                <span className="text-[10px] font-mono uppercase tracking-widest text-text-muted">
                  LINKED CONTEXT ENTITIES
                </span>
                <div className="flex flex-wrap gap-2">
                  {activeResult.relatedEntities.map((ent, idx) => (
                    <button
                      key={idx}
                      onClick={() => navigate(ent.route)}
                      className="px-3 py-1.5 rounded-full border border-border hover:border-foreground/40 text-xs font-mono flex items-center gap-2 bg-surface hover:bg-surface-hover transition-colors"
                    >
                      <span className="text-[9px] uppercase px-1 rounded bg-surface-hover text-text-muted">
                        {ent.type}
                      </span>
                      <span className="text-text-primary font-medium">{ent.label}</span>
                      <ArrowUpRight className="w-3 h-3 text-text-muted" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Source Citations */}
            <div className="space-y-3 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-widest text-text-muted">
                  GROUNDED CITATIONS & TRANSCRIPT SNIPPETS ({activeResult.sources.length})
                </span>
                <span className="text-[10px] font-mono text-text-muted">
                  Source: PostgreSQL pgvector
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeResult.sources.map((src, i) => (
                  <div
                    key={i}
                    className="p-4 rounded-2xl border border-border/80 bg-surface-hover/50 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <div className="flex items-center gap-2">
                        <Video className="w-3 h-3 text-text-muted" />
                        <span className="font-semibold text-text-primary">{src.meetingTitle}</span>
                      </div>
                      <span className="text-[10px] text-text-muted">{src.timestamp}</span>
                    </div>

                    <p className="text-xs text-text-secondary italic leading-relaxed">
                      "{src.quote}"
                    </p>

                    <div className="pt-2 border-t border-border/40 flex items-center justify-between text-[10px] font-mono text-text-muted">
                      <span>Speaker: {src.speaker}</span>
                      <button
                        onClick={() => navigate('/calendar')}
                        className="hover:text-text-primary underline underline-offset-2 flex items-center gap-1"
                      >
                        Session Log <ArrowRight className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
};

export default AiSearchPage;
