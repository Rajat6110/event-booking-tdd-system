# Phase 3 log: search and filter

Every step is shown in the order it happened. Test output is copied from the real runs.

## Step 1: text filters (name, venue, category)

### Red
Partial and case-insensitive, as the roadmap says. One addition: a `%` typed by the user must be matched literally. In SQL `LIKE`, `%` means "anything", so `100%` would otherwise also match `1000 Voices`.

`backend/tests/api/test_event_search.py`
```python
"""GET /api/events/search filters upcoming events by text, category, dates and price."""

from datetime import timedelta

import pytest

SEARCH_URL = "/api/events/search"


@pytest.fixture
def search(client, register_and_login):
    headers = register_and_login()["headers"]

    def _search(**params):
        response = client.get(SEARCH_URL, params=params, headers=headers)
        assert response.status_code == 200, response.text
        return [event["name"] for event in response.json()]

    return _search


@pytest.fixture
def three_events(make_event):
    make_event(name="Rock Night", venue="City Arena", category="concert")
    make_event(name="Tech Summit", venue="Expo Centre", category="conference")
    make_event(name="Cup Final", venue="City Stadium", category="sports")


@pytest.mark.parametrize(
    "params, expected",
    [
        ({"name": "rock"}, ["Rock Night"]),
        ({"name": "SUMM"}, ["Tech Summit"]),
        ({"venue": "city"}, ["Rock Night", "Cup Final"]),
        ({"category": "CONF"}, ["Tech Summit"]),
        ({"name": "nothing like this"}, []),
    ],
    ids=["name", "name-upper-case", "venue-two-matches", "category", "no-match"],
)
def test_text_filters_match_partially_and_ignore_case(search, three_events, params, expected):
    assert sorted(search(**params)) == sorted(expected)


def test_percent_sign_in_search_text_is_matched_literally(search, make_event):
    make_event(name="100% Rock")
    make_event(name="1000 Voices")

    assert search(name="100%") == ["100% Rock"]
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 102 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_current_user.py ......                                    [  9%]
tests/api/test_event_add_seats.py ..........                             [ 19%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_delete.py ....                                      [ 44%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 50%]
tests/api/test_event_search.py FFFFFF                                    [ 55%]
tests/api/test_event_update.py .......                                   [ 62%]
tests/api/test_health.py .                                               [ 63%]
tests/api/test_login.py ...                                              [ 66%]
tests/api/test_register.py ...........                                   [ 77%]
tests/unit/test_config.py ...                                            [ 80%]
tests/unit/test_create_admin.py ..                                       [ 82%]
tests/unit/test_create_admin_script.py ..                                [ 84%]
tests/unit/test_database.py ....                                         [ 88%]
tests/unit/test_event_model.py ....                                      [ 92%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
___________ test_text_filters_match_partially_and_ignore_case[name] ____________
tests/api/test_event_search.py:41: in test_text_filters_match_partially_and_ignore_case
    assert sorted(search(**params)) == sorted(expected)
                  ^^^^^^^^^^^^^^^^
tests/api/test_event_search.py:16: in _search
    assert response.status_code == 200, response.text
E   AssertionError: {"detail":[{"type":"int_parsing","loc":["path","event_id"],"msg":"Input should be a valid integer, unable to parse string as an integer","input":"search"}]}
E   assert 422 == 200
E    +  where 422 = <Response [422 Unprocessable Content]>.status_code
______ test_text_filters_match_partially_and_ignore_case[name-upper-case] ______
tests/api/test_event_search.py:41: in test_text_filters_match_partially_and_ignore_case
    assert sorted(search(**params)) == sorted(expected)
                  ^^^^^^^^^^^^^^^^
tests/api/test_event_search.py:16: in _search
    assert response.status_code == 200, response.text
E   AssertionError: {"detail":[{"type":"int_parsing","loc":["path","event_id"],"msg":"Input should be a valid integer, unable to parse string as an integer","input":"search"}]}
E   assert 422 == 200
E    +  where 422 = <Response [422 Unprocessable Content]>.status_code
_____ test_text_filters_match_partially_and_ignore_case[venue-two-matches] _____
tests/api/test_event_search.py:41: in test_text_filters_match_partially_and_ignore_case
    assert sorted(search(**params)) == sorted(expected)
                  ^^^^^^^^^^^^^^^^
tests/api/test_event_search.py:16: in _search
    assert response.status_code == 200, response.text
E   AssertionError: {"detail":[{"type":"int_parsing","loc":["path","event_id"],"msg":"Input should be a valid integer, unable to parse string as an integer","input":"search"}]}
E   assert 422 == 200
E    +  where 422 = <Response [422 Unprocessable Content]>.status_code
_________ test_text_filters_match_partially_and_ignore_case[category] __________
tests/api/test_event_search.py:41: in test_text_filters_match_partially_and_ignore_case
    assert sorted(search(**params)) == sorted(expected)
                  ^^^^^^^^^^^^^^^^
tests/api/test_event_search.py:16: in _search
    assert response.status_code == 200, response.text
E   AssertionError: {"detail":[{"type":"int_parsing","loc":["path","event_id"],"msg":"Input should be a valid integer, unable to parse string as an integer","input":"search"}]}
E   assert 422 == 200
E    +  where 422 = <Response [422 Unprocessable Content]>.status_code
_________ test_text_filters_match_partially_and_ignore_case[no-match] __________
tests/api/test_event_search.py:41: in test_text_filters_match_partially_and_ignore_case
    assert sorted(search(**params)) == sorted(expected)
                  ^^^^^^^^^^^^^^^^
tests/api/test_event_search.py:16: in _search
    assert response.status_code == 200, response.text
E   AssertionError: {"detail":[{"type":"int_parsing","loc":["path","event_id"],"msg":"Input should be a valid integer, unable to parse string as an integer","input":"search"}]}
E   assert 422 == 200
E    +  where 422 = <Response [422 Unprocessable Content]>.status_code
____________ test_percent_sign_in_search_text_is_matched_literally _____________
tests/api/test_event_search.py:48: in test_percent_sign_in_search_text_is_matched_literally
    assert search(name="100%") == ["100% Rock"]
           ^^^^^^^^^^^^^^^^^^^
tests/api/test_event_search.py:16: in _search
    assert response.status_code == 200, response.text
E   AssertionError: {"detail":[{"type":"int_parsing","loc":["path","event_id"],"msg":"Input should be a valid integer, unable to parse string as an integer","input":"search"}]}
E   assert 422 == 200
E    +  where 422 = <Response [422 Unprocessable Content]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_search.py::test_text_filters_match_partially_and_ignore_case[name]
FAILED tests/api/test_event_search.py::test_text_filters_match_partially_and_ignore_case[name-upper-case]
FAILED tests/api/test_event_search.py::test_text_filters_match_partially_and_ignore_case[venue-two-matches]
FAILED tests/api/test_event_search.py::test_text_filters_match_partially_and_ignore_case[category]
FAILED tests/api/test_event_search.py::test_text_filters_match_partially_and_ignore_case[no-match]
FAILED tests/api/test_event_search.py::test_percent_sign_in_search_text_is_matched_literally
======================== 6 failed, 96 passed in 12.96s =========================
```

