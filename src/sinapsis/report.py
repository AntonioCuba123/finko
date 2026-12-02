"""Generacion de los documentos vivos a partir del catalogo y la evidencia."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable

from .config import Paths
from .evidence import latest_fetch, latest_smoke, rebuild_index
from .registry import load_and_validate

STATUS_LABEL = {
    "verified": "Verificado",
    "partial": "Parcial",
    "no_verificado": "No verificado",
    "blocked": "Bloqueado",
    "commercial_only": "Solo comercial",
    "regulatory_only": "Solo normativo",
}
AUTH_LABEL = {
    "none": "Sin clave",
    "api_key": "API key",
    "token": "Token",
    "account": "Cuenta",
    "certificate": "Certificado",
    "agreement": "Convenio",
    "unknown": "NE",
}
COMMERCIAL_LABEL = {
    "allowed": "Permitido",
    "allowed_with_attribution": "Permitido con cita",
    "allowed_with_conditions": "Permitido con condiciones",
    "restricted": "Restringido",
    "varies": "Varía por conjunto",
    "unknown": "NE",
}
REDISTRIBUTION_LABEL = {
    "yes": "Sí",
    "with_attribution": "Con cita",
    "conditional": "Condicional",
    "no": "No",
    "varies": "Varía",
    "unknown": "NE",
}
SCOPE_LABEL = {
    "peru": "Perú",
    "pagos": "Pagos en Perú",
    "internacional": "Internacional",
    "banca_abierta": "Banca abierta",
}
SCOPE_ORDER = ["peru", "pagos", "internacional", "banca_abierta"]
STATUS_ORDER = ["verified", "partial", "regulatory_only", "commercial_only", "blocked", "no_verificado"]


def now_lima() -> str:
    try:
        from zoneinfo import ZoneInfo

        moment = datetime.now(ZoneInfo("America/Lima"))
    except Exception:
        moment = datetime.now(timezone(timedelta(hours=-5)))
    return moment.strftime("%Y-%m-%d %H:%M (America/Lima)")


def cell(value: Any, limit: int = 160) -> str:
    text = str(value if value is not None else "").replace("|", "\\|").replace("\n", " ")
    text = " ".join(text.split())
    if len(text) > limit:
        text = text[: limit - 1].rstrip() + "…"
    return text


def _link(name: str, url: str) -> str:
    return f"[{cell(name, 80)}]({url})" if url else cell(name, 80)


def _header(title: str, subtitle: str) -> list[str]:
    return [
        f"# {title}",
        "",
        f"Generado: {now_lima()} · Fuente: `registry/sources.yaml` e `registry/indicators.yaml`.",
        "",
        subtitle,
        "",
    ]


def _smoke_label(record: dict[str, Any] | None) -> str:
    if not record:
        return "sin chequeo"
    mark = "OK" if record.get("ok") else "FALLO"
    status = record.get("status", "?")
    if mark == "OK" and status != 200:
        return f"{mark} {status} esperado"
    return f"{mark} {status}"


def _meta_record(paths: Paths, indicator_id: str) -> dict[str, Any] | None:
    """Respaldo: si la corrida no quedo registrada, leer el meta del dato."""

    path = paths.data / f"{indicator_id}.meta.json"
    if not path.exists():
        return None
    try:
        meta = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None
    return {
        "rows": meta.get("rows"),
        "window": meta.get("window", {}),
        "window_applies": meta.get("window_applies", True),
    }


def write_status_doc(
    sources: list[dict[str, Any]],
    paths: Paths,
    smoke: dict[str, dict[str, Any]] | None = None,
) -> Path:
    smoke = smoke if smoke is not None else latest_smoke(paths)
    counts = {status: sum(1 for s in sources if s["status"] == status) for status in STATUS_ORDER}

    lines = _header(
        "Estado de las fuentes",
        "Panorama operativo del catalogo: que responde hoy, que exige credenciales y que no se pudo verificar.",
    )
    lines += [
        "## Resumen",
        "",
        "| Metrica | Valor |",
        "| --- | ---: |",
        f"| Fuentes en el catalogo | {len(sources)} |",
        f"| Verificadas en el corte | {counts['verified']} |",
        f"| Parciales (documentacion si, datos no) | {counts['partial']} |",
        f"| Solo comerciales o normativas | {counts['commercial_only'] + counts['regulatory_only']} |",
        f"| Bloqueadas o no verificadas | {counts['blocked'] + counts['no_verificado']} |",
        "",
        "Un estado `Verificado` significa que una consulta real devolvio HTTP 200 y un cuerpo utilizable",
        "en el corte del 2026-11-10; no garantiza continuidad. La columna `Ultimo chequeo` refleja el",
        "smoke test mas reciente ejecutado con `python run.py smoke`.",
        "",
    ]

    for scope in SCOPE_ORDER:
        group = [source for source in sources if source.get("scope") == scope]
        if not group:
            continue
        group.sort(key=lambda item: (STATUS_ORDER.index(item["status"]), item["name"]))
        lines += [
            f"## {SCOPE_LABEL[scope]}",
            "",
            "| Fuente | Estado | Acceso | Formatos | Ultimo chequeo | Limites | Notas |",
            "| --- | --- | --- | --- | --- | --- | --- |",
        ]
        for source in group:
            lines.append(
                "| {name} | {status} | {auth} | {formats} | {smoke} | {limits} | {notes} |".format(
                    name=_link(source["name"], source.get("base_url", "")),
                    status=STATUS_LABEL.get(source["status"], source["status"]),
                    auth=AUTH_LABEL.get(source["auth"], source["auth"]),
                    formats=cell(", ".join(source.get("formats") or []) or "NE", 40),
                    smoke=_smoke_label(smoke.get(source["id"])),
                    limits=cell(source.get("limits", "NE"), 80),
                    notes=cell(source.get("notes", ""), 160),
                )
            )
        lines.append("")

    lines += [
        "## Como refrescar",
        "",
        "```bash",
        "python run.py smoke              # prueba cada endpoint con probe definido",
        "python run.py smoke --only bcrp  # una sola fuente",
        "python run.py report             # regenera este documento",
        "```",
        "",
    ]

    target = paths.docs / "estado-fuentes.md"
    target.write_text("\n".join(lines), encoding="utf-8")
    return target


def write_license_doc(sources: list[dict[str, Any]], paths: Paths) -> Path:
    lines = _header(
        "Matriz de licencias y uso permitido",
        "Que se puede hacer con cada fuente: uso interno, consultoria, producto vendido y redistribucion.",
    )
    lines += [
        "> Esta matriz es un resumen operativo, no asesoria legal. Donde dice `NE` no se encontro texto",
        "> oficial en el corte y debe completarse antes de un uso comercial.",
        "",
        "| Fuente | Licencia | Uso comercial | Redistribucion | Cita | Fuente legal |",
        "| --- | --- | --- | --- | --- | --- |",
    ]

    for scope in SCOPE_ORDER:
        group = [source for source in sources if source.get("scope") == scope]
        if not group:
            continue
        lines.append(f"| **{SCOPE_LABEL[scope]}** | | | | | |")
        group.sort(key=lambda item: item["name"])
        for source in group:
            license_info = source.get("license") or {}
            commercial_use = license_info.get("commercial_use")
            if license_info.get("attribution_required"):
                attribution = "Sí"
            elif commercial_use == "unknown":
                attribution = "NE"
            else:
                attribution = "No"
            legal_url = license_info.get("url", "")
            lines.append(
                "| {name} | {license} | {commercial} | {redistribution} | {attribution} | {url} |".format(
                    name=_link(source["name"], source.get("base_url", "")),
                    license=cell(license_info.get("name", "NE"), 120),
                    commercial=COMMERCIAL_LABEL.get(commercial_use, "NE"),
                    redistribution=REDISTRIBUTION_LABEL.get(license_info.get("redistribution"), "NE"),
                    attribution=attribution,
                    url=f"[texto]({legal_url})" if legal_url else "NE",
                )
            )
    lines.append("")

    restricted = [s for s in sources if (s.get("license") or {}).get("commercial_use") == "restricted"]
    unknown = [s for s in sources if (s.get("license") or {}).get("commercial_use") == "unknown"]
    varying = [s for s in sources if (s.get("license") or {}).get("commercial_use") == "varies"]

    lines += [
        "## Como leer los codigos",
        "",
        "- **Permitido**: uso libre, sin condiciones relevantes documentadas.",
        "- **Permitido con cita**: se puede usar y redistribuir citando la fuente.",
        "- **Permitido con condiciones**: hay una clausula adicional (por ejemplo, avisar al comprador si el dato se vende).",
        "- **Restringido**: el uso comercial requiere autorizacion o queda excluido.",
        "- **Varía por conjunto**: la licencia se define ficha por ficha; hay que leer los metadatos de cada dataset.",
        "- **NE**: no se encontro texto oficial en el corte; tratarlo como no autorizado hasta verificarlo.",
        "",
        "## Alertas",
        "",
    ]
    if restricted:
        lines.append(
            "- Uso comercial restringido: "
            + ", ".join(f"**{s['name']}**" for s in restricted)
            + ". No usar en entregables vendidos sin revisar el texto completo."
        )
    if varying:
        lines.append(
            "- Licencia variable por conjunto: "
            + ", ".join(f"**{s['name']}**" for s in varying)
            + ". Revisar `package_show` o la ficha de cada dataset."
        )
    if unknown:
        lines.append(
            f"- Sin licencia localizada ({len(unknown)} fuentes): "
            + ", ".join(s["name"] for s in unknown)
            + ". Completar antes de publicar o vender."
        )
    lines += [
        "",
        "## Regla operativa sugerida",
        "",
        "1. Uso interno y analisis exploratorio: cualquier fuente del catalogo, registrando URL y fecha de consulta.",
        "2. Entregable de consultoria: citar fuente y fecha; evitar las fuentes con uso comercial restringido salvo autorizacion.",
        "3. Producto vendido o dato redistribuido: solo fuentes con uso comercial permitido y licencia completa; dejar rastro del texto legal.",
        "4. Ante duda: no publicar. `NE` no significa libre.",
        "",
    ]

    target = paths.docs / "matriz-licencias.md"
    target.write_text("\n".join(lines), encoding="utf-8")
    return target


def write_indicators_doc(
    indicators: list[dict[str, Any]],
    sources: list[dict[str, Any]],
    paths: Paths,
) -> Path:
    source_names = {source["id"]: source["name"] for source in sources}
    fetched = latest_fetch(paths)

    lines = _header(
        "Set de indicadores (Rastro)",
        "Minimo verificable para arrancar: series peruanas sin clave y contraste internacional.",
    )
    lines += [
        "| Indicador | Fuente | Frecuencia | Unidad | Estado | Ultima extraccion | Filas |",
        "| --- | --- | --- | --- | --- | --- | ---: |",
    ]
    for indicator in indicators:
        record = fetched.get(indicator["id"]) or _meta_record(paths, indicator["id"])
        if record and record.get("window_applies") is False:
            last = "completo (paginado)"
        elif record:
            last = record.get("window", {}).get("end", "sin datos")
        else:
            last = "sin datos"
        lines.append(
            "| {name} | {source} | {frequency} | {unit} | {status} | {last} | {rows} |".format(
                name=cell(indicator["name"], 90),
                source=cell(source_names.get(indicator["source"], indicator["source"]), 50),
                frequency=indicator.get("frequency", ""),
                unit=cell(indicator.get("unit", ""), 30),
                status="Verificado" if indicator.get("status") == "verified" else "Por revisar",
                last=last,
                rows=record.get("rows", "") if record else "",
            )
        )
    lines.append("")

    lines += [
        "## Endpoints",
        "",
        "| Indicador | Plantilla de consulta | Parametros |",
        "| --- | --- | --- |",
    ]
    for indicator in indicators:
        request = indicator.get("request") or {}
        params = request.get("params") or {}
        params_text = ", ".join(f"`{key}={value}`" for key, value in params.items()) or "—"
        lines.append(
            "| {id} | `{url}` | {params} |".format(
                id=indicator["id"],
                url=cell(request.get("url", ""), 150),
                params=cell(params_text, 120),
            )
        )
    lines += [
        "",
        "## Uso",
        "",
        "```bash",
        "python run.py fetch --all                       # todos los indicadores verificados",
        "python run.py fetch --indicator pe_tc_sbs_venta # uno solo",
        "python run.py fetch --all --start 2024-01-01 --end 2024-12-31",
        "```",
        "",
        "Salida: `data/<id>.csv` (columnas `series,date,period,value`) y `data/<id>.meta.json`",
        "con URL, HTTP, hash SHA-256 y ventana consultada. `date` es la fecha de **inicio** del periodo.",
        "",
        "## Pendientes antes de ampliar el set",
        "",
        "1. **SBS**: sin API verificable (bloqueo Incapsula). Monitorear; el tipo de cambio SBS ya se cubre via BCRP (`PD04640PD`).",
        "2. **PBI por BCRP**: la serie `PN01728AM` devuelve periodos mensuales aunque su titulo hable de variacion interanual. No se incluye hasta aclarar la definicion; el crecimiento anual se toma del FMI (WEO).",
        "3. **México**: la norma de 2020 existe, pero no se probó el endpoint de ningún banco. Requiere localizar la URL que cada entidad publica.",
        "4. **Reino Unido**: el directorio exige certificado de participante; no sirve para investigacion abierta.",
        "5. **Licencias NE**: MEF, FMI, OCDE, BCB y otros deben completarse antes de un producto vendido.",
        "6. **Segunda etapa con clave**: FRED, Banxico y Banco Central de Chile, solo con credencial del solicitante.",
        "",
    ]

    target = paths.docs / "indicadores-rastro.md"
    target.write_text("\n".join(lines), encoding="utf-8")
    return target


def generate_all(paths: Paths | None = None) -> dict[str, Path]:
    paths = paths or Paths.default()
    paths.ensure()
    sources, indicators = load_and_validate(paths)
    outputs = {
        "estado": write_status_doc(sources, paths),
        "licencias": write_license_doc(sources, paths),
        "indicadores": write_indicators_doc(indicators, sources, paths),
        "indice": rebuild_index(paths),
    }
    return outputs
