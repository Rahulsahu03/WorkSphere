from __future__ import annotations

import csv
import json
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Iterator, List, Optional, Tuple

from pydantic import BaseModel, Field, ValidationError


class TaskActivityRecord(BaseModel):
    task_id: str = Field(min_length=2)
    organization_id: str = Field(min_length=2)
    project_id: str = Field(min_length=2)
    title: str = Field(min_length=2)
    status: str
    priority: str
    assignee: str = Field(min_length=1)
    due_date: str
    completed_at: Optional[str] = None
    cycle_hours: float = Field(ge=0.0, default=0.0)


@dataclass
class AssigneeMetrics:
    total_tasks: int = 0
    completed_tasks: int = 0
    overdue_tasks: int = 0
    total_cycle_hours: float = 0.0


@dataclass
class StreamingReport:
    organization_id: str
    processed_rows: int = 0
    malformed_rows: int = 0
    completed_tasks: int = 0
    overdue_tasks: int = 0
    avg_cycle_hours: float = 0.0
    overdue_task_ids: List[str] = field(default_factory=list)
    by_assignee: Dict[str, Dict[str, float]] = field(default_factory=dict)
    errors: List[str] = field(default_factory=list)


def iter_csv_records(csv_path: Path) -> Iterator[Tuple[int, Optional[TaskActivityRecord], Optional[str]]]:
    """Stream CSV rows one-by-one without loading the entire dataset into memory."""
    with csv_path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        for line_num, raw_row in enumerate(reader, start=2):
            try:
                record = TaskActivityRecord(
                    task_id=(raw_row.get("task_id") or "").strip(),
                    organization_id=(raw_row.get("organization_id") or "").strip(),
                    project_id=(raw_row.get("project_id") or "").strip(),
                    title=(raw_row.get("title") or "").strip(),
                    status=(raw_row.get("status") or "").strip(),
                    priority=(raw_row.get("priority") or "").strip(),
                    assignee=(raw_row.get("assignee") or "").strip(),
                    due_date=(raw_row.get("due_date") or "").strip(),
                    completed_at=(raw_row.get("completed_at") or "").strip() or None,
                    cycle_hours=float(raw_row.get("cycle_hours") or 0.0),
                )
                yield line_num, record, None
            except (ValidationError, ValueError) as exc:
                yield line_num, None, f"Line {line_num}: invalid record ({exc.__class__.__name__})"


def _is_overdue(due_date_str: str, status: str, reference_date: datetime) -> bool:
    if status == "done":
        return False
    try:
        due_dt = datetime.fromisoformat(due_date_str).replace(tzinfo=timezone.utc)
        return due_dt.date() < reference_date.date()
    except ValueError:
        return False


def process_task_activity_stream(
    csv_path: Path,
    organization_id: str,
    reference_date: Optional[datetime] = None,
) -> StreamingReport:
    """
    Process arbitrarily large task-activity CSV exports in O(1) row memory,
    enforcing strict tenant isolation (`organization_id`) and producing summary metrics.
    """
    ref_dt = reference_date or datetime.now(timezone.utc)
    report = StreamingReport(organization_id=organization_id)
    assignee_acc: Dict[str, AssigneeMetrics] = {}
    cycle_sum = 0.0
    cycle_count = 0

    for _line, record, err in iter_csv_records(csv_path):
        if err is not None or record is None:
            report.malformed_rows += 1
            if err and len(report.errors) < 25:
                report.errors.append(err)
            continue

        # Enforce tenant boundary during streaming aggregation
        if record.organization_id != organization_id:
            continue

        report.processed_rows += 1
        acc = assignee_acc.setdefault(record.assignee, AssigneeMetrics())
        acc.total_tasks += 1

        if record.status == "done":
            report.completed_tasks += 1
            acc.completed_tasks += 1
            if record.cycle_hours > 0:
                cycle_sum += record.cycle_hours
                cycle_count += 1
                acc.total_cycle_hours += record.cycle_hours

        if _is_overdue(record.due_date, record.status, ref_dt):
            report.overdue_tasks += 1
            acc.overdue_tasks += 1
            report.overdue_task_ids.append(record.task_id)

    report.avg_cycle_hours = round(cycle_sum / cycle_count, 2) if cycle_count > 0 else 0.0
    for name, acc in assignee_acc.items():
        report.by_assignee[name] = {
            "total_tasks": acc.total_tasks,
            "completed_tasks": acc.completed_tasks,
            "overdue_tasks": acc.overdue_tasks,
            "avg_cycle_hours": round(acc.total_cycle_hours / acc.completed_tasks, 2)
            if acc.completed_tasks > 0
            else 0.0,
        }

    return report


def export_report_files(report: StreamingReport, json_out: Path, csv_out: Path) -> None:
    json_out.parent.mkdir(parents=True, exist_ok=True)
    csv_out.parent.mkdir(parents=True, exist_ok=True)

    json_payload = {
        "organization_id": report.organization_id,
        "processed_rows": report.processed_rows,
        "malformed_rows": report.malformed_rows,
        "completed_tasks": report.completed_tasks,
        "overdue_tasks": report.overdue_tasks,
        "avg_cycle_hours": report.avg_cycle_hours,
        "overdue_task_ids": report.overdue_task_ids,
        "by_assignee": report.by_assignee,
    }
    json_out.write_text(json.dumps(json_payload, indent=2), encoding="utf-8")

    with csv_out.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["assignee", "total_tasks", "completed_tasks", "overdue_tasks", "avg_cycle_hours"])
        for assignee, stats in report.by_assignee.items():
            writer.writerow([
                assignee,
                int(stats["total_tasks"]),
                int(stats["completed_tasks"]),
                int(stats["overdue_tasks"]),
                stats["avg_cycle_hours"],
            ])
