"""FastAPI application entry point with MongoDB lifecycle management."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.db.mongo import connect_to_mongo, close_mongo_connection, get_db
from app.services.vectorstore.qdrant_client import (
    sync_collection_with_valid_documents,
    load_all_chunks_for_bm25,
)
from app.services.retrieval.bm25 import bm25_index
from app.api.v1.router import api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 1. Connect to MongoDB and initialize collections & indexes
    await connect_to_mongo()

    # 2. Sync Qdrant vector store and restore BM25 in-memory index from MongoDB documents
    try:
        db = await get_db()
        cursor = db.documents.find({}, {"id": 1})
        valid_doc_ids = [doc["id"] async for doc in cursor]
        print(f"[Startup] Found {len(valid_doc_ids)} active document(s) in MongoDB.")

        # Purge orphaned vectors from Qdrant
        sync_collection_with_valid_documents(valid_doc_ids)

        # Load active chunks into in-memory BM25 index
        chunks = load_all_chunks_for_bm25()
        bm25_index.index_chunks(chunks)
        print(f"[Startup] Restored BM25 index with {len(chunks)} chunk(s).")
    except Exception as e:
        print(f"[Startup] Warning during Qdrant/BM25 sync: {e}")

    yield

    # 3. Gracefully disconnect MongoDB
    await close_mongo_connection()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# CORS configuration
# Explicit origins & regex pattern to allow all localhost/127.0.0.1 ports safely with credentials
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# Include API routers
app.include_router(api_router, prefix="/api/v1")


@app.get("/health")
async def root_health():
    return {"status": "healthy"}
