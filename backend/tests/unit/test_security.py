"""Passwords are stored as one-way hashes, never as plain text."""

from app.core.security import hash_password, verify_password


def test_hash_is_not_the_plain_password():
    hashed = hash_password("s3cret-pass")

    assert hashed != "s3cret-pass"
    assert "s3cret-pass" not in hashed


def test_verify_accepts_the_right_password():
    hashed = hash_password("s3cret-pass")

    assert verify_password("s3cret-pass", hashed) is True


def test_verify_rejects_a_wrong_password():
    hashed = hash_password("s3cret-pass")

    assert verify_password("wrong-pass", hashed) is False
