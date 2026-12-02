"""Extraccion de indicadores a CSV con metadatos reproducibles."""

from __future__ import annotations

import csv
import json
from datetime import date, timedelta
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlsplit

from .client import Client, HttpError
from .config import Paths
from .evidence import sha256_hex, utc_now
from .extractors import SeriesResult, TableResult, extract

SERIES_COLUMNS = ["series", "date", "period", "value"]
RAW_SUFFIX = {
    "sdmx_csv": ".csv",
    "mef_datastore": ".json",
    "worldbank_pink_sheet": ".xlsx",
}
COINBASE_CANDLES_PER_REQUEST = 300


class _WorkbookLinkParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() != "a":
            return
        href = dict(attrs).get("href")
        if href:
            self.links.append(href)


def worldbank_monthly_workbook_url(html: str, page_url: str) -> str:
    parser = _WorkbookLinkParser()
    parser.feed(html)
    for link in parser.links:
        path = urlsplit(link).path.lower()
        if path.endswith("cmo-historical-data-monthly.xlsx"):
            return urljoin(page_url, link)
    raise FetchError("Banco Mundial: no se encontro el enlace mensual XLSX en la pagina oficial")


class FetchError(RuntimeError):
    """No se pudo completar la extraccion de un indicador."""


def resolve_window(
    spec: dict[str, Any],
    start: str | None = None,
    end: str | None = None,
) -> tuple[str, str]:
    end_date = date.fromisoformat(end) if end else date.today()
    if start:
        start_date = date.fromisoformat(start)
    else:
        start_date = end_date - timedelta(days=int(spec.get("lookback_days", 365)))
    if start_date > end_date:
        raise FetchError(f"Ventana invalida: {start_date} > {end_date}")
    return start_date.isoformat(), end_date.isoformat()


def _coinbase_windows(start: str, end: str) -> list[tuple[str, str]]:
    start_date = date.fromisoformat(start)
    end_date = date.fromisoformat(end)
    windows: list[tuple[str, str]] = []
    while start_date <= end_date:
        window_end = min(
            start_date + timedelta(days=COINBASE_CANDLES_PER_REQUEST - 1),
            end_date,
        )
        windows.append((start_date.isoformat(), window_end.isoformat()))
        start_date = window_end + timedelta(days=1)
    return windows


def render_request(spec: dict[str, Any], start: str, end: str) -> tuple[str, dict[str, str]]:
    request = spec.get("request") or {}
    values = {
        "series": spec.get("series", ""),
        "resource_id": spec.get("resource_id", ""),
        "start": start,
        "end": end,
        "start_year": start[:4],
        "end_year": end[:4],
    }
    values.update(request.get("vars") or {})
    url = str(request["url"]).format(**values)
    params = {
        str(key): str(value).format(**values)
        for key, value in (request.get("params") or {}).items()
    }
    return url, params


def _relative(paths: Paths, path: Path) -> str:
    try:
        return str(path.relative_to(paths.root)).replace("\\", "/")
    except ValueError:
        return str(path)


def _write_csv(path: Path, columns: list[str], rows: list[dict[str, Any]]) -> None:
    with path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            writer.writerow({key: "" if row.get(key) is None else row.get(key) for key in columns})


def _save_meta(paths: Paths, spec: dict[str, Any], meta: dict[str, Any]) -> Path:
    target = paths.data / f"{spec['id']}.meta.json"
    target.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return target


def _base_meta(spec: dict[str, Any], start: str, end: str, response: Any) -> dict[str, Any]:
    return {
        "indicator_id": spec["id"],
        "name": spec.get("name", spec["id"]),
        "source": spec.get("source", ""),
        "extractor": spec.get("extractor", ""),
        "unit": spec.get("unit", ""),
        "frequency": spec.get("frequency", ""),
        "window": {"start": start, "end": end},
        "request_url": response.url,
        "http_status": response.status,
        "content_type": response.headers.get("Content-Type", ""),
        "fetched_at": response.fetched_at,
        "sha256": sha256_hex(response.body),
        "generated_at": utc_now().isoformat(timespec="seconds"),
    }


