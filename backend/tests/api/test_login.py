"""POST /api/auth/login exchanges a correct email and password for a JWT."""

import jwt

from app.core.config import settings

LOGIN_URL = "/api/auth/login"


def _register(client, email="asha@example.com", password="s3cret-pass"):
    response = client.post(
        "/api/auth/register", json={"name": "Asha", "email": email, "password": password}
    )
    return response.json()


def test_login_with_correct_details_returns_a_jwt_and_the_user(client):
    user = _register(client)

    response = client.post(LOGIN_URL, json={"email": "asha@example.com", "password": "s3cret-pass"})

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"] == user
    claims = jwt.decode(
        body["access_token"], settings.jwt_secret_key, algorithms=[settings.jwt_algorithm]
    )
    assert claims["sub"] == str(user["id"])
    assert "exp" in claims
