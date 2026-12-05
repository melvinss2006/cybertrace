# CyberTrace — Theory of Computation (TOC) Design

## 1. Educational Purpose & Scope

The TOC Automata Lab demonstrates how formal finite automata model substring/token pattern recognition for cybersecurity log inspection—while accurately distinguishing **what finite automata recognize** from **what production log detection requires**.

> **Important Academic Distinction**:
> - **DFA / NFA (Regular Languages)**: Recognize fixed lexical patterns (e.g., `"failed login"`, `"../"`, or `"or 1=1" | "union"`). Finite automata have fixed finite memory (states) and cannot count unbounded occurrences across time windows.
> - **Python Regex**: Extends notation (character classes, anchors, captures) for single-line pattern matching.
> - **Contextual Detection**: Rules such as *"5 or more failed logins from the same IP within 300 seconds"* require stateful aggregation, IP validation, and timestamp arithmetic—**not** merely a character-by-character DFA.

---

## 2. Implemented Automata (`backend/app/automata/`)

1. **`failed-login-demo` (DFA — `SubstringDFA`)**
   - Language: Lowercase-normalized strings containing `"failed login"`.
   - Equivalent Regex: `.*failed login.*`
   - States: `q0` (initial) → `q1`..`q11` → `q12` (accepting sink).
   - Fallback: Uses KMP prefix-table transitions so overlapping prefixes (e.g., `"ffailed login"`) transition deterministically to the longest valid prefix state.

2. **`suspicious-url-demo` (DFA — `SubstringDFA`)**
   - Language: Strings containing `"../"`.
   - Equivalent Regex: `.*\.\./.*`
   - States: `q0` (initial) → `q1` (`.`) → `q2` (`..`) → `q3` (`../`, accepting sink).

3. **`sqli-or-nfa-demo` (NFA with ε-transitions — `BranchingSubstringNFA`)**
   - Language: Lowercase-normalized strings containing `"or 1=1"` OR `"union"`.
   - Equivalent Regex: `.*(or 1=1|union).*`
   - Uses epsilon (`ε`) transitions from `q0` into parallel branches (`b0_0..b0_6` and `b1_0..b1_5`), plus `q0 --any--> q0` self-loop. Computes epsilon-closure and tracks `from_states` / `to_states` active state sets at every step.

---

## 3. Execution Trace Contract

The backend is authoritative for every step. Person 2's React Flow UI renders states/transitions from backend metadata and animates **only** the returned `execution_trace`:

```json
{
  "step": 1,
  "symbol": "f",
  "normalized_symbol": "f",
  "from_state": "q0",
  "to_state": "q1",
  "from_states": ["q0"],
  "to_states": ["q1"],
  "matched_prefix": "f",
  "is_accepting_after_step": false
}
```

Validation limits:
- Unknown `pattern_id` → `404 Not Found` (`pattern_not_found`)
- Input exceeding `AUTOMATA_MAX_INPUT_LENGTH` (default `256`) → `422 Validation Error`
- Empty input `""` → starts and ends at `q0`, `accepted: false`, empty `execution_trace: []`.
