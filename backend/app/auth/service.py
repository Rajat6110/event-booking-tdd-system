"""Business rules for user accounts."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.schemas import LoginRequest, UserCreate
from app.core.errors import ConflictError, UnauthorizedError
from app.core.security import create_access_token, hash_password, verify_password

EMAIL_TAKEN = "Email is already registered"
BAD_LOGIN = "Incorrect email or password"


def _create_user(db: Session, name: str, email: str, password: str, role: str) -> User:
    if db.scalar(select(User).where(User.email == email)) is not None:
        raise ConflictError(EMAIL_TAKEN)

    user = User(name=name, email=email, hashed_password=hash_password(password), role=role)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def register_user(db: Session, data: UserCreate) -> User:
    """Public sign-up. Always a normal user: the role is never taken from the request."""
    return _create_user(db, data.name, data.email, data.password, role="user")


def login(db: Session, data: LoginRequest) -> tuple[str, User]:
    user = db.scalar(select(User).where(User.email == data.email))
    if user is None or not verify_password(data.password, user.hashed_password):
        raise UnauthorizedError(BAD_LOGIN)
    return create_access_token(str(user.id)), user


def create_admin_user(db: Session, name: str, email: str, password: str) -> User:
    """The only way to make an admin. Used by scripts/create_admin.py, never by an endpoint."""
    return _create_user(db, name, email.lower(), password, role="admin")
