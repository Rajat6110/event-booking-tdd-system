# Event deletion policy log

Red, green and refactor in order, with real test output.

## Red

Three API scenarios (no bookings was already covered by `test_admin_deletes_an_event_and_it_is_gone`), each now checking the booking rows themselves after the request. I added a mixed case (one confirmed, one cancelled) because "any confirmed booking blocks" should be tested where the two kinds sit side by side. A database-level test deletes an event with plain SQL, no Python logic, to prove the cascade is an `ON DELETE CASCADE` rule in the schema.

```diff
diff --git a/backend/tests/api/test_event_delete.py b/backend/tests/api/test_event_delete.py
index 0810ff4..6c792f7 100644
--- a/backend/tests/api/test_event_delete.py
+++ b/backend/tests/api/test_event_delete.py
@@ -1,9 +1,16 @@
 """DELETE /api/events/{id} lets an admin remove an event.
 
-The rule "blocked with 409 while confirmed bookings exist" (decision 3) is
-tested in Phase 4, once bookings exist.
+Policy (decision 3):
+- no bookings: deleted
+- any confirmed booking: 409, nothing changes
+- only cancelled bookings: deleted, and the database cascades the delete to
+  those cancelled bookings so no booking is left pointing at a missing event
 """
 
+from sqlalchemy import select, update
+
+from app.bookings.models import Booking
+
 
 def test_admin_deletes_an_event_and_it_is_gone(client, admin_headers, make_event):
     event = make_event()
@@ -36,36 +43,66 @@ def test_deleting_requires_login(client, make_event):
     assert response.status_code == 401
 
 
-def _book_one(client, register_and_login, event):
-    headers = register_and_login()["headers"]
+def _book_one(client, register_and_login, event, email="asha@example.com"):
+    headers = register_and_login(email=email)["headers"]
     return client.post(f"/api/events/{event.id}/book", json={"tickets": 1}, headers=headers).json()
 
 
-def test_event_with_confirmed_bookings_cannot_be_deleted(
-    client, admin_headers, register_and_login, make_event
+def _cancel(db_session, booking_id):
+    db_session.execute(
+        update(Booking).where(Booking.id == booking_id).values(status="cancelled")
+    )
+    db_session.commit()
+
+
+def _bookings_for(db_session, event_id):
+    db_session.expire_all()  # read fresh from the database, not from memory
+    return list(db_session.scalars(select(Booking).where(Booking.event_id == event_id)))
+
+
+def test_event_with_confirmed_bookings_cannot_be_deleted_and_nothing_changes(
+    client, admin_headers, register_and_login, make_event, db_session
 ):
     event = make_event()
-    _book_one(client, register_and_login, event)
+    booking = _book_one(client, register_and_login, event)
 
     response = client.delete(f"/api/events/{event.id}", headers=admin_headers)
 
     assert response.status_code == 409
     assert response.json() == {"detail": "Event has confirmed bookings and cannot be deleted"}
     assert client.get(f"/api/events/{event.id}", headers=admin_headers).status_code == 200
+    [kept] = _bookings_for(db_session, event.id)
+    assert kept.id == booking["id"]
+    assert kept.status == "confirmed"
 
 
-def test_event_with_only_cancelled_bookings_can_be_deleted(
+def test_mixed_confirmed_and_cancelled_bookings_block_deletion(
     client, admin_headers, register_and_login, make_event, db_session
 ):
-    from sqlalchemy import update
+    event = make_event()
+    cancelled = _book_one(client, register_and_login, event, email="a@example.com")
+    _book_one(client, register_and_login, event, email="b@example.com")
+    _cancel(db_session, cancelled["id"])
+
+    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)
+
+    assert response.status_code == 409
+    assert len(_bookings_for(db_session, event.id)) == 2
 
-    from app.bookings.models import Booking
 
+def test_event_with_only_cancelled_bookings_is_deleted_with_those_bookings(
+    client, admin_headers, register_and_login, make_event, db_session
+):
     event = make_event()
-    _book_one(client, register_and_login, event)
-    db_session.execute(update(Booking).values(status="cancelled"))
-    db_session.commit()
+    other_event = make_event()
+    booking = _book_one(client, register_and_login, event, email="a@example.com")
+    other_booking = _book_one(client, register_and_login, other_event, email="b@example.com")
+    _cancel(db_session, booking["id"])
 
     response = client.delete(f"/api/events/{event.id}", headers=admin_headers)
 
     assert response.status_code == 204
+    assert client.get(f"/api/events/{event.id}", headers=admin_headers).status_code == 404
+    assert _bookings_for(db_session, event.id) == []
+    # Bookings for other events are untouched.
+    assert [b.id for b in _bookings_for(db_session, other_event.id)] == [other_booking["id"]]
diff --git a/backend/tests/unit/test_booking_model.py b/backend/tests/unit/test_booking_model.py
index 8bfdd96..18ca4e4 100644
--- a/backend/tests/unit/test_booking_model.py
+++ b/backend/tests/unit/test_booking_model.py
@@ -4,6 +4,7 @@ from datetime import timedelta
 from decimal import Decimal
 
 import pytest
+from sqlalchemy import func, select, text
 from sqlalchemy.exc import IntegrityError
 
 from app.auth.models import User
@@ -53,3 +54,17 @@ def test_database_rejects_invalid_bookings(db_session, user, make_event, overrid
 
     with pytest.raises(IntegrityError):
         db_session.commit()
+
+
+def test_deleting_an_event_row_cascades_to_its_bookings_in_the_database(db_session, user, make_event):
+    event, other_event = make_event(), make_event()
+    db_session.add_all([_booking(user, event), _booking(user, other_event)])
+    db_session.commit()
+
+    # Plain SQL, no ORM: proves the cascade is a database rule (ON DELETE CASCADE).
+    db_session.execute(text("DELETE FROM events WHERE id = :id"), {"id": event.id})
+    db_session.commit()
+
+    remaining = db_session.scalars(select(Booking.event_id)).all()
+    assert remaining == [other_event.id]
+    assert db_session.scalar(select(func.count()).select_from(Booking)) == 1
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 142 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_create.py .................                       [ 14%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_add_seats.py ..........                             [ 26%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_delete.py .......                                   [ 45%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 50%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 68%]
tests/api/test_health.py .                                               [ 69%]
tests/api/test_login.py ...                                              [ 71%]
tests/api/test_register.py ...........                                   [ 78%]
tests/unit/test_booking_concurrency.py .                                 [ 79%]
tests/unit/test_booking_model.py .....F                                  [ 83%]
tests/unit/test_config.py ...                                            [ 85%]
tests/unit/test_create_admin.py ..                                       [ 87%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
_____ test_deleting_an_event_row_cascades_to_its_bookings_in_the_database ______
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: FOREIGN KEY constraint failed

The above exception was the direct cause of the following exception:
tests/unit/test_booking_model.py:65: in test_deleting_an_event_row_cascades_to_its_bookings_in_the_database
    db_session.execute(text("DELETE FROM events WHERE id = :id"), {"id": event.id})
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:2555: in execute
    return self._execute_internal(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:2455: in _execute_internal
    result = conn.execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1494: in execute
    return meth(
.venv/lib/python3.13/site-packages/sqlalchemy/sql/elements.py:534: in _execute_on_connection
    return connection._execute_clauseelement(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1714: in _execute_clauseelement
    ret = self._execute_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1868: in _execute_context
    return self._exec_single_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1996: in _exec_single_context
    self._handle_dbapi_exception(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:2351: in _handle_dbapi_exception
    raise sqlalchemy_exception.with_traceback(exc_info[2]) from e
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) FOREIGN KEY constraint failed
E   [SQL: DELETE FROM events WHERE id = ?]
E   [parameters: (1,)]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
=========================== short test summary info ============================
FAILED tests/unit/test_booking_model.py::test_deleting_an_event_row_cascades_to_its_bookings_in_the_database
======================== 1 failed, 141 passed in 15.40s ========================
```

