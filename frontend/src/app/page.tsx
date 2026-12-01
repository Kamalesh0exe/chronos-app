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
  User,
  Building2,
  Shield,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { documentApi } from "@/lib/api";

export default function Home() {
  const { user } = useAuth();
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
  const formattedOrgName = orgName.endsWith(".") ? orgName : `${orgName}.`;
  const userDisplayName =
    user?.full_name || (user?.email ? user.email.split("@")[0] : "Admin (Default)");

  return (
    <div className="flex h-screen bg-[#090c15] text-slate-200 overflow-hidden font-sans">
      {/* Sleek Enterprise Sidebar */}
      <aside
        className={`bg-[#0c101d] border-r border-[#1e2742] flex flex-col justify-between select-none transition-all duration-300 ease-in-out shrink-0 z-20 overflow-hidden ${
          isMainSidebarOpen
            ? "w-72 min-w-[18rem] max-w-[18rem] opacity-100"
            : "w-0 min-w-0 max-w-0 border-r-0 opacity-0 pointer-events-none"
        }`}
      >
        <div className="w-72 flex flex-col justify-between h-full p-4 shrink-0 overflow-y-auto custom-scrollbar">
          {/* Top: Branding & Navigation */}
          <div className="space-y-6">
            {/* Brand Header */}
            <div className="flex items-center justify-between px-1 pt-1">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl brand-badge flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h1 className="text-[15px] font-semibold tracking-tight text-white truncate">
                      Chronos AI
                    </h1>
                    <span className="text-[10px] uppercase font-semibold tracking-wide px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                      Pro
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">Knowledge Assistant</p>
                </div>
              </div>

              {/* Shrink / Collapse Icon Button */}
              <button
                type="button"
                onClick={() => setIsMainSidebarOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-[#161e33] rounded-lg transition-colors cursor-pointer border border-transparent hover:border-[#2e3b63] shrink-0 ml-1"
                title="Collapse Chronos sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>

            {/* Navigation Tabs */}
            <nav className="space-y-1">
              <button
                onClick={() => setActiveTab("chat")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                  activeTab === "chat"
                    ? "bg-indigo-500/15 text-white border border-indigo-500/35 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-[#101626] border border-transparent"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <MessageSquare className="w-4 h-4 text-indigo-400" />
                  <span>Chronos Chat</span>
                </div>
                {activeTab === "chat" && (
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                )}
              </button>

              <button
                onClick={() => setActiveTab("repository")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                  activeTab === "repository"
                    ? "bg-indigo-500/15 text-white border border-indigo-500/35 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-[#101626] border border-transparent"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <FolderGit2 className="w-4 h-4 text-purple-400" />
                  <span>Document Repository</span>
                </div>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#161e33] text-slate-300 border border-[#1e2742]">
                  {docCount}
                </span>
              </button>
            </nav>

            {/* Organization & Active Role Info Card */}
            <div className="p-3.5 rounded-xl bg-[#101626]/85 border border-[#1e2742] space-y-2.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Workspace</span>
                </span>
                <span
                  className="text-xs font-semibold text-slate-100 truncate max-w-[125px]"
                  title={orgName}
                >
                  {orgName}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <Shield className="w-3.5 h-3.5 text-purple-400" />
                  <span>Access Role</span>
                </span>
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded border ${
                    userRole === "ADMIN"
                      ? "bg-rose-500/15 text-rose-300 border-rose-500/25"
                      : userRole === "MANAGER"
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/25"
                      : "bg-emerald-500/15 text-emerald-300 border-emerald-500/25"
                  }`}
                >
                  {userRole}
                </span>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed pt-2 border-t border-[#1e2742]">
                <span className="text-slate-200 font-medium">Private Workspace:</span> Your
                documents and answers stay strictly within {formattedOrgName}
              </p>
            </div>
          </div>

          {/* Bottom: User Profile Section & Knowledge Base Status */}
          <div className="border-t border-[#1e2742] pt-3.5 space-y-3">
            <div className="p-2.5 rounded-xl bg-[#101626] border border-[#1e2742] flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-500/35 text-indigo-300 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white truncate">{userDisplayName}</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {user?.email || "Local Admin"}
                  </div>
                </div>
              </div>

              <button
                onClick={() => setIsAuthModalOpen(true)}
                className="p-1.5 text-slate-400 hover:text-indigo-300 hover:bg-[#161e33] rounded-lg transition-colors cursor-pointer shrink-0 ml-1"
                title="Switch user or organization account"
              >
                <LogIn className="w-4 h-4" />
              </button>
            </div>

            {/* Knowledge Base Status (left-padded so floating N badge never overlaps) */}
            <div className="flex items-center justify-between text-[11px] text-slate-400 pl-10 pr-1">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span className="font-medium text-slate-300">Knowledge Base · Online</span>
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Canvas (Full Height & Width) */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#090c15]">
        <main className="flex-1 h-full overflow-hidden">
          {activeTab === "chat" ? (
            <div className="w-full h-full flex flex-col">
              <ChatInterface
                onNavigateToDocs={() => setActiveTab("repository")}
                isMainSidebarOpen={isMainSidebarOpen}
                onOpenMainSidebar={() => setIsMainSidebarOpen(true)}
              />
            </div>
          ) : (
            <div className="h-full overflow-y-auto p-6 md:p-8 custom-scrollbar">
              <div className="max-w-5xl mx-auto space-y-6">
                {!isMainSidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setIsMainSidebarOpen(true)}
                    className="p-1.5 px-3 text-slate-400 hover:text-white hover:bg-[#101626] border border-[#1e2742] rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                    title="Expand Chronos sidebar"
                  >
                    <PanelLeftOpen className="w-4 h-4 text-indigo-400" />
                    <span className="text-xs font-semibold text-slate-200">Menu</span>
                  </button>
                )}
                <DocumentManager onDocChange={fetchDocCount} />
              </div>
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
