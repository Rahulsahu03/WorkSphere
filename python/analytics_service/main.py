from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, status
from pydantic import BaseModel, Field

from worksphere_processor.knowledge_pipeline import deterministic_embedding

logger = logging.getLogger("worksphere.analytics")
logging.basicConfig(level=logging.INFO, format="%(message)s")

SERVICE_TOKEN = os.getenv(
    "SERVICE_SHARED_SECRET",
    "dev-internal-service-token-change-in-production",
)
MAX_CONCURRENCY = int(os.getenv("ANALYTICS_MAX_CONCURRENCY", "8"))
_SEMAPHORE = asyncio.Semaphore(MAX_CONCURRENCY)

# In-memory checkpoint & idempotency store for bounded agentic workflow
_AGENT_CHECKPOINTS: Dict[str, Dict[str, Any]] = {}


def verify_service_token(x_service_token: Optional[str] = Header(default=None)) -> str:
    if not x_service_token or x_service_token != SERVICE_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Service-Token header.",
        )
    return x_service_token


class ProjectItem(BaseModel):
    id: str
    code: Optional[str] = None
    name: str
    status: str
    progress: int = Field(ge=0, le=100, default=0)


class TaskInput(BaseModel):
    id: str
    project_id: Optional[str] = None
    status: str
    priority: str = "medium"
    assignee_name: str = "Unassigned"
    due_date: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class AnalyticsSummaryRequest(BaseModel):
    organization_id: str = Field(min_length=2)
    projects: List[ProjectItem] = Field(default_factory=list)
    tasks: List[TaskInput] = Field(default_factory=list)


class GroundedQaRequest(BaseModel):
    organization_id: str = Field(min_length=2)
    role: str
    query: str = Field(min_length=2, max_length=1000)
    documents: List[Dict[str, str]] = Field(default_factory=list)
    simulate_provider_outage: bool = False


class AgentWorkflowRequest(BaseModel):
    workflow_run_id: str = Field(min_length=3)
    organization_id: str = Field(min_length=2)
    actor_role: str
    goal: str = Field(min_length=3, max_length=500)
    idempotency_key: str = Field(min_length=3)
    human_approved: bool = False
    approved_by: Optional[str] = None
    max_iterations: int = Field(ge=1, le=5, default=4)


app = FastAPI(
    title="WorkSphere Analytics & AI Service",
    version="1.0.0",
    description="Independently deployable FastAPI service for project health, workload, cycle-time analytics, grounded retrieval, and bounded agentic workflows.",
)


