"""Authentication business logic."""

import re

from fastapi import status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.user import User
from app.schemas.auth import (
    TokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)
from app.utils.errors import AppError
from app.utils.security import create_access_token, hash_password, verify_password


def _build_token_response(user: User) -> TokenResponse:
    """Issue a JWT access token and build the TokenResponse DTO."""
    access_token, expires_in = create_access_token(
        subject=user.id,
        extra_claims={"role": user.role, "username": user.username},
    )
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in=expires_in,
        user=UserResponse.model_validate(user),
    )


def _derive_unique_username(db: Session, email: str) -> str:
    """Derive a clean unique username from an email address when omitted."""
    local_part = re.sub(r"[^a-zA-Z0-9_.-]", "_", email.split("@", 1)[0]).strip("._-")
    base = (local_part or "analyst")[:40]
    if len(base) < 3:
        base = f"{base}_user"

    candidate = base
    suffix = 1
    while db.execute(select(User.id).where(User.username == candidate)).scalar_one_or_none() is not None:
        candidate = f"{base}_{suffix}"
        suffix += 1
    return candidate


def register_user(db: Session, payload: UserRegisterRequest) -> TokenResponse:
    """Register a new analyst user and issue an initial access token."""
    email_existing = db.execute(
        select(User).where(User.email == payload.email)
    ).scalar_one_or_none()
    if email_existing is not None:
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="email_already_registered",
            message="An account with this email already exists.",
        )

    username = payload.username
    if username is not None:
        username_existing = db.execute(
            select(User).where(User.username == username)
        ).scalar_one_or_none()
        if username_existing is not None:
            raise AppError(
                status_code=status.HTTP_409_CONFLICT,
                code="username_already_taken",
                message="This username is already taken.",
            )
    else:
        username = _derive_unique_username(db, payload.email)

    user = User(
        email=payload.email,
        username=username,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role="analyst",
        is_active=True,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="account_conflict",
            message="An account with the provided email or username already exists.",
        ) from exc

    db.refresh(user)
    return _build_token_response(user)


def authenticate_user(db: Session, payload: UserLoginRequest) -> TokenResponse:
    """Validate email/password credentials and issue an access token."""
    user = db.execute(select(User).where(User.email == payload.email)).scalar_one_or_none()

    if user is None or not verify_password(payload.password, user.hashed_password):
        raise AppError(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="invalid_credentials",
            message="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="inactive_account",
            message="User account is inactive.",
        )

    return _build_token_response(user)
