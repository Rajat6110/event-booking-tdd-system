# Phase 5 log: my bookings and cancellation

Every TDD step in order, with real test output. Committed at the end as `test: ... (red)`, `feat: ... (green)` and `refactor:`.

## Step 1: my bookings

### Red
A new `book` fixture in `conftest.py` books through the API. Each booking in the list carries its event's details, so the My Bookings page needs no extra requests.

`backend/tests/api/test_my_bookings.py`
```python
"""GET /api/bookings/me lists the logged-in user's own bookings, newest first."""

MY_BOOKINGS_URL = "/api/bookings/me"


def test_lists_only_my_bookings_newest_first_with_event_details(
    client, register_and_login, make_event, book
):
    me = register_and_login(email="me@example.com")["headers"]
    someone_else = register_and_login(email="other@example.com")["headers"]
    rock = make_event(name="Rock Night")
    jazz = make_event(name="Jazz Evening")
    first = book(me, rock.id, 2).json()
    book(someone_else, rock.id, 1)
    second = book(me, jazz.id, 1).json()

    response = client.get(MY_BOOKINGS_URL, headers=me)

    assert response.status_code == 200
    body = response.json()
    assert [b["id"] for b in body] == [second["id"], first["id"]]
    assert body[0]["event"]["name"] == "Jazz Evening"
    assert body[1]["event"]["name"] == "Rock Night"
    assert body[1]["tickets"] == 2


def test_no_bookings_gives_an_empty_list(client, register_and_login):
    response = client.get(MY_BOOKINGS_URL, headers=register_and_login()["headers"])

    assert response.status_code == 200
    assert response.json() == []


def test_my_bookings_requires_login(client):
    assert client.get(MY_BOOKINGS_URL).status_code == 401
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 145 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_create.py .................                       [ 14%]
tests/api/test_current_user.py ......                                    [ 18%]
tests/api/test_event_add_seats.py ..........                             [ 25%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_delete.py .......                                   [ 44%]
tests/api/test_event_detail.py ...                                       [ 46%]
tests/api/test_event_list.py ...                                         [ 48%]
tests/api/test_event_search.py ...................                       [ 62%]
tests/api/test_event_update.py .......                                   [ 66%]
tests/api/test_health.py .                                               [ 67%]
tests/api/test_login.py ...                                              [ 69%]
tests/api/test_my_bookings.py FFF                                        [ 71%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py ......                                  [ 84%]
tests/unit/test_config.py ...                                            [ 86%]
tests/unit/test_create_admin.py ..                                       [ 87%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
_________ test_lists_only_my_bookings_newest_first_with_event_details __________
tests/api/test_my_bookings.py:19: in test_lists_only_my_bookings_newest_first_with_event_details
    assert response.status_code == 200
E   assert 404 == 200
E    +  where 404 = <Response [404 Not Found]>.status_code
_____________________ test_no_bookings_gives_an_empty_list _____________________
tests/api/test_my_bookings.py:30: in test_no_bookings_gives_an_empty_list
    assert response.status_code == 200
E   assert 404 == 200
E    +  where 404 = <Response [404 Not Found]>.status_code
_______________________ test_my_bookings_requires_login ________________________
tests/api/test_my_bookings.py:35: in test_my_bookings_requires_login
    assert client.get(MY_BOOKINGS_URL).status_code == 401
E   AssertionError: assert 404 == 401
E    +  where 404 = <Response [404 Not Found]>.status_code
E    +    where <Response [404 Not Found]> = get('/api/bookings/me')
E    +      where get = <starlette.testclient.TestClient object at 0x7f8f9c4da580>.get
=========================== short test summary info ============================
FAILED tests/api/test_my_bookings.py::test_lists_only_my_bookings_newest_first_with_event_details
FAILED tests/api/test_my_bookings.py::test_no_bookings_gives_an_empty_list - ...
FAILED tests/api/test_my_bookings.py::test_my_bookings_requires_login - Asser...
======================== 3 failed, 142 passed in 16.46s ========================
```

### Green
A `Booking.event` relationship, the event's details added to the booking response, and a query that loads each booking's event up front (`selectinload`: one extra query in total, not one per booking). Ties on `booked_at` fall back to the newest id.

