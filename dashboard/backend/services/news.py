import asyncio
import html
import json
import logging
import re
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import httpx

from models.schemas import NewsArticle, NewsResponse, NewsTopic

logger = logging.getLogger(__name__)

GDELT_DOC_URL = "https://api.gdeltproject.org/api/v2/doc/doc"
# GDELT asks for at most one request every ~5 seconds per IP and answers 429
# beyond that. Two grouped queries refreshed every 30 minutes stay far below it.
CACHE_TTL_SECONDS = 1800
MIN_REQUEST_INTERVAL_SECONDS = 6.0
MAX_ARTICLES = 50
MAX_RECORDS_PER_QUERY = 250
TRACKING_PARAMETERS = {"fbclid", "gclid"}
DEFAULT_CACHE_PATH = Path(__file__).resolve().parents[1] / "cache" / "news.json"

# Each GDELT query feeds several dashboard topics; articles are then assigned to
# topics locally by matching their titles (TOPIC_TITLE_PATTERNS).
GROUP_QUERIES = {
    "peru": (
        "sourcecountry:Peru AND "
        '(inflation OR "consumer price" OR "exchange rate" OR dollar OR BCRP OR debt '
        'OR currency OR "interest rate" OR "monetary policy")'
    ),
    "commodities": (
        '(copper OR zinc OR tin OR lead OR nickel OR gold OR silver OR WTI OR "crude oil" '
        'OR petroleum OR coffee OR cacao OR cocoa OR fishmeal OR "fish meal") '
        "AND (price OR mining OR export OR energy OR Peru)"
    ),
}

TOPIC_GROUP = {
    NewsTopic.PERU: "peru",
    NewsTopic.MARKETS: "peru",
    NewsTopic.INDUSTRIAL_METALS: "commodities",
    NewsTopic.PRECIOUS_METALS: "commodities",
    NewsTopic.ENERGY: "commodities",
    NewsTopic.AGRICULTURE_FISHING: "commodities",
}

TOPIC_TITLE_KEYWORDS = {
    NewsTopic.PERU: (
        "inflation", "inflación", "consumer price", "ipc", "gdp", "pbi",
        "exchange rate", "tipo de cambio", "dollar", "dólar", "bcrp",
        "banco central", "debt", "deuda", "bonds", "bonos", "interest rate",
        "tasa de interés", "tasa de interes", "agriculture", "agricultura",
    ),
    NewsTopic.MARKETS: (
        "exchange rate", "tipo de cambio", "currency", "dollar", "dólar",
        "bcrp", "interest rate", "tasa de interés", "tasa de interes",
        "monetary policy", "política monetaria",
    ),
    NewsTopic.INDUSTRIAL_METALS: (
        "copper", "cobre", "zinc", "tin", "estaño", "estano", "lead",
        "plomo", "nickel", "níquel", "niquel",
    ),
    NewsTopic.PRECIOUS_METALS: ("gold", "oro", "silver", "plata"),
    NewsTopic.ENERGY: (
        "wti", "crude oil", "oil price", "petróleo", "petroleo", "energy",
        "energía", "energia",
    ),
    NewsTopic.AGRICULTURE_FISHING: (
        "coffee", "café", "cafe", "cocoa", "cacao", "fishmeal",
        "fish meal", "harina de pescado",
    ),
}

# Whole-word matching: short keywords such as "tin" or "lead" must not match
# inside "continue" or "leadership".
TOPIC_TITLE_PATTERNS = {
    topic: re.compile(
        r"\b(?:" + "|".join(re.escape(keyword) for keyword in keywords) + r")\b",
        re.IGNORECASE,
    )
    for topic, keywords in TOPIC_TITLE_KEYWORDS.items()
}


class NewsProviderError(Exception):
    """Raised when GDELT cannot provide a valid article response."""


@dataclass
class _CachedGroup:
    records: list[object]
    fetched_at: datetime


