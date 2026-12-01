"""Health check endpoint."""

from fastapi import APIRouter
from app.models.schemas import HealthResponse
from app.services.vectorstore.qdrant_client import check_qdrant_health

router = APIRouter()


@router.get("/health", response_model=HealthResponse)
async def health_check():
    qdrant_ok = check_qdrant_health()
    return HealthResponse(
        status="healthy",
        version="0.1.0",
        services={
            "api": "ok",
            "qdrant": "connected" if qdrant_ok else "disconnected",
        },
    )