```diff
diff --git a/backend/app/bookings/models.py b/backend/app/bookings/models.py
index 91c587f..59275b6 100644
--- a/backend/app/bookings/models.py
+++ b/backend/app/bookings/models.py
@@ -5,10 +5,11 @@ from decimal import Decimal
 from enum import StrEnum
 
 from sqlalchemy import CheckConstraint, ForeignKey, Numeric, String
-from sqlalchemy.orm import Mapped, mapped_column
+from sqlalchemy.orm import Mapped, mapped_column, relationship
 
 from app.core.database import Base
 from app.core.time import UTCDateTime, utc_now
+from app.events.models import Event
 
 
 class BookingStatus(StrEnum):
@@ -40,3 +41,5 @@ class Booking(Base):
     status: Mapped[str] = mapped_column(String(20), default=BookingStatus.CONFIRMED)
     booked_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utc_now)
     cancelled_at: Mapped[datetime | None] = mapped_column(UTCDateTime, default=None)
+
+    event: Mapped[Event] = relationship()
diff --git a/backend/app/bookings/router.py b/backend/app/bookings/router.py
index 9ea352a..4a28fb5 100644
--- a/backend/app/bookings/router.py
+++ b/backend/app/bookings/router.py
@@ -20,3 +20,8 @@ def book_tickets(
     user: User = Depends(get_current_user),
 ):
     return service.book_tickets(db, user, event_id, data.tickets)
+
+
+@router.get("/bookings/me", response_model=list[BookingOut])
+def my_bookings(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
+    return service.list_my_bookings(db, user)
diff --git a/backend/app/bookings/schemas.py b/backend/app/bookings/schemas.py
index cd860a7..0ea0085 100644
--- a/backend/app/bookings/schemas.py
+++ b/backend/app/bookings/schemas.py
@@ -6,6 +6,8 @@ from typing import Annotated
 
 from pydantic import BaseModel, ConfigDict, Field, StrictInt
 
+from app.events.schemas import EventOut
+
 
 class BookingRequest(BaseModel):
     # Strict: "2", 2.5 and true are rejected instead of being quietly converted.
@@ -24,3 +26,4 @@ class BookingOut(BaseModel):
     status: str
     booked_at: datetime
     cancelled_at: datetime | None
+    event: EventOut
diff --git a/backend/app/bookings/service.py b/backend/app/bookings/service.py
index d90ec14..c995c87 100644
--- a/backend/app/bookings/service.py
+++ b/backend/app/bookings/service.py
@@ -1,7 +1,7 @@
 """Business rules for bookings."""
 
-from sqlalchemy import update
-from sqlalchemy.orm import Session
+from sqlalchemy import select, update
+from sqlalchemy.orm import Session, selectinload
 
 from app.auth.models import User
 from app.bookings.models import Booking
@@ -46,3 +46,14 @@ def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Bookin
     db.commit()
     db.refresh(booking)
     return booking
+
+
+def list_my_bookings(db: Session, user: User) -> list[Booking]:
+    """The user's own bookings, newest first, with each booking's event loaded."""
+    query = (
+        select(Booking)
+        .where(Booking.user_id == user.id)
+        .options(selectinload(Booking.event))
+        .order_by(Booking.booked_at.desc(), Booking.id.desc())
+    )
+    return list(db.scalars(query))
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 145 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_create.py .................                       [ 14%]
tests/api/test_current_user.py ......                                    [ 18%]
tests/api/test_event_add_seats.py ..........                             [ 25%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_delete.py .......                                   [ 44%]
tests/api/test_event_detail.py ...                                       [ 46%]
tests/api/test_event_list.py ...                                         [ 48%]
tests/api/test_event_search.py ...................                       [ 62%]
tests/api/test_event_update.py .......                                   [ 66%]
tests/api/test_health.py .                                               [ 67%]
tests/api/test_login.py ...                                              [ 69%]
tests/api/test_my_bookings.py ...                                        [ 71%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py ......                                  [ 84%]
tests/unit/test_config.py ...                                            [ 86%]
tests/unit/test_create_admin.py ..                                       [ 87%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 145 passed in 16.10s =============================
```

## Step 2: cancel a booking

### Red

`backend/tests/api/test_booking_cancel.py`
```python
"""POST /api/bookings/{id}/cancel lets the booking's owner cancel before the event starts."""

from datetime import timedelta

import pytest
from sqlalchemy import update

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
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 146 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_cancel.py F                                       [  3%]
tests/api/test_booking_create.py .................                       [ 15%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_add_seats.py ..........                             [ 26%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_delete.py .......                                   [ 45%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 49%]
tests/api/test_event_search.py ...................                       [ 62%]
tests/api/test_event_update.py .......                                   [ 67%]
tests/api/test_health.py .                                               [ 67%]
tests/api/test_login.py ...                                              [ 69%]
tests/api/test_my_bookings.py ...                                        [ 71%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py ......                                  [ 84%]
tests/unit/test_config.py ...                                            [ 86%]
tests/unit/test_create_admin.py ..                                       [ 87%]
tests/unit/test_create_admin_script.py ..                                [ 89%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
_________ test_cancelling_marks_it_cancelled_and_gives_the_seats_back __________
tests/api/test_booking_cancel.py:35: in test_cancelling_marks_it_cancelled_and_gives_the_seats_back
    assert response.status_code == 200
E   assert 404 == 200
E    +  where 404 = <Response [404 Not Found]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_booking_cancel.py::test_cancelling_marks_it_cancelled_and_gives_the_seats_back
======================== 1 failed, 145 passed in 17.47s ========================
```

