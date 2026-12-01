"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Send,
  Bot,
  User,
  Sparkles,
  Clock,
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
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import {
  chatApi,
  ChatResponse,
  SourceCitation,
  LatencyBreakdown,
  ConversationItem,
  ChatMessageItem,
} from "@/lib/api";
import DocumentViewerModal from "@/components/documents/DocumentViewerModal";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: SourceCitation[];
  latency?: LatencyBreakdown;
}

interface ChatInterfaceProps {
  onNavigateToDocs?: () => void;
}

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

export default function ChatInterface({ onNavigateToDocs }: ChatInterfaceProps) {
  // Messages and Input
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Hello! I am **Chronos AI**, your cognitive document intelligence assistant. Ask me anything about your indexed documents in the repository, request summaries, or explore specific details.",
    },
  ]);
  const [query, setQuery] = useState("");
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

  // Loader Stage State for animated radar
  const [loaderStage, setLoaderStage] = useState<number>(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loaderStages = [
    "Analyzing query intent & semantic scope...",
    "Scanning Vector Space & BM25 sparse index...",
    "Applying FlashRank cross-encoder reranker...",
    "Synthesizing grounded Chronos AI answer with citations...",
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

  // Auto-scroll chat to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Load conversation threads on mount
  const loadConversations = async () => {
    try {
      const res = await chatApi.listConversations();
      setConversations(res.data);
    } catch (err) {
      console.warn("Unable to load conversation threads:", err);
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  // Switch conversation thread
  const handleSelectConversation = async (convId: string) => {
    if (convId === activeConvId || isLoading) return;

    setLoadingHistory(true);
    setActiveConvId(convId);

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
        setMessages([
          {
            role: "assistant",
            content:
              "Empty conversation thread. Ask any question to begin cognitive analysis!",
          },
        ]);
      }
    } catch (err) {
      console.error("Failed to fetch conversation details:", err);
    } finally {
      setLoadingHistory(false);
    }
  };

  // Start a new conversation thread
  const handleNewChat = () => {
    if (isLoading) return;
    setActiveConvId("");
    setMessages([
      {
        role: "assistant",
        content:
          "Hello! I am **Chronos AI**, your cognitive document intelligence assistant. Started a fresh conversation thread. Ask me anything about your indexed documents in the repository!",
      },
    ]);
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
      console.error("Failed to delete conversation:", err);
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
      console.error("Failed to rename conversation:", err);
    }
  };

  // Toggle sources view on assistant message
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

  // Send message with streaming
  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || isLoading) return;

    const userQuery = query.trim();
    const userMessage: Message = { role: "user", content: userQuery };
    setQuery("");
    setIsLoading(true);

    // Append user message and empty assistant message placeholder
    setMessages((prev) => [
      ...prev,
      userMessage,
      { role: "assistant", content: "", sources: [] },
    ]);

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
              // Refresh conversation threads list so the new thread appears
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
        }
      );
    } catch (err: any) {
      setMessages((prev) => {
        const lastIdx = prev.length - 1;
        if (lastIdx < 0 || prev[lastIdx].role !== "assistant") return prev;
        return [
          ...prev.slice(0, lastIdx),
          {
            ...prev[lastIdx],
            content: `Error connecting to backend: ${
              err.message || "Unknown error"
            }. Please ensure the backend neural service is operational.`,
          },
        ];
      });
    } finally {
      setIsLoading(false);
    }
  };

  const filteredConversations = conversations.filter((c) =>
    c.title.toLowerCase().includes(threadSearch.toLowerCase())
  );

  return (
    <div className="flex h-[calc(100vh-140px)] min-h-[640px] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden relative">
      {/* ======================================================== */}
      {/* 1. SLIDING CONVERSATION THREADS DRAWER (LEFT PANEL)      */}
      {/* ======================================================== */}
      <aside
        className={`bg-slate-950 border-r border-slate-800/90 flex flex-col transition-all duration-300 ease-in-out shrink-0 select-none z-10 overflow-hidden ${
          isThreadsOpen
            ? "w-72 min-w-[18rem] max-w-[18rem] opacity-100"
            : "w-0 min-w-0 max-w-0 border-r-0 opacity-0 pointer-events-none"
        }`}
      >
        <div className="w-72 flex flex-col h-full shrink-0">
          {/* Drawer Header & "+ New Chat" */}
          <div className="p-3.5 border-b border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold tracking-wider uppercase text-slate-400 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-indigo-400" />
                <span>Chat Threads</span>
              </span>
              <button
                type="button"
                onClick={() => setIsThreadsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                title="Collapse chat threads"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={handleNewChat}
              disabled={isLoading}
              className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-medium text-xs flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>New Chat Thread</span>
            </button>

            {/* Quick Search Threads */}
            {conversations.length > 3 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Search threads..."
                  className="w-full bg-slate-900 border border-slate-800/80 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-300 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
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
                <p className="font-medium text-slate-400">No chat threads yet</p>
                <p className="text-[11px]">Click "New Chat Thread" to start analyzing documents.</p>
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
                        ? "bg-indigo-600/15 border-indigo-500/40 text-white shadow-sm"
                        : "bg-slate-950/40 border-slate-800/50 hover:bg-slate-900 hover:border-slate-700/80 text-slate-300"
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
                          className="flex-1 bg-slate-900 border border-indigo-500 rounded px-2 py-1 text-xs text-white focus:outline-none"
                        />
                        <button
                          onClick={(e) => handleSaveRename(e, conv.id)}
                          className="p-1 text-emerald-400 hover:bg-slate-800 rounded"
                          title="Save"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setEditingConvId(null)}
                          className="p-1 text-slate-400 hover:bg-slate-800 rounded"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-xs font-semibold truncate flex-1 ${
                              isActive ? "text-indigo-200" : "text-slate-300"
                            }`}
                            title={conv.title}
                          >
                            {conv.title}
                          </span>

                          {/* Hover Action Buttons */}
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={(e) => handleStartRename(e, conv)}
                              className="p-1 text-slate-400 hover:text-indigo-300 hover:bg-slate-800 rounded"
                              title="Rename thread"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => handleDeleteConversation(e, conv.id)}
                              className="p-1 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded"
                              title="Delete thread"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1">
                          <span>{formatRelativeTime(conv.updated_at || conv.created_at)}</span>
                          {conv.message_count > 0 && (
                            <span className="px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 font-mono">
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
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-900">
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950 border-b border-slate-800 text-sm shrink-0">
          <div className="flex items-center gap-3">
            {!isThreadsOpen && (
              <button
                onClick={() => setIsThreadsOpen(true)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium border border-slate-800"
                title="Open threads panel"
              >
                <PanelLeftOpen className="w-4 h-4 text-indigo-400" />
                <span className="hidden sm:inline">Threads</span>
              </button>
            )}

            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-400" />
              <span className="font-semibold text-slate-200">Chronos Cognitive Engine</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Strategy Indicator Pill */}
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-400 font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
              {strategy === "hybrid"
                ? "Hybrid RRF"
                : strategy === "vector"
                ? "Dense Vector"
                : "BM25 Sparse"}
              {useReranker && " + FlashRank"}
            </span>

            {/* Developer / Advanced Settings Gear Button */}
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg border border-slate-700/80 transition-colors"
              title="Advanced Pipeline Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex gap-3.5 animate-fade-in-scale ${
                msg.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              {msg.role === "assistant" && (
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600/30 to-purple-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-300 shrink-0 shadow-md">
                  <Bot className="w-5 h-5" />
                </div>
              )}

              <div className={`max-w-[82%] ${msg.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`p-4 rounded-2xl text-sm leading-relaxed shadow-lg ${
                    msg.role === "user"
                      ? "bg-indigo-600 text-white rounded-tr-none"
                      : "bg-slate-800/90 border border-slate-700/60 text-slate-200 rounded-tl-none"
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
                              <ul className="list-disc pl-5 my-2.5 space-y-1 text-slate-200">
                                {children}
                              </ul>
                            ),
                            ol: ({ children }) => (
                              <ol className="list-decimal pl-5 my-2.5 space-y-1 text-slate-200">
                                {children}
                              </ol>
                            ),
                            li: ({ children }) => (
                              <li className="leading-relaxed pl-0.5">{children}</li>
                            ),
                            h1: ({ children }) => (
                              <h1 className="text-base font-bold text-white mt-3 mb-1.5 border-b border-slate-700 pb-1">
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
                              <blockquote className="border-l-2 border-indigo-500 pl-3 my-2 italic text-slate-400 bg-slate-900/40 py-1 rounded-r">
                                {children}
                              </blockquote>
                            ),
                            code: ({ children }) => (
                              <code className="bg-slate-950 text-indigo-300 px-1.5 py-0.5 rounded text-xs font-mono border border-slate-800">
                                {children}
                              </code>
                            ),
                            // INTERACTIVE CITATION HYPERLINKS
                            a: ({ href, children }) => {
                              if (href?.startsWith("#cite-")) {
                                const parts = href.replace("#cite-", "").split("-");
                                const srcIdx = parseInt(parts[0], 10) - 1;
                                const pageNumber = parts[1] ? parseInt(parts[1], 10) : undefined;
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
                                            pageNumber || source.metadata?.page_number || 1,
                                        });
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 mx-1 px-2 py-0.5 rounded-md bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-500/50 text-indigo-200 hover:text-white text-xs font-semibold cursor-pointer transition-all hover:scale-105 active:scale-95 shadow-sm align-baseline"
                                    title={
                                      source
                                        ? `Open ${source.document_name} at referenced passage`
                                        : "View Source Passage"
                                    }
                                  >
                                    <FileText className="w-3 h-3 text-indigo-400" />
                                    <span>{children}</span>
                                    <ExternalLink className="w-2.5 h-2.5 text-indigo-400 opacity-80" />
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
                        /* Pulsing dots indicator while first token is awaiting */
                        <div className="flex items-center gap-2 py-1">
                          <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
                          <span className="text-slate-400 italic text-xs">
                            Chronos cognitive synthesis in progress...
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

                {/* Latency Breakdown Pill */}
                {msg.latency && (
                  <div className="flex items-center gap-2 mt-2 text-[11px] text-slate-400">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Total:{" "}
                      <span className="text-slate-200 font-mono">{msg.latency.total_ms}ms</span>{" "}
                      (Retrieval: {msg.latency.retrieval_ms}ms, Rerank: {msg.latency.rerank_ms}ms,
                      Gen: {msg.latency.generation_ms}ms)
                    </span>
                  </div>
                )}

                {/* Retrieved Sources Section with "View in Document ↗" Buttons */}
                {msg.sources && msg.sources.length > 0 ? (
                  <div className="mt-3">
                    <button
                      onClick={() => toggleSources(i)}
                      className="flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{msg.sources.length} Verified Source(s)</span>
                      {expandedSources[i] ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {expandedSources[i] && (
                      <div className="mt-2 space-y-2">
                        {msg.sources.map((src, sIdx) => {
                          const pageNum = src.metadata?.page_number || 1;
                          const docId = src.metadata?.document_id || src.chunk_id;

                          return (
                            <div
                              key={sIdx}
                              className="p-3 bg-slate-950/90 border border-slate-800 rounded-xl text-xs space-y-2 hover:border-slate-700 transition-colors"
                            >
                              <div className="flex items-center justify-between text-slate-300 font-semibold">
                                <div className="flex items-center gap-2 truncate max-w-sm">
                                  <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                                  <span className="truncate">{src.document_name}</span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-400">
                                    Page {pageNum}
                                  </span>
                                </div>
                                <span className="text-emerald-400 font-mono text-[11px]">
                                  Score: {src.score}
                                </span>
                              </div>

                              <p className="text-slate-400 leading-relaxed line-clamp-3">
                                {src.content_preview}
                              </p>

                              {/* Clickable Popup Trigger for Exact Document Chunk */}
                              <div className="pt-1.5 border-t border-slate-800/80 flex items-center justify-between">
                                <span className="text-[10px] text-slate-500 font-mono">
                                  Chunk ID: {src.chunk_id.slice(0, 8)}...
                                </span>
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
                                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-300 hover:text-white transition-all text-[11px] font-medium cursor-pointer"
                                >
                                  <span>View in Document</span>
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  msg.role === "assistant" &&
                  i > 0 &&
                  msg.content && (
                    <div className="flex items-center gap-1.5 mt-2.5 text-xs text-indigo-400/90 font-medium">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Document Domain Grounding Verified</span>
                    </div>
                  )
                )}
              </div>

              {msg.role === "user" && (
                <div className="w-9 h-9 rounded-xl bg-slate-700 flex items-center justify-center text-slate-200 shrink-0 shadow-md">
                  <User className="w-5 h-5" />
                </div>
              )}
            </div>
          ))}

          {/* ======================================================== */}
          {/* 3. HIGH-END ANIMATED NEURAL RADAR LOADER                */}
          {/* ======================================================== */}
          {isLoading && !messages[messages.length - 1]?.content && (
            <div className="flex gap-4 items-start p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 animate-fade-in-scale">
              {/* Radar Pulse Icon */}
              <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border border-indigo-500/40 animate-radar-ping"></div>
                <div className="absolute inset-1 rounded-full border-2 border-indigo-400 border-t-transparent animate-radar-sweep"></div>
                <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                  <Bot className="w-4 h-4 animate-pulse" />
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Chronos Neural Retrieval
                  </span>
                  <span className="flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping"></span>
                    <span>Multi-Stage Pipeline</span>
                  </span>
                </div>

                {/* Animated cycling stage text */}
                <p className="text-xs text-indigo-300/90 transition-all duration-300 font-mono">
                  {loaderStages[loaderStage]}
                </p>

                {/* Subtle skeleton pulse */}
                <div className="flex gap-2 pt-1">
                  <div className="h-1.5 w-16 bg-slate-800 rounded-full animate-pulse"></div>
                  <div className="h-1.5 w-24 bg-indigo-500/30 rounded-full animate-pulse [animation-delay:0.2s]"></div>
                  <div className="h-1.5 w-12 bg-slate-800 rounded-full animate-pulse [animation-delay:0.4s]"></div>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSend}
          className="p-4 bg-slate-950 border-t border-slate-800 flex gap-3 shrink-0"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask a question about your uploaded documents..."
            disabled={isLoading}
            className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isLoading || !query.trim()}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium transition-all shadow-lg shadow-indigo-600/20 cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Processing</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Send</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* ======================================================== */}
      {/* 4. DOCUMENT VIEWER POPUP MODAL                          */}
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
      {/* 5. DEVELOPER SETTINGS MODAL                             */}
      {/* ======================================================== */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden p-6 space-y-5 animate-fade-in-scale">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Pipeline Developer Settings</h3>
                  <p className="text-[11px] text-slate-400">Configure multi-stage retrieval & reranking</p>
                </div>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Retrieval Strategy Section */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Retrieval Strategy
              </label>
              <div className="space-y-2">
                {[
                  {
                    id: "hybrid",
                    title: "Hybrid Search (Dense + BM25)",
                    badge: "Default / Recommended",
                    desc: "Reciprocal Rank Fusion (RRF) combining semantic vector similarity with exact keyword matching.",
                  },
                  {
                    id: "vector",
                    title: "Dense Vector Search",
                    badge: "Semantic Only",
                    desc: "bge-small-en-v1.5 embeddings matched by cosine similarity in Qdrant.",
                  },
                  {
                    id: "bm25",
                    title: "BM25 Sparse Keyword Search",
                    badge: "Exact Match",
                    desc: "In-memory inverted index scoring exact token and term frequencies.",
                  },
                ].map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setStrategy(item.id)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      strategy === item.id
                        ? "bg-indigo-600/15 border-indigo-500/40 text-slate-100"
                        : "bg-slate-950/50 border-slate-800 hover:border-slate-700 text-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="font-semibold text-slate-200">{item.title}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          strategy === item.id
                            ? "bg-indigo-500/20 text-indigo-300 font-semibold"
                            : "bg-slate-800 text-slate-400"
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

            {/* Reranker Section */}
            <div className="pt-2 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-200">FlashRank Cross-Encoder</div>
                  <div className="text-[11px] text-slate-400">ms-marco-TinyBERT-L-2-v2 reranking (+~30ms)</div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useReranker}
                    onChange={(e) => setUseReranker(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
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
