import sys
from datetime import date
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "dashboard" / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from models.schemas import DataPoint, IndicatorFrequency  # noqa: E402
from services.data_loader import compute_observation_freshness  # noqa: E402


def _point(period: str) -> DataPoint:
    return DataPoint(date=period, value=1)


def test_daily_freshness_uses_latest_available_date_and_grace_period():
    stale = compute_observation_freshness(
        [_point("2026-11-10"), _point("2026-11-19")],
        IndicatorFrequency.DIARIA,
        today=date(2026, 12, 1),
    )
    still_fresh = compute_observation_freshness(
        [_point("2026-11-24")],
        IndicatorFrequency.DIARIA,
        today=date(2026, 12, 1),
    )

    assert (stale.latest_date, stale.age_days, stale.status) == ("2026-11-19", 12, "stale")
    assert (still_fresh.age_days, still_fresh.status) == (7, "fresh")


def test_monthly_annual_irregular_and_future_freshness():
    today = date(2026, 12, 1)

    monthly = compute_observation_freshness(
        [_point("2026-10-01")], IndicatorFrequency.MENSUAL, today=today
    )
    annual = compute_observation_freshness(
        [_point("2025-01-01")], IndicatorFrequency.ANUAL, today=today
    )
    stale_annual = compute_observation_freshness(
        [_point("2024-01-01")], IndicatorFrequency.ANUAL, today=today
    )
    # Two months of publication lag is normal (e.g. BCRP trade balance); three is not.
    lagged_monthly = compute_observation_freshness(
        [_point("2026-09-01")], IndicatorFrequency.MENSUAL, today=today
    )
    stale_monthly = compute_observation_freshness(
        [_point("2026-08-01")], IndicatorFrequency.MENSUAL, today=today
    )
    irregular = compute_observation_freshness(
        [_point("2026-11-30")], IndicatorFrequency.IRREGULAR, today=today
    )
    future = compute_observation_freshness(
        [_point("2031-01-01")], IndicatorFrequency.ANUAL, today=today
    )

    assert (monthly.age_days, monthly.status) == (31, "fresh")
    assert annual.status == "fresh"
    assert stale_annual.status == "stale"
    assert lagged_monthly.status == "fresh"
    assert stale_monthly.status == "stale"
    assert irregular.status == "unknown"
    assert (future.latest_date, future.age_days, future.status) == ("2031-01-01", None, "future")


def test_freshness_without_parseable_dates_is_unknown():
    freshness = compute_observation_freshness(
        [_point("unknown")],
        IndicatorFrequency.DIARIA,
        today=date(2026, 12, 1),
    )

    assert freshness.latest_date is None
    assert freshness.status == "unknown"
