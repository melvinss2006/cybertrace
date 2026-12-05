"""TOC Automata metadata and simulation endpoints."""

from typing import List

from fastapi import APIRouter, status

from app.automata.registry import (
    get_pattern,
    list_patterns,
    serialize_pattern_metadata,
    simulate_pattern,
)
from app.config import get_settings
from app.schemas.automata import (
    AutomatonPatternResponse,
    SimulationRequest,
    SimulationResponse,
)
from app.schemas.common import ErrorResponse
from app.utils.errors import AppError

router = APIRouter(prefix="/automata", tags=["TOC Automata"])


@router.get("/patterns", response_model=List[AutomatonPatternResponse])
def get_automata_patterns() -> List[AutomatonPatternResponse]:
    """List all educational CyberTrace DFA and NFA patterns."""
    return [AutomatonPatternResponse(**p) for p in list_patterns()]


@router.post(
    "/simulate",
    response_model=SimulationResponse,
    responses={404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
)
def run_automaton_simulation(payload: SimulationRequest) -> SimulationResponse:
    """Execute a backend DFA/NFA simulation and return the ordered execution trace."""
    settings = get_settings()
    if len(payload.input) > settings.automata_max_input_length:
        raise AppError(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            code="input_too_long",
            message=(
                f"Simulation input exceeds maximum length of "
                f"{settings.automata_max_input_length} characters."
            ),
        )
    result = simulate_pattern(payload.pattern_id, payload.input)
    return SimulationResponse(**result)


@router.get(
    "/patterns/{pattern_id}",
    response_model=AutomatonPatternResponse,
    responses={404: {"model": ErrorResponse}},
)
@router.get(
    "/{pattern_id}",
    response_model=AutomatonPatternResponse,
    responses={404: {"model": ErrorResponse}},
)
def get_automaton_pattern(pattern_id: str) -> AutomatonPatternResponse:
    """Return metadata, states, and transitions for a specific pattern."""
    model = get_pattern(pattern_id)
    return AutomatonPatternResponse(**serialize_pattern_metadata(model))
