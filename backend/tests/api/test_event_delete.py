"""DELETE /api/events/{id} lets an admin remove an event.

The rule "blocked with 409 while confirmed bookings exist" (decision 3) is
tested in Phase 4, once bookings exist.
"""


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


def _book_one(client, register_and_login, event):
    headers = register_and_login()["headers"]
    return client.post(f"/api/events/{event.id}/book", json={"tickets": 1}, headers=headers).json()


def test_event_with_confirmed_bookings_cannot_be_deleted(
    client, admin_headers, register_and_login, make_event
):
    event = make_event()
    _book_one(client, register_and_login, event)

    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)

    assert response.status_code == 409
    assert response.json() == {"detail": "Event has confirmed bookings and cannot be deleted"}
    assert client.get(f"/api/events/{event.id}", headers=admin_headers).status_code == 200


def test_event_with_only_cancelled_bookings_can_be_deleted(
    client, admin_headers, register_and_login, make_event, db_session
):
    from sqlalchemy import update

    from app.bookings.models import Booking

    event = make_event()
    _book_one(client, register_and_login, event)
    db_session.execute(update(Booking).values(status="cancelled"))
    db_session.commit()

    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)

    assert response.status_code == 204
