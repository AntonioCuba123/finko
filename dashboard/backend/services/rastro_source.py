"""Read indicator series from Rastro (rastro-appsperu, ADR-0027).

Rastro is the data layer: its app ``macro-financiero-internacional`` ingests the
macro indicators into Neon (table ``macro_indicators``, same ids as
registry/indicators.yaml). The dashboard reads them from there and keeps the
local CSVs only as backfill for history Rastro does not cover yet, or for
indicators Rastro does not ingest.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Optional, Protocol
from urllib.parse import urlsplit, urlunsplit

logger = logging.getLogger(__name__)

RASTRO_DATABASE = "macro_financiero_internacional"


@dataclass(frozen=True)
class RastroSeries:
    points: list[tuple[str, float]]  # (ISO date, value), oldest first
    fetched_at: Optional[datetime]
    checksum: Optional[str]


class SeriesSource(Protocol):
    def fetch(self, indicator_id: str) -> Optional[RastroSeries]: ...


def resolve_database_url(explicit: str = "", env_file: str = "") -> Optional[str]:
    """Explicit URL first; otherwise the Neon URL Rastro's MCP uses, pointed at the macro database.

    Rastro keeps one database per app and rewrites the database name per app;
    we do the same so no credential is copied into this repo.
    """

    if explicit:
        return explicit
    path = Path(env_file).expanduser() if env_file else None
    if not path or not path.exists():
        return None
    match = re.search(r"^NEON_DATABASE_URL=(.+)$", path.read_text(encoding="utf-8"), re.M)
    if not match:
        return None
    parts = urlsplit(match.group(1).strip().strip('"').strip("'"))
    return urlunsplit((parts.scheme, parts.netloc, f"/{RASTRO_DATABASE}", parts.query, ""))


class RastroSource:
    def __init__(self, database_url: str, connect_timeout: int = 10):
        self._url = database_url
        self._timeout = connect_timeout

    def fetch(self, indicator_id: str) -> Optional[RastroSeries]:
        """Non-null observations for one indicator, or None if Rastro cannot be read."""
        import psycopg2

        try:
            with psycopg2.connect(self._url, connect_timeout=self._timeout) as conn, conn.cursor() as cur:
                cur.execute(
                    "SELECT period_date, value FROM macro_indicators "
                    "WHERE indicator_id = %s AND value IS NOT NULL ORDER BY period_date",
                    (indicator_id,),
                )
                points = [(row[0].isoformat(), float(row[1])) for row in cur.fetchall()]
                cur.execute(
                    "SELECT fetched_at, checksum FROM raw_macro_batches "
                    "WHERE indicator_id = %s ORDER BY fetched_at DESC LIMIT 1",
                    (indicator_id,),
                )
                batch = cur.fetchone()
        except Exception as exc:  # network, auth or schema: fall back to local data
            # Never log the URL: it carries the credential.
            logger.warning("Rastro unavailable for %s: %s", indicator_id, type(exc).__name__)
            return None
        return RastroSeries(
            points=points,
            fetched_at=batch[0] if batch else None,
            checksum=batch[1] if batch else None,
        )


def merge_series(
    rastro: Optional[RastroSeries],
    local: list[tuple[str, float]],
) -> tuple[list[tuple[str, float]], str]:
    """Rastro wins on every date it covers; local data fills older history and any
    newer dates Rastro has not picked up yet (so the freshest observation always shows).

    Returns the merged points and their origin: "rastro", "rastro+local" or "local".
    """

    if not rastro or not rastro.points:
        return local, "local"
    first_rastro = rastro.points[0][0]
    last_rastro = rastro.points[-1][0]
    older = [(day, value) for day, value in local if day < first_rastro]
    newer = [(day, value) for day, value in local if day > last_rastro]
    origin = "rastro+local" if older or newer else "rastro"
    return older + list(rastro.points) + newer, origin
