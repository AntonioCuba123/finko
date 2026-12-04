"""Datos abiertos de finKO: las series del dashboard como archivos descargables (finko.fyi/datos).

Parte de lo que ya publica el dashboard (indicators.json): solo fuentes que permiten
redistribuir citando, y sin las proyecciones del FMI. Ademas deja fuera las series cuyo
dato original es de un tercero con licencia propia (precios LME que republica el BCRP).

Escribe en --out:
  finko-indicadores.csv      formato largo, una fila por serie y fecha
  finko-indicadores.parquet  lo mismo, para pandas, polars o R (si hay pyarrow)
  catalogo.json              ficha de cada serie: fuente, licencia, cita, cobertura
  LICENCIAS.md               la cita que pide cada fuente
  index.html                 pagina de descarga

Uso (desde dashboard/backend):
    python export_datasets.py --from ../../site/public/dashboard/data/indicators.json \
        --out ../../site/public/datos
"""

from __future__ import annotations

import argparse
import csv
import html
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

SITE = "https://finko.fyi"
BASENAME = "finko-indicadores"
# Colab only opens notebooks from public GitHub: this is the copy in the public repo.
PUBLIC_REPO = "https://github.com/AntonioCuba123/finko"
COLAB_URL = f"https://colab.research.google.com/github/AntonioCuba123/finko/blob/main/site/public/datos/{BASENAME}.ipynb"
COLUMNS = ["serie_id", "serie", "fecha", "valor", "unidad", "frecuencia", "fuente"]

# Series que no se publican aunque su fuente lo permita, con el motivo (sale en LICENCIAS.md).
# Los metales (cobre, estaño, plomo, zinc, níquel, oro, plata) se toman del Pink Sheet del Banco Mundial
# (CC BY 4.0), no del precio LME que republica el BCRP: la LME licencia la redistribución.
EXCLUDED: dict[str, str] = {}
# El WEO del FMI mezcla proyecciones (desde el año en curso) con lo observado.
PROJECTED_FROM_CURRENT_YEAR = {"intl_pib_per_crecimiento"}


def citation(item: dict, generated_at: str) -> str:
    source = item["attribution"]["source_name"]
    return (
        f"{source}, serie «{item['meta']['name']}». "
        f"Obtenido vía finKO ({SITE}/datos) el {generated_at[:10]}."
    )


def without_projections(item: dict, year: int) -> dict:
    """Second guard (export_static already does it): only closed years of the IMF WEO."""
    if item["meta"]["id"] not in PROJECTED_FROM_CURRENT_YEAR:
        return item
    item = {**item, "meta": dict(item["meta"])}
    item["data"] = [p for p in item["data"] if int(str(p["date"])[:4]) < year]
    item["meta"]["note"] = (
        f"Solo datos hasta {year - 1}. El FMI publica proyecciones para los años siguientes; "
        "no se incluyen como datos observados."
    )
    return item


def select(indicators: list[dict], year: int | None = None) -> tuple[list[dict], dict[str, str]]:
    year = year or datetime.now(timezone.utc).year
    kept = [
        without_projections(item, year)
        for item in indicators
        if item["meta"]["id"] not in EXCLUDED and item.get("data")
    ]
    excluded = {item["meta"]["id"]: EXCLUDED[item["meta"]["id"]] for item in indicators if item["meta"]["id"] in EXCLUDED}
    return kept, excluded


def rows(indicators: list[dict]) -> list[dict]:
    out = []
    for item in indicators:
        meta = item["meta"]
        for point in item["data"]:
            if point.get("value") is None:
                continue
            out.append({
                "serie_id": meta["id"],
                "serie": meta["name"],
                "fecha": str(point["date"])[:10],
                "valor": point["value"],
                "unidad": meta.get("unit") or "",
                "frecuencia": meta.get("frequency") or "",
                "fuente": item["attribution"]["source_name"],
            })
    return out


