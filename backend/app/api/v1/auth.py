"""Authentication and User Profile endpoints with Multi-Tenant RBAC."""

import uuid
import re
from datetime import datetime, timezone
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db.mongo import get_db
from app.core.security import (
    get_password_hash,
    verify_password,
    create_access_token,
    get_current_user,
    get_allowed_access_levels_for_role,
)
from app.models.schemas import (
    UserSignUpRequest,
    UserLoginRequest,
    TokenResponse,
    UserProfileResponse,
    OrganizationResponse,
    CreateMemberRequest,
    UserRole,
    SignUpMode,
)

router = APIRouter()


def slugify(text: str) -> str:
    """Convert a name into a clean URL-friendly slug."""
    slug = re.sub(r"[^\w\s-]", "", text.lower()).strip()
    slug = re.sub(r"[-\s]+", "-", slug)
    return slug or f"org-{uuid.uuid4().hex[:6]}"


@router.get("/organizations", response_model=List[OrganizationResponse])
async def list_available_organizations(db: AsyncIOMotorDatabase = Depends(get_db)):
    """List all active organizations for users looking to join an existing organization."""
    cursor = db.organizations.find().sort("name", 1)
    orgs = await cursor.to_list(length=100)
    return [
        OrganizationResponse(
            id=o["id"],
            name=o["name"],
            slug=o.get("slug", ""),
            created_at=o.get("created_at"),
        )
        for o in orgs
    ]


@router.post("/signup", response_model=TokenResponse)
async def signup(request: UserSignUpRequest, db: AsyncIOMotorDatabase = Depends(get_db)):
    """Sign up a new user:
    - If creating a new organization: creator is ALWAYS and ONLY ADMIN.
    - If joining an existing organization: role can ONLY be MANAGER or MEMBER.
    """
    # Check if email is already registered
    existing_user = await db.users.find_one({"email": request.email.lower()})
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists. Please log in.",
        )

    mode = request.signup_mode

    if mode == SignUpMode.CREATE_ORG:
        org_name = (request.organization_name or "").strip()
        if not org_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Organization name is required to create a new workspace.",
            )

        org_slug = slugify(org_name)
        existing_org = await db.organizations.find_one({
            "$or": [
                {"slug": org_slug},
                {"name": re.compile(f"^{re.escape(org_name)}$", re.IGNORECASE)},
            ]
        })
        if existing_org:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"An organization with the name '{org_name}' already exists. Please choose another name or join it.",
            )

        org_id = f"org_{uuid.uuid4().hex[:12]}"
        org = {
            "id": org_id,
            "name": org_name,
            "slug": org_slug,
            "created_at": datetime.now(timezone.utc),
        }
        await db.organizations.insert_one(org)
        user_role = UserRole.ADMIN  # Organization creator is ALWAYS and ONLY Admin

    else:  # SignUpMode.JOIN_ORG
        # Joining an existing organization
        target_org_id = request.organization_id
        target_org_name = (request.organization_name or "").strip()

        org = None
        if target_org_id:
            org = await db.organizations.find_one({"id": target_org_id})
        if not org and target_org_name:
            org = await db.organizations.find_one({
                "$or": [
                    {"slug": slugify(target_org_name)},
                    {"name": re.compile(f"^{re.escape(target_org_name)}$", re.IGNORECASE)},
                ]
            })

        if not org:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Organization not found. Please select an existing organization to join or create a new one.",
            )

        # Enforce rule: Members joining an existing organization CANNOT register as ADMIN
        if request.role == UserRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Self-registration as ADMIN is not permitted for existing organizations. You may join as a MANAGER or MEMBER.",
            )

        # Allow MANAGER or MEMBER (default to MEMBER)
        if request.role == UserRole.MANAGER:
            user_role = UserRole.MANAGER
        else:
            user_role = UserRole.MEMBER

    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user_doc = {
        "id": user_id,
        "email": request.email.lower(),
        "full_name": request.full_name.strip(),
        "hashed_password": get_password_hash(request.password),
        "organization_id": org["id"],
        "role": user_role.value if hasattr(user_role, "value") else str(user_role),
        "created_at": datetime.now(timezone.utc),
    }

    await db.users.insert_one(user_doc)

    token = create_access_token({
        "sub": user_id,
        "email": user_doc["email"],
        "role": user_doc["role"],
        "organization_id": org["id"],
    })

    user_profile = UserProfileResponse(
        id=user_id,
        email=user_doc["email"],
        full_name=user_doc["full_name"],
        role=UserRole(user_doc["role"]),
        organization_id=org["id"],
        organization_name=org["name"],
        created_at=user_doc["created_at"],
    )

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=user_profile,
    )


