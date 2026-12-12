"""The events table: unique code, exact prices, aware start times, no negative seats or prices."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from sqlalchemy.exc import IntegrityError

from app.events.models import Event


def _make_event(**overrides):
    data = {
        "event_code": "ROCK24",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": datetime(2027, 1, 10, 14, 0, tzinfo=timezone.utc),
        "ticket_price": Decimal("199.99"),
        "seats_available": 100,
    }
    data.update(overrides)
    return Event(**data)


def _save(db_session, event):
    db_session.add(event)
    db_session.commit()
    db_session.refresh(event)
    return event


def test_event_round_trips_with_exact_price_and_aware_start(db_session):
    event = _save(db_session, _make_event())

    assert event.id is not None
    assert event.ticket_price == Decimal("199.99")
    assert event.starts_at == datetime(2027, 1, 10, 14, 0, tzinfo=timezone.utc)
    assert event.created_at.utcoffset() == timedelta(0)


def test_duplicate_event_code_is_rejected_by_the_database(db_session):
    _save(db_session, _make_event())

    db_session.add(_make_event(name="Another Night"))
    with pytest.raises(IntegrityError):
        db_session.commit()


@pytest.mark.parametrize(
    "overrides",
    [{"seats_available": -1}, {"ticket_price": Decimal("-0.01")}],
    ids=["negative-seats", "negative-price"],
)
def test_negative_seats_or_price_are_rejected_by_the_database(db_session, overrides):
    db_session.add(_make_event(**overrides))

    with pytest.raises(IntegrityError):
        db_session.commit()