### Green
The simplest version: mark it cancelled and add the seats back in Python. No owner, "already cancelled" or "already started" checks yet; each comes with its own red test.

```python
def cancel_booking(db: Session, user: User, booking_id: int) -> Booking:
    booking = db.get(Booking, booking_id)
    booking.status = BookingStatus.CANCELLED
    booking.cancelled_at = utc_now()
    booking.event.seats_available += booking.tickets
    db.commit()
    db.refresh(booking)
    return booking
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 146 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_cancel.py .                                       [  3%]
tests/api/test_booking_create.py .................                       [ 15%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_add_seats.py ..........                             [ 26%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_delete.py .......                                   [ 45%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 49%]
tests/api/test_event_search.py ...................                       [ 62%]
tests/api/test_event_update.py .......                                   [ 67%]
tests/api/test_health.py .                                               [ 67%]
tests/api/test_login.py ...                                              [ 69%]
tests/api/test_my_bookings.py ...                                        [ 71%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py ......                                  [ 84%]
tests/unit/test_config.py ...                                            [ 86%]
tests/unit/test_create_admin.py ..                                       [ 87%]
tests/unit/test_create_admin_script.py ..                                [ 89%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 146 passed in 18.25s =============================
```

## Step 3: who can cancel, and when

### Red
Not your booking: 403. Already cancelled: 409, and the seats must not come back a second time. Event already started: 409. Missing booking: 404. Every rejection also checks that nothing changed.

