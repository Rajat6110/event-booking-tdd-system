"""DELETE /api/events/{id} lets an admin remove an event.

Policy (decision 3):
- no bookings: deleted
- any confirmed booking: 409, nothing changes
- only cancelled bookings: deleted, and the database cascades the delete to
  those cancelled bookings so no booking is left pointing at a missing event
"""

from sqlalchemy import select, update

from app.bookings.models import Booking


def test_admin_deletes_an_event_and_it_is_gone(client, admin_headers, make_event):
    event = make_event()

    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)

    assert response.status_code == 204
    assert client.get(f"/api/events/{event.id}", headers=admin_headers).status_code == 404


def test_deleting_a_missing_event_returns_404(client, admin_headers):
    response = client.delete("/api/events/999", headers=admin_headers)

    assert response.status_code == 404


def test_normal_user_cannot_delete_events(client, register_and_login, make_event):
    event = make_event()

    response = client.delete(f"/api/events/{event.id}", headers=register_and_login()["headers"])

    assert response.status_code == 403


def test_deleting_requires_login(client, make_event):
    event = make_event()

    response = client.delete(f"/api/events/{event.id}")

    assert response.status_code == 401


def _book_one(client, register_and_login, event, email="asha@example.com"):
    headers = register_and_login(email=email)["headers"]
    return client.post(f"/api/events/{event.id}/book", json={"tickets": 1}, headers=headers).json()


def _cancel(db_session, booking_id):
    db_session.execute(
        update(Booking).where(Booking.id == booking_id).values(status="cancelled")
    )
    db_session.commit()


def _bookings_for(db_session, event_id):
    db_session.expire_all()  # read fresh from the database, not from memory
    return list(db_session.scalars(select(Booking).where(Booking.event_id == event_id)))


def test_event_with_confirmed_bookings_cannot_be_deleted_and_nothing_changes(
    client, admin_headers, register_and_login, make_event, db_session
):
    event = make_event()
    booking = _book_one(client, register_and_login, event)

    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)

    assert response.status_code == 409
    assert response.json() == {"detail": "Event has confirmed bookings and cannot be deleted"}
    assert client.get(f"/api/events/{event.id}", headers=admin_headers).status_code == 200
    [kept] = _bookings_for(db_session, event.id)
    assert kept.id == booking["id"]
    assert kept.status == "confirmed"


def test_mixed_confirmed_and_cancelled_bookings_block_deletion(
    client, admin_headers, register_and_login, make_event, db_session
):
    event = make_event()
    cancelled = _book_one(client, register_and_login, event, email="a@example.com")
    _book_one(client, register_and_login, event, email="b@example.com")
    _cancel(db_session, cancelled["id"])

    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)

    assert response.status_code == 409
    assert len(_bookings_for(db_session, event.id)) == 2


def test_event_with_only_cancelled_bookings_is_deleted_with_those_bookings(
    client, admin_headers, register_and_login, make_event, db_session
):
    event = make_event()
    other_event = make_event()
    booking = _book_one(client, register_and_login, event, email="a@example.com")
    other_booking = _book_one(client, register_and_login, other_event, email="b@example.com")
    _cancel(db_session, booking["id"])

    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)

    assert response.status_code == 204
    assert client.get(f"/api/events/{event.id}", headers=admin_headers).status_code == 404
    assert _bookings_for(db_session, event.id) == []
    # Bookings for other events are untouched.
    assert [b.id for b in _bookings_for(db_session, other_event.id)] == [other_booking["id"]]