def fetch_indicator(
    spec: dict[str, Any],
    client: Client,
    paths: Paths,
    *,
    start: str | None = None,
    end: str | None = None,
    max_records: int = 5000,
) -> dict[str, Any]:
    start, end = resolve_window(spec, start, end)
    url, params = render_request(spec, start, end)
    raw_dir = paths.raw / spec["id"]
    raw_dir.mkdir(parents=True, exist_ok=True)
    suffix = RAW_SUFFIX.get(spec["extractor"], ".json")
    stamp = utc_now().strftime("%Y%m%dT%H%M%SZ")

    try:
        discovery_url = None
        coinbase_raw_paths: list[Path] = []
        if spec["extractor"] == "worldbank_pink_sheet":
            discovery = client.get(url, params=params)
            if discovery.status != 200:
                excerpt = discovery.text[:200].replace("\n", " ")
                raise FetchError(f"HTTP {discovery.status} en {discovery.url}: {excerpt}")
            discovery_url = discovery.url
            url = worldbank_monthly_workbook_url(discovery.text, discovery.url)
            response = client.get(url)
        elif spec["extractor"] == "coinbase_candles":
            coinbase_rows: dict[str, dict[str, Any]] = {}
            for page_number, (page_start, page_end) in enumerate(
                _coinbase_windows(start, end),
                start=1,
            ):
                page_url, page_params = render_request(spec, page_start, page_end)
                response = client.get(page_url, params=page_params)
                if response.status != 200:
                    excerpt = response.text[:200].replace("\n", " ")
                    raise FetchError(f"HTTP {response.status} en {response.url}: {excerpt}")

                page_path = raw_dir / f"{stamp}-page{page_number}{suffix}"
                page_path.write_bytes(response.body)
                coinbase_raw_paths.append(page_path)
                try:
                    parsed_page = extract(
                        spec["extractor"],
                        response.text,
                        {**spec, "_window": {"start": page_start, "end": page_end}},
                    )
                except Exception as exc:
                    raise FetchError(
                        f"Respuesta no parseable de {spec['id']}: "
                        f"{type(exc).__name__}: {exc}"
                    ) from exc
                if not isinstance(parsed_page, SeriesResult):
                    raise FetchError(f"Coinbase: {spec['id']} no produjo una serie")
                for row in parsed_page.rows:
                    coinbase_rows[row["date"]] = row

            parsed = SeriesResult(
                rows=sorted(coinbase_rows.values(), key=lambda row: row["date"]),
                meta={"observations": len(coinbase_rows)},
            )
        else:
            response = client.get(url, params=params)
    except HttpError as exc:
        raise FetchError(str(exc)) from exc

    if response.status != 200:
        excerpt = response.text[:200].replace("\n", " ")
        raise FetchError(f"HTTP {response.status} en {response.url}: {excerpt}")

    if spec["extractor"] == "coinbase_candles":
        raw_path = coinbase_raw_paths[-1]
    else:
        raw_path = raw_dir / f"{stamp}-page1{suffix}"
        raw_path.write_bytes(response.body)

        try:
            extract_spec = spec
            payload: str | bytes = response.text
            if spec["extractor"] == "worldbank_pink_sheet":
                extract_spec = {**spec, "_window": {"start": start, "end": end}}
                payload = response.body
            parsed = extract(spec["extractor"], payload, extract_spec)
        except Exception as exc:  # una respuesta rara no debe tumbar el lote completo
            raise FetchError(
                f"Respuesta no parseable de {spec['id']}: {type(exc).__name__}: {exc}"
            ) from exc

    meta = _base_meta(spec, start, end, response)
    if discovery_url:
        meta["discovery_url"] = discovery_url
    meta["raw_file"] = _relative(paths, raw_path)
    if coinbase_raw_paths:
        meta["raw_files"] = [_relative(paths, path) for path in coinbase_raw_paths]

    if isinstance(parsed, SeriesResult):
        _write_csv(paths.data / f"{spec['id']}.csv", SERIES_COLUMNS, parsed.rows)
        meta.update(parsed.meta)
        meta["rows"] = len(parsed.rows)
        meta["columns"] = SERIES_COLUMNS
        meta["window_applies"] = True
        rows_count = len(parsed.rows)
        pages = len(coinbase_raw_paths) or 1
    else:
        pages = 1
        rows = list(parsed.rows)
        columns = list(parsed.columns)
        next_url = parsed.meta.get("next")
        meta["total_reported"] = parsed.meta.get("total")

        while next_url and len(rows) < max_records and pages < 50:
            page = client.get(str(next_url))
            if page.status != 200:
                break
            page_path = raw_dir / f"{stamp}-page{pages + 1}{suffix}"
            page_path.write_bytes(page.body)
            try:
                chunk = extract(spec["extractor"], page.text, spec)
            except Exception:
                break
            if not isinstance(chunk, TableResult):
                break
            pages += 1
            for column in chunk.columns:
                if column not in columns:
                    columns.append(column)
            rows.extend(chunk.rows)
            next_url = chunk.meta.get("next")

        rows = rows[:max_records]
        _write_csv(paths.data / f"{spec['id']}.csv", columns, rows)
        meta["rows"] = len(rows)
        meta["columns"] = columns
        meta["window_applies"] = False
        rows_count = len(rows)

    meta["pages"] = pages
    meta_path = _save_meta(paths, spec, meta)

    return {
        "indicator_id": spec["id"],
        "name": spec.get("name", spec["id"]),
        "source": spec.get("source", ""),
        "status": response.status,
        "rows": rows_count,
        "pages": pages,
        "url": response.url,
        "sha256": meta["sha256"],
        "file": _relative(paths, paths.data / f"{spec['id']}.csv"),
        "meta_file": _relative(paths, meta_path),
        "raw_file": meta["raw_file"],
        "elapsed_ms": response.elapsed_ms,
        "window": {"start": start, "end": end},
        "window_applies": meta.get("window_applies", True),
    }
