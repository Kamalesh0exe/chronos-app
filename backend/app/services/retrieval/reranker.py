"""Cross-encoder reranker using FlashRank (CPU-optimized, low latency)."""

from typing import List, Dict, Any, Tuple

_ranker = None


def get_reranker():
    """Lazy load FlashRank Ranker instance."""
    global _ranker
    if _ranker is None:
        try:
            from flashrank import Ranker
            _ranker = Ranker(model_name="ms-marco-TinyBERT-L-2-v2")
        except Exception as e:
            print(f"[Reranker] FlashRank initialization warning: {e}")
            _ranker = None
    return _ranker


def rerank_results(
    query: str,
    candidates: List[Tuple[str, float, Dict[str, Any]]],
    top_k: int = 5,
) -> List[Tuple[str, float, Dict[str, Any]]]:
    """Rerank retrieved candidate chunks using a cross-encoder model."""
    if not candidates:
        return []

    ranker = get_reranker()
    if ranker is not None:
        try:
            from flashrank import RerankRequest
            passages = [
                {
                    "id": c[0],
                    "text": c[2].get("text", ""),
                    "meta": c[2],
                }
                for c in candidates
            ]
            rerank_request = RerankRequest(query=query, passages=passages)
            results = ranker.rerank(rerank_request)

            reranked: List[Tuple[str, float, Dict[str, Any]]] = []
            for item in results[:top_k]:
                reranked.append((
                    str(item["id"]),
                    float(item.get("score", 0.0)),
                    item.get("meta", {}),
                ))
            return reranked
        except Exception as e:
            print(f"[Reranker] FlashRank error: {e}. Falling back to original ranking.")

    # Fallback to original order if reranker is unavailable
    return candidates[:top_k]

