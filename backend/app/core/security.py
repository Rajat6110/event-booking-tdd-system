"""Password hashing and login token helpers."""

from datetime import timedelta

import jwt
from pwdlib import PasswordHash

from app.core.config import settings
from app.core.time import utc_now

# Argon2 is the algorithm recommended by the FastAPI security tutorial.
_password_hash = PasswordHash.recommended()


def hash_password(plain_password: str) -> str:
    return _password_hash.hash(plain_password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return _password_hash.verify(plain_password, hashed_password)


def create_access_token(subject: str) -> str:
    """Make a signed login token that names the user and expires."""
    expires_at = utc_now() + timedelta(minutes=settings.access_token_expire_minutes)
    claims = {"sub": subject, "exp": expires_at}
    return jwt.encode(claims, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> str:
    """Return the user id stored in a login token."""
    claims = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    return claims["sub"]
