"""Radar de pagos: probes POST, estado oficial del proveedor y su publicacion."""

from __future__ import annotations

import json
import shutil

from sinapsis.client import HttpError, HttpResponse
from sinapsis.config import Paths
from sinapsis.registry import load_and_validate, validate
from sinapsis.site import build_site_data
from sinapsis.smoke import probe_source, provider_status

from test_registry import valid_source


class FakeClient:
    """Answers by URL; records the method used for each request."""

    def __init__(self, answers):
        self.answers = answers
        self.calls = []

    def _answer(self, method, url):
        self.calls.append((method, url))
        answer = self.answers[url]
        if isinstance(answer, Exception):
            raise answer
        status, body = answer
        return HttpResponse(url=url, status=status, headers={"Content-Type": "application/json"}, body=body)

    def get(self, url, **_):
        return self._answer("GET", url)

    def request(self, method, url, **_):
        return self._answer(method, url)


SUMMARY = json.dumps({
    "page": {"url": "https://status.example.test"},
    "components": [
        {"name": "Peru", "status": "under_maintenance"},
        {"name": "Chile", "status": "major_outage"},
    ],
}).encode()


def test_repository_has_ten_payment_providers():
    sources, _ = load_and_validate(Paths.default())
    pagos = [source for source in sources if source["scope"] == "pagos"]
    assert len(pagos) == 10
    assert all(source["probe"].get("contains") or source["id"] == "niubiz" for source in pagos)


def test_registry_rejects_bad_probe_method_and_status_page():
    issues = validate([
        valid_source(probe={"url": "https://example.test/", "method": "DELETE"}),
    ], [])
    assert any("probe.method" in issue for issue in issues)

    issues = validate([
        valid_source(id="b", status_page={"url": "http://insecure.test", "components": []}),
    ], [])
    assert any("status_page.url" in issue for issue in issues)
    assert any("status_page.components" in issue for issue in issues)


def test_probe_uses_post_and_reads_only_the_listed_components(tmp_path):
    source = valid_source(
        id="pay",
        scope="pagos",
        status="commercial_only",
        probe={"url": "https://api.example.test/auth", "method": "post", "expect": [400], "contains": "AccessKey"},
        status_page={"url": "https://status.example.test/api/v2/summary.json", "components": ["Peru", "Missing"]},
    )
    client = FakeClient({
        "https://api.example.test/auth": (400, b'{"field": "AccessKey"}'),
        "https://status.example.test/api/v2/summary.json": (200, SUMMARY),
    })

    outcome = probe_source(source, client, Paths(tmp_path), identifier="t", save_evidence=False)

    assert ("POST", "https://api.example.test/auth") in client.calls
    assert outcome.ok
    assert outcome.provider_status["components"] == [
        {"name": "Peru", "status": "under_maintenance"},
        {"name": "Missing", "status": "not_found"},
    ]


def test_unreadable_status_page_is_reported_not_raised():
    client = FakeClient({"https://status.example.test/x.json": HttpError("timeout")})
    result = provider_status({"url": "https://status.example.test/x.json", "components": ["Peru"]}, client)
    assert result["components"] == []
    assert "timeout" in result["error"]


def test_status_json_contract_for_rastro(tmp_path):
    """Rastro reads shared sources from status.json (ADR-0027); these fields must not disappear."""
    shutil.copytree(Paths.default().registry, tmp_path / "registry")
    paths = Paths(tmp_path)
    paths.ensure()
    records = [{"source_id": sid, "ok": True, "status": 200, "elapsed_ms": 100, "url": f"https://x.test/{sid}"}
               for sid in ("bcrp", "mef", "smv", "pnda")]
    body = {"run_id": "r1", "kind": "smoke", "started_at": "2026-12-02T01:00:00+00:00", "summary": {}, "records": records}
    (paths.runs / "r1-smoke.json").write_text(json.dumps(body), encoding="utf-8")

    data = build_site_data(paths)

    assert data["schema"] == 1
    assert {"generated_at", "sources", "changes"} <= set(data)
    shared = {item["id"]: item for item in data["sources"] if item["id"] in ("bcrp", "mef", "smv", "pnda")}
    assert set(shared) == {"bcrp", "mef", "smv", "pnda"}
    for item in shared.values():
        assert {"id", "name", "scope", "last_check"} <= set(item)
        assert {"at", "ok", "http", "elapsed_ms", "error", "provider_status"} <= set(item["last_check"])


def test_site_publishes_provider_status_next_to_our_check(tmp_path):
    shutil.copytree(Paths.default().registry, tmp_path / "registry")
    paths = Paths(tmp_path)
    paths.ensure()
    official = {"url": "https://status.mercadopago.com/api/v2/summary.json", "error": "",
                "components": [{"name": "Online Payments MPE", "status": "operational"}]}
    body = {"run_id": "r1", "kind": "smoke", "started_at": "2026-12-02T01:00:00+00:00", "summary": {}, "records": [
        {"source_id": "mercadopago_pe", "ok": True, "status": 401, "elapsed_ms": 600,
         "url": "https://api.mercadopago.com/v1/payment_methods", "provider_status": official},
    ]}
    (paths.runs / "r1-smoke.json").write_text(json.dumps(body), encoding="utf-8")

    data = build_site_data(paths)
    mp = next(item for item in data["sources"] if item["id"] == "mercadopago_pe")

    assert mp["scope_label"] == "Pagos en Perú"
    assert mp["status_page"] == "https://status.mercadopago.com/api/v2/summary.json"
    assert mp["last_check"]["provider_status"] == official
    assert "pagos" in [scope["id"] for scope in data["scopes"]]
