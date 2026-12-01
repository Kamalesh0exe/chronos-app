"""Security, password hashing, JWT creation/verification, and RBAC utilities."""

from datetime import datetime, timedelta, timezone
from typing import Optional, List, Dict, Any
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt
from passlib.context import CryptContext
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.config import settings
from app.db.mongo import get_db

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
http_bearer = HTTPBearer(auto_error=False)

# Role Hierarchy Definition:
# ADMIN (Level 3): Can access documents marked MEMBER, MANAGER, ADMIN
# MANAGER (Level 2): Can access documents marked MEMBER, MANAGER
# MEMBER (Level 1): Can access documents marked MEMBER only
ROLE_HIERARCHY: Dict[str, List[str]] = {
    "ADMIN": ["ADMIN", "MANAGER", "MEMBER"],
    "MANAGER": ["MANAGER", "MEMBER"],
    "MEMBER": ["MEMBER"],
}


def get_password_hash(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against its bcrypt hash."""
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Encode payload into a signed JWT access token."""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return encoded_jwt


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and validate a JWT access token."""
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_allowed_access_levels_for_role(role: str) -> List[str]:
    """Return list of document access levels accessible to a user role."""
    normalized_role = role.upper() if role else "MEMBER"
    return ROLE_HIERARCHY.get(normalized_role, ["MEMBER"])


def can_user_assign_access_level(user_role: str, target_access_level: str) -> bool:
    """Verify if a user's role permits assigning a given document access level."""
    allowed = get_allowed_access_levels_for_role(user_role)
    return target_access_level.upper() in allowed


async def get_current_user(
    auth: Optional[HTTPAuthorizationCredentials] = Depends(http_bearer),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> Dict[str, Any]:
    """FastAPI dependency to extract and authenticate the current user from Bearer token."""
    if not auth or not auth.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please provide a valid Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(auth.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token: missing subject.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or account deactivated.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Attach organization information
    org = await db.organizations.find_one({"id": user.get("organization_id")})
    user["organization_name"] = org.get("name") if org else "Default Workspace"
    return user


async def get_active_user(
    auth: Optional[HTTPAuthorizationCredentials] = Depends(http_bearer),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> Dict[str, Any]:
    """Resolve current authenticated user, falling back to default org admin for dev/testing."""
    if auth and auth.credentials:
        try:
            return await get_current_user(auth=auth, db=db)
        except HTTPException:
            raise
        except Exception:
            pass

    # Fallback to default admin user for unauthenticated requests
    default_user = await db.users.find_one({"id": "user_admin_default"})
    if default_user:
        org = await db.organizations.find_one({"id": default_user.get("organization_id")})
        default_user["organization_name"] = org.get("name") if org else "Default Workspace"
        return default_user

    # Synthetic fallback if db is freshly created
    return {
        "id": "user_admin_default",
        "email": "admin@chronos.local",
        "full_name": "System Administrator",
        "role": "ADMIN",
        "organization_id": "org_default",
        "organization_name": "Default Workspace",
    }
