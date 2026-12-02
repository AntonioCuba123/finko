import math
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1] / "dashboard" / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from models.schemas import (  # noqa: E402
    DataPoint,
    IndicatorData,
    IndicatorFrequency,
    IndicatorMeta,
    IndicatorSource,
)
from services.forecasting import (  # noqa: E402
    ForecastEligibilityError,
    ForecastService,
)


def _month_start(year: int, month_offset: int) -> str:
    month_index = year * 12 + month_offset
    return f"{month_index // 12:04d}-{month_index % 12 + 1:02d}-01"


def _indicator(
    indicator_id: str = "intl_com_cacao",
    frequency: IndicatorFrequency = IndicatorFrequency.MENSUAL,
    observation_count: int = 36,
) -> IndicatorData:
    points = [
        DataPoint(
            date=_month_start(2020, index),
            value=100 + index * 0.4 + math.sin(index * math.pi / 6) * 8,
        )
        for index in range(observation_count)
    ]
    return IndicatorData(
        meta=IndicatorMeta(
            id=indicator_id,
            name="Serie mensual de prueba",
            source=IndicatorSource.WORLD_BANK_PINK_SHEET,
            extractor="worldbank_pink_sheet",
            frequency=frequency,
            unit="USD/kg",
        ),
        data=points,
    )


def test_forecast_returns_three_months_and_validated_intervals():
    result = ForecastService().forecast(_indicator())

    assert [point.date for point in result.forecasts] == [
        "2023-01-01",
        "2023-02-01",
        "2023-03-01",
    ]
    assert result.validation_folds == 4
    assert result.observations == 36
    assert result.model_scores
    assert all(
        point.lower_80 <= point.forecast <= point.upper_80
        for point in result.forecasts
    )


def test_forecast_rejects_non_monthly_and_non_pilot_series():
    service = ForecastService()

    with pytest.raises(ForecastEligibilityError, match="mensuales"):
        service.forecast(
            _indicator(frequency=IndicatorFrequency.ANUAL)
        )
    with pytest.raises(ForecastEligibilityError, match="piloto"):
        service.forecast(_indicator(indicator_id="intl_pib_per_usd"))


def test_forecast_rejects_missing_months():
    indicator = _indicator()
    indicator.data.pop(12)

    with pytest.raises(ForecastEligibilityError, match="meses faltantes"):
        ForecastService().forecast(indicator)