def catalog(indicators: list[dict], excluded: dict[str, str], generated_at: str) -> dict:
    series = []
    for item in indicators:
        meta, attr = item["meta"], item["attribution"]
        dates = sorted(str(p["date"])[:10] for p in item["data"] if p.get("value") is not None)
        series.append({
            "id": meta["id"],
            "nombre": meta["name"],
            "unidad": meta.get("unit"),
            "frecuencia": meta.get("frequency"),
            "codigo_en_la_fuente": meta.get("series"),
            "desde": dates[0] if dates else None,
            "hasta": dates[-1] if dates else None,
            "observaciones": len(dates),
            "nota": meta.get("note"),
            "fuente": attr["source_name"],
            "fuente_url": attr.get("source_url"),
            "licencia": attr["license"],
            "licencia_url": attr.get("license_url"),
            "cita": citation(item, generated_at),
        })
    return {
        "generado": generated_at,
        "descripcion": (
            "Series económicas de Perú y de contraste internacional que sigue finKO. "
            "Solo fuentes cuya licencia permite redistribuir citando."
        ),
        "archivos": {
            "csv": f"{SITE}/datos/{BASENAME}.csv",
            "parquet": f"{SITE}/datos/{BASENAME}.parquet",
            "notebook": f"{SITE}/datos/{BASENAME}.ipynb",
            "colab": COLAB_URL,
        },
        "columnas": COLUMNS,
        "series": series,
        "excluidas": [{"id": key, "motivo": reason} for key, reason in sorted(excluded.items())],
    }


def licenses_md(cat: dict) -> str:
    lines = [
        "# Licencias y cómo citar",
        "",
        f"Generado: {cat['generado']}. Los datos son de cada fuente, no de finKO: "
        "al usarlos, cita la fuente original como se indica abajo.",
        "",
        "| Serie | Fuente | Licencia | Cita sugerida |",
        "| --- | --- | --- | --- |",
    ]
    for s in cat["series"]:
        license_ = f"[{s['licencia']}]({s['licencia_url']})" if s.get("licencia_url") else s["licencia"]
        lines.append(f"| `{s['id']}` | {s['fuente']} | {license_} | {s['cita']} |")
    if cat["excluidas"]:
        lines += ["", "## Series que no se publican", ""]
        lines += [f"- `{e['id']}`: {e['motivo']}." for e in cat["excluidas"]]
    lines += [
        "",
        "finKO no garantiza la exactitud ni la continuidad de estos datos. "
        "No es asesoría legal ni de inversión.",
        "",
    ]
    return "\n".join(lines)


def index_html(cat: dict) -> str:
    def e(text) -> str:
        return html.escape(str(text if text is not None else "—"))

    body = "\n".join(
        f"<tr><td><code>{e(s['id'])}</code><br>{e(s['nombre'])}</td><td>{e(s['fuente'])}</td>"
        f"<td>{e(s['frecuencia'])}</td><td>{e(s['desde'])} a {e(s['hasta'])}</td>"
        f"<td class=\"n\">{s['observaciones']}</td></tr>"
        for s in cat["series"]
    )
    return f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Datos abiertos · finKO</title>
<meta name="description" content="Series económicas de Perú en CSV y Parquet, con licencia y cita de cada fuente.">
<link rel="icon" href="/favicon.ico">
<link rel="stylesheet" href="/datos/estilo.css">
</head>
<body>
<header><a href="/" class="logo">fin<span>KO</span></a> <a href="/">← volver a finko.fyi</a></header>
<main>
<h1>Datos abiertos</h1>
<p>{len(cat['series'])} series económicas de Perú y de contraste internacional, en un solo archivo.
Solo publicamos fuentes cuya licencia permite redistribuir citando. Se actualiza cada hora.
Última generación: {e(cat['generado'])}.</p>
<ul class="files">
<li><a href="/datos/{BASENAME}.csv" download>{BASENAME}.csv</a> para Excel o Google Sheets</li>
<li><a href="/datos/{BASENAME}.parquet" download>{BASENAME}.parquet</a> para pandas, polars o R</li>
<li><a href="/datos/{BASENAME}.ipynb" download>{BASENAME}.ipynb</a> notebook de ejemplo · <a href="{COLAB_URL}" target="_blank" rel="noopener">Abrir en Colab</a></li>
<li><a href="/datos/catalogo.json">catalogo.json</a> ficha de cada serie</li>
<li><a href="/datos/LICENCIAS.md">LICENCIAS.md</a> licencia y cita de cada fuente</li>
</ul>
<h2>En Python</h2>
<pre><code>import pandas as pd
df = pd.read_csv("{SITE}/datos/{BASENAME}.csv", parse_dates=["fecha"],
                 storage_options={{"User-Agent": "mi-proyecto"}})
