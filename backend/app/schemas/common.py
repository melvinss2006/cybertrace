"""Shared Pydantic schemas (health and standard errors)."""

from typing import Any, Optional

from pydantic import BaseModel


class ErrorDetail(BaseModel):
    """Consistent error payload returned across all API endpoints."""

    code: str
    message: str
    details: Optional[Any] = None


class ErrorResponse(BaseModel):
    """Top-level error wrapper."""

    error: ErrorDetail


class HealthResponse(BaseModel):
    """Service and database readiness payload."""

    status: str
    service: str
    version: str
    database: str


class MessageResponse(BaseModel):
    """Simple confirmation message response."""

    message: str
