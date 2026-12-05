"""Dashboard summary endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.alerts_dashboard import DashboardSummaryResponse
from app.schemas.common import ErrorResponse
from app.services.dashboard_service import get_dashboard_summary
from app.utils.security import get_current_user

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get(
    "",
    response_model=DashboardSummaryResponse,
    responses={401: {"model": ErrorResponse}},
)
@router.get(
    "/summary",
    response_model=DashboardSummaryResponse,
    responses={401: {"model": ErrorResponse}},
)
def read_dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DashboardSummaryResponse:
    """Return database-backed dashboard totals, counts, trends, and recent activity."""
    return get_dashboard_summary(db, current_user)