df[df.serie_id == "pe_tc_sbs_venta"].plot(x="fecha", y="valor")</code></pre>
<h2>Series</h2>
<table>
<thead><tr><th>Serie</th><th>Fuente</th><th>Frecuencia</th><th>Cobertura</th><th class="n">Obs.</th></tr></thead>
<tbody>
{body}
</tbody>
</table>
<p class="note">Los datos son de cada fuente, no de finKO: cítala al usarlos (ver LICENCIAS.md).
No garantizamos su exactitud ni su continuidad; no es asesoría legal ni de inversión.
Los precios de metales vienen del Banco Mundial (Pink Sheet, CC BY 4.0), no de la London Metal Exchange.</p>
</main>
</body>
</html>
"""


STYLE = """body{margin:0;font-family:Segoe UI,Arial,sans-serif;color:#12141c;background:#f7f8fc}
header{padding:16px 24px;border-bottom:1px solid #e5e7eb;background:#fff}
header a{color:#315EFB;text-decoration:none;margin-right:16px}
.logo{font-weight:700;font-size:20px;color:#12141c}.logo span{color:#315EFB}
main{max-width:960px;margin:0 auto;padding:24px}
h1{font-size:32px;margin:8px 0 12px}h2{margin-top:32px}
.files li{margin:6px 0}.files a{color:#315EFB;font-family:monospace}
pre{background:#12141c;color:#e5e7eb;padding:16px;border-radius:8px;overflow-x:auto}
table{width:100%;border-collapse:collapse;background:#fff;font-size:14px}
th,td{text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;vertical-align:top}
.n{text-align:right}.note{color:#6b7280;font-size:13px;margin-top:24px}
"""


def write_parquet(data: list[dict], path: Path) -> bool:
    try:
        import pandas as pd
    except ImportError:
        return False
    try:
        frame = pd.DataFrame(data, columns=COLUMNS)
        frame["fecha"] = pd.to_datetime(frame["fecha"])
        frame.to_parquet(path, index=False)
    except ImportError:
        return False
    return True


def write_datasets(indicators: list[dict], out: Path, generated_at: str | None = None) -> dict:
    generated_at = generated_at or datetime.now(timezone.utc).isoformat(timespec="seconds")
    out.mkdir(parents=True, exist_ok=True)
    kept, excluded = select(indicators)
    data = rows(kept)

    # utf-8-sig: con BOM, Excel muestra bien las tildes; pandas lo ignora.
    with (out / f"{BASENAME}.csv").open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=COLUMNS)
        writer.writeheader()
        writer.writerows(data)
    parquet = write_parquet(data, out / f"{BASENAME}.parquet")

    cat = catalog(kept, excluded, generated_at)
    (out / "catalogo.json").write_text(json.dumps(cat, ensure_ascii=False, indent=2), encoding="utf-8")
    (out / "LICENCIAS.md").write_text(licenses_md(cat), encoding="utf-8")
    (out / "index.html").write_text(index_html(cat), encoding="utf-8")
    (out / "estilo.css").write_text(STYLE, encoding="utf-8")
    return {"series": len(kept), "filas": len(data), "parquet": parquet, "excluidas": sorted(excluded)}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--from", dest="source", required=True, type=Path, help="indicators.json del dashboard")
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args(argv)
    indicators = json.loads(args.source.read_text(encoding="utf-8"))
    result = write_datasets(indicators, args.out)
    print(f"Datos abiertos: {result}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
