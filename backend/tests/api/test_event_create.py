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


def test_normal_user_cannot_create_events(client, register_and_login):
    headers = register_and_login()["headers"]

    response = client.post(EVENTS_URL, json=event_payload(), headers=headers)

    assert response.status_code == 403


def test_creating_an_event_requires_login(client):
    response = client.post(EVENTS_URL, json=event_payload())

    assert response.status_code == 401


def test_duplicate_event_code_returns_409_with_a_clear_message(client, admin_headers):
    client.post(EVENTS_URL, json=event_payload(), headers=admin_headers)

    response = client.post(EVENTS_URL, json=event_payload(name="Other"), headers=admin_headers)

    assert response.status_code == 409
    assert response.json() == {"detail": "Event code already exists"}


def test_event_codes_are_trimmed_and_uppercased(client, admin_headers):
    response = client.post(EVENTS_URL, json=event_payload(event_code="  rock24 "), headers=admin_headers)

    assert response.status_code == 201
    assert response.json()["event_code"] == "ROCK24"


def test_duplicate_check_ignores_case_and_spaces(client, admin_headers):
    client.post(EVENTS_URL, json=event_payload(event_code="ROCK24"), headers=admin_headers)

    response = client.post(EVENTS_URL, json=event_payload(event_code=" rock24"), headers=admin_headers)

    assert response.status_code == 409
