from app.core.constants import MEAL_SOURCE_MENU_TEMPLATE, MEAL_SOURCE_PHOTO
from app.models.meal import Meal


def _add_meal(db_session, user_id: int, source: str, deleted: bool = False) -> None:
    from datetime import UTC, datetime

    meal = Meal(user_id=user_id, source=source, status="analyzed", total_calories=400)
    if deleted:
        meal.deleted_at = datetime.now(UTC)
        meal.is_active = False
    db_session.add(meal)
    db_session.commit()


def test_users_me_reports_admin_flag(client, auth_headers, admin_auth_headers):
    assert client.get("/api/v1/users/me", headers=auth_headers).json()["is_admin"] is False
    assert client.get("/api/v1/users/me", headers=admin_auth_headers).json()["is_admin"] is True


def test_non_admin_cannot_read_admin_endpoints(client, auth_headers):
    for path in ("/api/v1/admin/stats", "/api/v1/admin/users"):
        response = client.get(path, headers=auth_headers)
        assert response.status_code == 403
        assert response.json()["error"]["code"] == "admin_required"


def test_admin_endpoints_require_login(client):
    assert client.get("/api/v1/admin/stats").status_code == 401


def test_admin_stats_counts_scans_menu_logs_and_water(
    client, db_session, test_user, auth_headers, admin_auth_headers
):
    _add_meal(db_session, test_user.id, MEAL_SOURCE_PHOTO)
    _add_meal(db_session, test_user.id, MEAL_SOURCE_PHOTO)
    _add_meal(db_session, test_user.id, MEAL_SOURCE_MENU_TEMPLATE)
    _add_meal(db_session, test_user.id, MEAL_SOURCE_PHOTO, deleted=True)
    client.post("/api/v1/water/log", json={"amount_ml": 500}, headers=auth_headers)

    response = client.get("/api/v1/admin/stats", headers=admin_auth_headers)

    assert response.status_code == 200
    stats = response.json()
    assert stats["total_users"] == 2
    assert stats["admin_users"] == 1
    assert stats["new_users_7d"] == 2
    assert stats["active_users_7d"] == 1
    assert stats["total_meals"] == 3  # the deleted meal is not counted
    assert stats["photo_scans"] == 2
    assert stats["menu_logs"] == 1
    assert stats["photo_scans_today"] == 2
    assert stats["menu_logs_today"] == 1
    assert stats["water_logs"] == 1
    assert stats["water_litres"] == 0.5
    assert len(stats["last_7_days"]) == 7
    today = stats["last_7_days"][-1]
    assert (today["photo_scans"], today["menu_logs"], today["water_logs"]) == (2, 1, 1)


def test_admin_users_lists_each_user_with_counts(
    client, db_session, test_user, admin_user, admin_auth_headers
):
    _add_meal(db_session, test_user.id, MEAL_SOURCE_PHOTO)
    _add_meal(db_session, test_user.id, MEAL_SOURCE_MENU_TEMPLATE)

    response = client.get("/api/v1/admin/users", headers=admin_auth_headers)

    assert response.status_code == 200
    rows = {row["email"]: row for row in response.json()}
    assert set(rows) == {test_user.email, admin_user.email}
    user_row = rows[test_user.email]
    assert (user_row["photo_scans"], user_row["menu_logs"]) == (1, 1)
    assert user_row["is_admin"] is False
    assert user_row["last_active_at"] is not None
    assert rows[admin_user.email]["is_admin"] is True
    assert rows[admin_user.email]["last_active_at"] is None
    # Most recently active first.
    assert response.json()[0]["email"] == test_user.email
