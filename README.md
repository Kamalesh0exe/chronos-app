# Chronos AI — Enterprise Cognitive RAG Pipeline

> **Chronos AI** is a production-grade Cognitive Document Intelligence & Retrieval-Augmented Generation (RAG) platform. It features multi-tenant organization isolation, hierarchical Role-Based Access Control (RBAC), hybrid search with Reciprocal Rank Fusion (RRF), cross-encoder neural reranking (FlashRank), and streaming conversational interfaces.

---

## Table of Contents
- [Overview](#overview)
- [Key Features](#key-features)
- [Architecture & Multi-Tenancy](#architecture--multi-tenancy)
- [Memory & Hosting Considerations](#memory--hosting-considerations)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [API Reference](#api-reference)
- [Role-Based Access Control (RBAC)](#role-based-access-control-rbac)

---

## Overview

Chronos AI delivers hallucination-resistant, strictly grounded responses derived exclusively from verified uploaded documents. It features strict guardrails to prevent leaking raw internal filenames or out-of-boundary information, ensuring enterprise-grade data privacy and compliance.

---

## Memory & Hosting Considerations

If you plan to deploy on a lightweight server (like an AWS Free Tier `t2.micro` or `t3.micro` with 1GB RAM):

- **Running MongoDB locally in Docker**: Uses approximately **~250MB–400MB** of RAM. In `docker-compose.yml`, WiredTiger cache is capped with `--wiredTigerCacheSizeGB 0.25` to prevent out-of-memory (OOM) spikes.
- **The best solution for lightweight servers**: Use **MongoDB Atlas Free Tier (M0 Sandbox)**:
  - **512 MB free cloud storage forever**.
  - **Zero local RAM usage on your host machine**.
  - Provides a managed connection string:
    ```env
    MONGODB_URL="mongodb+srv://<username>:<password>@cluster0.mongodb.net/aetheris_rag?retryWrites=true&w=majority"
    ```
- **Pure Local Offline Development**:
  - We include `mongo:6.0` directly in `docker-compose.yml` mapped to port `27017:27017` with dedicated persistent volume storage.

For detailed pre-deployment checklists, swap file allocation (2GB swap recommended on 1GB RAM instances), and reverse proxy configurations, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Architecture & Multi-Tenancy

```
Organization (e.g., "Default Workspace", "Cyberdyne Systems")
 ├── Users (JWT Bearer Auth & Bcrypt Hashed Passwords)
 │    ├── ADMIN    (Level 3: Full control, sees ADMIN, MANAGER, MEMBER documents)
 │    ├── MANAGER  (Level 2: Management control, sees MANAGER, MEMBER documents)
 │    └── MEMBER   (Level 1: General team member, sees MEMBER documents only)
 │
 ├── MongoDB Collections
 │    ├── organizations  (id, name, slug)
 │    ├── users          (id, email, hashed_password, role, organization_id)
 │    ├── documents      (id, filename, organization_id, access_level, chunk_count)
 │    └── chat_history   (id, conversation_id, organization_id, user_id, role, content)
 │
 └── Vector Store (Qdrant) & In-Memory Keyword Search (BM25)
      └── Multi-Tenant Payload Filtering on { organization_id, access_level }
```

---

## Key Features

1. **Hybrid Retrieval with Reciprocal Rank Fusion (RRF)**:
   - Dense vector embeddings via FastEmbed (`bge-small-en-v1.5`, 384 dimensions) stored in Qdrant.
   - Sparse keyword search using BM25 (`rank_bm25`).
   - Merged with Reciprocal Rank Fusion ($k=60$).
2. **Cross-Encoder Neural Reranking**:
   - High-precision reranking using FlashRank (`ms-marco-TinyBERT-L-2-v2`) scoring top candidate chunks down to top-5.
3. **Conversational Query Condensation**:
   - Resolves follow-up pronouns and coreferences using recent chat history.
4. **Hard Multi-Tenancy & RBAC**:
   - Strict organization isolation.
   - Vector and keyword queries are pre-filtered at the database level by `organization_id` and permitted `access_level`.
5. **Strict Grounding & Zero Internal Leaks**:
   - System prompts and greetings are sanitized to never recite internal filenames.
6. **Server-Sent Events (SSE) Streaming**:
   - Low-latency real-time token delivery with pipeline stage metadata and latency breakdown.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend** | FastAPI, Uvicorn, Pydantic v2, Python 3.11+ |
| **Database** | MongoDB (Motor async driver), Qdrant Vector DB |
| **RAG Pipeline** | FastEmbed, BM25, FlashRank, Google Gemini (`gemini-2.0-flash-lite`) |
| **Frontend** | Next.js 15 (App Router), React 18, TypeScript, Tailwind CSS, Lucide Icons |
| **Containerization** | Docker, Docker Compose |

---

## Getting Started

### 1. Start Local Infrastructure

Run MongoDB and Qdrant via Docker Compose:

```bash
docker compose up -d
```

Verify services:
- **MongoDB**: `localhost:27017`
- **Qdrant**: `http://localhost:6333`

### 2. Configure Backend

Navigate to `backend/` and configure environment variables in `.env`:

```env
PROJECT_NAME="Enterprise RAG Pipeline"
ENVIRONMENT="development"

# Qdrant
QDRANT_HOST="http://localhost:6333"
QDRANT_COLLECTION="documents"

# MongoDB (Local Docker or MongoDB Atlas M0)
MONGODB_URL="mongodb://localhost:27017"
MONGODB_DB_NAME="aetheris_rag"

# Authentication & JWT
JWT_SECRET_KEY="your-super-secret-jwt-key"
JWT_ALGORITHM="HS256"
ACCESS_TOKEN_EXPIRE_MINUTES=10080

# LLM Provider
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-2.0-flash-lite"
```

Activate virtualenv and start the backend:

```bash
source backend/venv/bin/activate
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

### 3. Start Frontend

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## API Reference

### Authentication
- `POST /api/v1/auth/signup` — Register new user and organization
- `POST /api/v1/auth/login` — Authenticate and receive JWT access token
- `GET /api/v1/auth/me` — Retrieve authenticated user profile
- `GET /api/v1/auth/members` — List members in user's organization
- `POST /api/v1/auth/members` — Add member to organization (Admin/Manager only)

### Document Management
- `POST /api/v1/documents/upload` — Upload and index document with access level tag (`MEMBER`, `MANAGER`, `ADMIN`)
- `GET /api/v1/documents` — List documents visible to current user's role and organization
- `DELETE /api/v1/documents/{document_id}` — Purge document from MongoDB, Qdrant, and BM25

### Cognitive Chat & RAG
- `POST /api/v1/chat` — Synchronous grounded question-answering
- `POST /api/v1/chat/stream` — Real-time Server-Sent Events (SSE) streaming chat

---

## Role-Based Access Control (RBAC) & Organization Ownership

### Organization Registration Rules
1. **Creating a New Organization (`create_org`)**:
   - The user who creates a new organization workspace is **strictly assigned the `ADMIN` role**.
   - Admins hold full ownership over their workspace, members, and all document classification tiers.
   - Duplicate organization names/slugs are rejected.
2. **Joining an Existing Organization (`join_org`)**:
   - Users signing up to join an existing organization can **ONLY join as `MANAGER` or `MEMBER`**.
   - Self-registering as `ADMIN` into an existing organization is strictly forbidden (HTTP 403) to prevent unauthorized privilege escalation.
   - Users select the organization from the active workspace catalog.

| User Role | Registration Flow | Permitted Access Levels | Description |
|---|---|---|---|
| **ADMIN** | Only via "Create Organization" | `ADMIN`, `MANAGER`, `MEMBER` | Full control: upload, view, manage members, and retrieve all organization documents. |
| **MANAGER** | Via "Join Organization" | `MANAGER`, `MEMBER` | Management tier: access to general and manager documents. |
| **MEMBER** | Via "Join Organization" | `MEMBER` | Team member tier: access to general workspace documents only. |

Documents uploaded at higher classification tiers are completely invisible and un-retrievable to lower roles, maintaining strict zero-trust data segregation.
