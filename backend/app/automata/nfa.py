"""Nondeterministic Finite Automaton (NFA) with epsilon transitions for TOC Lab."""

from typing import Any


class BranchingSubstringNFA:
    """Educational NFA recognizing any of multiple target phrases via epsilon branches."""

    def __init__(
        self,
        pattern_id: str,
        name: str,
        branches: tuple[str, ...],
        equivalent_regex: str,
        description: str,
        educational_note: str,
        sample_positive: list[str],
        sample_negative: list[str],
    ) -> None:
        self.pattern_id = pattern_id
        self.name = name
        self.automaton_type = "NFA"
        self.branches = tuple(b.lower() for b in branches)
        self.equivalent_regex = equivalent_regex
        self.description = description
        self.educational_note = educational_note
        self.sample_positive = sample_positive
        self.sample_negative = sample_negative

        self.initial_state = "q0"
        self.alphabet = sorted({ch for phrase in self.branches for ch in phrase})
        self.alphabet_policy = (
            "Input is normalized to lowercase ASCII. NFA maintains a set of active states "
            "using epsilon (ε) closure from q0 into each pattern branch, plus a q0 self-loop "
            "on any symbol so matches may begin at any offset."
        )

        # Build state graph:
        # q0 --any--> q0
        # q0 --ε--> b{bi}_0 --ch--> b{bi}_1 ... --> b{bi}_{len} (accepting) --any--> self
        self._states: list[dict[str, Any]] = [
            {"id": "q0", "label": "q0 (start)", "is_initial": True, "is_accepting": False}
        ]
        self._transitions: list[dict[str, Any]] = [
            {"from_state": "q0", "to_state": "q0", "symbol": "any", "is_fallback": True}
        ]
        self._epsilon_edges: dict[str, set[str]] = {"q0": set()}
        self._char_edges: dict[tuple[str, str], set[str]] = {}
        self.accepting_states: list[str] = []

        for branch_idx, phrase in enumerate(self.branches):
            prefix_id = f"b{branch_idx}"
            start_node = f"{prefix_id}_0"
            self._states.append(
                {
                    "id": start_node,
                    "label": f"{start_node} (branch '{phrase}')",
                    "is_initial": False,
                    "is_accepting": False,
                }
            )
            self._epsilon_edges["q0"].add(start_node)
            self._transitions.append(
                {
                    "from_state": "q0",
                    "to_state": start_node,
                    "symbol": "ε",
                    "is_fallback": False,
                }
            )

            for pos, ch in enumerate(phrase):
                src = f"{prefix_id}_{pos}"
                dst = f"{prefix_id}_{pos + 1}"
                is_last = pos + 1 == len(phrase)
                self._states.append(
                    {
                        "id": dst,
                        "label": f"{dst} ('{phrase[: pos + 1]}')",
                        "is_initial": False,
                        "is_accepting": is_last,
                    }
                )
                self._char_edges.setdefault((src, ch), set()).add(dst)
                self._transitions.append(
                    {
                        "from_state": src,
                        "to_state": dst,
                        "symbol": ch,
                        "is_fallback": False,
                    }
                )
                if is_last:
                    self.accepting_states.append(dst)

    def epsilon_closure(self, states: set[str]) -> set[str]:
        """Compute the epsilon-closure of a set of NFA states."""
        closure = set(states)
        stack = list(states)
        while stack:
            current = stack.pop()
            for nxt in self._epsilon_edges.get(current, ()):
                if nxt not in closure:
                    closure.add(nxt)
                    stack.append(nxt)
        return closure

    def states_metadata(self) -> list[dict[str, Any]]:
        """Return ordered NFA state descriptors."""
        return list(self._states)

    def transitions_metadata(self) -> list[dict[str, Any]]:
        """Return NFA transitions including epsilon edges."""
        edges = list(self._transitions)
        for acc in self.accepting_states:
            edges.append(
                {"from_state": acc, "to_state": acc, "symbol": "any", "is_fallback": False}
            )
        return edges

    def simulate(self, raw_input: str) -> dict[str, Any]:
        """Simulate the NFA with active state sets and epsilon closure."""
        active = self.epsilon_closure({self.initial_state})
        trace: list[dict[str, Any]] = []
        accepting_set = set(self.accepting_states)

        for step_no, original_ch in enumerate(raw_input, start=1):
            norm_ch = original_ch.lower()
            before_sorted = sorted(active)

            next_states: set[str] = {"q0"}  # q0 --any--> q0 self-loop
            for state in active:
                if state in accepting_set:
                    next_states.add(state)  # accepting sink
                next_states.update(self._char_edges.get((state, norm_ch), ()))

            active = self.epsilon_closure(next_states)
            after_sorted = sorted(active)

            # Pick most progressed state as primary display target
            non_start = [s for s in after_sorted if s != "q0" and not s.endswith("_0")]
            display_to = non_start[-1] if non_start else "q0"
            prev_non_start = [s for s in before_sorted if s != "q0" and not s.endswith("_0")]
            display_from = prev_non_start[-1] if prev_non_start else "q0"

            trace.append(
                {
                    "step": step_no,
                    "symbol": original_ch,
                    "normalized_symbol": norm_ch,
                    "from_state": display_from,
                    "to_state": display_to,
                    "from_states": before_sorted,
                    "to_states": after_sorted,
                    "matched_prefix": "",
                    "is_accepting_after_step": bool(active & accepting_set),
                    "explanation": (
                        f"Read '{original_ch}' with active set {{{', '.join(before_sorted)}}}; "
                        f"ε-closure moved to {{{', '.join(after_sorted)}}}."
                    ),
                }
            )

        final_active = sorted(active)
        accepted = bool(active & accepting_set)
        winning = [s for s in final_active if s in accepting_set]
        final_state = winning[0] if winning else final_active[-1]
        return {
            "final_state": final_state,
            "final_active_states": final_active,
            "accepted": accepted,
            "execution_trace": trace,
        }
