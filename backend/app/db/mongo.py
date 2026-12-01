"""MongoDB connection management and database client with Motor (asyncio).

Purely local database storage - no external cloud or AWS services.
"""

from typing import Optional
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from app.core.config import settings

class MongoDBManager:
    client: Optional[AsyncIOMotorClient] = None
    db: Optional[AsyncIOMotorDatabase] = None

mongo_manager = MongoDBManager()


async def connect_to_mongo():
    """Establish async connection to MongoDB and ensure indexes exist."""
    print(f"[MongoDB] Connecting to {settings.MONGODB_URL} (Database: {settings.MONGODB_DB_NAME})...")
    mongo_manager.client = AsyncIOMotorClient(
        settings.MONGODB_URL,
        serverSelectionTimeoutMS=5000,
    )
    mongo_manager.db = mongo_manager.client[settings.MONGODB_DB_NAME]

    # Verify connectivity
    await mongo_manager.db.command("ping")
    print(f"[MongoDB] Connected successfully to database '{settings.MONGODB_DB_NAME}'.")

    # Ensure required indexes
    try:
        # Users indexes
        await mongo_manager.db.users.create_index("email", unique=True)
        await mongo_manager.db.users.create_index("organization_id")
        await mongo_manager.db.users.create_index("id", unique=True)

        # Organizations indexes
        await mongo_manager.db.organizations.create_index("slug", unique=True)
        await mongo_manager.db.organizations.create_index("id", unique=True)

        # Documents indexes
        await mongo_manager.db.documents.create_index("id", unique=True)
        await mongo_manager.db.documents.create_index("organization_id")
        await mongo_manager.db.documents.create_index("access_level")

        # Chat history indexes
        await mongo_manager.db.chat_history.create_index("conversation_id")
        await mongo_manager.db.chat_history.create_index("organization_id")
        print("[MongoDB] Collections and indexes initialized.")
    except Exception as e:
        print(f"[MongoDB] Notice while creating indexes: {e}")


async def close_mongo_connection():
    """Close MongoDB connection gracefully."""
    if mongo_manager.client:
        mongo_manager.client.close()
        print("[MongoDB] Connection closed.")


async def get_db() -> AsyncIOMotorDatabase:
    """FastAPI dependency to inject the active MongoDB database."""
    if mongo_manager.db is None:
        # Lazy fallback connection if lifespan didn't initialize
        await connect_to_mongo()
    return mongo_manager.db
