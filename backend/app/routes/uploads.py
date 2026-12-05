"""File upload, analysis status, and log explorer endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.analysis import (
    AnalysisDetailResponse,
    PaginatedAnalysesResponse,
    PaginatedLogEntriesResponse,
    UploadAnalysisResponse,
)
from app.schemas.common import ErrorResponse
from app.services.upload_service import (
    get_analysis_detail,
    list_user_analyses,
    process_uploaded_file,
    query_user_log_entries,
)
from app.utils.rate_limit import rate_limit_dependency
from app.utils.security import get_current_user

router = APIRouter(tags=["Uploads & Analyses"])


@router.post(
    "/uploads",
    response_model=UploadAnalysisResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_dependency("upload", max_requests=20, window_seconds=60))],
    responses={
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        413: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
)
async def upload_log_file(
    file: UploadFile = File(...),
    is_demo_sample: bool = Form(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UploadAnalysisResponse:
    """Upload a .txt, .log, or .csv file, parse lines, and run detection rules."""
    return await process_uploaded_file(
        db=db,
        current_user=current_user,
        upload=file,
        is_demo_sample=is_demo_sample,
    )


@router.get(
    "/analyses",
    response_model=PaginatedAnalysesResponse,
    responses={401: {"model": ErrorResponse}},
)
def get_analyses(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PaginatedAnalysesResponse:
    """List log analyses owned by the authenticated user."""
    return list_user_analyses(db, current_user, limit=limit, offset=offset)


@router.get(
    "/analyses/{analysis_id}",
    response_model=AnalysisDetailResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def get_analysis(
    analysis_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AnalysisDetailResponse:
    """Retrieve a single analysis and its persisted summary counts."""
    return get_analysis_detail(db, current_user, analysis_id)


@router.get(
    "/analyses/{analysis_id}/logs",
    response_model=PaginatedLogEntriesResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def get_analysis_logs(
    analysis_id: int,
    q: Optional[str] = Query(default=None, max_length=200),
    source_ip: Optional[str] = Query(default=None, max_length=45),
    event_type: Optional[str] = Query(default=None, max_length=100),
    has_alerts: Optional[bool] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PaginatedLogEntriesResponse:
    """Search and filter original log entries for a specific analysis."""
    return query_user_log_entries(
        db=db,
        current_user=current_user,
        analysis_id=analysis_id,
        q=q,
        source_ip=source_ip,
        event_type=event_type,
        has_alerts=has_alerts,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/logs",
    response_model=PaginatedLogEntriesResponse,
    responses={401: {"model": ErrorResponse}},
)
def search_logs(
    analysis_id: Optional[int] = Query(default=None),
    q: Optional[str] = Query(default=None, max_length=200),
    source_ip: Optional[str] = Query(default=None, max_length=45),
    event_type: Optional[str] = Query(default=None, max_length=100),
    has_alerts: Optional[bool] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PaginatedLogEntriesResponse:
    """Global log explorer across all analyses owned by the current user."""
    return query_user_log_entries(
        db=db,
        current_user=current_user,
        analysis_id=analysis_id,
        q=q,
        source_ip=source_ip,
        event_type=event_type,
        has_alerts=has_alerts,
        limit=limit,
        offset=offset,
    )
