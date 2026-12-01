"""Hybrid retrieval combining Dense Vector and BM25 Sparse Search using Reciprocal Rank Fusion (RRF)."""

from typing import List, Dict, Any, Tuple


def reciprocal_rank_fusion(
    vector_results: List[Tuple[str, float, Dict[str, Any]]],
    bm25_results: List[Tuple[str, float, Dict[str, Any]]],
    k: int = 60,
    top_k: int = 20,
) -> List[Tuple[str, float, Dict[str, Any]]]:
    """Merge ranked results from multiple retrievers using Reciprocal Rank Fusion.
    
    RRF score = 1.0 / (k + rank)
    """
    scores: Dict[str, float] = {}
    payloads: Dict[str, Dict[str, Any]] = {}

    # Accumulate RRF scores from dense vector results
    for rank, (chunk_id, _, payload) in enumerate(vector_results):
        scores[chunk_id] = scores.get(chunk_id, 0.0) + (1.0 / (k + rank + 1))
        payloads[chunk_id] = payload

    # Accumulate RRF scores from BM25 sparse results
    for rank, (chunk_id, _, payload) in enumerate(bm25_results):
        scores[chunk_id] = scores.get(chunk_id, 0.0) + (1.0 / (k + rank + 1))
        if chunk_id not in payloads:
            payloads[chunk_id] = payload

    # Sort candidates by combined RRF score
    sorted_items = sorted(scores.items(), key=lambda item: item[1], reverse=True)

    fused_results: List[Tuple[str, float, Dict[str, Any]]] = []
    for chunk_id, rrf_score in sorted_items[:top_k]:
        fused_results.append((chunk_id, rrf_score, payloads[chunk_id]))

    return fused_results

