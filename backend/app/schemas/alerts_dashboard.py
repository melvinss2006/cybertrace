"""Pydantic schemas for alerts, investigation notes, rules testing, and dashboard."""

from datetime import datetime
from typing import Dict, List, Literal, Optional, Tuple

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.analysis import AnalysisResponse, LogEntryResponse

AlertStatusLiteral = Literal["open", "investigating", "reviewed", "resolved", "false_positive"]


class InvestigationNoteCreateRequest(BaseModel):
    """Request payload accepting either {note} (frontend) or {content}."""

    note: Optional[str] = Field(default=None, max_length=2000)
    content: Optional[str] = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validate_text_present(self) -> "InvestigationNoteCreateRequest":
        text = (self.note if self.note is not None else self.content) or ""
        if not text.strip():
            raise ValueError("Investigation note text cannot be empty.")
        return self

    @property
    def resolved_text(self) -> str:
        return ((self.note if self.note is not None else self.content) or "").strip()


class InvestigationNoteResponse(BaseModel):
    """Persisted analyst investigation note."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    alert_id: int
    user_id: int
    content: str
    note: str = ""
    author: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class AlertUpdateRequest(BaseModel):
    """Request payload for updating an alert's review status."""

    status: AlertStatusLiteral


class AlertResponse(BaseModel):
    """Persisted detection alert compatible with both backend and frontend contracts."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    analysis_id: int
    log_entry_id: Optional[int] = None
    rule_id: Optional[str] = None
    rule_name: Optional[str] = None
    rule_code: str
    title: str
    category: str
    severity: str
    confidence: str
    status: str
    source_ip: Optional[str] = None
    log_entry: str = ""
    matched_line: str
    line_number: Optional[int] = None
    explanation: str
    timestamp: datetime
    reviewed_by: Optional[int] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    notes: List[InvestigationNoteResponse] = []
    log_entry_detail: Optional[LogEntryResponse] = None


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
    total_files: int
    total_analyses: int
    completed_analyses: int
    total_log_entries: int
    total_entries: int
    total_alerts: int
    suspicious_entries: int
    open_alerts: int
    severity_counts: Dict[str, int]
    status_counts: Dict[str, int]
    category_counts: List[CategoryCountItem]
    category_distribution: List[CategoryCountItem]
    daily_alert_trend: List[TrendPointItem]
    daily_trend: List[TrendPointItem]
    recent_analyses: List[AnalysisResponse]
    recent_alerts: List[AlertResponse]
    latest_alerts: List[AlertResponse]


class DetectionRuleResponse(BaseModel):
    """Detection rule catalog item."""

    id: str
    rule_code: str
    name: str
    regex: str
    description: str
    category: str
    severity: str
    default_severity: str
    example: Optional[str] = None
    rule_type: str
    uses_automaton: bool
    automaton_pattern_id: Optional[str] = None
    is_contextual: bool
    is_active: bool


class RuleTestRequest(BaseModel):
    """Request payload for testing text against detection rules."""

    text: str = Field(..., min_length=1, max_length=2000)
    rule_id: Optional[str] = Field(default=None, max_length=64)


class RuleMatchResultResponse(BaseModel):
    """Single rule match outcome returned by /rules/test."""

    rule_id: str
    rule_name: str
    matched: bool
    span: Optional[Tuple[int, int]] = None
    matched_text: Optional[str] = None
    explanation: str


class RuleTestResponse(BaseModel):
    """Wrapper response for /rules/test."""

    results: List[RuleMatchResultResponse]


class PipelineStageResponse(BaseModel):
    """Stage entry inside /detect/explain."""

    key: str
    label: str
    applied: bool
    matched: Optional[bool] = None
    detail: Optional[str] = None


class PipelineExplainResponse(BaseModel):
    """End-to-end 6-stage pipeline explanation for /detect/explain."""

    input: str
    stages: List[PipelineStageResponse]
    flagged: bool
    flagged_by: Optional[str] = None
    rule_id: Optional[str] = None
    rule_name: Optional[str] = None
    uses_automaton: bool = False
    automaton_pattern_id: Optional[str] = None
    explanation: Optional[str] = None
