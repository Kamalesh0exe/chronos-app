"""Application configuration using pydantic-settings.

All secrets should be supplied via a .env file (see .env.example).
"""

from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "Chronos AI — Enterprise Cognitive RAG"
    ENVIRONMENT: str = "development"
    ALLOW_ALL_ORIGINS: bool = True
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    # Qdrant Vector Store
    QDRANT_HOST: str = "http://localhost:6333"
    QDRANT_COLLECTION: str = "documents"

    # LLM & Embeddings
    GROQ_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.0-flash-lite"
    EMBEDDING_MODEL: str = "bge-small-en-v1.5"

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./dev.db"

    # MongoDB
    MONGODB_URL: str = "mongodb://localhost:27017"
    MONGODB_DB_NAME: str = "aetheris_rag"

    # JWT Security & Auth
    JWT_SECRET_KEY: str = "aetheris-super-secret-jwt-key-2026-production-ready"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
