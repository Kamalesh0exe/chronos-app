"""Chat and query retrieval endpoints with sync and SSE streaming support backed by MongoDB and RBAC."""

import re
import uuid
import time
import json
import asyncio
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db.mongo import get_db
from app.core.security import get_active_user, get_allowed_access_levels_for_role
from app.models.schemas import (
    ChatRequest,
    ChatResponse,
    LatencyBreakdown,
    ConversationResponse,
    ChatMessageItem,
    ConversationDetailResponse,
    UpdateConversationRequest,
)
from app.services.retrieval.service import retrieve_relevant_chunks
from app.services.generation.generator import generate_rag_response, generate_rag_stream
from app.services.query.condenser import condense_follow_up_query

router = APIRouter()


GREETING_PATTERNS = [
    r"^(hi|hello|hey|howdy|greetings|hola)\b",
    r"^good\s+(morning|afternoon|evening|day)\b",
    r"^(who\s+are\s+you|what\s+can\s+you\s+do|what\s+is\s+this|help)\b",
    r"^(thanks|thank\s+you)\b",
]


def is_conversational_greeting(query: str) -> bool:
    """Detect if query is a greeting or conversational pleasantry."""
    clean = query.strip().lower()
    clean = re.sub(r"[!?.~]+$", "", clean).strip()
    if clean in {"hi", "hello", "hey", "hola", "sup", "yo", "greetings", "help", "thanks", "thank you"}:
        return True
    for pattern in GREETING_PATTERNS:
        if re.search(pattern, clean):
            return True
    return False


async def get_recent_history(
    db: AsyncIOMotorDatabase,
    conv_id: str,
    org_id: str,
    limit: int = 6,
) -> List[Dict[str, str]]:
    """Retrieve recent conversation history within tenant organization for context resolution."""
    try:
        cursor = db.chat_history.find(
            {"conversation_id": conv_id, "organization_id": org_id}
        ).sort("created_at", -1).limit(limit)
        rows = await cursor.to_list(length=limit)
        return [{"role": r["role"], "content": r["content"]} for r in reversed(rows)]
    except Exception as e:
        print(f"[ChatHistory] Failed to load history for {conv_id}: {e}")
        return []


def generate_thread_title(query: str) -> str:
    """Generate a clean, concise thread title from initial prompt."""
    clean = re.sub(r"[^\w\s-]", "", query).strip()
    words = clean.split()
    if not words:
        return "New Chat Thread"
    title = " ".join(words[:6])
    return title.capitalize() if len(title) <= 45 else title[:42] + "..."


async def save_chat_turn(
    db: AsyncIOMotorDatabase,
    conv_id: str,
    org_id: str,
    user_id: str,
    user_text: str,
    assistant_text: str,
    sources: Optional[List[Dict[str, Any]]] = None,
    latency: Optional[Dict[str, Any]] = None,
):
    """Persist conversation exchange to MongoDB and update conversation thread."""
    try:
        now = datetime.now(timezone.utc)

        # Ensure conversation thread document exists in db.conversations
        existing_conv = await db.conversations.find_one({"id": conv_id, "organization_id": org_id})
        if not existing_conv:
            title = generate_thread_title(user_text)
            await db.conversations.insert_one({
                "id": conv_id,
                "title": title,
                "organization_id": org_id,
                "user_id": user_id,
                "created_at": now,
                "updated_at": now,
            })
        else:
            await db.conversations.update_one(
                {"id": conv_id, "organization_id": org_id},
                {"$set": {"updated_at": now}}
            )

        # Insert user and assistant messages
        await db.chat_history.insert_many([
            {
                "id": str(uuid.uuid4()),
                "conversation_id": conv_id,
                "organization_id": org_id,
                "user_id": user_id,
                "role": "user",
                "content": user_text,
                "created_at": now,
            },
            {
                "id": str(uuid.uuid4()),
                "conversation_id": conv_id,
                "organization_id": org_id,
                "user_id": user_id,
                "role": "assistant",
                "content": assistant_text,
                "sources": sources or [],
                "latency": latency or {},
                "created_at": now,
            },
        ])
    except Exception as e:
        print(f"[ChatHistory] Failed to save chat turn: {e}")


