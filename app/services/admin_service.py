"""Read-only, app-wide numbers for the admin dashboard."""

from collections import defaultdict
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.constants import MEAL_SOURCE_MENU_TEMPLATE, MEAL_SOURCE_PHOTO
from app.db.base import ensure_utc
from app.models.meal import Meal
from app.models.menu import WeeklyMenu
from app.models.recommendation import RecommendationLog
from app.models.skipped_meal import SkippedMeal
from app.models.user import User
from app.models.water import WaterLog
from app.schemas.admin import AdminStats, AdminUserRow, DailyActivity
from app.services.timezone_utils import local_day_bounds_utc, user_timezone

ACTIVITY_DAYS = 7

# Deleted meals are soft-deleted (deleted_at set), so they never count.
_LIVE_MEAL = Meal.deleted_at.is_(None)


def _count(db: Session, stmt) -> int:
    return int(db.execute(stmt).scalar_one() or 0)


def get_stats(db: Session, admin: User, now: datetime | None = None) -> AdminStats:
    now = now or datetime.now(UTC)
    tz = user_timezone(admin)
    today_start, _ = local_day_bounds_utc(admin, now)
    window_start = today_start - timedelta(days=ACTIVITY_DAYS - 1)

    def meals(source: str, since: datetime | None = None) -> int:
        stmt = select(func.count(Meal.id)).where(_LIVE_MEAL, Meal.source == source)
        if since is not None:
            stmt = stmt.where(Meal.captured_at >= since)
        return _count(db, stmt)

    active_ids = set(
        db.execute(
            select(Meal.user_id).where(_LIVE_MEAL, Meal.captured_at >= window_start)
        ).scalars()
    ) | set(
        db.execute(select(WaterLog.user_id).where(WaterLog.logged_at >= window_start)).scalars()
    )

    # Per-day activity in the admin's timezone, oldest day first.
    days: dict[date, dict[str, int]] = {
        (now.astimezone(tz).date() - timedelta(days=offset)): defaultdict(int)
        for offset in range(ACTIVITY_DAYS - 1, -1, -1)
    }
    for captured_at, source in db.execute(
        select(Meal.captured_at, Meal.source).where(_LIVE_MEAL, Meal.captured_at >= window_start)
    ):
        day = ensure_utc(captured_at).astimezone(tz).date()
        if day in days:
            key = "photo_scans" if source == MEAL_SOURCE_PHOTO else "menu_logs"
            days[day][key] += 1
    for (logged_at,) in db.execute(
        select(WaterLog.logged_at).where(WaterLog.logged_at >= window_start)
    ):
        day = ensure_utc(logged_at).astimezone(tz).date()
        if day in days:
            days[day]["water_logs"] += 1

    water_ml = _count(db, select(func.coalesce(func.sum(WaterLog.amount_ml), 0)))

    return AdminStats(
        total_users=_count(db, select(func.count(User.id)).where(User.is_active.is_(True))),
        admin_users=_count(
            db,
            select(func.count(User.id)).where(User.is_active.is_(True), User.is_admin.is_(True)),
        ),
        new_users_7d=_count(
            db,
            select(func.count(User.id)).where(
                User.is_active.is_(True), User.created_at >= window_start
            ),
        ),
        active_users_7d=len(active_ids),
        total_meals=_count(db, select(func.count(Meal.id)).where(_LIVE_MEAL)),
        photo_scans=meals(MEAL_SOURCE_PHOTO),
        menu_logs=meals(MEAL_SOURCE_MENU_TEMPLATE),
        photo_scans_today=meals(MEAL_SOURCE_PHOTO, today_start),
        menu_logs_today=meals(MEAL_SOURCE_MENU_TEMPLATE, today_start),
        photo_scans_7d=meals(MEAL_SOURCE_PHOTO, window_start),
        water_logs=_count(db, select(func.count(WaterLog.id))),
        water_litres=round(water_ml / 1000, 1),
        suggestions=_count(db, select(func.count(RecommendationLog.id))),
        skipped_meals=_count(db, select(func.count(SkippedMeal.id))),
        menu_slots=_count(db, select(func.count(WeeklyMenu.id))),
        last_7_days=[
            DailyActivity(
                date=day,
                photo_scans=counts["photo_scans"],
                menu_logs=counts["menu_logs"],
                water_logs=counts["water_logs"],
            )
            for day, counts in days.items()
        ],
    )


def list_users(db: Session) -> list[AdminUserRow]:
    """Every active account with its activity counts, most recently active first."""

    def per_user(stmt) -> dict[int, int]:
        return {user_id: int(n) for user_id, n in db.execute(stmt)}

    photo = per_user(
        select(Meal.user_id, func.count(Meal.id))
        .where(_LIVE_MEAL, Meal.source == MEAL_SOURCE_PHOTO)
        .group_by(Meal.user_id)
    )
    menu = per_user(
        select(Meal.user_id, func.count(Meal.id))
        .where(_LIVE_MEAL, Meal.source == MEAL_SOURCE_MENU_TEMPLATE)
        .group_by(Meal.user_id)
    )
    water = per_user(select(WaterLog.user_id, func.count(WaterLog.id)).group_by(WaterLog.user_id))
    suggestions = per_user(
        select(RecommendationLog.user_id, func.count(RecommendationLog.id)).group_by(
            RecommendationLog.user_id
        )
    )
    last_meal: dict[int, datetime] = {
        user_id: at
        for user_id, at in db.execute(
            select(Meal.user_id, func.max(Meal.captured_at))
            .where(_LIVE_MEAL)
            .group_by(Meal.user_id)
        )
    }
    last_water: dict[int, datetime] = {
        user_id: at
        for user_id, at in db.execute(
            select(WaterLog.user_id, func.max(WaterLog.logged_at)).group_by(WaterLog.user_id)
        )
    }

    rows = []
    for user in db.execute(select(User).where(User.is_active.is_(True))).scalars():
        seen = [ensure_utc(t) for t in (last_meal.get(user.id), last_water.get(user.id)) if t]
        rows.append(
            AdminUserRow(
                id=user.id,
                email=user.email,
                preferred_name=user.preferred_name,
                is_admin=user.is_admin,
                goal=user.goal,
                diet_preference=user.diet_preference,
                joined_at=ensure_utc(user.created_at),
                photo_scans=photo.get(user.id, 0),
                menu_logs=menu.get(user.id, 0),
                water_logs=water.get(user.id, 0),
                suggestions=suggestions.get(user.id, 0),
                last_active_at=max(seen) if seen else None,
            )
        )
    never = datetime.min.replace(tzinfo=UTC)
    rows.sort(key=lambda r: r.last_active_at or never, reverse=True)
    return rows
