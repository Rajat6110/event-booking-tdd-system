"""Two cancel requests for the same booking at the same moment (a double click).

Exactly one may succeed, and the seats must come back only once. Each request
runs in its own thread with its own session. A barrier holds both right after
they have checked "is it still confirmed?", before either writes.
"""

import threading
from decimal import Decimal

from sqlalchemy import select

from app.auth.models import User
from app.bookings import service
from app.core.errors import ConflictError
from app.events.models import Event


def test_two_cancels_of_one_booking_restore_seats_only_once(session_factory, make_event, monkeypatch):
    event = make_event(seats_available=10, ticket_price=Decimal("10.00"))
    with session_factory() as db:
        user = User(name="U", email="u@example.com", hashed_password="x")
        db.add(user)
        db.commit()
        booking = service.book_tickets(db, user, event.id, 3)  # 7 seats left
        user_id, booking_id = user.id, booking.id

    barrier = threading.Barrier(2, timeout=5)
    waited = threading.local()
    real_utc_now = service.utc_now

    def utc_now_after_both_checked():
        # The first time each thread asks for the time is the "has the event
        # started?" check, which comes after the "already cancelled?" check.
        if not getattr(waited, "done", False):
            waited.done = True
            barrier.wait()
        return real_utc_now()

    monkeypatch.setattr(service, "utc_now", utc_now_after_both_checked)

    outcomes = []

    def cancel():
        with session_factory() as db:
            try:
                service.cancel_booking(db, db.get(User, user_id), booking_id)
                outcomes.append("cancelled")
            except ConflictError:
                outcomes.append("conflict")

    threads = [threading.Thread(target=cancel) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    with session_factory() as db:
        seats_left = db.scalar(select(Event.seats_available).where(Event.id == event.id))

    assert sorted(outcomes) == ["cancelled", "conflict"]
    assert seats_left == 10
