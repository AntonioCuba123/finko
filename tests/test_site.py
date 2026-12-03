from __future__ import annotations

import json
import shutil

from sinapsis.config import Paths
from datetime import datetime, timezone

from sinapsis.site import build_site_data, write_site_data


def _project(tmp_path):
    project = Paths.default()
    shutil.copytree(project.registry, tmp_path / "registry")
    paths = Paths(tmp_path)
    paths.ensure()
    return paths


def _smoke(paths, run_id, started_at, records):
    body = {"run_id": run_id, "kind": "smoke", "started_at": started_at, "summary": {}, "records": records}
    (paths.runs / f"{run_id}-smoke.json").write_text(json.dumps(body), encoding="utf-8")


def test_site_data_has_status_licenses_and_no_series_values(tmp_path):
    paths = _project(tmp_path)
    _smoke(paths, "20261101T000000Z", "2026-11-01T00:00:00+00:00", [
        {"source_id": "bcrp", "ok": True, "status": 200, "elapsed_ms": 500},
        {"source_id": "mef", "ok": True, "status": 200, "elapsed_ms": 900},
        {"source_id": "fuente_retirada", "ok": True, "status": 200},
    ])
    _smoke(paths, "20261102T000000Z", "2026-11-02T00:00:00+00:00", [
        {"source_id": "bcrp", "ok": True, "status": 200, "elapsed_ms": 400},
        {"source_id": "mef", "ok": False, "status": 0, "error": "timeout"},
        {"source_id": "fuente_retirada", "ok": False, "status": 500},
    ])
    _smoke(paths, "20261102T010000Z", "2026-11-02T01:00:00+00:00", [
        {"source_id": "mef", "ok": False, "status": 0, "error": "timeout"},
    ])

    data = build_site_data(paths, generated_at=datetime(2026, 11, 2, 2, tzinfo=timezone.utc))
    by_id = {source["id"]: source for source in data["sources"]}

    assert data["summary"]["sources"] == len(data["sources"])
    assert data["summary"]["last_check_at"] == "2026-11-02T01:00:00+00:00"
    assert data["summary"]["oldest_check_at"] == "2026-11-02T00:00:00+00:00"
    assert by_id["bcrp"]["last_check"]["elapsed_ms"] == 400
    assert by_id["bcrp"]["license"]["redistribution"] == "Con cita"
    assert "fuente_retirada" not in by_id

    assert [change["source_id"] for change in data["changes"]] == ["mef"]
    assert data["changes"][0]["at"] == "2026-11-02T00:00:00+00:00"
    assert data["changes"][0]["confirmed_at"] == "2026-11-02T01:00:00+00:00"
    assert data["changes"][0]["to"] == {"ok": False, "http": 0}
    assert by_id["mef"]["state"] == "caido"
    assert by_id["bcrp"]["state"] == "operativo"

    text = json.dumps(data)
    assert "sha256" not in text and "body_file" not in text and '"value"' not in text


def test_write_site_data_creates_json(tmp_path):
    paths = _project(tmp_path)
    target = write_site_data(paths, tmp_path / "out" / "status.json")
    data = json.loads(target.read_text(encoding="utf-8"))
    assert data["schema"] == 1
    assert data["changes"] == []


def test_probe_url_change_is_not_a_source_change(tmp_path):
    paths = _project(tmp_path)
    _smoke(paths, "20261101T000000Z", "2026-11-01T00:00:00+00:00", [
        {"source_id": "mef", "ok": False, "status": 400, "url": "https://example.test/search"},
    ])
    _smoke(paths, "20261102T000000Z", "2026-11-02T00:00:00+00:00", [
        {"source_id": "mef", "ok": True, "status": 200, "url": "https://example.test/search?resource_id=1"},
    ])
    _smoke(paths, "20261103T000000Z", "2026-11-03T00:00:00+00:00", [
        {"source_id": "mef", "ok": False, "status": 0, "url": "https://example.test/search?resource_id=1"},
    ])
    _smoke(paths, "20261104T000000Z", "2026-11-04T00:00:00+00:00", [
        {"source_id": "mef", "ok": False, "status": 0, "url": "https://example.test/search?resource_id=1"},
    ])

    changes = build_site_data(paths)["changes"]

    assert [(change["at"], change["to"]["http"]) for change in changes] == [("2026-11-03T00:00:00+00:00", 0)]


