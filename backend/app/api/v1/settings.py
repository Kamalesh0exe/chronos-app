"""Pipeline configuration and runtime settings endpoints."""

from fastapi import APIRouter
from app.models.schemas import PipelineSettings

router = APIRouter()

# In-memory settings instance for runtime adjustments
_current_settings = PipelineSettings()


@router.get("/", response_model=PipelineSettings)
async def get_settings():
    """Retrieve current RAG pipeline configuration."""
    return _current_settings


@router.put("/", response_model=PipelineSettings)
async def update_settings(new_settings: PipelineSettings):
    """Update RAG pipeline configuration parameters."""
    global _current_settings
    _current_settings = new_settings
    return _current_settings

