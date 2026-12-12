"""GET /api/auth/me returns the logged-in user; bad or missing tokens get 401."""

ME_URL = "/api/auth/me"


def _register_and_login(client, email="asha@example.com", password="s3cret-pass"):
    client.post("/api/auth/register", json={"name": "Asha", "email": email, "password": password})
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    return response.json()


def test_me_returns_the_logged_in_user(client):
    login = _register_and_login(client)

    response = client.get(ME_URL, headers={"Authorization": f"Bearer {login['access_token']}"})

    assert response.status_code == 200
    assert response.json() == login["user"]
