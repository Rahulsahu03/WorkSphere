# Sample Dataset v1 (`sample_task_activity.csv`)

- **Provenance:** Synthetic multi-tenant task activity export generated for WorkSphere Assessment 05 evaluation. Contains zero personal data or real customer records.
- **Transformation Steps:**
  1. Stream CSV line-by-line via `iter_csv_records` (`O(1)` memory footprint).
  2. Validate each row with `TaskActivityRecord` (Pydantic).
  3. Record and skip malformed rows (`BAD-ROW`) without aborting stream processing.
  4. Filter strictly by target `organization_id` (`org-acme` vs `org-nova`).
  5. Aggregate per-assignee productivity, completion, overdue count, and average cycle hours.
- **Limitations:** Synthetic sample (7 rows) for deterministic tests; use `benchmarks/run_benchmark.py` for 10,000-row streaming throughput and `tracemalloc` memory verification.
