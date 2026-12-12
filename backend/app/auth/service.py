"""Business rules for user accounts."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.schemas import LoginRequest, UserCreate
from app.core.errors import ConflictError, UnauthorizedError
from app.core.security import create_access_token, hash_password, verify_password

EMAIL_TAKEN = "Email is already registered"
BAD_LOGIN = "Incorrect email or password"


def register_user(db: Session, data: UserCreate) -> User:
    if db.scalar(select(User).where(User.email == data.email)) is not None:
        raise ConflictError(EMAIL_TAKEN)

    user = User(name=data.name, email=data.email, hashed_password=hash_password(data.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def login(db: Session, data: LoginRequest) -> tuple[str, User]:
    user = db.scalar(select(User).where(User.email == data.email))
    if user is None or not verify_password(data.password, user.hashed_password):
        raise UnauthorizedError(BAD_LOGIN)
    return create_access_token(str(user.id)), user


def create_admin_user(db: Session, name: str, email: str, password: str) -> User:
    email = email.lower()
    if db.scalar(select(User).where(User.email == email)) is not None:
        raise ConflictError(EMAIL_TAKEN)

    admin = User(name=name, email=email, hashed_password=hash_password(password), role="admin")
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin
