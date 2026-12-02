"""Interfaz de linea de comandos."""

from __future__ import annotations

import argparse
from datetime import timedelta
import sys
from typing import Sequence

from .client import Client, HttpError
from .config import Paths, probe_timeout
from .evidence import rebuild_index, save_run
from .pipeline import FetchError, fetch_indicator
from .registry import RegistryError, load_and_validate
from .report import generate_all
from .site import StaleDataError, write_site_data
from .smoke import run_smoke


def _force_utf8() -> None:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass


def _cmd_validate(args: argparse.Namespace) -> int:
    paths = Paths.default()
    try:
        sources, indicators = load_and_validate(paths)
    except RegistryError as exc:
        print("Catalogo invalido:")
        for issue in exc.issues:
            print(f"  - {issue}")
        return 1
    except FileNotFoundError as exc:
        print(f"Error: {exc}")
        return 1

    print(f"Catalogo valido: {len(sources)} fuentes, {len(indicators)} indicadores.")
    return 0


def _cmd_smoke(args: argparse.Namespace) -> int:
    paths = Paths.default()
    try:
        sources, _ = load_and_validate(paths)
    except RegistryError as exc:
        print("Catalogo invalido:")
        for issue in exc.issues:
            print(f"  - {issue}")
        return 1

    paths.ensure()
    # probe_source already retries once after a pause; client-level retries on top of that
    # turned a dead source into 6 waits of 60 s (the MEF outage stretched publishing to 15+ min).
    with Client(timeout=probe_timeout(), retries=0) as client:
        outcomes, summary, identifier = run_smoke(
            sources,
            client,
            paths,
            save_evidence=not args.no_bodies,
            only=args.only,
        )

    if not outcomes:
        print("No hay fuentes con probe definido para los filtros indicados.")
        return 2

    print(f"Smoke test: {summary['total']} fuentes · corrida {identifier}")
    for outcome in outcomes:
        mark = "OK  " if outcome.ok else "FALLO"
        detail = outcome.error or outcome.content_type or ""
        # Sin respuesta no hay latencia (elapsed_ms es None): mostrar un guion en vez de romper.
        elapsed = "—" if outcome.elapsed_ms is None else outcome.elapsed_ms
        print(
            f"{mark} {outcome.source_id:<16} {outcome.status:>4} "
            f"{elapsed:>6} ms  {detail[:70]}"
        )

    print(
        f"\nResumen: {summary['ok']} ok, {summary['failed']} fallos, "
        f"{summary['drift']} drift ({summary['critical_drift']} critico)"
    )
    print(f"Evidencia: evidence/runs/{identifier}-smoke.json · indice en evidence/INDEX.md")

    if args.fail_on == "any" and summary["failed"]:
        return 1
    if args.fail_on == "critical" and summary["critical_drift"]:
        return 1
    return 0


def _cmd_fetch(args: argparse.Namespace) -> int:
    paths = Paths.default()
    try:
        _, indicators = load_and_validate(paths)
    except RegistryError as exc:
        print("Catalogo invalido:")
        for issue in exc.issues:
            print(f"  - {issue}")
        return 1

    by_id = {indicator["id"]: indicator for indicator in indicators}
    if args.all:
        selected = [item for item in indicators if item.get("status") == "verified"]
    elif args.indicator:
        missing = [item for item in args.indicator if item not in by_id]
        if missing:
            print(f"Indicadores desconocidos: {', '.join(missing)}")
            return 2
        selected = [by_id[item] for item in args.indicator]
    else:
        print("Indica --all o --indicator <id>. Ver docs/indicadores-rastro.md.")
        return 2

    paths.ensure()
    records = []
    failures = 0

    with Client() as client:
        for indicator in selected:
            try:
                record = fetch_indicator(
                    indicator,
                    client,
                    paths,
                    start=args.start,
                    end=args.end,
                    max_records=args.max_records,
                )
                record["ok"] = True
                print(
                    f"OK    {record['indicator_id']:<24} {record['rows']:>5} filas  "
                    f"{record['window']['start']} → {record['window']['end']}"
                )
            except FetchError as exc:
                failures += 1
                record = {
                    "indicator_id": indicator["id"],
                    "ok": False,
                    "error": str(exc),
                }
                print(f"FALLO {indicator['id']:<24} {exc}")
            records.append(record)

    summary = {
        "total": len(records),
        "ok": len(records) - failures,
        "failed": failures,
    }
    save_run(paths, kind="fetch", records=records, summary=summary)
    rebuild_index(paths)

    print(f"\nResumen: {summary['ok']} ok, {summary['failed']} fallos.")
    print("Datos en data/ · indice en evidence/INDEX.md")
    return 1 if failures else 0


