"""The bookings table: links a user to an event, at least 1 ticket, a known status."""

from datetime import timedelta
from decimal import Decimal

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from app.auth.models import User
from app.bookings.models import Booking


@pytest.fixture
def user(db_session):
    user = User(name="Asha", email="asha@example.com", hashed_password="x")
    db_session.add(user)
    db_session.commit()
    return user


def _booking(user, event, **overrides):
    data = {
        "user_id": user.id,
        "event_id": event.id,
        "tickets": 2,
        "unit_price": Decimal("199.99"),
        "total_price": Decimal("399.98"),
    }
    data.update(overrides)
    return Booking(**data)


def test_new_booking_is_confirmed_with_a_booked_at_time(db_session, user, make_event):
    booking = _booking(user, make_event())
    db_session.add(booking)
    db_session.commit()
    db_session.refresh(booking)

    assert booking.id is not None
    assert booking.status == "confirmed"
    assert booking.booked_at.utcoffset() == timedelta(0)
    assert booking.cancelled_at is None
    assert booking.total_price == Decimal("399.98")


@pytest.mark.parametrize(
    "overrides",
    [{"tickets": 0}, {"status": "pending"}, {"event_id": 999}, {"user_id": 999}],
    ids=["zero-tickets", "unknown-status", "missing-event", "missing-user"],
)
def test_database_rejects_invalid_bookings(db_session, user, make_event, overrides):
    db_session.add(_booking(user, make_event(), **overrides))

    with pytest.raises(IntegrityError):
        db_session.commit()


def test_deleting_an_event_row_cascades_to_its_bookings_in_the_database(db_session, user, make_event):
    event, other_event = make_event(), make_event()
    db_session.add_all([_booking(user, event), _booking(user, other_event)])
    db_session.commit()

    # Plain SQL, no ORM: proves the cascade is a database rule (ON DELETE CASCADE).
    db_session.execute(text("DELETE FROM events WHERE id = :id"), {"id": event.id})
    db_session.commit()

    remaining = db_session.scalars(select(Booking.event_id)).all()
    assert remaining == [other_event.id]
    assert db_session.scalar(select(func.count()).select_from(Booking)) == 1
