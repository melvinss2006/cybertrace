"""Pydantic schemas for TOC Automata metadata and simulation."""

from typing import List

from pydantic import BaseModel, Field


class AutomatonStateSchema(BaseModel):
    """State node definition for diagram rendering."""

    id: str
    label: str
    is_initial: bool
    is_accepting: bool


class AutomatonTransitionSchema(BaseModel):
    """Directed transition edge definition."""

    from_state: str
    to_state: str
    symbol: str
    is_fallback: bool = False


class AutomatonPatternResponse(BaseModel):
    """Metadata describing an educational DFA/NFA pattern."""

    pattern_id: str
    pattern_name: str
    automaton_type: str
    equivalent_regex: str
    description: str
    educational_note: str
    academic_distinction: str
    alphabet_policy: str
    initial_state: str
    accepting_states: List[str]
    states: List[AutomatonStateSchema]
    transitions: List[AutomatonTransitionSchema]
    sample_positive: List[str]
    sample_negative: List[str]


class ExecutionTraceStep(BaseModel):
    """Single step in the ordered execution trace."""

    step: int
    symbol: str
    normalized_symbol: str
    from_state: str
    to_state: str
    from_states: List[str]
    to_states: List[str]
    matched_prefix: str
    is_accepting_after_step: bool


class SimulationRequest(BaseModel):
    """Request payload for running an automaton simulation."""

    pattern_id: str = Field(..., min_length=1, max_length=64)
    input: str = Field(default="", max_length=256)


class SimulationResponse(AutomatonPatternResponse):
    """Authoritative simulation result and ordered execution trace."""

    input: str
    final_state: str
    final_active_states: List[str]
    accepted: bool
    execution_trace: List[ExecutionTraceStep]