class NewsService:
    def __init__(
        self,
        client: httpx.AsyncClient | None = None,
        cache_ttl_seconds: int = CACHE_TTL_SECONDS,
        min_request_interval: float = 0.0,
        cache_path: Path | None = None,
    ):
        self._client = client
        self._owns_client = client is None
        self._cache_ttl = timedelta(seconds=cache_ttl_seconds)
        self._min_interval = min_request_interval
        self._cache_path = cache_path
        self._groups: dict[str, _CachedGroup] = {}
        self._group_locks = {group: asyncio.Lock() for group in GROUP_QUERIES}
        self._provider_lock = asyncio.Lock()
        self._blocked_until: datetime | None = None
        self._last_request: float | None = None
        self._load_cache()

    async def close(self) -> None:
        if self._client is not None and self._owns_client:
            await self._client.aclose()
            self._client = None

    async def get_news(self, topic: NewsTopic) -> NewsResponse:
        group = TOPIC_GROUP[topic]
        cached = self._groups.get(group)
        if not self._is_fresh(cached):
            async with self._group_locks[group]:
                cached = self._groups.get(group)
                if not self._is_fresh(cached):
                    try:
                        records = await self._fetch_records(group)
                    except NewsProviderError:
                        if cached:
                            logger.warning("GDELT unavailable; returning stale %s news", topic.value)
                            return self._response(topic, cached, stale=True)
                        raise
                    cached = _CachedGroup(records=records, fetched_at=datetime.now(timezone.utc))
                    self._groups[group] = cached
                    self._save_cache()
        return self._response(topic, cached, stale=False)

    def _is_fresh(self, cached: _CachedGroup | None) -> bool:
        return cached is not None and cached.fetched_at + self._cache_ttl > datetime.now(timezone.utc)

    def _response(self, topic: NewsTopic, cached: _CachedGroup, stale: bool) -> NewsResponse:
        return NewsResponse(
            topic=topic,
            articles=self._normalize_articles(cached.records, topic),
            fetched_at=cached.fetched_at,
            stale=stale,
        )

    async def _fetch_records(self, group: str) -> list[object]:
        async with self._provider_lock:
            now = datetime.now(timezone.utc)
            if self._blocked_until and self._blocked_until > now:
                raise NewsProviderError(
                    "GDELT está limitando solicitudes; vuelve a intentarlo más tarde."
                )
            if self._client is None:
                self._client = httpx.AsyncClient(
                    timeout=20,
                    headers={"User-Agent": "SinapsisDashboard/0.1"},
                )
            # Space consecutive requests: the two groups are often requested together.
            if self._last_request is not None and self._min_interval > 0:
                wait = self._min_interval - (time.monotonic() - self._last_request)
                if wait > 0:
                    await asyncio.sleep(wait)

            try:
                response = await self._client.get(
                    GDELT_DOC_URL,
                    params={
                        "query": GROUP_QUERIES[group],
                        "mode": "artlist",
                        "format": "json",
                        "timespan": "24h",
                        "sort": "datedesc",
                        "maxrecords": MAX_RECORDS_PER_QUERY,
                    },
                )
                response.raise_for_status()
                payload = response.json()
            except httpx.HTTPStatusError as exc:
                status = exc.response.status_code
                logger.warning("GDELT returned HTTP %s for group %s", status, group)
                if status == 429:
                    self._blocked_until = self._retry_after(exc.response)
                    self._save_cache()
                raise NewsProviderError(f"GDELT respondió con HTTP {status}.") from exc
            except (httpx.RequestError, ValueError) as exc:
                logger.warning("GDELT request failed for group %s: %s", group, exc)
                raise NewsProviderError(
                    "No se pudo consultar GDELT o su respuesta no era válida."
                ) from exc
            finally:
                self._last_request = time.monotonic()

        if not isinstance(payload, dict) or not isinstance(payload.get("articles"), list):
            raise NewsProviderError("GDELT devolvió una respuesta con formato inesperado.")
        return payload["articles"]

    # Disk cache: a backend restart reuses the last answers instead of querying
    # GDELT again, and keeps honoring an active 429 block.
    def _load_cache(self) -> None:
        if self._cache_path is None or not self._cache_path.exists():
            return
        try:
            data = json.loads(self._cache_path.read_text(encoding="utf-8"))
            for group, entry in data.get("groups", {}).items():
                if group in GROUP_QUERIES and isinstance(entry.get("records"), list):
                    self._groups[group] = _CachedGroup(
                        records=entry["records"],
                        fetched_at=datetime.fromisoformat(entry["fetched_at"]),
                    )
            if data.get("blocked_until"):
                self._blocked_until = datetime.fromisoformat(data["blocked_until"])
        except (OSError, ValueError, TypeError, AttributeError, KeyError) as exc:
            logger.warning("Ignoring unreadable news cache %s: %s", self._cache_path, exc)

    def _save_cache(self) -> None:
        if self._cache_path is None:
            return
        data = {
            "groups": {
                group: {"fetched_at": cached.fetched_at.isoformat(), "records": cached.records}
                for group, cached in self._groups.items()
            },
            "blocked_until": self._blocked_until.isoformat() if self._blocked_until else None,
        }
        try:
            self._cache_path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self._cache_path.with_suffix(".tmp")
            tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            tmp.replace(self._cache_path)
        except OSError as exc:
            logger.warning("Could not write news cache %s: %s", self._cache_path, exc)

    @staticmethod
    def _retry_after(response: httpx.Response) -> datetime:
        retry_after = response.headers.get("Retry-After", "")
        now = datetime.now(timezone.utc)
        try:
            delay_seconds = max(1, int(retry_after))
        except ValueError:
            try:
                retry_at = parsedate_to_datetime(retry_after)
                if retry_at.tzinfo is None:
                    retry_at = retry_at.replace(tzinfo=timezone.utc)
                delay_seconds = max(1, int((retry_at - now).total_seconds()))
            except (TypeError, ValueError, OverflowError):
                delay_seconds = 60
        return now + timedelta(seconds=min(delay_seconds, 3600))

    @staticmethod
    def _normalize_articles(
        records: list[object],
        topic: NewsTopic,
    ) -> list[NewsArticle]:
        articles: list[NewsArticle] = []
        seen_urls: set[str] = set()
        pattern = TOPIC_TITLE_PATTERNS[topic]

        for record in records:
            if not isinstance(record, dict):
                continue

            title = " ".join(str(record.get("title") or "").split())
            raw_url = str(record.get("url") or "").strip()
            if not title or not raw_url or not pattern.search(html.unescape(title)):
                continue

            parsed_url = urlsplit(raw_url)
            if parsed_url.scheme.lower() not in {"http", "https"} or not parsed_url.netloc:
                continue

            query = [
                (key, value)
                for key, value in parse_qsl(parsed_url.query, keep_blank_values=True)
                if not key.lower().startswith("utm_") and key.lower() not in TRACKING_PARAMETERS
            ]
            canonical_url = urlunsplit((
                parsed_url.scheme.lower(),
                parsed_url.netloc.lower(),
                parsed_url.path.rstrip("/") or "/",
                urlencode(query, doseq=True),
                "",
            ))
            if canonical_url in seen_urls:
                continue
            seen_urls.add(canonical_url)

            domain = str(record.get("domain") or parsed_url.hostname or "").strip()
            language = NewsService._optional_text(record.get("language"))
            source_country = NewsService._optional_text(record.get("sourcecountry"))
            articles.append(NewsArticle(
                title=html.unescape(title),
                url=canonical_url,
                domain=domain,
                published_at=NewsService._parse_date(record.get("seendate")),
                language=language,
                source_country=source_country,
            ))

        articles.sort(
            key=lambda article: article.published_at or datetime.min.replace(tzinfo=timezone.utc),
            reverse=True,
        )
        return articles[:MAX_ARTICLES]

    @staticmethod
    def _optional_text(value: object) -> str | None:
        if not isinstance(value, str):
            return None
        normalized = value.strip()
        return normalized or None

    @staticmethod
    def _parse_date(value: object) -> datetime | None:
        if not isinstance(value, str) or not value.strip():
            return None
        normalized = value.strip()
        try:
            if len(normalized) == 16 and normalized.endswith("Z"):
                return datetime.strptime(normalized, "%Y%m%dT%H%M%SZ").replace(
                    tzinfo=timezone.utc
                )
            parsed = datetime.fromisoformat(normalized.replace("Z", "+00:00"))
            return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed
        except ValueError:
            return None


news_service = NewsService(
    min_request_interval=MIN_REQUEST_INTERVAL_SECONDS,
    cache_path=DEFAULT_CACHE_PATH,
)
