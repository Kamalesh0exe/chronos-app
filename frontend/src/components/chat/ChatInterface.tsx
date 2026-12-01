"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Bot,
  User,
  Sparkles,
  FileText,
  ChevronDown,
  ChevronUp,
  Settings,
  X,
  Sliders,
  RotateCcw,
  Plus,
  Trash2,
  Edit2,
  Check,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
  MessageSquare,
  Search,
  Loader2,
  CheckCircle2,
  ArrowUp,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import {
  chatApi,
  documentApi,
  DocumentItem,
  SourceCitation,
  LatencyBreakdown,
  ConversationItem,
  ChatMessageItem,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import DocumentViewerModal from "@/components/documents/DocumentViewerModal";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: SourceCitation[];
  latency?: LatencyBreakdown;
}

interface ChatInterfaceProps {
  onNavigateToDocs?: () => void;
  isMainSidebarOpen?: boolean;
  onOpenMainSidebar?: () => void;
}

const STARTER_PROMPTS = [
  {
    category: "Key Policies & Rules",
    colorClass: "text-indigo-400 group-hover:text-indigo-300",
    question: "Summarize the key guidelines and rules covered in our organization documents.",
  },
  {
    category: "Leave & Benefits",
    colorClass: "text-emerald-400 group-hover:text-emerald-300",
    question: "What are the eligibility criteria, approval flows, or limits mentioned in our policies?",
  },
  {
    category: "Processes & Standards",
    colorClass: "text-sky-400 group-hover:text-sky-300",
    question: "List any operational procedures, timelines, or SLAs documented in our workspace.",
  },
  {
    category: "Quick Lookup",
    colorClass: "text-amber-400 group-hover:text-amber-300",
    question: "What important compliance requirements or exceptions should employees keep in mind?",
  },
];