The failure is exactly review issue #3: `/api/events/search` was matched by `/api/events/{event_id}`, and FastAPI tried to read `search` as a number.

### Green
Declare `/search` before `/{event_id}`, read the filters as an optional query model, and build the query one filter at a time.

```diff
diff --git a/backend/app/events/router.py b/backend/app/events/router.py
index bdd0bda..a8b9600 100644
--- a/backend/app/events/router.py
+++ b/backend/app/events/router.py
@@ -1,12 +1,14 @@
 """HTTP endpoints for events. Thin: they only call the service."""
 
-from fastapi import APIRouter, Depends, status
+from typing import Annotated
+
+from fastapi import APIRouter, Depends, Query, status
 from sqlalchemy.orm import Session
 
 from app.core.database import get_db
 from app.core.dependencies import get_current_user, require_admin
 from app.events import service
-from app.events.schemas import AddSeatsRequest, EventCreate, EventOut
+from app.events.schemas import AddSeatsRequest, EventCreate, EventOut, EventSearch
 
 router = APIRouter(prefix="/api/events", tags=["events"])
 
@@ -28,6 +30,13 @@ def list_events(db: Session = Depends(get_db)):
     return service.list_upcoming_events(db)
 
 
+# Must be declared before "/{event_id}". FastAPI tries routes in order, and
+# would otherwise read "search" as an event id and answer 422.
+@router.get("/search", response_model=list[EventOut], dependencies=LOGGED_IN)
+def search_events(filters: Annotated[EventSearch, Query()], db: Session = Depends(get_db)):
+    return service.search_events(db, filters)
+
+
 @router.get("/{event_id}", response_model=EventOut, dependencies=LOGGED_IN)
 def get_event(event_id: int, db: Session = Depends(get_db)):
     return service.get_event(db, event_id)
diff --git a/backend/app/events/schemas.py b/backend/app/events/schemas.py
index cc13f9d..ec32c30 100644
--- a/backend/app/events/schemas.py
+++ b/backend/app/events/schemas.py
@@ -60,3 +60,11 @@ class EventOut(BaseModel):
 class AddSeatsRequest(BaseModel):
     # Strict: "50", 2.5 and true are rejected instead of being quietly converted.
     seats: Annotated[StrictInt, Field(gt=0)]
+
+
+class EventSearch(BaseModel):
+    """Query parameters for GET /api/events/search. Every filter is optional."""
+
+    name: str | None = None
+    venue: str | None = None
+    category: str | None = None
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index 8cf296c..b52602a 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -6,7 +6,7 @@ from sqlalchemy.orm import Session
 from app.core.errors import ConflictError, NotFoundError
 from app.core.time import utc_now
 from app.events.models import Event
-from app.events.schemas import EventCreate
+from app.events.schemas import EventCreate, EventSearch
 
 CODE_TAKEN = "Event code already exists"
 
@@ -70,3 +70,20 @@ def add_seats(db: Session, event_id: int, seats: int) -> Event:
     db.commit()
     db.refresh(event)
     return event
+
+
+def _contains(column, text: str):
+    """Case-insensitive "contains", treating % and _ in the text literally."""
+    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
+    return column.ilike(f"%{escaped}%", escape="\\")
+
+
+def search_events(db: Session, filters: EventSearch) -> list[Event]:
+    query = select(Event).where(Event.starts_at > utc_now()).order_by(Event.starts_at)
+    if filters.name:
+        query = query.where(_contains(Event.name, filters.name))
+    if filters.venue:
+        query = query.where(_contains(Event.venue, filters.venue))
+    if filters.category:
+        query = query.where(_contains(Event.category, filters.category))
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
collected 102 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_current_user.py ......                                    [  9%]
tests/api/test_event_add_seats.py ..........                             [ 19%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_delete.py ....                                      [ 44%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 50%]
tests/api/test_event_search.py ......                                    [ 55%]
tests/api/test_event_update.py .......                                   [ 62%]
tests/api/test_health.py .                                               [ 63%]
tests/api/test_login.py ...                                              [ 66%]
tests/api/test_register.py ...........                                   [ 77%]
tests/unit/test_config.py ...                                            [ 80%]
tests/unit/test_create_admin.py ..                                       [ 82%]
tests/unit/test_create_admin_script.py ..                                [ 84%]
tests/unit/test_database.py ....                                         [ 88%]
tests/unit/test_event_model.py ....                                      [ 92%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 102 passed in 12.56s =============================
```

