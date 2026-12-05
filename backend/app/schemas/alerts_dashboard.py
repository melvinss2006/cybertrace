"""Pydantic schemas for alerts, investigation notes, and dashboard summaries."""

from datetime import datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.analysis import AnalysisResponse, LogEntryResponse

AlertStatusLiteral = Literal["open", "reviewed", "resolved", "false_positive"]


class InvestigationNoteCreateRequest(BaseModel):
    """Request payload for adding an investigation note to an alert."""

    content: str = Field(..., min_length=1, max_length=2000)


class InvestigationNoteResponse(BaseModel):
    """Persisted analyst investigation note."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    alert_id: int
    user_id: int
    content: str
    created_at: datetime
    updated_at: datetime


class AlertUpdateRequest(BaseModel):
    """Request payload for updating an alert's review status."""

    status: AlertStatusLiteral


class AlertResponse(BaseModel):
    """Persisted detection alert."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    analysis_id: int
    log_entry_id: Optional[int] = None
    rule_id: Optional[int] = None
    rule_code: str
    title: str
    category: str
    severity: str
    confidence: str
    status: str
    source_ip: Optional[str] = None
    matched_line: str
    line_number: Optional[int] = None
    explanation: str
    reviewed_by: Optional[int] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class AlertDetailResponse(BaseModel):
    """Alert detail with linked original log entry and investigation notes."""

    alert: AlertResponse
    log_entry: Optional[LogEntryResponse] = None
    notes: List[InvestigationNoteResponse]


class PaginatedAlertsResponse(BaseModel):
    """Paginated list of alerts."""

    total: int
    limit: int
    offset: int
    items: List[AlertResponse]


class CategoryCountItem(BaseModel):
    """Alert count grouped by detection category."""

    category: str
    count: int


class TrendPointItem(BaseModel):
    """Daily alert count point for dashboard trend visualization."""

    date: str
    count: int


class DashboardSummaryResponse(BaseModel):
    """Database-backed dashboard metrics for the authenticated user."""

    total_uploads: int
    total_analyses: int
    completed_analyses: int
    total_log_entries: int
    total_alerts: int
    open_alerts: int
    severity_counts: Dict[str, int]
    status_counts: Dict[str, int]
    category_counts: List[CategoryCountItem]
    daily_alert_trend: List[TrendPointItem]
    recent_analyses: List[AnalysisResponse]
    recent_alerts: List[AlertResponse]
