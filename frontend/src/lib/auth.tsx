"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { authApi, UserProfile, UserRole } from "./api";

export interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  signupMode: "create_org" | "join_org";
  orgName?: string;
  orgId?: string;
  role?: UserRole;
}

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (params: SignUpParams) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = "chronos_auth_token";
const USER_KEY = "chronos_auth_user";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    // Restore session from localStorage on mount (supporting legacy key fallback)
    const savedToken = localStorage.getItem(TOKEN_KEY) || localStorage.getItem("aetheris_auth_token");
    const savedUser = localStorage.getItem(USER_KEY) || localStorage.getItem("aetheris_auth_user");

    if (savedToken && savedUser) {
      try {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
      }
    }
    setIsLoading(false);

    const handleAuthExpired = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener("chronos:auth-expired", handleAuthExpired);
    return () => window.removeEventListener("chronos:auth-expired", handleAuthExpired);
  }, []);

  const login = async (email: string, password: string) => {
    const res = await authApi.login(email, password);
    const { access_token, user: profile } = res.data;
    setToken(access_token);
    setUser(profile);
    localStorage.setItem(TOKEN_KEY, access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(profile));
  };

  const signup = async (params: SignUpParams) => {
    const res = await authApi.signup({
      email: params.email,
      password: params.password,
      full_name: params.fullName,
      signup_mode: params.signupMode,
      organization_name: params.orgName,
      organization_id: params.orgId,
      role: params.role,
    });
    const { access_token, user: profile } = res.data;
    setToken(access_token);
    setUser(profile);
    localStorage.setItem(TOKEN_KEY, access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(profile));
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  };

  const refreshUser = async () => {
    try {
      const res = await authApi.getMe();
      setUser(res.data);
      localStorage.setItem(USER_KEY, JSON.stringify(res.data));
    } catch {
      logout();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        signup,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}