## Step 2: date range

### Red
`date_from` and `date_to` are full date-times with a time zone (for example `2027-01-10T00:00:00+05:30`), and both ends are included. Full date-times instead of plain dates matter because "10 January" starts at a different moment in India than in UTC. The frontend will send the start and end of the chosen local days.

```python
@pytest.fixture
def dated_events(make_event):
    """Three events 5, 10 and 15 days from now. Returns their start times by name."""
    base = utc_now().replace(microsecond=0)
    starts = {name: base + timedelta(days=days) for name, days in [("D5", 5), ("D10", 10), ("D15", 15)]}
    for name, starts_at in starts.items():
        make_event(name=name, starts_at=starts_at)
    return starts


def test_date_range_is_inclusive_at_both_ends(search, dated_events):
    result = search(
        date_from=dated_events["D5"].isoformat(), date_to=dated_events["D10"].isoformat()
    )

    assert result == ["D5", "D10"]


def test_date_from_alone_and_date_to_alone(search, dated_events):
    assert search(date_from=dated_events["D10"].isoformat()) == ["D10", "D15"]
    assert search(date_to=dated_events["D10"].isoformat()) == ["D5", "D10"]


def test_date_from_after_date_to_returns_422(client, register_and_login, dated_events):
    response = client.get(
        SEARCH_URL,
        params={
            "date_from": dated_events["D15"].isoformat(),
            "date_to": dated_events["D5"].isoformat(),
        },
        headers=register_and_login()["headers"],
    )

    assert response.status_code == 422
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 105 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_current_user.py ......                                    [  9%]
tests/api/test_event_add_seats.py ..........                             [ 19%]
tests/api/test_event_create.py .....................                     [ 39%]
tests/api/test_event_delete.py ....                                      [ 42%]
tests/api/test_event_detail.py ...                                       [ 45%]
tests/api/test_event_list.py ...                                         [ 48%]
tests/api/test_event_search.py ......FFF                                 [ 57%]
tests/api/test_event_update.py .......                                   [ 63%]
tests/api/test_health.py .                                               [ 64%]
tests/api/test_login.py ...                                              [ 67%]
tests/api/test_register.py ...........                                   [ 78%]
tests/unit/test_config.py ...                                            [ 80%]
tests/unit/test_create_admin.py ..                                       [ 82%]
tests/unit/test_create_admin_script.py ..                                [ 84%]
tests/unit/test_database.py ....                                         [ 88%]
tests/unit/test_event_model.py ....                                      [ 92%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
__________________ test_date_range_is_inclusive_at_both_ends ___________________
tests/api/test_event_search.py:68: in test_date_range_is_inclusive_at_both_ends
    assert result == ["D5", "D10"]
E   AssertionError: assert ['D5', 'D10', 'D15'] == ['D5', 'D10']
E     
E     Left contains one more item: 'D15'
E     Use -v to get more diff
____________________ test_date_from_alone_and_date_to_alone ____________________
tests/api/test_event_search.py:72: in test_date_from_alone_and_date_to_alone
    assert search(date_from=dated_events["D10"].isoformat()) == ["D10", "D15"]
E   AssertionError: assert ['D5', 'D10', 'D15'] == ['D10', 'D15']
E     
E     At index 0 diff: 'D5' != 'D10'
E     Left contains one more item: 'D15'
E     Use -v to get more diff
___________________ test_date_from_after_date_to_returns_422 ___________________
tests/api/test_event_search.py:86: in test_date_from_after_date_to_returns_422
    assert response.status_code == 422
E   assert 200 == 422
E    +  where 200 = <Response [200 OK]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_search.py::test_date_range_is_inclusive_at_both_ends
FAILED tests/api/test_event_search.py::test_date_from_alone_and_date_to_alone
FAILED tests/api/test_event_search.py::test_date_from_after_date_to_returns_422
======================== 3 failed, 102 passed in 12.92s ========================
```

