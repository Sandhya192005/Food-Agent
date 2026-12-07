from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.admin import AdminStats, AdminUserRow
from app.services import admin_service

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get(
    "/stats",
    response_model=AdminStats,
    summary="App-wide usage numbers (admin only)",
    description="Users, photo scans, menu logs, water and suggestions, with today and "
    "the last 7 days counted in the admin's own timezone.",
)
def get_stats(
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminStats:
    return admin_service.get_stats(db, admin)


@router.get(
    "/users",
    response_model=list[AdminUserRow],
    summary="Every user with their activity counts (admin only)",
)
def list_users(
    admin: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> list[AdminUserRow]:
    return admin_service.list_users(db)
