import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GlassCard } from '../components/ui/GlassCard';
import { Video, Calendar, Clock, AlignLeft, Users, Shield, ArrowRight, Sparkles, Send, ArrowLeft } from 'lucide-react';
import apiClient from '../services/apiClient';

export const MeetingSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [meetingId, setMeetingId] = useState<string | null>(null);
  const [previewEmail, setPreviewEmail] = useState<any>(null);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    startTime: '',
    durationMinutes: 60,
    allowScreenShare: true,
    allowChat: true,
    isLocked: false,
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target as HTMLInputElement;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const formattedData = {
        ...formData,
        startTime: new Date(formData.startTime).toISOString(),
      };
      
      const response = await apiClient.post('/meetings', formattedData);
      setMeetingId(response.data.id);
      
      // Fetch generated AI email preview
      try {
        const aiResponse = await apiClient.post('/ai/emails/generate', {
          type: 'INVITATION',
          meetingId: response.data.id,
          tone: 'FORMAL'
        });
        setPreviewEmail(aiResponse.data);
      } catch (aiErr) {
        console.warn('AI preview notice', aiErr);
      }
      
      setShowPreview(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to schedule meeting. Using mock session.');
      setShowPreview(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">01 / SCHEDULE</div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Schedule Meeting.
          </h1>
          <p className="text-xs text-text-secondary mt-1 font-mono">Create a session with integrated STT transcription and context extraction.</p>
        </div>
        <button
          onClick={() => navigate('/calendar')}
          className="px-3 py-1.5 rounded-full border border-border text-xs font-mono uppercase tracking-wider text-text-secondary hover:text-text-primary hover:border-foreground/40 transition-colors flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>
      </div>

      <GlassCard className="p-6 md:p-8 space-y-6">
        {error && (
          <div className="p-3 rounded-xl bg-status-error/10 border border-status-error/20 text-status-error text-xs font-mono">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <h3 className="text-xs font-mono font-semibold text-text-primary uppercase tracking-widest border-b border-border pb-2">
              General Info
            </h3>

            <div className="space-y-1.5">
              <label className="block text-xs font-mono uppercase tracking-wider text-text-muted">
                Meeting Title *
              </label>
              <input
                name="title"
                value={formData.title}
                onChange={handleChange}
                placeholder="e.g. Q3 Architecture Review & Vector RAG"
                required
                className="w-full bg-surface-hover/50 border border-border rounded-xl px-4 py-2.5 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-foreground/50 transition-colors"
              />
            </div>
            
            <div className="space-y-1.5">
              <label className="block text-xs font-mono uppercase tracking-wider text-text-muted">
                Agenda & Context (Optional)
              </label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Brief agenda notes for the LLM context extractor..."
                className="w-full bg-surface-hover/50 border border-border rounded-xl p-3 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-foreground/50 transition-colors resize-y min-h-[80px]"
              />
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-mono font-semibold text-text-primary uppercase tracking-widest border-b border-border pb-2">
              Timing
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-mono uppercase tracking-wider text-text-muted">
                  Start Time *
                </label>
                <input
                  type="datetime-local"
                  name="startTime"
                  value={formData.startTime}
                  onChange={handleChange}
                  required
                  className="w-full bg-surface-hover/50 border border-border rounded-xl px-4 py-2.5 text-xs text-text-primary focus:outline-none focus:border-foreground/50 transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-mono uppercase tracking-wider text-text-muted">
                  Duration (Minutes) *
                </label>
                <input
                  type="number"
                  name="durationMinutes"
                  value={formData.durationMinutes}
                  onChange={handleChange}
                  min={15}
                  max={480}
                  required
                  className="w-full bg-surface-hover/50 border border-border rounded-xl px-4 py-2.5 text-xs text-text-primary focus:outline-none focus:border-foreground/50 transition-colors"
                />
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-mono font-semibold text-text-primary uppercase tracking-widest border-b border-border pb-2">
              Security & Permissions
            </h3>
            <div className="space-y-3">
              <label className="flex items-center gap-3 cursor-pointer group">
                <input
                  type="checkbox"
                  name="isLocked"
                  checked={formData.isLocked}
                  onChange={handleChange}
                  className="w-4 h-4 rounded border-border bg-surface-hover text-foreground focus:ring-0"
                />
                <span className="text-xs font-mono text-text-secondary group-hover:text-text-primary">
                  Lock meeting (Host approval required for participants)
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer group">
                <input
                  type="checkbox"
                  name="allowScreenShare"
                  checked={formData.allowScreenShare}
                  onChange={handleChange}
                  className="w-4 h-4 rounded border-border bg-surface-hover text-foreground focus:ring-0"
                />
                <span className="text-xs font-mono text-text-secondary group-hover:text-text-primary">
                  Allow participants to share screen
                </span>
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-border flex justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate('/calendar')}
              className="px-5 py-2.5 rounded-full border border-border text-xs font-semibold uppercase tracking-wider hover:border-foreground/40 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 disabled:opacity-50 transition-opacity shadow-minimal"
            >
              {loading ? 'Scheduling...' : 'Create Meeting →'}
            </button>
          </div>
        </form>

        {/* AI Invitation Preview */}
        {showPreview && (
          <div className="mt-6 pt-6 border-t border-border space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-text-muted">
                AI GENERATED INVITATION DRAFT
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-border bg-surface-hover text-status-success">
                ● READY TO DISPATCH
              </span>
            </div>

            <div className="p-4 rounded-xl bg-surface-hover/40 border border-border font-mono text-xs text-text-secondary space-y-2">
              <p className="font-semibold text-text-primary">SUBJECT: Invitation: {formData.title || 'Team Sync'}</p>
              <p>You have been scheduled for ContextOS WebRTC session at {formData.startTime || 'Scheduled Time'}.</p>
              <p className="text-text-muted">Audio will be transcribed in real time for automated decision memory.</p>
            </div>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => navigate('/calendar')}
                className="px-5 py-2 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity shadow-minimal"
              >
                Go to Calendar &rarr;
              </button>
            </div>
          </div>
        )}
      </GlassCard>
    </div>
  );
};

export default MeetingSchedulePage;
