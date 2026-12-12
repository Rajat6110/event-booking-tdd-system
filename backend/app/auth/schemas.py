"""Request and response shapes for authentication."""

from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, StringConstraints

MIN_PASSWORD_LENGTH = 8

# Emails are compared case-insensitively, so they are always lowercased on the way in.
LowercaseEmail = Annotated[EmailStr, AfterValidator(str.lower)]


class UserCreate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    email: LowercaseEmail
    password: Annotated[str, StringConstraints(min_length=MIN_PASSWORD_LENGTH)]


class UserOut(BaseModel):
    """What the API shows about a user. There is no password field on purpose."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    role: str


class LoginRequest(BaseModel):
    email: LowercaseEmail
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
