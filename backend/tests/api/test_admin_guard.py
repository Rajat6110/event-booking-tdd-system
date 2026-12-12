"""require_admin lets admins through and turns normal users away with 403.

There are no real admin-only endpoints until Phase 2, so this test mounts a
tiny admin-only route on a throwaway app, using the same test database.
"""

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.auth.models import User
from app.core.database import get_db
from app.core.dependencies import require_admin
from app.core.errors import AppError
from app.main import app as real_app
from app.main import handle_app_error


@pytest.fixture
def guarded_client(client):
    # `client` has already pointed get_db at this test's database.
    test_app = FastAPI()
    test_app.add_exception_handler(AppError, handle_app_error)
    test_app.dependency_overrides[get_db] = real_app.dependency_overrides[get_db]

    @test_app.get("/admin-only")
    def admin_only(_admin: User = Depends(require_admin)):
        return {"ok": True}

    return TestClient(test_app)


def test_normal_user_gets_403(guarded_client, register_and_login):
    headers = register_and_login()["headers"]

    response = guarded_client.get("/admin-only", headers=headers)

    assert response.status_code == 403
    assert response.json() == {"detail": "Admin access required"}


def test_admin_gets_through(guarded_client, register_and_login, db_session):
    headers = register_and_login()["headers"]
    db_session.execute(update(User).values(role="admin"))
    db_session.commit()

    response = guarded_client.get("/admin-only", headers=headers)

    assert response.status_code == 200


def test_no_token_gets_401_not_403(guarded_client):
    response = guarded_client.get("/admin-only")

    assert response.status_code == 401


def test_admin_created_by_create_admin_user_can_log_in_and_pass(client, guarded_client, db_session):
    from app.auth.service import create_admin_user

    create_admin_user(db_session, name="Root", email="root@example.com", password="adm1n-pass")
    login = client.post(
        "/api/auth/login", json={"email": "root@example.com", "password": "adm1n-pass"}
    ).json()

    response = guarded_client.get(
        "/admin-only", headers={"Authorization": f"Bearer {login['access_token']}"}
    )

    assert login["user"]["role"] == "admin"
    assert response.status_code == 200