### Green

```python
class EventSearch(BaseModel):
    """Query parameters for GET /api/events/search. Every filter is optional."""

    name: str | None = None
    venue: str | None = None
    category: str | None = None
    date_from: AwareDatetime | None = None
    date_to: AwareDatetime | None = None

    @model_validator(mode="after")
    def ranges_must_be_in_order(self):
        if self.date_from and self.date_to and self.date_from > self.date_to:
            raise ValueError("date_from must not be after date_to")
        return self

def search_events(db: Session, filters: EventSearch) -> list[Event]:
    query = select(Event).where(Event.starts_at > utc_now()).order_by(Event.starts_at)
    if filters.name:
        query = query.where(_contains(Event.name, filters.name))
    if filters.venue:
        query = query.where(_contains(Event.venue, filters.venue))
    if filters.category:
        query = query.where(_contains(Event.category, filters.category))
    if filters.date_from:
        query = query.where(Event.starts_at >= filters.date_from)
    if filters.date_to:
        query = query.where(Event.starts_at <= filters.date_to)
    return list(db.scalars(query))
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 105 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_current_user.py ......                                    [  9%]
tests/api/test_event_add_seats.py ..........                             [ 19%]
tests/api/test_event_create.py .....................                     [ 39%]
tests/api/test_event_delete.py ....                                      [ 42%]
tests/api/test_event_detail.py ...                                       [ 45%]
tests/api/test_event_list.py ...                                         [ 48%]
tests/api/test_event_search.py .........                                 [ 57%]
tests/api/test_event_update.py .......                                   [ 63%]
tests/api/test_health.py .                                               [ 64%]
tests/api/test_login.py ...                                              [ 67%]
tests/api/test_register.py ...........                                   [ 78%]
tests/unit/test_config.py ...                                            [ 80%]
tests/unit/test_create_admin.py ..                                       [ 82%]
tests/unit/test_create_admin_script.py ..                                [ 84%]
tests/unit/test_database.py ....                                         [ 88%]
tests/unit/test_event_model.py ....                                      [ 92%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 105 passed in 13.30s =============================
```

