"""GET /api/auth/me returns the logged-in user; bad or missing tokens get 401."""

from datetime import timedelta

import jwt
import pytest

from app.core.config import settings
from app.core.time import utc_now

ME_URL = "/api/auth/me"


def test_me_returns_the_logged_in_user(client, register_and_login):
    login = register_and_login()

    response = client.get(ME_URL, headers=login["headers"])

    assert response.status_code == 200
    assert response.json() == login["user"]


def _token(sub="1", expires_in=timedelta(minutes=5), secret=None):
    claims = {"sub": sub, "exp": utc_now() + expires_in}
    return jwt.encode(claims, secret or settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def test_no_token_returns_401(client):
    response = client.get(ME_URL)

    assert response.status_code == 401


@pytest.mark.parametrize(
    "token",
    [
        "garbage",
        _token(expires_in=timedelta(minutes=-1)),
        _token(secret="someone-elses-secret-that-is-32-bytes-long"),
        _token(sub="999"),  # well-formed, but no such user
    ],
    ids=["garbage", "expired", "wrong-signature", "unknown-user"],
)
def test_bad_tokens_return_401_with_a_clear_message(client, register_and_login, token):
    register_and_login()

    response = client.get(ME_URL, headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401
    assert response.json() == {"detail": "Could not validate credentials"}
