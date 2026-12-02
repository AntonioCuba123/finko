import sys
import asyncio
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

import httpx
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from services.data_loader import data_loader
from config import settings
from models.schemas import IndicatorFrequency, IndicatorMeta

# Reutiliza extraccion y render de requests del pipeline canonico (src/sinapsis)
# en lugar de duplicar el parseo de cada API.
_PROJECT_ROOT = Path(__file__).resolve().parents[3]
_SRC_DIR = _PROJECT_ROOT / "src"
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

from sinapsis.extractors import SeriesResult, TableResult, extract as extract_payload  # noqa: E402
from sinapsis.pipeline import (  # noqa: E402
    render_request,
    resolve_window,
    worldbank_monthly_workbook_url,
)

# Extractores tabulares: el CSV tiene muchas columnas y no se debe sobrescribir
# con el formato date,value que usa el poller.
TABULAR_EXTRACTORS = {"mef_datastore", "odata_json"}


def _spec_from_meta(meta: IndicatorMeta) -> dict:
    """Convierte la metadata en el spec que espera el pipeline de sinapsis."""
    spec = meta.model_dump()
    spec["request"] = meta.request or {}
    # model_dump deja None si el indicador no define lookback_days
    spec["lookback_days"] = meta.lookback_days or 365
    return spec


def _rows_from_series(parsed: SeriesResult) -> List[dict]:
    rows: List[dict] = []
    for row in parsed.rows:
        date_value = row.get("date") or row.get("period")
        value = row.get("value")
        if not date_value or value in (None, ""):
            continue
        try:
            rows.append({"date": str(date_value), "value": float(value)})
        except (TypeError, ValueError):
            continue
    return rows


def _find_column(columns: List[str], keywords: List[str]) -> Optional[str]:
    for column in columns:
        lowered = column.lower()
        if any(keyword in lowered for keyword in keywords):
            return column
    return None


def _rows_from_table(parsed: TableResult) -> List[dict]:
    date_col = _find_column(parsed.columns, ["fecha", "date", "periodo", "anio", "ano"])
    value_col = _find_column(parsed.columns, ["valor", "value", "monto", "amount", "tasa"])
    if not date_col or not value_col:
        return []

    rows: List[dict] = []
    for record in parsed.rows:
        raw_date = record.get(date_col)
        raw_value = record.get(value_col)
        if not raw_date or raw_value in (None, ""):
            continue
        try:
            rows.append({"date": str(raw_date), "value": float(raw_value)})
        except (TypeError, ValueError):
            continue
    return rows


