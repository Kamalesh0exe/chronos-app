# 📋 Requirements Specification — Enterprise RAG Pipeline

> **Version:** 1.0
> **Last Updated:** 2026-11-06
> **Status:** Draft

---

## Table of Contents

- [1. Project Overview](#1-project-overview)
- [2. Functional Requirements](#2-functional-requirements)
- [3. Non-Functional Requirements](#3-non-functional-requirements)
- [4. System Constraints](#4-system-constraints)
- [5. User Stories](#5-user-stories)
- [6. Acceptance Criteria](#6-acceptance-criteria)

---

## 1. Project Overview

### 1.1 Vision
Build a **production-quality, enterprise-grade Retrieval-Augmented Generation (RAG) pipeline** that demonstrates mastery of modern AI engineering patterns — not a toy tutorial, but a system that handles real-world challenges: hallucination mitigation, retrieval accuracy, latency optimization, quantitative evaluation, and cloud deployment.

### 1.2 Goals
| # | Goal | Measure of Success |
|---|------|--------------------|
| G1 | Demonstrate advanced RAG patterns | Hybrid search, reranking, query expansion implemented |
| G2 | Prove pipeline quality with metrics | RAGAS Faithfulness ≥ 0.80, Context Recall ≥ 0.75 |
| G3 | Ship a deployable product | Running on AWS Free Tier with CI/CD |
| G4 | Build a portfolio-ready showcase | Polished README with benchmarks, architecture diagram, demo |
| G5 | Provide a usable UI | Chat interface, document management, evaluation dashboard |

### 1.3 Target Audience
- **Primary:** Recruiters, engineering managers, and technical interviewers reviewing the portfolio
- **Secondary:** Developers who want to learn enterprise RAG patterns
- **End Users (demo):** Anyone interacting with the chat UI to query uploaded documents

### 1.4 Problem Statement
Most RAG portfolio projects use a basic `load_pdf → chunk → chroma → OpenAI` pattern that demonstrates no depth. This project solves the gap by implementing production-grade patterns: hybrid search, reranking, query transformation, quantitative evaluation, observability, and cloud deployment — proving the builder understands real-world AI system challenges.

---

## 2. Functional Requirements

### Priority Legend
| Priority | Meaning |
|----------|---------|
| **P0** | Must-have for MVP — project is incomplete without it |
| **P1** | Should-have — significantly improves quality |
| **P2** | Nice-to-have — polish and bonus features |

---

### FR-1: Document Ingestion

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-1.1 | Support PDF file upload and text extraction | P0 |
| FR-1.2 | Support Markdown (.md) file upload | P0 |
| FR-1.3 | Support plain text (.txt) file upload | P0 |
| FR-1.4 | Support DOCX file upload | P1 |
| FR-1.5 | Chunk documents using RecursiveCharacterTextSplitter | P0 |
| FR-1.6 | Configurable chunk size (default: 600 tokens) | P0 |
| FR-1.7 | Configurable chunk overlap (default: 10% of chunk size) | P0 |
| FR-1.8 | Extract and attach metadata per chunk: filename, page number, section header, timestamp, character count | P0 |
| FR-1.9 | Generate embeddings for each chunk using bge-small-en-v1.5 (or equivalent) | P0 |
| FR-1.10 | Store embeddings + metadata in Qdrant vector database | P0 |
| FR-1.11 | Build BM25 index for keyword search alongside vector index | P0 |
| FR-1.12 | Support batch upload of multiple documents | P1 |
| FR-1.13 | Detect and reject duplicate documents | P2 |
| FR-1.14 | Display ingestion progress/status | P1 |
| FR-1.15 | Support document re-indexing with new parameters | P1 |

---

### FR-2: Retrieval Pipeline

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-2.1 | Dense vector similarity search via Qdrant | P0 |
| FR-2.2 | BM25 sparse keyword search | P0 |
| FR-2.3 | Hybrid search combining dense + BM25 via Reciprocal Rank Fusion (RRF) | P0 |
| FR-2.4 | Cross-encoder reranking using FlashRank (or bge-reranker-small) | P0 |
| FR-2.5 | Configurable initial retrieval count (default: top-20) | P0 |
| FR-2.6 | Configurable post-rerank count (default: top-5) | P0 |
| FR-2.7 | Metadata-filtered retrieval (filter by filename, date, section) | P1 |
| FR-2.8 | Return relevance scores with each retrieved chunk | P0 |
| FR-2.9 | Selectable retrieval strategy per query (vector / bm25 / hybrid) | P1 |
| FR-2.10 | Log retrieval latency and result counts | P0 |

---

### FR-3: Query Processing

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-3.1 | Multi-Query generation: produce 3 variations of the user's question | P0 |
| FR-3.2 | HyDE: generate hypothetical answer, embed it, search with embedding | P1 |
| FR-3.3 | Query routing: automatically select best retrieval strategy based on query type | P2 |
| FR-3.4 | Selectable query expansion mode (none / multi-query / HyDE) | P0 |
| FR-3.5 | Log expanded queries for tracing | P1 |

---

### FR-4: Generation & Response

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-4.1 | Context-grounded LLM generation using retrieved chunks | P0 |
| FR-4.2 | Structured prompt template with system instructions, context, and query | P0 |
| FR-4.3 | Citation/source attribution in every response (document name, page, section) | P0 |
| FR-4.4 | Streaming response support via Server-Sent Events (SSE) | P1 |
| FR-4.5 | Configurable LLM parameters: model, temperature, max_tokens | P0 |
| FR-4.6 | Support multiple LLM providers: Ollama (local), Groq, OpenAI | P0 |
| FR-4.7 | Guardrail: warn if answer may not be grounded in context | P1 |
| FR-4.8 | Graceful handling when no relevant context is found ("I don't have enough information") | P0 |
| FR-4.9 | Response includes latency breakdown per pipeline stage | P1 |
| FR-4.10 | Track and return token usage (prompt + completion tokens) | P1 |

---

### FR-5: Evaluation

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-5.1 | RAGAS Faithfulness metric computation | P0 |
| FR-5.2 | RAGAS Answer Relevance metric computation | P0 |
| FR-5.3 | RAGAS Context Precision metric computation | P0 |
| FR-5.4 | RAGAS Context Recall metric computation | P0 |
| FR-5.5 | Curated test dataset with ≥ 20 ground-truth Q&A pairs | P0 |
| FR-5.6 | Synthetic test data generation using LLM | P1 |
| FR-5.7 | Store evaluation results with timestamps and pipeline configs | P0 |
| FR-5.8 | Compare results across different pipeline configurations | P1 |
| FR-5.9 | Generate evaluation charts (bar charts, radar charts) | P1 |
| FR-5.10 | API endpoint to trigger evaluation runs | P0 |
| FR-5.11 | API endpoint to retrieve evaluation results | P0 |
| FR-5.12 | Historical evaluation tracking (show improvement over time) | P2 |

---

### FR-6: Frontend UI

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-6.1 | Chat interface with message input and conversation display | P0 |
| FR-6.2 | Streaming response display (tokens appear as generated) | P1 |
| FR-6.3 | Source/citation cards under each AI response | P0 |
| FR-6.4 | Document upload via drag-and-drop or file picker | P0 |
| FR-6.5 | Document list with metadata display | P0 |
| FR-6.6 | Document delete functionality | P0 |
| FR-6.7 | Settings panel for pipeline configuration | P1 |
| FR-6.8 | Evaluation dashboard with metric cards | P1 |
| FR-6.9 | Evaluation history table | P1 |
| FR-6.10 | Evaluation charts (Recharts) | P1 |
| FR-6.11 | Dark/light mode toggle | P1 |
| FR-6.12 | Responsive layout (mobile-friendly) | P1 |
| FR-6.13 | Loading states and skeleton screens | P1 |
| FR-6.14 | Error toast notifications | P0 |
| FR-6.15 | Markdown rendering in chat responses | P0 |
| FR-6.16 | Code syntax highlighting in responses | P1 |
| FR-6.17 | Pipeline metadata display (strategy, latency, tokens) | P1 |
| FR-6.18 | Keyboard shortcuts (Enter to send, Cmd+K search) | P2 |
| FR-6.19 | Chat history / conversation list | P2 |
| FR-6.20 | Copy-to-clipboard on messages | P2 |

---

### FR-7: Observability & Tracing

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-7.1 | End-to-end request tracing with unique trace IDs | P0 |
| FR-7.2 | Arize Phoenix (or LangSmith) integration for LLM tracing | P1 |
| FR-7.3 | Token usage tracking and logging | P1 |
| FR-7.4 | Latency metrics per pipeline stage (query expansion, retrieval, reranking, generation) | P0 |
| FR-7.5 | Structured JSON logging for all requests | P0 |
| FR-7.6 | Error logging with stack traces | P0 |
| FR-7.7 | CloudWatch log streaming (in production) | P1 |
| FR-7.8 | Health check endpoint with component status | P0 |

---

### FR-8: API

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-8.1 | RESTful API under `/api/v1/` namespace | P0 |
| FR-8.2 | Auto-generated OpenAPI/Swagger documentation | P0 |
| FR-8.3 | API key authentication via `X-API-Key` header | P1 |
| FR-8.4 | Rate limiting (60 requests/minute default) | P1 |
| FR-8.5 | CORS configuration for frontend origin | P0 |
| FR-8.6 | Structured JSON error responses with error codes | P0 |
| FR-8.7 | Request ID in every response for traceability | P0 |
| FR-8.8 | Paginated list endpoints | P1 |
| FR-8.9 | WebSocket / SSE endpoint for streaming | P1 |

---

## 3. Non-Functional Requirements

### NFR-1: Performance

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-1.1 | Chat response latency (non-streaming) | P95 < 5 seconds |
| NFR-1.2 | Streaming first-token latency | P95 < 1 second |
| NFR-1.3 | Document upload + ingestion (10-page PDF) | < 30 seconds |
| NFR-1.4 | Retrieval latency (hybrid search + rerank) | P95 < 500ms |
| NFR-1.5 | Health check response time | P99 < 100ms |
| NFR-1.6 | Concurrent user support | ≥ 3 simultaneous users |

### NFR-2: Scalability

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-2.1 | Support up to 1000 document chunks | Without degradation |
| NFR-2.2 | Support up to 50 uploaded documents | Without degradation |
| NFR-2.3 | Modular architecture allowing component swaps | Pipeline components independently replaceable |

### NFR-3: Security

| ID | Requirement |
|----|-------------|
| NFR-3.1 | All API keys stored as environment variables, never in code |
| NFR-3.2 | Input sanitization on all user-facing endpoints |
| NFR-3.3 | File upload validation (type, size limits: max 50MB per file) |
| NFR-3.4 | Rate limiting to prevent abuse |
| NFR-3.5 | CORS restricted to known frontend origins |
| NFR-3.6 | No sensitive data in logs (mask API keys) |

### NFR-4: Reliability

| ID | Requirement |
|----|-------------|
| NFR-4.1 | Graceful degradation when external LLM API is unavailable |
| NFR-4.2 | Automatic retry with exponential backoff for external API calls |
| NFR-4.3 | Health check detects component failures (Qdrant, LLM API) |
| NFR-4.4 | Application recovers cleanly from OOM events (via swap) |
| NFR-4.5 | Docker containers auto-restart on failure (`restart: unless-stopped`) |

### NFR-5: Maintainability

| ID | Requirement |
|----|-------------|
| NFR-5.1 | Clean separation of concerns (API layer, service layer, data layer) |
| NFR-5.2 | Dependency injection for all external services |
| NFR-5.3 | Type annotations on all Python functions |
| NFR-5.4 | Linting with Ruff (zero warnings) |
| NFR-5.5 | Test coverage ≥ 80% on backend API routes |
| NFR-5.6 | Comprehensive `.env.example` with all required variables |
| NFR-5.7 | Meaningful commit messages following Conventional Commits |

### NFR-6: Cost

| ID | Requirement |
|----|-------------|
| NFR-6.1 | All AWS services within Free Tier limits |
| NFR-6.2 | LLM API costs < $5/month under normal demo usage |
| NFR-6.3 | No paid vector database tiers required |

---

## 4. System Constraints

### 4.1 Compute Constraints (AWS Free Tier)

| Resource | Limit |
|----------|-------|
| EC2 Instance | t2.micro / t3.micro (1 vCPU, 1 GB RAM) |
| Swap Space | 2 GB (configured manually) |
| EBS Storage | 30 GB (gp2) |
| S3 Storage | 5 GB (standard tier) |
| S3 Requests | 20,000 GET / 2,000 PUT per month |
| Data Transfer | 100 GB/month outbound |
| RDS (if used) | db.t3.micro, 20 GB storage |

### 4.2 LLM Constraints

| Constraint | Detail |
|------------|--------|
| Cannot run LLMs locally on EC2 | 1 GB RAM insufficient for any LLM |
| Cannot run large embedding models on EC2 | Use `fastembed` or API-based embeddings |
| Must offload inference | Groq (free), OpenAI (pay-per-use), or Bedrock |
| Groq Free Tier | ~30 requests/minute, ~6,000 tokens/minute |

### 4.3 Technology Constraints

| Constraint | Rationale |
|------------|-----------|
| Python 3.11+ | Required for modern async features and type unions |
| FastAPI | Chosen for async support, auto-docs, and Pydantic validation |
| Next.js 14+ | App Router for modern React patterns |
| Docker required | Consistent deployment across local and cloud environments |

---

## 5. User Stories

| ID | As a... | I want to... | So that... | Priority |
|----|---------|-------------|------------|----------|
| US-1 | User | Upload a PDF document | I can ask questions about its contents | P0 |
| US-2 | User | Ask a question about my documents | I get an accurate, sourced answer | P0 |
| US-3 | User | See which document sections were used to answer my question | I can verify the answer's accuracy | P0 |
| US-4 | User | Switch between retrieval strategies | I can compare result quality | P1 |
| US-5 | User | View my chat history | I can reference previous conversations | P2 |
| US-6 | User | Delete an uploaded document | It's removed from the search index | P0 |
| US-7 | User | Adjust pipeline settings (chunk size, model, strategy) | I can optimize for my use case | P1 |
| US-8 | Evaluator | Run a RAGAS evaluation on the pipeline | I can quantify retrieval and generation quality | P0 |
| US-9 | Evaluator | See evaluation results with charts | I can visually compare pipeline configurations | P1 |
| US-10 | Evaluator | View historical evaluation runs | I can track improvements over time | P2 |
| US-11 | Developer | Access Swagger API documentation | I understand the available endpoints | P0 |
| US-12 | Developer | Check system health via API | I can monitor all component statuses | P0 |
| US-13 | Recruiter | Read the README and see architecture diagrams | I understand the project's technical depth | P0 |
| US-14 | Recruiter | See quantitative benchmarks in the README | I can assess the builder's attention to quality | P0 |
| US-15 | User | Toggle dark/light mode | I can use the UI comfortably in any lighting | P1 |

---

## 6. Acceptance Criteria

### AC-1: Document Ingestion
- [ ] Uploading a 10-page PDF creates the correct number of chunks (verifiable via GET /documents/{id})
- [ ] Each chunk has metadata: filename, page_number, section (if detectable), timestamp
- [ ] Uploading a duplicate filename returns an appropriate warning or error
- [ ] Deleting a document removes all associated chunks from Qdrant and metadata DB
- [ ] Re-indexing a document with different chunk_size produces a different chunk count

### AC-2: Retrieval & Chat
- [ ] A factual question about an uploaded document returns a correct, sourced answer
- [ ] The response includes source citations with document name, page number, and relevance score
- [ ] Hybrid search returns results that include both semantically similar and keyword-matching chunks
- [ ] Reranking reorders candidates (verifiable via score comparison in pipeline metadata)
- [ ] Multi-query expansion generates exactly 3 query variations
- [ ] A question with no relevant context returns a graceful "insufficient information" response
- [ ] Metadata-filtered search returns only chunks from the specified document

### AC-3: Evaluation
- [ ] Running an evaluation with 20 test cases completes without errors
- [ ] All four RAGAS metrics (Faithfulness, Answer Relevance, Context Precision, Context Recall) are computed
- [ ] Results are stored and retrievable via API
- [ ] Evaluation results include per-question scores and aggregate averages

### AC-4: Frontend
- [ ] Chat interface sends messages and displays streaming responses
- [ ] Source citations are displayed below each AI response
- [ ] Document upload works via drag-and-drop and file picker
- [ ] Settings panel changes persist and affect subsequent queries
- [ ] Evaluation dashboard displays metric cards and charts
- [ ] Dark/light mode toggle works and persists preference

### AC-5: Deployment
- [ ] `docker compose up` starts all services (backend, frontend, qdrant, nginx) without errors
- [ ] Application runs on EC2 t2.micro without OOM crashes for ≥ 24 hours
- [ ] Health endpoint returns healthy status for all components
- [ ] GitHub Actions pipeline builds and deploys on push to main
- [ ] Application is accessible via public URL

---

> **Next Steps:** Review this document with all agents, finalize priority assignments, and begin Phase 1 implementation.

