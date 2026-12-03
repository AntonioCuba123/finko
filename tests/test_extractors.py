from __future__ import annotations

import json
from io import BytesIO
from pathlib import Path

import pytest
from openpyxl import Workbook

from sinapsis.extractors import (
    ExtractError,
    extract,
    extract_bcrp,
    extract_bcb_sgs,
    extract_coinbase_candles,
    extract_mef_datastore,
    extract_sdmx_csv,
    extract_sdmx_json,
    extract_worldbank,
    extract_worldbank_pink_sheet,
    parse_number,
    period_to_date,
)

FIXTURES = Path(__file__).parent / "fixtures"


def load(name: str) -> str:
    return (FIXTURES / name).read_text(encoding="utf-8")


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("3.738", 3.738),
        ("-0.55", -0.55),
        ("1,234.5", 1234.5),
        ("1,5", 1.5),
        ("n.d.", None),
        ("", None),
        (None, None),
        ("N/A", None),
        ("texto", None),
    ],
)
def test_parse_number(raw, expected):
    assert parse_number(raw) == expected


@pytest.mark.parametrize(
    ("label", "expected"),
    [
        ("02.Ene.24", "2024-01-02"),
        ("31.Dic.2026", "2026-12-31"),
        ("Ene.2024", "2024-01-01"),
        ("Set.2024", "2024-09-01"),
        ("2024", "2024-01-01"),
        ("I Trim.2024", "2024-01-01"),
        ("IV Trim.2024", "2024-10-01"),
        ("2024-2", "2024-04-01"),
        ("2024-02", "2024-02-01"),
        ("2024-Q3", "2024-07-01"),
        ("2026M11", "2026-11-01"),
        ("sin-formato", None),
    ],
)
def test_period_to_date(label, expected):
    assert period_to_date(label) == expected


def test_bcrp_daily_rows():
    result = extract_bcrp(load("bcrp_daily.json"), {"id": "pe_tc_sbs_venta"})
    assert result.meta["title"] == "Tipo de cambio"
    assert [row["date"] for row in result.rows] == ["2024-01-02", "2024-01-03", "2024-01-04"]
    assert result.rows[0]["value"] == ""
    assert result.rows[1]["value"] == pytest.approx(3.738)


def test_worldbank_sorts_and_keeps_nulls():
    result = extract_worldbank(load("worldbank.json"), {"id": "intl_pib_per_usd"})
    assert result.meta["last_updated"] == "2026-10-08"
    assert [row["date"] for row in result.rows] == ["2023-01-01", "2024-01-01"]
    assert result.rows[0]["value"] == ""
    assert result.rows[1]["value"] == pytest.approx(291751523018.903)


def test_worldbank_pink_sheet_selects_and_filters_series():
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
        ["2024M01", 4.2, 3.8, 1500],
        ["2024M02", "...", 4.0, 1550],
        ["2024M03", 5.1, 4.1, 1600],
    ]:
        sheet.append(row)
    buffer = BytesIO()
    workbook.save(buffer)
    workbook.close()

    result = extract_worldbank_pink_sheet(
        buffer.getvalue(),
        {
            "id": "intl_com_cafe_arabica",
            "series_name": "Coffee, Arabica",
            "_window": {"start": "2024-02-01", "end": "2024-02-29"},
        },
    )

    assert result.meta["unit"] == "($/kg)"
    assert result.rows == [
        {
            "series": "intl_com_cafe_arabica",
            "date": "2024-02-01",
            "period": "2024M02",
            "value": 4.0,
        }
    ]


def test_sdmx_csv():
    result = extract_sdmx_csv(load("ecb_exr.csv"), {"id": "intl_tc_usd_eur"})
    assert len(result.rows) == 2
    assert result.rows[0]["date"] == "2024-01-01"
    assert result.rows[1]["value"] == pytest.approx(1.0788)


def test_sdmx_json():
    result = extract_sdmx_json(load("imf_sdmx.json"), {"id": "intl_pib_per_crecimiento"})
    assert result.meta["dimensions"]["COUNTRY"] == "PER"
    assert [row["period"] for row in result.rows] == ["2023", "2024"]
    assert result.rows[1]["value"] == pytest.approx(3.331)