class ExternalPoller:
    def __init__(self):
        self.scheduler = AsyncIOScheduler()
        self.client = httpx.AsyncClient(timeout=settings.request_timeout)
        self._running = False
        self._callbacks: List[callable] = []
        self._pink_sheet_cache: tuple[float, str, bytes] | None = None
        self._pink_sheet_lock = asyncio.Lock()

    def register_callback(self, callback: callable):
        """Register a callback to be called when data changes"""
        self._callbacks.append(callback)

    async def _notify_callbacks(self, indicator_id: str, data: dict):
        for cb in self._callbacks:
            try:
                await cb(indicator_id, data)
            except Exception as e:
                print(f"Callback error for {indicator_id}: {e}")

    async def start(self):
        if self._running:
            return
        self._running = True

        # Ensure indicators meta is loaded
        data_loader.load_indicators_meta()

        # Schedule polling for each indicator based on frequency
        for indicator_id, meta in data_loader._indicators_meta.items():
            if meta.extractor in TABULAR_EXTRACTORS:
                continue
            interval = self._get_poll_interval(meta.frequency, meta.extractor)
            self.scheduler.add_job(
                self.poll_indicator,
                IntervalTrigger(seconds=interval),
                args=[indicator_id, meta],
                id=f"poll_{indicator_id}",
                replace_existing=True,
                max_instances=1,
            )

        self.scheduler.start()
        print(f"[Poller] Started with {len(data_loader._indicators_meta)} indicators")

    async def stop(self):
        if not self._running:
            return
        self._running = False
        self.scheduler.shutdown(wait=True)
        await self.client.aclose()
        print("[Poller] Stopped")

    def _get_poll_interval(
        self,
        frequency: IndicatorFrequency,
        extractor: Optional[str] = None,
    ) -> int:
        if extractor == "coinbase_candles":
            return 24 * 60 * 60

        mapping = {
            IndicatorFrequency.DIARIA: settings.poll_interval_diaria,
            IndicatorFrequency.MENSUAL: settings.poll_interval_mensual,
            IndicatorFrequency.ANUAL: settings.poll_interval_anual,
            IndicatorFrequency.IRREGULAR: settings.poll_interval_irregular,
        }
        return mapping.get(frequency, 300)

    async def poll_indicator(self, indicator_id: str, meta):
        """Poll a single indicator from its source"""
        if meta.extractor in TABULAR_EXTRACTORS:
            return
        try:
            new_data = await self._fetch_from_source(indicator_id, meta)
            if not new_data:
                return

            # Check if data actually changed
            current = data_loader.load_indicator_data(indicator_id)
            if current and current.data:
                if meta.extractor == "coinbase_candles":
                    existing = {point.date: point.value for point in current.data}
                    merged = dict(existing)
                    merged.update({point["date"]: point["value"] for point in new_data})
                    if merged == existing:
                        return
                    new_data = [
                        {"date": point_date, "value": value}
                        for point_date, value in sorted(merged.items())
                    ]
                else:
                    last_current = current.data[-1]
                    last_new = new_data[-1]
                    if last_current.date == last_new.date and last_current.value == last_new.value:
                        return  # No change

            # Update CSV and meta
            await self._save_indicator_data(indicator_id, new_data, meta)

            # Reload in data_loader
            updated = data_loader.refresh_indicator(indicator_id)
            if updated:
                await self._notify_callbacks(indicator_id, updated)
                print(f"[Poller] Updated {indicator_id}: {len(updated.data)} points")

        except Exception as e:
            print(f"[Poller] Error polling {indicator_id}: {e}")

    async def _fetch_from_source(self, indicator_id: str, meta) -> Optional[List[dict]]:
        """Fetch data from the indicator's source using the canonical pipeline."""
        spec = _spec_from_meta(meta)
        request = spec.get("request") or {}
        if not request.get("url"):
            return None

        try:
            start, end = resolve_window(spec)
            url, params = render_request(spec, start, end)
            if spec["extractor"] == "worldbank_pink_sheet":
                payload = await self._fetch_pink_sheet(url)
                spec["_window"] = {"start": start, "end": end}
                parsed = extract_payload(spec["extractor"], payload, spec)
            else:
                response = await self.client.get(url, params=params)
                response.raise_for_status()
                extract_spec = spec
                if spec["extractor"] == "coinbase_candles":
                    extract_spec = {**spec, "_window": {"start": start, "end": end}}
                parsed = extract_payload(spec["extractor"], response.text, extract_spec)

            if isinstance(parsed, SeriesResult):
                return _rows_from_series(parsed)
            if isinstance(parsed, TableResult):
                return _rows_from_table(parsed)
            return None
        except Exception as e:
            print(f"[Poller] Fetch error for {indicator_id}: {type(e).__name__}: {e}")
            return None

    async def _fetch_pink_sheet(self, page_url: str) -> bytes:
        async with self._pink_sheet_lock:
            now = time.monotonic()
            if self._pink_sheet_cache and self._pink_sheet_cache[0] > now:
                return self._pink_sheet_cache[2]

            page = await self.client.get(page_url)
            page.raise_for_status()
            workbook_url = worldbank_monthly_workbook_url(page.text, str(page.url))
            workbook = await self.client.get(workbook_url)
            workbook.raise_for_status()
            self._pink_sheet_cache = (now + 3600, workbook_url, workbook.content)
            return workbook.content

    async def _save_indicator_data(self, indicator_id: str, data: List[dict], meta):
        """Save data to CSV and update meta.json"""
        import hashlib
        import json

        import pandas as pd

        data_dir = settings.data_path
        data_dir.mkdir(parents=True, exist_ok=True)

        df = pd.DataFrame(data)
        df = df.sort_values("date").drop_duplicates(subset=["date"], keep="last")

        csv_path = data_dir / f"{indicator_id}.csv"
        df.to_csv(csv_path, index=False)

        hasher = hashlib.sha256()
        with open(csv_path, 'rb') as f:
            for chunk in iter(lambda: f.read(8192), b''):
                hasher.update(chunk)
        sha256 = hasher.hexdigest()

        meta_path = data_dir / f"{indicator_id}.meta.json"
        meta_json = {
            "indicator_id": indicator_id,
            "sha256": sha256,
            "rows": len(df),
            "last_updated": datetime.now(timezone.utc).isoformat(),
            "source": meta.source.value if hasattr(meta.source, 'value') else str(meta.source),
            "frequency": meta.frequency.value if hasattr(meta.frequency, 'value') else str(meta.frequency),
        }
        with open(meta_path, 'w', encoding='utf-8') as f:
            json.dump(meta_json, f, indent=2, ensure_ascii=False)

        return sha256


# Global instance
poller = ExternalPoller()