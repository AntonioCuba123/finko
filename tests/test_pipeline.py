from __future__ import annotations

import csv
import json
from datetime import datetime
from io import BytesIO
from pathlib import Path

import pytest
from openpyxl import Workbook

from sinapsis.client import HttpResponse
from sinapsis.config import Paths
from sinapsis.pipeline import FetchError, fetch_indicator, render_request, resolve_window
from sinapsis.registry import load_and_validate

FIXTURES = Path(__file__).parent / "fixtures"


class FakeClient:
    def __init__(self, bodies: list[str | bytes]):
        self.bodies = bodies
        self.calls: list[tuple[str, dict | None]] = []

    def get(self, url, *, params=None, headers=None, timeout=None):
        self.calls.append((url, params))
        body = self.bodies.pop(0) if len(self.bodies) > 1 else self.bodies[0]
        if isinstance(body, str):
            body = body.encode("utf-8")
        return HttpResponse(
            url=url,
            status=200,
            headers={"Content-Type": "application/json; charset=utf-8"},
            body=body,
            elapsed_ms=7,
            fetched_at="2026-11-10T17:00:00+00:00",
        )


def fixture(name: str) -> str:
    return (FIXTURES / name).read_text(encoding="utf-8")


def pink_sheet_workbook() -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Monthly Prices"
    for row in [
        ["World Bank Commodity Price Data"],
        ["monthly prices"],
        ["nominal USD"],
        ["Updated"],
        [None, "Cocoa", "Coffee, Arabica", "Fish meal"],
        [None, "($/kg)", "($/kg)", "($/mt)"],
        ["2025M12", 4.1, 3.9, 1500],
        ["2026M01", 4.3, 4.0, 1550],
    ]:
        sheet.append(row)
    buffer = BytesIO()
    workbook.save(buffer)
    workbook.close()
    return buffer.getvalue()


def spec(indicator_id: str):
    _, indicators = load_and_validate()
    return next(item for item in indicators if item["id"] == indicator_id)


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def coinbase_candle(day: str, close: float) -> list[float | int]:
    timestamp = int(datetime.fromisoformat(f"{day}T00:00:00+00:00").timestamp())
    return [timestamp, close - 1, close + 1, close, close, 1]


def test_resolve_window_explicit():
    assert resolve_window({}, "2024-01-01", "2024-12-31") == ("2024-01-01", "2024-12-31")


def test_resolve_window_lookback():
    start, end = resolve_window({"lookback_days": 10}, None, "2024-01-31")
    assert end == "2024-01-31"
    assert start == "2024-01-21"


def test_resolve_window_invalid():
    with pytest.raises(FetchError):
        resolve_window({}, "2024-02-01", "2024-01-01")


def test_render_request_bcrp_dates():
    url, params = render_request(spec("pe_tc_sbs_venta"), "2024-01-02", "2024-01-10")
    assert url.endswith("/PD04640PD/json/2024-01-02/2024-01-10/esp")
    assert params == {}


def test_render_request_computes_years():
    url, params = render_request(spec("intl_pib_per_crecimiento"), "2020-01-01", "2024-12-31")
    assert params["startPeriod"] == "2020"
    assert params["endPeriod"] == "2024"
    assert url.endswith("IMF.RES/WEO/+/PER.NGDP_RPCH.A")


def test_fetch_series_writes_csv_and_meta(tmp_path):
    paths = Paths(tmp_path)
    paths.ensure()
    client = FakeClient([fixture("bcrp_daily.json")])

    record = fetch_indicator(
        spec("pe_tc_sbs_venta"),
        client,
        paths,
        start="2024-01-01",
        end="2024-01-10",
    )

    rows = read_csv(paths.data / "pe_tc_sbs_venta.csv")
    assert record["rows"] == 3
    assert rows[0]["date"] == "2024-01-02"
    assert rows[1]["value"] == "3.738"

    meta = json.loads((paths.data / "pe_tc_sbs_venta.meta.json").read_text(encoding="utf-8"))
    assert meta["http_status"] == 200
    assert meta["window"] == {"start": "2024-01-01", "end": "2024-01-10"}
    assert len(meta["sha256"]) == 64
    assert meta["series_titles"][0].endswith("- Venta")


