from datetime import date, datetime

from pydantic import BaseModel

from app.core.constants import DietPreference, Goal


class DailyActivity(BaseModel):
    date: date
    photo_scans: int
    menu_logs: int
    water_logs: int


class AdminStats(BaseModel):
    """App-wide numbers for the admin dashboard. "Today" and the 7-day window use
    the admin's own timezone."""

    total_users: int
    admin_users: int
    new_users_7d: int
    active_users_7d: int
    total_meals: int
    photo_scans: int
    menu_logs: int
    photo_scans_today: int
    menu_logs_today: int
    photo_scans_7d: int
    water_logs: int
    water_litres: float
    suggestions: int
    skipped_meals: int
    menu_slots: int
    last_7_days: list[DailyActivity]


class AdminUserRow(BaseModel):
    id: int
    email: str
    preferred_name: str
    is_admin: bool
    goal: Goal
    diet_preference: DietPreference
    joined_at: datetime
    photo_scans: int
    menu_logs: int
    water_logs: int
    suggestions: int
    last_active_at: datetime | None
