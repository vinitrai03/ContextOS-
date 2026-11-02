import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { GlassCard } from '../components/ui/GlassCard';
import { Tabs } from '../components/ui/Tabs';
import { Mail, Clock, CheckCircle2, FileText, Video, ArrowLeft, GitFork, CheckSquare, Handshake } from 'lucide-react';
import apiClient from '../services/apiClient';

export const MeetingDetailsPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');

  const status = 'LIVE'; 
  const meetingCode = 'mock-code';

  const emails = [
    { id: '1', type: 'INVITATION', subject: 'Invitation: Q3 Architecture Review', status: 'DELIVERED', time: '2 hours ago' },
  ];

  const transcripts = [
    { id: 't1', speaker: 'Rahul', text: 'Should we use PostgreSQL or MongoDB for our vector storage layer?', time: '00:01' },
    { id: 't2', speaker: 'Abhed', text: 'PostgreSQL has native pgvector support now, which is ideal for relational consistency.', time: '00:05' }
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <button
            onClick={() => navigate('/calendar')}
            className="text-xs font-mono uppercase tracking-widest text-text-muted hover:text-text-primary flex items-center gap-1.5 mb-1 transition-colors"
          >
            <ArrowLeft className="w-3 h-3" /> Back to Calendar
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Meeting Session.
          </h1>
          <p className="text-xs text-text-secondary mt-0.5 font-mono">Session ID: {id}</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(`/meet/${meetingCode}/room`)}
            className="px-5 py-2 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center gap-2 shadow-minimal"
          >
            <Video className="w-3.5 h-3.5" />
            <span>Join Room Now</span>
          </button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <Tabs 
        tabs={[
          { id: 'overview', label: 'Summary' },
          { id: 'decisions', label: 'Decisions' },
          { id: 'tasks', label: 'Tasks' },
          { id: 'commitments', label: 'Commitments' },
          { id: 'transcript', label: 'Transcript' },
          { id: 'emails', label: 'Emails' },
        ]} 
        activeTab={activeTab} 
        onChange={setActiveTab} 
      />

      {/* Content Container */}
      <GlassCard className="p-6 md:p-8 min-h-[400px]">
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-text-muted mb-1">AUTOMATED AI EXECUTIVE SUMMARY</div>
              <h3 className="text-lg font-bold text-text-primary">Q3 Architecture Review & Vector RAG</h3>
              <p className="text-xs text-text-secondary mt-2 leading-relaxed font-mono">
                The engineering team converged on PostgreSQL with the pgvector extension for transaction consistency and semantic organizational search.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-border">
              <div className="p-4 rounded-xl bg-surface-hover/50 border border-border space-y-2">
                <span className="text-[10px] font-mono uppercase text-text-muted flex items-center gap-1.5">
                  <GitFork className="w-3 h-3" /> Decisions
                </span>
                <p className="text-sm font-semibold text-text-primary">1 Confirmed</p>
                <p className="text-xs text-text-muted font-mono">PostgreSQL + pgvector adopted</p>
              </div>

              <div className="p-4 rounded-xl bg-surface-hover/50 border border-border space-y-2">
                <span className="text-[10px] font-mono uppercase text-text-muted flex items-center gap-1.5">
                  <CheckSquare className="w-3 h-3" /> Tasks Assigned
                </span>
                <p className="text-sm font-semibold text-text-primary">2 Action Items</p>
                <p className="text-xs text-text-muted font-mono">Priya & Abhed assigned</p>
              </div>

              <div className="p-4 rounded-xl bg-surface-hover/50 border border-border space-y-2">
                <span className="text-[10px] font-mono uppercase text-text-muted flex items-center gap-1.5">
                  <Handshake className="w-3 h-3" /> Commitments
                </span>
                <p className="text-sm font-semibold text-text-primary">1 Pending</p>
                <p className="text-xs text-text-muted font-mono">Due next Monday</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'decisions' && (
          <div className="space-y-4">
            <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-2">EXTRACTED DECISION LOG</div>
            <div className="p-4 rounded-xl bg-surface-hover/40 border border-border space-y-2 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-text-primary">Decision: PostgreSQL with pgvector</span>
                <span className="text-status-success font-semibold">● CONFIRMED</span>
              </div>
              <p className="text-text-secondary leading-relaxed">
                Rationale: Guarantees unified SQL transactions while avoiding an external vector database cluster.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'tasks' && (
          <div className="space-y-4">
            <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-2">ACTION ITEMS</div>
            <div className="p-4 rounded-xl bg-surface-hover/40 border border-border space-y-2 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-text-primary">Priya Sharma: Setup Schema DDL</span>
                <span className="text-text-muted">DUE: MONDAY</span>
              </div>
              <p className="text-text-secondary">Execute V5 Flyway migration for context_embeddings table.</p>
            </div>
          </div>
        )}

        {activeTab === 'commitments' && (
          <div className="space-y-4">
            <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-2">TRACKED COMMITMENTS</div>
            <div className="p-4 rounded-xl bg-surface-hover/40 border border-border space-y-2 font-mono text-xs">
              <p className="font-semibold text-text-primary">Abhed Tyagi &rarr; Rahul Verma</p>
              <p className="text-text-secondary">"Deliver test suite for STOMP socket signaling before Friday 6:00 PM."</p>
            </div>
          </div>
        )}

        {activeTab === 'transcript' && (
          <div className="space-y-3 font-mono text-xs">
            <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-2">SPEECH TO TEXT TRANSCRIPTION</div>
            {transcripts.map((t) => (
              <div key={t.id} className="p-3 rounded-xl bg-surface-hover/40 border border-border space-y-1">
                <div className="flex items-center justify-between text-text-muted">
                  <span className="font-semibold text-text-primary">{t.speaker}</span>
                  <span>{t.time}</span>
                </div>
                <p className="text-text-secondary leading-relaxed">{t.text}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'emails' && (
          <div className="space-y-3 font-mono text-xs">
            <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-2">ASSOCIATED COMMUNICATIONS</div>
            {emails.map((e) => (
              <div key={e.id} className="p-3 rounded-xl bg-surface-hover/40 border border-border flex items-center justify-between">
                <div>
                  <p className="font-semibold text-text-primary">{e.subject}</p>
                  <p className="text-text-muted text-[10px]">{e.time}</p>
                </div>
                <span className="text-status-success font-semibold text-[10px] uppercase tracking-wider">{e.status}</span>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
};

export default MeetingDetailsPage;
