# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

AI Food Agent: a FastAPI backend (Python 3.13, SQLAlchemy 2, Alembic, OpenAI) plus a React/Vite/TypeScript frontend in `frontend/`. `README.md` covers setup and AWS (S3/RDS/EC2); `ARCHITECTURE.md` explains schema, design decisions and migration history. Read it before changing models, auth or the meal flows.

## Commands

Backend (from the repo root, with `.venv` activated; Windows: `.venv/Scripts/activate`):

```
pip install -r requirements-dev.txt
alembic upgrade head                              # apply migrations
uvicorn app.main:app --reload --reload-dir app --port 8001  # API on :8001 (MediConnect uses 8000), Swagger at /docs
pytest --cov                                      # all tests
pytest tests/test_menu.py::test_name -q           # single test
ruff check . && ruff format .                     # lint/format (line length 100)
mypy app
alembic revision --autogenerate -m "message"      # new migration
```

Frontend (`cd frontend`): `npm run dev` (port 5173, proxies `/api` to `127.0.0.1:8001`), `npm run typecheck`, `npm run build` (type-checks, then builds into `dist/`). There are no frontend tests.

Docker: `docker compose up -d --build` runs PostgreSQL 17 + the API; the api container runs `alembic upgrade head` on start and overrides `DATABASE_URL` from `.env`. The migrations do not run on SQLite (one uses `ALTER COLUMN`), so the image needs PostgreSQL.

CI: `.github/workflows/ci.yml` runs on every push and on PRs to `main`: ruff check + format check, mypy (report-only via `continue-on-error` until the older errors are fixed), pytest with coverage, `alembic upgrade head` + `alembic check` on a PostgreSQL 17 service (fails if a model changed without a migration), the frontend `npm ci && npm run build`, and a Docker build whose container must answer `/health`. Ruff skips `alembic/versions` (generated files).

## Architecture

- **Layers:** `app/api/v1/*` routers (all under the `/api/v1` prefix, wired in `router.py`) → `app/services/*` (business logic, no FastAPI imports) → `app/models/*` (SQLAlchemy). `app/schemas/*` are the Pydantic API contracts, kept separate from models (e.g. `bbox_x1..y2` columns become `bounding_box` only in the schema).
- **Errors:** raise subclasses of `AppException` (`app/core/exceptions.py`); `app/core/error_handlers.py` turns every error into `{"error": {code, message, request_id}}`. Don't raise `HTTPException` with ad-hoc shapes.
- **Auth:** `app/api/deps.py` provides `get_current_user` / `get_current_admin_user`. Use the admin dependency rather than checking `is_admin` inline. JWTs carry only `sub`, so user data is always read fresh from the DB. There is no API to set `is_admin` (on purpose: only a direct SQL update can).
- **Admin area:** `/api/v1/admin/stats` and `/admin/users` (`admin_service.py`) are read-only app-wide numbers behind `get_current_admin_user`. `UserRead.is_admin` tells the frontend, which gives admins a separate app: home is the admin Overview, plus `/admin/users` and `/admin/menu` (an editor on `PUT`/`DELETE /menu/weekly`). Personal tracking pages are `UserOnly` in `App.tsx`, and the reminder agents skip admins (`notification_service._active_users`).
- **Audit / soft delete:** models use `TimestampMixin` + `AuditMixin` (`app/db/base.py`). Deletes set `deleted_at`/`deleted_by`/`is_active=False`; the exception is weekly menu slots, which are deleted for real. Pass the acting user's id into `created_by`/`updated_by`.
- **Two meal paths, one table:** `meals.source` is `photo` (`POST /meals/analyze` → `vision_service` OpenAI call) or `menu_template` (`POST /meals/confirm-from-menu` copies a `WeeklyMenu` slot). Both go through `meal_validation.apply_sanity_checks()` (calorie caps, low-confidence flags). Menu meals have null image and bbox fields.
- **Weekly menu** is a fixed recurring template, unique on `(day_of_week, meal_type)`; `PUT /menu/weekly` upserts. The meal type is inferred from `MEAL_TYPE_TIME_RANGES` in `app/core/constants.py`, in the **user's timezone** (`timezone_utils.py`). `GET /menu/today-prompt` returns `status` (`pending`/`logged`/`skipped`) and only asks its question while pending; a meal counts as logged if it is that menu slot or any meal (photo too) eaten in that meal's window today. The Today page relies on this, so don't re-derive it client-side.
- **Proactive agents:** `app/core/scheduler.py` (APScheduler, started in `main.py`'s lifespan unless `ENVIRONMENT=test`) runs `notification_service.run_water_agent_tick` / `run_meal_agent_tick` every minute and creates `Notification` rows. Clients poll `/notifications/pending` (the frontend bell, or the standalone Windows toast watcher `scripts/notification_watcher.py`). ARCHITECTURE.md §12 ("no background scheduler") and its migration list are out of date on this point; the code is current.
- **AI:** one shared client in `app/services/ai/openai_client.py`; prompts and strict JSON schemas live in `prompts.py`. New AI features follow `recommendation_service.py`: `build_context()` → prompt → `generate_*()` returning a typed result. SDK errors become `AIServiceError` subclasses.
- **Photo storage:** `app/services/storage/` has `local` (`media/`) and `s3` backends. `factory.get_storage_backend()` (a FastAPI dependency, picks `STORAGE_BACKEND`) decides where new uploads go; `meals.image_storage` records which backend holds each existing photo, so read paths must use `get_storage(meal.image_storage or "local")` (see `meal_service.py`; older meals have no value).
- **Config:** `app/core/config.py` (pydantic-settings, `.env`). List-like settings (`ALLOWED_IMAGE_TYPES`, `CORS_ORIGINS`) are comma-separated strings exposed through parsed properties, because pydantic-settings would try to JSON-decode list env vars.
- **Frontend:** `src/lib/api.ts` is the single fetch wrapper (tokens in localStorage, refresh handling, `ApiError`); `src/lib/types.ts` mirrors the backend schemas by hand, so update it when a schema changes.

## Gotchas

- Enum columns store the Python enum **name** (`'BREAKFAST'`), while the API uses the value (`"breakfast"`). Remember this when writing raw SQL or migrations.
- When adding a `NOT NULL` column to an existing table, the migration needs a `server_default`; autogenerate leaves it out.
- Tests build a throwaway SQLite DB with `Base.metadata.create_all`, not Alembic. Postgres-specific migration bugs only show up when you run `alembic upgrade head` against Postgres. SQLite also drops tzinfo, so use `ensure_utc()` when comparing datetimes read from the DB.
- Tests never call OpenAI or real storage. Patch `get_openai_client` where it is **used** (e.g. `app.services.ai.vision_service.get_openai_client`). The autouse `photo_storage` fixture sends photos to a temp folder, and S3 tests use moto.
- With `freezegun`, mint auth tokens *inside* the `freeze_time` block, or PyJWT rejects them as issued in the future (see `tests/test_menu.py`).
