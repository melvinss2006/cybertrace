"""Alerts, investigation notes, detection rules, and pipeline explanation endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.alerts_dashboard import (
    AlertResponse,
    AlertUpdateRequest,
    DetectionRuleResponse,
    InvestigationNoteCreateRequest,
    InvestigationNoteResponse,
    PaginatedAlertsResponse,
    PipelineExplainResponse,
    RuleTestRequest,
    RuleTestResponse,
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
from app.services.rule_explain_service import (
    explain_detection_pipeline,
    get_detection_rules_catalog,
    test_rules_against_text,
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
    date: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None, max_length=200),
    search: Optional[str] = Query(default=None, max_length=200),
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PaginatedAlertsResponse:
    """List and filter alerts owned by the authenticated user."""
    effective_query = search if search is not None else q
    return list_user_alerts(
        db=db,
        current_user=current_user,
        analysis_id=analysis_id,
        severity=severity,
        category=category,
        status_filter=status_filter,
        source_ip=source_ip,
        date_str=date,
        q=effective_query,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/alerts/{alert_id}",
    response_model=AlertResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def get_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AlertResponse:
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
    """Update alert review status (open, investigating, reviewed, resolved, false_positive)."""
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


@router.get("/rules", response_model=List[DetectionRuleResponse])
def list_detection_rules(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> List[DetectionRuleResponse]:
    """Return active detection rule definitions from the database."""
    return get_detection_rules_catalog(db)


@router.post(
    "/rules/test",
    response_model=RuleTestResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def test_rules(
    payload: RuleTestRequest,
    _current_user: User = Depends(get_current_user),
) -> RuleTestResponse:
    """Test sample log text against one or all detection rules."""
    return test_rules_against_text(payload.text, payload.rule_id)


@router.post(
    "/detect/explain",
    response_model=PipelineExplainResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def explain_pipeline(
    payload: RuleTestRequest,
    _current_user: User = Depends(get_current_user),
) -> PipelineExplainResponse:
    """Run and explain the 6-stage detection pipeline on sample log text."""
    return explain_detection_pipeline(payload.text, payload.rule_id)
