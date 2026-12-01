"""Embedding generation using FastEmbed (bge-small-en-v1.5)."""

from typing import List, Optional

_model = None


def get_embedding_model():
    """Lazy load the FastEmbed model to save memory until needed."""
    global _model
    if _model is None:
        try:
            from fastembed import TextEmbedding
            # bge-small-en-v1.5 generates 384-dimensional dense vectors
            _model = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")
        except Exception as e:
            print(f"[Embedder] FastEmbed model loading error: {e}")
            return None
    return _model


def embed_texts(texts: List[str]) -> List[List[float]]:
    """Generate dense embeddings for a list of text strings."""
    if not texts:
        return []

    model = get_embedding_model()
    if model is not None:
        try:
            embeddings_generator = model.embed(texts)
            return [emb.tolist() for emb in embeddings_generator]
        except Exception as e:
            print(f"[Embedder] FastEmbed execution error: {e}")

    # Fallback dummy embedding (384-dimensional zeros) for offline dev testing
    print("[Embedder] Warning: Using fallback zero-embeddings (model not loaded).")
    return [[0.0] * 384 for _ in texts]


def embed_single_query(query: str) -> List[float]:
    """Generate embedding for a single search query."""
    embeddings = embed_texts([query])
    return embeddings[0] if embeddings else [0.0] * 384