## Step 3: price range

### Red
Both ends included. Min above max gives 422; so do a negative or non-numeric price (small additions beyond the roadmap).

```python
@pytest.fixture
def priced_events(make_event):
    make_event(name="Cheap", ticket_price=Decimal("99.99"))
    make_event(name="Mid", ticket_price=Decimal("250.00"))
    make_event(name="Pricey", ticket_price=Decimal("1000.00"))


def test_price_range_is_inclusive_at_both_ends(search, priced_events):
    assert sorted(search(min_price="99.99", max_price="250")) == ["Cheap", "Mid"]


def test_min_price_alone_and_max_price_alone(search, priced_events):
    assert sorted(search(min_price="250")) == ["Mid", "Pricey"]
    assert sorted(search(max_price="250.00")) == ["Cheap", "Mid"]


@pytest.mark.parametrize(
    "params",
    [{"min_price": "500", "max_price": "100"}, {"min_price": "-1"}, {"max_price": "abc"}],
    ids=["min-above-max", "negative-min", "not-a-number"],
)
def test_bad_price_filters_return_422(client, register_and_login, params):
    response = client.get(SEARCH_URL, params=params, headers=register_and_login()["headers"])

    assert response.status_code == 422
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 110 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_current_user.py ......                                    [  9%]
tests/api/test_event_add_seats.py ..........                             [ 18%]
tests/api/test_event_create.py .....................                     [ 37%]
tests/api/test_event_delete.py ....                                      [ 40%]
tests/api/test_event_detail.py ...                                       [ 43%]
tests/api/test_event_list.py ...                                         [ 46%]
tests/api/test_event_search.py .........FFFFF                            [ 59%]
tests/api/test_event_update.py .......                                   [ 65%]
tests/api/test_health.py .                                               [ 66%]
tests/api/test_login.py ...                                              [ 69%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_config.py ...                                            [ 81%]
tests/unit/test_create_admin.py ..                                       [ 83%]
tests/unit/test_create_admin_script.py ..                                [ 85%]
tests/unit/test_database.py ....                                         [ 89%]
tests/unit/test_event_model.py ....                                      [ 92%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
__________________ test_price_range_is_inclusive_at_both_ends __________________
tests/api/test_event_search.py:99: in test_price_range_is_inclusive_at_both_ends
    assert sorted(search(min_price="99.99", max_price="250")) == ["Cheap", "Mid"]
E   AssertionError: assert ['Cheap', 'Mid', 'Pricey'] == ['Cheap', 'Mid']
E     
E     Left contains one more item: 'Pricey'
E     Use -v to get more diff
___________________ test_min_price_alone_and_max_price_alone ___________________
tests/api/test_event_search.py:103: in test_min_price_alone_and_max_price_alone
    assert sorted(search(min_price="250")) == ["Mid", "Pricey"]
E   AssertionError: assert ['Cheap', 'Mid', 'Pricey'] == ['Mid', 'Pricey']
E     
E     At index 0 diff: 'Cheap' != 'Mid'
E     Left contains one more item: 'Pricey'
E     Use -v to get more diff
_______________ test_bad_price_filters_return_422[min-above-max] _______________
tests/api/test_event_search.py:115: in test_bad_price_filters_return_422
    assert response.status_code == 422
E   assert 200 == 422
E    +  where 200 = <Response [200 OK]>.status_code
_______________ test_bad_price_filters_return_422[negative-min] ________________
tests/api/test_event_search.py:115: in test_bad_price_filters_return_422
    assert response.status_code == 422
E   assert 200 == 422
E    +  where 200 = <Response [200 OK]>.status_code
_______________ test_bad_price_filters_return_422[not-a-number] ________________
tests/api/test_event_search.py:115: in test_bad_price_filters_return_422
    assert response.status_code == 422
E   assert 200 == 422
E    +  where 200 = <Response [200 OK]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_search.py::test_price_range_is_inclusive_at_both_ends
FAILED tests/api/test_event_search.py::test_min_price_alone_and_max_price_alone
FAILED tests/api/test_event_search.py::test_bad_price_filters_return_422[min-above-max]
FAILED tests/api/test_event_search.py::test_bad_price_filters_return_422[negative-min]
FAILED tests/api/test_event_search.py::test_bad_price_filters_return_422[not-a-number]
======================== 5 failed, 105 passed in 13.88s ========================
```

