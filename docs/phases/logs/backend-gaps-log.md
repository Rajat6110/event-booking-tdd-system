# Backend gaps log

Each issue: inspect, red, green, refactor, with real test output.

## Issue 1: login timing

### Inspect
```python
def login(db: Session, data: LoginRequest) -> tuple[str, User]:
    user = db.scalar(select(User).where(User.email == data.email))
    if user is None or not verify_password(data.password, user.hashed_password):
        raise UnauthorizedError(BAD_LOGIN)
    return create_access_token(str(user.id)), user
```
When the email is unknown, `user is None` is true and Python skips `verify_password` entirely, so the slow Argon2 check never runs and the 401 comes back faster.

### Red
A timing test with a stopwatch would be flaky, so the test checks the cause instead: a spy records every hash that login verifies against. Both failure paths must verify exactly one real Argon2 hash. The existing API tests already check that both paths return the identical 401 body.

`backend/tests/unit/test_login_timing.py`
```python
"""Login must do the same expensive work whether or not the email exists.

Checking an Argon2 hash takes tens of milliseconds. If an unknown email skipped
that work, an attacker could time responses to learn which emails have
accounts. So an unknown email is checked against a dummy hash instead.
"""

import pytest

from app.auth import service
from app.auth.schemas import LoginRequest, UserCreate
from app.core.errors import UnauthorizedError


@pytest.fixture
def password_checks(monkeypatch):
    """Records every hash that login verifies a password against."""
    checked = []
    real_verify = service.verify_password

    def spy(plain_password, hashed_password):
        checked.append(hashed_password)
        return real_verify(plain_password, hashed_password)

    monkeypatch.setattr(service, "verify_password", spy)
    return checked


def test_unknown_email_still_verifies_a_password_hash(db_session, password_checks):
    with pytest.raises(UnauthorizedError) as error:
        service.login(db_session, LoginRequest(email="nobody@example.com", password="s3cret-pass"))

    assert error.value.detail == "Incorrect email or password"
    assert len(password_checks) == 1
    assert password_checks[0].startswith("$argon2")


def test_wrong_password_verifies_exactly_one_hash_too(db_session, password_checks):
    service.register_user(db_session, UserCreate(name="Asha", email="asha@example.com", password="s3cret-pass"))

    with pytest.raises(UnauthorizedError) as error:
        service.login(db_session, LoginRequest(email="asha@example.com", password="wrong-pass"))

    assert error.value.detail == "Incorrect email or password"
    assert len(password_checks) == 1
```

```
$ pytest tests/unit/test_login_timing.py
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
plugins: anyio-4.16.0, cov-7.1.0
collected 2 items

tests/unit/test_login_timing.py F.                                       [100%]

=================================== FAILURES ===================================
______________ test_unknown_email_still_verifies_a_password_hash _______________
tests/unit/test_login_timing.py:34: in test_unknown_email_still_verifies_a_password_hash
    assert len(password_checks) == 1
E   assert 0 == 1
E    +  where 0 = len([])
=========================== short test summary info ============================
FAILED tests/unit/test_login_timing.py::test_unknown_email_still_verifies_a_password_hash
========================= 1 failed, 1 passed in 0.33s ==========================
```

**Commit:** `test: login verifies a password hash even for unknown emails (red)`

### Green
One dummy Argon2 hash is made once when the app starts. An unknown email is checked against it; the result is ignored because `user is None` already decides the answer.

```diff
diff --git a/backend/app/auth/service.py b/backend/app/auth/service.py
index 93d8a24..522d401 100644
--- a/backend/app/auth/service.py
+++ b/backend/app/auth/service.py
@@ -11,6 +11,10 @@ from app.core.security import create_access_token, hash_password, verify_passwor
 EMAIL_TAKEN = "Email is already registered"
 BAD_LOGIN = "Incorrect email or password"
 
+# Checked when the email is unknown, so that path costs the same Argon2 work as
+# a wrong password and response times do not reveal which emails exist.
+_DUMMY_HASH = hash_password("dummy-password-never-matches-a-real-login")
+
 
 def _create_user(db: Session, name: str, email: str, password: str, role: str) -> User:
     if db.scalar(select(User).where(User.email == email)) is not None:
@@ -30,7 +34,9 @@ def register_user(db: Session, data: UserCreate) -> User:
 
 def login(db: Session, data: LoginRequest) -> tuple[str, User]:
     user = db.scalar(select(User).where(User.email == data.email))
-    if user is None or not verify_password(data.password, user.hashed_password):
+    hashed_password = user.hashed_password if user is not None else _DUMMY_HASH
+    password_ok = verify_password(data.password, hashed_password)
+    if user is None or not password_ok:
         raise UnauthorizedError(BAD_LOGIN)
     return create_access_token(str(user.id)), user
 
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 155 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_cancel.py .......                                 [  7%]
tests/api/test_booking_create.py .................                       [ 18%]
tests/api/test_current_user.py ......                                    [ 21%]
tests/api/test_event_add_seats.py ..........                             [ 28%]
tests/api/test_event_create.py .....................                     [ 41%]
tests/api/test_event_delete.py .......                                   [ 46%]
tests/api/test_event_detail.py ...                                       [ 48%]
tests/api/test_event_list.py ...                                         [ 50%]
tests/api/test_event_search.py ...................                       [ 62%]
tests/api/test_event_update.py .......                                   [ 67%]
tests/api/test_health.py .                                               [ 67%]
tests/api/test_login.py ...                                              [ 69%]
tests/api/test_my_bookings.py ...                                        [ 71%]
tests/api/test_register.py ...........                                   [ 78%]
tests/unit/test_booking_concurrency.py .                                 [ 79%]
tests/unit/test_booking_model.py ......                                  [ 83%]
tests/unit/test_cancel_concurrency.py .                                  [ 83%]
tests/unit/test_config.py ...                                            [ 85%]
tests/unit/test_create_admin.py ..                                       [ 87%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 90%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_login_timing.py ..                                       [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 155 passed in 22.21s =============================
```

**Commit:** `fix: check a dummy hash on login for unknown emails (green)`

### Measured effect
A quick timing script (not part of the test suite) calling the login service 15 times per case:

```
before fix: median, 15 tries: wrong password 67.0 ms | unknown email 0.3 ms
after fix:  median, 15 tries: wrong password 63.0 ms | unknown email 64.2 ms
```

### Refactor
None needed: the change is three lines and reads clearly. No refactor commit.

Full suite: 155 passed.