```python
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
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 152 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_cancel.py .FFFFF.                                 [  7%]
tests/api/test_booking_create.py .................                       [ 18%]
tests/api/test_current_user.py ......                                    [ 22%]
tests/api/test_event_add_seats.py ..........                             [ 28%]
tests/api/test_event_create.py .....................                     [ 42%]
tests/api/test_event_delete.py .......                                   [ 47%]
tests/api/test_event_detail.py ...                                       [ 49%]
tests/api/test_event_list.py ...                                         [ 51%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 68%]
tests/api/test_health.py .                                               [ 69%]
tests/api/test_login.py ...                                              [ 71%]
tests/api/test_my_bookings.py ...                                        [ 73%]
tests/api/test_register.py ...........                                   [ 80%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py ......                                  [ 84%]
tests/unit/test_config.py ...                                            [ 86%]
tests/unit/test_create_admin.py ..                                       [ 88%]
tests/unit/test_create_admin_script.py ..                                [ 89%]
tests/unit/test_database.py ....                                         [ 92%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
____ test_cancelling_someone_elses_booking_returns_403_and_changes_nothing _____
tests/api/test_booking_cancel.py:51: in test_cancelling_someone_elses_booking_returns_403_and_changes_nothing
    assert response.status_code == 403
E   assert 200 == 403
E    +  where 200 = <Response [200 OK]>.status_code
_______ test_cancelling_twice_returns_409_and_seats_come_back_only_once ________
tests/api/test_booking_cancel.py:64: in test_cancelling_twice_returns_409_and_seats_come_back_only_once
    assert response.status_code == 409
E   assert 200 == 409
E    +  where 200 = <Response [200 OK]>.status_code
__________ test_cancelling_after_the_event_started_returns_409[past] ___________
tests/api/test_booking_cancel.py:80: in test_cancelling_after_the_event_started_returns_409
    assert response.status_code == 409
E   assert 200 == 409
E    +  where 200 = <Response [200 OK]>.status_code
______ test_cancelling_after_the_event_started_returns_409[just-started] _______
tests/api/test_booking_cancel.py:80: in test_cancelling_after_the_event_started_returns_409
    assert response.status_code == 409
E   assert 200 == 409
E    +  where 200 = <Response [200 OK]>.status_code
________________ test_cancelling_a_missing_booking_returns_404 _________________
tests/api/test_booking_cancel.py:86: in test_cancelling_a_missing_booking_returns_404
    response = _cancel(client, register_and_login()["headers"], 999)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/api/test_booking_cancel.py:13: in _cancel
    return client.post(f"/api/bookings/{booking_id}/cancel", headers=headers)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1204: in post
    return self.request(
.venv/lib/python3.13/site-packages/starlette/testclient.py:518: in request
    return super().request(
.venv/lib/python3.13/site-packages/httpx2/_client.py:794: in request
    return self.send(request, auth=auth, follow_redirects=follow_redirects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:991: in send
    raise exc
.venv/lib/python3.13/site-packages/httpx2/_client.py:985: in send
    response.read()
.venv/lib/python3.13/site-packages/httpx2/_models.py:891: in read
    self._content = b"".join(self.iter_bytes())
                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:907: in iter_bytes
    for raw_bytes in self.iter_raw():
                     ^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:962: in iter_raw
    for raw_stream_bytes in self.stream:
                            ^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:138: in __iter__
    yield from self._stream
.venv/lib/python3.13/site-packages/starlette/testclient.py:384: in iter_body
    exit_stack.close()
/usr/local/lib/python3.13/contextlib.py:627: in close
    self.__exit__(None, None, None)
/usr/local/lib/python3.13/contextlib.py:619: in __exit__
    raise exc
/usr/local/lib/python3.13/contextlib.py:604: in __exit__
    if cb(*exc_details):
       ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:399: in close_app
    raise exception
.venv/lib/python3.13/site-packages/anyio/from_thread.py:272: in _call_func
    retval = await retval_or_awaitable
             ^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:366: in run_app
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/applications.py:1222: in __call__
    await super().__call__(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/applications.py:96: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:186: in __call__
    raise exc
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:164: in __call__
    await self.app(scope, receive, _send)
.venv/lib/python3.13/site-packages/fastapi/telemetry/_asgi.py:164: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/_body_limit.py:80: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/exceptions.py:63: in __call__
    await wrap_app_handling_exceptions(self.app, conn)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/middleware/asyncexitstack.py:18: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/routing.py:683: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:2965: in app
    await route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1922: in handle
    await self.original_router.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:3051: in handle
    await included_router._handle_selected(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1951: in _handle_selected
    await original_route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1379: in handle
    await effective_context.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:179: in app
    await wrap_app_handling_exceptions(app, request)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/routing.py:165: in app
    response = await f(request)
               ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/routing.py:769: in app
    raw_response = await run_endpoint_function(
.venv/lib/python3.13/site-packages/fastapi/routing.py:390: in run_endpoint_function
    return await run_in_threadpool(
.venv/lib/python3.13/site-packages/starlette/concurrency.py:34: in run_in_threadpool
    return await anyio.to_thread.run_sync(func)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/to_thread.py:65: in run_sync
    return await get_async_backend().run_sync_in_worker_thread(
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:2779: in run_sync_in_worker_thread
    return await future
           ^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:1124: in run
    result = context.run(func, *args)
             ^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/telemetry/_api.py:251: in _run_sync_endpoint
    return function(**arguments)
           ^^^^^^^^^^^^^^^^^^^^^
app/bookings/router.py:36: in cancel_booking
    return service.cancel_booking(db, user, booking_id)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/bookings/service.py:64: in cancel_booking
    booking.status = BookingStatus.CANCELLED
    ^^^^^^^^^^^^^^
E   AttributeError: 'NoneType' object has no attribute 'status' and no __dict__ for setting new attributes
=========================== short test summary info ============================
FAILED tests/api/test_booking_cancel.py::test_cancelling_someone_elses_booking_returns_403_and_changes_nothing
FAILED tests/api/test_booking_cancel.py::test_cancelling_twice_returns_409_and_seats_come_back_only_once
FAILED tests/api/test_booking_cancel.py::test_cancelling_after_the_event_started_returns_409[past]
FAILED tests/api/test_booking_cancel.py::test_cancelling_after_the_event_started_returns_409[just-started]
FAILED tests/api/test_booking_cancel.py::test_cancelling_a_missing_booking_returns_404
======================== 5 failed, 147 passed in 19.76s ========================
```

Note: `test_cancelling_requires_login` already passed in the red run, thanks to `get_current_user` from Phase 1.

### Green
Four plain checks, in this order: exists (404), yours (403), not already cancelled (409), event not started (409). The "already cancelled" check is a Python check for now; step 4 shows why that is not enough.

