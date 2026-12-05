"""Deterministic Finite Automaton (DFA) for CyberTrace substring recognition."""

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class AutomatonStateMeta:
    """Metadata describing a state node for diagram rendering."""

    id: str
    label: str
    is_initial: bool
    is_accepting: bool


@dataclass(frozen=True)
class AutomatonTransitionMeta:
    """Metadata describing a transition edge in the automaton graph."""

    from_state: str
    to_state: str
    symbol: str
    is_fallback: bool = False


class SubstringDFA:
    """Exact KMP-backed DFA recognizing strings containing a fixed substring."""

    def __init__(
        self,
        pattern_id: str,
        name: str,
        target_phrase: str,
        equivalent_regex: str,
        description: str,
        educational_note: str,
        sample_positive: list[str],
        sample_negative: list[str],
    ) -> None:
        self.pattern_id = pattern_id
        self.name = name
        self.automaton_type = "DFA"
        self.target_phrase = target_phrase.lower()
        self.equivalent_regex = equivalent_regex
        self.description = description
        self.educational_note = educational_note
        self.sample_positive = sample_positive
        self.sample_negative = sample_negative

        self._length = len(self.target_phrase)
        self.initial_state = "q0"
        self.accepting_states = [f"q{self._length}"]
        self.alphabet = sorted(set(self.target_phrase))
        self.alphabet_policy = (
            "Input is normalized to lowercase ASCII. Characters in the target "
            f"alphabet {self.alphabet} follow prefix transitions; all other characters "
            "are treated as 'other' and return to q0 (or stay in the accepting sink)."
        )

        # Build KMP prefix-failure table for exact deterministic fallback
        self._lps = [0] * self._length
        j = 0
        for i in range(1, self._length):
            while j > 0 and self.target_phrase[i] != self.target_phrase[j]:
                j = self._lps[j - 1]
            if self.target_phrase[i] == self.target_phrase[j]:
                j += 1
                self._lps[i] = j

        # Precompute transition table for alphabet symbols and 'other'
        self._table: dict[tuple[int, str], int] = {}
        for state_idx in range(self._length + 1):
            for ch in self.alphabet:
                self._table[(state_idx, ch)] = self._compute_next_index(state_idx, ch)
            self._table[(state_idx, "other")] = self._compute_next_index(state_idx, "\x00")

    def _compute_next_index(self, state_idx: int, ch: str) -> int:
        if state_idx == self._length:
            return self._length
        k = state_idx
        while k > 0 and self.target_phrase[k] != ch:
            k = self._lps[k - 1]
        if self.target_phrase[k] == ch:
            return k + 1
        return 0

    def step_index(self, state_idx: int, ch: str) -> int:
        """Compute next numeric state index for a single lowercase character."""
        if state_idx == self._length:
            return self._length
        if ch in self.alphabet:
            return self._table[(state_idx, ch)]
        return 0

    def states_metadata(self) -> list[dict[str, Any]]:
        """Return ordered state descriptors for frontend React Flow rendering."""
        states = []
        for idx in range(self._length + 1):
            prefix = self.target_phrase[:idx] if idx > 0 else "start"
            states.append(
                {
                    "id": f"q{idx}",
                    "label": f"q{idx} ({prefix})",
                    "is_initial": idx == 0,
                    "is_accepting": idx == self._length,
                }
            )
        return states

    def transitions_metadata(self) -> list[dict[str, Any]]:
        """Return transitions covering forward matches, self-loops, and key fallbacks."""
        edges: list[dict[str, Any]] = []
        for idx in range(self._length):
            expected = self.target_phrase[idx]
            edges.append(
                {
                    "from_state": f"q{idx}",
                    "to_state": f"q{idx + 1}",
                    "symbol": expected,
                    "is_fallback": False,
                }
            )
            # Include fallback edge on mismatch to q0 (or self-loop on q0)
            edges.append(
                {
                    "from_state": f"q{idx}",
                    "to_state": "q0",
                    "symbol": f"not '{expected}'",
                    "is_fallback": True,
                }
            )
        # Accepting sink self-loop
        edges.append(
            {
                "from_state": f"q{self._length}",
                "to_state": f"q{self._length}",
                "symbol": "any",
                "is_fallback": False,
            }
        )
        return edges

    def simulate(self, raw_input: str) -> dict[str, Any]:
        """Execute DFA step-by-step on raw_input and return ordered trace."""
        state_idx = 0
        trace: list[dict[str, Any]] = []

        for step_no, original_ch in enumerate(raw_input, start=1):
            norm_ch = original_ch.lower()
            next_idx = self.step_index(state_idx, norm_ch)
            trace.append(
                {
                    "step": step_no,
                    "symbol": original_ch,
                    "normalized_symbol": norm_ch,
                    "from_state": f"q{state_idx}",
                    "to_state": f"q{next_idx}",
                    "from_states": [f"q{state_idx}"],
                    "to_states": [f"q{next_idx}"],
                    "matched_prefix": self.target_phrase[:next_idx],
                    "is_accepting_after_step": next_idx == self._length,
                    "explanation": (
                        f"Read '{original_ch}' in state q{state_idx}; "
                        f"transitioned to q{next_idx}"
                        + (" (accepting)." if next_idx == self._length else ".")
                    ),
                }
            )
            state_idx = next_idx

        final_state = f"q{state_idx}"
        return {
            "final_state": final_state,
            "final_active_states": [final_state],
            "accepted": state_idx == self._length,
            "execution_trace": trace,
        }
