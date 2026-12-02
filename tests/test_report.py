from __future__ import annotations

import shutil
from pathlib import Path

from sinapsis.config import Paths
from sinapsis.report import generate_all


def test_generate_all_documents(tmp_path):
    project = Paths.default()
    shutil.copytree(project.registry, tmp_path / "registry")
    paths = Paths(tmp_path)
    paths.ensure()

    outputs = generate_all(paths)

    assert set(outputs) == {"estado", "licencias", "indicadores", "indice"}
    estado = (paths.docs / "estado-fuentes.md").read_text(encoding="utf-8")
    licencias = (paths.docs / "matriz-licencias.md").read_text(encoding="utf-8")
    indicadores = (paths.docs / "indicadores-rastro.md").read_text(encoding="utf-8")

    assert "Estado de las fuentes" in estado
    assert "BCRP" in estado
    assert "Open Finance Brasil" in estado  # referencia regional de finanzas abiertas
    assert "Matriz de licencias" in licencias
    assert "Restringido" in licencias
    assert "Set de indicadores" in indicadores
    assert "pe_tc_sbs_venta" in indicadores
    assert (paths.evidence / "INDEX.md").exists()
