import axios from "axios";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1";

export const api = axios.create({
  baseURL: API_BASE,
});

// Interceptor to attach Authorization Bearer token to all requests
api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token =
      localStorage.getItem("chronos_auth_token") ||
      localStorage.getItem("aetheris_auth_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Interceptor to clear expired/invalid tokens on 401 and retry once in default workspace mode
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (
      typeof window !== "undefined" &&
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/auth/login") &&
      !originalRequest.url?.includes("/auth/signup")
    ) {
      originalRequest._retry = true;
      localStorage.removeItem("chronos_auth_token");
      localStorage.removeItem("chronos_auth_user");
      localStorage.removeItem("aetheris_auth_token");
      localStorage.removeItem("aetheris_auth_user");
      window.dispatchEvent(new Event("chronos:auth-expired"));

      if (originalRequest.headers) {
        delete originalRequest.headers.Authorization;
      }
      return api.request(originalRequest);
    }
    return Promise.reject(error);
  }
);

export type UserRole = "ADMIN" | "MANAGER" | "MEMBER";
export type AccessLevel = "MEMBER" | "MANAGER" | "ADMIN";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  organization_id: string;
  organization_name?: string;
  created_at?: string;
}

export interface OrganizationResponse {
  id: string;
  name: string;
  slug: string;
  created_at?: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: UserProfile;
}

export interface SourceCitation {
  chunk_id: string;
  document_name: string;
  score: number;
  content_preview: string;
  metadata: Record<string, any>;
}

export interface LatencyBreakdown {
  retrieval_ms: number;
  rerank_ms: number;
  generation_ms: number;
  total_ms: number;
}

export interface ConversationItem {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface ChatMessageItem {
  id?: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceCitation[];
  latency?: LatencyBreakdown;
  created_at?: string;
}

export interface ConversationDetail {
  conversation: ConversationItem;
  messages: ChatMessageItem[];
}

export interface ChunkHighlight {
  chunk_id: string;
  chunk_index: number;
  text: string;
  score?: number | null;
  is_target?: boolean;
}

export interface DocumentPreviewResponse {
  document_id: string;
  filename: string;
  access_level: AccessLevel;
  size_bytes: number;
  chunk_count: number;
  current_page: number;
  total_pages: number;
  page_text: string;
  highlight_chunk_id?: string | null;
  highlight_text?: string | null;
  chunks_on_page: ChunkHighlight[];
}

export interface ChatResponse {
  answer: string;
  conversation_id: string;
  sources: SourceCitation[];
  latency: LatencyBreakdown;
}

export interface DocumentItem {
  id: string;
  filename: string;
  size_bytes: number;
  chunk_count: number;
  organization_id?: string;
  access_level: AccessLevel;
  uploaded_by?: string;
  uploaded_at: string;
}

export const authApi = {
  getOrganizations: () => api.get<OrganizationResponse[]>("/auth/organizations"),

  signup: (params: {
    email: string;
    password: string;
    full_name: string;
    signup_mode: "create_org" | "join_org";
    organization_name?: string;
    organization_id?: string;
    role?: UserRole;
  }) =>
    api.post<TokenResponse>("/auth/signup", params),

  login: (email: string, password: string) =>
    api.post<TokenResponse>("/auth/login", {
      email,
      password,
    }),

  getMe: () => api.get<UserProfile>("/auth/me"),

  getMembers: () => api.get<UserProfile[]>("/auth/members"),

  addMember: (email: string, password: string, full_name: string, role: UserRole) =>
    api.post<UserProfile>("/auth/members", {
      email,
      password,
      full_name,
      role,
    }),
};

export const chatApi = {
  sendMessage: (
    query: string,
    strategy: string = "hybrid",
    useReranker: boolean = true,
    conversationId?: string,
    documentId?: string
  ) =>
    api.post<ChatResponse>("/chat/", {
      query,
      conversation_id: conversationId,
      ...(documentId && documentId !== "all" ? { document_id: documentId } : {}),
      retrieval_strategy: strategy,
      use_reranker: useReranker,
    }),

  streamMessage: async (
    query: string,
    strategy: string = "hybrid",
    useReranker: boolean = true,
    conversationId?: string,
    callbacks: {
      onMetadata?: (data: { conversation_id?: string; sources: SourceCitation[]; latency: Partial<LatencyBreakdown> }) => void;
      onToken?: (token: string) => void;
      onDone?: (data: { latency?: LatencyBreakdown }) => void;
      onError?: (err: any) => void;
    } = {},
    documentId?: string
  ) => {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("chronos_auth_token") || localStorage.getItem("aetheris_auth_token")
        : null;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE}/chat/stream`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        query,
        conversation_id: conversationId,
        ...(documentId && documentId !== "all" ? { document_id: documentId } : {}),
        retrieval_strategy: strategy,
        use_reranker: useReranker,
      }),
    });

    if (!res.ok) {
      throw new Error(`Server returned error ${res.status}: ${res.statusText}`);
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error("No readable stream in response");

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() || "";

      for (const block of blocks) {
        if (!block.trim()) continue;
        const eventMatch = block.match(/event:\s*([a-zA-Z0-9_-]+)/);
        const dataPrefix = "data:";
        const dataIndex = block.indexOf(dataPrefix);

        if (eventMatch && dataIndex !== -1) {
          const eventType = eventMatch[1];
          const dataStr = block.slice(dataIndex + dataPrefix.length).trim();
          try {
            const data = JSON.parse(dataStr);
            if (eventType === "metadata") {
              callbacks.onMetadata?.(data);
            } else if (eventType === "token") {
              callbacks.onToken?.(data.token);
            } else if (eventType === "done") {
              callbacks.onDone?.(data);
            }
          } catch (e) {
            console.error("Failed to parse SSE event data:", e, dataStr);
          }
        }
      }
    }
  },

  listConversations: () => api.get<ConversationItem[]>("/chat/conversations"),
  getConversation: (id: string) => api.get<ConversationDetail>(`/chat/conversations/${id}`),
  deleteConversation: (id: string) => api.delete(`/chat/conversations/${id}`),
  renameConversation: (id: string, title: string) => api.patch(`/chat/conversations/${id}`, { title }),
};

export const documentApi = {
  list: () => api.get<DocumentItem[]>("/documents/"),
  upload: (file: File, access_level: AccessLevel = "MEMBER") => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("access_level", access_level);
    return api.post("/documents/upload", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
  },
  delete: (id: string) => api.delete(`/documents/${id}`),
  getPreview: (documentId: string, chunkId?: string, pageNumber?: number) =>
    api.get<DocumentPreviewResponse>(`/documents/${documentId}/preview`, {
      params: {
        ...(chunkId ? { chunk_id: chunkId } : {}),
        ...(pageNumber ? { page_number: pageNumber } : {}),
      },
    }),
};

export const healthApi = {
  check: () => api.get("/health"),
};
