"use client";

import React, { useState, useEffect } from "react";
import ChatInterface from "@/components/chat/ChatInterface";
import DocumentManager from "@/components/documents/DocumentManager";
import AuthModal from "@/components/auth/AuthModal";
import { useAuth } from "@/lib/auth";
import {
  Sparkles,
  MessageSquare,
  FolderGit2,
  ChevronRight,
  Cpu,
  Layers,
  User,
  Building2,
  Shield,
  LogOut,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { documentApi } from "@/lib/api";

export default function Home() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<"chat" | "repository">("chat");
  const [docCount, setDocCount] = useState<number>(0);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isMainSidebarOpen, setIsMainSidebarOpen] = useState<boolean>(true);

  const fetchDocCount = async () => {
    try {
      const res = await documentApi.list();
      setDocCount(res.data.length);
    } catch {
      // Keep existing count on transient error
    }
  };

  useEffect(() => {
    fetchDocCount();
  }, [user]);

  const userRole = user?.role || "ADMIN";
  const orgName = user?.organization_name || "Default Workspace";
  const userDisplayName = user?.full_name || (user?.email ? user.email.split("@")[0] : "Admin (Default)");

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Sleek Enterprise Sidebar */}
      <aside
        className={`bg-slate-950/95 border-r border-slate-800/80 flex flex-col justify-between select-none transition-all duration-300 ease-in-out shrink-0 z-20 overflow-hidden ${
          isMainSidebarOpen
            ? "w-72 min-w-[18rem] max-w-[18rem] opacity-100"
            : "w-0 min-w-0 max-w-0 border-r-0 opacity-0 pointer-events-none"
        }`}
      >
        <div className="w-72 flex flex-col justify-between h-full p-5 shrink-0 overflow-y-auto custom-scrollbar">
          {/* Top: Branding & Navigation */}
          <div className="space-y-6">
            {/* Brand Header */}
            <div className="flex items-center justify-between px-1 py-1">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-indigo-500/25 shrink-0">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h1 className="text-lg font-bold tracking-tight text-white truncate">Chronos AI</h1>
                    <span className="text-[10px] uppercase font-bold tracking-wide px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                      Pro
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">Cognitive Intelligence</p>
                </div>
              </div>

              {/* Shrink / Collapse Icon Button */}
              <button
                type="button"
                onClick={() => setIsMainSidebarOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-900 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-slate-800 shrink-0 ml-1"
                title="Collapse Chronos sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>

          {/* Navigation Tabs */}
          <nav className="space-y-1.5">
            <button
              onClick={() => setActiveTab("chat")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                activeTab === "chat"
                  ? "bg-indigo-600/15 text-indigo-300 border border-indigo-500/30 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent"
              }`}
            >
              <div className="flex items-center gap-3">
                <MessageSquare className="w-4 h-4 text-indigo-400" />
                <span>Chronos Chat</span>
              </div>
              {activeTab === "chat" && (
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
              )}
            </button>

            <button
              onClick={() => setActiveTab("repository")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                activeTab === "repository"
                  ? "bg-indigo-600/15 text-indigo-300 border border-indigo-500/30 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent"
              }`}
            >
              <div className="flex items-center gap-3">
                <FolderGit2 className="w-4 h-4 text-purple-400" />
                <span>Document Repository</span>
              </div>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                {docCount}
              </span>
            </button>
          </nav>

          {/* Organization & Active Role Info Card */}
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-300">
              <span className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                <span>Workspace</span>
              </span>
              <span className="text-xs font-semibold text-slate-200 truncate max-w-[110px]" title={orgName}>
                {orgName}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs font-medium text-slate-300">
              <span className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-purple-400" />
                <span>Access Role</span>
              </span>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                  userRole === "ADMIN"
                    ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                    : userRole === "MANAGER"
                    ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                    : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                }`}
              >
                {userRole}
              </span>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-slate-800/60">
              Embeddings and answers are strictly isolated to this workspace and role hierarchy.
            </p>
          </div>
        </div>

        {/* Bottom: User Profile Section & Auth */}
        <div className="border-t border-slate-800/80 pt-4 space-y-3">
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-200 truncate">{userDisplayName}</div>
                <div className="text-[11px] text-slate-500 truncate">{user?.email || "Local Admin"}</div>
              </div>
            </div>

            <button
              onClick={() => setIsAuthModalOpen(true)}
              className="p-1.5 text-slate-400 hover:text-indigo-300 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0 ml-1"
              title="Switch user or organization account"
            >
              <LogIn className="w-4 h-4" />
            </button>
          </div>

          {/* Engine Status */}
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              <span>MongoDB & Qdrant</span>
            </span>
            <span className="text-emerald-400 font-medium">Ready</span>
          </div>
        </div>
      </div>
    </aside>

      {/* Main Canvas */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-950">
        {/* Top Header Bar */}
        <header className="h-16 border-b border-slate-800/80 px-6 md:px-8 flex items-center justify-between bg-slate-950/80 backdrop-blur shrink-0">
          <div className="flex items-center gap-3">
            {!isMainSidebarOpen && (
              <button
                type="button"
                onClick={() => setIsMainSidebarOpen(true)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-900 border border-slate-800 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                title="Expand Chronos sidebar"
              >
                <PanelLeftOpen className="w-4 h-4 text-indigo-400" />
                <span className="text-xs font-semibold text-slate-200">Menu</span>
              </button>
            )}

            <div className="flex items-center gap-2 text-sm text-slate-400">
              <span className="font-medium text-slate-200">Chronos AI</span>
              <ChevronRight className="w-4 h-4 text-slate-600" />
              <span className="text-indigo-400 font-medium">
                {activeTab === "chat" ? "Cognitive Chat Interface" : "Document Repository & Neural Index"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-xs">
              <Building2 className="w-3.5 h-3.5 text-indigo-400" />
              <span className="text-slate-300 font-medium">{orgName}</span>
              <span className="text-slate-600">•</span>
              <span
                className={`font-semibold ${
                  userRole === "ADMIN"
                    ? "text-rose-400"
                    : userRole === "MANAGER"
                    ? "text-amber-400"
                    : "text-emerald-400"
                }`}
              >
                {userRole}
              </span>
            </div>

            <span className="text-xs px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-slate-400 flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-indigo-400" />
              <span>Hybrid Search + FlashRank</span>
            </span>
          </div>
        </header>

        {/* Dynamic Tab Body */}
        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          {activeTab === "chat" ? (
            <div className="max-w-6xl mx-auto h-full flex flex-col">
              <ChatInterface onNavigateToDocs={() => setActiveTab("repository")} />
            </div>
          ) : (
            <div className="max-w-5xl mx-auto space-y-6">
              <DocumentManager onDocChange={fetchDocCount} />
            </div>
          )}
        </main>
      </div>

      {/* Auth Modal for Login, Signup, and Workspace Switching */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </div>
  );
}
