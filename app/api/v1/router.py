from fastapi import APIRouter

from app.api.v1 import (
    admin,
    auth,
    meals,
    menu,
    notifications,
    recommendations,
    skipped_meals,
    users,
    water,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(meals.router)
api_router.include_router(skipped_meals.router)
api_router.include_router(menu.router)
api_router.include_router(water.router)
api_router.include_router(notifications.router)
api_router.include_router(recommendations.router)
api_router.include_router(admin.router)
