import React, { useState } from 'react';
import { GlassCard } from '../components/ui/GlassCard';
import { Badge } from '../components/ui/Badge';
import { 
  FileText, Search, Plus, Download, Eye, Clock, 
  Sparkles, CheckCircle2, X, ArrowUpRight, Upload 
} from 'lucide-react';

interface DocumentItem {
  id: string;
  title: string;
  category: 'TRANSCRIPT' | 'RFC' | 'SPECIFICATION';
  size: string;
  chunks: number;
  embeddingModel: string;
  updatedAt: string;
  author: string;
  preview: string;
}

const INITIAL_DOCS: DocumentItem[] = [
  {
    id: 'doc-1',
    title: 'RFC-014: Unified Context Graph & pgvector Storage',
    category: 'RFC',
    size: '142 KB',
    chunks: 18,
    embeddingModel: 'text-embedding-3-small',
    updatedAt: 'Oct 24, 2026',
    author: 'Vinit Rai',
    preview: 'This RFC proposes unifying vector context indexing with PostgreSQL 16 pgvector, bypassing separate vector DB infrastructure while guaranteeing ACID compliance for organizational memory.',
  },
  {
    id: 'doc-2',
    title: 'Transcript: Q3 Architecture Review (Session CTX-7F82K91P)',
    category: 'TRANSCRIPT',
    size: '86 KB',
    chunks: 12,
    embeddingModel: 'text-embedding-3-small',
    updatedAt: 'Oct 24, 2026',
    author: 'ContextOS AI STT',
    preview: 'Full raw and normalized speech-to-text transcript between Priya, Abhed, and Rahul discussing STOMP WebRTC signaling fallback and database selection.',
  },
  {
    id: 'doc-3',
    title: 'System Design: WebRTC P2P Mesh Signaling over STOMP',
    category: 'SPECIFICATION',
    size: '210 KB',
    chunks: 24,
    embeddingModel: 'text-embedding-3-small',
    updatedAt: 'Oct 22, 2026',
    author: 'Abhed Tyagi',
    preview: 'Technical specification detailing the WebSocket handshakes, ICE candidate relaying, and mesh topology failover for meeting rooms with up to 10 active peers.',
  },
  {
    id: 'doc-4',
    title: 'Transcript: Sprint 3 Design Session (Session CTX-9L55M18Z)',
    category: 'TRANSCRIPT',
    size: '74 KB',
    chunks: 10,
    embeddingModel: 'text-embedding-3-small',
    updatedAt: 'Oct 19, 2026',
    author: 'ContextOS AI STT',
    preview: 'Initial whiteboard discussion establishing speech-to-text integration via Web Speech API and backend LLM decision extraction prompts.',
  },
];

