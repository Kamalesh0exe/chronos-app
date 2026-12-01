"""Aggregator router for API v1."""

from fastapi import APIRouter
from app.api.v1 import health, auth, documents, chat, settings, evaluate

api_router = APIRouter()

api_router.include_router(health.router, tags=["Health"])
api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(documents.router, prefix="/documents", tags=["Documents"])
api_router.include_router(chat.router, prefix="/chat", tags=["Chat"])
api_router.include_router(settings.router, prefix="/settings", tags=["Settings"])
api_router.include_router(evaluate.router, prefix="/evaluate", tags=["Evaluation"])
