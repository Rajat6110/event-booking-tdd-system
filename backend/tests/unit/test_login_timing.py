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
