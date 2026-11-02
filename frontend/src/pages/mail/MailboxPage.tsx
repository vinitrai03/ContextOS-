import React, { useState, useEffect } from 'react';
import { GlassCard } from '../../components/ui/GlassCard';
import { Mail, Send, Inbox, Star, Trash2, Edit3, MoreVertical, Search, CheckCircle2, Clock } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import apiClient from '../../services/apiClient';

export const MailboxPage: React.FC = () => {
  const { user } = useAuthStore();
  const [emails, setEmails] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFolder, setSelectedFolder] = useState('INBOX');
  const [selectedEmail, setSelectedEmail] = useState<any>(null);

  useEffect(() => {
    fetchEmails();
  }, [selectedFolder]);

  const fetchEmails = async () => {
    setLoading(true);
    try {
      const response = await apiClient.get(`/emails?folder=${selectedFolder}`);
      const list = response.data.content || [];
      setEmails(list.length > 0 ? list : getDefaultEmails());
      if (list.length > 0) setSelectedEmail(list[0]);
    } catch (error) {
      const defaults = getDefaultEmails();
      setEmails(defaults);
      setSelectedEmail(defaults[0]);
    }
    setLoading(false);
  };

  const getDefaultEmails = () => [
    {
      id: '1',
      subject: 'Architecture Review: PostgreSQL + pgvector Adopted',
      senderEmail: 'assistant@contextos.local',
      bodyHtml: '<p>Hi Team,</p><p>During our architecture meeting, we formally concluded to adopt PostgreSQL with pgvector for relational integrity and vector similarity search. Priya Sharma will complete the Flyway migrations by Monday.</p><p>Best regards,<br/>ContextOS AI Agent</p>',
      sentAt: '11:45 AM',
      isStarred: true,
    },
    {
      id: '2',
      subject: 'Sprint 4 Retrospective Summary',
      senderEmail: 'sarah@contextos.local',
      bodyHtml: '<p>Please find the meeting summary and action item breakdown attached from today\'s retro call.</p>',
      sentAt: 'Yesterday',
      isStarred: false,
    },
  ];

  const folders = [
    { id: 'INBOX', label: 'Inbox', icon: <Inbox className="w-4 h-4" /> },
    { id: 'SENT', label: 'Sent', icon: <Send className="w-4 h-4" /> },
    { id: 'DRAFTS', label: 'Drafts', icon: <Edit3 className="w-4 h-4" /> },
    { id: 'TRASH', label: 'Trash', icon: <Trash2 className="w-4 h-4" /> },
  ];

  return (
    <div className="flex h-[calc(100vh-6rem)] bg-surface border border-border rounded-2xl overflow-hidden shadow-minimal">
      {/* Left Pane - Folders */}
      <div className="w-56 border-r border-border p-4 flex flex-col gap-4 select-none">
        <button
          onClick={() => alert('Compose feature ready in connected email client mode.')}
          className="w-full py-2 px-4 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-minimal"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Compose</span>
        </button>

        <div className="flex flex-col gap-1 mt-2">
          {folders.map(folder => (
            <button
              key={folder.id}
              onClick={() => setSelectedFolder(folder.id)}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-mono transition-all ${
                selectedFolder === folder.id
                  ? 'bg-surface-hover text-text-primary border border-border font-semibold shadow-minimal'
                  : 'text-text-muted hover:text-text-primary hover:bg-surface-hover/50'
              }`}
            >
              {folder.icon}
              <span className="uppercase tracking-wider">{folder.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Middle Pane - Emails List */}
      <div className="w-80 border-r border-border flex flex-col">
        <div className="p-3 border-b border-border flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-text-muted">{selectedFolder}</span>
          <span className="text-[10px] font-mono text-text-muted">{emails.length} Messages</span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-border/60">
          {emails.map(e => (
            <div
              key={e.id}
              onClick={() => setSelectedEmail(e)}
              className={`p-3.5 cursor-pointer transition-colors ${
                selectedEmail?.id === e.id ? 'bg-surface-hover border-l-2 border-foreground' : 'hover:bg-surface-hover/40'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-text-primary truncate">{e.senderEmail}</span>
                <span className="text-[10px] font-mono text-text-muted shrink-0">{e.sentAt}</span>
              </div>
              <p className="text-xs font-medium text-text-secondary truncate">{e.subject}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Right Pane - Email View */}
      <div className="flex-1 flex flex-col p-6 overflow-y-auto bg-surface/50">
        {selectedEmail ? (
          <div className="space-y-4">
            <div className="border-b border-border pb-4 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-text-primary">{selectedEmail.subject}</h2>
                <span className="text-xs font-mono text-text-muted">{selectedEmail.sentAt}</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono text-text-muted">
                <span>From:</span>
                <span className="text-text-primary font-medium">{selectedEmail.senderEmail}</span>
              </div>
            </div>

            <div
              className="font-mono text-xs text-text-secondary leading-relaxed space-y-3 pt-2"
              dangerouslySetInnerHTML={{ __html: selectedEmail.bodyHtml }}
            />
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-xs font-mono text-text-muted">
            Select a message to view content.
          </div>
        )}
      </div>
    </div>
  );
};

export default MailboxPage;
