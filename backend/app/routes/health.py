"""Health check endpoints."""

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import check_database_connection, get_db
from app.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)) -> HealthResponse | JSONResponse:
    """Return service and database connectivity status."""
    settings = get_settings()
    db_ok = check_database_connection(db)
    payload = HealthResponse(
        status="ok" if db_ok else "degraded",
        service="cybertrace-api",
        version=settings.app_version,
        database="connected" if db_ok else "unavailable",
    )
    if not db_ok:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=payload.model_dump(),
        )
    return payload