def test_sdmx_json_accepts_id_dimensions():
    payload = {
        "data": {
            "structures": [
                {
                    "dimensions": {
                        "series": [
                            {"id": "COUNTRY", "values": [{"id": "PER"}]},
                            {"id": "INDICATOR", "values": [{"id": "NGDP_RPCH"}]},
                            {"id": "FREQUENCY", "values": [{"id": "A"}]},
                        ],
                        "observation": [
                            {"id": "TIME_PERIOD", "values": [{"value": "2024"}]}
                        ],
                    }
                }
            ],
            "dataSets": [{"series": {"0:0:0": {"observations": {"0": ["3.3"]}}}}],
        }
    }
    result = extract_sdmx_json(json.dumps(payload), {"id": "x"})
    assert result.meta["dimensions"] == {
        "COUNTRY": "PER",
        "INDICATOR": "NGDP_RPCH",
        "FREQUENCY": "A",
    }
    assert result.rows[0]["value"] == pytest.approx(3.3)


def test_bcb_dates():
    result = extract_bcb_sgs(load("bcb_sgs.json"), {"id": "intl_tc_usd_brl"})
    assert result.rows[0]["date"] == "2026-11-04"
    assert result.rows[-1]["value"] == pytest.approx(5.5013)


def test_coinbase_candles_sort_filter_and_use_close():
    payload = [
        [1795910400, 90, 100, 95, 98, 1],
        [1795824000, 85, 96, 90, 95, 2],
        [1795737600, 80, 90, 85, 89, 3],
    ]

    result = extract_coinbase_candles(
        json.dumps(payload),
        {"id": "intl_crypto_btc_usd", "_window": {"start": "2026-11-28", "end": "2026-11-29"}},
    )

    assert [row["date"] for row in result.rows] == ["2026-11-28", "2026-11-29"]
    assert [row["value"] for row in result.rows] == [95, 98]


def test_mef_table_and_pagination():
    result = extract_mef_datastore(load("mef_datastore.json"), {"id": "pe_deuda_atendida_mef"})
    assert result.meta["total"] == "123018"
    assert result.meta["next"].endswith("offset=2")
    assert result.columns == [
        "ANIO",
        "MES",
        "TIPO_DEUDA",
        "MONEDA",
        "VALOR_SAD",
        "FECHA_CORTE",
        "CAMPO_EXTRA",
        "date",
        "value",
    ]
    assert len(result.rows) == 2
    assert result.rows[0]["date"] == "2020-09-30"
    assert result.rows[0]["value"] == pytest.approx(37.01)


def test_bcrp_trims_trailing_empty():
    payload = {
        "config": {"title": "Tipo de cambio", "series": [{"name": "Venta"}]},
        "periods": [
            {"name": "10.Nov.26", "values": ["3.421"]},
            {"name": "11.Nov.26", "values": ["3.414"]},
            {"name": "12.Nov.26", "values": [""]},
            {"name": "13.Nov.26", "values": [""]},
        ],
    }
    result = extract_bcrp(json.dumps(payload), {"id": "pe_tc_sbs_venta"})
    assert [row["date"] for row in result.rows] == ["2026-11-10", "2026-11-11"]
    assert result.meta["trimmed_trailing"] == 2


def test_unknown_extractor():
    with pytest.raises(ExtractError):
        extract("nope", "{}", {})


def test_bcrp_bad_payload():
    with pytest.raises(ExtractError):
        extract_bcrp(json.dumps({"config": {}}), {"id": "x"})


def test_bcrp_combine_difference_publishes_exports_minus_imports():
    from sinapsis.extractors import extract_bcrp

    text = '{"config":{"title":"Balanza","series":[{"name":"X"},{"name":"M"}]},"periods":[{"name":"Sep.2026","values":["10000.5","6325.5"]},{"name":"Oct.2026","values":["n.d.","n.d."]}]}'
    result = extract_bcrp(text, {"id": "pe_balanza_comercial", "combine": "difference"})
    assert [(r["date"], r["value"]) for r in result.rows] == [("2026-09-01", 3675.0)]
