import React, { useState } from 'react';
import { GlassCard } from '../components/ui/GlassCard';
import { Badge } from '../components/ui/Badge';
import { 
  ShieldCheck, Search, Download, Filter, ChevronDown, 
  ChevronUp, User, Globe, Clock, CheckCircle2, AlertTriangle 
} from 'lucide-react';

interface AuditLog {
  id: string;
  timestamp: string;
  eventType: 'AUTH_LOGIN' | 'MEETING_SESSION' | 'DECISION_EXTRACTED' | 'EMAIL_DISPATCH' | 'VECTOR_QUERY';
  actor: string;
  ipAddress: string;
  status: 'SUCCESS' | 'WARNING' | 'FAILED';
  summary: string;
  details: Record<string, any>;
}

const INITIAL_LOGS: AuditLog[] = [
  {
    id: 'aud-1092',
    timestamp: '2026-10-24 11:45:02',
    eventType: 'DECISION_EXTRACTED',
    actor: 'Context Engine LLM',
    ipAddress: '127.0.0.1 (internal)',
    status: 'SUCCESS',
    summary: 'Decision "PostgreSQL with pgvector Adopted" extracted from CTX-7F82K91P transcript with 0.96 confidence.',
    details: {
      meetingId: 'm1',
      sessionCode: 'CTX-7F82K91P',
      confidenceScore: 0.96,
      tokensUsed: 420,
      model: 'gpt-4o-mini',
    },
  },
  {
    id: 'aud-1091',
    timestamp: '2026-10-24 11:42:18',
    eventType: 'EMAIL_DISPATCH',
    actor: 'assistant@contextos.local',
    ipAddress: '10.0.0.4 (mailer)',
    status: 'SUCCESS',
    summary: 'Automated executive summary dispatched to team@contextos.local following human approval.',
    details: {
      recipients: ['team@contextos.local'],
      subject: 'Architecture Decision: PostgreSQL Adopted',
      approvedBy: 'Admin User',
    },
  },
  {
    id: 'aud-1090',
    timestamp: '2026-10-24 11:20:00',
    eventType: 'MEETING_SESSION',
    actor: 'admin@contextos.local',
    ipAddress: '192.168.1.45',
    status: 'SUCCESS',
    summary: 'Started WebRTC session CTX-7F82K91P with STOMP signaling broker.',
    details: {
      sessionCode: 'CTX-7F82K91P',
      role: 'HOST',
      iceServers: ['stun:stun.l.google.com:19302'],
    },
  },
  {
    id: 'aud-1089',
    timestamp: '2026-10-24 11:15:22',
    eventType: 'AUTH_LOGIN',
    actor: 'admin@contextos.local',
    ipAddress: '192.168.1.45',
    status: 'SUCCESS',
    summary: 'Successful JWT authentication exchange for Administrator role.',
    details: {
      tokenType: 'Bearer',
      expiresIn: 86400,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130',
    },
  },
  {
    id: 'aud-1088',
    timestamp: '2026-10-24 10:55:40',
    eventType: 'VECTOR_QUERY',
    actor: 'priya@contextos.local',
    ipAddress: '192.168.1.88',
    status: 'SUCCESS',
    summary: 'Executed semantic similarity search: "PostgreSQL pgvector storage benchmark".',
    details: {
      queryLatencyMs: 114,
      resultsCount: 4,
      cosineThreshold: 0.82,
    },
  },
];

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>(INITIAL_LOGS);
  const [filterType, setFilterType] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredLogs = logs.filter((log) => {
    const matchesFilter = filterType === 'ALL' || log.eventType === filterType;
    const matchesSearch =
      log.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.actor.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.ipAddress.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const getStatusBadge = (status: AuditLog['status']) => {
    switch (status) {
      case 'SUCCESS':
        return (
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border border-border bg-surface-hover text-status-success flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
            SUCCESS
          </span>
        );
      case 'WARNING':
        return (
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border border-border bg-surface-hover text-status-warning flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-status-warning" />
            WARNING
          </span>
        );
      case 'FAILED':
        return (
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border border-border bg-surface-hover text-status-error flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-status-error" />
            FAILED
          </span>
        );
    }
  };

  const handleExport = () => {
    const jsonStr = JSON.stringify(logs, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `contextos_audit_logs_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">08 / SYSTEM COMPLIANCE & SECURITY</div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Audit Trail.
          </h1>
          <p className="text-xs text-text-secondary mt-1 font-mono">
            Immutable log of authentication exchanges, WebRTC sessions, LLM decision extractions, and data mutations.
          </p>
        </div>

        <button
          onClick={handleExport}
          className="px-4 py-2 rounded-full border border-border text-xs font-semibold uppercase tracking-wider hover:border-foreground/40 transition-colors flex items-center gap-2"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export JSON Audit</span>
        </button>
      </div>

      {/* Control Bar: Event Filter & Search */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-surface border border-border p-4 rounded-2xl shadow-minimal">
        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'AUTH_LOGIN', 'MEETING_SESSION', 'DECISION_EXTRACTED', 'EMAIL_DISPATCH', 'VECTOR_QUERY'].map((f) => (
            <button
              key={f}
              onClick={() => setFilterType(f)}
              className={`px-3 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider transition-colors ${
                filterType === f
                  ? 'bg-foreground text-background font-semibold'
                  : 'border border-border text-text-muted hover:text-text-primary hover:border-foreground/30'
              }`}
            >
              {f === 'ALL' ? 'All Events' : f.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            placeholder="Search by actor or IP..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs font-mono rounded-full bg-surface-hover border border-border text-text-primary placeholder:text-text-muted focus:outline-none focus:border-foreground/40"
          />
        </div>
      </div>

      {/* Audit Log Table / Feed */}
      <div className="bg-surface border border-border rounded-3xl overflow-hidden shadow-minimal">
        <div className="divide-y divide-border">
          {filteredLogs.map((log) => {
            const isExpanded = expandedId === log.id;
            return (
              <div key={log.id} className="transition-colors hover:bg-surface-hover/40">
                <div
                  onClick={() => setExpandedId(isExpanded ? null : log.id)}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer select-none"
                >
                  <div className="flex items-start md:items-center gap-4">
                    <div className="w-8 h-8 rounded-full border border-border bg-surface-hover flex items-center justify-center text-text-primary shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border border-border bg-surface text-text-primary font-semibold">
                          {log.eventType.replace('_', ' ')}
                        </span>
                        <span className="text-xs font-mono text-text-muted">{log.timestamp}</span>
                        {getStatusBadge(log.status)}
                      </div>
                      <p className="text-xs text-text-primary font-mono">{log.summary}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-mono text-text-muted shrink-0 ml-12 md:ml-0">
                    <div className="flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-text-muted" />
                      <span>{log.actor}</span>
                    </div>
                    <span className="text-border">|</span>
                    <div className="flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-text-muted" />
                      <span>{log.ipAddress}</span>
                    </div>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </div>

                {/* Expanded Payload Accordion */}
                {isExpanded && (
                  <div className="px-5 pb-5 pt-1 bg-surface-hover/30 border-t border-border/50 space-y-2">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-text-muted">
                      PARSED EVENT PAYLOAD
                    </span>
                    <pre className="p-4 rounded-xl bg-surface border border-border font-mono text-xs text-text-secondary overflow-x-auto leading-relaxed">
                      {JSON.stringify(log.details, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AuditLogsPage;
