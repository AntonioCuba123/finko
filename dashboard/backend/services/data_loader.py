import os
import json
import hashlib
import calendar
from pathlib import Path
from typing import Dict, List, Optional
import pandas as pd
from datetime import date, datetime, timezone

from models.schemas import (
    DataPoint,
    IndicatorData,
    IndicatorFrequency,
    IndicatorMeta,
    IndicatorSource,
    IndicatorStatus,
    ObservationFreshness,
)
from config import settings
from services.rastro_source import RastroSource, SeriesSource, merge_series, resolve_database_url

MAX_OBSERVATION_AGE_DAYS = {
    IndicatorFrequency.DIARIA: 7,
    # Monthly series are published 1-2 months after the period closes (e.g. BCRP trade balance).
    IndicatorFrequency.MENSUAL: 75,
    IndicatorFrequency.ANUAL: 550,
}


def compute_observation_freshness(
    data_points: List[DataPoint],
    frequency: IndicatorFrequency,
    *,
    today: Optional[date] = None,
) -> ObservationFreshness:
    current_date = today or date.today()
    dates: list[date] = []
    for point in data_points:
        try:
            dates.append(date.fromisoformat(point.date[:10]))
        except ValueError:
            continue

    if not dates:
        return ObservationFreshness()

    latest_date = max(dates)
    if latest_date > current_date:
        return ObservationFreshness(latest_date=latest_date.isoformat(), status="future")

    period_end = latest_date
    if frequency == IndicatorFrequency.MENSUAL:
        if (latest_date.year, latest_date.month) == (current_date.year, current_date.month):
            period_end = current_date
        else:
            period_end = date(
                latest_date.year,
                latest_date.month,
                calendar.monthrange(latest_date.year, latest_date.month)[1],
            )
    elif frequency == IndicatorFrequency.ANUAL:
        period_end = (
            current_date
            if latest_date.year == current_date.year
            else date(latest_date.year, 12, 31)
        )

    age_days = (current_date - period_end).days
    max_age = MAX_OBSERVATION_AGE_DAYS.get(frequency)
    if max_age is None:
        return ObservationFreshness(
            latest_date=latest_date.isoformat(),
            age_days=age_days,
            status="unknown",
        )

    return ObservationFreshness(
        latest_date=latest_date.isoformat(),
        age_days=age_days,
        status="fresh" if age_days <= max_age else "stale",
    )


