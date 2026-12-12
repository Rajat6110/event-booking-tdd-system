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
