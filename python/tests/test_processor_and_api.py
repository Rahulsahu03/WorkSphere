from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from analytics_service.main import SERVICE_TOKEN, app
from worksphere_processor.benchmarks.run_benchmark import run_streaming_benchmark
from worksphere_processor.knowledge_pipeline import run_knowledge_pipeline
from worksphere_processor.streaming import export_report_files, process_task_activity_stream

SAMPLE_CSV = (
    Path(__file__).resolve().parent.parent
    / "worksphere_processor"
    / "datasets"
    / "v1"
    / "sample_task_activity.csv"
)


def test_streaming_processor_scopes_tenant_and_skips_malformed_rows(tmp_path: Path) -> None:
    report = process_task_activity_stream(
        SAMPLE_CSV,
        organization_id="org-acme",
        reference_date=datetime(2026, 12, 14, tzinfo=timezone.utc),
    )
    # 5 Acme rows, 1 Nova row excluded, 1 malformed row counted
    assert report.processed_rows == 5
    assert report.malformed_rows == 1
    assert report.completed_tasks == 1
    assert report.overdue_tasks == 2
    assert set(report.overdue_task_ids) == {"TSK-402", "TSK-403"}
    assert report.avg_cycle_hours == 14.5

    json_out = tmp_path / "report.json"
    csv_out = tmp_path / "report.csv"
    export_report_files(report, json_out, csv_out)
    assert json_out.exists()
    assert csv_out.exists()


def test_streaming_benchmark_runs_cleanly() -> None:
    metrics = run_streaming_benchmark(row_count=2000)
    assert metrics["total_csv_rows"] == 2000
    assert metrics["tenant_processed_rows"] == 1000
    assert metrics["peak_memory_kb"] < 10240


def test_knowledge_pipeline_dedup_retries_and_checkpoint_resume(tmp_path: Path) -> None:
    checkpoint = tmp_path / "checkpoint.json"
    attempts = {"count": 0}

    def flaky_embed(_chunks: list[str]) -> None:
        attempts["count"] += 1
        if attempts["count"] == 1:
            raise RuntimeError("Simulated throttling 429")

    raw_docs = [
        {"doc_id": "D-1", "organization_id": "org-acme", "title": "RBAC Policy", "body": "Enforce tenant isolation across APIs."},
        {"doc_id": "D-1", "organization_id": "org-acme", "title": "RBAC Policy", "body": "Enforce tenant isolation across APIs."},
        {"doc_id": "D-bad", "organization_id": "org-acme", "title": "Empty", "body": "   "},
    ]

    chunks, summary = run_knowledge_pipeline(
        raw_docs, checkpoint_path=checkpoint, embed_batch_hook=flaky_embed, max_retries=2
    )
    assert summary.retried_batches == 1
    assert summary.deduplicated_docs == 1
    assert summary.skipped_invalid == 1
    assert summary.chunks_emitted == 1
    assert len(chunks) == 1

    # Re-running with same checkpoint resumes idempotently and skips already-processed hashes
    chunks2, summary2 = run_knowledge_pipeline(raw_docs, checkpoint_path=checkpoint)
    assert summary2.deduplicated_docs == 2
    assert summary2.chunks_emitted == 0
    assert len(chunks2) == 0


def test_fastapi_analytics_auth_health_and_grounded_qa() -> None:
    client = TestClient(app)

    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 200

    # Missing service token -> 401
    unauth = client.post("/api/v1/analytics/summary", json={"organization_id": "org-acme"})
    assert unauth.status_code == 401

    res = client.post(
        "/api/v1/analytics/summary",
        headers={"X-Service-Token": SERVICE_TOKEN},
        json={
            "organization_id": "org-acme",
            "projects": [{"id": "PRJ-101", "name": "Cloud Migration", "status": "at_risk", "progress": 60}],
            "tasks": [
                {"id": "T1", "status": "done", "assignee_name": "Liam", "created_at": "2026-12-01T00:00:00Z", "updated_at": "2026-12-02T00:00:00Z"},
                {"id": "T2", "status": "todo", "assignee_name": "Priya", "due_date": "2026-12-05"},
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["total_tasks"] == 2
    assert body["completed_tasks"] == 1
    assert body["overdue_tasks"] == 1
    assert body["avg_cycle_hours"] == 24.0

    # Grounded QA excludes documents belonging to another tenant
    qa = client.post(
        "/api/v1/ai/grounded-qa",
        headers={"X-Service-Token": SERVICE_TOKEN},
        json={
            "organization_id": "org-acme",
            "role": "project_manager",
            "query": "cloud migration",
            "documents": [
                {"id": "PRJ-101", "organization_id": "org-acme", "title": "Cloud Migration", "content": "Multi-region cloud migration"},
                {"id": "PRJ-201", "organization_id": "org-nova", "title": "Nova Secret", "content": "Cloud migration Nova private"},
            ],
        },
    )
    assert qa.status_code == 200
    qa_data = qa.json()
    assert qa_data["is_verified_fact"] is False
    assert [e["id"] for e in qa_data["evidence"]] == ["PRJ-101"]


def test_fastapi_bounded_agentic_workflow_approval_and_idempotency() -> None:
    client = TestClient(app)

    # Step 1: Without human approval -> pauses at await_human_approval
    pause_res = client.post(
        "/api/v1/ai/agentic-workflow",
        headers={"X-Service-Token": SERVICE_TOKEN},
        json={
            "workflow_run_id": "run-001",
            "organization_id": "org-acme",
            "actor_role": "project_manager",
            "goal": "Create backup verification task",
            "idempotency_key": "wf-idem-100",
            "human_approved": False,
        },
    )
    assert pause_res.status_code == 200
    assert pause_res.json()["state"] == "await_human_approval"
    assert pause_res.json()["requires_human_approval"] is True

    # Step 2: Approved by Project Manager -> completes
    exec_res = client.post(
        "/api/v1/ai/agentic-workflow",
        headers={"X-Service-Token": SERVICE_TOKEN},
        json={
            "workflow_run_id": "run-001",
            "organization_id": "org-acme",
            "actor_role": "project_manager",
            "goal": "Create backup verification task",
            "idempotency_key": "wf-idem-100",
            "human_approved": True,
            "approved_by": "Priya Nair",
        },
    )
    assert exec_res.status_code == 200
    assert exec_res.json()["state"] == "completed"
    assert exec_res.json()["deduplicated"] is False

    # Step 3: Retry with same idempotency_key -> deduplicates
    retry_res = client.post(
        "/api/v1/ai/agentic-workflow",
        headers={"X-Service-Token": SERVICE_TOKEN},
        json={
            "workflow_run_id": "run-001",
            "organization_id": "org-acme",
            "actor_role": "project_manager",
            "goal": "Create backup verification task",
            "idempotency_key": "wf-idem-100",
            "human_approved": True,
        },
    )
    assert retry_res.status_code == 200
    assert retry_res.json()["deduplicated"] is True
