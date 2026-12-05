"""Pydantic schemas for file uploads, analyses, and log entries."""

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict


class UploadedFileResponse(BaseModel):
    """Public metadata for an uploaded log file."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    original_filename: str
    file_extension: str
    file_size_bytes: int
    content_hash: Optional[str] = None
    is_demo_sample: bool
    created_at: datetime


class AnalysisStartRequest(BaseModel):
    """Request payload for starting/retrieving an analysis for an uploaded file."""

    file_id: int


class AnalysisResponse(BaseModel):
    """Summary of a log analysis job (supports both backend and frontend contracts)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    uploaded_file_id: int
    file_id: Optional[int] = None
    filename: str = ""
    status: str
    progress: int = 0
    total_lines: int
    parsed_lines: int
    alert_count: int
    total_entries: int = 0
    processed_entries: int = 0
    suspicious_count: int = 0
    severity_counts: Dict[str, int] = {}
    category_counts: Dict[str, int] = {}
    error_message: Optional[str] = None
    error: Optional[str] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime
    uploaded_file: Optional[UploadedFileResponse] = None


class UploadAnalysisResponse(BaseModel):
    """Response returned after uploading a log file (compatible with FileUploadResponse)."""

    id: int
    filename: str
    size: int
    uploaded_file: UploadedFileResponse
    analysis: AnalysisResponse
    severity_counts: Dict[str, int]


class LogMatchSpan(BaseModel):
    """Character range of a matched rule pattern inside a log line."""

    start: int
    end: int
    rule_id: Optional[str] = None


class LogAlertRef(BaseModel):
    """Compact alert reference attached to a LogEntry."""

    id: int
    severity: str
    rule_name: Optional[str] = None
    category: Optional[str] = None


class LogEntryResponse(BaseModel):
    """Normalized log entry preserving the original line and linked alerts."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    analysis_id: int
    line_number: int
    raw_line: str
    raw: str = ""
    parsed_timestamp: Optional[datetime] = None
    timestamp: Optional[datetime] = None
    level: Optional[str] = None
    source_ip: Optional[str] = None
    ip: Optional[str] = None
    username: Optional[str] = None
    event_type: Optional[str] = None
    http_method: Optional[str] = None
    request_path: Optional[str] = None
    status_code: Optional[int] = None
    normalized_data: Optional[Dict[str, Any]] = None
    suspicious: bool = False
    matches: List[LogMatchSpan] = []
    alerts: List[LogAlertRef] = []
    alert_ids: List[int] = []


class PaginatedLogEntriesResponse(BaseModel):
    """Paginated list of log entries."""

    total: int
    limit: int
    offset: int
    items: List[LogEntryResponse]


class PaginatedAnalysesResponse(BaseModel):
    """Paginated list of user analyses."""

    total: int
    limit: int
    offset: int
    items: List[AnalysisResponse]
