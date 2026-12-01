"""Unified Retrieval Service orchestrating Vector, BM25, Hybrid, and Reranking."""

import time
from typing import List, Dict, Any, Tuple, Optional
from app.services.ingestion.embedder import embed_single_query
from app.services.vectorstore.qdrant_client import search_vectors
from app.services.retrieval.bm25 import bm25_index
from app.services.retrieval.hybrid import reciprocal_rank_fusion
from app.services.retrieval.reranker import rerank_results


def deduplicate_chunks(chunks: List[Tuple[str, float, Dict[str, Any]]]) -> List[Tuple[str, float, Dict[str, Any]]]:
    """Ensure no duplicate chunks are returned in candidates or final results."""
    seen = set()
    unique = []
    for chunk in chunks:
        cid, score, payload = chunk
        key = (payload.get("document_id"), payload.get("chunk_index"))
        if None in key:
            key = payload.get("text", "")[:120].strip()
        if key not in seen:
            seen.add(key)
            unique.append(chunk)
    return unique


def retrieve_relevant_chunks(
    query: str,
    strategy: str = "hybrid",  # "vector", "bm25", "hybrid"
    use_reranker: bool = True,
    top_k: int = 5,
    top_k_initial: int = 20,
    organization_id: Optional[str] = None,
    allowed_access_levels: Optional[List[str]] = None,
    document_id: Optional[str] = None,
) -> Tuple[List[Tuple[str, float, Dict[str, Any]]], Dict[str, float]]:
    """Execute multi-stage retrieval with tenant isolation and role-based filtering."""
    metrics: Dict[str, float] = {}
    start_retrieval = time.perf_counter()

    vector_results: List[Tuple[str, float, Dict[str, Any]]] = []
    bm25_results: List[Tuple[str, float, Dict[str, Any]]] = []

    if strategy in ["vector", "hybrid"]:
        query_vector = embed_single_query(query)
        vector_results = search_vectors(
            query_vector=query_vector,
            top_k=top_k_initial,
            organization_id=organization_id,
            allowed_access_levels=allowed_access_levels,
            document_id=document_id,
        )

    if strategy in ["bm25", "hybrid"]:
        bm25_results = bm25_index.search(
            query=query,
            top_k=top_k_initial,
            organization_id=organization_id,
            allowed_access_levels=allowed_access_levels,
            document_id=document_id,
        )

    # Combine or select results
    if strategy == "hybrid":
        candidates = reciprocal_rank_fusion(
            vector_results=vector_results,
            bm25_results=bm25_results,
            top_k=top_k_initial,
        )
    elif strategy == "bm25":
        candidates = bm25_results[:top_k_initial]
    else:  # "vector"
        candidates = vector_results[:top_k_initial]

    candidates = deduplicate_chunks(candidates)
    metrics["retrieval_ms"] = (time.perf_counter() - start_retrieval) * 1000

    # Reranking stage
    start_rerank = time.perf_counter()
    if use_reranker and candidates:
        final_results = rerank_results(query=query, candidates=candidates, top_k=top_k)
        final_results = deduplicate_chunks(final_results)
    else:
        final_results = candidates[:top_k]

    metrics["rerank_ms"] = (time.perf_counter() - start_rerank) * 1000
    print(f"[Retrieval] Query: '{query}' | Vector hits: {len(vector_results)} | BM25 hits: {len(bm25_results)} | Final: {len(final_results)}")
    return final_results, metrics


