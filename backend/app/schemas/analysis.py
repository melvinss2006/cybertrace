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


class AnalysisResponse(BaseModel):
    """Summary of a log analysis job."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    uploaded_file_id: int
    status: str
    total_lines: int
    parsed_lines: int
    alert_count: int
    error_message: Optional[str] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime
    uploaded_file: Optional[UploadedFileResponse] = None


class AnalysisDetailResponse(BaseModel):
    """Detailed analysis status with severity and category counts."""

    analysis: AnalysisResponse
    severity_counts: Dict[str, int]
    category_counts: Dict[str, int]


class UploadAnalysisResponse(BaseModel):
    """Response returned after uploading and analyzing a log file."""

    uploaded_file: UploadedFileResponse
    analysis: AnalysisResponse
    severity_counts: Dict[str, int]


class LogEntryResponse(BaseModel):
    """Normalized log entry preserving the original line and linked alert IDs."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    analysis_id: int
    line_number: int
    raw_line: str
    parsed_timestamp: Optional[datetime] = None
    source_ip: Optional[str] = None
    username: Optional[str] = None
    event_type: Optional[str] = None
    http_method: Optional[str] = None
    request_path: Optional[str] = None
    status_code: Optional[int] = None
    normalized_data: Optional[Dict[str, Any]] = None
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
