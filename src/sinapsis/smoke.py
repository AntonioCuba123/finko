"""Chequeo de disponibilidad (smoke test) del catalogo de fuentes."""

from __future__ import annotations

import os
import time
from dataclasses import asdict, dataclass, field
from typing import Any, Callable, Iterable

from .client import Client, HttpError
from .config import Paths
from .evidence import rebuild_index, run_id, save_body, save_run, sha256_hex

SUFFIX_BY_TYPE = {
    "application/json": ".json",
    "text/csv": ".csv",
    "application/xml": ".xml",
    "text/xml": ".xml",
}


@dataclass
class ProbeOutcome:
    source_id: str
    name: str
    scope: str
    url: str
    expected: list[int] = field(default_factory=list)
    status: int = 0
    ok: bool = False
    drift: bool = False
    critical_drift: bool = False
    severity: str = "warn"
    elapsed_ms: int | None = None  # None si no hubo respuesta: un 0 ensuciaria la latencia
    bytes: int = 0
    content_type: str = ""
    sha256: str = ""
    error: str = ""
    body_file: str = ""
    provider_status: dict[str, Any] | None = None
    attempts: int = 0


# Atlassian Statuspage component states, as the provider publishes them.
STATUSPAGE_STATES = {
    "operational",
    "degraded_performance",
    "partial_outage",
    "major_outage",
    "under_maintenance",
}


def provider_status(status_page: dict[str, Any], client: Client) -> dict[str, Any]:
    """Read the provider's own status page (Statuspage summary.json).

    This is what the provider confirms, kept apart from what our probe observed.
    """

    wanted = list(status_page.get("components") or [])
    result: dict[str, Any] = {"url": status_page["url"], "components": [], "error": ""}
    try:
        response = client.get(status_page["url"])
        data = response.json() if response.status == 200 else None
    except (HttpError, ValueError) as exc:
        result["error"] = str(exc)
        return result
    if not isinstance(data, dict) or not isinstance(data.get("components"), list):
        result["error"] = f"HTTP {response.status}: respuesta sin componentes"
        return result

    by_name = {item.get("name"): item for item in data["components"] if isinstance(item, dict)}
    for name in wanted:
        item = by_name.get(name)
        state = item.get("status") if item else None
        result["components"].append({
            "name": name,
            "status": state if state in STATUSPAGE_STATES else "not_found",
        })
    result["page_url"] = (data.get("page") or {}).get("url") or ""
    return result


def _suffix(content_type: str) -> str:
    for key, suffix in SUFFIX_BY_TYPE.items():
        if key in content_type:
            return suffix
    if "html" in content_type:
        return ".html"
    return ".bin"


def retry_delay() -> float:
    """Pausa antes de repetir una prueba que fallo (segundos)."""
    return float(os.getenv("SINAPSIS_PROBE_RETRY_DELAY", "10"))


def _attempt(
    source: dict[str, Any],
    probe: dict[str, Any],
    client: Client,
    outcome: ProbeOutcome,
) -> Any:
    """Una consulta a la fuente. Rellena outcome y devuelve la respuesta (o None si no hubo)."""

    outcome.status, outcome.elapsed_ms, outcome.bytes = 0, None, 0
    outcome.content_type, outcome.sha256, outcome.error, outcome.ok = "", "", "", False
    try:
        response = client.request(
            str(probe.get("method", "GET")).upper(),
            probe["url"],
            json_body=probe.get("json"),
        )
    except HttpError as exc:
        outcome.error = str(exc)
        return None

    outcome.status = response.status
    outcome.elapsed_ms = response.elapsed_ms
    outcome.bytes = len(response.body)
    outcome.content_type = response.headers.get("Content-Type", "")
    outcome.sha256 = sha256_hex(response.body)

    contains = probe.get("contains")
    body_ok = contains is None or contains in response.text
    outcome.ok = response.status in outcome.expected and body_ok
    if not outcome.ok and contains is not None and response.status in outcome.expected:
        outcome.error = f"cuerpo sin el texto esperado: {contains!r}"
    elif not outcome.ok:
        outcome.error = f"HTTP {response.status}, se esperaba {outcome.expected}"
    return response


def probe_source(
    source: dict[str, Any],
    client: Client,
    paths: Paths,
    *,
    identifier: str,
    save_evidence: bool = True,
    attempts: int = 2,
    sleep: Callable[[float], None] = time.sleep,
) -> ProbeOutcome:
    """Prueba una fuente. Si falla, espera y reintenta una vez antes de dar el resultado:
    una sola respuesta mala (un corte de red, un bloqueo puntual) no debe pintar en rojo
    a una fuente o a un proveedor con nombre propio."""

    probe = source.get("probe") or {}
    severity = probe.get("severity", "warn")
    expected = [int(code) for code in probe.get("expect", [200])]
    outcome = ProbeOutcome(
        source_id=source["id"],
        name=source.get("name", source["id"]),
        scope=source.get("scope", ""),
        url=probe.get("url", ""),
        expected=expected,
        severity=severity,
    )

    if source.get("status_page"):
        outcome.provider_status = provider_status(source["status_page"], client)

    response = None
    for number in range(1, max(1, attempts) + 1):
        if number > 1:
            sleep(retry_delay())
        outcome.attempts = number
        response = _attempt(source, probe, client, outcome)
        if outcome.ok:
            break

    outcome.drift = source.get("status") == "verified" and not outcome.ok
    outcome.critical_drift = outcome.drift and severity == "critical"

    if save_evidence and response is not None:
        meta = save_body(
            paths,
            identifier,
            f"{source['id']}-smoke",
            response.body,
            suffix=_suffix(outcome.content_type),
        )
        outcome.body_file = meta["file"]

    return outcome


def run_smoke(
    sources: Iterable[dict[str, Any]],
    client: Client,
    paths: Paths,
    *,
    save_evidence: bool = True,
    only: Iterable[str] | None = None,
) -> tuple[list[ProbeOutcome], dict[str, Any], str]:
    selected = set(only or [])
    identifier = run_id()
    outcomes: list[ProbeOutcome] = []

    for source in sources:
        if selected and source["id"] not in selected:
            continue
        if not source.get("probe"):
            continue
        outcomes.append(
            probe_source(
                source,
                client,
                paths,
                identifier=identifier,
                save_evidence=save_evidence,
            )
        )

    summary = {
        "total": len(outcomes),
        "ok": sum(1 for item in outcomes if item.ok),
        "failed": sum(1 for item in outcomes if not item.ok),
        "drift": sum(1 for item in outcomes if item.drift),
        "critical_drift": sum(1 for item in outcomes if item.critical_drift),
    }

    save_run(
        paths,
        kind="smoke",
        records=[asdict(item) for item in outcomes],
        summary=summary,
        run=identifier,
    )
    rebuild_index(paths)
    return outcomes, summary, identifier
