"""Document ingestion pipeline: extraction -> chunking -> embedding -> vectorstore."""

import uuid
from typing import List, Dict, Any
from app.services.ingestion.chunk import DocumentChunk
from app.services.ingestion.loader import load_file_content
from app.services.ingestion.embedder import embed_texts
from app.services.vectorstore.qdrant_client import upsert_chunks
from app.services.retrieval.bm25 import bm25_index


def split_text_into_chunks(text: str, chunk_size: int = 600, chunk_overlap: int = 60) -> List[str]:
    """Split text recursively using langchain or a robust built-in fallback."""
    try:
        from langchain_text_splitters import RecursiveCharacterTextSplitter
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            separators=["\n\n", "\n", " ", ""],
        )
        return splitter.split_text(text)
    except ImportError:
        # Fallback pure-Python recursive text splitter
        chunks = []
        start = 0
        text_len = len(text)
        while start < text_len:
            end = min(start + chunk_size, text_len)
            chunk = text[start:end].strip()
            if chunk:
                chunks.append(chunk)
            start += max(1, chunk_size - chunk_overlap)
        return chunks


def process_and_ingest_document(
    content: bytes,
    filename: str,
    document_id: str,
    chunk_size: int = 1000,
    chunk_overlap: int = 120,
    collection_name: str = "documents",
    organization_id: str = "org_default",
    access_level: str = "MEMBER",
) -> List[DocumentChunk]:
    """Ingest a document end-to-end:
    1. Parse text and page numbers
    2. Split into semantic chunks
    3. Attach tenant and RBAC metadata
    4. Compute embeddings
    5. Store in Qdrant & BM25 index
    """
    pages = load_file_content(content, filename)
    all_chunks: List[DocumentChunk] = []
    chunk_counter = 0

    for page_text, page_num in pages:
        text_slices = split_text_into_chunks(page_text, chunk_size=chunk_size, chunk_overlap=chunk_overlap)
        for slice_text in text_slices:
            # Deterministic UUID per document and chunk index prevents duplicate points on re-indexing
            chunk_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, f"{document_id}_{chunk_counter}"))
            metadata: Dict[str, Any] = {
                "document_id": document_id,
                "filename": filename,
                "organization_id": organization_id,
                "access_level": access_level,
                "page_number": page_num,
                "chunk_index": chunk_counter,
                "char_count": len(slice_text),
            }
            all_chunks.append(
                DocumentChunk(
                    id=chunk_id,
                    text=slice_text,
                    metadata=metadata,
                )
            )
            chunk_counter += 1

    if all_chunks:
        # Compute embeddings for all chunks in batch
        texts_to_embed = [c.text for c in all_chunks]
        embeddings = embed_texts(texts_to_embed)
        for chunk, emb in zip(all_chunks, embeddings):
            chunk.embedding = emb

        # Store in Qdrant (gracefully handles if offline)
        upsert_chunks(all_chunks, collection_name=collection_name)

        # Index in BM25 in-memory keyword search
        bm25_items = [
            {"id": c.id, "text": c.text, "metadata": c.metadata}
            for c in all_chunks
        ]
        bm25_index.index_chunks(bm25_index.corpus + bm25_items)

    return all_chunks
