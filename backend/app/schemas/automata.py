"""Pydantic schemas for TOC Automata metadata and simulation."""

from typing import Any, List, Optional

from pydantic import BaseModel, Field, model_serializer


class AutomatonStateSchema(BaseModel):
    """State node definition for diagram rendering."""

    id: str
    label: str
    is_initial: bool
    is_accepting: bool


class AutomatonTransitionSchema(BaseModel):
    """Directed transition edge exposing both from/to (frontend) and from_state/to_state."""

    from_state: str
    to_state: str
    symbol: str
    is_fallback: bool = False

    @model_serializer
    def serialize_model(self) -> dict[str, Any]:
        return {
            "from": self.from_state,
            "to": self.to_state,
            "from_state": self.from_state,
            "to_state": self.to_state,
            "symbol": self.symbol,
            "is_fallback": self.is_fallback,
        }


class AutomatonExampleSchema(BaseModel):
    """Sample input entry for frontend 'Load example' button."""

    label: str
    input: str


class AutomatonPatternResponse(BaseModel):
    """Metadata describing an educational DFA/NFA pattern."""

    id: str
    pattern_id: str
    name: str
    pattern_name: str
    automaton_type: str
    regex: str
    equivalent_regex: str
    description: str
    educational_note: str
    academic_distinction: str
    alphabet: List[str]
    input_policy: str
    alphabet_policy: str
    initial_state: str
    accepting_states: List[str]
    states: List[AutomatonStateSchema]
    transitions: List[AutomatonTransitionSchema]
    sample_positive: List[str]
    sample_negative: List[str]
    examples: List[AutomatonExampleSchema]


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
    explanation: Optional[str] = None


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