```python
def cancel_booking(db: Session, user: User, booking_id: int) -> Booking:
    booking = db.get(Booking, booking_id)
    if booking is None:
        raise NotFoundError("Booking not found")
    if booking.user_id != user.id:
        raise ForbiddenError("You can only cancel your own bookings")
    if booking.status == BookingStatus.CANCELLED:
        raise ConflictError("Booking is already cancelled")
    if booking.event.starts_at <= utc_now():
        raise ConflictError("Event has already started")
    booking.status = BookingStatus.CANCELLED
    booking.cancelled_at = utc_now()
    booking.event.seats_available += booking.tickets
    db.commit()
    db.refresh(booking)
    return booking
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 152 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_cancel.py .......                                 [  7%]
tests/api/test_booking_create.py .................                       [ 18%]
tests/api/test_current_user.py ......                                    [ 22%]
tests/api/test_event_add_seats.py ..........                             [ 28%]
tests/api/test_event_create.py .....................                     [ 42%]
tests/api/test_event_delete.py .......                                   [ 47%]
tests/api/test_event_detail.py ...                                       [ 49%]
tests/api/test_event_list.py ...                                         [ 51%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 68%]
tests/api/test_health.py .                                               [ 69%]
tests/api/test_login.py ...                                              [ 71%]
tests/api/test_my_bookings.py ...                                        [ 73%]
tests/api/test_register.py ...........                                   [ 80%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py ......                                  [ 84%]
tests/unit/test_config.py ...                                            [ 86%]
tests/unit/test_create_admin.py ..                                       [ 88%]
tests/unit/test_create_admin_script.py ..                                [ 89%]
tests/unit/test_database.py ....                                         [ 92%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 152 passed in 19.08s =============================
```

## Step 4: double cancel (review risk table)

### Red
Same technique as the Phase 4 double-booking test: two threads, two sessions, one real SQLite file, and a barrier that holds both requests after the "already cancelled?" check.

`backend/tests/unit/test_cancel_concurrency.py`
```python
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
```

```
$ pytest tests/unit/test_cancel_concurrency.py
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
plugins: anyio-4.16.0, cov-7.1.0
collected 1 item

tests/unit/test_cancel_concurrency.py F                                  [100%]

=================================== FAILURES ===================================
___________ test_two_cancels_of_one_booking_restore_seats_only_once ____________
tests/unit/test_cancel_concurrency.py:61: in test_two_cancels_of_one_booking_restore_seats_only_once
    assert sorted(outcomes) == ["cancelled", "conflict"]
E   AssertionError: assert ['cancelled', 'cancelled'] == ['cancelled', 'conflict']
E     
E     At index 1 diff: 'cancelled' != 'conflict'
E     Use -v to get more diff
=========================== short test summary info ============================
FAILED tests/unit/test_cancel_concurrency.py::test_two_cancels_of_one_booking_restore_seats_only_once
============================== 1 failed in 0.23s ===============================
```

Both requests cancelled the same booking, so the seats would have come back twice.

### Green
The status change becomes one conditional `UPDATE ... WHERE status = 'confirmed'`. Only the request that actually changed the row gives the seats back, in the same transaction, again with one `UPDATE` that adds in the database.

```python
def cancel_booking(db: Session, user: User, booking_id: int) -> Booking:
    booking = db.get(Booking, booking_id)
    if booking is None:
        raise NotFoundError("Booking not found")
    if booking.user_id != user.id:
        raise ForbiddenError("You can only cancel your own bookings")
    if booking.status == BookingStatus.CANCELLED:
        raise ConflictError("Booking is already cancelled")
    if booking.event.starts_at <= utc_now():
        raise ConflictError("Event has already started")
    # Flip the status with ONE conditional UPDATE, so only one of two
    # simultaneous cancels can succeed. Seats are given back only if it did.
    flipped = db.execute(
        update(Booking)
        .where(Booking.id == booking.id, Booking.status == BookingStatus.CONFIRMED)
        .values(status=BookingStatus.CANCELLED, cancelled_at=utc_now())
    )
    if flipped.rowcount == 0:
        db.rollback()
        raise ConflictError("Booking is already cancelled")
    db.execute(
        update(Event)
        .where(Event.id == booking.event_id)
        .values(seats_available=Event.seats_available + booking.tickets)
    )
    db.commit()
    db.refresh(booking)
    return booking
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 153 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_cancel.py .......                                 [  7%]
tests/api/test_booking_create.py .................                       [ 18%]
tests/api/test_current_user.py ......                                    [ 22%]
tests/api/test_event_add_seats.py ..........                             [ 28%]
tests/api/test_event_create.py .....................                     [ 42%]
tests/api/test_event_delete.py .......                                   [ 47%]
tests/api/test_event_detail.py ...                                       [ 49%]
tests/api/test_event_list.py ...                                         [ 50%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 67%]
tests/api/test_health.py .                                               [ 68%]
tests/api/test_login.py ...                                              [ 70%]
tests/api/test_my_bookings.py ...                                        [ 72%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py ......                                  [ 84%]
tests/unit/test_cancel_concurrency.py .                                  [ 84%]
tests/unit/test_config.py ...                                            [ 86%]
tests/unit/test_create_admin.py ..                                       [ 88%]
tests/unit/test_create_admin_script.py ..                                [ 89%]
tests/unit/test_database.py ....                                         [ 92%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 153 passed in 18.09s =============================
```