### Green
The price filters reuse the `Price` type from create (never negative, at most 2 decimals). They check `is not None` rather than truthiness, because a price of `0` is a valid filter.

```python
class EventSearch(BaseModel):
    """Query parameters for GET /api/events/search. Every filter is optional."""

    name: str | None = None
    venue: str | None = None
    category: str | None = None
    date_from: AwareDatetime | None = None
    date_to: AwareDatetime | None = None
    min_price: Price | None = None
    max_price: Price | None = None

    @model_validator(mode="after")
    def ranges_must_be_in_order(self):
        if self.date_from and self.date_to and self.date_from > self.date_to:
            raise ValueError("date_from must not be after date_to")
        if self.min_price is not None and self.max_price is not None and self.min_price > self.max_price:
            raise ValueError("min_price must not be above max_price")
        return self

def search_events(db: Session, filters: EventSearch) -> list[Event]:
    query = select(Event).where(Event.starts_at > utc_now()).order_by(Event.starts_at)
    if filters.name:
        query = query.where(_contains(Event.name, filters.name))
    if filters.venue:
        query = query.where(_contains(Event.venue, filters.venue))
    if filters.category:
        query = query.where(_contains(Event.category, filters.category))
    if filters.date_from:
        query = query.where(Event.starts_at >= filters.date_from)
    if filters.date_to:
        query = query.where(Event.starts_at <= filters.date_to)
    if filters.min_price is not None:
        query = query.where(Event.ticket_price >= filters.min_price)
    if filters.max_price is not None:
        query = query.where(Event.ticket_price <= filters.max_price)
    return list(db.scalars(query))
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 110 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_current_user.py ......                                    [  9%]
tests/api/test_event_add_seats.py ..........                             [ 18%]
tests/api/test_event_create.py .....................                     [ 37%]
tests/api/test_event_delete.py ....                                      [ 40%]
tests/api/test_event_detail.py ...                                       [ 43%]
tests/api/test_event_list.py ...                                         [ 46%]
tests/api/test_event_search.py ..............                            [ 59%]
tests/api/test_event_update.py .......                                   [ 65%]
tests/api/test_health.py .                                               [ 66%]
tests/api/test_login.py ...                                              [ 69%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_config.py ...                                            [ 81%]
tests/unit/test_create_admin.py ..                                       [ 83%]
tests/unit/test_create_admin_script.py ..                                [ 85%]
tests/unit/test_database.py ....                                         [ 89%]
tests/unit/test_event_model.py ....                                      [ 92%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 110 passed in 14.35s =============================
```

## Step 4: combining filters


### Guard tests (no genuine red)
These five tests passed on their first run, because steps 1 to 3 already built the query this way: every filter adds one more `WHERE`, so they combine with AND, and the "not started yet" condition is always there. I did not fake a failure. Instead I proved two of the tests really guard their rule by breaking the code on purpose (not kept):

```python
def test_filters_combine_with_and(search, make_event):
    make_event(name="Rock Night", venue="City Arena", ticket_price=Decimal("300"))
    make_event(name="Rock Morning", venue="City Arena", ticket_price=Decimal("50"))
    make_event(name="Rock Night", venue="Expo Centre", ticket_price=Decimal("300"))

    result = search(name="rock", venue="arena", min_price="100")

    assert result == ["Rock Night"]


def test_no_filters_returns_all_upcoming_soonest_first(search, make_event):
    make_event(name="Later", starts_in=timedelta(days=9))
    make_event(name="Sooner", starts_in=timedelta(days=1))

    assert search() == ["Sooner", "Later"]


def test_past_events_never_appear_even_when_they_match(search, make_event):
    make_event(name="Old Rock", starts_in=timedelta(days=-3))
    make_event(name="New Rock", starts_in=timedelta(days=3))

    assert search(name="rock", date_from=(utc_now() - timedelta(days=10)).isoformat()) == ["New Rock"]


def test_min_price_zero_is_a_real_filter_that_includes_free_events(search, make_event):
    make_event(name="Free Talk", ticket_price=Decimal("0.00"))
    make_event(name="Paid Talk", ticket_price=Decimal("50.00"))

    assert search(min_price="0", max_price="0") == ["Free Talk"]


def test_search_requires_login(client):
    assert client.get(SEARCH_URL).status_code == 401
```

