"""Exporta el dashboard como archivos estaticos para la web (finko.fyi/dashboard).

Solo publica indicadores cuya fuente permite redistribuir citando la fuente
(registry: license.redistribution == with_attribution). Cada indicador sale con su
cita y su enlace. Los pronosticos no se exportan: son internos.

Uso (desde dashboard/backend):
    python export_static.py --out ../../site/public/dashboard/data [--no-news]         [--datasets ../../site/public/datos]
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import yaml

from config import settings
from models.schemas import NewsTopic
from services.data_loader import DataLoader, _rastro_source

PUBLISHABLE = {"with_attribution"}
# Series del WEO del FMI: traen proyecciones hasta 5 anos adelante mezcladas con lo observado.
# Desde el ano en curso son estimaciones o proyecciones; la web publica solo anos cerrados.
PROJECTED_FROM_CURRENT_YEAR = {"intl_pib_per_crecimiento"}

# Campos tecnicos de la extraccion que no aportan a quien lee el dashboard.
DROP_META = {"extractor", "request", "resource_id", "lookback_days"}


def _sources(registry: Path) -> dict[str, dict]:
    data = yaml.safe_load((registry / "sources.yaml").read_text(encoding="utf-8"))
    return {source["id"]: source for source in data.get("sources", [])}


def attribution(source: dict) -> dict:
    license_ = source.get("license") or {}
    return {
        "source_name": source.get("name", source["id"]),
        "source_url": source.get("docs_url") or source.get("base_url"),
        "license": license_.get("name") or "NE",
        "license_url": license_.get("url"),
    }


def drop_projections(item: dict, today: datetime | None = None) -> dict:
    """Quita los puntos del ano en curso en adelante (proyecciones del WEO)."""
    year = (today or datetime.now(timezone.utc)).year
    kept = [point for point in item["data"] if int(str(point["date"])[:4]) < year]
    item["data"] = kept
    # Freshness must describe what is published, not the dropped projections.
    from types import SimpleNamespace
    from models.schemas import IndicatorFrequency
    from services.data_loader import compute_observation_freshness

    points = [SimpleNamespace(date=str(point["date"])) for point in kept]
    freshness = compute_observation_freshness(points, IndicatorFrequency(item["meta"]["frequency"]))
    item["freshness"] = json.loads(freshness.model_dump_json())
    item["meta"]["note"] = (
        f"Solo datos hasta {year - 1}. El FMI publica proyecciones para los anos siguientes; "
        "no se muestran como datos observados."
    )
    return item


def export_indicators(loader: DataLoader, registry: Path) -> tuple[list[dict], list[str]]:
    sources = _sources(registry)
    published, skipped = [], []
    for indicator in loader.load_all_indicators():
        source = sources.get(indicator.meta.source.value, {})
        redistribution = (source.get("license") or {}).get("redistribution", "unknown")
        if redistribution not in PUBLISHABLE:
            skipped.append(indicator.meta.id)
            continue
        item = json.loads(indicator.model_dump_json())
        for key in DROP_META:
            item["meta"].pop(key, None)
        item.pop("sha256", None)
        if indicator.meta.id in PROJECTED_FROM_CURRENT_YEAR:
            drop_projections(item)
        item["attribution"] = attribution(source)
        published.append(item)
    return published, skipped


async def export_news(out: Path, cache: Path | None) -> list[str]:
    from services.news import NewsProviderError, NewsService

    # GDELT pide espaciar las consultas. Con cache, si GDELT limita (HTTP 429) se publican
    # las ultimas noticias guardadas, marcadas como no recientes.
    service = NewsService(min_request_interval=6.0, cache_path=cache)
    written = []
    try:
        for topic in NewsTopic:
            try:
                response = await service.get_news(topic)
            except NewsProviderError as exc:
                print(f"  noticias {topic.value}: no disponibles ({exc})")
                continue
            (out / f"news-{topic.value}.json").write_text(response.model_dump_json(), encoding="utf-8")
            written.append(topic.value)
    finally:
        await service.close()
    return written


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--no-news", action="store_true", help="no consulta GDELT")
    parser.add_argument("--news-cache", type=Path, help="archivo de cache de noticias entre corridas")
    parser.add_argument("--datasets", type=Path,
                        help="carpeta de datos abiertos (CSV, Parquet, catalogo); ver export_datasets.py")
    parser.add_argument("--min-indicators", type=int, default=15,
                        help="falla (codigo 2) si se publican menos indicadores que esto")
    args = parser.parse_args(argv)

    out: Path = args.out
    out.mkdir(parents=True, exist_ok=True)
    loader = DataLoader(rastro=_rastro_source())
    indicators, skipped = export_indicators(loader, settings.registry_path)
    if len(indicators) < args.min_indicators:
        print(f"Solo {len(indicators)} indicadores publicables; no se escribe nada.")
        return 2

    origins: dict[str, int] = {}
    for item in indicators:
        origins[item.get("origin") or "?"] = origins.get(item.get("origin") or "?", 0) + 1
    (out / "indicators.json").write_text(json.dumps(indicators, ensure_ascii=False), encoding="utf-8")

    if args.datasets:
        from export_datasets import write_datasets

        print(f"Datos abiertos: {write_datasets(indicators, args.datasets)}")

    news = [] if args.no_news else asyncio.run(export_news(out, args.news_cache))
    meta = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "indicators": len(indicators),
        "excluded_unreviewed_license": skipped,
        "origins": origins,
        "news_topics": news,
    }
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Dashboard: {len(indicators)} indicadores {origins}, excluidos {skipped}, noticias {len(news)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
