# Sample / Demo Log Data

**IMPORTANT**: All files in `sample-data/` are synthetic **demo/sample logs** created strictly for testing and demonstrating CyberTrace. Findings produced from these files are **demonstration results**, not real security incidents.

- `sample_auth_demo.log`: Compact synthetic log with failed logins, brute-force cluster, SQLi probe, and traversal probe.
- `sample_full_demo.log`: Comprehensive `.log` exercising all 6 rules (failed login, repeated failures >= 3, brute-force >= 5, SQLi, suspicious URLs, and malformed IP `999.999.1.1`) alongside benign lines.
- `sample_events_demo.csv`: Synthetic `.csv` log verifying structured CSV parsing and detection.
- `sample_benign_demo.txt`: Clean `.txt` log verifying 0 false-positive alerts on normal traffic.