1. Changing `if filters.max_price is not None:` to `if filters.max_price:` (which would ignore a filter of 0):
```
FAILED tests/api/test_event_search.py::test_min_price_zero_is_a_real_filter_that_includes_free_events
========================= 1 failed, 18 passed in 3.33s =========================
```

While doing this I found my first version of the zero-price test had only one event, so it passed even with the bug. I added a paid event so the test can tell the difference.

2. Removing the "not started yet" condition from the search query:
```
FAILED tests/api/test_event_search.py::test_past_events_never_appear_even_when_they_match
========================= 1 failed, 18 passed in 3.18s =========================
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 115 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_current_user.py ......                                    [  8%]
tests/api/test_event_add_seats.py ..........                             [ 17%]
tests/api/test_event_create.py .....................                     [ 35%]
tests/api/test_event_delete.py ....                                      [ 39%]
tests/api/test_event_detail.py ...                                       [ 41%]
tests/api/test_event_list.py ...                                         [ 44%]
tests/api/test_event_search.py ...................                       [ 60%]
tests/api/test_event_update.py .......                                   [ 66%]
tests/api/test_health.py .                                               [ 67%]
tests/api/test_login.py ...                                              [ 70%]
tests/api/test_register.py ...........                                   [ 80%]
tests/unit/test_config.py ...                                            [ 82%]
tests/unit/test_create_admin.py ..                                       [ 84%]
tests/unit/test_create_admin_script.py ..                                [ 86%]
tests/unit/test_database.py ....                                         [ 89%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 115 passed in 13.87s =============================
```

## Refactor: one query for listing and searching
`list_upcoming_events` and `search_events` both built the same "upcoming, soonest first" query. Listing is now simply a search with no filters, so the rule lives in one place.

```diff
@@ -32,8 +32,7 @@
 
 def list_upcoming_events(db: Session) -> list[Event]:
     """Events that have not started yet, soonest first."""
-    query = select(Event).where(Event.starts_at > utc_now()).order_by(Event.starts_at)
-    return list(db.scalars(query))
+    return search_events(db, EventSearch())
 
 
 def get_event(db: Session, event_id: int) -> Event:
@@ -79,6 +78,7 @@
 
 
 def search_events(db: Session, filters: EventSearch) -> list[Event]:
+    """Upcoming events, soonest first, narrowed by each filter that was given."""
     query = select(Event).where(Event.starts_at > utc_now()).order_by(Event.starts_at)
     if filters.name:
         query = query.where(_contains(Event.name, filters.name))
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 115 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_current_user.py ......                                    [  8%]
tests/api/test_event_add_seats.py ..........                             [ 17%]
tests/api/test_event_create.py .....................                     [ 35%]
tests/api/test_event_delete.py ....                                      [ 39%]
tests/api/test_event_detail.py ...                                       [ 41%]
tests/api/test_event_list.py ...                                         [ 44%]
tests/api/test_event_search.py ...................                       [ 60%]
tests/api/test_event_update.py .......                                   [ 66%]
tests/api/test_health.py .                                               [ 67%]
tests/api/test_login.py ...                                              [ 70%]
tests/api/test_register.py ...........                                   [ 80%]
tests/unit/test_config.py ...                                            [ 82%]
tests/unit/test_create_admin.py ..                                       [ 84%]
tests/unit/test_create_admin_script.py ..                                [ 86%]
tests/unit/test_database.py ....                                         [ 89%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 115 passed in 14.95s =============================
```

## Commits

Before committing the tests alone, I checked that they fail without the search code: `14 failed, 5 passed`. The 5 that pass are the 401 and 422 checks, which the old route already answered with the wrong cause (it read `search` as an event id).

```
e5b611e test: specify event search by text, date range and price range (red)
6250382 feat: add event search with text, date and price filters (green)
```
