"""Pydantic schemas for API request and response validation."""

from datetime import datetime
from enum import Enum
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field


class UserRole(str, Enum):
    ADMIN = "ADMIN"
    MANAGER = "MANAGER"
    MEMBER = "MEMBER"


class AccessLevel(str, Enum):
    MEMBER = "MEMBER"
    MANAGER = "MANAGER"
    ADMIN = "ADMIN"


class SignUpMode(str, Enum):
    CREATE_ORG = "create_org"
    JOIN_ORG = "join_org"


# Health
class HealthResponse(BaseModel):
    status: str
    version: str = "0.1.0"
    services: Dict[str, str] = Field(default_factory=dict)


# Auth & Organizations
class UserSignUpRequest(BaseModel):
    email: str = Field(min_length=3)
    password: str = Field(min_length=6)
    full_name: str = Field(min_length=2)
    signup_mode: SignUpMode = SignUpMode.CREATE_ORG
    organization_name: Optional[str] = None
    organization_id: Optional[str] = None
    role: Optional[UserRole] = None


class UserLoginRequest(BaseModel):
    email: str = Field(min_length=3)
    password: str


class CreateMemberRequest(BaseModel):
    email: str = Field(min_length=3)
    password: str = Field(min_length=6)
    full_name: str = Field(min_length=2)
    role: UserRole = UserRole.MEMBER


class OrganizationResponse(BaseModel):
    id: str
    name: str
    slug: str
    created_at: Optional[datetime] = None


class UserProfileResponse(BaseModel):
    id: str
    email: str
    full_name: str
    role: UserRole
    organization_id: str
    organization_name: Optional[str] = None
    created_at: Optional[datetime] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfileResponse


# Documents
class DocumentResponse(BaseModel):
    id: str
    filename: str
    size_bytes: int
    content_type: str = "text/plain"
    chunk_count: int = 0
    organization_id: Optional[str] = None
    access_level: AccessLevel = AccessLevel.MEMBER
    uploaded_by: Optional[str] = None
    uploaded_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class DocumentUploadResponse(BaseModel):
    status: str
    document: DocumentResponse
    message: str


# Chat
class ChatRequest(BaseModel):
    query: str
    conversation_id: Optional[str] = None
    document_id: Optional[str] = None
    retrieval_strategy: str = "hybrid"  # "vector", "bm25", "hybrid"
    use_reranker: bool = True
    use_query_expansion: str = "none"  # "none", "multi_query", "hyde"
    top_k: int = 5


class SourceCitation(BaseModel):
    chunk_id: str
    document_name: str
    score: float
    content_preview: str
    metadata: Dict[str, Any] = Field(default_factory=dict)


class LatencyBreakdown(BaseModel):
    retrieval_ms: float = 0.0
    rerank_ms: float = 0.0
    generation_ms: float = 0.0
    total_ms: float = 0.0


class ChatResponse(BaseModel):
    answer: str
    conversation_id: str
    sources: List[SourceCitation] = Field(default_factory=list)
    latency: LatencyBreakdown = Field(default_factory=LatencyBreakdown)


# Threads & Conversation History
class ConversationResponse(BaseModel):
    id: str
    title: str
    organization_id: str
    user_id: str
    message_count: int = 0
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class ChatMessageItem(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    sources: List[SourceCitation] = Field(default_factory=list)
    latency: Optional[LatencyBreakdown] = None
    created_at: Optional[datetime] = None


class ConversationDetailResponse(BaseModel):
    conversation: ConversationResponse
    messages: List[ChatMessageItem] = Field(default_factory=list)


class UpdateConversationRequest(BaseModel):
    title: str = Field(min_length=1, max_length=120)


# Document Preview & Passage Highlighting
class ChunkHighlight(BaseModel):
    chunk_id: str
    chunk_index: int
    text: str
    score: Optional[float] = None
    is_target: bool = False


class DocumentPreviewResponse(BaseModel):
    document_id: str
    filename: str
    access_level: AccessLevel
    size_bytes: int
    chunk_count: int
    current_page: int
    total_pages: int
    page_text: str
    highlight_chunk_id: Optional[str] = None
    highlight_text: Optional[str] = None
    chunks_on_page: List[ChunkHighlight] = Field(default_factory=list)


# Settings
class PipelineSettings(BaseModel):
    retrieval_strategy: str = "hybrid"
    use_reranker: bool = True
    use_query_expansion: str = "none"
    chunk_size: int = 600
    chunk_overlap: int = 60
    top_k_retrieval: int = 20
    top_k_rerank: int = 5
    temperature: float = 0.2
    max_tokens: int = 1024


# Evaluation
class EvaluationRequest(BaseModel):
    dataset_name: Optional[str] = "default"
    metrics: List[str] = Field(
        default_factory=lambda: [
            "faithfulness",
            "answer_relevance",
            "context_precision",
            "context_recall",
        ]
    )


class EvaluationResponse(BaseModel):
    evaluation_id: str
    status: str
    scores: Dict[str, float] = Field(default_factory=dict)
