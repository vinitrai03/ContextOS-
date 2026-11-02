import React, { useState } from 'react';
import { GlassCard } from '../components/ui/GlassCard';
import { User as UserIcon, Mail, Shield, Save, Key, Check } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';

export const SettingsPage: React.FC = () => {
  const { user } = useAuthStore();
  const [name, setName] = useState(user?.name || 'Admin User');
  const [email, setEmail] = useState(user?.email || 'admin@contextos.local');
  const [title, setTitle] = useState(user?.title || 'System Administrator');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setSuccess(false);
    setTimeout(() => {
      setLoading(false);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    }, 800);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div className="border-b border-border pb-4">
        <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">PREFERENCES</div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Profile & Settings.
        </h1>
        <p className="text-xs text-text-secondary mt-1 font-mono">Manage your ContextOS profile, organizational role, and credentials.</p>
      </div>

      <GlassCard className="p-6 md:p-8 space-y-6">
        {/* Profile Avatar & Info */}
        <div className="flex items-center gap-5 pb-6 border-b border-border">
          <img 
            src={user?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'} 
            alt={user?.name} 
            className="w-16 h-16 rounded-full object-cover border border-border"
          />
          <div>
            <h2 className="text-base font-bold text-text-primary">{user?.name}</h2>
            <p className="text-xs font-mono text-text-muted uppercase tracking-wider mt-0.5">{user?.role} &bull; {user?.title || 'Team Member'}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {success && (
            <div className="p-3 rounded-xl bg-status-success/10 border border-status-success/20 text-status-success text-xs font-mono flex items-center gap-2">
              <Check className="w-3.5 h-3.5" />
              <span>Settings updated successfully.</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-mono uppercase tracking-wider text-text-muted">
              Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-surface-hover/50 border border-border rounded-xl px-4 py-2.5 text-xs text-text-primary focus:outline-none focus:border-foreground/50 transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-mono uppercase tracking-wider text-text-muted">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-surface-hover/50 border border-border rounded-xl px-4 py-2.5 text-xs text-text-primary focus:outline-none focus:border-foreground/50 transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-mono uppercase tracking-wider text-text-muted">
              Organizational Role / Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-surface-hover/50 border border-border rounded-xl px-4 py-2.5 text-xs text-text-primary focus:outline-none focus:border-foreground/50 transition-colors"
            />
          </div>

          <div className="pt-4 border-t border-border flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 disabled:opacity-50 transition-opacity shadow-minimal"
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </GlassCard>
    </div>
  );
};

export default SettingsPage;