@router.post("/login", response_model=TokenResponse)
async def login(request: UserLoginRequest, db: AsyncIOMotorDatabase = Depends(get_db)):
    """Authenticate with email and password, returning JWT and profile details."""
    user = await db.users.find_one({"email": request.email.lower()})
    if not user or not verify_password(request.password, user.get("hashed_password", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    org = await db.organizations.find_one({"id": user.get("organization_id")})
    org_name = org.get("name") if org else "Default Workspace"

    token = create_access_token({
        "sub": user["id"],
        "email": user["email"],
        "role": user["role"],
        "organization_id": user.get("organization_id"),
    })

    user_profile = UserProfileResponse(
        id=user["id"],
        email=user["email"],
        full_name=user.get("full_name", user["email"].split("@")[0]),
        role=UserRole(user.get("role", "MEMBER")),
        organization_id=user.get("organization_id", "default"),
        organization_name=org_name,
        created_at=user.get("created_at"),
    )

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=user_profile,
    )


@router.get("/me", response_model=UserProfileResponse)
async def get_my_profile(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Fetch current user's profile and active organization context."""
    return UserProfileResponse(
        id=current_user["id"],
        email=current_user["email"],
        full_name=current_user.get("full_name", ""),
        role=UserRole(current_user.get("role", "MEMBER")),
        organization_id=current_user.get("organization_id", "default"),
        organization_name=current_user.get("organization_name", "Default Workspace"),
        created_at=current_user.get("created_at"),
    )


@router.get("/members", response_model=List[UserProfileResponse])
async def list_organization_members(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """List all team members inside the current user's organization."""
    cursor = db.users.find({"organization_id": current_user["organization_id"]}).sort("created_at", 1)
    users = await cursor.to_list(length=100)

    org_name = current_user.get("organization_name", "Default Workspace")
    return [
        UserProfileResponse(
            id=u["id"],
            email=u["email"],
            full_name=u.get("full_name", ""),
            role=UserRole(u.get("role", "MEMBER")),
            organization_id=u["organization_id"],
            organization_name=org_name,
            created_at=u.get("created_at"),
        )
        for u in users
    ]


@router.post("/members", response_model=UserProfileResponse)
async def add_organization_member(
    request: CreateMemberRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Create a new user within the current user's organization (Admin or Manager only)."""
    user_role = current_user.get("role", "MEMBER").upper()
    if user_role not in ["ADMIN", "MANAGER"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Admins and Managers can add new members.",
        )

    if user_role == "MANAGER" and request.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Managers cannot create Admin accounts.",
        )

    existing = await db.users.find_one({"email": request.email.lower()})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )

    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user_doc = {
        "id": user_id,
        "email": request.email.lower(),
        "full_name": request.full_name.strip(),
        "hashed_password": get_password_hash(request.password),
        "organization_id": current_user["organization_id"],
        "role": request.role.value,
        "created_at": datetime.now(timezone.utc),
    }

    await db.users.insert_one(user_doc)
    return UserProfileResponse(
        id=user_id,
        email=user_doc["email"],
        full_name=user_doc["full_name"],
        role=request.role,
        organization_id=current_user["organization_id"],
        organization_name=current_user.get("organization_name"),
        created_at=user_doc["created_at"],
    )
