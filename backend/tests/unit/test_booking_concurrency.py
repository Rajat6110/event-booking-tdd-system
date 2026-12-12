"""Two people booking the last seat at the same moment: exactly one may succeed.

Each "person" runs in its own thread with its own database session, like two
real requests. A barrier makes both read the event before either writes, which
is the exact moment a naive "read seats, then subtract" approach breaks.
"""

import threading
from decimal import Decimal

from sqlalchemy import func, select

from app.auth.models import User
from app.bookings import service
from app.bookings.models import Booking
from app.core.errors import ConflictError
from app.events.models import Event


def test_two_bookings_for_the_last_seat_only_one_succeeds(session_factory, make_event, monkeypatch):
    event = make_event(seats_available=1, ticket_price=Decimal("10.00"))
    with session_factory() as db:
        users = [User(name=f"U{i}", email=f"u{i}@example.com", hashed_password="x") for i in range(2)]
        db.add_all(users)
        db.commit()
        user_ids = [u.id for u in users]

    # Pause every booking right after it has loaded the event, until both have.
    barrier = threading.Barrier(2, timeout=5)
    real_get_event = service.get_event

    def get_event_then_wait(db, event_id):
        loaded = real_get_event(db, event_id)
        barrier.wait()
        return loaded

    monkeypatch.setattr(service, "get_event", get_event_then_wait)

    outcomes = []

    def book(user_id):
        with session_factory() as db:
            try:
                service.book_tickets(db, db.get(User, user_id), event.id, 1)
                outcomes.append("booked")
            except ConflictError:
                outcomes.append("conflict")

    threads = [threading.Thread(target=book, args=(uid,)) for uid in user_ids]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    with session_factory() as db:
        seats_left = db.scalar(select(Event.seats_available).where(Event.id == event.id))
        booking_count = db.scalar(select(func.count()).select_from(Booking))

    assert sorted(outcomes) == ["booked", "conflict"]
    assert seats_left == 0
    assert booking_count == 1
