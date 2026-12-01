"""Migration script to migrate data from SQLite (dev.db) to MongoDB and update Qdrant payloads."""

import sqlite3
import asyncio
from datetime import datetime, timezone
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from qdrant_client import QdrantClient

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

MONGO_URL = "mongodb://localhost:27017"
DB_NAME = "aetheris_rag"
QDRANT_URL = "http://localhost:6333"
SQLITE_PATH = "backend/dev.db"


async def run_migration():
    print("[Migration] Starting SQLite to MongoDB migration...")
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]

    # 1. Initialize Default Organization
    org_id = "org_default"
    org = await db.organizations.find_one({"id": org_id})
    if not org:
        org = {
            "id": org_id,
            "name": "Default Workspace",
            "slug": "default-workspace",
            "created_at": datetime.now(timezone.utc),
        }
        await db.organizations.insert_one(org)
        print(f"[Migration] Created default organization: {org['name']} ({org['id']})")
    else:
        print(f"[Migration] Organization {org['name']} already exists.")

    # 2. Initialize Default Admin User
    admin_id = "user_admin_default"
    admin_user = await db.users.find_one({"id": admin_id})
    if not admin_user:
        admin_user = {
            "id": admin_id,
            "email": "admin@aetheris.local",
            "full_name": "System Administrator",
            "hashed_password": pwd_context.hash("admin123"),
            "organization_id": org_id,
            "role": "ADMIN",
            "created_at": datetime.now(timezone.utc),
        }
        await db.users.insert_one(admin_user)
        print(f"[Migration] Created default admin user: {admin_user['email']} (password: admin123)")
    else:
        print(f"[Migration] Admin user {admin_user['email']} already exists.")

    # 3. Read SQLite dev.db
    sqlite_conn = sqlite3.connect(SQLITE_PATH)
    cur = sqlite_conn.cursor()

    # Migrate Documents
    try:
        cur.execute("SELECT id, filename, size_bytes, content_type, chunk_count, uploaded_at FROM documents")
        docs = cur.fetchall()
        migrated_docs = 0
        for doc in docs:
            doc_id, filename, size_bytes, content_type, chunk_count, uploaded_at_str = doc
            existing = await db.documents.find_one({"id": doc_id})
            if not existing:
                try:
                    uploaded_at = datetime.fromisoformat(uploaded_at_str)
                except Exception:
                    uploaded_at = datetime.now(timezone.utc)

                doc_record = {
                    "id": doc_id,
                    "filename": filename,
                    "size_bytes": size_bytes,
                    "content_type": content_type or "text/plain",
                    "chunk_count": chunk_count,
                    "organization_id": org_id,
                    "access_level": "MEMBER",  # Base access tier - visible to all
                    "uploaded_by": admin_id,
                    "uploaded_at": uploaded_at,
                }
                await db.documents.insert_one(doc_record)
                migrated_docs += 1
        print(f"[Migration] Migrated {migrated_docs} document(s) from SQLite to MongoDB.")
    except Exception as e:
        print(f"[Migration] Notice during documents migration: {e}")

    # Migrate Chat History
    try:
        cur.execute("SELECT id, conversation_id, role, content, created_at FROM chat_history")
        chats = cur.fetchall()
        migrated_chats = 0
        for chat in chats:
            c_id, conv_id, role, content, created_at_str = chat
            existing = await db.chat_history.find_one({"id": c_id})
            if not existing:
                try:
                    created_at = datetime.fromisoformat(created_at_str)
                except Exception:
                    created_at = datetime.now(timezone.utc)

                chat_record = {
                    "id": c_id,
                    "conversation_id": conv_id,
                    "role": role,
                    "content": content,
                    "organization_id": org_id,
                    "user_id": admin_id,
                    "created_at": created_at,
                }
                await db.chat_history.insert_one(chat_record)
                migrated_chats += 1
        print(f"[Migration] Migrated {migrated_chats} chat history record(s) from SQLite to MongoDB.")
    except Exception as e:
        print(f"[Migration] Notice during chat_history migration: {e}")

    sqlite_conn.close()

    # 4. Update Qdrant points with organization_id and access_level
    try:
        qdrant = QdrantClient(QDRANT_URL)
        cols = qdrant.get_collections().collections
        if any(c.name == "documents" for c in cols):
            offset = None
            total_updated = 0
            while True:
                points, offset = qdrant.scroll("documents", limit=100, offset=offset, with_payload=True)
                if not points:
                    break
                for p in points:
                    payload = dict(p.payload or {})
                    needs_update = False
                    if "organization_id" not in payload:
                        payload["organization_id"] = org_id
                        needs_update = True
                    if "access_level" not in payload:
                        payload["access_level"] = "MEMBER"
                        needs_update = True
                    if needs_update:
                        qdrant.set_payload("documents", payload=payload, points=[p.id])
                        total_updated += 1
                if offset is None:
                    break
            print(f"[Migration] Updated {total_updated} points in Qdrant with organization_id and access_level payload.")
    except Exception as e:
        print(f"[Migration] Notice during Qdrant points update: {e}")

    client.close()
    print("[Migration] SQLite to MongoDB migration complete!")


if __name__ == "__main__":
    asyncio.run(run_migration())
