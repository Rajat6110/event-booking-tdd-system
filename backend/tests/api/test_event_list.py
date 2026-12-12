"""GET /api/events lists upcoming events, soonest first, for logged-in users."""

from datetime import timedelta

EVENTS_URL = "/api/events"


def test_lists_only_upcoming_events_soonest_first(client, register_and_login, make_event):
    later = make_event(starts_in=timedelta(days=10), name="Later")
    sooner = make_event(starts_in=timedelta(days=2), name="Sooner")
    make_event(starts_in=timedelta(days=-1), name="Yesterday")
    make_event(starts_in=timedelta(minutes=-1), name="Just started")

    response = client.get(EVENTS_URL, headers=register_and_login()["headers"])

    assert response.status_code == 200
    assert [event["id"] for event in response.json()] == [sooner.id, later.id]


def test_empty_list_when_there_are_no_events(client, register_and_login):
    response = client.get(EVENTS_URL, headers=register_and_login()["headers"])

    assert response.status_code == 200
    assert response.json() == []


def test_listing_events_requires_login(client):
    response = client.get(EVENTS_URL)

    assert response.status_code == 401
