"""POST /api/events lets an admin add an event."""

from datetime import datetime, timedelta

from app.core.time import utc_now

EVENTS_URL = "/api/events"


def event_payload(**overrides):
    starts_at = (utc_now() + timedelta(days=30)).replace(microsecond=0)
    data = {
        "event_code": "ROCK24",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": starts_at.isoformat(),
        "ticket_price": "199.99",
        "seats_available": 100,
    }
    data.update(overrides)
    return data


def test_admin_creates_an_event_and_gets_every_field_back(client, admin_headers):
    payload = event_payload()

    response = client.post(EVENTS_URL, json=payload, headers=admin_headers)

    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert body["event_code"] == "ROCK24"
    assert body["name"] == "Rock Night"
    assert body["venue"] == "City Arena"
    assert body["category"] == "concert"
    assert datetime.fromisoformat(body["starts_at"]) == datetime.fromisoformat(payload["starts_at"])
    assert body["ticket_price"] == "199.99"
    assert body["seats_available"] == 100
