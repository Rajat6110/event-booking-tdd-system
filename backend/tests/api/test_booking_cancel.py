"""POST /api/bookings/{id}/cancel lets the booking's owner cancel before the event starts."""

from datetime import timedelta

import pytest
from sqlalchemy import update

from app.core.time import utc_now
from app.events.models import Event


def _cancel(client, headers, booking_id):
    return client.post(f"/api/bookings/{booking_id}/cancel", headers=headers)


def _seats_left(db_session, event):
    db_session.refresh(event)
    return event.seats_available


@pytest.fixture
def my_booking(register_and_login, make_event, book):
    """A user who booked 3 of an event's 10 seats (7 left)."""
    headers = register_and_login(email="me@example.com")["headers"]
    event = make_event(seats_available=10)
    booking = book(headers, event.id, 3).json()
    return headers, event, booking


def test_cancelling_marks_it_cancelled_and_gives_the_seats_back(client, db_session, my_booking):
    headers, event, booking = my_booking
    assert _seats_left(db_session, event) == 7

    response = _cancel(client, headers, booking["id"])

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "cancelled"
    assert body["cancelled_at"] is not None
    assert _seats_left(db_session, event) == 10


def test_cancelling_someone_elses_booking_returns_403_and_changes_nothing(
    client, db_session, register_and_login, my_booking
):
    _, event, booking = my_booking
    intruder = register_and_login(email="intruder@example.com")["headers"]

    response = _cancel(client, intruder, booking["id"])

    assert response.status_code == 403
    assert response.json() == {"detail": "You can only cancel your own bookings"}
    assert _seats_left(db_session, event) == 7
    mine = client.get("/api/bookings/me", headers=my_booking[0]).json()
    assert mine[0]["status"] == "confirmed"


def test_cancelling_twice_returns_409_and_seats_come_back_only_once(client, db_session, my_booking):
    headers, event, booking = my_booking
    _cancel(client, headers, booking["id"])

    response = _cancel(client, headers, booking["id"])

    assert response.status_code == 409
    assert response.json() == {"detail": "Booking is already cancelled"}
    assert _seats_left(db_session, event) == 10


@pytest.mark.parametrize("started_ago", [timedelta(hours=1), timedelta(seconds=1)], ids=["past", "just-started"])
def test_cancelling_after_the_event_started_returns_409(client, db_session, my_booking, started_ago):
    headers, event, booking = my_booking
    # Move the event's start into the past (the API would never allow this).
    db_session.execute(
        update(Event).where(Event.id == event.id).values(starts_at=utc_now() - started_ago)
    )
    db_session.commit()

    response = _cancel(client, headers, booking["id"])

    assert response.status_code == 409
    assert response.json() == {"detail": "Event has already started"}
    assert _seats_left(db_session, event) == 7


def test_cancelling_a_missing_booking_returns_404(client, register_and_login):
    response = _cancel(client, register_and_login()["headers"], 999)

    assert response.status_code == 404
    assert response.json() == {"detail": "Booking not found"}


def test_cancelling_requires_login(client, my_booking):
    _, _, booking = my_booking

    assert client.post(f"/api/bookings/{booking['id']}/cancel").status_code == 401
