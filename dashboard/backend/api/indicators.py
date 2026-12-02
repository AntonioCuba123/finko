from fastapi import APIRouter, HTTPException, Query
from typing import List, Optional
from services.data_loader import data_loader
from models.schemas import IndicatorData, IndicatorListResponse


router = APIRouter(prefix="/api", tags=["indicators"])


@router.get("/indicators", response_model=IndicatorListResponse)
async def list_indicators(
    source: Optional[str] = Query(None, description="Filter by source"),
    frequency: Optional[str] = Query(None, description="Filter by frequency"),
):
    """Get all indicators with their data"""
    indicators = data_loader.load_all_indicators()

    if source:
        indicators = [i for i in indicators if i.meta.source.value == source]
    if frequency:
        indicators = [i for i in indicators if i.meta.frequency.value == frequency]

    return IndicatorListResponse(
        indicators=indicators,
        count=len(indicators),
    )


@router.get("/indicators/{indicator_id}", response_model=IndicatorData)
async def get_indicator(indicator_id: str):
    """Get single indicator by ID"""
    data = data_loader.load_indicator_data(indicator_id)
    if not data:
        raise HTTPException(status_code=404, detail=f"Indicator {indicator_id} not found")
    return data


@router.get("/indicators/{indicator_id}/latest")
async def get_latest_value(indicator_id: str):
    """Get only the latest value for an indicator"""
    data = data_loader.load_indicator_data(indicator_id)
    if not data or not data.data:
        raise HTTPException(status_code=404, detail=f"No data for {indicator_id}")

    latest = data.data[-1]
    previous = data.data[-2] if len(data.data) > 1 else None

    return {
        "indicator_id": indicator_id,
        "latest": {
            "date": latest.date,
            "value": latest.value,
        },
        "previous": {
            "date": previous.date,
            "value": previous.value,
        } if previous else None,
        "unit": data.meta.unit,
        "last_updated": data.last_updated.isoformat(),
        "freshness": data.freshness.model_dump(),
    }


@router.get("/indicators/{indicator_id}/history")
async def get_indicator_history(
    indicator_id: str,
    limit: int = Query(100, ge=1, le=10000),
    offset: int = Query(0, ge=0),
):
    """Get historical data with pagination"""
    data = data_loader.load_indicator_data(indicator_id)
    if not data:
        raise HTTPException(status_code=404, detail=f"Indicator {indicator_id} not found")

    total = len(data.data)
    paginated = data.data[offset:offset + limit]

    return {
        "indicator_id": indicator_id,
        "data": [d.model_dump() for d in paginated],
        "pagination": {
            "total": total,
            "limit": limit,
            "offset": offset,
            "has_more": offset + limit < total,
        },
        "meta": data.meta.model_dump(),
    }