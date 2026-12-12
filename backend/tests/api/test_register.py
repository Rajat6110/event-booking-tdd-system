"""POST /api/auth/register creates a normal user account."""

import pytest

REGISTER_URL = "/api/auth/register"


def _payload(**overrides):
    data = {"name": "Asha", "email": "asha@example.com", "password": "s3cret-pass"}
    data.update(overrides)
    return data


def test_register_returns_201_and_the_user_without_password(client):
    response = client.post(REGISTER_URL, json=_payload())

    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert body["name"] == "Asha"
    assert body["email"] == "asha@example.com"
    assert "password" not in body
    assert "hashed_password" not in body


def test_duplicate_email_returns_409_with_a_clear_message(client):
    client.post(REGISTER_URL, json=_payload())

    response = client.post(REGISTER_URL, json=_payload(name="Someone Else"))

    assert response.status_code == 409
    assert response.json() == {"detail": "Email is already registered"}


def test_duplicate_email_check_ignores_case(client):
    client.post(REGISTER_URL, json=_payload(email="asha@example.com"))

    response = client.post(REGISTER_URL, json=_payload(email="ASHA@Example.com"))

    assert response.status_code == 409


@pytest.mark.parametrize(
    "overrides",
    [
        {"email": "not-an-email"},
        {"password": "short7!"},  # 7 characters; at least 8 are required
        {"name": ""},
        {"name": "   "},
    ],
    ids=["bad-email", "short-password", "empty-name", "blank-name"],
)
def test_invalid_input_returns_422(client, overrides):
    response = client.post(REGISTER_URL, json=_payload(**overrides))

    assert response.status_code == 422


@pytest.mark.parametrize("missing", ["name", "email", "password"])
def test_missing_field_returns_422(client, missing):
    payload = _payload()
    del payload[missing]

    response = client.post(REGISTER_URL, json=payload)

    assert response.status_code == 422


def test_new_users_always_get_role_user_even_if_they_ask_for_admin(client):
    response = client.post(REGISTER_URL, json=_payload(role="admin"))

    assert response.status_code == 201
    assert response.json()["role"] == "user"