def test_each_source_reports_how_many_indicators_it_feeds(tmp_path):
    paths = _project(tmp_path)
    data = build_site_data(paths)
    by_id = {source["id"]: source for source in data["sources"]}

    assert sum(source["indicators"] for source in data["sources"]) == data["summary"]["indicators"]
    assert by_id["bcrp"]["indicators"] > by_id["mef"]["indicators"] >= 1
    assert by_id["sbs"]["indicators"] == 0


NOW = datetime(2026, 12, 2, 12, tzinfo=timezone.utc)


def _states(paths):
    data = build_site_data(paths, generated_at=NOW)
    return {source["id"]: source["state"] for source in data["sources"]}, data


def test_single_failure_is_unconfirmed_and_not_a_change(tmp_path):
    paths = _project(tmp_path)
    _smoke(paths, "20261202T090000Z", "2026-12-02T09:00:00+00:00", [{"source_id": "bcrp", "ok": True, "status": 200}])
    _smoke(paths, "20261202T100000Z", "2026-12-02T10:00:00+00:00", [{"source_id": "bcrp", "ok": False, "status": 500}])
    _smoke(paths, "20261202T110000Z", "2026-12-02T11:00:00+00:00", [{"source_id": "bcrp", "ok": True, "status": 200}])
    _smoke(paths, "20261202T113000Z", "2026-12-02T11:30:00+00:00", [{"source_id": "mef", "ok": False, "status": 0}])

    states, data = _states(paths)

    assert states["bcrp"] == "operativo"
    assert states["mef"] == "sin_confirmar"
    assert data["changes"] == []


def test_recovery_after_confirmed_outage_is_recorded(tmp_path):
    paths = _project(tmp_path)
    for hour, ok in [(8, True), (9, False), (10, False), (11, True)]:
        _smoke(paths, f"20261202T{hour:02d}0000Z", f"2026-12-02T{hour:02d}:00:00+00:00",
               [{"source_id": "bcrp", "ok": ok, "status": 200 if ok else 500}])

    states, data = _states(paths)

    assert states["bcrp"] == "operativo"
    assert [(c["at"], c["to"]["ok"]) for c in data["changes"]] == [
        ("2026-12-02T11:00:00+00:00", True),
        ("2026-12-02T09:00:00+00:00", False),
    ]


def test_old_checks_are_stale_and_do_not_count_as_responding(tmp_path):
    paths = _project(tmp_path)
    _smoke(paths, "20261125T000000Z", "2026-11-25T00:00:00+00:00", [{"source_id": "mef", "ok": True, "status": 200}])
    _smoke(paths, "20261202T110000Z", "2026-12-02T11:00:00+00:00", [{"source_id": "bcrp", "ok": True, "status": 200}])

    states, data = _states(paths)

    assert states["mef"] == "sin_datos_recientes"
    assert data["summary"]["fresh"] == 1
    assert data["summary"]["responding"] == 1
    assert data["summary"]["oldest_check_at"] == "2026-11-25T00:00:00+00:00"


def test_provider_status_weak_probe_and_blocked_page(tmp_path):
    paths = _project(tmp_path)
    official = lambda state: {"components": [{"name": "x", "status": state}], "error": ""}  # noqa: E731
    _smoke(paths, "20261202T110000Z", "2026-12-02T11:00:00+00:00", [
        {"source_id": "dlocal_pe", "ok": True, "status": 400, "provider_status": official("under_maintenance")},
        {"source_id": "payu_pe", "ok": True, "status": 404, "provider_status": official("partial_outage")},
        {"source_id": "mercadopago_pe", "ok": False, "status": 401, "provider_status": official("major_outage")},
        {"source_id": "kushki_pe", "ok": True, "status": 403},
        {"source_id": "bcrp", "ok": False, "status": 403, "expected": [200], "content_type": "text/html; charset=utf-8"},
    ])

    states, _ = _states(paths)

    assert states["dlocal_pe"] == "mantenimiento"
    assert states["payu_pe"] == "degradado"
    assert states["mercadopago_pe"] == "caida_oficial"
    assert states["kushki_pe"] == "senal_debil"
    assert states["bcrp"] == "bloqueado"
    assert states["culqi"] == "sin_prueba"  # monitored, but never checked in these runs


