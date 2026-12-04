# finKO

[![mcptry](https://mcptry.com/badge/fyi.finko/finko)](https://mcptry.com/servers/fyi.finko/finko) [![finKO — listed on Serverdex](https://serverdex.io/brand/badge.svg)](https://serverdex.io/server/fyi-finko-finko?utm_source=badge)

Radar público de las APIs financieras abiertas de Perú y la región: **https://finko.fyi**

Cada hora revisa si las fuentes responden (BCRP, SBS, SMV, MEF, Banco Mundial, FMI, bancos
centrales vecinos, pasarelas de pago y banca abierta), qué piden para acceder y qué permite su
licencia. Además publica series económicas abiertas cuando la licencia de la fuente lo permite,
y ofrece un servidor MCP y una API REST para agentes de IA.

- Estado en vivo: https://finko.fyi
- Datos abiertos (CSV, Parquet, notebook): https://finko.fyi/datos/
- Servidor MCP: `https://finko.fyi/mcp` (en el registro oficial como `fyi.finko/finko`)
- API REST: https://finko.fyi/openapi.json · resumen para LLM: https://finko.fyi/llms.txt
- Feed de cambios: https://finko.fyi/cambios.xml · insignias: `https://finko.fyi/insignia/<id>.svg`

## Qué contiene

| Pieza | Ruta |
| --- | --- |
| Catálogo de fuentes y licencias | `registry/sources.yaml` |
| Indicadores | `registry/indicators.yaml` |
| Extracción y pruebas de disponibilidad | `src/sinapsis/` |
| Documentos regenerables (estado, matriz de licencias, cómo citar) | `docs/` |
| Sitio, MCP, API y avisos (Cloudflare Workers) | `site/` |
| Exportación de datos abiertos | `dashboard/backend/export_datasets.py` |

## Licencias

- **Código:** MIT (ver `LICENSE`).
- **Datos:** cada serie conserva la licencia de su fuente original y debe citarse según
  `site/public/datos/LICENCIAS.md` y `docs/como-citar.md`. La licencia MIT no se aplica a los datos.
- La matriz de licencias es un resumen operativo, no asesoría legal.

Contacto: finko.peru@gmail.com · Sinapsis Innovadora S.A.C.

## Inicio rapido

```bash
python -m pip install -r requirements.txt

python run.py validate          # valida el catalogo YAML
python run.py smoke             # prueba los endpoints (sin claves)
python run.py fetch --all       # extrae los indicadores a data/
python run.py report            # regenera docs/ y evidence/INDEX.md
python run.py site              # datos de la pagina publica (site/)
pytest                          # pruebas sin red
```

Opcional: `pip install -e .` deja disponible el comando `sinapsis` con los mismos subcomandos.

## Que quedo verificado

- **Peru, sin clave ni cuenta**: BCRPData (series macro y tipo de cambio) y la API
  `datastore_search` del MEF (deuda atendida).
- **Internacional, sin clave**: Banco Mundial (API v2 y precios del Pink Sheet), FMI (SDMX 3.0), BCE, BIS, OCDE y
  Banco Central de Brasil (SGS y Olinda).
- **Banca abierta**: Reino Unido publica estandares, pero su directorio exige certificado.
- **Solo comercial**: BCP, BBVA Peru, Interbank y Scotiabank no ofrecen datos abiertos
  de investigacion; requieren convenio o credenciales de socio.

## Alcance actual (2026-12-01)

El catalogo mantiene 25 fuentes y 24 indicadores. Open Finance Brasil fue retirado del
proyecto: ya no hay fuente ni indicadores asociados, colector, extractor, comandos
`collect-of`/`aggregate`, datos descargados ni analisis agregados de productos bancarios.
Tambien se eliminaron la pestana y la API de agregados del dashboard. Las corridas
historicas en `evidence/runs/` se conservan intactas, incluidos sus registros de Open
Finance Brasil: documentan lo que se probo en su fecha y no se reescriben.

Esto no elimina las series macroeconomicas independientes del Banco Central de Brasil:
`intl_tc_usd_brl` sigue usando BCB SGS para el tipo de cambio USD/BRL. Los estandares
britanicos de Open Banking tambien permanecen en el catalogo.

## Reglas del proyecto

1. **Sin claves ni cuentas.** Todo lo automatizado corre en modo anonimo. FRED, Banxico,
   Banco Central de Chile y el directorio del Reino Unido quedan fuera hasta que la
   persona usuaria aporte su credencial.
2. **Nada se afirma sin evidencia.** Cada corrida guarda URL, HTTP, tiempo, SHA-256 y un
   recorte del cuerpo. `NE` significa "no encontrado", no "libre".
3. **La fecha manda.** Un endpoint verificado puede caerse o empezar a pedir clave. El
   smoke test es el termometro; el corte original sigue siendo el 2026-11-10.

## Estructura

```
registry/            fuentes e indicadores (YAML, versionables)
src/sinapsis/        cliente HTTP, extractores, pipeline, smoke, reportes, CLI
tests/               pruebas unitarias con fixtures reales recortados
data/                salida: <indicador>.csv + <indicador>.meta.json
evidence/            corridas, cuerpos recortados, INDEX.md, BASELINE.md
docs/                documentos generados + decision de publicacion
scripts/             refresco periodico (smoke + fetch + report)
run.py               CLI sin instalar
```

## Anadir una fuente o un indicador

1. Agrega la fuente en `registry/sources.yaml` con `probe` (URL y codigo esperado).
2. Si vas a extraer datos, agrega el indicador en `registry/indicators.yaml` usando un
   extractor existente (`bcrp_json`, `worldbank_json`, `worldbank_pink_sheet`, `sdmx_csv`, `sdmx_json`,
   `bcb_sgs_json`, `mef_datastore`, `odata_json`).
3. Corre `python run.py validate`, `python run.py smoke --only <id>` y
   `python run.py fetch --indicator <id>`.
4. `python run.py report` actualiza los documentos.

## Limites conocidos

- El paquete de evidencia original (`evidencia/`, `tabla-resumen.csv`, `MD5SUMS.txt`) no
  estaba en el directorio; solo sobrevivio el PDF. Ver `evidence/BASELINE.md`.
- Varias licencias siguen en `NE` (MEF, FMI, OCDE, BCB, SBS, Mexico). No usar en producto
  vendido sin completarlas.
- El informe original no evalua calidad estadistica ni coherencia entre fuentes.
- La serie de PBI del BCRP (`PN01728AM`) devuelve periodos mensuales pese a su titulo:
  queda fuera del set hasta aclarar la definicion.
