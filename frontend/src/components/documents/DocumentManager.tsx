"use client";

import React, { useState, useEffect } from "react";
import {
  Upload,
  Trash2,
  File,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Files,
  Layers,
  HardDrive,
  Shield,
  Lock,
} from "lucide-react";
import { documentApi, DocumentItem, AccessLevel } from "@/lib/api";
import { useAuth } from "@/lib/auth";

interface DocumentManagerProps {
  onDocChange?: () => void;
}

export default function DocumentManager({ onDocChange }: DocumentManagerProps) {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedAccessLevel, setSelectedAccessLevel] = useState<AccessLevel>("MEMBER");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const fetchDocs = async () => {
    try {
      const res = await documentApi.list();
      setDocuments(res.data);
      onDocChange?.();
    } catch (err) {
      console.error("Failed to fetch documents", err);
    }
  };

  useEffect(() => {
    fetchDocs();
  }, [user]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadStatus(`Indexing '${file.name}' with [${selectedAccessLevel}] access permission...`);

    try {
      await documentApi.upload(file, selectedAccessLevel);
      setUploadStatus(`Successfully indexed '${file.name}' at ${selectedAccessLevel} access level!`);
      await fetchDocs();
    } catch (err: any) {
      const errorDetail = err.response?.data?.detail;
      const errorMsg = typeof errorDetail === "string" ? errorDetail : (err.message || "Unknown error");
      setUploadStatus(`Upload failed: ${errorMsg}`);
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await documentApi.delete(id);
      await fetchDocs();
    } catch (err) {
      console.error("Failed to delete document", err);
    }
  };

  const totalChunks = documents.reduce((acc, d) => acc + (d.chunk_count || 0), 0);
  const totalSizeBytes = documents.reduce((acc, d) => acc + (d.size_bytes || 0), 0);
  const totalSizeFormatted = totalSizeBytes > 1048576 
    ? `${(totalSizeBytes / 1048576).toFixed(2)} MB`
    : `${(totalSizeBytes / 1024).toFixed(1)} KB`;

  // Filter available access levels based on logged-in user role
  const userRole = user?.role || "ADMIN";
  const canSetAdmin = userRole === "ADMIN";
  const canSetManager = userRole === "ADMIN" || userRole === "MANAGER";

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center gap-4 shadow-sm">
          <div className="w-10 h-10 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center shrink-0">
            <Files className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-bold text-white">{documents.length}</div>
            <div className="text-xs text-slate-400">Total Visible Files</div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center gap-4 shadow-sm">
          <div className="w-10 h-10 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-bold text-white">{totalChunks}</div>
            <div className="text-xs text-slate-400">Indexed Neural Chunks</div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center gap-4 shadow-sm">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-bold text-white">{totalSizeFormatted}</div>
            <div className="text-xs text-slate-400">Knowledge Base Volume</div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-xl space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-100">Document Repository</h2>
            <p className="text-xs text-slate-400">
              Upload PDF, Markdown, or text files segregated by Organization and Role-Based Access Control.
            </p>
          </div>
          <button
            onClick={fetchDocs}
            className="p-2 text-slate-400 hover:text-slate-200 bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Refresh document repository"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Access Level Selector for Upload */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigo-400" />
            <span>Target Role Access Level for Uploaded File</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setSelectedAccessLevel("MEMBER")}
              className={`p-3 rounded-xl border flex flex-col gap-1 text-left transition-all cursor-pointer ${
                selectedAccessLevel === "MEMBER"
                  ? "bg-emerald-500/10 border-emerald-500/50 text-emerald-300 shadow-sm"
                  : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
              }`}
            >
              <span className="font-bold">MEMBER (General)</span>
              <span className="text-[11px] opacity-75">Accessible to All Team Members & Roles</span>
            </button>

            <button
              type="button"
              disabled={!canSetManager}
              onClick={() => canSetManager && setSelectedAccessLevel("MANAGER")}
              className={`p-3 rounded-xl border flex flex-col gap-1 text-left transition-all ${
                !canSetManager
                  ? "opacity-40 cursor-not-allowed bg-slate-950 border-slate-900 text-slate-600"
                  : selectedAccessLevel === "MANAGER"
                  ? "bg-amber-500/10 border-amber-500/50 text-amber-300 shadow-sm cursor-pointer"
                  : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 cursor-pointer"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold">MANAGER</span>
                {!canSetManager && <Lock className="w-3 h-3 text-slate-600" />}
              </div>
              <span className="text-[11px] opacity-75">Restricted to Managers and Admins</span>
            </button>

            <button
              type="button"
              disabled={!canSetAdmin}
              onClick={() => canSetAdmin && setSelectedAccessLevel("ADMIN")}
              className={`p-3 rounded-xl border flex flex-col gap-1 text-left transition-all ${
                !canSetAdmin
                  ? "opacity-40 cursor-not-allowed bg-slate-950 border-slate-900 text-slate-600"
                  : selectedAccessLevel === "ADMIN"
                  ? "bg-rose-500/10 border-rose-500/50 text-rose-300 shadow-sm cursor-pointer"
                  : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 cursor-pointer"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold">ADMIN (Executive)</span>
                {!canSetAdmin && <Lock className="w-3 h-3 text-slate-600" />}
              </div>
              <span className="text-[11px] opacity-75">Strictly Confidential to Admins</span>
            </button>
          </div>
        </div>

        {/* Upload Zone */}
        <div>
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-indigo-500 rounded-xl p-8 cursor-pointer bg-slate-950/60 transition-colors">
            <Upload className="w-9 h-9 text-indigo-400 mb-2.5" />
            <span className="text-sm font-semibold text-slate-200">
              Click to upload or drag & drop (as {selectedAccessLevel})
            </span>
            <span className="text-xs text-slate-400 mt-1">PDF, Markdown (.md), or plain text (.txt) up to 50MB</span>
            <input
              type="file"
              onChange={handleFileUpload}
              disabled={isUploading}
              accept=".pdf,.md,.txt"
              className="hidden"
            />
          </label>

          {uploadStatus && (
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-300 bg-slate-800/80 p-3 rounded-lg border border-slate-700">
              {isUploading ? (
                <RefreshCw className="w-4 h-4 text-indigo-400 animate-spin" />
              ) : uploadStatus.includes("Successfully") ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-400" />
              )}
              <span>{uploadStatus}</span>
            </div>
          )}
        </div>

        {/* Documents List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Visible Repository Documents ({documents.length})
            </h3>
            <span className="text-[11px] text-slate-500">
              Filtered for {userRole} role
            </span>
          </div>

          {documents.length === 0 ? (
            <div className="text-center py-10 text-slate-500 text-sm border border-dashed border-slate-800/80 rounded-xl">
              No documents visible to your role in this workspace. Upload a file above to begin indexing.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[450px] overflow-y-auto">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800/80 rounded-xl hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400 shrink-0">
                      <File className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-200 truncate">{doc.filename}</span>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border shrink-0 ${
                            doc.access_level === "ADMIN"
                              ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                              : doc.access_level === "MANAGER"
                              ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                              : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                          }`}
                        >
                          {doc.access_level || "MEMBER"}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {(doc.size_bytes / 1024).toFixed(1)} KB • {doc.chunk_count} chunk(s)
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDelete(doc.id)}
                    className="p-2 text-slate-500 hover:text-red-400 hover:bg-slate-900 rounded-lg transition-colors cursor-pointer shrink-0 ml-2"
                    title="Delete document from repository"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
