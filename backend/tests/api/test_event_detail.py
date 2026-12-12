"""GET /api/events/{id} returns one event (decision 6: a helper for the frontend)."""


def test_returns_the_event(client, register_and_login, make_event):
    event = make_event(name="Rock Night")

    response = client.get(f"/api/events/{event.id}", headers=register_and_login()["headers"])

    assert response.status_code == 200
    assert response.json()["name"] == "Rock Night"


def test_missing_event_returns_404(client, register_and_login):
    response = client.get("/api/events/999", headers=register_and_login()["headers"])

    assert response.status_code == 404
    assert response.json() == {"detail": "Event not found"}


def test_event_detail_requires_login(client, make_event):
    event = make_event()

    response = client.get(f"/api/events/{event.id}")

    assert response.status_code == 401
