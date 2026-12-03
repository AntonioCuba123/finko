"""Dashboard reads indicators from Rastro first, local CSV only as backfill (ADR-0027)."""

import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "dashboard" / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from services.data_loader import DataLoader  # noqa: E402
from services.rastro_source import RastroSeries, merge_series, resolve_database_url  # noqa: E402

FETCHED = datetime(2026, 12, 1, 4, 49, tzinfo=timezone.utc)


class FakeRastro:
    def __init__(self, series):
        self.series = series
        self.calls = []

    def fetch(self, indicator_id):
        self.calls.append(indicator_id)
        return self.series.get(indicator_id)


def _loader(tmp_path, rastro, csv_rows):
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    lines = ["series,date,period,value"] + [f"pe_ipc_var_12m,{day},{day[:7]},{value}" for day, value in csv_rows]
    (data_dir / "pe_ipc_var_12m.csv").write_text("\n".join(lines) + "\n", encoding="utf-8")
    loader = DataLoader(data_dir=str(data_dir), registry_dir=str(ROOT / "registry"), rastro=rastro)
    loader.load_indicators_meta()
    return loader


def test_rastro_wins_on_overlap_and_csv_fills_older_history(tmp_path):
    rastro = FakeRastro({"pe_ipc_var_12m": RastroSeries(
        points=[("2026-09-01", 2.0), ("2026-10-01", 2.1)], fetched_at=FETCHED, checksum="abc",
    )})
    loader = _loader(tmp_path, rastro, [("2026-08-01", 1.8), ("2026-09-01", 9.9)])

    result = loader.load_indicator_data("pe_ipc_var_12m")

    assert [(p.date, p.value) for p in result.data] == [("2026-08-01", 1.8), ("2026-09-01", 2.0), ("2026-10-01", 2.1)]
    assert result.origin == "rastro+local"
    assert result.sha256 == "abc"
    assert result.last_updated == FETCHED


def test_falls_back_to_csv_when_rastro_is_unavailable_or_empty(tmp_path):
    loader = _loader(tmp_path, FakeRastro({}), [("2026-08-01", 1.8)])
    result = loader.load_indicator_data("pe_ipc_var_12m")
    assert result.origin == "local"
    assert [(p.date, p.value) for p in result.data] == [("2026-08-01", 1.8)]

    empty = RastroSeries(points=[], fetched_at=FETCHED, checksum="x")
    assert merge_series(empty, [("2026-08-01", 1.8)]) == ([("2026-08-01", 1.8)], "local")


def test_works_without_rastro_configured(tmp_path):
    loader = _loader(tmp_path, None, [("2026-08-01", 1.8)])
    assert loader.load_indicator_data("pe_ipc_var_12m").origin == "local"


def test_rastro_only_series_loads_without_a_csv(tmp_path):
    rastro = FakeRastro({"intl_tc_usd_brl": RastroSeries(points=[("2026-11-30", 5.3)], fetched_at=FETCHED, checksum="c")})
    loader = _loader(tmp_path, rastro, [("2026-08-01", 1.8)])
    result = loader.load_indicator_data("intl_tc_usd_brl")
    assert result.origin == "rastro"
    assert result.data[0].value == 5.3


def test_database_url_points_at_the_macro_database_without_copying_it(tmp_path):
    env = tmp_path / ".env"
    env.write_text("# comment\nNEON_DATABASE_URL=postgresql://u:p@host.neon.tech/neondb?sslmode=require\n", encoding="utf-8")

    assert resolve_database_url("", str(env)) == (
        "postgresql://u:p@host.neon.tech/macro_financiero_internacional?sslmode=require"
    )
    assert resolve_database_url("postgresql://explicit/db", str(env)) == "postgresql://explicit/db"
    assert resolve_database_url("", str(tmp_path / "missing.env")) is None


def test_newer_local_points_are_kept_after_rastro():
    rastro = RastroSeries(points=[("2026-11-27", 3.465), ("2026-11-30", 3.473)], fetched_at=FETCHED, checksum="x")
    local = [("2026-11-26", 3.48), ("2026-11-30", 9.9), ("2026-12-01", 3.476)]
    merged, origin = merge_series(rastro, local)
    assert merged == [("2026-11-26", 3.48), ("2026-11-27", 3.465), ("2026-11-30", 3.473), ("2026-12-01", 3.476)]
    assert origin == "rastro+local"