def _cmd_report(args: argparse.Namespace) -> int:
    paths = Paths.default()
    try:
        outputs = generate_all(paths)
    except RegistryError as exc:
        print("Catalogo invalido:")
        for issue in exc.issues:
            print(f"  - {issue}")
        return 1

    print("Documentos regenerados:")
    for name, path in outputs.items():
        print(f"  {name:<12} {path.relative_to(paths.root)}")
    return 0


def _cmd_site(args: argparse.Namespace) -> int:
    paths = Paths.default()
    max_age = timedelta(hours=args.max_age_hours) if args.max_age_hours else None
    try:
        target = write_site_data(paths, max_age=max_age, min_fresh_ratio=args.min_fresh)
    except RegistryError as exc:
        print("Catalogo invalido:")
        for issue in exc.issues:
            print(f"  - {issue}")
        return 1
    except StaleDataError as exc:
        print("Datos demasiado viejos para publicar (no se escribio status.json):")
        for problem in exc.problems:
            print(f"  - {problem}")
        return 2

    print(f"Datos de la pagina publica: {target.relative_to(paths.root)}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="sinapsis",
        description="Catalogo vivo de fuentes publicas de datos financieros.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    validate = subparsers.add_parser("validate", help="valida el catalogo YAML")
    validate.set_defaults(func=_cmd_validate)

    smoke = subparsers.add_parser("smoke", help="prueba los endpoints del catalogo")
    smoke.add_argument("--only", action="append", metavar="ID", help="limita a una fuente (repetible)")
    smoke.add_argument("--no-bodies", action="store_true", help="no guarda recortes de respuesta")
    smoke.add_argument(
        "--fail-on",
        choices=["critical", "any", "never"],
        default="critical",
        help="cuando devolver codigo de salida 1 (por defecto: solo drift critico)",
    )
    smoke.set_defaults(func=_cmd_smoke)

    fetch = subparsers.add_parser("fetch", help="extrae indicadores a CSV")
    fetch.add_argument("--all", action="store_true", help="todos los indicadores verificados")
    fetch.add_argument("--indicator", action="append", metavar="ID", help="indicador concreto (repetible)")
    fetch.add_argument("--start", metavar="YYYY-MM-DD", help="inicio de la ventana")
    fetch.add_argument("--end", metavar="YYYY-MM-DD", help="fin de la ventana")
    fetch.add_argument("--max-records", type=int, default=5000, help="tope de filas para conjuntos tabulares")
    fetch.set_defaults(func=_cmd_fetch)

    report = subparsers.add_parser("report", help="regenera los documentos de docs/")
    report.set_defaults(func=_cmd_report)

    site = subparsers.add_parser("site", help="genera los datos de la pagina publica (site/)")
    site.add_argument(
        "--max-age-hours",
        type=float,
        metavar="H",
        help="no escribe nada (codigo 2) si el chequeo mas reciente tiene mas de H horas",
    )
    site.add_argument(
        "--min-fresh",
        type=float,
        default=0.8,
        metavar="R",
        help="con --max-age-hours: fraccion minima de fuentes probadas con chequeo reciente (0.8)",
    )
    site.set_defaults(func=_cmd_site)

    return parser


def main(argv: Sequence[str] | None = None) -> int:
    _force_utf8()
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    sys.exit(main())
