"""Document management endpoints backed by MongoDB and multi-tenant RBAC."""

import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db.mongo import get_db
from app.core.security import (
    get_active_user,
    get_allowed_access_levels_for_role,
    can_user_assign_access_level,
)
from app.models.schemas import (
    DocumentResponse,
    DocumentUploadResponse,
    DocumentPreviewResponse,
    ChunkHighlight,
    AccessLevel,
)
from app.services.ingestion.ingest import process_and_ingest_document
from app.services.vectorstore.qdrant_client import delete_document_points
from app.services.retrieval.bm25 import bm25_index

router = APIRouter()


@router.post("/upload", response_model=DocumentUploadResponse)
@router.post("/upload/", response_model=DocumentUploadResponse)
async def upload_document(
    file: UploadFile = File(...),
    access_level: AccessLevel = Form(AccessLevel.MEMBER),
    current_user: Dict[str, Any] = Depends(get_active_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Upload a document, extract text, chunk, embed, and index with organization and RBAC tags."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="Filename cannot be empty")

    user_role = current_user.get("role", "MEMBER")
    target_access = access_level.value if hasattr(access_level, "value") else str(access_level)

    if not can_user_assign_access_level(user_role, target_access):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Your role ({user_role}) does not have permission to upload documents at access level '{target_access}'.",
        )

    content = await file.read()
    size_bytes = len(content)
    doc_id = str(uuid.uuid4())
    org_id = current_user.get("organization_id", "org_default")

    try:
        # Ingest document into Qdrant vector store and BM25 index with tenant and role tagging
        chunks = process_and_ingest_document(
            content=content,
            filename=file.filename,
            document_id=doc_id,
            organization_id=org_id,
            access_level=target_access,
        )
        chunk_count = len(chunks)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to process document: {str(e)}")

    doc_record = {
        "id": doc_id,
        "filename": file.filename,
        "size_bytes": size_bytes,
        "content_type": file.content_type or "text/plain",
        "chunk_count": chunk_count,
        "organization_id": org_id,
        "access_level": target_access,
        "uploaded_by": current_user.get("id"),
        "uploaded_at": datetime.now(timezone.utc),
    }

    await db.documents.insert_one(doc_record)

    doc_response = DocumentResponse(
        id=doc_record["id"],
        filename=doc_record["filename"],
        size_bytes=doc_record["size_bytes"],
        content_type=doc_record["content_type"],
        chunk_count=doc_record["chunk_count"],
        organization_id=doc_record["organization_id"],
        access_level=AccessLevel(doc_record["access_level"]),
        uploaded_by=doc_record["uploaded_by"],
        uploaded_at=doc_record["uploaded_at"],
    )

    return DocumentUploadResponse(
        status="success",
        document=doc_response,
        message=f"File '{file.filename}' indexed at {target_access} level ({chunk_count} chunks).",
    )


@router.get("", response_model=List[DocumentResponse])
@router.get("/", response_model=List[DocumentResponse])
async def list_documents(
    current_user: Dict[str, Any] = Depends(get_active_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """List documents visible to the current user within their organization and role hierarchy."""
    org_id = current_user.get("organization_id", "org_default")
    user_role = current_user.get("role", "MEMBER")
    allowed_levels = get_allowed_access_levels_for_role(user_role)

    query = {
        "organization_id": org_id,
        "access_level": {"$in": allowed_levels},
    }

    cursor = db.documents.find(query).sort("uploaded_at", -1)
    docs = await cursor.to_list(length=500)

    return [
        DocumentResponse(
            id=d["id"],
            filename=d["filename"],
            size_bytes=d.get("size_bytes", 0),
            content_type=d.get("content_type", "text/plain"),
            chunk_count=d.get("chunk_count", 0),
            organization_id=d.get("organization_id"),
            access_level=AccessLevel(d.get("access_level", "MEMBER")),
            uploaded_by=d.get("uploaded_by"),
            uploaded_at=d.get("uploaded_at"),
        )
        for d in docs
    ]


@router.delete("/{document_id}")
async def delete_document(
    document_id: str,
    current_user: Dict[str, Any] = Depends(get_active_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Delete a document record, purging its points from Qdrant, BM25, and MongoDB."""
    org_id = current_user.get("organization_id", "org_default")
    user_role = current_user.get("role", "MEMBER")

    doc = await db.documents.find_one({"id": document_id, "organization_id": org_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found or belongs to another workspace.")

    # Permissions check: Admins can delete any doc in org; Managers can delete Manager/Member docs; Members can delete only docs they uploaded
    is_admin = user_role == "ADMIN"
    is_owner = doc.get("uploaded_by") == current_user.get("id")
    is_manager_permitted = user_role == "MANAGER" and doc.get("access_level") in ["MANAGER", "MEMBER"]

    if not (is_admin or is_owner or is_manager_permitted):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to delete this document.",
        )

    # 1. Purge points from Qdrant vector store
    delete_document_points(document_id)

    # 2. Remove from BM25 index
    bm25_index.remove_document(document_id)

    # 3. Delete from MongoDB
    await db.documents.delete_one({"id": document_id})

    return {"status": "success", "message": f"Document {document_id} and its vector points deleted."}


@router.get("/{document_id}/preview", response_model=DocumentPreviewResponse)
async def get_document_preview(
    document_id: str,
    chunk_id: Optional[str] = None,
    page_number: Optional[int] = 1,
    current_user: Dict[str, Any] = Depends(get_active_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Retrieve document content by page with highlighted chunk context for the in-app document viewer."""
    org_id = current_user.get("organization_id", "org_default")
    user_role = current_user.get("role", "MEMBER")
    allowed_levels = get_allowed_access_levels_for_role(user_role)

    doc = await db.documents.find_one({
        "id": document_id,
        "organization_id": org_id,
        "access_level": {"$in": allowed_levels},
    })
    if not doc:
        raise HTTPException(
            status_code=404,
            detail="Document not found or access restricted by role policy.",
        )

    from qdrant_client.http import models as qdrant_models
    from app.services.vectorstore.qdrant_client import client as q_client
    from app.core.config import settings

    # Fetch points for this document from Qdrant
    scroll_filter = qdrant_models.Filter(
        must=[
            qdrant_models.FieldCondition(
                key="document_id",
                match=qdrant_models.MatchValue(value=document_id),
            )
        ]
    )

    points, _ = q_client.scroll(
        collection_name=settings.QDRANT_COLLECTION,
        scroll_filter=scroll_filter,
        limit=1000,
        with_payload=True,
    )

    if not points:
        return DocumentPreviewResponse(
            document_id=doc["id"],
            filename=doc["filename"],
            access_level=AccessLevel(doc.get("access_level", "MEMBER")),
            size_bytes=doc.get("size_bytes", 0),
            chunk_count=doc.get("chunk_count", 0),
            current_page=1,
            total_pages=1,
            page_text="No extracted text points found for this document.",
            highlight_chunk_id=chunk_id,
            highlight_text=None,
            chunks_on_page=[],
        )

    # Determine total pages
    max_page = max((p.payload.get("page_number", 1) for p in points if p.payload), default=1)

    target_page = page_number or 1
    target_point = None

    if chunk_id:
        for p in points:
            if str(p.id) == chunk_id:
                target_point = p
                target_page = p.payload.get("page_number", 1)
                break

    # Gather all chunks on the target page, sorted by chunk_index
    page_points = [
        p for p in points
        if p.payload and p.payload.get("page_number", 1) == target_page
    ]
    page_points.sort(key=lambda x: x.payload.get("chunk_index", 0))

    highlight_text = target_point.payload.get("text", "") if target_point and target_point.payload else None

    # Construct the full readable text of this page
    chunk_highlights = []
    page_text_blocks = []
    for p in page_points:
        p_text = p.payload.get("text", "")
        p_chunk_id = str(p.id)
        is_tgt = (p_chunk_id == chunk_id)
        if is_tgt and not highlight_text:
            highlight_text = p_text

        chunk_highlights.append(ChunkHighlight(
            chunk_id=p_chunk_id,
            chunk_index=p.payload.get("chunk_index", 0),
            text=p_text,
            is_target=is_tgt,
        ))
        page_text_blocks.append(p_text)

    full_page_text = "\n\n".join(page_text_blocks)

    return DocumentPreviewResponse(
        document_id=doc["id"],
        filename=doc["filename"],
        access_level=AccessLevel(doc.get("access_level", "MEMBER")),
        size_bytes=doc.get("size_bytes", 0),
        chunk_count=doc.get("chunk_count", 0),
        current_page=target_page,
        total_pages=max_page,
        page_text=full_page_text,
        highlight_chunk_id=chunk_id,
        highlight_text=highlight_text,
        chunks_on_page=chunk_highlights,
    )
