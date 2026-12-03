"""Carga y validacion del catalogo (fuentes e indicadores)."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Iterable

import yaml

from .config import Paths

SCOPES = {"peru", "pagos", "internacional", "banca_abierta"}
PROBE_METHODS = {"GET", "POST"}
# What the automatic check actually reaches, so a page that loads is never read as an API that works.
PROBE_TARGETS = {"datos", "descriptor", "credenciales", "portal"}
STATUSES = {
    "verified",
    "partial",
    "no_verificado",
    "blocked",
    "commercial_only",
    "regulatory_only",
}
AUTH_MODES = {"none", "api_key", "token", "account", "certificate", "agreement", "unknown"}
COMMERCIAL_USE = {
    "allowed",
    "allowed_with_attribution",
    "allowed_with_conditions",
    "restricted",
    "varies",
    "unknown",
}
REDISTRIBUTION = {"yes", "with_attribution", "conditional", "no", "varies", "unknown"}
SEVERITIES = {"critical", "warn", "info"}
EXTRACTORS = {
    "bcrp_json",
    "worldbank_json",
    "worldbank_pink_sheet",
    "sdmx_csv",
    "sdmx_json",
    "bcb_sgs_json",
    "coinbase_candles",
    "mef_datastore",
    "odata_json",
}
FREQUENCIES = {"diaria", "mensual", "trimestral", "anual", "irregular"}
FORMAT_PLACEHOLDERS = {"series", "resource_id", "start", "end", "start_year", "end_year"}
COMPUTED_PLACEHOLDERS = {"start", "end", "start_year", "end_year"}


class RegistryError(ValueError):
    """El catalogo no cumple el esquema minimo."""

    def __init__(self, issues: Iterable[str]) -> None:
        self.issues = list(issues)
        super().__init__("; ".join(self.issues))


def load_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        raise FileNotFoundError(f"No existe el catalogo: {path}")
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise RegistryError([f"{path.name}: la raiz debe ser un objeto YAML"])
    return data


def load_sources(paths: Paths | None = None) -> list[dict[str, Any]]:
    paths = paths or Paths.default()
    return list(load_yaml(paths.sources).get("sources") or [])


def load_indicators(paths: Paths | None = None) -> list[dict[str, Any]]:
    paths = paths or Paths.default()
    return list(load_yaml(paths.indicators).get("indicators") or [])


def load_catalog(paths: Paths | None = None) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    paths = paths or Paths.default()
    return load_sources(paths), load_indicators(paths)


def _require(data: dict[str, Any], keys: Iterable[str], label: str, issues: list[str]) -> None:
    for key in keys:
        if data.get(key) in (None, ""):
            issues.append(f"{label}: falta '{key}'")


def validate(sources: Iterable[dict[str, Any]], indicators: Iterable[dict[str, Any]]) -> list[str]:
    issues: list[str] = []
    source_ids: set[str] = set()

    for source in sources:
        label = f"fuente '{source.get('id', '?')}'"
        _require(source, ["id", "name", "scope", "status", "auth", "license"], label, issues)
        source_id = source.get("id")
        if source_id in source_ids:
            issues.append(f"{label}: id duplicado")
        source_ids.add(source_id)

        if source.get("scope") not in SCOPES:
            issues.append(f"{label}: scope invalido '{source.get('scope')}'")
        if source.get("status") not in STATUSES:
            issues.append(f"{label}: status invalido '{source.get('status')}'")
        if source.get("auth") not in AUTH_MODES:
            issues.append(f"{label}: auth invalido '{source.get('auth')}'")

        license_info = source.get("license") or {}
        if license_info.get("commercial_use") not in COMMERCIAL_USE:
            issues.append(f"{label}: license.commercial_use invalido")
        if license_info.get("redistribution") not in REDISTRIBUTION:
            issues.append(f"{label}: license.redistribution invalido")
        if "name" not in license_info:
            issues.append(f"{label}: license.name es obligatorio (usa 'NE' si no se encontro)")

        probe = source.get("probe")
        if probe:
            if not probe.get("url"):
                issues.append(f"{label}: probe.url es obligatorio")
            expect = probe.get("expect", [200])
            if not isinstance(expect, list) or not all(isinstance(code, int) for code in expect):
                issues.append(f"{label}: probe.expect debe ser una lista de codigos HTTP")
            if probe.get("severity", "warn") not in SEVERITIES:
                issues.append(f"{label}: probe.severity invalido")
            if probe.get("target") not in PROBE_TARGETS:
                issues.append(f"{label}: probe.target debe ser uno de {sorted(PROBE_TARGETS)}")
            if str(probe.get("method", "GET")).upper() not in PROBE_METHODS:
                issues.append(f"{label}: probe.method debe ser GET o POST")
            if "weak" in probe and not isinstance(probe["weak"], bool):
                issues.append(f"{label}: probe.weak debe ser true o false")

        status_page = source.get("status_page")
        if status_page is not None:
            if not str(status_page.get("url", "")).startswith("https://"):
                issues.append(f"{label}: status_page.url debe ser https")
            components = status_page.get("components")
            if not isinstance(components, list) or not components or not all(
                isinstance(name, str) and name for name in components
            ):
                issues.append(f"{label}: status_page.components debe ser una lista de nombres")

    indicator_ids: set[str] = set()
    for indicator in indicators:
        label = f"indicador '{indicator.get('id', '?')}'"
        _require(
            indicator,
            ["id", "name", "source", "extractor", "frequency", "status", "request"],
            label,
            issues,
        )
        indicator_id = indicator.get("id")
        if indicator_id in indicator_ids:
            issues.append(f"{label}: id duplicado")
        indicator_ids.add(indicator_id)

        if indicator.get("source") not in source_ids:
            issues.append(f"{label}: source '{indicator.get('source')}' no existe en sources.yaml")
        if indicator.get("extractor") not in EXTRACTORS:
            issues.append(f"{label}: extractor desconocido '{indicator.get('extractor')}'")
        if indicator.get("frequency") not in FREQUENCIES:
            issues.append(f"{label}: frequency invalida '{indicator.get('frequency')}'")
        if indicator.get("status") not in {"verified", "por_revisar"}:
            issues.append(f"{label}: status invalido '{indicator.get('status')}'")

        request = indicator.get("request") or {}
        url = request.get("url", "")
        if not str(url).startswith("https://"):
            issues.append(f"{label}: request.url debe ser https")
        texts = [str(url)] + [str(value) for value in (request.get("params") or {}).values()]
        for placeholder in FORMAT_PLACEHOLDERS:
            token = "{" + placeholder + "}"
            if any(token in text for text in texts):
                if placeholder in COMPUTED_PLACEHOLDERS:
                    continue
                if not (indicator.get(placeholder) or request.get(placeholder)):
                    issues.append(f"{label}: placeholder '{token}' sin valor")

        if indicator.get("extractor") == "bcrp_json" and not indicator.get("series"):
            issues.append(f"{label}: bcrp_json requiere 'series'")
        if indicator.get("extractor") == "mef_datastore" and not indicator.get("resource_id"):
            issues.append(f"{label}: mef_datastore requiere 'resource_id'")

    return issues


def load_and_validate(paths: Paths | None = None) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    sources, indicators = load_catalog(paths)
    issues = validate(sources, indicators)
    if issues:
        raise RegistryError(issues)
    return sources, indicators
