# Sitio público: estado de fuentes

Página pública: estado de cada fuente,
matriz de licencias, metodología y un formulario para recibir avisos de cambios.
Publica metadatos del catálogo, resultados del smoke test y, en `/datos/`, solo las series cuya licencia permite redistribuir citando (ver «Datos abiertos»).

Se sirve con Cloudflare Workers: archivos estáticos en `public/` y un Worker
(`src/worker.js`) que guarda las inscripciones en D1.

## Actualizar los datos

```bash
python run.py smoke          # desde la raíz del repo
python run.py site           # escribe site/public/data/status.json
```

## Desarrollo local

```bash
cd site
npm install
npm run db:migrate:local
npm run dev                  # http://localhost:8787
npm test                     # pruebas del Worker
```

## Primer despliegue

```bash
npx wrangler d1 create sinapsis-alertas      # copiar el database_id a wrangler.jsonc
npm run db:migrate:remote
npm run deploy                               # publica en https://sinapsis-fuentes.<cuenta>.workers.dev
```

Después, cada actualización es `python run.py smoke && python run.py site && npm run deploy`.
La tarea diaria de Windows lo hace sola a las 07:00 (`scripts/publish-site.ps1`, ver `docs/operacion.md`).

## Diseño de la página (site/web)

La portada, el aviso de privacidad y la página 404 son un proyecto Vite + React + Tailwind en
`site/web/`, basado en la plantilla Nexus con la marca finKO. Leen `/data/status.json` en el navegador.

```bash
cd site/web
npm install
npm run dev               # http://localhost:5173, con los datos reales de site/public
npm run publish:site      # compila y copia el resultado a site/public (no toca data/ ni dashboard/)
```

El resultado compilado se versiona en `site/public` (como el dashboard): la tarea horaria solo
regenera `data/status.json` y despliega.

## Avisos automáticos (src/alerts.js)

A los :47 de cada hora, cuando ya está en línea la publicación de las :17, el Worker lee
`/data/status.json` y envía por Cloudflare Email Service (binding `EMAIL`) los cambios
confirmados que aún no avisó. La marca de hasta dónde avisó vive en la tabla `alert_state` de D1.

- `ALERTS_MODE` en `wrangler.jsonc`: `off` no envía; `test` envía solo a `ALERTS_TEST_TO`;
  `on` envía a todos los inscritos. La primera corrida en `on` solo guarda la marca: no reenvía el historial. En producción está en `on` desde el 2026-12-02, tras verificar el envío en `test`.
- Cada correo lleva `List-Unsubscribe` de un clic. `/api/baja?t=…` pide confirmación (GET)
  y borra la inscripción (POST).
- Requisitos: plan Workers Paid, finko.fyi habilitado en Email Service > Email Sending y la migración
  `0002_avisos.sql` aplicada (`npm run db:migrate:remote`) **antes** de publicar este Worker.

## Datos abiertos (`/datos/`)

`dashboard/backend/export_datasets.py` publica en `site/public/datos/` las series del dashboard
como CSV (con BOM, para Excel), Parquet, `catalogo.json`, `LICENCIAS.md` y una página de descarga.
Parte de `indicators.json`, que ya filtra por licencia (solo `with_attribution`), y además:

- los metales (cobre, estaño, plomo, zinc, níquel) salen del Pink Sheet del Banco Mundial (CC BY 4.0), no del precio LME que republica el BCRP, porque la LME licencia la redistribución de sus precios;
- publica solo años cerrados del WEO del FMI (sin proyecciones).

Corre en la publicación de cada hora (`export_static.py --datasets ../../site/public/datos`) o a mano:

    cd dashboard/backend
    python export_datasets.py --from ../../site/public/dashboard/data/indicators.json --out ../../site/public/datos

`finko-indicadores.ipynb` es fijo (no lo genera el script): un notebook de ejemplo que lee el CSV desde finko.fyi.

## Para agentes de IA (`/mcp`, `/api/v1`, `llms.txt`, `openapi.json`)

- `src/finko-data.js`: la lógica compartida (estado, ficha de fuente, veredicto de licencia, búsqueda y valores de series).
  Solo lee archivos ya publicados (`/data/status.json`, `/datos/catalogo.json`, `/dashboard/data/indicators.json`);
  no toca D1 ni Rastro. Las series se sirven solo si están en `catalogo.json` (sin proyecciones del FMI).
- `src/mcp.js`: servidor MCP en `/mcp` (Streamable HTTP sin sesión, respuestas JSON, protocolos 2024-11-05 a 2025-11-25).
  Herramientas: `estado_fuentes`, `fuente`, `puedo_usar`, `buscar_series`, `serie`.
- `src/api-v1.js`: lo mismo como REST (`GET /api/v1/...`), documentado en `public/openapi.json`.
- `public/llms.txt`: guía en texto para agentes con búsqueda web.
- Límite: 60 consultas por minuto por IP (binding `API_LIMITER`). `puedo_usar` aplica la regla de
  `docs/matriz-licencias.md` y siempre aclara que no es asesoría legal.

Probar localmente:

    npx wrangler dev
    curl -s localhost:8787/mcp -H 'Content-Type: application/json' \
      -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"estado_fuentes","arguments":{"solo_problemas":true}}}'