Only the database-level test failed: SQLite refused to delete the event because bookings point at it. The four API tests already passed, because Phase 4 deleted the cancelled bookings with an explicit `DELETE` in Python before deleting the event. They now act as guards while that is replaced by the database cascade you asked for.

**Commit (red):** `test: event deletion policy and database cascade to cancelled bookings (red)`

## Green
Add `ON DELETE CASCADE` to `bookings.event_id`, and remove the hand-written booking delete from the service. The confirmed-bookings check and the delete happen in one transaction (one `commit`).

```diff
diff --git a/backend/app/bookings/models.py b/backend/app/bookings/models.py
index b1b5775..91c587f 100644
--- a/backend/app/bookings/models.py
+++ b/backend/app/bookings/models.py
@@ -28,7 +28,10 @@ class Booking(Base):
 
     id: Mapped[int] = mapped_column(primary_key=True)
     user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
-    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"), index=True)
+    # ON DELETE CASCADE: when an event row is deleted, the database deletes its
+    # bookings in the same statement, so no booking can point at a missing event.
+    # The service only allows this when every booking is cancelled.
+    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
     tickets: Mapped[int]
     # The price per ticket at the moment of booking. Later price changes do
     # not affect bookings that were already made.
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index 6485ba9..d340fa0 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -1,6 +1,6 @@
 """Business rules for events."""
 
-from sqlalchemy import delete, exists, select, update
+from sqlalchemy import exists, select, update
 from sqlalchemy.orm import Session
 
 from app.bookings.models import Booking, BookingStatus
@@ -60,8 +60,8 @@ def delete_event(db: Session, event_id: int) -> None:
     )
     if db.scalar(select(has_confirmed)):
         raise ConflictError("Event has confirmed bookings and cannot be deleted")
-    # Only cancelled bookings are left; they go with the event.
-    db.execute(delete(Booking).where(Booking.event_id == event_id))
+    # Only cancelled bookings (if any) are left. The check above and this delete
+    # run in one transaction; the database cascade removes the cancelled bookings.
     db.delete(event)
     db.commit()
 
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 142 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_create.py .................                       [ 14%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_add_seats.py ..........                             [ 26%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_delete.py .......                                   [ 45%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 50%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 68%]
tests/api/test_health.py .                                               [ 69%]
tests/api/test_login.py ...                                              [ 71%]
tests/api/test_register.py ...........                                   [ 78%]
tests/unit/test_booking_concurrency.py .                                 [ 79%]
tests/unit/test_booking_model.py ......                                  [ 83%]
tests/unit/test_config.py ...                                            [ 85%]
tests/unit/test_create_admin.py ..                                       [ 87%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 142 passed in 16.43s =============================
```

Check (not kept): with `ondelete="CASCADE"` removed again, both the API test and the database test fail, so the API now really relies on the database cascade:

```
FAILED tests/api/test_event_delete.py::test_event_with_only_cancelled_bookings_is_deleted_with_those_bookings
FAILED tests/unit/test_booking_model.py::test_deleting_an_event_row_cascades_to_its_bookings_in_the_database
========================= 2 failed, 11 passed in 1.73s =========================
```

**Commit (green):** `feat: cascade event deletion to cancelled bookings in the database (green)`

## Refactor
None needed: `delete_event` is down to a check and a delete, and it got simpler (the manual booking delete and its import are gone). No refactor commit.

## Full suite

```
TOTAL                        443      4    99%
============================= 142 passed in 17.90s =============================
```

## Commits

```
180b810 test: event deletion policy and database cascade to cancelled bookings (red)
9f8cf1f feat: cascade event deletion to cancelled bookings in the database (green)
```
