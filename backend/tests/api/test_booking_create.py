"""POST /api/events/{id}/book with {"tickets": 2} books tickets for the logged-in user."""

from datetime import timedelta
from decimal import Decimal

import pytest

from app.bookings.models import Booking


def _book(client, headers, event_id, tickets):
    return client.post(f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers)


def _seats_left(db_session, event):
    db_session.refresh(event)
    return event.seats_available


def test_booking_two_tickets_confirms_and_takes_two_seats(
    client, register_and_login, make_event, db_session
):
    login = register_and_login()
    event = make_event(seats_available=10, ticket_price=Decimal("100.00"))

    response = _book(client, login["headers"], event.id, 2)

    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert body["event_id"] == event.id
    assert body["user_id"] == login["user"]["id"]
    assert body["tickets"] == 2
    assert body["status"] == "confirmed"
    assert body["booked_at"]
    assert _seats_left(db_session, event) == 8


def test_total_price_is_exact(client, register_and_login, make_event):
    event = make_event(ticket_price=Decimal("199.99"))

    body = _book(client, register_and_login()["headers"], event.id, 3).json()

    assert body["unit_price"] == "199.99"
    assert body["total_price"] == "599.97"


def test_booking_keeps_its_price_after_the_event_price_changes(
    client, register_and_login, admin_headers, make_event, db_session
):
    headers = register_and_login()["headers"]
    event = make_event(ticket_price=Decimal("100.00"))
    booking_id = _book(client, headers, event.id, 2).json()["id"]

    payload = client.get(f"/api/events/{event.id}", headers=headers).json()
    del payload["id"]
    payload["ticket_price"] = "500.00"
    assert client.put(f"/api/events/{event.id}", json=payload, headers=admin_headers).status_code == 200

    booking = db_session.get(Booking, booking_id)
    assert booking.unit_price == Decimal("100.00")
    assert booking.total_price == Decimal("200.00")


@pytest.mark.parametrize(
    "tickets", [0, -1, 2.5, "2", True, None], ids=["zero", "negative", "decimal", "string", "bool", "null"]
)
def test_bad_ticket_count_returns_422_and_seats_stay_the_same(
    client, register_and_login, make_event, db_session, tickets
):
    event = make_event(seats_available=10)

    response = _book(client, register_and_login()["headers"], event.id, tickets)

    assert response.status_code == 422
    assert _seats_left(db_session, event) == 10


def test_missing_tickets_field_returns_422(client, register_and_login, make_event):
    event = make_event()

    response = client.post(f"/api/events/{event.id}/book", json={}, headers=register_and_login()["headers"])

    assert response.status_code == 422


def test_more_tickets_than_seats_returns_409_and_seats_stay_the_same(
    client, register_and_login, make_event, db_session
):
    event = make_event(seats_available=3)

    response = _book(client, register_and_login()["headers"], event.id, 4)

    assert response.status_code == 409
    assert response.json() == {"detail": "Not enough seats: only 3 left"}
    assert _seats_left(db_session, event) == 3


def test_booking_exactly_the_last_seats_works_and_leaves_zero(
    client, register_and_login, make_event, db_session
):
    event = make_event(seats_available=3)

    response = _book(client, register_and_login()["headers"], event.id, 3)

    assert response.status_code == 201
    assert _seats_left(db_session, event) == 0


def test_sold_out_event_returns_409(client, register_and_login, make_event):
    event = make_event(seats_available=0)

    response = _book(client, register_and_login()["headers"], event.id, 1)

    assert response.status_code == 409


@pytest.mark.parametrize(
    "starts_in", [timedelta(days=-1), timedelta(seconds=-1)], ids=["past", "just-started"]
)
def test_event_that_has_started_cannot_be_booked(
    client, register_and_login, make_event, db_session, starts_in
):
    event = make_event(starts_in=starts_in, seats_available=10)

    response = _book(client, register_and_login()["headers"], event.id, 1)

    assert response.status_code == 409
    assert response.json() == {"detail": "Event has already started"}
    assert _seats_left(db_session, event) == 10


def test_booking_a_missing_event_returns_404(client, register_and_login):
    response = _book(client, register_and_login()["headers"], 999, 1)

    assert response.status_code == 404


def test_booking_requires_login(client, make_event):
    event = make_event()

    response = client.post(f"/api/events/{event.id}/book", json={"tickets": 1})

    assert response.status_code == 401
