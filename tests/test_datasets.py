"""Datos abiertos (finko.fyi/datos): que sale, que no y con que cita."""

import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "dashboard" / "backend"))

import export_datasets  # noqa: E402
from export_datasets import write_datasets  # noqa: E402

ATTR = {
    "source_name": "Banco Central de Reserva del Perú (BCRPData)",
    "source_url": "https://estadisticas.bcrp.gob.pe/",
    "license": "Reproducción con cita",
    "license_url": "https://estadisticas.bcrp.gob.pe/condiciones",
}


def item(indicator_id, data, frequency="mensual"):
    return {
        "meta": {"id": indicator_id, "name": f"Serie {indicator_id}", "unit": "%", "frequency": frequency},
        "data": data,
        "attribution": ATTR,
    }


def test_exports_csv_catalog_and_licenses(tmp_path, monkeypatch):
    monkeypatch.setattr(export_datasets, "EXCLUDED", {"intl_com_cobre": "Precio LME: licencia de la London Metal Exchange sin revisar"})
    indicators = [
        item("pe_tc_sbs_venta", [{"date": "2026-11-29", "value": 3.38}, {"date": "2026-11-30", "value": None}], "diaria"),
        item("intl_com_cobre", [{"date": "2026-10-01", "value": 480.0}]),
        item("intl_pib_per_crecimiento", [{"date": "2025-01-01", "value": 3.1}, {"date": "2026-01-01", "value": 2.9}]),
    ]
    result = write_datasets(indicators, tmp_path, generated_at="2026-12-02T17:00:00+00:00")

    # LME stays out; IMF keeps only closed years; null values are skipped.
    assert result["excluidas"] == ["intl_com_cobre"]
    with (tmp_path / "finko-indicadores.csv").open(encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
    assert {r["serie_id"] for r in rows} == {"pe_tc_sbs_venta", "intl_pib_per_crecimiento"}
    assert [r["fecha"] for r in rows if r["serie_id"] == "intl_pib_per_crecimiento"] == ["2025-01-01"]
    assert len([r for r in rows if r["serie_id"] == "pe_tc_sbs_venta"]) == 1

    catalog = json.loads((tmp_path / "catalogo.json").read_text(encoding="utf-8"))
    by_id = {s["id"]: s for s in catalog["series"]}
    assert "Banco Central de Reserva del Perú" in by_id["pe_tc_sbs_venta"]["cita"]
    assert by_id["intl_pib_per_crecimiento"]["hasta"] == "2025-01-01"
    assert "proyecciones" in by_id["intl_pib_per_crecimiento"]["nota"]
    assert catalog["excluidas"][0]["id"] == "intl_com_cobre"

    licenses = (tmp_path / "LICENCIAS.md").read_text(encoding="utf-8")
    assert "intl_com_cobre" in licenses and "London Metal Exchange" in licenses
    assert "<script" not in (tmp_path / "index.html").read_text(encoding="utf-8")


def test_metals_come_from_world_bank_not_lme():
    import yaml

    registry = Path(__file__).resolve().parents[1] / "registry" / "indicators.yaml"
    indicators = {i["id"]: i for i in yaml.safe_load(registry.read_text(encoding="utf-8"))["indicators"]}
    for metal in ("cobre", "estano", "plomo", "zinc", "niquel"):
        assert indicators[f"intl_com_{metal}"]["source"] == "worldbank_pink_sheet"
    assert export_datasets.EXCLUDED == {}


def test_datos_page_links_to_colab_from_public_repo():
    from export_datasets import COLAB_URL

    assert COLAB_URL.startswith("https://colab.research.google.com/github/AntonioCuba123/finko/blob/main/")
    assert COLAB_URL.endswith("site/public/datos/finko-indicadores.ipynb")
