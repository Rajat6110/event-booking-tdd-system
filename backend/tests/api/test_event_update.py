"""PUT /api/events/{id} lets an admin change an event."""

from datetime import timedelta

from app.core.time import utc_now


def update_payload(**overrides):
    data = {
        "event_code": "JAZZ25",
        "name": "Jazz Evening",
        "venue": "Blue Hall",
        "category": "theatre",
        "starts_at": (utc_now() + timedelta(days=60)).replace(microsecond=0).isoformat(),
        "ticket_price": "350.50",
        "seats_available": 80,
    }
    data.update(overrides)
    return data


def test_admin_updates_every_field(client, admin_headers, make_event):
    event = make_event()

    response = client.put(f"/api/events/{event.id}", json=update_payload(), headers=admin_headers)

    assert response.status_code == 200
    stored = client.get(f"/api/events/{event.id}", headers=admin_headers).json()
    assert stored["event_code"] == "JAZZ25"
    assert stored["name"] == "Jazz Evening"
    assert stored["venue"] == "Blue Hall"
    assert stored["category"] == "theatre"
    assert stored["ticket_price"] == "350.50"
    assert stored["seats_available"] == 80


def test_update_uses_the_same_validation_as_create(client, admin_headers, make_event):
    event = make_event()

    response = client.put(
        f"/api/events/{event.id}", json=update_payload(ticket_price="-5"), headers=admin_headers
    )

    assert response.status_code == 422


def test_normal_user_cannot_update_events(client, register_and_login, make_event):
    event = make_event()

    response = client.put(
        f"/api/events/{event.id}", json=update_payload(), headers=register_and_login()["headers"]
    )

    assert response.status_code == 403


def test_updating_requires_login(client, make_event):
    event = make_event()

    response = client.put(f"/api/events/{event.id}", json=update_payload())

    assert response.status_code == 401


def test_updating_a_missing_event_returns_404(client, admin_headers):
    response = client.put("/api/events/999", json=update_payload(), headers=admin_headers)

    assert response.status_code == 404


def test_changing_to_another_events_code_returns_409(client, admin_headers, make_event):
    make_event(event_code="TAKEN1")
    event = make_event(event_code="MINE01")

    response = client.put(
        f"/api/events/{event.id}", json=update_payload(event_code="taken1 "), headers=admin_headers
    )

    assert response.status_code == 409
    assert response.json() == {"detail": "Event code already exists"}


def test_keeping_its_own_code_is_allowed(client, admin_headers, make_event):
    event = make_event(event_code="MINE01")

    response = client.put(
        f"/api/events/{event.id}", json=update_payload(event_code="mine01"), headers=admin_headers
    )

    assert response.status_code == 200
