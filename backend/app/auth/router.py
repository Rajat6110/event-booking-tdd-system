"""HTTP endpoints for authentication. Thin: they only call the service."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.auth import service
from app.auth.schemas import LoginRequest, TokenResponse, UserCreate, UserOut
from app.core.database import get_db

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(data: UserCreate, db: Session = Depends(get_db)):
    return service.register_user(db, data)


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    token, user = service.login(db, data)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))
