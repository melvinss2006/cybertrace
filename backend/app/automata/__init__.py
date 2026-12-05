"""CyberTrace Theory of Computation (TOC) Automata Engine."""

from app.automata.dfa import SubstringDFA
from app.automata.nfa import BranchingSubstringNFA
from app.automata.registry import (
    ACADEMIC_DISTINCTION,
    get_pattern,
    list_patterns,
    serialize_pattern_metadata,
    simulate_pattern,
)

__all__ = [
    "ACADEMIC_DISTINCTION",
    "BranchingSubstringNFA",
    "SubstringDFA",
    "get_pattern",
    "list_patterns",
    "serialize_pattern_metadata",
    "simulate_pattern",
]