def test_stale_or_partial_data_is_not_written(tmp_path):
    from datetime import timedelta

    import pytest

    from sinapsis.site import StaleDataError, freshness_problems

    paths = _project(tmp_path)
    target = tmp_path / "out" / "status.json"
    _smoke(paths, "20261125T000000Z", "2026-11-25T00:00:00+00:00", [{"source_id": "bcrp", "ok": True, "status": 200}])

    with pytest.raises(StaleDataError) as error:
        write_site_data(paths, target, max_age=timedelta(hours=2))
    assert not target.exists()
    assert any("chequeo mas reciente" in problem for problem in error.value.problems)

    data = build_site_data(paths, generated_at=datetime(2026, 11, 25, 1, tzinfo=timezone.utc))
    problems = freshness_problems(data, max_age=timedelta(hours=2))
    assert len(problems) == 1 and "fuentes probadas" in problems[0]  # reciente, pero solo 1 fuente
    assert freshness_problems(data, max_age=timedelta(hours=2), min_fresh_ratio=0) == []


def test_availability_counts_checks_in_last_14_days(tmp_path):
    paths = _project(tmp_path)
    _smoke(paths, "20261101T000000Z", "2026-11-01T00:00:00+00:00", [
        {"source_id": "mef", "ok": False, "status": 0},  # older than 14 days: ignored
    ])
    for hour, ok in enumerate([True, True, True, False]):
        _smoke(paths, f"20261120T0{hour}0000Z", f"2026-11-20T0{hour}:00:00+00:00", [
            {"source_id": "mef", "ok": ok, "status": 200 if ok else 0},
            {"source_id": "bcrp", "ok": True, "status": 200},
        ])

    data = build_site_data(paths, generated_at=datetime(2026, 11, 20, 5, tzinfo=timezone.utc))
    by_id = {source["id"]: source for source in data["sources"]}
    assert by_id["mef"]["availability"] == {"days": 14, "checks": 4, "ok": 3, "pct": 75.0}
    assert by_id["bcrp"]["availability"]["pct"] == 100.0
    never = [s for s in data["sources"] if not s["monitored"]]
    assert all(s["availability"] is None for s in never)


def test_every_monitored_source_says_what_the_probe_reaches(tmp_path):
    paths = _project(tmp_path)
    data = build_site_data(paths, generated_at=datetime(2026, 11, 20, tzinfo=timezone.utc))
    by_id = {source["id"]: source for source in data["sources"]}
    assert by_id["bcrp"]["probe_target"] == "datos"
    assert by_id["bbva_pe"]["probe_target"] == "portal"
    assert "no la API" in by_id["bcp"]["probe_target_label"]
    assert by_id["culqi"]["probe_target"] == "credenciales"
    assert all(s["probe_target_label"] for s in data["sources"] if s["monitored"])


def test_write_site_data_prerenders_home_for_crawlers(tmp_path):
    paths = _project(tmp_path)
    public = tmp_path / "public"
    (public / "data").mkdir(parents=True)
    (public / "index.html").write_text(
        '<html><body><div id="root"><!--prerender:start-->viejo<!--prerender:end--></div></body></html>',
        encoding="utf-8",
    )
    write_site_data(paths, public / "data" / "status.json")
    html = (public / "index.html").read_text(encoding="utf-8")
    assert "viejo" not in html
    assert "<h1>finKO" in html and "BBVA" in html and "probamos la página del portal" in html
    write_site_data(paths, public / "data" / "status.json")  # idempotent
    assert (public / "index.html").read_text(encoding="utf-8").count("<h1>finKO") == 1


def test_prerender_escapes_names():
    from sinapsis.prerender import render_static

    html = render_static({"scopes": [{"id": "x", "label": "X"}], "sources": [{"id": "a", "name": "<b>A & B</b>", "scope": "x"}]})
    assert "&lt;b&gt;A &amp; B&lt;/b&gt;" in html
