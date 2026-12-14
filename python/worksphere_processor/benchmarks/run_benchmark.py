from __future__ import annotations

import csv
import tempfile
import time
import tracemalloc
from datetime import datetime, timezone
from pathlib import Path

from worksphere_processor.streaming import process_task_activity_stream


def run_streaming_benchmark(row_count: int = 10000) -> dict[str, float | int]:
    with tempfile.TemporaryDirectory() as tmpdir:
        csv_path = Path(tmpdir) / "large_export.csv"
        with csv_path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow([
                "task_id", "organization_id", "project_id", "title",
                "status", "priority", "assignee", "due_date", "completed_at", "cycle_hours",
            ])
            for i in range(row_count):
                writer.writerow([
                    f"TSK-{i}",
                    "org-acme" if i % 2 == 0 else "org-nova",
                    "PRJ-101",
                    f"Benchmark task {i}",
                    "done" if i % 3 == 0 else "in_progress",
                    "high",
                    f"Engineer-{i % 5}",
                    "2026-12-10",
                    "2026-12-09" if i % 3 == 0 else "",
                    "12.0" if i % 3 == 0 else "0",
                ])

        tracemalloc.start()
        t0 = time.perf_counter()
        report = process_task_activity_stream(
            csv_path,
            organization_id="org-acme",
            reference_date=datetime(2026, 12, 14, tzinfo=timezone.utc),
        )
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        _curr, peak_bytes = tracemalloc.get_traced_memory()
        tracemalloc.stop()

        return {
            "total_csv_rows": row_count,
            "tenant_processed_rows": report.processed_rows,
            "elapsed_ms": elapsed_ms,
            "peak_memory_kb": round(peak_bytes / 1024, 2),
        }


if __name__ == "__main__":
    print(run_streaming_benchmark())
