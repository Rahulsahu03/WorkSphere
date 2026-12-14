from __future__ import annotations

import hashlib
import json
import math
import re
import time
from pathlib import Path
from typing import Callable, Dict, List, Optional, Set

from pydantic import BaseModel, Field, ValidationError


class RawKnowledgeDocument(BaseModel):
    doc_id: str = Field(min_length=2)
    organization_id: str = Field(min_length=2)
    access_scope: str = Field(default="organization")
    title: str = Field(min_length=2)
    body: str = Field(min_length=1)


class ProcessedChunk(BaseModel):
    chunk_id: str
    doc_id: str
    organization_id: str
    access_scope: str
    content: str
    content_hash: str
    embedding_version: str = "v1-bow64"
    embedding: List[float]


class PipelineSummary(BaseModel):
    total_input_docs: int = 0
    deduplicated_docs: int = 0
    skipped_invalid: int = 0
    chunks_emitted: int = 0
    retried_batches: int = 0
    failed_batches: int = 0


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def deterministic_embedding(text: str, dim: int = 64) -> List[float]:
    vec = [0.0] * dim
    tokens = [t for t in re.sub(r"[^a-z0-9\s]", " ", text.lower()).split() if len(t) >= 2]
    for token in tokens:
        h = 2166136261
        for ch in token:
            h ^= ord(ch)
            h = (h * 16777619) & 0xFFFFFFFF
        vec[h % dim] += 1.0
    norm = math.sqrt(sum(v * v for v in vec))
    if norm == 0:
        return vec
    return [round(v / norm, 6) for v in vec]


def chunk_text(text: str, max_chars: int = 240, overlap: int = 40) -> List[str]:
    clean = normalize_text(text)
    if not clean:
        return []
    if len(clean) <= max_chars:
        return [clean]
    chunks: List[str] = []
    start = 0
    step = max(1, max_chars - overlap)
    while start < len(clean):
        chunks.append(clean[start : start + max_chars])
        start += step
    return chunks


def run_knowledge_pipeline(
    raw_items: List[Dict[str, object]],
    checkpoint_path: Optional[Path] = None,
    embed_batch_hook: Optional[Callable[[List[str]], None]] = None,
    max_retries: int = 2,
) -> tuple[List[ProcessedChunk], PipelineSummary]:
    """
    Resumable, idempotent AI knowledge preparation pipeline:
    - Validates typed records
    - Normalizes & deduplicates by SHA-256 content hash
    - Chunks text & generates deterministic embeddings
    - Supports checkpoint resume across partial failures / throttling retries
    """
    summary = PipelineSummary(total_input_docs=len(raw_items))
    processed_hashes: Set[str] = set()

    if checkpoint_path and checkpoint_path.exists():
        try:
            saved = json.loads(checkpoint_path.read_text(encoding="utf-8"))
            processed_hashes = set(saved.get("processed_hashes", []))
        except (OSError, ValueError):
            processed_hashes = set()

    output_chunks: List[ProcessedChunk] = []

    for item in raw_items:
        try:
            doc = RawKnowledgeDocument.model_validate(item)
        except ValidationError:
            summary.skipped_invalid += 1
            continue

        normalized_body = normalize_text(doc.body)
        if not normalized_body:
            summary.skipped_invalid += 1
            continue

        content_hash = hashlib.sha256(
            f"{doc.organization_id}:{doc.doc_id}:{normalized_body}".encode("utf-8")
        ).hexdigest()

        if content_hash in processed_hashes:
            summary.deduplicated_docs += 1
            continue

        text_chunks = chunk_text(f"{doc.title}. {normalized_body}")
        attempt = 0
        succeeded = False
        while attempt <= max_retries:
            try:
                if embed_batch_hook:
                    embed_batch_hook(text_chunks)
                succeeded = True
                break
            except RuntimeError:
                attempt += 1
                if attempt <= max_retries:
                    summary.retried_batches += 1
                    time.sleep(0.01 * attempt)

        if not succeeded:
            summary.failed_batches += 1
            continue

        for idx, chunk_str in enumerate(text_chunks):
            output_chunks.append(
                ProcessedChunk(
                    chunk_id=f"{doc.doc_id}-chk-{idx}",
                    doc_id=doc.doc_id,
                    organization_id=doc.organization_id,
                    access_scope=doc.access_scope,
                    content=chunk_str,
                    content_hash=content_hash,
                    embedding=deterministic_embedding(chunk_str),
                )
            )
            summary.chunks_emitted += 1

        processed_hashes.add(content_hash)
        if checkpoint_path:
            checkpoint_path.parent.mkdir(parents=True, exist_ok=True)
            checkpoint_path.write_text(
                json.dumps({"processed_hashes": sorted(processed_hashes)}, indent=2),
                encoding="utf-8",
            )

    return output_chunks, summary
