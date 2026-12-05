"""Authentication and JWT authorization tests."""

from datetime import datetime, timedelta, timezone

import jwt
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.user import User


def test_register_success_and_password_hashed(
    client: TestClient, db_session: Session
) -> None:
    payload = {
        "email": "Analyst@Example.com",
        "username": "analyst_one",
        "full_name": "Alex Analyst",
        "password": "StrongPassword123!",
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201

    data = response.json()
    assert data["token_type"] == "bearer"
    assert isinstance(data["access_token"], str) and len(data["access_token"]) > 20
    assert data["user"]["email"] == "analyst@example.com"
    assert data["user"]["username"] == "analyst_one"
    assert data["user"]["role"] == "analyst"
    assert "hashed_password" not in data["user"]
    assert "password" not in data["user"]

    stored_user = db_session.execute(
        select(User).where(User.email == "analyst@example.com")
    ).scalar_one()
    assert stored_user.hashed_password != payload["password"]
    assert stored_user.hashed_password.startswith("$2")


def test_register_duplicate_email_returns_409(client: TestClient) -> None:
    user_payload = {
        "email": "dup@example.com",
        "username": "user_one",
        "password": "StrongPassword123!",
    }
    assert client.post("/api/v1/auth/register", json=user_payload).status_code == 201

    second_payload = {
        "email": "dup@example.com",
        "username": "user_two",
        "password": "StrongPassword123!",
    }
    response = client.post("/api/v1/auth/register", json=second_payload)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "email_already_registered"


def test_register_duplicate_username_returns_409(client: TestClient) -> None:
    first = {
        "email": "first@example.com",
        "username": "shared_name",
        "password": "StrongPassword123!",
    }
    assert client.post("/api/v1/auth/register", json=first).status_code == 201

    second = {
        "email": "second@example.com",
        "username": "shared_name",
        "password": "StrongPassword123!",
    }
    response = client.post("/api/v1/auth/register", json=second)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "username_already_taken"


def test_register_weak_password_returns_422(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "weak@example.com",
            "username": "weakuser",
            "password": "short",
        },
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_login_success_and_me_and_logout(client: TestClient) -> None:
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "login@example.com",
            "username": "loginuser",
            "password": "StrongPassword123!",
        },
    )

    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "login@example.com", "password": "StrongPassword123!"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    me_resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "login@example.com"

    logout_resp = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert logout_resp.status_code == 200
    assert "Logged out" in logout_resp.json()["message"]


def test_login_invalid_credentials_returns_401(client: TestClient) -> None:
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "valid@example.com",
            "username": "validuser",
            "password": "StrongPassword123!",
        },
    )

    wrong_pw = client.post(
        "/api/v1/auth/login",
        json={"email": "valid@example.com", "password": "WrongPassword!"},
    )
    assert wrong_pw.status_code == 401
    assert wrong_pw.json()["error"]["code"] == "invalid_credentials"

    unknown_email = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "StrongPassword123!"},
    )
    assert unknown_email.status_code == 401
    assert unknown_email.json()["error"]["code"] == "invalid_credentials"


def test_protected_route_requires_valid_token(client: TestClient) -> None:
    missing = client.get("/api/v1/auth/me")
    assert missing.status_code == 401
    assert missing.json()["error"]["code"] == "not_authenticated"

    malformed = client.get(
        "/api/v1/auth/me", headers={"Authorization": "Bearer not-a-jwt"}
    )
    assert malformed.status_code == 401
    assert malformed.json()["error"]["code"] == "invalid_token"


def test_protected_route_rejects_expired_token(client: TestClient) -> None:
    settings = get_settings()
    expired_payload = {
        "sub": "1",
        "iat": int((datetime.now(timezone.utc) - timedelta(hours=2)).timestamp()),
        "exp": int((datetime.now(timezone.utc) - timedelta(hours=1)).timestamp()),
    }
    expired_token = jwt.encode(
        expired_payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm
    )
    resp = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {expired_token}"}
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "invalid_token"
