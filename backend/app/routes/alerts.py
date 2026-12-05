"""Alerts, investigation notes, and detection rules endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.detection_rules.engine import seed_detection_rules
from app.models.user import User
from app.schemas.alerts_dashboard import (
    AlertDetailResponse,
    AlertResponse,
    AlertUpdateRequest,
    InvestigationNoteCreateRequest,
    InvestigationNoteResponse,
    PaginatedAlertsResponse,
)
from app.schemas.common import ErrorResponse, MessageResponse
from app.services.alert_service import (
    create_investigation_note,
    delete_investigation_note,
    get_alert_detail,
    list_alert_notes,
    list_user_alerts,
    update_alert_status,
)
from app.utils.security import get_current_user

router = APIRouter(tags=["Alerts & Rules"])


@router.get(
    "/alerts",
    response_model=PaginatedAlertsResponse,
    responses={401: {"model": ErrorResponse}},
)
def get_alerts(
    analysis_id: Optional[int] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    source_ip: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None, max_length=200),
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PaginatedAlertsResponse:
    """List and filter alerts owned by the authenticated user."""
    return list_user_alerts(
        db=db,
        current_user=current_user,
        analysis_id=analysis_id,
        severity=severity,
        category=category,
        status_filter=status_filter,
        source_ip=source_ip,
        q=q,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/alerts/{alert_id}",
    response_model=AlertDetailResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def get_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AlertDetailResponse:
    """Retrieve an alert with linked original log entry and investigation notes."""
    return get_alert_detail(db, current_user, alert_id)


@router.patch(
    "/alerts/{alert_id}",
    response_model=AlertResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def patch_alert_status(
    alert_id: int,
    payload: AlertUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AlertResponse:
    """Update alert review status (open, reviewed, resolved, false_positive)."""
    return update_alert_status(db, current_user, alert_id, payload)


@router.get(
    "/alerts/{alert_id}/notes",
    response_model=List[InvestigationNoteResponse],
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def get_notes_for_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[InvestigationNoteResponse]:
    """List investigation notes for an alert."""
    return list_alert_notes(db, current_user, alert_id)


@router.post(
    "/alerts/{alert_id}/notes",
    response_model=InvestigationNoteResponse,
    status_code=status.HTTP_201_CREATED,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def post_note_for_alert(
    alert_id: int,
    payload: InvestigationNoteCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> InvestigationNoteResponse:
    """Add an investigation note to an alert."""
    return create_investigation_note(db, current_user, alert_id, payload)


@router.delete(
    "/alerts/{alert_id}/notes/{note_id}",
    response_model=MessageResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def remove_note_for_alert(
    alert_id: int,
    note_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MessageResponse:
    """Delete an investigation note owned by the current user."""
    delete_investigation_note(db, current_user, alert_id, note_id)
    return MessageResponse(message="Investigation note deleted.")


@router.get("/rules")
def list_detection_rules(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> list[dict[str, object]]:
    """Return active detection rule definitions from the database."""
    rules_map = seed_detection_rules(db)
    db.commit()
    return [
        {
            "id": rule.id,
            "rule_code": rule.rule_code,
            "name": rule.name,
            "category": rule.category,
            "description": rule.description,
            "default_severity": rule.default_severity,
            "is_contextual": rule.is_contextual,
            "is_active": rule.is_active,
        }
        for rule in sorted(rules_map.values(), key=lambda r: r.id)
    ]
