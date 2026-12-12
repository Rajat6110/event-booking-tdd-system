"""Business rules for user accounts."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.schemas import UserCreate
from app.core.errors import ConflictError
from app.core.security import hash_password

EMAIL_TAKEN = "Email is already registered"


def register_user(db: Session, data: UserCreate) -> User:
    if db.scalar(select(User).where(User.email == data.email)) is not None:
        raise ConflictError(EMAIL_TAKEN)

    user = User(name=data.name, email=data.email, hashed_password=hash_password(data.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
