"use client";

import React, { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { UserRole, OrganizationResponse, authApi } from "@/lib/api";
import {
  Sparkles,
  Lock,
  Mail,
  User,
  Building2,
  Shield,
  ArrowRight,
  AlertCircle,
  X,
  PlusCircle,
  Users,
} from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose?: () => void;
  initialMode?: "login" | "create_org" | "join_org";
}

export default function AuthModal({
  isOpen,
  onClose,
  initialMode = "login",
}: AuthModalProps) {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState<"login" | "create_org" | "join_org">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [selectedOrgId, setSelectedOrgId] = useState("");
  const [role, setRole] = useState<UserRole>("MEMBER");
  const [organizations, setOrganizations] = useState<OrganizationResponse[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch available organizations when joining an existing organization
  useEffect(() => {
    if (isOpen) {
      authApi.getOrganizations()
        .then((res) => {
          setOrganizations(res.data);
          if (res.data.length > 0 && !selectedOrgId) {
            setSelectedOrgId(res.data[0].id);
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      if (mode === "login") {
        await login(email, password);
      } else if (mode === "create_org") {
        // Creating an Organization: user is ALWAYS and ONLY Admin
        await signup({
          email,
          password,
          fullName,
          signupMode: "create_org",
          orgName: orgName.trim(),
          role: "ADMIN",
        });
      } else {
        // Joining an existing Organization: user can ONLY be Manager or Member
        const chosenOrg = organizations.find((o) => o.id === selectedOrgId);
        await signup({
          email,
          password,
          fullName,
          signupMode: "join_org",
          orgId: selectedOrgId,
          orgName: chosenOrg ? chosenOrg.name : undefined,
          role: role === "MANAGER" ? "MANAGER" : "MEMBER",
        });
      }
      onClose?.();
    } catch (err: any) {
      const detail = err.response?.data?.detail;
      const msg = typeof detail === "string" ? detail : (err.message || "Authentication failed");
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const fillQuickAdmin = () => {
    setEmail("admin@chronos.local");
    setPassword("admin123");
    setMode("login");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 sm:p-8 space-y-5">
        {onClose && (
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Modal Header */}
        <div className="text-center space-y-1.5">
          <div className="inline-flex w-11 h-11 rounded-xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 items-center justify-center shadow-lg shadow-indigo-500/25">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-white">
            {mode === "login"
              ? "Welcome back to Chronos"
              : mode === "create_org"
              ? "Create New Organization"
              : "Join Existing Organization"}
          </h2>
          <p className="text-xs text-slate-400">
            {mode === "login"
              ? "Sign in to access your organization's cognitive knowledge base"
              : mode === "create_org"
              ? "Create a new organization workspace as the founding Administrator"
              : "Join an existing workspace as a Manager or Team Member"}
          </p>
        </div>

        {/* 3-Tab Selector: Sign In / Create Org (Admin) / Join Org (Manager/Member) */}
        <div className="grid grid-cols-3 p-1 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-semibold text-center">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`py-2 px-1 rounded-lg transition-all cursor-pointer truncate ${
              mode === "login"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("create_org");
              setError(null);
            }}
            className={`py-2 px-1 rounded-lg transition-all cursor-pointer truncate flex items-center justify-center gap-1 ${
              mode === "create_org"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <PlusCircle className="w-3 h-3 shrink-0" />
            <span>Create Org</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("join_org");
              setError(null);
            }}
            className={`py-2 px-1 rounded-lg transition-all cursor-pointer truncate flex items-center justify-center gap-1 ${
              mode === "join_org"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Users className="w-3 h-3 shrink-0" />
            <span>Join Org</span>
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* FLOW 1: CREATE NEW ORGANIZATION (Admin Only) */}
          {mode === "create_org" && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  New Organization / Workspace Name
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="e.g. Wayne Enterprises"
                    className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Locked Admin Role Indicator */}
              <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-indigo-300 font-medium">
                  <Shield className="w-4 h-4 text-indigo-400" />
                  <span>Assigned Role</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[10px] font-bold uppercase tracking-wider">
                  ADMIN (Organization Owner)
                </span>
              </div>
            </>
          )}

          {/* FLOW 2: JOIN EXISTING ORGANIZATION (Manager or Member Only) */}
          {mode === "join_org" && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Select Organization to Join
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <select
                    required
                    value={selectedOrgId}
                    onChange={(e) => setSelectedOrgId(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    {organizations.length === 0 ? (
                      <option value="">No organizations found</option>
                    ) : (
                      organizations.map((org) => (
                        <option key={org.id} value={org.id}>
                          {org.name} ({org.slug})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {/* Role Selector: Only MANAGER or MEMBER allowed */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-300">
                    Request Role in Organization
                  </label>
                  <span className="text-[10px] text-slate-500">
                    Admins are restricted to creators
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setRole("MEMBER")}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      role === "MEMBER"
                        ? "bg-emerald-500/10 border-emerald-500/50 text-emerald-300 font-semibold"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                    }`}
                  >
                    <div className="font-bold">MEMBER</div>
                    <div className="text-[10px] opacity-75 mt-0.5">General Team Member</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole("MANAGER")}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      role === "MANAGER"
                        ? "bg-amber-500/10 border-amber-500/50 text-amber-300 font-semibold"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                    }`}
                  >
                    <div className="font-bold">MANAGER</div>
                    <div className="text-[10px] opacity-75 mt-0.5">Manager Tier Access</div>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* User Profile Fields for Signup */}
          {mode !== "login" && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Your Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Bruce Wayne"
                  className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}

          {/* Email */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-medium text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 disabled:opacity-50 transition-all cursor-pointer mt-2"
          >
            {isSubmitting ? (
              <span>Authenticating...</span>
            ) : (
              <>
                <span>
                  {mode === "login"
                    ? "Sign In"
                    : mode === "create_org"
                    ? "Create Organization (Admin)"
                    : `Join as ${role}`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Quick Demo Login Preset */}
        {mode === "login" && (
          <div className="pt-2 border-t border-slate-800/80 text-center">
            <button
              type="button"
              onClick={fillQuickAdmin}
              className="text-xs text-indigo-400 hover:text-indigo-300 underline underline-offset-4 cursor-pointer"
            >
              Fill Demo Admin Credentials (admin@chronos.local)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
