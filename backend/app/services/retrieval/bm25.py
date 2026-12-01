"""BM25 sparse keyword retriever."""

from typing import List, Dict, Any, Tuple, Optional


class BM25Retriever:
    """In-memory BM25 index over documents."""

    def __init__(self):
        self.corpus: List[Dict[str, Any]] = []
        self._bm25 = None

    def index_chunks(self, chunks: List[Dict[str, Any]]):
        """Index a list of chunks, where each chunk has 'id', 'text', and 'metadata'."""
        self.corpus = chunks
        if not chunks:
            self._bm25 = None
            return

        tokenized_corpus = [doc["text"].lower().split() for doc in chunks]
        try:
            from rank_bm25 import BM25Okapi
            self._bm25 = BM25Okapi(tokenized_corpus)
        except ImportError:
            self._bm25 = None

    def search(
        self,
        query: str,
        top_k: int = 10,
        organization_id: Optional[str] = None,
        allowed_access_levels: Optional[List[str]] = None,
        document_id: Optional[str] = None,
    ) -> List[Tuple[str, float, Dict[str, Any]]]:
        """Search indexed chunks with BM25, filtered by organization and access level.
        
        Returns a list of (chunk_id, score, payload) tuples.
        """
        def matches_filters(meta: Dict[str, Any]) -> bool:
            if organization_id and meta.get("organization_id") and meta.get("organization_id") != organization_id:
                return False
            if allowed_access_levels and meta.get("access_level") and meta.get("access_level") not in allowed_access_levels:
                return False
            if document_id and meta.get("document_id") != document_id:
                return False
            return True

        if not self.corpus or self._bm25 is None:
            # Fallback simple keyword matching if rank_bm25 is not available
            query_tokens = set(query.lower().split())
            scored = []
            for item in self.corpus:
                meta = item.get("metadata", {})
                if not matches_filters(meta):
                    continue
                text_tokens = set(item["text"].lower().split())
                overlap = len(query_tokens.intersection(text_tokens))
                if overlap > 0:
                    scored.append((item["id"], float(overlap), meta))
            scored.sort(key=lambda x: x[1], reverse=True)
            return scored[:top_k]

        tokenized_query = query.lower().split()
        scores = self._bm25.get_scores(tokenized_query)
        scored_pairs = list(enumerate(scores))
        scored_pairs.sort(key=lambda x: x[1], reverse=True)

        results = []
        for idx, score in scored_pairs:
            if score > 0:
                doc = self.corpus[idx]
                payload = dict(doc.get("metadata", {}))
                if not matches_filters(payload):
                    continue
                payload["text"] = doc.get("text", "")
                results.append((doc["id"], float(score), payload))
                if len(results) >= top_k:
                    break
        return results

    def remove_document(self, document_id: str):
        """Remove chunks belonging to a document and rebuild BM25 index."""
        self.corpus = [
            item for item in self.corpus
            if item.get("metadata", {}).get("document_id") != document_id
        ]
        self.index_chunks(self.corpus)

    def clear(self):
        """Clear all indexed corpus chunks."""
        self.corpus = []
        self._bm25 = None



# Global in-memory BM25 index instance
bm25_index = BM25Retriever()

