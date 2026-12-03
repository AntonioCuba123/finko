"""Contenido estatico de la portada para buscadores y asistentes de IA.

La portada es una app de React: sin JavaScript, su HTML esta vacio. Al generar
status.json escribimos dentro de <div id="root"> un resumen en HTML simple (estado,
que probamos y licencia de cada fuente). React lo reemplaza al cargar, asi que la
persona ve lo mismo de siempre y quien no ejecuta JavaScript ve el contenido real.
"""

from __future__ import annotations

from html import escape
from pathlib import Path
from typing import Any

START = "<!--prerender:start-->"
END = "<!--prerender:end-->"

STATE_LABEL = {
    "operativo": "responde",
    "senal_debil": "señal débil",
    "degradado": "degradado según el proveedor",
    "mantenimiento": "en mantenimiento según el proveedor",
    "caida_oficial": "caída informada por el proveedor",
    "bloqueado": "bloqueó nuestra prueba",
    "sin_confirmar": "falla sin confirmar",
    "caido": "no responde",
    "sin_datos_recientes": "sin datos recientes",
    "sin_prueba": "sin prueba automática",
}


def _source_item(source: dict[str, Any]) -> str:
    state = STATE_LABEL.get(source.get("state") or "", source.get("state") or "")
    if source.get("state") == "operativo" and source.get("probe_target") == "portal":
        state = "portal en línea"
    license_ = source.get("license") or {}
    parts = [f"<strong>{escape(source['name'])}</strong>: {escape(state)}"]
    if source.get("probe_target_label"):
        parts.append(f"probamos {escape(source['probe_target_label'])}")
    parts.append(
        "uso comercial: {}; redistribución: {}".format(
            escape(license_.get("commercial_use") or "NE"), escape(license_.get("redistribution") or "NE")
        )
    )
    return "<li>" + " · ".join(parts) + "</li>"


def render_static(data: dict[str, Any]) -> str:
    summary = data.get("summary") or {}
    scopes = data.get("scopes") or []
    sources = data.get("sources") or []
    blocks = []
    for scope in scopes:
        items = [_source_item(s) for s in sources if s.get("scope") == scope.get("id")]
        if items:
            blocks.append(f"<h3>{escape(scope.get('label') or '')}</h3><ul>{''.join(items)}</ul>")
    return (
        '<div class="max-w-3xl mx-auto px-6 py-32 text-muted-foreground">'
        "<h1>finKO: estado y licencias de las APIs financieras abiertas de Perú</h1>"
        "<p>Revisamos cada hora si las fuentes de datos financieros públicos responden "
        "(BCRP, SBS, SMV, MEF, Banco Mundial, FMI, bancos centrales vecinos, pasarelas de pago "
        "y banca abierta), qué piden para acceder y qué permite su licencia.</p>"
        f"<p>Fuentes en el catálogo: {summary.get('sources', len(sources))}. "
        f"Responden en el último chequeo: {summary.get('responding', '—')} de {summary.get('monitored', '—')}. "
        f"Último chequeo: {escape(str(summary.get('last_check_at') or '—'))}.</p>"
        "<h2>Estado de cada fuente</h2>"
        + "".join(blocks)
        + "<h2>Para desarrolladores y agentes de IA</h2><ul>"
        '<li><a href="/desarrolladores">Guía para desarrolladores, agentes de IA y metodología</a></li>'
        '<li><a href="/datos/">Datos abiertos en CSV y Parquet</a></li>'
        '<li><a href="/mcp">Servidor MCP</a> y <a href="/openapi.json">API REST (OpenAPI)</a></li>'
        '<li><a href="/llms.txt">Resumen para modelos de lenguaje (llms.txt)</a></li>'
        '<li><a href="/data/status.json">Estado completo en JSON</a> · '
        '<a href="/cambios.xml">feed de cambios</a></li>'
        "</ul><p>Resumen operativo de licencias, no asesoría legal. Contacto: finko.peru@gmail.com.</p>"
        "</div>"
    )


def inject(index_html: Path, data: dict[str, Any]) -> bool:
    """Replace the content between the markers. Returns False if the page has no markers."""

    if not index_html.exists():
        return False
    text = index_html.read_text(encoding="utf-8")
    start, end = text.find(START), text.find(END)
    if start < 0 or end < start:
        return False
    text = text[: start + len(START)] + render_static(data) + text[end:]
    index_html.write_text(text, encoding="utf-8")
    return True