Flakiness check: the concurrency test passed 30 of 30 runs.


## Refactor (after the feat commit, all tests green)

1. **Booking service split into small named steps.** `book_tickets` and `cancel_booking` now read as lists of steps: `_ensure_not_started` (shared by both, so the "now < starts_at" rule lives in one place), `_take_seats` and `_give_back_seats`, `_mark_cancelled`, `_get_own_booking`. The two repeated error messages became constants.
2. **One booking helper for tests.** `test_booking_create.py` had its own `_book` helper; it now uses the shared `book` fixture added in this phase, and drops the `client` argument where a test no longer needs it.

```diff
diff --git a/backend/app/bookings/service.py b/backend/app/bookings/service.py
index cc22bef..735110a 100644
--- a/backend/app/bookings/service.py
+++ b/backend/app/bookings/service.py
@@ -11,6 +11,16 @@ from app.events.models import Event
 from app.events.service import get_event
 
 
+EVENT_STARTED = "Event has already started"
+ALREADY_CANCELLED = "Booking is already cancelled"
+
+
+def _ensure_not_started(event: Event) -> None:
+    """Booking and cancelling are only allowed while now < starts_at."""
+    if event.starts_at <= utc_now():
+        raise ConflictError(EVENT_STARTED)
+
+
 def _take_seats(db: Session, event: Event, tickets: int) -> None:
     """Subtract seats with ONE conditional UPDATE, or raise ConflictError.
 
@@ -29,11 +39,43 @@ def _take_seats(db: Session, event: Event, tickets: int) -> None:
         raise ConflictError(f"Not enough seats: only {event.seats_available} left")
 
 
+def _give_back_seats(db: Session, event_id: int, tickets: int) -> None:
+    """Add seats back in the database, so simultaneous changes cannot be lost."""
+    db.execute(
+        update(Event)
+        .where(Event.id == event_id)
+        .values(seats_available=Event.seats_available + tickets)
+    )
+
+
+def _mark_cancelled(db: Session, booking: Booking) -> None:
+    """Flip confirmed -> cancelled with ONE conditional UPDATE, or raise ConflictError.
+
+    Of two simultaneous cancels, only one can change the row.
+    """
+    flipped = db.execute(
+        update(Booking)
+        .where(Booking.id == booking.id, Booking.status == BookingStatus.CONFIRMED)
+        .values(status=BookingStatus.CANCELLED, cancelled_at=utc_now())
+    )
+    if flipped.rowcount == 0:
+        db.rollback()
+        raise ConflictError(ALREADY_CANCELLED)
+
+
+def _get_own_booking(db: Session, user: User, booking_id: int) -> Booking:
+    booking = db.get(Booking, booking_id)
+    if booking is None:
+        raise NotFoundError("Booking not found")
+    if booking.user_id != user.id:
+        raise ForbiddenError("You can only cancel your own bookings")
+    return booking
+
+
 def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Booking:
     """Book tickets for a user. The seat change and the booking are saved together."""
     event = get_event(db, event_id)
-    if event.starts_at <= utc_now():
-        raise ConflictError("Event has already started")
+    _ensure_not_started(event)
     _take_seats(db, event, tickets)
     booking = Booking(
         user_id=user.id,
@@ -60,30 +102,16 @@ def list_my_bookings(db: Session, user: User) -> list[Booking]:
 
 
 def cancel_booking(db: Session, user: User, booking_id: int) -> Booking:
-    booking = db.get(Booking, booking_id)
-    if booking is None:
-        raise NotFoundError("Booking not found")
-    if booking.user_id != user.id:
-        raise ForbiddenError("You can only cancel your own bookings")
+    """Cancel the user's own booking before the event starts, and give the seats back.
+
+    The status change and the seat change are saved together.
+    """
+    booking = _get_own_booking(db, user, booking_id)
     if booking.status == BookingStatus.CANCELLED:
-        raise ConflictError("Booking is already cancelled")
-    if booking.event.starts_at <= utc_now():
-        raise ConflictError("Event has already started")
-    # Flip the status with ONE conditional UPDATE, so only one of two
-    # simultaneous cancels can succeed. Seats are given back only if it did.
-    flipped = db.execute(
-        update(Booking)
-        .where(Booking.id == booking.id, Booking.status == BookingStatus.CONFIRMED)
-        .values(status=BookingStatus.CANCELLED, cancelled_at=utc_now())
-    )
-    if flipped.rowcount == 0:
-        db.rollback()
-        raise ConflictError("Booking is already cancelled")
-    db.execute(
-        update(Event)
-        .where(Event.id == booking.event_id)
-        .values(seats_available=Event.seats_available + booking.tickets)
-    )
+        raise ConflictError(ALREADY_CANCELLED)
+    _ensure_not_started(booking.event)
+    _mark_cancelled(db, booking)
+    _give_back_seats(db, booking.event_id, booking.tickets)
     db.commit()
     db.refresh(booking)
     return booking
diff --git a/backend/tests/api/test_booking_create.py b/backend/tests/api/test_booking_create.py
index da05b72..1e6932d 100644
--- a/backend/tests/api/test_booking_create.py
+++ b/backend/tests/api/test_booking_create.py
@@ -8,22 +8,18 @@ import pytest
 from app.bookings.models import Booking
 
 
-def _book(client, headers, event_id, tickets):
-    return client.post(f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers)
-
-
 def _seats_left(db_session, event):
     db_session.refresh(event)
     return event.seats_available
 
 
 def test_booking_two_tickets_confirms_and_takes_two_seats(
-    client, register_and_login, make_event, db_session
+    book, register_and_login, make_event, db_session
 ):
     login = register_and_login()
     event = make_event(seats_available=10, ticket_price=Decimal("100.00"))
 
-    response = _book(client, login["headers"], event.id, 2)
+    response = book(login["headers"], event.id, 2)
 
     assert response.status_code == 201
     body = response.json()
@@ -36,21 +32,21 @@ def test_booking_two_tickets_confirms_and_takes_two_seats(
     assert _seats_left(db_session, event) == 8
 
 
-def test_total_price_is_exact(client, register_and_login, make_event):
+def test_total_price_is_exact(book, register_and_login, make_event):
     event = make_event(ticket_price=Decimal("199.99"))
 
-    body = _book(client, register_and_login()["headers"], event.id, 3).json()
+    body = book(register_and_login()["headers"], event.id, 3).json()
 
     assert body["unit_price"] == "199.99"
     assert body["total_price"] == "599.97"
 
 
 def test_booking_keeps_its_price_after_the_event_price_changes(
-    client, register_and_login, admin_headers, make_event, db_session
+    book, client, register_and_login, admin_headers, make_event, db_session
 ):
     headers = register_and_login()["headers"]
     event = make_event(ticket_price=Decimal("100.00"))
-    booking_id = _book(client, headers, event.id, 2).json()["id"]
+    booking_id = book(headers, event.id, 2).json()["id"]
 
     payload = client.get(f"/api/events/{event.id}", headers=headers).json()
     del payload["id"]
@@ -66,11 +62,11 @@ def test_booking_keeps_its_price_after_the_event_price_changes(
     "tickets", [0, -1, 2.5, "2", True, None], ids=["zero", "negative", "decimal", "string", "bool", "null"]
 )
 def test_bad_ticket_count_returns_422_and_seats_stay_the_same(
-    client, register_and_login, make_event, db_session, tickets
+    book, register_and_login, make_event, db_session, tickets
 ):
     event = make_event(seats_available=10)
 
-    response = _book(client, register_and_login()["headers"], event.id, tickets)
+    response = book(register_and_login()["headers"], event.id, tickets)
 
     assert response.status_code == 422
     assert _seats_left(db_session, event) == 10
@@ -85,11 +81,11 @@ def test_missing_tickets_field_returns_422(client, register_and_login, make_even
 
 
 def test_more_tickets_than_seats_returns_409_and_seats_stay_the_same(
-    client, register_and_login, make_event, db_session
+    book, register_and_login, make_event, db_session
 ):
     event = make_event(seats_available=3)
 
-    response = _book(client, register_and_login()["headers"], event.id, 4)
+    response = book(register_and_login()["headers"], event.id, 4)
 
     assert response.status_code == 409
     assert response.json() == {"detail": "Not enough seats: only 3 left"}
@@ -97,20 +93,20 @@ def test_more_tickets_than_seats_returns_409_and_seats_stay_the_same(
 
 
 def test_booking_exactly_the_last_seats_works_and_leaves_zero(
-    client, register_and_login, make_event, db_session
+    book, register_and_login, make_event, db_session
 ):
     event = make_event(seats_available=3)
 
-    response = _book(client, register_and_login()["headers"], event.id, 3)
+    response = book(register_and_login()["headers"], event.id, 3)
 
     assert response.status_code == 201
     assert _seats_left(db_session, event) == 0
 
 
-def test_sold_out_event_returns_409(client, register_and_login, make_event):
+def test_sold_out_event_returns_409(book, register_and_login, make_event):
     event = make_event(seats_available=0)
 
-    response = _book(client, register_and_login()["headers"], event.id, 1)
+    response = book(register_and_login()["headers"], event.id, 1)
 
     assert response.status_code == 409
 
@@ -119,19 +115,19 @@ def test_sold_out_event_returns_409(client, register_and_login, make_event):
     "starts_in", [timedelta(days=-1), timedelta(seconds=-1)], ids=["past", "just-started"]
 )
 def test_event_that_has_started_cannot_be_booked(
-    client, register_and_login, make_event, db_session, starts_in
+    book, register_and_login, make_event, db_session, starts_in
 ):
     event = make_event(starts_in=starts_in, seats_available=10)
 
-    response = _book(client, register_and_login()["headers"], event.id, 1)
+    response = book(register_and_login()["headers"], event.id, 1)
 
     assert response.status_code == 409
     assert response.json() == {"detail": "Event has already started"}
     assert _seats_left(db_session, event) == 10
 
 
-def test_booking_a_missing_event_returns_404(client, register_and_login):
-    response = _book(client, register_and_login()["headers"], 999, 1)
+def test_booking_a_missing_event_returns_404(book, register_and_login):
+    response = book(register_and_login()["headers"], 999, 1)
 
     assert response.status_code == 404
 
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 153 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_cancel.py .......                                 [  7%]
tests/api/test_booking_create.py .................                       [ 18%]
tests/api/test_current_user.py ......                                    [ 22%]
tests/api/test_event_add_seats.py ..........                             [ 28%]
tests/api/test_event_create.py .....................                     [ 42%]
tests/api/test_event_delete.py .......                                   [ 47%]
tests/api/test_event_detail.py ...                                       [ 49%]
tests/api/test_event_list.py ...                                         [ 50%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 67%]
tests/api/test_health.py .                                               [ 68%]
tests/api/test_login.py ...                                              [ 70%]
tests/api/test_my_bookings.py ...                                        [ 72%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py ......                                  [ 84%]
tests/unit/test_cancel_concurrency.py .                                  [ 84%]
tests/unit/test_config.py ...                                            [ 86%]
tests/unit/test_create_admin.py ..                                       [ 88%]
tests/unit/test_create_admin_script.py ..                                [ 89%]
tests/unit/test_database.py ....                                         [ 92%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 153 passed in 21.24s =============================
```