def test_fetch_worldbank_pink_sheet_resolves_and_saves_workbook(tmp_path):
    paths = Paths(tmp_path)
    paths.ensure()
    workbook_url = (
        "https://thedocs.worldbank.org/en/doc/example/related/"
        "CMO-Historical-Data-Monthly.xlsx"
    )
    page = f'<a href="{workbook_url}">Monthly prices</a>'
    client = FakeClient([page, pink_sheet_workbook()])

    record = fetch_indicator(
        spec("intl_com_cafe_arabica"),
        client,
        paths,
        start="2026-01-01",
        end="2026-01-31",
    )

    rows = read_csv(paths.data / "intl_com_cafe_arabica.csv")
    meta = json.loads(
        (paths.data / "intl_com_cafe_arabica.meta.json").read_text(encoding="utf-8")
    )
    assert record["rows"] == 1
    assert rows[0]["date"] == "2026-01-01"
    assert rows[0]["value"] == "4.0"
    assert meta["request_url"] == workbook_url
    assert meta["discovery_url"] == "https://www.worldbank.org/en/research/commodity-markets"
    assert meta["raw_file"].endswith(".xlsx")
    assert len(client.calls) == 2


def test_fetch_coinbase_candles_paginates_and_deduplicates(tmp_path):
    paths = Paths(tmp_path)
    paths.ensure()
    client = FakeClient(
        [
            json.dumps(
                [
                    coinbase_candle("2024-10-26", 66),
                    coinbase_candle("2024-01-01", 42),
                    coinbase_candle("2023-12-31", 1),
                ]
            ),
            json.dumps(
                [
                    coinbase_candle("2024-10-27", 67),
                    coinbase_candle("2024-10-26", 66),
                ]
            ),
        ]
    )

    record = fetch_indicator(
        spec("intl_crypto_btc_usd"),
        client,
        paths,
        start="2024-01-01",
        end="2024-10-27",
    )

    rows = read_csv(paths.data / "intl_crypto_btc_usd.csv")
    meta = json.loads((paths.data / "intl_crypto_btc_usd.meta.json").read_text(encoding="utf-8"))
    assert [row["date"] for row in rows] == ["2024-01-01", "2024-10-26", "2024-10-27"]
    assert [row["value"] for row in rows] == ["42.0", "66.0", "67.0"]
    assert record["pages"] == 2
    assert len(meta["raw_files"]) == 2
    assert client.calls[0][1]["start"] == "2024-01-01T00:00:00Z"
    assert client.calls[0][1]["end"] == "2024-10-26T23:59:59Z"
    assert client.calls[1][1]["start"] == "2024-10-27T00:00:00Z"


def test_fetch_table_paginates(tmp_path):
    paths = Paths(tmp_path)
    paths.ensure()
    page2 = json.dumps(
        {
            "records": [{"ANIO": "2020", "MES": "10", "VALOR_SAD": "10.0"}],
            "result": {"include_total": "123018"},
            "next": None,
        }
    )
    client = FakeClient([fixture("mef_datastore.json"), page2])

    record = fetch_indicator(
        spec("pe_deuda_atendida_mef"),
        client,
        paths,
        start="2024-01-01",
        end="2024-12-31",
        max_records=100,
    )

    rows = read_csv(paths.data / "pe_deuda_atendida_mef.csv")
    assert record["pages"] == 2
    assert len(rows) == 3
    assert rows[-1]["MES"] == "10"
    assert len(client.calls) == 2


def test_fetch_rejects_http_error(tmp_path):
    paths = Paths(tmp_path)
    paths.ensure()

    class ErrorClient:
        def get(self, url, **kwargs):
            return HttpResponse(
                url=url,
                status=403,
                headers={"Content-Type": "text/html"},
                body=b"forbidden",
                elapsed_ms=1,
                fetched_at="2026-11-10T17:00:00+00:00",
            )

    with pytest.raises(FetchError, match="HTTP 403"):
        fetch_indicator(spec("pe_tc_sbs_venta"), ErrorClient(), paths, start="2024-01-01", end="2024-01-10")
