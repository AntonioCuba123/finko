from __future__ import annotations

from copy import deepcopy

from sinapsis.config import Paths
from sinapsis.registry import RegistryError, load_and_validate, load_catalog, validate


def valid_source(**overrides):
    source = {
        "id": "demo",
        "name": "Demo",
        "scope": "peru",
        "status": "verified",
        "auth": "none",
        "license": {
            "name": "CC BY 4.0",
            "commercial_use": "allowed_with_attribution",
            "redistribution": "with_attribution",
        },
        "probe": {"url": "https://example.test/", "expect": [200], "severity": "warn", "target": "datos"},
    }
    source.update(overrides)
    return source


def valid_indicator(**overrides):
    indicator = {
        "id": "demo_ind",
        "name": "Demo indicador",
        "source": "demo",
        "extractor": "bcrp_json",
        "frequency": "mensual",
        "unit": "%",
        "status": "verified",
        "series": "PN01271PM",
        "request": {"url": "https://example.test/{series}/{start}/{end}"},
    }
    indicator.update(overrides)
    return indicator


def test_repository_catalog_is_valid():
    paths = Paths.default()
    sources, indicators = load_and_validate(paths)
    assert len(sources) >= 20
    assert len(indicators) >= 8
    assert {"bcrp", "mef", "worldbank", "imf"} <= {source["id"] for source in sources}


def test_duplicate_source_id():
    issues = validate([valid_source(), valid_source()], [])
    assert any("duplicado" in issue for issue in issues)


def test_invalid_scope_and_auth():
    issues = validate([valid_source(scope="marte", auth="magia")], [])
    assert any("scope invalido" in issue for issue in issues)
    assert any("auth invalido" in issue for issue in issues)


def test_license_must_exist():
    broken = valid_source()
    broken.pop("license")
    issues = validate([broken], [])
    assert any("license" in issue for issue in issues)


def test_indicator_source_must_exist():
    issues = validate([valid_source()], [valid_indicator(source="fantasma")])
    assert any("no existe en sources.yaml" in issue for issue in issues)


def test_unknown_extractor():
    issues = validate([valid_source()], [valid_indicator(extractor="excel_magico")])
    assert any("extractor desconocido" in issue for issue in issues)


def test_placeholder_without_value():
    indicator = valid_indicator(series="")
    indicator["request"] = {"url": "https://example.test/{series}/{start}/{end}"}
    issues = validate([valid_source()], [indicator])
    assert any("placeholder" in issue for issue in issues)


def test_computed_placeholders_are_allowed():
    indicator = valid_indicator()
    indicator["request"] = {"url": "https://example.test/{start_year}/{end_year}/{start}/{end}"}
    assert validate([valid_source()], [indicator]) == []


def test_load_catalog_reads_yaml():
    sources, indicators = load_catalog(Paths.default())
    assert all(isinstance(item, dict) for item in sources)
    assert all(isinstance(item, dict) for item in indicators)


def test_registry_error_lists_issues():
    error = RegistryError(["uno", "dos"])
    assert error.issues == ["uno", "dos"]
    assert "uno" in str(error)


def test_validation_does_not_mutate_input():
    source = valid_source()
    indicator = valid_indicator()
    snapshot = deepcopy((source, indicator))
    validate([source], [indicator])
    assert (source, indicator) == snapshot
