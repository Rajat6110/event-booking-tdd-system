"""Admins are only ever created by the create_admin_user service (used by the script)."""

import pytest

from app.auth.service import create_admin_user
from app.core.errors import ConflictError
from app.core.security import verify_password


def test_create_admin_user_makes_an_admin_with_a_hashed_password(db_session):
    admin = create_admin_user(db_session, name="Root", email="Root@Example.com", password="adm1n-pass")

    assert admin.id is not None
    assert admin.role == "admin"
    assert admin.email == "root@example.com"
    assert verify_password("adm1n-pass", admin.hashed_password)


def test_create_admin_user_rejects_an_existing_email(db_session):
    create_admin_user(db_session, name="Root", email="root@example.com", password="adm1n-pass")

    with pytest.raises(ConflictError):
        create_admin_user(db_session, name="Root", email="root@example.com", password="adm1n-pass")
