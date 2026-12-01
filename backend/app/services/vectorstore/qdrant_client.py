"""Qdrant vector store client wrapper and collection management."""

from typing import List, Dict, Any, Tuple, Optional
from qdrant_client import QdrantClient
from qdrant_client.http.models import (
    Distance,
    VectorParams,
    PointStruct,
    Filter,
)

from app.core.config import settings
from app.services.ingestion.chunk import DocumentChunk

# Initialize client using URL
client = QdrantClient(url=settings.QDRANT_HOST)

# bge-small-en-v1.5 embedding dimension is 384
EMBEDDING_DIM = 384


def check_qdrant_health() -> bool:
    """Ping Qdrant server to check availability."""
    try:
        client.get_collections()
        return True
    except Exception:
        return False


def ensure_collection(collection_name: Optional[str] = None) -> None:
    """Create collection if it does not already exist."""
    name = collection_name or settings.QDRANT_COLLECTION
    try:
        collections = client.get_collections().collections
        exists = any(col.name == name for col in collections)
        if not exists:
            client.create_collection(
                collection_name=name,
                vectors_config=VectorParams(
                    size=EMBEDDING_DIM,
                    distance=Distance.COSINE,
                ),
            )
    except Exception as e:
        print(f"[Qdrant] Warning: Could not connect or ensure collection: {e}")


def upsert_chunks(chunks: List[DocumentChunk], collection_name: Optional[str] = None) -> bool:
    """Insert or update document chunks in Qdrant collection.
    
    Returns True if successfully upserted to Qdrant, False if Qdrant was unavailable.
    """
    name = collection_name or settings.QDRANT_COLLECTION
    ensure_collection(name)

    points: List[PointStruct] = []
    for chunk in chunks:
        if chunk.embedding is None:
            raise ValueError(f"Chunk {chunk.id} does not have an embedding.")
        
        payload = dict(chunk.metadata)
        payload["text"] = chunk.text

        points.append(
            PointStruct(
                id=chunk.id,
                vector=chunk.embedding,
                payload=payload,
            )
        )

    if points:
        try:
            client.upsert(
                collection_name=name,
                points=points,
            )
            return True
        except Exception as e:
            print(f"[Qdrant] Warning: Upsert failed (is Qdrant running on {settings.QDRANT_HOST}?): {e}")
            return False
    return True


def search_vectors(
    query_vector: List[float],
    top_k: int = 5,
    collection_name: Optional[str] = None,
    query_filter: Optional[Filter] = None,
    organization_id: Optional[str] = None,
    allowed_access_levels: Optional[List[str]] = None,
    document_id: Optional[str] = None,
) -> List[Tuple[str, float, Dict[str, Any]]]:
    """Execute dense vector similarity search against Qdrant with tenant and role filtering."""
    name = collection_name or settings.QDRANT_COLLECTION
    try:
        from qdrant_client.http import models

        ensure_collection(name)

        # Build tenant and RBAC filter
        must_conditions = []
        if organization_id:
            must_conditions.append(
                models.FieldCondition(
                    key="organization_id",
                    match=models.MatchValue(value=organization_id),
                )
            )
        if allowed_access_levels:
            must_conditions.append(
                models.FieldCondition(
                    key="access_level",
                    match=models.MatchAny(any=allowed_access_levels),
                )
            )
        if document_id:
            must_conditions.append(
                models.FieldCondition(
                    key="document_id",
                    match=models.MatchValue(value=document_id),
                )
            )

        if query_filter and hasattr(query_filter, "must") and query_filter.must:
            must_conditions.extend(query_filter.must)

        effective_filter = models.Filter(must=must_conditions) if must_conditions else query_filter

        if hasattr(client, "query_points"):
            response = client.query_points(
                collection_name=name,
                query=query_vector,
                limit=top_k,
                query_filter=effective_filter,
            )
            hits = response.points
        elif hasattr(client, "search"):
            hits = client.search(
                collection_name=name,
                query_vector=query_vector,
                limit=top_k,
                query_filter=effective_filter,
            )
        else:
            hits = []

        return [(str(hit.id), float(hit.score), hit.payload or {}) for hit in hits]
    except Exception as e:
        print(f"[Qdrant] Search failed: {e}")
        return []


def delete_document_points(document_id: str, collection_name: Optional[str] = None) -> bool:
    """Delete all points associated with a specific document_id."""
    name = collection_name or settings.QDRANT_COLLECTION
    try:
        from qdrant_client.http import models

        ensure_collection(name)
        client.delete(
            collection_name=name,
            points_selector=models.FilterSelector(
                filter=models.Filter(
                    must=[
                        models.FieldCondition(
                            key="document_id",
                            match=models.MatchValue(value=document_id),
                        ),
                    ]
                )
            ),
        )
        print(f"[Qdrant] Successfully deleted points for document_id={document_id}")
        return True
    except Exception as e:
        print(f"[Qdrant] Warning: Failed to delete points for doc {document_id}: {e}")
        return False


def sync_collection_with_valid_documents(valid_doc_ids: List[str], collection_name: Optional[str] = None) -> int:
    """Delete all points whose document_id is not in valid_doc_ids.
    
    Returns count of removed points.
    """
    name = collection_name or settings.QDRANT_COLLECTION
    try:
        from qdrant_client.http import models

        ensure_collection(name)
        scroll_res, _ = client.scroll(collection_name=name, limit=1000, with_payload=True)
        deleted_count = 0
        valid_set = set(valid_doc_ids)

        orphan_doc_ids = set()
        for point in scroll_res:
            if point.payload:
                doc_id = point.payload.get("document_id")
                if doc_id and doc_id not in valid_set:
                    orphan_doc_ids.add(doc_id)

        for orphan_id in orphan_doc_ids:
            client.delete(
                collection_name=name,
                points_selector=models.FilterSelector(
                    filter=models.Filter(
                        must=[
                            models.FieldCondition(
                                key="document_id",
                                match=models.MatchValue(value=orphan_id),
                            ),
                        ]
                    )
                ),
            )
            deleted_count += 1
            print(f"[Qdrant Sync] Purged orphaned points for doc_id={orphan_id}")

        return deleted_count
    except Exception as e:
        print(f"[Qdrant Sync] Failed: {e}")
        return 0


def load_all_chunks_for_bm25(collection_name: Optional[str] = None) -> List[Dict[str, Any]]:
    """Retrieve all chunks from Qdrant with offset pagination to populate/rebuild BM25 index."""
    name = collection_name or settings.QDRANT_COLLECTION
    try:
        ensure_collection(name)
        items = []
        offset = None
        while True:
            scroll_res, offset = client.scroll(
                collection_name=name,
                limit=100,
                offset=offset,
                with_payload=True,
            )
            for point in scroll_res:
                if point.payload and "text" in point.payload:
                    items.append({
                        "id": str(point.id),
                        "text": point.payload["text"],
                        "metadata": {k: v for k, v in point.payload.items() if k != "text"},
                    })
            if offset is None:
                break
        return items
    except Exception as e:
        print(f"[Qdrant] Could not load chunks for BM25: {e}")
        return []


