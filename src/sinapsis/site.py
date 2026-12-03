"""Datos de la pagina publica: estado de fuentes, licencias e historial de cambios.

Solo exporta metadatos del catalogo y resultados del smoke test. Nunca incluye
valores de las series de terceros: la pagina publica muestra la verificacion,
no redistribuye datos.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from .config import Paths
from . import prerender
from .evidence import load_runs, utc_now
from .registry import load_and_validate
from .report import (
    AUTH_LABEL,
    COMMERCIAL_LABEL,
    REDISTRIBUTION_LABEL,
    SCOPE_LABEL,
    SCOPE_ORDER,
    STATUS_LABEL,
    STATUS_ORDER,
)

SCHEMA_VERSION = 1

# Lo que alcanza la prueba automatica: una pagina que carga no es una API que funciona.
PROBE_TARGET_LABEL = {
    "datos": "la API de datos (consulta real, sin clave)",
    "descriptor": "la descripción del servicio (WSDL), sin clave",
    "credenciales": "la API sin credenciales: confirma que responde, no que procese operaciones",
    "portal": "la página del portal, no la API",
}

# Ventana de disponibilidad publicada: la rama radar-datos guarda 14 dias de corridas.
AVAILABILITY_WINDOW = timedelta(days=14)

# Un chequeo con mas antiguedad que esto ya no dice nada del estado actual de la fuente.
STALE_AFTER = timedelta(hours=36)

# Estado publicado por fuente. Rojo ("caido") solo con dos fallas seguidas: una sola
# falla queda "sin_confirmar". Asi no acusamos a un proveedor por un corte puntual.
STATES = (
    "operativo",            # respondio lo esperado
    "senal_debil",          # respondio, pero la prueba solo llega a la capa de entrada
    "degradado",            # respondio, pero el proveedor informa una caida parcial o lentitud
    "mantenimiento",        # el proveedor informa mantenimiento
    "caida_oficial",        # el proveedor informa una caida mayor
    "bloqueado",            # respondio una pagina HTML de bloqueo (WAF/anti-bot), no su API
    "sin_confirmar",        # fallo una vez; falta una segunda corrida para confirmarlo
    "caido",                # fallo en dos corridas seguidas
    "sin_datos_recientes",  # el ultimo chequeo es demasiado viejo
    "sin_prueba",           # la fuente no tiene prueba automatica o nunca se probo
)
OFFICIAL_RANK = {
    "operational": 0,
    "not_found": 0,
    "degraded_performance": 1,
    "partial_outage": 2,
    "under_maintenance": 3,
    "major_outage": 4,
}


def _smoke_runs(paths: Paths) -> list[dict[str, Any]]:
    return [run for run in load_runs(paths) if run.get("kind") == "smoke"]


def _check(record: dict[str, Any], checked_at: str | None) -> dict[str, Any]:
    return {
        "at": checked_at,
        "ok": bool(record.get("ok")),
        "http": record.get("status"),
        "elapsed_ms": record.get("elapsed_ms"),
        "error": record.get("error") or "",
        "provider_status": record.get("provider_status"),
    }


def _parse(at: str | None) -> datetime | None:
    try:
        return datetime.fromisoformat(at) if at else None
    except ValueError:
        return None


Sequence = list[tuple[str, dict[str, Any]]]


def _sequences(runs: list[dict[str, Any]], known: dict[str, str]) -> dict[str, Sequence]:
    """Chequeos de cada fuente en orden, solo con la URL de prueba vigente.

    Si cambio la URL de la prueba, la diferencia la explica nuestro probe y no la fuente:
    lo anterior a ese cambio no cuenta para el estado ni para el historial.
    """

    sequences: dict[str, Sequence] = {}
    for run in runs:
        at = run.get("started_at")
        for record in run.get("records", []):
            source_id = record.get("source_id")
            if source_id not in known:
                continue  # fuentes retiradas del catalogo no se publican
            seq = sequences.setdefault(source_id, [])
            url = record.get("url")
            if seq and url and seq[-1][1].get("url") and seq[-1][1]["url"] != url:
                seq.clear()
            seq.append((at, record))
    return sequences


def _official_worst(record: dict[str, Any]) -> str | None:
    status = record.get("provider_status") or {}
    states = [c.get("status") for c in status.get("components") or [] if c.get("status") in OFFICIAL_RANK]
    return max(states, key=OFFICIAL_RANK.get) if states else None


def _looks_blocked(record: dict[str, Any]) -> bool:
    """Una pagina HTML de bloqueo (WAF, anti-bot) en lugar de la respuesta de la API."""
    if record.get("ok") or record.get("status") not in (403, 429, 503):
        return False
    if record.get("status") in (record.get("expected") or []):
        return False
    return "html" in (record.get("content_type") or "")


def _state(source: dict[str, Any], seq: Sequence, now: datetime) -> str:
    if not source.get("probe") or not seq:
        return "sin_prueba"
    at, last = seq[-1]
    moment = _parse(at)
    if moment is None or now - moment > STALE_AFTER:
        return "sin_datos_recientes"
    official = _official_worst(last)
    if official == "under_maintenance":
        return "mantenimiento"
    if official == "major_outage":
        return "caida_oficial"
    if last.get("ok"):
        if official in ("partial_outage", "degraded_performance"):
            return "degradado"
        if (source.get("probe") or {}).get("weak"):
            return "senal_debil"
        return "operativo"
    if _looks_blocked(last):
        return "bloqueado"
    if len(seq) >= 2 and not seq[-2][1].get("ok"):
        return "caido"
    return "sin_confirmar"


def _history(sequences: dict[str, Sequence], known: dict[str, str]) -> list[dict[str, Any]]:
    """Cambios confirmados.

    Una caida cuenta desde la primera de dos fallas seguidas (con `confirmed_at` en la
    segunda); la recuperacion, desde la primera respuesta buena despues de una caida
    confirmada. Una falla aislada entre dos respuestas buenas no es un cambio.
    """

    changes: list[dict[str, Any]] = []
    for source_id, seq in sequences.items():
        down = False
        last_ok: dict[str, Any] | None = None
        for index, (at, record) in enumerate(seq):
            current = {"ok": bool(record.get("ok")), "http": record.get("status")}
            if current["ok"]:
                if down:
                    changes.append({
                        "at": at,
                        "source_id": source_id,
                        "name": known[source_id],
                        "from": {"ok": False, "http": seq[index - 1][1].get("status")},
                        "to": current,
                    })
                down = False
                last_ok = current
                continue
            confirmed = index >= 1 and not seq[index - 1][1].get("ok")
            if not down and confirmed and last_ok is not None:
                first_at, first = seq[index - 1]
                changes.append({
                    "at": first_at,
                    "confirmed_at": at,
                    "source_id": source_id,
                    "name": known[source_id],
                    "from": last_ok,
                    "to": {"ok": False, "http": first.get("status")},
                })
                down = True
    changes.sort(key=lambda change: change["at"] or "", reverse=True)
    return changes


def _availability(seq: Sequence, now: datetime) -> dict[str, Any] | None:
    """Share of checks in the last 14 days where the source answered as expected.

    It counts our checks (one per hour when the radar runs), not real uptime: a gap in
    our runs is not downtime, and an outage shorter than an hour may go unseen."""

    since = now - AVAILABILITY_WINDOW
    window = [record for at, record in seq if (_parse(at) or since) > since]
    if not window:
        return None
    ok = sum(1 for record in window if record.get("ok"))
    return {
        "days": AVAILABILITY_WINDOW.days,
        "checks": len(window),
        "ok": ok,
        "pct": round(100 * ok / len(window), 1),
    }


def build_site_data(paths: Paths | None = None, *, generated_at: datetime | None = None) -> dict[str, Any]:
    paths = paths or Paths.default()
    sources, indicators = load_and_validate(paths)
    runs = _smoke_runs(paths)

    now = generated_at or utc_now()
    known = {source["id"]: source["name"] for source in sources}
    sequences = _sequences(runs, known)
    latest = {source_id: _check(seq[-1][1], seq[-1][0]) for source_id, seq in sequences.items() if seq}
    feeds: dict[str, int] = {}
    for indicator in indicators:
        feeds[indicator["source"]] = feeds.get(indicator["source"], 0) + 1
    items: list[dict[str, Any]] = []
    for source in sources:
        license_ = source.get("license") or {}
        items.append({
            "id": source["id"],
            "name": source["name"],
            "scope": source.get("scope"),
            "scope_label": SCOPE_LABEL.get(source.get("scope"), source.get("scope")),
            "category": source.get("category"),
            "status": source.get("status"),
            "status_label": STATUS_LABEL.get(source.get("status"), source.get("status")),
            "auth": source.get("auth"),
            "auth_label": AUTH_LABEL.get(source.get("auth"), source.get("auth")),
            "formats": source.get("formats") or [],
            "url": source.get("docs_url") or source.get("base_url"),
            "verified_on": source.get("verified_on"),
            "limits": source.get("limits") or "NE",
            "notes": source.get("notes") or "",
            "license": {
                "name": license_.get("name") or "NE",
                "commercial_use": COMMERCIAL_LABEL.get(license_.get("commercial_use"), "NE"),
                "redistribution": REDISTRIBUTION_LABEL.get(license_.get("redistribution"), "NE"),
                "attribution_required": license_.get("attribution_required"),
                "url": license_.get("url"),
            },
            "indicators": feeds.get(source["id"], 0),  # catalogue indicators fed by this source
            "monitored": bool(source.get("probe")),
            "probe_target": (source.get("probe") or {}).get("target"),
            "probe_target_label": PROBE_TARGET_LABEL.get((source.get("probe") or {}).get("target")),
            "status_page": (source.get("status_page") or {}).get("url"),
            "last_check": latest.get(source["id"]),
            "state": _state(source, sequences.get(source["id"], []), now),
            "availability": _availability(sequences.get(source["id"], []), now),
        })

    items.sort(key=lambda item: (
        SCOPE_ORDER.index(item["scope"]) if item["scope"] in SCOPE_ORDER else len(SCOPE_ORDER),
        STATUS_ORDER.index(item["status"]) if item["status"] in STATUS_ORDER else len(STATUS_ORDER),
        item["name"],
    ))

    monitored = [item for item in items if item["monitored"] and item["last_check"]]
    fresh = [item for item in monitored if item["state"] != "sin_datos_recientes"]
    check_times = sorted(item["last_check"]["at"] for item in monitored if item["last_check"]["at"])
    states: dict[str, int] = {}
    for item in items:
        states[item["state"]] = states.get(item["state"], 0) + 1
    summary = {
        "sources": len(items),
        "verified": sum(1 for item in items if item["status"] == "verified"),
        "no_key": sum(1 for item in items if item["auth"] == "none"),
        "monitored": len(monitored),
        "responding": sum(1 for item in fresh if item["last_check"]["ok"]),
        "fresh": len(fresh),
        "indicators": len(indicators),
        # Chequeo mas reciente y mas antiguo entre las fuentes probadas: una corrida parcial
        # (solo algunas fuentes) no hace parecer reciente a todo el catalogo.
        "last_check_at": check_times[-1] if check_times else None,
        "oldest_check_at": check_times[0] if check_times else None,
        "states": states,
    }

    return {
        "schema": SCHEMA_VERSION,
        "generated_at": now.isoformat(timespec="seconds"),
        "cutoff": "2026-11-10",
        "summary": summary,
        "scopes": [{"id": scope, "label": SCOPE_LABEL[scope]} for scope in SCOPE_ORDER],
        "sources": items,
        "changes": _history(sequences, known)[:30],
    }


class StaleDataError(RuntimeError):
    """Los datos no son lo bastante recientes para publicarlos."""

    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems))
        self.problems = problems


def freshness_problems(
    data: dict[str, Any],
    *,
    max_age: timedelta,
    min_fresh_ratio: float = 0.8,
) -> list[str]:
    """Motivos para no publicar: sin corridas, ultima corrida vieja o poca cobertura reciente."""

    now = _parse(data.get("generated_at"))
    monitored = [s for s in data["sources"] if s["monitored"]]
    checked = [s for s in monitored if s["last_check"] and _parse(s["last_check"]["at"])]
    if not checked:
        return ["no hay ningun chequeo registrado"]
    problems: list[str] = []
    newest = max(_parse(s["last_check"]["at"]) for s in checked)
    if now and now - newest > max_age:
        hours = (now - newest).total_seconds() / 3600
        problems.append(f"el chequeo mas reciente tiene {hours:.1f} h (maximo {max_age.total_seconds() / 3600:.0f} h)")
    recent = [s for s in checked if now and now - _parse(s["last_check"]["at"]) <= max_age]
    ratio = len(recent) / len(monitored) if monitored else 0
    if ratio < min_fresh_ratio:
        problems.append(
            f"solo {len(recent)} de {len(monitored)} fuentes probadas tienen un chequeo de las ultimas "
            f"{max_age.total_seconds() / 3600:.0f} h (minimo {min_fresh_ratio:.0%})"
        )
    return problems


def write_site_data(
    paths: Paths | None = None,
    target: Path | None = None,
    *,
    max_age: timedelta | None = None,
    min_fresh_ratio: float = 0.8,
) -> Path:
    """Escribe status.json. Con max_age, se niega a escribir datos viejos o parciales:
    mejor dejar publicado lo anterior (que muestra su propia fecha) que una portada
    con fecha de hoy y chequeos de hace dias."""

    paths = paths or Paths.default()
    target = target or paths.root / "site" / "public" / "data" / "status.json"
    data = build_site_data(paths)
    if max_age is not None:
        problems = freshness_problems(data, max_age=max_age, min_fresh_ratio=min_fresh_ratio)
        if problems:
            raise StaleDataError(problems)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    # Same snapshot as static HTML in the home page, for crawlers that do not run JavaScript.
    prerender.inject(target.parent.parent / "index.html", data)
    return target
