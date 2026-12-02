"""Rutas, constantes y utilidades compartidas."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


DEFAULT_USER_AGENT = (
    "SinapsisInvestigacion/1.0 "
    "(mapa de APIs publicas; sin cuenta ni clave; investigacion)"
)


@dataclass(frozen=True)
class Paths:
    """Rutas del proyecto. Permite apuntar a un directorio temporal en tests."""

    root: Path

    @property
    def registry(self) -> Path:
        return self.root / "registry"

    @property
    def sources(self) -> Path:
        return self.registry / "sources.yaml"

    @property
    def indicators(self) -> Path:
        return self.registry / "indicators.yaml"

    @property
    def data(self) -> Path:
        return self.root / "data"

    @property
    def raw(self) -> Path:
        return self.data / "raw"

    @property
    def evidence(self) -> Path:
        return self.root / "evidence"

    @property
    def runs(self) -> Path:
        return self.evidence / "runs"

    @property
    def bodies(self) -> Path:
        return self.evidence / "bodies"

    @property
    def docs(self) -> Path:
        return self.root / "docs"

    @classmethod
    def default(cls) -> "Paths":
        return cls(Path(__file__).resolve().parents[2])

    def ensure(self) -> None:
        for directory in (self.data, self.raw, self.evidence, self.runs, self.bodies, self.docs):
            directory.mkdir(parents=True, exist_ok=True)


def user_agent() -> str:
    return os.getenv("SINAPSIS_USER_AGENT", DEFAULT_USER_AGENT)


def request_timeout() -> float:
    return float(os.getenv("SINAPSIS_TIMEOUT", "60"))


def probe_timeout() -> float:
    """Timeout de cada consulta del smoke test (segundos). Mas corto que el de extraccion:
    una fuente caida no debe retrasar la publicacion de las demas."""
    return float(os.getenv("SINAPSIS_PROBE_TIMEOUT", "20"))


# Tamano maximo de cuerpo que se guarda como evidencia en los smoke tests.
MAX_EVIDENCE_BODY = int(os.getenv("SINAPSIS_MAX_BODY", "65536"))
