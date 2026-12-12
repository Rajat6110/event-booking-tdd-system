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


def _register_and_login(client, email="asha@example.com", password="s3cret-pass"):
    client.post("/api/auth/register", json={"name": "Asha", "email": email, "password": password})
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_normal_user_gets_403(client, guarded_client):
    headers = _register_and_login(client)

    response = guarded_client.get("/admin-only", headers=headers)

    assert response.status_code == 403
    assert response.json() == {"detail": "Admin access required"}


def test_admin_gets_through(client, guarded_client, db_session):
    headers = _register_and_login(client)
    db_session.execute(update(User).values(role="admin"))
    db_session.commit()

    response = guarded_client.get("/admin-only", headers=headers)

    assert response.status_code == 200


def test_no_token_gets_401_not_403(guarded_client):
    response = guarded_client.get("/admin-only")

    assert response.status_code == 401
