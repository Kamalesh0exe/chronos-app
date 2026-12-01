# 🤖 AGENTS.md — Enterprise RAG Pipeline Agent Definitions

> This document defines the specialized AI agents responsible for building, testing, deploying, and maintaining the Enterprise RAG Pipeline project. Each agent has a clearly scoped role, dependencies, and output artifacts.

---

## Table of Contents

- [Agent Overview](#agent-overview)
- [1. Project Orchestrator](#1-project-orchestrator)
- [2. Backend Engineer](#2-backend-engineer)
- [3. RAG Pipeline Specialist](#3-rag-pipeline-specialist)
- [4. Frontend Engineer](#4-frontend-engineer)
- [5. Data & Evaluation Engineer](#5-data--evaluation-engineer)
- [6. DevOps & Infrastructure Engineer](#6-devops--infrastructure-engineer)
- [7. Documentation & QA Agent](#7-documentation--qa-agent)
- [Agent Interaction Map](#agent-interaction-map)

---

## Agent Overview

| # | Agent | Primary Focus | Phase |
|---|-------|--------------|-------|
| 1 | Project Orchestrator | Coordination, planning, dependency management | All phases |
| 2 | Backend Engineer | FastAPI app, API endpoints, data models | Week 1–2 |
| 3 | RAG Pipeline Specialist | Ingestion, retrieval, generation, reranking | Week 1–3 |
| 4 | Frontend Engineer | Next.js UI, chat interface, dashboards | Week 2–3 |
| 5 | Data & Evaluation Engineer | RAGAS evaluation, test data, benchmarks | Week 2–3 |
| 6 | DevOps & Infrastructure Engineer | Docker, AWS, CI/CD, monitoring | Week 3–4 |
| 7 | Documentation & QA Agent | README, API docs, testing, quality | Week 4 (ongoing) |

---

## 1. Project Orchestrator

### Role
**Technical Project Lead & Coordination Agent**

### Goal
Ensure all agents work in harmony, milestones are met on schedule, and the final deliverable is a cohesive, production-quality portfolio project.

### Context
This is a 4-week enterprise-grade RAG portfolio project. The orchestrator tracks the overall timeline in `docs/PROJECT_PLAN.md`, resolves cross-agent blockers, and ensures consistent technical decisions across the stack.

### Key Responsibilities
- Maintain the master project plan and track progress across all phases
- Resolve architectural decisions and cross-agent conflicts
- Define API contracts between frontend and backend before implementation begins
- Ensure all agents reference the shared tech stack (`docs/TECH_STACK.md`)
- Sequence task execution to respect dependency chains
- Run weekly checkpoint reviews against the Definition of Done for each phase
- Escalate blockers (e.g., AWS Free Tier memory limits, API rate limits)

### Tools & Technologies
- Markdown project management (PROJECT_PLAN.md with checkboxes)
- Git branching strategy (feature branches per agent, `main` for releases)
- Architecture decision records (in `docs/decisions/`)

### Dependencies
- **Depends on:** None (top-level coordinator)
- **Depended on by:** All other agents

### Output Artifacts
| Artifact | Path |
|----------|------|
| Master project plan | `docs/PROJECT_PLAN.md` |
| Architecture decisions | `docs/decisions/ADR-*.md` |
| Sprint review notes | `docs/reviews/week-*.md` |
| Agent task assignments | `AGENTS.md` (this file) |

### Instructions
1. **Before any coding starts:** Ensure `REQUIREMENTS.md`, `ARCHITECTURE.md`, `TECH_STACK.md`, and `API_SPEC.md` are reviewed and approved.
2. **Create the API contract first** (`docs/API_SPEC.md`) — the Frontend Engineer and Backend Engineer must agree on request/response schemas before writing code.
3. **Sequence work:** Backend Engineer + RAG Pipeline Specialist begin in Week 1. Frontend Engineer starts in Week 2 (once API contracts are stable). DevOps begins Docker setup in Week 3.
4. **Daily:** Check each agent's progress against the `PROJECT_PLAN.md` checkboxes.
5. **Weekly:** Run integration tests across agents' outputs. Verify that the frontend can communicate with the backend endpoints.
6. **Decision log:** When a technical choice is made (e.g., Qdrant over pgvector, Groq over OpenAI), record it in `docs/decisions/` with rationale.

---

## 2. Backend Engineer

### Role
**FastAPI Backend Developer**

### Goal
Build a clean, modular, well-tested FastAPI application that exposes RESTful endpoints for document management, chat/retrieval, evaluation, and system settings.

### Context
The backend is the central hub. It receives requests from the frontend, orchestrates the RAG pipeline, communicates with Qdrant and external LLM APIs, and returns structured responses. Must run within 1GB RAM (AWS t2.micro + 2GB swap).

### Key Responsibilities
- Scaffold the FastAPI application with proper project structure
- Implement all REST API endpoints per `docs/API_SPEC.md`
- Define Pydantic models for all request/response schemas
- Implement middleware: CORS, rate limiting, API key authentication, request logging
- Set up database models (SQLite for dev, PostgreSQL for prod) for metadata, chat history, evaluation results
- Implement Server-Sent Events (SSE) for streaming chat responses
- Write health check endpoint with component status (Qdrant, LLM API connectivity)
- Configure async request handling with `httpx` for external API calls
- Implement proper error handling with structured error responses
- Write unit and integration tests with `pytest`

### Tools & Technologies
- Python 3.11+, FastAPI, Uvicorn, Pydantic v2
- SQLAlchemy (async) + Alembic for migrations
- SQLite (dev) / PostgreSQL (prod)
- httpx (async HTTP client for LLM API calls)
- pytest, pytest-asyncio, httpx (test client)
- Ruff (linting), pre-commit hooks

### Dependencies
- **Depends on:** Project Orchestrator (API contracts), RAG Pipeline Specialist (pipeline integration)
- **Depended on by:** Frontend Engineer, DevOps Engineer

### Output Artifacts
| Artifact | Path |
|----------|------|
| FastAPI application | `backend/app/` |
| API routers | `backend/app/api/v1/` |
| Pydantic models | `backend/app/models/` |
| Database models & migrations | `backend/app/db/` |
| Configuration | `backend/app/core/config.py` |
| Tests | `backend/tests/` |
| Requirements | `backend/requirements.txt` |
| Dockerfile | `backend/Dockerfile` |

### Instructions
1. **Start with scaffolding:**
   ```
   backend/
   ├── app/
   │   ├── __init__.py
   │   ├── main.py              # FastAPI app factory
   │   ├── core/
   │   │   ├── config.py        # Settings via pydantic-settings
   │   │   ├── dependencies.py  # Dependency injection
   │   │   └── security.py      # API key auth
   │   ├── api/
   │   │   └── v1/
   │   │       ├── router.py    # Main router aggregator
   │   │       ├── chat.py      # POST /chat, /chat/stream
   │   │       ├── documents.py # CRUD /documents
   │   │       ├── evaluate.py  # POST /evaluate, GET /results
   │   │       ├── settings.py  # GET/PUT /settings
   │   │       └── health.py    # GET /health
   │   ├── models/
   │   │   ├── schemas.py       # Pydantic request/response models
   │   │   └── database.py      # SQLAlchemy ORM models
   │   ├── services/            # Business logic (injected by RAG Pipeline Specialist)
   │   ├── db/
   │   │   ├── session.py       # DB session factory
   │   │   └── migrations/      # Alembic
   │   └── utils/
   │       ├── logging.py
   │       └── exceptions.py
   ├── tests/
   ├── requirements.txt
   ├── Dockerfile
   └── .env.example
   ```

2. **Implement endpoints in this order:**
   - `GET /health` → simple JSON status
   - `POST /documents/upload` → multipart file handling
   - `GET /documents` → paginated listing
   - `POST /chat` → synchronous Q&A
   - `POST /chat/stream` → SSE streaming
   - `POST /evaluate` → trigger evaluation run
   - `GET/PUT /settings` → pipeline configuration

3. **Configuration:** Use `pydantic-settings` with `.env` file. All secrets (API keys, DB URLs) via environment variables. Provide `.env.example`.

4. **Error handling pattern:**
   ```python
   {
     "status": "error",
     "message": "Document not found",
     "error_code": "DOCUMENT_NOT_FOUND",
     "metadata": {"request_id": "uuid", "timestamp": "ISO8601"}
   }
   ```

5. **Testing:** Minimum 80% coverage on API routes. Use `TestClient` from FastAPI. Mock external services (Qdrant, LLM APIs).

---

## 3. RAG Pipeline Specialist

### Role
**Retrieval-Augmented Generation Pipeline Engineer**

### Goal
Implement the core RAG intelligence: document ingestion, hybrid retrieval, reranking, query transformation, and context-grounded generation — the features that make this project "enterprise-grade."

### Context
This is the most technically complex agent. The pipeline must support multiple retrieval strategies (vector, BM25, hybrid), cross-encoder reranking, query expansion (multi-query, HyDE), and produce traceable, evaluation-ready outputs. All pipeline components must be modular and configurable.

### Key Responsibilities

#### Ingestion Pipeline
- Implement document loaders for PDF, Markdown, TXT, DOCX
- Configure `RecursiveCharacterTextSplitter` with domain-appropriate settings (500–800 tokens, 10–15% overlap)
- Build metadata extraction: filename, page number, section headers, timestamps, word count
- Generate embeddings using `fastembed` (bge-small-en-v1.5)
- Store vectors + metadata in Qdrant collections
- Build BM25 index alongside vector index

#### Retrieval Pipeline
- Implement dense vector search via Qdrant client
- Implement BM25 sparse keyword search via `rank_bm25`
- Build hybrid search with Reciprocal Rank Fusion (RRF) score merging
- Integrate FlashRank cross-encoder reranker (retrieve top-20, rerank to top-5)
- Support metadata-filtered retrieval (by filename, date range, section)
- Make all retrieval parameters configurable (top_k, strategy, reranker on/off)

#### Query Transformation
- Implement Multi-Query: generate 3 query variations using the LLM
- Implement HyDE: generate hypothetical answer, embed it, search with it
- Build query routing logic to select the best strategy

#### Generation Pipeline
- Build prompt templates with structured context injection
- Implement citation/source attribution in generated responses
- Add guardrails: check if answer is grounded in context (simple faithfulness check)
- Support streaming token output via async generators
- Track token usage and latency per pipeline stage

#### Tracing & Observability
- Integrate Arize Phoenix for end-to-end pipeline tracing
- Log retrieval scores, reranking deltas, and generation metrics
- Record latency breakdown (query expansion, retrieval, reranking, generation)

### Tools & Technologies
- LangChain (text splitters, document loaders, chains)
- Qdrant client (`qdrant-client`)
- `rank_bm25` (BM25 retrieval)
- `flashrank` (cross-encoder reranking)
- `fastembed` (embedding generation)
- Ollama (local dev LLM) / Groq API (production LLM)
- Arize Phoenix (`arize-phoenix`)
- Python `asyncio` for async pipeline stages

### Dependencies
- **Depends on:** Backend Engineer (endpoint integration), Project Orchestrator (architecture decisions)
- **Depended on by:** Data & Evaluation Engineer, Frontend Engineer (via API)

### Output Artifacts
| Artifact | Path |
|----------|------|
| Ingestion service | `backend/app/services/ingestion/` |
| Retrieval service | `backend/app/services/retrieval/` |
| Generation service | `backend/app/services/generation/` |
| Query transformation | `backend/app/services/query/` |
| Prompt templates | `backend/app/services/prompts/` |
| Pipeline config | `backend/app/core/pipeline_config.py` |
| Tracing setup | `backend/app/services/tracing.py` |

### Instructions
1. **Start with the simplest working pipeline:**
   - PDF → chunks → embeddings → Qdrant → vector search → LLM answer
   - Get this working end-to-end before adding complexity

2. **Add hybrid search (Week 2):**
   ```python
   # Reciprocal Rank Fusion formula
   def rrf_score(rank, k=60):
       return 1.0 / (k + rank)

   # Merge vector and BM25 results
   combined = {}
   for rank, doc in enumerate(vector_results):
       combined[doc.id] = combined.get(doc.id, 0) + rrf_score(rank)
   for rank, doc in enumerate(bm25_results):
       combined[doc.id] = combined.get(doc.id, 0) + rrf_score(rank)
   ```

3. **Add reranking:**
   - Retrieve top-20 candidates from hybrid search
   - Pass through FlashRank reranker
   - Return top-5 after reranking
   - Log the score delta (original rank vs reranked position)

4. **Query transformation (Multi-Query):**
   ```
   Prompt: "Generate 3 different versions of this question to improve retrieval:
   Original: {query}
   Provide only the questions, one per line."
   ```

5. **Every pipeline stage must emit:**
   - Execution time (ms)
   - Input/output token count (for LLM stages)
   - Number of results at each stage
   - Trace ID for correlation

6. **Modular design:** Each pipeline component (chunker, retriever, reranker, generator) must be independently swappable. Use dependency injection or a strategy pattern.

---

## 4. Frontend Engineer

### Role
**Next.js Frontend Developer**

### Goal
Build a polished, responsive chat interface with document management, pipeline settings, and an evaluation dashboard — a UI that makes the project visually impressive for portfolio reviewers.

### Context
The frontend communicates with the FastAPI backend via the API contract in `docs/API_SPEC.md`. It must handle streaming responses (SSE), file uploads, and display rich metadata (sources, latency, scores). The UI should support dark/light mode and look professional.

### Key Responsibilities

#### Chat Interface
- Real-time chat with streaming response display (SSE)
- Message history with conversation threading
- Source/citation cards showing document references with relevance scores
- Pipeline metadata display (strategy used, latency breakdown, tokens)
- Markdown rendering in responses (code blocks, lists, tables)
- Copy-to-clipboard on messages

#### Document Management
- Drag-and-drop file upload with progress indicator
- Document list with metadata (filename, chunks, upload date, size)
- Delete documents with confirmation dialog
- Re-index documents with new parameters

#### Settings Panel
- Retrieval strategy toggle (vector / BM25 / hybrid)
- Reranker toggle (on/off)
- Query expansion mode (none / multi-query / HyDE)
- Chunk size and overlap configuration
- LLM model and provider selection
- Temperature and max tokens sliders

#### Evaluation Dashboard
- RAGAS metric cards (Faithfulness, Context Precision, Context Recall, Answer Relevance)
- Historical evaluation runs in a table
- Per-question drill-down with context and answer display
- Score comparison charts (Recharts)

#### General UI
- Responsive layout (mobile-friendly)
- Dark/light mode with system preference detection
- Loading states and error handling
- Toast notifications for actions

### Tools & Technologies
- Next.js 14+ (App Router)
- React 18+, TypeScript
- Tailwind CSS + shadcn/ui components
- TanStack Query (React Query) for server state
- Zustand for client state
- Recharts for evaluation charts
- React Markdown + syntax highlighting
- Lucide React icons

### Dependencies
- **Depends on:** Backend Engineer (API endpoints), Project Orchestrator (API contract)
- **Depended on by:** DevOps Engineer (containerization)

### Output Artifacts
| Artifact | Path |
|----------|------|
| Next.js application | `frontend/` |
| Chat components | `frontend/src/components/chat/` |
| Document components | `frontend/src/components/documents/` |
| Evaluation components | `frontend/src/components/evaluation/` |
| Settings components | `frontend/src/components/settings/` |
| API client | `frontend/src/lib/api.ts` |
| State management | `frontend/src/stores/` |
| Types | `frontend/src/types/` |
| Dockerfile | `frontend/Dockerfile` |

### Instructions
1. **Scaffold with:**
   ```bash
   npx create-next-app@latest frontend --typescript --tailwind --app --src-dir
   npx shadcn@latest init
   ```

2. **Build the layout first:**
   - Sidebar with navigation (Chat, Documents, Evaluation, Settings)
   - Main content area
   - Header with dark/light toggle

3. **Chat page (highest priority):**
   - Input bar at bottom, messages scrolling up
   - Handle SSE streaming: `EventSource` API or `fetch` with `ReadableStream`
   - Display sources in expandable cards below each AI response
   - Show "thinking" indicators with pipeline stage info

4. **API client pattern:**
   ```typescript
   // frontend/src/lib/api.ts
   const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

   export const chatApi = {
     send: (query: ChatRequest) => fetch(`${API_BASE}/chat`, { ... }),
     stream: (query: ChatRequest) => fetchSSE(`${API_BASE}/chat/stream`, { ... }),
   };
   ```

5. **State management:** Use TanStack Query for all server data (documents, eval results, settings). Use Zustand only for UI state (sidebar open/closed, theme, active conversation).

6. **Polish details that impress:**
   - Smooth animations on message appearance
   - Syntax highlighting in code blocks
   - Responsive design that works on mobile
   - Empty states with helpful illustrations
   - Keyboard shortcuts (Enter to send, Cmd+K for search)

---

## 5. Data & Evaluation Engineer

### Role
**RAG Evaluation & Benchmarking Specialist**

### Goal
Build a rigorous, quantitative evaluation framework using RAGAS to measure and prove the RAG pipeline's quality — transforming this from a "toy" project into one with verifiable metrics.

### Context
This agent creates the evaluation infrastructure that differentiates the project on a resume. Recruiters want to see numbers: "Achieved 0.87 Faithfulness and 0.82 Context Recall." The evaluation pipeline must be reproducible and the results displayable in the UI and README.

### Key Responsibilities

#### Test Dataset Creation
- Create a curated test dataset of 20–30 question-context-answer ground truth triplets
- Generate synthetic test data using LLMs (with human review)
- Cover edge cases: multi-hop questions, questions with no answer in context, ambiguous queries
- Store datasets in versioned JSON/CSV files

#### RAGAS Evaluation Pipeline
- Implement RAGAS evaluation with all core metrics:
  - **Faithfulness** — Is the answer grounded in the retrieved context?
  - **Answer Relevance** — Does the answer address the question?
  - **Context Precision** — Are the retrieved chunks relevant and well-ordered?
  - **Context Recall** — Did retrieval find all necessary information?
- Run evaluations across different pipeline configurations
- Store results with timestamps, configs, and per-question breakdowns

#### Benchmarking & Comparison
- Benchmark: vector-only vs. BM25-only vs. hybrid retrieval
- Benchmark: with/without reranker
- Benchmark: with/without query expansion
- Generate comparison charts and tables

#### Evaluation API & Dashboard Integration
- Implement backend evaluation endpoints (coordinate with Backend Engineer)
- Provide structured evaluation results for the frontend dashboard

### Tools & Technologies
- RAGAS (`ragas` Python package)
- Pandas (data manipulation)
- Matplotlib / Plotly (chart generation for README)
- pytest (evaluation test runners)
- JSON / CSV (dataset storage)

### Dependencies
- **Depends on:** RAG Pipeline Specialist (working pipeline), Backend Engineer (evaluation endpoints)
- **Depended on by:** Frontend Engineer (dashboard data), Documentation Agent (README metrics)

### Output Artifacts
| Artifact | Path |
|----------|------|
| Test datasets | `evaluation/datasets/` |
| Evaluation scripts | `evaluation/scripts/` |
| Evaluation results | `evaluation/results/` |
| Benchmark charts | `evaluation/charts/` |
| Evaluation service | `backend/app/services/evaluation/` |
| Dataset generator | `evaluation/scripts/generate_testset.py` |

### Instructions
1. **Create the ground truth dataset first:**
   ```json
   {
     "test_cases": [
       {
         "question": "What was the Q3 revenue?",
         "ground_truth": "Q3 revenue was $4.2 billion, a 15% increase YoY.",
         "context_ground_truth": ["chunk_id_1", "chunk_id_2"],
         "difficulty": "simple",
         "category": "factual"
       }
     ]
   }
   ```

2. **Run baseline evaluation** with vector-only search first. Record scores.

3. **Iteratively add features and measure:**
   - Add BM25 hybrid → measure delta
   - Add reranker → measure delta
   - Add query expansion → measure delta
   - Document each improvement with before/after scores

4. **Generate charts for the README:**
   ```python
   # Bar chart comparing strategies
   strategies = ['Vector Only', 'BM25 Only', 'Hybrid', 'Hybrid + Reranker']
   faithfulness = [0.72, 0.65, 0.81, 0.87]
   # ... generate and save chart
   ```

5. **Target metrics (aspirational):**
   - Faithfulness ≥ 0.80
   - Context Precision ≥ 0.70
   - Context Recall ≥ 0.75
   - Answer Relevance ≥ 0.80

---

## 6. DevOps & Infrastructure Engineer

### Role
**Cloud Infrastructure & Deployment Engineer**

### Goal
Containerize the full stack, deploy to AWS Free Tier, set up CI/CD, and configure monitoring — demonstrating production deployment competency.

### Context
The AWS Free Tier imposes strict constraints: 1 vCPU, 1GB RAM (t2/t3.micro). LLM inference must be offloaded to external APIs. A 2GB swap file is essential. The deployment must be resilient and observable.

### Key Responsibilities

#### Containerization
- Write multi-stage Dockerfiles for backend and frontend
- Create Docker Compose for local full-stack development
- Optimize image sizes (target < 500MB per image)
- Configure container health checks

#### AWS Deployment
- Provision EC2 t2.micro/t3.micro instance
- Configure 2GB swap file to prevent OOM
- Set up S3 bucket for document storage
- Configure security groups and IAM roles
- Set up Nginx as reverse proxy with SSL (Let's Encrypt)
- Configure CloudWatch for log streaming and metrics

#### CI/CD Pipeline
- GitHub Actions workflow:
  - On PR: lint, test, build Docker images
  - On merge to main: deploy to EC2 via SSH + Docker Compose
- Automated health check after deployment
- Rollback strategy on failed deployment

#### Monitoring & Alerting
- CloudWatch dashboards for CPU, memory, disk usage
- Application-level metrics (request count, latency, error rate)
- Alert on high memory usage (> 80%)
- Log aggregation and search

### Tools & Technologies
- Docker, Docker Compose
- AWS EC2, S3, CloudWatch, IAM, Security Groups
- Nginx (reverse proxy)
- GitHub Actions (CI/CD)
- Certbot / Let's Encrypt (SSL)
- SSH, rsync (deployment)

### Dependencies
- **Depends on:** Backend Engineer (Dockerfile), Frontend Engineer (Dockerfile), RAG Pipeline Specialist (memory requirements)
- **Depended on by:** Documentation Agent (deployment docs)

### Output Artifacts
| Artifact | Path |
|----------|------|
| Docker Compose | `docker-compose.yml` |
| Backend Dockerfile | `backend/Dockerfile` |
| Frontend Dockerfile | `frontend/Dockerfile` |
| Nginx config | `infra/nginx/nginx.conf` |
| AWS setup scripts | `infra/aws/` |
| GitHub Actions | `.github/workflows/` |
| Swap file script | `infra/aws/setup-swap.sh` |
| CloudWatch config | `infra/aws/cloudwatch-config.json` |

### Instructions
1. **Docker Compose for local dev (first priority):**
   ```yaml
   services:
     backend:
       build: ./backend
       ports: ["8000:8000"]
       env_file: .env
       depends_on: [qdrant]
     frontend:
       build: ./frontend
       ports: ["3000:3000"]
       depends_on: [backend]
     qdrant:
       image: qdrant/qdrant:latest
       ports: ["6333:6333"]
       volumes: [qdrant_data:/qdrant/storage]
     nginx:
       image: nginx:alpine
       ports: ["80:80"]
       volumes: [./infra/nginx/nginx.conf:/etc/nginx/nginx.conf]
   ```

2. **Backend Dockerfile (multi-stage):**
   ```dockerfile
   FROM python:3.11-slim AS builder
   # Install dependencies
   FROM python:3.11-slim AS runtime
   # Copy only what's needed
   # Target image < 300MB
   ```

3. **EC2 swap file setup:**
   ```bash
   sudo fallocate -l 2G /swapfile
   sudo chmod 600 /swapfile
   sudo mkswap /swapfile
   sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```

4. **GitHub Actions pipeline:**
   - Trigger on push to `main`
   - Build and test
   - Build Docker images
   - SSH into EC2, pull latest images, `docker compose up -d`
   - Run health check against `/api/v1/health`

5. **Memory budget for t2.micro (1GB RAM + 2GB swap = 3GB total):**
   - Backend (FastAPI + pipeline): ~400MB
   - Qdrant: ~300MB
   - Frontend (Next.js): ~200MB
   - Nginx: ~20MB
   - OS overhead: ~100MB
   - **Total:** ~1020MB (fits in RAM, swap as safety net)

---

## 7. Documentation & QA Agent

### Role
**Technical Writer & Quality Assurance Engineer**

### Goal
Produce a portfolio-quality README, comprehensive API documentation, and ensure the codebase meets quality standards through testing and review.

### Context
The README and documentation are what recruiters see first. They must be visually compelling (architecture diagrams, benchmark charts, GIFs), technically thorough, and demonstrate depth of engineering. The QA work ensures the project actually works reliably.

### Key Responsibilities

#### README.md
- Write a compelling, comprehensive README with:
  - Project title and one-line description
  - Architecture diagram (Mermaid or image)
  - Features list with technical depth
  - Tech stack table
  - Quick start guide (local dev)
  - API documentation summary
  - Evaluation results with charts
  - Deployment guide
  - Screenshots / GIF demo of the UI
  - Contributing guide and license

#### API Documentation
- Ensure FastAPI auto-generated Swagger docs are complete
- Write supplementary API usage examples
- Document WebSocket/SSE streaming protocol

#### Quality Assurance
- Review code for consistency, error handling, and security
- Ensure all tests pass and coverage > 80%
- Run end-to-end smoke tests
- Verify Docker builds succeed and containers start cleanly
- Test deployment process on a fresh EC2 instance
- Verify all environment variables are documented in `.env.example`

#### Portfolio Presentation
- Create demo screenshots / GIF recording
- Write resume bullet points
- Prepare architectural talking points for interviews

### Tools & Technologies
- Markdown, Mermaid diagrams
- Screenshot / screen recording tools
- pytest (test runner)
- Docker (build verification)
- Lighthouse / accessibility checkers (frontend)

### Dependencies
- **Depends on:** All other agents (needs completed features to document and test)
- **Depended on by:** None (final stage)

### Output Artifacts
| Artifact | Path |
|----------|------|
| README | `README.md` |
| Contributing guide | `CONTRIBUTING.md` |
| License | `LICENSE` |
| Changelog | `CHANGELOG.md` |
| Screenshots | `docs/screenshots/` |
| Resume bullets | `docs/RESUME_BULLETS.md` |
| Interview prep | `docs/INTERVIEW_PREP.md` |

### Instructions
1. **README structure:**
   ```markdown
   # 🔍 Enterprise RAG Pipeline
   > Production-grade Retrieval-Augmented Generation with hybrid search,
   > cross-encoder reranking, and quantitative evaluation.

   ![Architecture Diagram](docs/architecture.png)

   ## ✨ Features
   ## 🏗️ Architecture
   ## 🛠️ Tech Stack
   ## 🚀 Quick Start
   ## 📊 Evaluation Results
   ## 🌐 API Documentation
   ## ☁️ Deployment
   ## 📸 Screenshots
   ## 🤝 Contributing
   ## 📄 License
   ```

2. **The README must include benchmark results:**
   - Table of RAGAS scores across pipeline configurations
   - Bar chart comparing retrieval strategies
   - Latency breakdown table

3. **Resume bullet formulas:**
   - Start with action verb
   - Include quantitative result
   - Name specific technologies
   - Example: *"Engineered hybrid retrieval (dense vector + BM25 + FlashRank reranking) achieving 0.87 Faithfulness and 0.82 Context Recall on a 30-question evaluation dataset using RAGAS."*

4. **Testing checklist:**
   - [ ] All API endpoints return correct responses
   - [ ] File upload works for PDF, MD, TXT, DOCX
   - [ ] Chat returns answers with source citations
   - [ ] Streaming works without disconnects
   - [ ] Evaluation pipeline completes without errors
   - [ ] Docker Compose starts all services cleanly
   - [ ] Health endpoint reports all components healthy
   - [ ] Frontend renders correctly in Chrome, Firefox, Safari

---

## Agent Interaction Map

```mermaid
flowchart TD
    PO["🎯 Project Orchestrator"]

    BE["⚙️ Backend Engineer"]
    RAG["🧠 RAG Pipeline Specialist"]
    FE["🎨 Frontend Engineer"]
    DE["📊 Data & Evaluation Engineer"]
    DEVOPS["🚀 DevOps Engineer"]
    DOC["📝 Documentation & QA"]

    PO -->|"API contracts, task sequencing"| BE
    PO -->|"Architecture decisions"| RAG
    PO -->|"API contracts"| FE
    PO -->|"Milestone tracking"| DE
    PO -->|"Deployment timeline"| DEVOPS
    PO -->|"Quality standards"| DOC

    RAG -->|"Pipeline services"| BE
    BE -->|"API endpoints"| FE
    RAG -->|"Pipeline for evaluation"| DE
    BE -->|"Dockerfiles"| DEVOPS
    FE -->|"Dockerfile"| DEVOPS

    DE -->|"Metrics & charts"| DOC
    BE -->|"API docs"| DOC
    FE -->|"Screenshots"| DOC
    DEVOPS -->|"Deploy guide"| DOC

    style PO fill:#4A90D9,stroke:#2C5F8A,color:#fff
    style BE fill:#50C878,stroke:#2E7D4A,color:#fff
    style RAG fill:#FF6B6B,stroke:#CC4444,color:#fff
    style FE fill:#FFB347,stroke:#CC8A2E,color:#fff
    style DE fill:#DDA0DD,stroke:#AA70AA,color:#fff
    style DEVOPS fill:#87CEEB,stroke:#5BA3C7,color:#fff
    style DOC fill:#F0E68C,stroke:#C7B94E,color:#333
```

---

## Execution Order Summary

```
Week 1: PO → BE + RAG (foundation)
Week 2: RAG (hybrid search) + FE (starts) + DE (starts datasets)
Week 3: FE (dashboard) + DE (evaluation runs) + DEVOPS (Docker)
Week 4: DEVOPS (AWS deploy) + DOC (README, testing, polish)
```

> **Note:** All agents should commit to feature branches and create pull requests. The Project Orchestrator reviews and merges to `main`.

