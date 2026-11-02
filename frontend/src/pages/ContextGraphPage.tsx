import React, { useState } from 'react';
import { GlassCard } from '../components/ui/GlassCard';
import { Badge } from '../components/ui/Badge';
import { 
  Cpu, Video, GitFork, Handshake, User, Sparkles, Search, 
  ArrowRight, Filter, Maximize2, RefreshCw, Layers 
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface GraphNode {
  id: string;
  label: string;
  type: 'MEETING' | 'DECISION' | 'COMMITMENT' | 'PERSON' | 'TOPIC';
  x: number;
  y: number;
  confidence?: number;
  excerpt?: string;
  details?: string;
  meta?: Record<string, string>;
  connections: string[];
}

const INITIAL_NODES: GraphNode[] = [
  {
    id: 'm1',
    label: 'Q3 Architecture Review',
    type: 'MEETING',
    x: 400,
    y: 260,
    excerpt: 'Comprehensive sprint sync evaluating PostgreSQL vs MongoDB for vector context memory.',
    details: 'Conducted Oct 24, 2026. 45 min duration. Full audio transcribed and chunked into pgvector.',
    meta: { Code: 'CTX-7F82K91P', Host: 'Admin User', Status: 'Completed' },
    connections: ['d1', 'c1', 'p1', 'p2', 't1'],
  },
  {
    id: 'd1',
    label: 'PostgreSQL + pgvector Adopted',
    type: 'DECISION',
    x: 200,
    y: 150,
    confidence: 0.96,
    excerpt: 'Concluded to adopt PostgreSQL with pgvector for relational integrity and vector similarity search.',
    details: 'Guarantees ACID compliance while avoiding extra vector DB ops overhead.',
    meta: { Category: 'Architecture', Status: 'Confirmed', Driver: 'Abhed Tyagi' },
    connections: ['m1', 'p2', 't1'],
  },
  {
    id: 'c1',
    label: 'Deliver Finalized ERD Diagram',
    type: 'COMMITMENT',
    x: 620,
    y: 160,
    confidence: 0.95,
    excerpt: 'Priya assigned to complete schema migrations and ERD documentation before Monday 10:00 AM.',
    details: 'Includes users, meetings, decisions, commitments, and context_embeddings tables.',
    meta: { Assignee: 'Priya Sharma', Deadline: 'Monday 10:00 AM', Status: 'In Progress' },
    connections: ['m1', 'p1'],
  },
  {
    id: 'p1',
    label: 'Priya Sharma',
    type: 'PERSON',
    x: 690,
    y: 330,
    details: 'Core Backend Contributor. Assigned to Database Architecture and Data Modeling.',
    meta: { Role: 'Engineer', OpenCommitments: '2', AttendanceRate: '98%' },
    connections: ['m1', 'c1', 'm2'],
  },
  {
    id: 'p2',
    label: 'Abhed Tyagi',
    type: 'PERSON',
    x: 150,
    y: 320,
    details: 'Infrastructure & Real-Time Lead. Lead for WebRTC signaling and STOMP message broker.',
    meta: { Role: 'Tech Lead', DecisionsAuthored: '4', AttendanceRate: '95%' },
    connections: ['m1', 'd1', 'd2'],
  },
  {
    id: 'd2',
    label: 'P2P WebRTC Mesh Signaling',
    type: 'DECISION',
    x: 230,
    y: 440,
    confidence: 0.92,
    excerpt: 'Selected STOMP WebSockets over Spring Boot for WebRTC offer/answer session negotiation.',
    details: 'Ensures zero media server hosting overhead for peer-to-peer audio and video calls.',
    meta: { Category: 'Infrastructure', Status: 'Confirmed', Latency: '<20ms' },
    connections: ['p2', 'm1', 't2'],
  },
  {
    id: 'm2',
    label: 'Sprint 4 Planning',
    type: 'MEETING',
    x: 580,
    y: 450,
    excerpt: 'Weekly roadmap planning session aligning on AI note-taker and email dispatch pipeline.',
    details: 'Scheduled session with 4 attendees.',
    meta: { Code: 'CTX-2B91A44X', Host: 'Abhed Tyagi', Status: 'Scheduled' },
    connections: ['p1', 'c2', 't2'],
  },
  {
    id: 'c2',
    label: 'Deploy Docker Compose with Postgres 16',
    type: 'COMMITMENT',
    x: 420,
    y: 530,
    confidence: 0.91,
    excerpt: 'Setup local docker-compose stack with PostgreSQL 16 pgvector image and automated seeds.',
    details: 'Target delivery before end-of-week test suite.',
    meta: { Assignee: 'Abhed Tyagi', Deadline: 'Friday 6:00 PM', Status: 'Completed' },
    connections: ['m2', 'p2'],
  },
  {
    id: 't1',
    label: 'Vector Storage & RAG',
    type: 'TOPIC',
    x: 340,
    y: 80,
    details: 'High-dimensional embeddings indexed using HNSW cosine distance in PostgreSQL context_embeddings table.',
    meta: { Dimension: '1536', IndexType: 'HNSW', SimilarityThreshold: '0.82' },
    connections: ['m1', 'd1'],
  },
  {
    id: 't2',
    label: 'Real-Time Signaling',
    type: 'TOPIC',
    x: 410,
    y: 390,
    details: 'Sub-second event bus streaming transcription deltas and WebRTC ICE candidates.',
    meta: { Protocol: 'STOMP / WSS', MessageRate: '120/sec' },
    connections: ['d2', 'm2'],
  },
];

export const ContextGraphPage: React.FC = () => {
  const navigate = useNavigate();
  const [selectedNode, setSelectedNode] = useState<GraphNode>(INITIAL_NODES[0]);
  const [filterType, setFilterType] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredNodes = INITIAL_NODES.filter((node) => {
    const matchesFilter = filterType === 'ALL' || node.type === filterType;
    const matchesSearch = node.label.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const getNodeColor = (type: GraphNode['type']) => {
    switch (type) {
      case 'MEETING':
        return 'stroke-text-primary fill-surface';
      case 'DECISION':
        return 'stroke-text-primary fill-surface-hover';
      case 'COMMITMENT':
        return 'stroke-text-primary fill-surface';
      case 'PERSON':
        return 'stroke-text-muted fill-surface-hover';
      case 'TOPIC':
        return 'stroke-text-muted fill-surface';
      default:
        return 'stroke-border fill-surface';
    }
  };

  const getNodeBadgeClass = (type: GraphNode['type']) => {
    switch (type) {
      case 'MEETING':
        return 'bg-foreground text-background';
      case 'DECISION':
        return 'border border-border bg-surface-hover text-text-primary';
      case 'COMMITMENT':
        return 'border border-border bg-surface text-text-primary';
      case 'PERSON':
        return 'border border-border bg-surface-hover text-text-secondary';
      case 'TOPIC':
        return 'border border-border bg-surface text-text-muted';
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">04 / KNOWLEDGE MEMORY GRAPH</div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Context Explorer.
          </h1>
          <p className="text-xs text-text-secondary mt-1 font-mono">
            Interactive organizational graph connecting meetings, AI decisions, commitments, and vector topics.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono uppercase px-3 py-1 rounded-full border border-border bg-surface text-text-muted">
            {INITIAL_NODES.length} Active Nodes • 18 Relations
          </span>
          <button
            onClick={() => setSelectedNode(INITIAL_NODES[0])}
            className="p-2 rounded-full border border-border hover:border-foreground/40 text-text-muted hover:text-text-primary transition-colors"
            title="Reset View"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Control Bar: Filter Pills & Search */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-surface border border-border p-4 rounded-2xl shadow-minimal">
        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'MEETING', 'DECISION', 'COMMITMENT', 'PERSON', 'TOPIC'].map((f) => (
            <button
              key={f}
              onClick={() => setFilterType(f)}
              className={`px-3 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider transition-colors ${
                filterType === f
                  ? 'bg-foreground text-background font-semibold'
                  : 'border border-border text-text-muted hover:text-text-primary hover:border-foreground/30'
              }`}
            >
              {f === 'ALL' ? 'All Entities' : f}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            placeholder="Search nodes or topics..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs font-mono rounded-full bg-surface-hover border border-border text-text-primary placeholder:text-text-muted focus:outline-none focus:border-foreground/40"
          />
        </div>
      </div>

      {/* Main Canvas & Detail Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Interactive Graph Canvas */}
        <div className="lg:col-span-2 bg-surface border border-border rounded-3xl p-6 shadow-minimal relative overflow-hidden min-h-[560px] flex items-center justify-center">
          <div className="absolute top-4 left-4 z-10 flex items-center gap-2 text-[10px] font-mono uppercase text-text-muted bg-surface/80 backdrop-blur px-2.5 py-1 rounded-full border border-border">
            <span className="w-1.5 h-1.5 rounded-full bg-status-success animate-pulse" />
            pgvector Cosine Topology Active
          </div>

          <svg className="w-full h-[520px] select-none" viewBox="0 0 820 600">
            {/* Background grid dots */}
            <defs>
              <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1" fill="currentColor" className="text-border/40" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />

            {/* Connecting Edges */}
            {INITIAL_NODES.map((node) =>
              node.connections.map((targetId) => {
                const target = INITIAL_NODES.find((n) => n.id === targetId);
                if (!target) return null;
                const isSelected = selectedNode.id === node.id || selectedNode.id === target.id;
                return (
                  <line
                    key={`${node.id}-${target.id}`}
                    x1={node.x}
                    y1={node.y}
                    x2={target.x}
                    y2={target.y}
                    stroke="currentColor"
                    strokeWidth={isSelected ? 2 : 1}
                    strokeDasharray={node.type === 'TOPIC' || target.type === 'TOPIC' ? '4 4' : 'none'}
                    className={isSelected ? 'text-foreground' : 'text-border'}
                    opacity={isSelected ? 0.9 : 0.4}
                  />
                );
              })
            )}

            {/* Render Nodes */}
            {filteredNodes.map((node) => {
              const isSelected = selectedNode.id === node.id;
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => setSelectedNode(node)}
                  className="cursor-pointer transition-transform duration-200 hover:scale-110"
                >
                  {/* Outer selection ring */}
                  {isSelected && (
                    <circle
                      r="32"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      className="text-foreground animate-pulse"
                    />
                  )}

                  {/* Main Node Circle */}
                  <circle
                    r="24"
                    strokeWidth="1.5"
                    className={`${getNodeColor(node.type)} transition-colors`}
                  />

                  {/* Node Icon */}
                  <foreignObject x="-10" y="-10" width="20" height="20">
                    <div className="flex items-center justify-center w-full h-full text-text-primary">
                      {node.type === 'MEETING' && <Video className="w-3.5 h-3.5" />}
                      {node.type === 'DECISION' && <GitFork className="w-3.5 h-3.5" />}
                      {node.type === 'COMMITMENT' && <Handshake className="w-3.5 h-3.5" />}
                      {node.type === 'PERSON' && <User className="w-3.5 h-3.5" />}
                      {node.type === 'TOPIC' && <Cpu className="w-3.5 h-3.5" />}
                    </div>
                  </foreignObject>

                  {/* Node Label Below */}
                  <text
                    y="38"
                    textAnchor="middle"
                    className={`text-[10px] font-mono tracking-tight select-none fill-current ${
                      isSelected ? 'text-text-primary font-bold' : 'text-text-secondary'
                    }`}
                  >
                    {node.label.length > 20 ? node.label.slice(0, 18) + '...' : node.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Node Inspector Drawer */}
        <div className="bg-surface border border-border rounded-3xl p-6 shadow-minimal space-y-6">
          <div className="border-b border-border pb-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full ${getNodeBadgeClass(selectedNode.type)}`}>
                {selectedNode.type}
              </span>
              {selectedNode.confidence && (
                <span className="text-[10px] font-mono text-status-success">
                  {Math.round(selectedNode.confidence * 100)}% Confidence
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-text-primary tracking-tight leading-snug">
              {selectedNode.label}
            </h2>
            <p className="text-xs text-text-secondary font-mono leading-relaxed">
              {selectedNode.details}
            </p>
          </div>

          {selectedNode.excerpt && (
            <div className="p-4 rounded-xl bg-surface-hover border border-border/80 space-y-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-text-muted flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-foreground" />
                TRANSCRIPT EXCERPT
              </span>
              <p className="text-xs text-text-primary italic leading-relaxed">
                "{selectedNode.excerpt}"
              </p>
            </div>
          )}

          {selectedNode.meta && (
            <div className="space-y-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-text-muted">
                METADATA
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                {Object.entries(selectedNode.meta).map(([k, v]) => (
                  <div key={k} className="p-2 rounded-lg bg-surface-hover/60 border border-border/50">
                    <span className="text-text-muted block text-[10px] uppercase">{k}</span>
                    <span className="text-text-primary font-semibold truncate block">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Connected Entities Links */}
          <div className="space-y-2 pt-2 border-t border-border">
            <span className="text-[10px] font-mono uppercase tracking-widest text-text-muted">
              CONNECTED NODES ({selectedNode.connections.length})
            </span>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {selectedNode.connections.map((targetId) => {
                const target = INITIAL_NODES.find((n) => n.id === targetId);
                if (!target) return null;
                return (
                  <button
                    key={target.id}
                    onClick={() => setSelectedNode(target)}
                    className="w-full p-2 rounded-xl border border-border/60 hover:border-foreground/30 hover:bg-surface-hover text-left flex items-center justify-between text-xs transition-colors"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-surface-hover border border-border text-text-muted">
                        {target.type}
                      </span>
                      <span className="text-text-primary font-medium truncate">{target.label}</span>
                    </div>
                    <ArrowRight className="w-3 h-3 text-text-muted shrink-0 ml-2" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={() => {
                if (selectedNode.type === 'MEETING') navigate('/calendar');
                else if (selectedNode.type === 'DECISION') navigate('/decisions');
                else if (selectedNode.type === 'COMMITMENT') navigate('/commitments');
                else navigate('/tasks');
              }}
              className="w-full py-2.5 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-minimal"
            >
              <span>Explore In Context &rarr;</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ContextGraphPage;
