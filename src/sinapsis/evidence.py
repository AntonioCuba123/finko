"""Evidencia reproducible: cuerpos, hashes, corridas e indice."""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

from .config import MAX_EVIDENCE_BODY, Paths


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def run_id(moment: datetime | None = None) -> str:
    return (moment or utc_now()).strftime("%Y%m%dT%H%M%SZ")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def md5_hex(data: bytes) -> str:
    return hashlib.md5(data).hexdigest()


def safe_name(text: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", text).strip("-")
    return cleaned or "evidencia"


def save_body(
    paths: Paths,
    run: str,
    name: str,
    content: bytes,
    *,
    suffix: str = ".bin",
    max_bytes: int = MAX_EVIDENCE_BODY,
) -> dict[str, Any]:
    """Guarda un recorte del cuerpo y devuelve sus metadatos de integridad."""

    paths.bodies.mkdir(parents=True, exist_ok=True)
    truncated = len(content) > max_bytes
    payload = content[:max_bytes]
    filename = f"{run}-{safe_name(name)}{suffix}"
    target = paths.bodies / filename
    target.write_bytes(payload)
    return {
        "file": f"evidence/bodies/{filename}",
        "bytes": len(content),
        "saved_bytes": len(payload),
        "truncated": truncated,
        "sha256": sha256_hex(content),
    }


def save_run(
    paths: Paths,
    *,
    kind: str,
    records: Iterable[dict[str, Any]],
    summary: dict[str, Any] | None = None,
    run: str | None = None,
    started_at: datetime | None = None,
) -> Path:
    """Escribe una corrida en evidence/runs y devuelve su ruta."""

    paths.runs.mkdir(parents=True, exist_ok=True)
    identifier = run or run_id()
    body = {
        "run_id": identifier,
        "kind": kind,
        "started_at": (started_at or utc_now()).isoformat(timespec="seconds"),
        "summary": summary or {},
        "records": list(records),
    }
    target = paths.runs / f"{identifier}-{kind}.json"
    target.write_text(json.dumps(body, ensure_ascii=False, indent=2), encoding="utf-8")
    return target


def load_runs(paths: Paths) -> list[dict[str, Any]]:
    runs: list[dict[str, Any]] = []
    if not paths.runs.exists():
        return runs
    for path in sorted(paths.runs.glob("*.json")):
        try:
            runs.append(json.loads(path.read_text(encoding="utf-8")))
        except (json.JSONDecodeError, OSError):
            continue
    return runs


def latest_smoke(paths: Paths) -> dict[str, dict[str, Any]]:
    """Ultimo resultado de smoke por fuente (las corridas se guardan en orden)."""

    latest: dict[str, dict[str, Any]] = {}
    for run in load_runs(paths):
        if run.get("kind") != "smoke":
            continue
        for record in run.get("records", []):
            source_id = record.get("source_id")
            if source_id:
                latest[source_id] = record
    return latest


def latest_fetch(paths: Paths) -> dict[str, dict[str, Any]]:
    latest: dict[str, dict[str, Any]] = {}
    for run in load_runs(paths):
        if run.get("kind") != "fetch":
            continue
        for record in run.get("records", []):
            indicator_id = record.get("indicator_id")
            if indicator_id:
                latest[indicator_id] = record
    return latest


def rebuild_index(paths: Paths) -> Path:
    """Regenera evidence/INDEX.md a partir de las corridas guardadas."""

    paths.evidence.mkdir(parents=True, exist_ok=True)
    runs = sorted(load_runs(paths), key=lambda r: str(r.get("started_at", "")), reverse=True)

    lines = [
        "# Indice de evidencia",
        "",
        "Generado por `python run.py report`. Cada fila corresponde a una corrida",
        "guardada en `evidence/runs/`; los cuerpos recortados viven en `evidence/bodies/`.",
        "El hash SHA-256 se calcula sobre el cuerpo completo, aunque solo se conserve un recorte.",
        "",
    ]

    if not runs:
        lines.append("_Sin corridas registradas todavia._")
    else:
        lines += [
            "| Corrida | Tipo | Registros | OK | Fallos | Drift | Archivo |",
            "| --- | --- | ---: | ---: | ---: | ---: | --- |",
        ]
        for run in runs:
            summary = run.get("summary", {})
            records = run.get("records", [])
            lines.append(
                "| {run} | {kind} | {total} | {ok} | {failed} | {drift} | `evidence/runs/{run}-{kind}.json` |".format(
                    run=run.get("run_id", "?"),
                    kind=run.get("kind", "?"),
                    total=summary.get("total", len(records)),
                    ok=summary.get("ok", ""),
                    failed=summary.get("failed", ""),
                    drift=summary.get("drift", ""),
                )
            )
        latest = latest_smoke(paths)
        if latest:
            lines += [
                "",
                "## Ultimo estado por fuente",
                "",
                "| Fuente | HTTP | Estado | ms | SHA-256 |",
                "| --- | ---: | --- | ---: | --- |",
            ]
            for source_id in sorted(latest):
                record = latest[source_id]
                lines.append(
                    "| {sid} | {http} | {ok} | {ms} | `{sha}` |".format(
                        sid=source_id,
                        http=record.get("status", "?"),
                        ok="OK" if record.get("ok") else "FALLO",
                        ms="—" if record.get("elapsed_ms") is None else record["elapsed_ms"],
                        sha=str(record.get("sha256", ""))[:12],
                    )
                )
            lines += [
                "",
                "Un `400` en FRED o Banxico es el codigo esperado al consultar sin clave:",
                "documenta el requisito de acceso, no una consulta de datos verificada.",
            ]

    target = paths.evidence / "INDEX.md"
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return target