class DataLoader:
    def __init__(
        self,
        data_dir: Optional[str] = None,
        registry_dir: Optional[str] = None,
        rastro: Optional[SeriesSource] = None,
    ):
        self._rastro = rastro
        self.data_dir = Path(data_dir) if data_dir else settings.data_path
        self.registry_dir = Path(registry_dir) if registry_dir else settings.registry_path
        self._cache: Dict[str, IndicatorData] = {}
        self._indicators_meta: Dict[str, IndicatorMeta] = {}

    @property
    def loaded_count(self) -> int:
        return len(self._cache)

    @property
    def indicators_count(self) -> int:
        return len(self._indicators_meta)

    def load_indicators_meta(self) -> Dict[str, IndicatorMeta]:
        """Load indicator metadata from registry/indicators.yaml"""
        import yaml
        indicators_path = self.registry_dir / "indicators.yaml"
        if not indicators_path.exists():
            raise FileNotFoundError(f"Indicators registry not found: {indicators_path}")

        with open(indicators_path, 'r', encoding='utf-8') as f:
            registry = yaml.safe_load(f)

        meta_map = {}
        for ind in registry.get("indicators", []):
            status_raw = ind.get("status", "verified")
            try:
                status = IndicatorStatus(status_raw)
            except ValueError:
                status = IndicatorStatus.VERIFIED
            meta = IndicatorMeta(
                id=ind["id"],
                name=ind["name"],
                source=IndicatorSource(ind["source"]),
                extractor=ind["extractor"],
                frequency=IndicatorFrequency(ind["frequency"]),
                unit=ind["unit"],
                status=status,
                series=ind.get("series"),
                verified_title=ind.get("verified_title"),
                lookback_days=ind.get("lookback_days"),
                resource_id=ind.get("resource_id"),
                series_name=ind.get("series_name"),
                request=ind.get("request"),
            )
            meta_map[meta.id] = meta
            self._indicators_meta[meta.id] = meta

        return meta_map

    def load_indicator_data(self, indicator_id: str) -> Optional[IndicatorData]:
        """Load one indicator: Rastro first (ADR-0027), local CSV as backfill."""
        if indicator_id in self._cache:
            return self._cache[indicator_id]

        local = self._load_local(indicator_id)
        rastro = self._rastro.fetch(indicator_id) if self._rastro else None
        local_points = [(point.date, point.value) for point in local.data] if local else []
        merged, origin = merge_series(rastro, local_points)
        if not merged:
            return None

        meta = self._indicators_meta.get(indicator_id) or (local.meta if local else None)
        if meta is None:
            return None
        data_points = [DataPoint(date=day, value=value) for day, value in merged]
        indicator_data = IndicatorData(
            meta=meta,
            data=data_points,
            last_updated=(rastro.fetched_at if origin != "local" and rastro.fetched_at else datetime.now(timezone.utc)),
            sha256=(rastro.checksum if origin != "local" else (local.sha256 if local else None)),
            freshness=compute_observation_freshness(data_points, meta.frequency),
            freq_consistency=self._validate_frequency(indicator_id, data_points),
            origin=origin,
        )
        self._cache[indicator_id] = indicator_data
        return indicator_data

    def _load_local(self, indicator_id: str) -> Optional[IndicatorData]:
        """Load single indicator from the local CSV + meta.json (not cached)."""

        csv_path = self.data_dir / f"{indicator_id}.csv"
        meta_path = self.data_dir / f"{indicator_id}.meta.json"

        if not csv_path.exists():
            return None

        # Load CSV
        try:
            df = pd.read_csv(csv_path)
            if df.empty:
                return None

            # Handle different column names for MEF data
            if indicator_id == "pe_deuda_atendida_mef":
                # MEF data has different columns, try to find date and value columns
                date_col = None
                value_col = None
                for col in df.columns:
                    col_lower = col.lower()
                    if any(k in col_lower for k in ['fecha', 'date', 'periodo']):
                        date_col = col
                    if any(k in col_lower for k in ['valor', 'value', 'monto', 'amount']):
                        value_col = col
                if date_col and value_col:
                    df = df[[date_col, value_col]].rename(columns={date_col: 'date', value_col: 'value'})
                else:
                    # Use first two columns as fallback
                    if len(df.columns) >= 2:
                        df = df.iloc[:, :2].copy()
                        df.columns = ['date', 'value']
                    else:
                        return None

            # Ensure required columns exist
            if 'date' not in df.columns or 'value' not in df.columns:
                return None

            # Drop rows with NaN values
            df = df.dropna(subset=['date', 'value'])
            if df.empty:
                return None

            # Expect columns: date, value
            data_points = [
                DataPoint(date=str(row["date"]), value=float(row["value"]))
                for _, row in df.iterrows()
                if not pd.isna(row["value"])
            ]
        except Exception as e:
            print(f"Error loading CSV for {indicator_id}: {e}")
            return None

        # Validate frequency consistency
        freq_consistency = self._validate_frequency(indicator_id, data_points)

        # Load meta.json for sha256
        sha256 = None
        if meta_path.exists():
            try:
                with open(meta_path, 'r', encoding='utf-8') as f:
                    meta_json = json.load(f)
                    sha256 = meta_json.get("sha256")
            except Exception:
                pass

        # Get meta from registry
        meta = self._indicators_meta.get(indicator_id)
        if not meta:
            # Fallback: create basic meta
            meta = IndicatorMeta(
                id=indicator_id,
                name=indicator_id,
                source=IndicatorSource.BCRP,
                extractor="unknown",
                frequency=IndicatorFrequency.DIARIA,
                unit="unknown",
            )

        indicator_data = IndicatorData(
            meta=meta,
            data=data_points,
            last_updated=datetime.now(timezone.utc),
            sha256=sha256,
            freshness=compute_observation_freshness(data_points, meta.frequency),
            freq_consistency=freq_consistency,
        )

        return indicator_data

    def load_all_indicators(self) -> List[IndicatorData]:
        """Load all indicators that have CSV files"""
        if not self._indicators_meta:
            self.load_indicators_meta()

        results = []
        for indicator_id in self._indicators_meta.keys():
            data = self.load_indicator_data(indicator_id)
            if data:
                results.append(data)
        return results

    def get_latest_values(self) -> Dict[str, dict]:
        """Get latest value for each indicator for quick polling comparison"""
        results = {}
        for indicator_id in self._indicators_meta.keys():
            data = self.load_indicator_data(indicator_id)
            if data and data.data:
                latest = data.data[-1]
                results[indicator_id] = {
                    "date": latest.date,
                    "value": latest.value,
                }
        return results

    def compute_sha256(self, indicator_id: str) -> Optional[str]:
        """Compute SHA256 of CSV file"""
        csv_path = self.data_dir / f"{indicator_id}.csv"
        if not csv_path.exists():
            return None

        hasher = hashlib.sha256()
        with open(csv_path, 'rb') as f:
            for chunk in iter(lambda: f.read(8192), b''):
                hasher.update(chunk)
        return hasher.hexdigest()

    def refresh_indicator(self, indicator_id: str) -> Optional[IndicatorData]:
        """Force reload an indicator (clear cache and reload)"""
        if indicator_id in self._cache:
            del self._cache[indicator_id]
        return self.load_indicator_data(indicator_id)


    def _validate_frequency(self, indicator_id: str, data_points: list[DataPoint]) -> dict[str, str]:
        """Validate that the data frequency matches the reported frequency in metadata.

        Returns a dict with 'reported' and 'actual' frequency keys and a 'consistent' boolean.
        If there are fewer than 2 data points, consistency cannot be determined.
        """
        from datetime import datetime

        consistency = {
            "reported": "unknown",
            "actual": "unknown",
            "consistent": False,
        }

        if len(data_points) < 2:
            return consistency

        meta = self._indicators_meta.get(indicator_id)
        if not meta:
            return consistency

        reported_freq = meta.frequency.value if hasattr(meta.frequency, 'value') else str(meta.frequency)

        try:
            dates = []
            for dp in data_points:
                try:
                    d = datetime.fromisoformat(dp.date)
                    dates.append(d)
                except ValueError:
                    continue

            if len(dates) < 2:
                return consistency

            dates.sort()
            diffs = []
            for i in range(1, len(dates)):
                delta = dates[i] - dates[i - 1]
                diffs.append(delta.days)

            if not diffs:
                return consistency

            from collections import Counter
            diff_counter = Counter(diffs)
            most_common_diff = diff_counter.most_common(1)[0][0] if diff_counter else None

            if most_common_diff is not None:
                if most_common_diff <= 2:
                    actual_freq = "diaria"
                elif most_common_diff <= 35:
                    actual_freq = "mensual"
                elif most_common_diff <= 750:
                    actual_freq = "anual"
                else:
                    actual_freq = "irregular"

                consistency = {
                    "reported": reported_freq,
                    "actual": actual_freq,
                    "consistent": reported_freq == actual_freq,
                }
        except Exception:
            pass

        return consistency


# Global instance
def _rastro_source() -> Optional[RastroSource]:
    if not settings.rastro_enabled:
        return None
    url = resolve_database_url(settings.rastro_database_url, settings.rastro_env_file)
    if not url:
        print("[Rastro] Sin credencial de Rastro; el dashboard usa solo los CSV locales.")
        return None
    return RastroSource(url)


data_loader = DataLoader(rastro=_rastro_source())