"""The users table: unique emails, role defaults to "user", creation time recorded."""

from datetime import timedelta

import pytest
from sqlalchemy.exc import IntegrityError

from app.auth.models import User


def _make_user(email="asha@example.com"):
    return User(name="Asha", email=email, hashed_password="not-a-real-hash")


def test_new_user_gets_an_id_role_user_and_created_at(db_session):
    user = _make_user()
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    assert user.id is not None
    assert user.role == "user"
    assert user.created_at.utcoffset() == timedelta(0)


def test_duplicate_email_is_rejected_by_the_database(db_session):
    db_session.add(_make_user())
    db_session.commit()

    db_session.add(_make_user())
    with pytest.raises(IntegrityError):
        db_session.commit()