@app.get("/health")
async def health() -> Dict[str, str]:
    return {
        "status": "ok",
        "service": "worksphere-analytics-service",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/ready")
async def ready() -> Dict[str, Any]:
    return {
        "status": "ready",
        "max_concurrency": MAX_CONCURRENCY,
        "available_slots": _SEMAPHORE._value,  # noqa: SLF001
    }


@app.post("/api/v1/analytics/summary", dependencies=[Depends(verify_service_token)])
async def compute_analytics_summary(payload: AnalyticsSummaryRequest) -> Dict[str, Any]:
    t0 = time.perf_counter()
    async with _SEMAPHORE:
        total_tasks = len(payload.tasks)
        completed_tasks = sum(1 for t in payload.tasks if t.status == "done")
        in_progress = sum(1 for t in payload.tasks if t.status in ("in_progress", "in_review"))
        at_risk_projects = sum(1 for p in payload.projects if p.status == "at_risk")

        today = datetime.now(timezone.utc).date()
        overdue_count = 0
        workload: Dict[str, Dict[str, int]] = {}
        cycle_hours: List[float] = []

        for task in payload.tasks:
            acc = workload.setdefault(
                task.assignee_name, {"assigned": 0, "done": 0, "active": 0}
            )
            acc["assigned"] += 1
            if task.status == "done":
                acc["done"] += 1
                if task.created_at and task.updated_at:
                    try:
                        c_dt = datetime.fromisoformat(task.created_at.replace("Z", "+00:00"))
                        u_dt = datetime.fromisoformat(task.updated_at.replace("Z", "+00:00"))
                        diff_h = max(0.0, (u_dt - c_dt).total_seconds() / 3600.0)
                        cycle_hours.append(diff_h)
                    except ValueError:
                        pass
            else:
                acc["active"] += 1
                if task.due_date:
                    try:
                        due_d = datetime.fromisoformat(task.due_date).date()
                        if due_d < today:
                            overdue_count += 1
                    except ValueError:
                        pass

        completion_rate = round((completed_tasks / total_tasks) * 100, 1) if total_tasks else 0.0
        avg_cycle = round(sum(cycle_hours) / len(cycle_hours), 2) if cycle_hours else 0.0
        health_score = max(0, min(100, round(100 - at_risk_projects * 15 - overdue_count * 10)))

        latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        logger.info(
            json.dumps({
                "event": "analytics_computed",
                "organization_id": payload.organization_id,
                "latency_ms": latency_ms,
                "total_tasks": total_tasks,
            })
        )

        return {
            "organization_id": payload.organization_id,
            "total_projects": len(payload.projects),
            "at_risk_projects": at_risk_projects,
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "in_progress_tasks": in_progress,
            "overdue_tasks": overdue_count,
            "completion_rate": completion_rate,
            "avg_cycle_hours": avg_cycle,
            "project_health_score": health_score,
            "workload_by_assignee": workload,
        }


def _cosine(a: List[float], b: List[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a) ** 0.5
    nb = sum(y * y for y in b) ** 0.5
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


@app.post("/api/v1/ai/grounded-qa", dependencies=[Depends(verify_service_token)])
async def grounded_qa(payload: GroundedQaRequest) -> Dict[str, Any]:
    t0 = time.perf_counter()
    if payload.simulate_provider_outage:
        return {
            "status": "degraded_fallback",
            "organization_id": payload.organization_id,
            "answer": "Model provider unavailable; returning safe fallback notice without modifying workspace state.",
            "is_verified_fact": False,
            "confidence": 0.0,
            "evidence": [],
        }

    async with _SEMAPHORE:
        q_vec = deterministic_embedding(payload.query)
        scored = []
        for doc in payload.documents:
            # Strict tenant isolation filter inside retriever
            if doc.get("organization_id") != payload.organization_id:
                continue
            text = f"{doc.get('title', '')} {doc.get('content', '')}".strip()
            score = _cosine(q_vec, deterministic_embedding(text))
            scored.append({
                "id": doc.get("id", "unknown"),
                "title": doc.get("title", "Record"),
                "score": round(score, 4),
            })
        scored.sort(key=lambda x: x["score"], reverse=True)
        top = scored[:3]
        confidence = top[0]["score"] if top else 0.0

        logger.info(
            json.dumps({
                "event": "fastapi_grounded_qa",
                "organization_id": payload.organization_id,
                "role": payload.role,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
                "evidence_count": len(top),
            })
        )

        return {
            "status": "ok",
            "organization_id": payload.organization_id,
            "answer": (
                f"AI Suggestion (Confidence {confidence}): Based on {len(top)} authorized records in {payload.organization_id}, "
                f"top relevant items are {', '.join(item['title'] for item in top) or 'none'}."
            ),
            "is_verified_fact": False,
            "confidence": confidence,
            "evidence": top,
        }


@app.post("/api/v1/ai/agentic-workflow", dependencies=[Depends(verify_service_token)])
async def run_bounded_agent_workflow(payload: AgentWorkflowRequest) -> Dict[str, Any]:
    """
    Bounded stateful agentic workflow (Assessment 07 AI Extension):
    States: plan -> retrieve -> propose_action -> await_human_approval -> execute | escalated
    Enforces per-step permissions, bounded iteration, checkpoint state, and idempotency.
    """
    idem_cache_key = f"{payload.organization_id}:{payload.idempotency_key}"
    if idem_cache_key in _AGENT_CHECKPOINTS:
        existing = _AGENT_CHECKPOINTS[idem_cache_key]
        if existing["state"] == "completed":
            return {**existing, "deduplicated": True}

    transitions: List[Literal["plan", "retrieve", "propose_action", "await_human_approval", "completed", "escalated"]] = []
    state: Literal["plan", "retrieve", "propose_action", "await_human_approval", "completed", "escalated"] = "plan"
    transitions.append(state)

    # Step 1: Validate role permissions before consequential action
    if payload.actor_role not in ("organization_owner", "project_manager", "team_member"):
        state = "escalated"
        transitions.append(state)
        result = {
            "workflow_run_id": payload.workflow_run_id,
            "state": state,
            "transitions": transitions,
            "deduplicated": False,
            "reason": f"Role '{payload.actor_role}' is not authorized for task execution workflows.",
        }
        _AGENT_CHECKPOINTS[idem_cache_key] = result
        return result

    state = "retrieve"
    transitions.append(state)

    state = "propose_action"
    transitions.append(state)

    # Step 2: Human-in-the-loop gate for consequential write action
    if not payload.human_approved:
        state = "await_human_approval"
        transitions.append(state)
        checkpoint = {
            "workflow_run_id": payload.workflow_run_id,
            "state": state,
            "transitions": transitions,
            "deduplicated": False,
            "proposed_action": {
                "tool": "create_task_proposal",
                "organization_id": payload.organization_id,
                "goal": payload.goal,
            },
            "requires_human_approval": True,
        }
        _AGENT_CHECKPOINTS[idem_cache_key] = checkpoint
        return checkpoint

    if payload.actor_role == "team_member":
        state = "escalated"
        transitions.append(state)
        return {
            "workflow_run_id": payload.workflow_run_id,
            "state": state,
            "transitions": transitions,
            "deduplicated": False,
            "reason": "Consequential approval requires organization_owner or project_manager.",
        }

    state = "completed"
    transitions.append(state)
    completed = {
        "workflow_run_id": payload.workflow_run_id,
        "state": state,
        "transitions": transitions,
        "deduplicated": False,
        "approved_by": payload.approved_by or payload.actor_role,
        "executed_idempotency_key": payload.idempotency_key,
    }
    _AGENT_CHECKPOINTS[idem_cache_key] = completed
    return completed
