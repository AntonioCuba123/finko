import asyncio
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
from services import poller as poller_module  # noqa: E402


def test_coinbase_poll_preserves_and_updates_history(monkeypatch):
    meta = IndicatorMeta(
        id="intl_crypto_btc_usd",
        name="Bitcoin",
        source=IndicatorSource.COINBASE,
        extractor="coinbase_candles",
        frequency=IndicatorFrequency.DIARIA,
        unit="USD",
    )
    current = IndicatorData(
        meta=meta,
        data=[
            DataPoint(date="2015-01-14", value=200),
            DataPoint(date="2026-11-30", value=90000),
        ],
    )
    saved = {}
    poller = poller_module.ExternalPoller()

    async def fetch(_indicator_id, _meta):
        return [
            {"date": "2026-11-30", "value": 90500},
            {"date": "2026-12-01", "value": 91000},
        ]

    async def save(_indicator_id, data, _meta):
        saved["data"] = data

    monkeypatch.setattr(poller, "_fetch_from_source", fetch)
    monkeypatch.setattr(poller, "_save_indicator_data", save)
    monkeypatch.setattr(poller_module.data_loader, "load_indicator_data", lambda _id: current)
    monkeypatch.setattr(poller_module.data_loader, "refresh_indicator", lambda _id: None)

    try:
        asyncio.run(poller.poll_indicator(meta.id, meta))
    finally:
        asyncio.run(poller.client.aclose())

    assert saved["data"] == [
        {"date": "2015-01-14", "value": 200},
        {"date": "2026-11-30", "value": 90500},
        {"date": "2026-12-01", "value": 91000},
    ]


def test_coinbase_candles_are_polled_daily():
    poller = poller_module.ExternalPoller()

    try:
        assert poller._get_poll_interval(
            IndicatorFrequency.DIARIA,
            "coinbase_candles",
        ) == 24 * 60 * 60
    finally:
        asyncio.run(poller.client.aclose())


def test_probe_timeout_is_short_and_configurable(monkeypatch):
    from sinapsis.config import probe_timeout

    monkeypatch.delenv("SINAPSIS_PROBE_TIMEOUT", raising=False)
    assert probe_timeout() == 20.0
    monkeypatch.setenv("SINAPSIS_PROBE_TIMEOUT", "5")
    assert probe_timeout() == 5.0
