import React, { useState } from 'react';
import { GlassCard } from '../components/ui/GlassCard';
import { Badge } from '../components/ui/Badge';
import { 
  BarChart3, Clock, CheckCircle2, GitFork, Users, 
  Sparkles, TrendingUp, Zap, Calendar, ArrowUpRight 
} from 'lucide-react';

export const AnalyticsPage: React.FC = () => {
  const [timeRange, setTimeRange] = useState('30d');

  const speakerStats = [
    { name: 'Priya Sharma', role: 'Engineer', percent: 34, minutes: '182 min', color: 'bg-foreground' },
    { name: 'Abhed Tyagi', role: 'Tech Lead', percent: 29, minutes: '155 min', color: 'bg-neutral-400 dark:bg-neutral-500' },
    { name: 'Rahul Verma', role: 'Architect', percent: 23, minutes: '124 min', color: 'bg-neutral-300 dark:bg-neutral-600' },
    { name: 'Admin User', role: 'Moderator', percent: 14, minutes: '75 min', color: 'bg-neutral-200 dark:bg-neutral-700' },
  ];

  const weeklyVelocity = [
    { week: 'W1', meetings: 5, decisions: 8 },
    { week: 'W2', meetings: 7, decisions: 11 },
    { week: 'W3', meetings: 4, decisions: 6 },
    { week: 'W4', meetings: 8, decisions: 14 },
    { week: 'W5 (Current)', meetings: 6, decisions: 9 },
  ];

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">07 / EXECUTIVE CONTEXT METRICS</div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Workspace Analytics.
          </h1>
          <p className="text-xs text-text-secondary mt-1 font-mono">
            Speaking time balance, automated decision velocity, commitment fulfillment rates, and vector latency.
          </p>
        </div>

        {/* Time Range Pills */}
        <div className="flex items-center gap-1.5 p-1 rounded-full border border-border bg-surface shadow-minimal">
          {['7d', '30d', '90d', 'all'].map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`px-3 py-1 rounded-full text-xs font-mono uppercase tracking-wider transition-colors ${
                timeRange === range
                  ? 'bg-foreground text-background font-semibold'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              {range}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Core KPIs Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <GlassCard className="p-6 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono text-text-muted uppercase">
            <span>Meeting Hours</span>
            <Clock className="w-4 h-4 text-text-primary" />
          </div>
          <b className="block text-3xl font-bold tracking-tight text-text-primary">18.5 hrs</b>
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-status-success">
            <span>↓ 12% vs last period</span>
            <span className="text-text-muted">(More async)</span>
          </div>
        </GlassCard>

        <GlassCard className="p-6 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono text-text-muted uppercase">
            <span>Decisions Extracted</span>
            <GitFork className="w-4 h-4 text-text-primary" />
          </div>
          <b className="block text-3xl font-bold tracking-tight text-text-primary">28</b>
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-text-muted">
            <span className="text-status-success font-medium">100% captured</span>
            <span>by AI Agent</span>
          </div>
        </GlassCard>

        <GlassCard className="p-6 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono text-text-muted uppercase">
            <span>Commitment Velocity</span>
            <CheckCircle2 className="w-4 h-4 text-text-primary" />
          </div>
          <b className="block text-3xl font-bold tracking-tight text-text-primary">91.4%</b>
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-status-success">
            <span>21 of 23 fulfilled on time</span>
          </div>
        </GlassCard>

        <GlassCard className="p-6 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono text-text-muted uppercase">
            <span>Vector Latency</span>
            <Zap className="w-4 h-4 text-text-primary" />
          </div>
          <b className="block text-3xl font-bold tracking-tight text-text-primary">118 ms</b>
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-text-muted">
            <span>pgvector HNSW Cosine</span>
          </div>
        </GlassCard>
      </div>

      {/* Main Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Speaking Time Distribution */}
        <GlassCard className="p-6 md:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-text-muted">EQUITY & PARTICIPATION</div>
              <h3 className="text-lg font-bold text-text-primary mt-0.5">Speaker Time Balance</h3>
            </div>
            <span className="text-xs font-mono text-text-muted">Total: 536 min</span>
          </div>

          {/* Stacked Progress Bar */}
          <div className="h-4 w-full rounded-full overflow-hidden flex bg-surface-hover border border-border">
            {speakerStats.map((s) => (
              <div
                key={s.name}
                style={{ width: `${s.percent}%` }}
                className={`${s.color} h-full transition-all duration-500`}
                title={`${s.name}: ${s.percent}%`}
              />
            ))}
          </div>

          {/* Speaker List Breakdown */}
          <div className="space-y-3 pt-2">
            {speakerStats.map((s) => (
              <div key={s.name} className="flex items-center justify-between text-xs font-mono">
                <div className="flex items-center gap-2.5">
                  <div className={`w-3 h-3 rounded-full ${s.color} border border-border`} />
                  <span className="font-semibold text-text-primary">{s.name}</span>
                  <span className="text-text-muted">({s.role})</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-text-muted">{s.minutes}</span>
                  <span className="font-bold text-text-primary w-10 text-right">{s.percent}%</span>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Weekly Decision Velocity Histogram */}
        <GlassCard className="p-6 md:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-text-muted">OUTPUT VELOCITY</div>
              <h3 className="text-lg font-bold text-text-primary mt-0.5">Decisions per Week</h3>
            </div>
            <span className="text-xs font-mono text-text-muted">Avg: 9.6 / week</span>
          </div>

          <div className="h-48 flex items-end justify-between gap-4 pt-4 px-2">
            {weeklyVelocity.map((w) => {
              const maxDecisions = 16;
              const heightPercent = Math.round((w.decisions / maxDecisions) * 100);
              return (
                <div key={w.week} className="flex-1 flex flex-col items-center gap-2 group">
                  <span className="text-[10px] font-mono text-text-muted opacity-0 group-hover:opacity-100 transition-opacity">
                    {w.decisions} dec
                  </span>
                  <div className="w-full max-w-[36px] bg-surface-hover border border-border rounded-t-lg h-36 flex items-end overflow-hidden p-1">
                    <div
                      style={{ height: `${heightPercent}%` }}
                      className="w-full bg-foreground rounded-t transition-all duration-500 group-hover:opacity-80"
                    />
                  </div>
                  <span className="text-[10px] font-mono text-text-muted whitespace-nowrap">
                    {w.week}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-border text-xs font-mono text-text-muted">
            <span>● Dark Bar: Confirmed Decisions</span>
            <span>Total: 48 Decisions Logged</span>
          </div>
        </GlassCard>
      </div>
    </div>
  );
};

export default AnalyticsPage;