function formatRelativeTime(dateStr?: string): string {
  if (!dateStr) return "";
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

/** Preprocesses assistant response markdown to turn [Source X (Page Y)] citations into custom links (#cite-X-Y) */
function preprocessCitations(text: string): string {
  if (!text) return "";
  return text.replace(
    /\[Source\s*(\d+)(?:\s*\((?:Page\s*)?(\d+)\))?\]/gi,
    (match, srcNum, pageNum) => {
      return pageNum
        ? `[Source ${srcNum} (Page ${pageNum})](#cite-${srcNum}-${pageNum})`
        : `[Source ${srcNum}](#cite-${srcNum})`;
    }
  );
}

export default function ChatInterface({
  onNavigateToDocs,
  isMainSidebarOpen = true,
  onOpenMainSidebar,
}: ChatInterfaceProps) {
  const { user } = useAuth();
  const orgName = user?.organization_name || "Default Workspace";
  const firstName =
    (user?.full_name || user?.email?.split("@")[0] || "there").split(" ")[0];

  // Messages and Input
  const [messages, setMessages] = useState<Message[]>([]);
  const [query, setQuery] = useState("");
  const [selectedDocId, setSelectedDocId] = useState<string>("all");
  const [availableDocs, setAvailableDocs] = useState<DocumentItem[]>([]);
  const [strategy, setStrategy] = useState("hybrid");
  const [useReranker, setUseReranker] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [expandedSources, setExpandedSources] = useState<Record<number, boolean>>({});

  // Multi-Thread Conversations State
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>("");
  const [isThreadsOpen, setIsThreadsOpen] = useState<boolean>(true);
  const [threadSearch, setThreadSearch] = useState<string>("");
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string>("");
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);

  // Settings & Document Modal State
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [docModalState, setDocModalState] = useState<{
    isOpen: boolean;
    documentId: string;
    documentName: string;
    chunkId?: string;
    pageNumber?: number;
  }>({
    isOpen: false,
    documentId: "",
    documentName: "",
  });

  // Friendly Loader Stage State for animated radar
  const [loaderStage, setLoaderStage] = useState<number>(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activeTurnRef = useRef<HTMLDivElement | null>(null);

  const loaderStages = [
    "Understanding your question...",
    "Searching your organization's documents...",
    "Selecting the most relevant passages...",
    "Drafting a verified answer with citations...",
  ];

  // Cycle loader stages smoothly while loading
  useEffect(() => {
    if (!isLoading) {
      setLoaderStage(0);
      return;
    }
    const interval = setInterval(() => {
      setLoaderStage((prev) => (prev + 1) % loaderStages.length);
    }, 1800);
    return () => clearInterval(interval);
  }, [isLoading]);

  // Keep chat pinned to the top of the newly submitted turn (never auto-scroll down during token streaming)
  const scrollToTurnTop = () => {
    setTimeout(() => {
      activeTurnRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  };

  // Load conversation threads & available documents
  const loadConversations = async () => {
    try {
      const res = await chatApi.listConversations();
      setConversations(res.data);
    } catch (err) {
      console.warn("Unable to load conversation threads:", err);
    }
  };

  const loadDocuments = async () => {
    try {
      const res = await documentApi.list();
      setAvailableDocs(res.data);
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    loadConversations();
    loadDocuments();
  }, [user]);

  // Switch conversation thread
  const handleSelectConversation = async (convId: string) => {
    if (convId === activeConvId || isLoading) return;

    setLoadingHistory(true);
    setActiveConvId(convId);
    setExpandedSources({});

    try {
      const res = await chatApi.getConversation(convId);
      const detail = res.data;
      if (detail && detail.messages && detail.messages.length > 0) {
        setMessages(
          detail.messages.map((m: ChatMessageItem) => ({
            role: m.role as "user" | "assistant",
            content: m.content,
            sources: m.sources,
            latency: m.latency,
          }))
        );
      } else {
        setMessages([]);
      }
    } catch (err) {
      console.warn("Failed to fetch conversation details:", err);
    } finally {
      setLoadingHistory(false);
    }
  };

  // Start a new conversation thread
  const handleNewChat = () => {
    if (isLoading) return;
    setActiveConvId("");
    setMessages([]);
    setExpandedSources({});
  };

  // Delete a conversation thread
  const handleDeleteConversation = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    try {
      await chatApi.deleteConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        handleNewChat();
      }
    } catch (err) {
      console.warn("Failed to delete conversation:", err);
    }
  };

  // Start inline title editing
  const handleStartRename = (e: React.MouseEvent, conv: ConversationItem) => {
    e.stopPropagation();
    setEditingConvId(conv.id);
    setEditingTitle(conv.title);
  };

  // Save inline title editing
  const handleSaveRename = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    if (!editingTitle.trim()) return;
    try {
      await chatApi.renameConversation(convId, editingTitle.trim());
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, title: editingTitle.trim() } : c))
      );
      setEditingConvId(null);
    } catch (err) {
      console.warn("Failed to rename conversation:", err);
    }
  };

  // Toggle sources details
  const toggleSources = (idx: number) => {
    setExpandedSources((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  // Open Document Viewer Popup
  const handleOpenDocViewer = (params: {
    documentId: string;
    documentName: string;
    chunkId?: string;
    pageNumber?: number;
  }) => {
    setDocModalState({
      isOpen: true,
      documentId: params.documentId,
      documentName: params.documentName || "Document Viewer",
      chunkId: params.chunkId,
      pageNumber: params.pageNumber || 1,
    });
  };

  // Submit query (used by form submit and starter prompt cards)
  const submitQuery = async (rawQuery: string) => {
    const userQuery = rawQuery.trim();
    if (!userQuery || isLoading) return;

    const userMessage: Message = { role: "user", content: userQuery };
    setQuery("");
    setIsLoading(true);

    setMessages((prev) => [
      ...prev,
      userMessage,
      { role: "assistant", content: "", sources: [] },
    ]);
    scrollToTurnTop();

    try {
      await chatApi.streamMessage(
        userQuery,
        strategy,
        useReranker,
        activeConvId || undefined,
        {
          onMetadata: (meta) => {
            if (meta.conversation_id && meta.conversation_id !== activeConvId) {
              setActiveConvId(meta.conversation_id);
              loadConversations();
            }
            setMessages((prev) => {
              const lastIdx = prev.length - 1;
              if (lastIdx < 0 || prev[lastIdx].role !== "assistant") return prev;
              return [
                ...prev.slice(0, lastIdx),
                {
                  ...prev[lastIdx],
                  sources: meta.sources,
                  latency: meta.latency as any,
                },
              ];
            });
          },
          onToken: (token) => {
            setMessages((prev) => {
              const lastIdx = prev.length - 1;
              if (lastIdx < 0 || prev[lastIdx].role !== "assistant") return prev;
              return [
                ...prev.slice(0, lastIdx),
                {
                  ...prev[lastIdx],
                  content: prev[lastIdx].content + token,
                },
              ];
            });
          },
          onDone: (doneData) => {
            if (doneData?.latency) {
              setMessages((prev) => {
                const lastIdx = prev.length - 1;
                if (lastIdx < 0 || prev[lastIdx].role !== "assistant") return prev;
                return [
                  ...prev.slice(0, lastIdx),
                  {
                    ...prev[lastIdx],
                    latency: doneData.latency,
                  },
                ];
              });
            }
            loadConversations();
          },
        },
        selectedDocId
      );
    } catch (err: any) {
      setMessages((prev) => {
        const lastIdx = prev.length - 1;
        if (lastIdx < 0 || prev[lastIdx].role !== "assistant") return prev;
        return [
          ...prev.slice(0, lastIdx),
          {
            ...prev[lastIdx],
            content: `Unable to reach the knowledge assistant right now: ${
              err.message || "Connection error"
            }. Please try again in a moment.`,
          },
        ];
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuery(query);
  };

  const filteredConversations = conversations.filter((c) =>
    c.title.toLowerCase().includes(threadSearch.toLowerCase())
  );

  const selectedDocObj = availableDocs.find((d) => d.id === selectedDocId);

  return (
    <div className="flex h-full w-full bg-[#090c15] overflow-hidden relative">
      {/* ======================================================== */}
      {/* 1. SLIDING CONVERSATION THREADS DRAWER (LEFT PANEL)      */}
      {/* ======================================================== */}
      <aside
        className={`bg-[#0c101d] border-r border-[#1e2742] flex flex-col transition-all duration-300 ease-in-out shrink-0 select-none z-10 overflow-hidden ${
          isThreadsOpen
            ? "w-72 min-w-[18rem] max-w-[18rem] opacity-100"
            : "w-0 min-w-0 max-w-0 border-r-0 opacity-0 pointer-events-none"
        }`}
      >
        <div className="w-72 flex flex-col h-full shrink-0">
          {/* Drawer Header & "+ New Conversation" */}
          <div className="p-3.5 border-b border-[#1e2742] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-400 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-indigo-400" />
                <span>Conversations</span>
              </span>
              <button
                type="button"
                onClick={() => setIsThreadsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-[#161e33] rounded-lg transition-colors cursor-pointer"
                title="Collapse chat threads"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={handleNewChat}
              disabled={isLoading}
              className="w-full py-2.5 px-3.5 rounded-xl bg-[#101626] hover:bg-[#161e33] border border-[#1e2742] hover:border-[#2e3b63] text-white font-medium text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5 text-indigo-400" />
              <span>New Conversation</span>
            </button>

            {/* Quick Search Threads */}
            {conversations.length > 3 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Search conversations..."
                  className="w-full bg-[#101626] border border-[#1e2742] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-300 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}
          </div>

          {/* Thread List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
            {loadingHistory ? (
              <div className="flex items-center justify-center py-8 text-xs text-slate-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                <span>Loading messages...</span>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="text-center py-8 px-4 text-xs text-slate-500 space-y-1">
                <MessageSquare className="w-6 h-6 mx-auto text-slate-600 mb-2 opacity-60" />
                <p className="font-medium text-slate-400">No conversations yet</p>
                <p className="text-[11px]">Ask a question to start a new thread.</p>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isActive = conv.id === activeConvId;
                const isEditing = editingConvId === conv.id;

                return (
                  <div
                    key={conv.id}
                    onClick={() => handleSelectConversation(conv.id)}
                    className={`group relative p-2.5 rounded-xl border cursor-pointer transition-all ${
                      isActive
                        ? "bg-indigo-500/15 border-indigo-500/35 text-white shadow-sm"
                        : "bg-transparent border-transparent hover:bg-[#101626] hover:border-[#1e2742] text-slate-300"
                    }`}
                  >
                    {isEditing ? (
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveRename(e as any, conv.id);
                            if (e.key === "Escape") setEditingConvId(null);
                          }}
                          autoFocus
                          className="flex-1 bg-[#101626] border border-indigo-500 rounded px-2 py-1 text-xs text-white focus:outline-none"
                        />
                        <button
                          onClick={(e) => handleSaveRename(e, conv.id)}
                          className="p-1 text-emerald-400 hover:bg-[#161e33] rounded"
                          title="Save"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setEditingConvId(null)}
                          className="p-1 text-slate-400 hover:bg-[#161e33] rounded"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-xs font-medium truncate flex-1 ${
                              isActive ? "text-white" : "text-slate-300"
                            }`}
                            title={conv.title}
                          >
                            {conv.title}
                          </span>

                          {/* Hover Action Buttons */}
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={(e) => handleStartRename(e, conv)}
                              className="p-1 text-slate-400 hover:text-indigo-300 hover:bg-[#161e33] rounded"
                              title="Rename thread"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => handleDeleteConversation(e, conv.id)}
                              className="p-1 text-slate-400 hover:text-rose-400 hover:bg-[#161e33] rounded"
                              title="Delete thread"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1">
                          <span>{formatRelativeTime(conv.updated_at || conv.created_at)}</span>
                          {conv.message_count > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#161e33] text-slate-400">
                              {conv.message_count} msgs
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* ======================================================== */}
      {/* 2. MAIN CHAT AREA                                        */}
      {/* ======================================================== */}
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#090c15]">
        {/* Top Chat Bar */}
        <div className="flex items-center justify-between px-5 py-3 bg-[#0c101d]/80 border-b border-[#1e2742] text-sm shrink-0">
          <div className="flex items-center gap-2.5">
            {!isMainSidebarOpen && onOpenMainSidebar && (
              <button
                type="button"
                onClick={onOpenMainSidebar}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-[#161e33] rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium border border-[#1e2742]"
                title="Expand Chronos sidebar"
              >
                <PanelLeftOpen className="w-4 h-4 text-indigo-400" />
                <span className="hidden sm:inline">Menu</span>
              </button>
            )}

            {!isThreadsOpen && (
              <button
                type="button"
                onClick={() => setIsThreadsOpen(true)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-[#161e33] rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium border border-[#1e2742]"
                title="Open threads panel"
              >
                <PanelLeftOpen className="w-4 h-4 text-indigo-400" />
                <span className="hidden sm:inline">Threads</span>
              </button>
            )}

            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span className="font-semibold text-slate-100 text-[13px] sm:text-sm">
                Company Knowledge Assistant
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Friendly Verified Document Search Pill */}
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-medium text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Verified Document Search</span>
            </span>

            {/* Search Options / Preferences Gear */}
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-[#161e33] rounded-lg border border-[#1e2742] transition-colors cursor-pointer"
              title="Search Preferences"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 custom-scrollbar">
          <div className="max-w-3xl mx-auto space-y-6">
            {/* Zero-State Hero Greeting (Centered Executive SaaS Style) */}
            {messages.length === 0 && !loadingHistory && (
              <div className="pt-4 pb-2 space-y-8 animate-fade-in-scale">
                <div className="text-center max-w-xl mx-auto space-y-3">
                  <div className="w-12 h-12 rounded-2xl brand-badge flex items-center justify-center text-white mx-auto mb-4">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-white">
                    How can I help you today, {firstName}?
                  </h1>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Ask questions about <strong className="text-slate-200 font-medium">{orgName}</strong>{" "}
                    documents, policies, and reports. Answers are grounded in your workspace files with clickable page citations.
                  </p>
                  {availableDocs.length === 0 && onNavigateToDocs && (
                    <button
                      type="button"
                      onClick={onNavigateToDocs}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-xs font-medium text-indigo-300 transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Upload Documents to Get Started</span>
                    </button>
                  )}
                </div>

                {/* Natural-Language Starter Cards (2x2 Grid) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  {STARTER_PROMPTS.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => submitQuery(item.question)}
                      className="prompt-card text-left p-4 rounded-2xl space-y-1.5 cursor-pointer group"
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-medium ${item.colorClass}`}>
                          {item.category}
                        </span>
                        <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <div className="text-sm font-medium text-slate-100 leading-snug">
                        {item.question}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Message Turns */}
            {messages.map((msg, i) => {
              const hasSources = Boolean(msg.sources && msg.sources.length > 0);

              return (
                <div
                  key={i}
                  ref={i === messages.length - 2 && msg.role === "user" ? activeTurnRef : undefined}
                  className={`flex gap-3.5 animate-fade-in-scale scroll-mt-4 ${
                    msg.role === "user" ? "justify-end" : "items-start"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="w-8 h-8 rounded-xl brand-badge flex items-center justify-center text-white shrink-0 mt-0.5">
                      <Sparkles className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    className={`${
                      msg.role === "user" ? "max-w-xl" : "flex-1 min-w-0 space-y-3"
                    }`}
                  >
                    <div
                      className={`px-5 py-3.5 rounded-2xl text-sm leading-relaxed shadow-sm ${
                        msg.role === "user"
                          ? "bg-indigo-600/25 border border-indigo-500/35 text-white rounded-tr-sm"
                          : "bg-[#101626] border border-[#1e2742] text-slate-200 rounded-tl-sm"
                      }`}
                    >
                      {msg.role === "assistant" ? (
                        <div className="text-slate-200 text-sm leading-relaxed">
                          {msg.content ? (
                            <ReactMarkdown
                              components={{
                                p: ({ children }) => (
                                  <p className="mb-2.5 last:mb-0 leading-relaxed text-slate-200">
                                    {children}
                                  </p>
                                ),
                                strong: ({ children }) => (
                                  <strong className="font-semibold text-white">{children}</strong>
                                ),
                                em: ({ children }) => (
                                  <em className="italic text-slate-300">{children}</em>
                                ),
                                ul: ({ children }) => (
                                  <ul className="list-disc pl-5 my-2.5 space-y-1.5 text-slate-200">
                                    {children}
                                  </ul>
                                ),
                                ol: ({ children }) => (
                                  <ol className="list-decimal pl-5 my-2.5 space-y-1.5 text-slate-200">
                                    {children}
                                  </ol>
                                ),
                                li: ({ children }) => (
                                  <li className="leading-relaxed pl-0.5">{children}</li>
                                ),
                                h1: ({ children }) => (
                                  <h1 className="text-base font-bold text-white mt-3 mb-1.5 border-b border-[#1e2742] pb-1">
                                    {children}
                                  </h1>
                                ),
                                h2: ({ children }) => (
                                  <h2 className="text-sm font-bold text-white mt-2.5 mb-1">
                                    {children}
                                  </h2>
                                ),
                                h3: ({ children }) => (
                                  <h3 className="text-sm font-semibold text-indigo-300 mt-2 mb-1">
                                    {children}
                                  </h3>
                                ),
                                blockquote: ({ children }) => (
                                  <blockquote className="border-l-2 border-indigo-500 pl-3 my-2 italic text-slate-400 bg-[#090c15]/50 py-1 rounded-r">
                                    {children}
                                  </blockquote>
                                ),
                                code: ({ children }) => (
                                  <code className="bg-[#090c15] text-indigo-300 px-1.5 py-0.5 rounded text-xs font-mono border border-[#1e2742]">
                                    {children}
                                  </code>
                                ),
                                // INTERACTIVE CITATION HYPERLINKS
                                a: ({ href, children }) => {
                                  if (href?.startsWith("#cite-")) {
                                    const parts = href.replace("#cite-", "").split("-");
                                    const srcIdx = parseInt(parts[0], 10) - 1;
                                    const pageNumber = parts[1]
                                      ? parseInt(parts[1], 10)
                                      : undefined;
                                    const source = msg.sources && msg.sources[srcIdx];

                                    return (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          if (source) {
                                            handleOpenDocViewer({
                                              documentId:
                                                source.metadata?.document_id ||
                                                source.chunk_id ||
                                                "",
                                              documentName: source.document_name,
                                              chunkId: source.chunk_id,
                                              pageNumber:
                                                pageNumber ||
                                                source.metadata?.page_number ||
                                                1,
                                            });
                                          }
                                        }}
                                        className="inline-flex items-center gap-1 mx-1 px-2 py-0.5 rounded-full bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-500/40 text-indigo-200 hover:text-white text-[11px] font-medium cursor-pointer transition-all align-baseline"
                                        title={
                                          source
                                            ? `Open ${source.document_name} at referenced passage`
                                            : "View Source Passage"
                                        }
                                      >
                                        <FileText className="w-3 h-3 text-indigo-300" />
                                        <span>{children}</span>
                                        <ExternalLink className="w-2.5 h-2.5 text-indigo-300 opacity-80" />
                                      </button>
                                    );
                                  }
                                  return (
                                    <a
                                      href={href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-indigo-400 underline hover:text-indigo-300"
                                    >
                                      {children}
                                    </a>
                                  );
                                },
                              }}
                            >
                              {preprocessCitations(msg.content)}
                            </ReactMarkdown>
                          ) : (
                            <div className="flex items-center gap-2 py-1">
                              <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
                              <span className="text-slate-400 italic text-xs">
                                Checking workspace documents...
                              </span>
                            </div>
                          )}

                          {/* Streaming cursor */}
                          {isLoading && i === messages.length - 1 && msg.content && (
                            <span className="inline-block w-1.5 h-3.5 ml-1 bg-indigo-400 animate-pulse rounded-sm align-middle" />
                          )}
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      )}
                    </div>

                    {/* Verified from Workspace Docs Badge & Clickable Source Chips (ONLY when actual sources are cited) */}
                    {msg.role === "assistant" && hasSources && msg.sources && (
                      <div className="space-y-2.5 pl-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-medium text-emerald-300">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Verified from Workspace Docs</span>
                          </span>

                          {msg.sources.map((src, sIdx) => {
                            const pageNum = src.metadata?.page_number || 1;
                            const docId = src.metadata?.document_id || src.chunk_id;

                            return (
                              <button
                                key={sIdx}
                                type="button"
                                onClick={() =>
                                  handleOpenDocViewer({
                                    documentId: docId,
                                    documentName: src.document_name,
                                    chunkId: src.chunk_id,
                                    pageNumber: pageNum,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/10 hover:bg-indigo-500/25 border border-indigo-500/30 hover:border-indigo-400/50 text-indigo-200 hover:text-white text-[11px] font-medium transition-all cursor-pointer"
                                title={`Open ${src.document_name} (Page ${pageNum})`}
                              >
                                <span className="w-4 h-4 rounded-full bg-indigo-500/30 text-indigo-200 flex items-center justify-center text-[10px] font-semibold">
                                  {sIdx + 1}
                                </span>
                                <span className="truncate max-w-[160px]">{src.document_name}</span>
                                <span className="text-indigo-300/80">· p. {pageNum}</span>
                              </button>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() => toggleSources(i)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                          >
                            <span>{expandedSources[i] ? "Hide excerpts" : "Show excerpts"}</span>
                            {expandedSources[i] ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        </div>

                        {expandedSources[i] && (
                          <div className="space-y-2 pt-1">
                            {msg.sources.map((src, sIdx) => {
                              const pageNum = src.metadata?.page_number || 1;
                              const docId = src.metadata?.document_id || src.chunk_id;

                              return (
                                <div
                                  key={sIdx}
                                  className="p-3 bg-[#101626] border border-[#1e2742] rounded-xl text-xs space-y-2 hover:border-[#2e3b63] transition-colors"
                                >
                                  <div className="flex items-center justify-between text-slate-200 font-medium">
                                    <div className="flex items-center gap-2 truncate max-w-sm">
                                      <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                                      <span className="truncate">{src.document_name}</span>
                                      <span className="px-1.5 py-0.5 rounded bg-[#161e33] text-[10px] text-slate-400">
                                        Page {pageNum}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenDocViewer({
                                          documentId: docId,
                                          documentName: src.document_name,
                                          chunkId: src.chunk_id,
                                          pageNumber: pageNum,
                                        })
                                      }
                                      className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/15 hover:bg-indigo-500/30 border border-indigo-500/35 text-indigo-300 hover:text-white transition-all text-[11px] font-medium cursor-pointer"
                                    >
                                      <span>Open Page</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </button>
                                  </div>

                                  <p className="text-slate-400 leading-relaxed line-clamp-3">
                                    {src.content_preview}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {msg.role === "user" && (
                    <div className="w-8 h-8 rounded-full bg-[#161e33] border border-[#2e3b63] flex items-center justify-center text-slate-200 shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              );
            })}

            {/* ======================================================== */}
            {/* 3. FRIENDLY ANIMATED KNOWLEDGE RADAR LOADER              */}
            {/* ======================================================== */}
            {isLoading && !messages[messages.length - 1]?.content && (
              <div className="flex gap-4 items-start p-4 rounded-2xl bg-[#101626] border border-[#1e2742] animate-fade-in-scale">
                {/* Radar Pulse Icon */}
                <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full border border-indigo-500/40 animate-radar-ping" />
                  <div className="absolute inset-1 rounded-full border-2 border-indigo-400 border-t-transparent animate-radar-sweep" />
                  <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                    <Bot className="w-4 h-4 animate-pulse" />
                  </div>
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Searching Knowledge Base
                    </span>
                    <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
                      <span>Workspace Docs</span>
                    </span>
                  </div>

                  <p className="text-xs text-indigo-300/90 transition-all duration-300">
                    {loaderStages[loaderStage]}
                  </p>

                  <div className="flex gap-2 pt-1">
                    <div className="h-1.5 w-16 bg-[#1e2742] rounded-full animate-pulse" />
                    <div className="h-1.5 w-24 bg-indigo-500/30 rounded-full animate-pulse [animation-delay:0.2s]" />
                    <div className="h-1.5 w-12 bg-[#1e2742] rounded-full animate-pulse [animation-delay:0.4s]" />
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* ======================================================== */}
        {/* 4. FLOATING COMPOSER INPUT BOX WITH FILTER PILL          */}
        {/* ======================================================== */}
        <div className="px-4 sm:px-8 pb-4 pt-2 bg-[#090c15] shrink-0">
          <form
            onSubmit={handleSend}
            className="max-w-3xl mx-auto rounded-2xl bg-[#101626] border border-[#1e2742] focus-within:border-indigo-500/60 focus-within:ring-4 focus-within:ring-indigo-500/10 shadow-xl transition-all p-3 space-y-2.5"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                selectedDocObj
                  ? `Ask a question about ${selectedDocObj.filename}...`
                  : "Ask a question about your organization's documents..."
              }
              disabled={isLoading}
              className="w-full bg-transparent px-2 py-1 text-sm text-white placeholder-slate-500 focus:outline-none disabled:opacity-60"
            />

            <div className="flex items-center justify-between pt-2 border-t border-[#1e2742]/80 gap-2">
              {/* Compact "Searching: All Docs" Filter Pill */}
              <div className="relative inline-flex items-center">
                <div className="inline-flex items-center gap-1.5 pl-2.5 pr-6 py-1 rounded-lg bg-[#161e33] hover:bg-[#1c2640] border border-[#2e3b63]/60 text-xs text-slate-300 transition-colors relative">
                  <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span className="text-slate-400 font-normal">Searching:</span>
                  <select
                    aria-label="Filter documents to search"
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    disabled={isLoading}
                    className="appearance-none bg-transparent text-slate-100 font-medium focus:outline-none cursor-pointer pr-1 max-w-[160px] sm:max-w-[220px] truncate"
                  >
                    <option value="all" className="bg-[#101626] text-slate-100">
                      All Docs{availableDocs.length > 0 ? ` (${availableDocs.length})` : ""}
                    </option>
                    {availableDocs.map((doc) => (
                      <option key={doc.id} value={doc.id} className="bg-[#101626] text-slate-100">
                        {doc.filename}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 pointer-events-none" />
                </div>
              </div>

              {/* Send Action */}
              <button
                type="submit"
                disabled={isLoading || !query.trim()}
                className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition-all cursor-pointer shrink-0"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Searching...</span>
                  </>
                ) : (
                  <>
                    <span>Ask Chronos</span>
                    <ArrowUp className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 5. DOCUMENT VIEWER POPUP MODAL                          */}
      {/* ======================================================== */}
      <DocumentViewerModal
        isOpen={docModalState.isOpen}
        onClose={() => setDocModalState((prev) => ({ ...prev, isOpen: false }))}
        documentId={docModalState.documentId}
        documentName={docModalState.documentName}
        chunkId={docModalState.chunkId}
        initialPage={docModalState.pageNumber}
      />

      {/* ======================================================== */}
      {/* 6. SEARCH PREFERENCES MODAL                             */}
      {/* ======================================================== */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[#101626] border border-[#1e2742] rounded-2xl shadow-2xl overflow-hidden p-6 space-y-5 animate-fade-in-scale">
            <div className="flex items-center justify-between border-b border-[#1e2742] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Search Preferences</h3>
                  <p className="text-[11px] text-slate-400">
                    Customize how documents are searched and ranked
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-200 hover:bg-[#161e33] rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Search Mode
              </label>
              <div className="space-y-2">
                {[
                  {
                    id: "hybrid",
                    title: "Smart Hybrid Search",
                    badge: "Recommended",
                    desc: "Combines meaning-based understanding with exact keyword matching for best accuracy.",
                  },
                  {
                    id: "vector",
                    title: "Conceptual Search",
                    badge: "Semantic",
                    desc: "Finds passages based on topic and meaning even if exact words differ.",
                  },
                  {
                    id: "bm25",
                    title: "Exact Keyword Search",
                    badge: "Exact Match",
                    desc: "Prioritizes exact terms, codes, and policy identifiers.",
                  },
                ].map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setStrategy(item.id)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      strategy === item.id
                        ? "bg-indigo-600/15 border-indigo-500/45 text-slate-100"
                        : "bg-[#090c15]/50 border-[#1e2742] hover:border-[#2e3b63] text-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="font-semibold text-slate-200">{item.title}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          strategy === item.id
                            ? "bg-indigo-500/20 text-indigo-300 font-semibold"
                            : "bg-[#161e33] text-slate-400"
                        }`}
                      >
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-[#1e2742] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-200">Precision Relevance Reranking</div>
                  <div className="text-[11px] text-slate-400">
                    Double-checks top document matches before answering
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useReranker}
                    onChange={(e) => setUseReranker(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-[#161e33] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-[#1e2742] flex items-center justify-between">
              <button
                onClick={() => {
                  setStrategy("hybrid");
                  setUseReranker(true);
                }}
                className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Defaults</span>
              </button>

              <button
                onClick={() => setIsSettingsOpen(false)}
                className="px-4 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors cursor-pointer"
              >
                Apply & Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
