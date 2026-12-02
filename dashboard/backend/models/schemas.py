from pydantic import BaseModel, Field
from typing import Optional, List, Literal
from datetime import datetime, timezone
from enum import Enum


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class IndicatorFrequency(str, Enum):
    DIARIA = "diaria"
    MENSUAL = "mensual"
    ANUAL = "anual"
    IRREGULAR = "irregular"


class IndicatorSource(str, Enum):
    BCRP = "bcrp"
    MEF = "mef"
    WORLD_BANK = "worldbank"
    WORLD_BANK_PINK_SHEET = "worldbank_pink_sheet"
    IMF = "imf"
    ECB = "ecb"
    BIS = "bis"
    BCB_SGS = "bcb_sgs"
    COINBASE = "coinbase"


class IndicatorStatus(str, Enum):
    VERIFIED = "verified"
    POR_REVISAR = "por_revisar"
    DEGRADED = "degraded"
    FAILED = "failed"


class DataPoint(BaseModel):
    date: str
    value: float


class ObservationFreshness(BaseModel):
    latest_date: Optional[str] = None
    age_days: Optional[int] = None
    status: Literal["fresh", "stale", "unknown", "future"] = "unknown"


class IndicatorMeta(BaseModel):
    id: str
    name: str
    source: IndicatorSource
    extractor: str
    frequency: IndicatorFrequency
    unit: str
    status: IndicatorStatus = IndicatorStatus.VERIFIED
    series: Optional[str] = None
    verified_title: Optional[str] = None
    lookback_days: Optional[int] = None
    resource_id: Optional[str] = None
    series_name: Optional[str] = None
    request: Optional[dict] = None


class IndicatorData(BaseModel):
    meta: IndicatorMeta
    data: List[DataPoint]
    last_updated: datetime = Field(default_factory=_utcnow)
    sha256: Optional[str] = None
    freshness: ObservationFreshness = Field(default_factory=ObservationFreshness)
    # Where the series came from: "rastro", "rastro+local" (older history from the
    # local CSV) or "local" (Rastro does not have it or could not be read).
    origin: Optional[str] = None


class WSMessage(BaseModel):
    type: Literal["init", "update", "heartbeat", "error", "pong"]
    payload: Optional[List[IndicatorData] | IndicatorData | dict] = None
    timestamp: datetime = Field(default_factory=_utcnow)


class IndicatorListResponse(BaseModel):
    indicators: List[IndicatorData]
    count: int
    timestamp: datetime = Field(default_factory=_utcnow)


class ForecastPoint(BaseModel):
    date: str
    forecast: float
    lower_80: float
    upper_80: float


class ForecastModelScore(BaseModel):
    model: str
    mae: Optional[float] = None
    mase: Optional[float] = None
    folds: int
    available: bool
    detail: Optional[str] = None


class ForecastResponse(BaseModel):
    indicator_id: str
    name: str
    unit: str
    selected_model: str
    observations: int
    history_start: str
    history_end: str
    validation_folds: int
    history: List[DataPoint]
    model_scores: List[ForecastModelScore]
    forecasts: List[ForecastPoint]
    generated_at: datetime = Field(default_factory=_utcnow)


class ForecastAvailability(BaseModel):
    indicator_id: str
    name: str
    unit: str
    observations: int
    last_observed_date: Optional[str] = None
    available: bool
    reason: Optional[str] = None


class ForecastAvailabilityResponse(BaseModel):
    indicators: List[ForecastAvailability]
    count: int


class NewsTopic(str, Enum):
    PERU = "peru"
    MARKETS = "markets"
    INDUSTRIAL_METALS = "industrial-metals"
    PRECIOUS_METALS = "precious-metals"
    ENERGY = "energy"
    AGRICULTURE_FISHING = "agriculture-fishing"


class NewsArticle(BaseModel):
    title: str
    url: str
    domain: str
    published_at: Optional[datetime] = None
    language: Optional[str] = None
    source_country: Optional[str] = None


class NewsResponse(BaseModel):
    topic: NewsTopic
    articles: List[NewsArticle]
    fetched_at: datetime
    stale: bool = False


class HealthResponse(BaseModel):
    status: str
    timestamp: datetime = Field(default_factory=_utcnow)
    connections: int
    indicators_loaded: int