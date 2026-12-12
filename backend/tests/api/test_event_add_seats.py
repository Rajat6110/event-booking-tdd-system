"""POST /api/events/{id}/add-seats with {"seats": 50} lets an admin add capacity."""

import pytest


def test_admin_adds_seats(client, admin_headers, make_event):
    event = make_event(seats_available=10)

    response = client.post(f"/api/events/{event.id}/add-seats", json={"seats": 50}, headers=admin_headers)

    assert response.status_code == 200
    assert response.json()["seats_available"] == 60


@pytest.mark.parametrize(
    "seats", [0, -5, 2.5, "50", True, None], ids=["zero", "negative", "decimal", "string", "bool", "null"]
)
def test_invalid_seat_count_returns_422_and_changes_nothing(client, admin_headers, make_event, seats):
    event = make_event(seats_available=10)

    response = client.post(
        f"/api/events/{event.id}/add-seats", json={"seats": seats}, headers=admin_headers
    )

    assert response.status_code == 422
    assert client.get(f"/api/events/{event.id}", headers=admin_headers).json()["seats_available"] == 10


def test_adding_seats_to_a_missing_event_returns_404(client, admin_headers):
    response = client.post("/api/events/999/add-seats", json={"seats": 5}, headers=admin_headers)

    assert response.status_code == 404


def test_normal_user_cannot_add_seats(client, register_and_login, make_event):
    event = make_event()

    response = client.post(
        f"/api/events/{event.id}/add-seats", json={"seats": 5}, headers=register_and_login()["headers"]
    )

    assert response.status_code == 403


def test_adding_seats_requires_login(client, make_event):
    event = make_event()

    response = client.post(f"/api/events/{event.id}/add-seats", json={"seats": 5})

    assert response.status_code == 401