## Commits

Before committing the tests on their own, I removed the Phase 5 code and ran the suite, to confirm the `(red)` commit really is red: `= 11 failed, 142 passed, 2 warnings in 21.19s =`

```
5c4f7c6 test: specify my bookings and booking cancellation (red)
d138130 feat: list my bookings and cancel bookings atomically (green)
3a9d6b6 refactor: split booking service into named steps and share test helper
```

## Backend coverage (with branch coverage)

```
================================ tests coverage ================================
_______________ coverage: platform linux, python 3.13.18-final-0 _______________

Name                       Stmts   Miss Branch BrPart  Cover   Missing
----------------------------------------------------------------------
app/__init__.py                0      0      0      0   100%
app/auth/__init__.py           0      0      0      0   100%
app/auth/models.py            13      0      0      0   100%
app/auth/router.py            18      0      0      0   100%
app/auth/schemas.py           21      0      0      0   100%
app/auth/service.py           25      0      4      0   100%
app/bookings/__init__.py       0      0      0      0   100%
app/bookings/models.py        25      0      0      0   100%
app/bookings/router.py        17      0      0      0   100%
app/bookings/schemas.py       19      0      0      0   100%
app/bookings/service.py       55      0     12      0   100%
app/core/__init__.py           0      0      0      0   100%
app/core/config.py             8      0      0      0   100%
app/core/database.py          20      4      0      0    80%   38-42
app/core/dependencies.py      18      0      4      0   100%
app/core/errors.py            13      0      0      0   100%
app/core/security.py          22      0      0      0   100%
app/core/time.py              18      0      6      0   100%
app/events/__init__.py         0      0      0      0   100%
app/events/models.py          18      0      0      0   100%
app/events/router.py          31      0      0      0   100%
app/events/schemas.py         51      0      6      0   100%
app/events/service.py         69      0     24      0   100%
app/main.py                   23      0      0      0   100%
----------------------------------------------------------------------
TOTAL                        484      4     56      0    99%
============================= 153 passed in 20.80s =============================
```

Every line and every branch is covered except the production `get_db`, which tests replace on purpose with a per-test database.

## Smoke test against the real server

```
$ GET /api/bookings/me
   [(1, 'confirmed', 3, 'Rock Night')]
$ POST /api/bookings/1/cancel   (someone else)
{"detail":"You can only cancel your own bookings"}  -> 403
$ POST /api/bookings/1/cancel   (owner)
   cancelled cancelled_at set: True
$ POST /api/bookings/1/cancel   (again)
{"detail":"Booking is already cancelled"}  -> 409
$ GET /api/events/1  (seats back to 10?)
   seats_available: 10
```