export const DocumentsPage: React.FC = () => {
  const [docs, setDocs] = useState<DocumentItem[]>(INITIAL_DOCS);
  const [selectedDoc, setSelectedDoc] = useState<DocumentItem | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<'RFC' | 'SPECIFICATION'>('RFC');

  const filteredDocs = docs.filter((d) => {
    const matchesCategory = filterCategory === 'ALL' || d.category === filterCategory;
    const matchesSearch = d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          d.preview.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const created: DocumentItem = {
      id: `doc-${Date.now()}`,
      title: newTitle,
      category: newCategory,
      size: '95 KB',
      chunks: 8,
      embeddingModel: 'text-embedding-3-small',
      updatedAt: 'Just now',
      author: 'Admin User',
      preview: `Newly ingested document "${newTitle}". Vector embeddings indexed into PostgreSQL pgvector for semantic search retrieval.`,
    };

    setDocs([created, ...docs]);
    setNewTitle('');
    setShowUploadModal(false);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-text-muted mb-1">06 / ORGANIZATIONAL KNOWLEDGE VAULT</div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Documents & RFCs.
          </h1>
          <p className="text-xs text-text-secondary mt-1 font-mono">
            Repository of indexed meeting transcripts, architecture specifications, and vector chunks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowUploadModal(true)}
            className="px-4 py-2 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center gap-2 shadow-minimal"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Upload Document</span>
          </button>
        </div>
      </div>

      {/* Control Bar: Categories & Search */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-surface border border-border p-4 rounded-2xl shadow-minimal">
        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'TRANSCRIPT', 'RFC', 'SPECIFICATION'].map((cat) => (
            <button
              key={cat}
              onClick={() => setFilterCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider transition-colors ${
                filterCategory === cat
                  ? 'bg-foreground text-background font-semibold'
                  : 'border border-border text-text-muted hover:text-text-primary hover:border-foreground/30'
              }`}
            >
              {cat === 'ALL' ? 'All Documents' : cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            placeholder="Search documents or content..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs font-mono rounded-full bg-surface-hover border border-border text-text-primary placeholder:text-text-muted focus:outline-none focus:border-foreground/40"
          />
        </div>
      </div>

      {/* Documents Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredDocs.map((doc) => (
          <GlassCard key={doc.id} className="p-6 space-y-4 hover:border-foreground/30 transition-all shadow-minimal">
            <div className="flex items-start justify-between gap-2 border-b border-border/50 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border border-border bg-surface-hover text-text-primary">
                  {doc.category}
                </span>
                <span className="text-[10px] font-mono text-status-success flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
                  INDEXED
                </span>
              </div>
              <span className="text-xs font-mono text-text-muted">{doc.updatedAt}</span>
            </div>

            <div>
              <h3 className="text-base font-semibold text-text-primary tracking-tight leading-snug">
                {doc.title}
              </h3>
              <p className="text-xs text-text-secondary mt-2 line-clamp-3 leading-relaxed font-sans">
                {doc.preview}
              </p>
            </div>

            {/* Embedding Metadata */}
            <div className="p-3 rounded-xl bg-surface-hover/60 border border-border/50 flex items-center justify-between text-[11px] font-mono text-text-muted">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-foreground" />
                <span>{doc.chunks} Vector Chunks</span>
              </div>
              <span>{doc.embeddingModel}</span>
              <span>{doc.size}</span>
            </div>

            <div className="pt-2 border-t border-border flex items-center justify-between">
              <span className="text-xs font-mono text-text-muted">Author: {doc.author}</span>
              <button
                onClick={() => setSelectedDoc(doc)}
                className="px-4 py-1.5 rounded-full border border-border text-xs font-semibold uppercase tracking-wider hover:border-foreground/40 transition-colors flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View Content</span>
              </button>
            </div>
          </GlassCard>
        ))}
      </div>

      {/* Document View Modal */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-3xl max-w-2xl w-full p-6 md:p-8 space-y-6 shadow-2xl relative">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border border-border bg-surface-hover text-text-primary">
                  {selectedDoc.category}
                </span>
                <h2 className="text-xl font-bold text-text-primary mt-2">{selectedDoc.title}</h2>
                <div className="text-xs font-mono text-text-muted mt-1">
                  Author: {selectedDoc.author} • Updated {selectedDoc.updatedAt} • {selectedDoc.size}
                </div>
              </div>
              <button
                onClick={() => setSelectedDoc(null)}
                className="p-1.5 rounded-full border border-border hover:border-foreground/40 text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="text-[10px] font-mono uppercase tracking-widest text-text-muted">
                INGESTED DOCUMENT TEXT
              </div>
              <div className="p-4 rounded-2xl bg-surface-hover border border-border/80 font-mono text-xs text-text-primary leading-relaxed max-h-64 overflow-y-auto">
                {selectedDoc.preview}
              </div>

              <div className="p-4 rounded-2xl bg-surface-hover/40 border border-border/60 text-xs font-mono space-y-2">
                <div className="flex justify-between text-text-muted">
                  <span>pgvector Dimensions:</span>
                  <span className="text-text-primary font-semibold">1,536 (Float32 Array)</span>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>Chunks Indexed:</span>
                  <span className="text-text-primary font-semibold">{selectedDoc.chunks} Semantic Blocks</span>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>Similarity Index:</span>
                  <span className="text-text-primary font-semibold">HNSW Cosine Distance</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-border">
              <button
                onClick={() => setSelectedDoc(null)}
                className="px-5 py-2.5 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity shadow-minimal"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Document Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-3xl max-w-lg w-full p-6 md:p-8 space-y-6 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <h2 className="text-xl font-bold text-text-primary">Upload Document to Context Vault</h2>
              <button
                onClick={() => setShowUploadModal(false)}
                className="p-1.5 rounded-full border border-border hover:border-foreground/40 text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpload} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-mono uppercase tracking-widest text-text-muted">
                  Document Title
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. RFC-015: Automated Email Dispatch Safeguards"
                  className="w-full px-4 py-2.5 rounded-full bg-surface-hover border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-foreground/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono uppercase tracking-widest text-text-muted">
                  Category
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as any)}
                  className="w-full px-4 py-2.5 rounded-full bg-surface-hover border border-border text-xs text-text-primary focus:outline-none focus:border-foreground/40"
                >
                  <option value="RFC">Architecture RFC</option>
                  <option value="SPECIFICATION">System Specification</option>
                </select>
              </div>

              <div className="border border-dashed border-border rounded-2xl p-8 text-center space-y-2 bg-surface-hover/30">
                <Upload className="w-6 h-6 text-text-muted mx-auto" />
                <p className="text-xs font-mono text-text-primary font-medium">Drag & drop markdown, PDF, or text file</p>
                <p className="text-[10px] font-mono text-text-muted">Auto-chunked and embedded via pgvector</p>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 rounded-full border border-border text-xs font-semibold uppercase tracking-wider hover:border-foreground/40 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-foreground text-background text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity shadow-minimal"
                >
                  Ingest & Vectorize &rarr;
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DocumentsPage;
