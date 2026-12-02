from fastapi import APIRouter, HTTPException
from starlette.concurrency import run_in_threadpool

from models.schemas import ForecastAvailabilityResponse, ForecastResponse
from services.data_loader import data_loader
from services.forecasting import ForecastEligibilityError, forecast_service

router = APIRouter(prefix="/api/forecasts", tags=["forecasts"])


@router.get("/available", response_model=ForecastAvailabilityResponse)
async def list_forecastable_indicators():
    """List monthly indicators included in the projection pilot."""
    indicators = data_loader.load_all_indicators()
    return forecast_service.availability(indicators)


@router.get("/{indicator_id}", response_model=ForecastResponse)
async def get_forecast(indicator_id: str):
    """Return a validated three-month forecast for a pilot indicator."""
    indicator = data_loader.load_indicator_data(indicator_id)
    if indicator is None:
        raise HTTPException(status_code=404, detail=f"Indicator {indicator_id} not found")

    try:
        return await run_in_threadpool(forecast_service.forecast, indicator)
    except ForecastEligibilityError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
