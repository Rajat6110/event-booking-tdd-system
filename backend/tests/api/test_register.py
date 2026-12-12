"""POST /api/auth/register creates a normal user account."""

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
