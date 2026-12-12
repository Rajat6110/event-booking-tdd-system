"""Reusable gatekeepers that FastAPI runs before a route."""

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.auth.models import User
from app.core.database import get_db
from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.security import INVALID_TOKEN, decode_access_token

_bearer = HTTPBearer()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    """Must be logged in: turns the Bearer token into the matching user."""
    user_id = decode_access_token(credentials.credentials)
    user = db.get(User, int(user_id))
    if user is None:
        raise UnauthorizedError(INVALID_TOKEN)
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Must be an admin. Runs get_current_user first, so no token is still 401."""
    if current_user.role != "admin":
        raise ForbiddenError("Admin access required")
    return current_user