@router.get("/conversations", response_model=List[ConversationResponse])
async def list_conversations(
    current_user: Dict[str, Any] = Depends(get_active_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """List all active conversation threads for current user within their organization."""
    org_id = current_user.get("organization_id", "org_default")
    user_id = current_user.get("id", "user_admin_default")

    cursor = db.conversations.find({
        "organization_id": org_id,
        "user_id": user_id,
    }).sort("updated_at", -1)
    convs = await cursor.to_list(length=100)

    results = []
    for c in convs:
        msg_count = await db.chat_history.count_documents({
            "conversation_id": c["id"],
            "organization_id": org_id,
        })
        results.append(ConversationResponse(
            id=c["id"],
            title=c.get("title", "Conversation"),
            organization_id=org_id,
            user_id=user_id,
            message_count=msg_count,
            created_at=c.get("created_at"),
            updated_at=c.get("updated_at"),
        ))
    return results


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailResponse)
async def get_conversation_details(
    conversation_id: str,
    current_user: Dict[str, Any] = Depends(get_active_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Retrieve full message history for a specific conversation thread."""
    org_id = current_user.get("organization_id", "org_default")
    user_id = current_user.get("id", "user_admin_default")

    conv = await db.conversations.find_one({
        "id": conversation_id,
        "organization_id": org_id,
    })
    if not conv:
        # Fallback if conversation has history in chat_history
        first_msg = await db.chat_history.find_one({
            "conversation_id": conversation_id,
            "organization_id": org_id,
        })
        if first_msg:
            conv = {
                "id": conversation_id,
                "title": generate_thread_title(first_msg.get("content", "Chat Thread")),
                "organization_id": org_id,
                "user_id": user_id,
                "created_at": first_msg.get("created_at"),
                "updated_at": first_msg.get("created_at"),
            }
        else:
            raise HTTPException(status_code=404, detail="Conversation thread not found.")

    cursor = db.chat_history.find({
        "conversation_id": conversation_id,
        "organization_id": org_id,
    }).sort("created_at", 1)
    messages = await cursor.to_list(length=300)

    conv_response = ConversationResponse(
        id=conv["id"],
        title=conv.get("title", "Conversation"),
        organization_id=org_id,
        user_id=conv.get("user_id", user_id),
        message_count=len(messages),
        created_at=conv.get("created_at"),
        updated_at=conv.get("updated_at"),
    )

    items = []
    for m in messages:
        items.append(ChatMessageItem(
            id=m.get("id", str(uuid.uuid4())),
            conversation_id=conversation_id,
            role=m.get("role", "user"),
            content=m.get("content", ""),
            sources=m.get("sources", []),
            latency=m.get("latency"),
            created_at=m.get("created_at"),
        ))

    return ConversationDetailResponse(
        conversation=conv_response,
        messages=items,
    )


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(
    conversation_id: str,
    current_user: Dict[str, Any] = Depends(get_active_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Delete a conversation thread and its associated message history."""
    org_id = current_user.get("organization_id", "org_default")
    await db.conversations.delete_one({"id": conversation_id, "organization_id": org_id})
    await db.chat_history.delete_many({"conversation_id": conversation_id, "organization_id": org_id})
    return {"status": "success", "message": "Conversation thread deleted."}


@router.patch("/conversations/{conversation_id}", response_model=ConversationResponse)
async def rename_conversation(
    conversation_id: str,
    request: UpdateConversationRequest,
    current_user: Dict[str, Any] = Depends(get_active_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Rename a conversation thread title."""
    org_id = current_user.get("organization_id", "org_default")
    now = datetime.now(timezone.utc)
    res = await db.conversations.update_one(
        {"id": conversation_id, "organization_id": org_id},
        {"$set": {"title": request.title.strip(), "updated_at": now}}
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    conv = await db.conversations.find_one({"id": conversation_id, "organization_id": org_id})
    return ConversationResponse(
        id=conv["id"],
        title=conv.get("title", ""),
        organization_id=org_id,
        user_id=conv.get("user_id", ""),
        created_at=conv.get("created_at"),
        updated_at=conv.get("updated_at"),
    )


@router.post("", response_model=ChatResponse)
@router.post("/", response_model=ChatResponse)
async def chat_endpoint(
    request: ChatRequest,
    current_user: Dict[str, Any] = Depends(get_active_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Execute end-to-end multi-tenant RAG pipeline: retrieval -> reranking -> LLM generation."""
    start_total = time.perf_counter()
    conv_id = request.conversation_id or str(uuid.uuid4())
    org_id = current_user.get("organization_id", "org_default")
    user_id = current_user.get("id", "user_admin_default")
    user_role = current_user.get("role", "MEMBER")
    allowed_access_levels = get_allowed_access_levels_for_role(user_role)

    # Check repository document presence
    doc_count = await db.documents.count_documents({
        "organization_id": org_id,
        "access_level": {"$in": allowed_access_levels},
    })

    # Fast-path for conversational greetings
    if is_conversational_greeting(request.query):
        if doc_count > 0:
            answer = (
                "Hello! 👋 I am **Chronos AI**, your cognitive document intelligence assistant.\n\n"
                "I am ready to answer your questions grounded in your verified knowledge base. "
                "Feel free to ask for detailed technical explanations, comparative analyses, summaries, or specific inquiries!"
            )
        else:
            answer = (
                "Hello! 👋 I am **Chronos AI**, your cognitive document intelligence assistant.\n\n"
                "Your workspace currently has no indexed documents visible to your role. "
                "Please navigate to the Document Repository to upload files, and I will index them to answer your questions."
            )

        await save_chat_turn(
            db,
            conv_id,
            org_id,
            user_id,
            request.query,
            answer,
            sources=[],
            latency={"total_ms": round((time.perf_counter() - start_total) * 1000, 2)},
        )
        total_ms = (time.perf_counter() - start_total) * 1000
        return ChatResponse(
            answer=answer,
            conversation_id=conv_id,
            sources=[],
            latency=LatencyBreakdown(
                retrieval_ms=0.0,
                rerank_ms=0.0,
                generation_ms=0.0,
                total_ms=round(total_ms, 2),
            ),
        )

    # 1. Fetch active repository documents & recent conversation history
    cursor = db.documents.find(
        {"organization_id": org_id, "access_level": {"$in": allowed_access_levels}},
        {"filename": 1},
    )
    docs_cursor = await cursor.to_list(length=200)
    available_docs = [d["filename"] for d in docs_cursor]

    chat_history = await get_recent_history(db, conv_id, org_id, limit=6)

    # 2. Query Condensation (Coreference resolution for follow-ups)
    search_query = await condense_follow_up_query(request.query, chat_history)

    # 3. Retrieval & Reranking with tenant and role filtering
    retrieved_chunks, ret_metrics = retrieve_relevant_chunks(
        query=search_query,
        strategy=request.retrieval_strategy,
        use_reranker=request.use_reranker,
        top_k=request.top_k,
        organization_id=org_id,
        allowed_access_levels=allowed_access_levels,
        document_id=request.document_id,
    )

    # 4. Generation with citations & history
    answer, citations, gen_ms = await generate_rag_response(
        query=request.query,
        retrieved_chunks=retrieved_chunks,
        chat_history=chat_history,
        available_docs=available_docs,
    )

    total_ms = (time.perf_counter() - start_total) * 1000
    citations_data = [
        {
            "chunk_id": c.chunk_id,
            "document_name": c.document_name,
            "score": c.score,
            "content_preview": c.content_preview,
            "metadata": c.metadata,
        }
        for c in citations
    ]
    latency_data = {
        "retrieval_ms": round(ret_metrics.get("retrieval_ms", 0.0), 2),
        "rerank_ms": round(ret_metrics.get("rerank_ms", 0.0), 2),
        "generation_ms": round(gen_ms, 2),
        "total_ms": round(total_ms, 2),
    }

    # 5. Persist turn to history
    await save_chat_turn(
        db,
        conv_id,
        org_id,
        user_id,
        request.query,
        answer,
        sources=citations_data,
        latency=latency_data,
    )

    return ChatResponse(
        answer=answer,
        conversation_id=conv_id,
        sources=citations,
        latency=LatencyBreakdown(
            retrieval_ms=round(ret_metrics.get("retrieval_ms", 0.0), 2),
            rerank_ms=round(ret_metrics.get("rerank_ms", 0.0), 2),
            generation_ms=round(gen_ms, 2),
            total_ms=round(total_ms, 2),
        ),
    )


@router.post("/stream")
@router.post("/stream/")
async def chat_stream_endpoint(
    request: ChatRequest,
    current_user: Dict[str, Any] = Depends(get_active_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Execute RAG pipeline with Server-Sent Events (SSE) streaming and multi-tenant RBAC."""
    start_total = time.perf_counter()
    conv_id = request.conversation_id or str(uuid.uuid4())
    org_id = current_user.get("organization_id", "org_default")
    user_id = current_user.get("id", "user_admin_default")
    user_role = current_user.get("role", "MEMBER")
    allowed_access_levels = get_allowed_access_levels_for_role(user_role)

    async def event_generator():
        # Fast path for conversational greetings
        if is_conversational_greeting(request.query):
            doc_count = await db.documents.count_documents({
                "organization_id": org_id,
                "access_level": {"$in": allowed_access_levels},
            })

            if doc_count > 0:
                greeting_text = (
                    "Hello! 👋 I am **Chronos AI**, your cognitive document intelligence assistant.\n\n"
                    "I am ready to answer your questions grounded in your verified knowledge base. "
                    "Feel free to ask for detailed technical explanations, comparative analyses, summaries, or specific inquiries!"
                )
            else:
                greeting_text = (
                    "Hello! 👋 I am **Chronos AI**, your cognitive document intelligence assistant.\n\n"
                    "Your workspace currently has no indexed documents visible to your role. "
                    "Please navigate to the Document Repository to upload files, and I will index them to answer your questions."
                )

            # Send metadata
            yield f"event: metadata\ndata: {json.dumps({'conversation_id': conv_id, 'sources': [], 'latency': {'retrieval_ms': 0.0, 'rerank_ms': 0.0, 'generation_ms': 0.0, 'total_ms': 5.0}})}\n\n"

            # Stream greeting tokens
            words = greeting_text.split(" ")
            for idx, word in enumerate(words):
                token = word + (" " if idx < len(words) - 1 else "")
                yield f"event: token\ndata: {json.dumps({'token': token})}\n\n"
                await asyncio.sleep(0.015)

            await save_chat_turn(
                db,
                conv_id,
                org_id,
                user_id,
                request.query,
                greeting_text,
                sources=[],
                latency={"total_ms": 5.0},
            )
            yield f"event: done\ndata: {json.dumps({'done': True})}\n\n"
            return

        # 1. Fetch active repository documents & recent conversation history
        cursor = db.documents.find(
            {"organization_id": org_id, "access_level": {"$in": allowed_access_levels}},
            {"filename": 1},
        )
        docs_cursor = await cursor.to_list(length=200)
        available_docs = [d["filename"] for d in docs_cursor]

        chat_history = await get_recent_history(db, conv_id, org_id, limit=6)

        # 2. Query Condensation (Coreference resolution for follow-ups)
        search_query = await condense_follow_up_query(request.query, chat_history)

        # 3. Retrieval & Reranking with tenant and role filtering
        retrieved_chunks, ret_metrics = retrieve_relevant_chunks(
            query=search_query,
            strategy=request.retrieval_strategy,
            use_reranker=request.use_reranker,
            top_k=request.top_k,
            organization_id=org_id,
            allowed_access_levels=allowed_access_levels,
            document_id=request.document_id,
        )

        # Build citations
        citations = []
        for chunk_id, score, payload in retrieved_chunks:
            preview = payload.get("text", "")[:200] + "..." if len(payload.get("text", "")) > 200 else payload.get("text", "")
            formatted_score = round(score, 4) if score >= 0.0001 else (round(score, 6) if score > 0 else 0.0)
            citations.append({
                "chunk_id": chunk_id,
                "document_name": payload.get("filename", "Unknown"),
                "score": formatted_score,
                "content_preview": preview,
                "metadata": payload,
            })

        # Send metadata (sources + retrieval latency + conversation_id) before tokens start streaming
        yield f"event: metadata\ndata: {json.dumps({'conversation_id': conv_id, 'sources': citations, 'latency': {'retrieval_ms': round(ret_metrics.get('retrieval_ms', 0.0), 2), 'rerank_ms': round(ret_metrics.get('rerank_ms', 0.0), 2)}})}\n\n"

        # 4. Stream LLM tokens
        gen_start = time.perf_counter()
        full_answer_parts = []
        async for token in generate_rag_stream(request.query, retrieved_chunks, chat_history, available_docs):
            full_answer_parts.append(token)
            yield f"event: token\ndata: {json.dumps({'token': token})}\n\n"

        full_answer = "".join(full_answer_parts)
        gen_ms = (time.perf_counter() - gen_start) * 1000
        total_ms = (time.perf_counter() - start_total) * 1000
        latency_payload = {
            "retrieval_ms": round(ret_metrics.get("retrieval_ms", 0.0), 2),
            "rerank_ms": round(ret_metrics.get("rerank_ms", 0.0), 2),
            "generation_ms": round(gen_ms, 2),
            "total_ms": round(total_ms, 2),
        }
        await save_chat_turn(
            db,
            conv_id,
            org_id,
            user_id,
            request.query,
            full_answer,
            sources=citations,
            latency=latency_payload,
        )

        # Send completion event with final timing
        yield f"event: done\ndata: {json.dumps({'done': True, 'latency': {'retrieval_ms': round(ret_metrics.get('retrieval_ms', 0.0), 2), 'rerank_ms': round(ret_metrics.get('rerank_ms', 0.0), 2), 'generation_ms': round(gen_ms, 2), 'total_ms': round(total_ms, 2)}})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
