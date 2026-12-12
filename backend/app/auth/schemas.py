"""Request and response shapes for authentication."""

from pydantic import BaseModel, ConfigDict, EmailStr, field_validator


class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, value: str) -> str:
        # Emails are compared case-insensitively, so store them lowercased.
        return value.lower()


class UserOut(BaseModel):
    """What the API shows about a user. There is no password field on purpose."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    role: str
