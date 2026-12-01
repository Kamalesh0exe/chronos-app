"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  X,
  FileText,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Copy,
  Check,
  ExternalLink,
  Shield,
  Layers,
  Search,
  Maximize2,
} from "lucide-react";
import { documentApi, DocumentPreviewResponse, ChunkHighlight } from "@/lib/api";

interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  documentName: string;
  chunkId?: string;
  initialPage?: number;
}

export default function DocumentViewerModal({
  isOpen,
  onClose,
  documentId,
  documentName,
  chunkId,
  initialPage = 1,
}: DocumentViewerModalProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<DocumentPreviewResponse | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(initialPage);
  const [copied, setCopied] = useState<boolean>(false);
  const highlightRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Fetch document preview when modal opens or page changes
  useEffect(() => {
    if (!isOpen || !documentId) return;

    let isMounted = true;
    setLoading(true);
    setError(null);

    documentApi
      .getPreview(documentId, chunkId, currentPage)
      .then((res) => {
        if (!isMounted) return;
        setPreviewData(res.data);
        if (res.data.current_page) {
          setCurrentPage(res.data.current_page);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error("Failed to load document preview:", err);
        setError(
          err.response?.data?.detail ||
            "Unable to load document preview. Ensure you have the required access role."
        );
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, documentId, chunkId, currentPage]);

  // Auto-scroll to highlighted chunk once rendered
  useEffect(() => {
    if (!loading && highlightRef.current && scrollContainerRef.current) {
      setTimeout(() => {
        highlightRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }, 150);
    }
  }, [loading, previewData, currentPage]);

  if (!isOpen) return null;

  const handlePrevPage = () => {
    if (currentPage > 1) {
      setCurrentPage((prev) => prev - 1);
    }
  };

  const handleNextPage = () => {
    if (previewData && currentPage < previewData.total_pages) {
      setCurrentPage((prev) => prev + 1);
    }
  };

  const handleCopyPassage = (textToCopy: string) => {
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const targetChunkOnThisPage = previewData?.chunks_on_page?.some(
    (c) => c.is_target || (chunkId && c.chunk_id === chunkId)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      {/* Slide-in Drawer Container */}
      <div className="w-full max-w-3xl h-full bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col animate-slide-in-right overflow-hidden">
        {/* Top Header */}
        <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white truncate max-w-md" title={documentName}>
                  {documentName}
                </h2>
                {previewData?.access_level && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-800 text-indigo-300 border border-indigo-500/30">
                    {previewData.access_level}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 truncate">
                Referenced In-Depth Ground Truth Source
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Close Viewer (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Toolbar: Page Navigation & Jump to Highlight */}
        <div className="px-6 py-2.5 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between text-xs text-slate-300 shrink-0">
          {/* Page Selector */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevPage}
              disabled={currentPage <= 1 || loading}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 transition-colors"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="font-medium text-slate-300">
              Page <span className="text-white font-bold">{currentPage}</span> of{" "}
              <span className="text-slate-400">{previewData?.total_pages || 1}</span>
            </span>

            <button
              onClick={handleNextPage}
              disabled={
                !previewData || currentPage >= previewData.total_pages || loading
              }
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 transition-colors"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Target Passage Status / Jump Button */}
          <div className="flex items-center gap-2">
            {targetChunkOnThisPage ? (
              <button
                onClick={() => {
                  highlightRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                  });
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 transition-all text-xs font-medium cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Jump to Target Passage</span>
              </button>
            ) : chunkId && previewData ? (
              <span className="text-slate-500 text-[11px] italic">
                Target passage is on another page
              </span>
            ) : null}
          </div>
        </div>

        {/* Content Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar bg-slate-950/40"
        >
          {loading ? (
            <div className="flex flex-col items-center justify-center h-64 space-y-4">
              <div className="relative w-12 h-12">
                <div className="absolute inset-0 rounded-full border-2 border-indigo-500/20"></div>
                <div className="absolute inset-0 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin"></div>
                <div className="absolute inset-2 rounded-full border-2 border-purple-500/20"></div>
                <div className="absolute inset-2 rounded-full border-2 border-purple-400 border-t-transparent animate-spin [animation-duration:1.5s]"></div>
              </div>
              <p className="text-xs text-slate-400 font-mono tracking-wider">
                RETRIEVING VECTORIZED PAGE ARTIFACTS...
              </p>
            </div>
          ) : error ? (
            <div className="p-6 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-sm space-y-2">
              <div className="font-semibold flex items-center gap-2">
                <span>Access or Retrieval Notice</span>
              </div>
              <p className="text-xs text-rose-200/80 leading-relaxed">{error}</p>
            </div>
          ) : previewData ? (
            <div className="space-y-4">
              {/* Document Metadata Banner */}
              <div className="flex items-center justify-between px-4 py-2.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-400">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{previewData.chunk_count} total chunks</span>
                  </span>
                  <span>•</span>
                  <span>Size: {(previewData.size_bytes / 1024).toFixed(1)} KB</span>
                </div>
                <span className="text-slate-500 font-mono">
                  Doc ID: {documentId.slice(0, 8)}...
                </span>
              </div>

              {/* Render Page Chunks with Target Highlight */}
              {previewData.chunks_on_page && previewData.chunks_on_page.length > 0 ? (
                <div className="space-y-4">
                  {previewData.chunks_on_page.map((chunk, idx) => {
                    const isTarget =
                      chunk.is_target ||
                      (chunkId && chunk.chunk_id === chunkId) ||
                      (previewData.highlight_chunk_id &&
                        chunk.chunk_id === previewData.highlight_chunk_id);

                    if (isTarget) {
                      return (
                        <div
                          key={chunk.chunk_id || idx}
                          ref={highlightRef}
                          className="relative p-5 rounded-xl bg-gradient-to-br from-amber-500/15 via-amber-500/10 to-transparent border-2 border-amber-500/60 shadow-xl shadow-amber-500/10 transition-all animate-amber-glow"
                        >
                          {/* Highlight Header Badge */}
                          <div className="flex items-center justify-between mb-3 pb-2 border-b border-amber-500/30">
                            <div className="flex items-center gap-2">
                              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/20 text-amber-300 font-semibold text-xs border border-amber-500/40">
                                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                                <span>Referenced Passage</span>
                              </span>
                              <span className="text-[11px] font-mono text-amber-400/80">
                                Chunk #{chunk.chunk_index}
                              </span>
                            </div>

                            <button
                              onClick={() => handleCopyPassage(chunk.text)}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-medium transition-colors cursor-pointer"
                              title="Copy cited passage to clipboard"
                            >
                              {copied ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-emerald-300">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy Text</span>
                                </>
                              )}
                            </button>
                          </div>

                          {/* Highlighted Passage Text */}
                          <p className="text-sm leading-relaxed text-amber-50 font-normal whitespace-pre-wrap select-text">
                            {chunk.text}
                          </p>
                        </div>
                      );
                    }

                    // Non-target standard chunk on this page
                    return (
                      <div
                        key={chunk.chunk_id || idx}
                        className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 text-slate-300 text-sm leading-relaxed hover:border-slate-700 transition-colors"
                      >
                        <div className="flex items-center justify-between mb-1.5 text-[10px] font-mono text-slate-500">
                          <span>Chunk #{chunk.chunk_index}</span>
                        </div>
                        <p className="whitespace-pre-wrap select-text">{chunk.text}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Fallback to raw page text */
                <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-sm leading-relaxed whitespace-pre-wrap select-text">
                  {previewData.page_text}
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Bottom Status Footer */}
        <div className="px-6 py-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>Qdrant Point Vector Verified</span>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors text-xs font-medium cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
