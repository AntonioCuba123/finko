"""Ejecuta la CLI sin instalar el paquete (util en Windows y en clones limpios)."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))

from sinapsis.cli import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
