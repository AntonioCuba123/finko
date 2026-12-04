# Operación y refresco

El catálogo se mantiene con una regla: **cada afirmación lleva fecha**. Desde el 2 de diciembre
de 2026 todo corre en GitHub Actions y Cloudflare; no hay tareas locales.

## Cadencia

| Actividad | Frecuencia | Dónde | Quién |
| --- | --- | --- | --- |
| Radar: smoke de fuentes, datos del sitio y deploy | Cada hora, minuto 17 | `.github/workflows/radar-cada-hora.yml` (en `main`, usa el código de `feat/sitio-publico`) | Automático |
| Avisos por correo de cambios confirmados | Cada hora, minuto 47 | Cron del Worker (`site/src/alerts.js`) | Automático |
| Series de /datos y del dashboard | Días 3 y 18 de cada mes | `.github/workflows/datos-cada-mes.yml`: abre un PR contra `feat/sitio-publico` | Automático; el titular fusiona |
| Ficha del registro oficial de MCP | Antes de 30 días desde la última publicación, con un cambio real | `mcp-publisher` (ver abajo) | Titular |
| Repo público `AntonioCuba123/finko` | Después de cada publicación que valga la pena | `scripts/sync-publico.sh --push` | Con aprobación del titular |
| Revisión de licencias `NE` | Trimestral | `registry/sources.yaml` | Legal + Datos |
| Revisión del set de indicadores | Trimestral | `registry/indicators.yaml` | Producto |

Los endpoints cambian sin aviso. El smoke no garantiza continuidad: solo detecta el cambio a tiempo.

## Publicar un cambio del sitio

1. PR contra `feat/sitio-publico`. Los workflows programados van contra `main`.
2. Al fusionar, la siguiente corrida horaria lo publica. Para no esperar:
   `gh workflow run radar-cada-hora.yml -R AntonioCuba123/mapa-fuentes-financieras --ref main -f deploy=true`.
3. Revisar en finko.fyi que los archivos de `/assets/` respondan 200. Un `index.html` que apunta a
   archivos compilados viejos deja la portada en blanco: siempre compilar con `npm run publish:site`
   (en `site/web`) y no restaurar a mano los HTML de `site/public`.

El dashboard se compila aparte (`npm run build:web` en `dashboard/frontend`). Ese build vacía
`site/public/dashboard`: después hay que regenerar los datos con `export_static.py`
(ver `datos-cada-mes.yml`).

## Agregar un indicador

1. Verificar la serie en la fuente (en el BCRP, consultar la API con pausas de 8 a 10 segundos;
   bloquea ráfagas). Anotar el título oficial en `verified_title`.
2. Agregarla a `registry/indicators.yaml`.
3. Agregar el id a `dashboard/frontend/src/types/indicators.ts`, `utils/format.ts` (nombre corto en
   español y en `SHORT_EN`) y al grupo de `pages/Dashboard.tsx`.
4. `PYTHONPATH=src python run.py fetch --indicator <id>`, compilar el dashboard y correr
   `export_static.py`.
5. Si la licencia no permite redistribuir, la serie queda fuera de /datos sola (ver `LICENCIAS.md`).

## Servidor MCP y registro

- Servidor: `https://finko.fyi/mcp` (Streamable HTTP, sin estado, sin clave, 60 consultas por
  minuto por IP). Código en `site/src/mcp.js` y `site/src/finko-data.js`; la API REST
  (`/api/v1/*`) usa las mismas funciones.
- Herramientas: `estado_fuentes`, `fuente`, `puedo_usar`, `buscar_series`, `serie` (con `calculo`:
  `var_12m`, `var_mensual`, `promedio_anual`) y `panorama_economico`.
- Ficha del registro: `site/mcp-registry/server.json` (nombre `fyi.finko/finko`). Al cambiarla, subir
  también `SERVER_INFO.version` en `mcp.js` y `info.version` en `site/public/openapi.json`. Publicar **después** de que el cambio esté en línea,
  desde la copia principal con `feat/sitio-publico` al día (`git pull`):

  ```text
  wsl.exe -d Ubuntu -e bash -lc 'cd /mnt/c/Users/Ricardo/mapa-fuentes-financieras/site/mcp-registry && ~/.finko/mcp-publisher/mcp-publisher login http --domain finko.fyi --private-key-file ~/.finko/mcp-registry.hex && ~/.finko/mcp-publisher/mcp-publisher publish'
  ```

  La llave privada vive solo en el WSL del titular (`~/.finko/mcp-registry.hex`); no hace falta
  recordarla. La pública está en `/.well-known/mcp-registry-auth` (variable `MCP_REGISTRY_AUTH`).
- mcptry.com copia el registro cada 30 minutos y puntúa el servidor (100/100 desde el 3 de
  diciembre de 2026). Para conservar los 5 puntos de «actualizado recientemente», publicar una
  versión nueva antes de 30 días.

## Uso del MCP

La tabla `mcp_uso` de D1 cuenta, por día, las llamadas a cada herramienta (`tipo = herramienta`)
y las conexiones por programa cliente (`tipo = cliente`). No guarda IP, argumentos ni respuestas.

```text
cd site
npx wrangler d1 execute sinapsis-alertas --remote --command "SELECT fecha, tipo, nombre, llamadas FROM mcp_uso ORDER BY fecha DESC, llamadas DESC"
```

La fila `cliente / finko-verificacion` del 3 de diciembre de 2026 es una prueba interna.

## Base de datos (D1)

El deploy **no** aplica migraciones. Después de fusionar una migración nueva en `site/migrations/`:

```text
cd site
npx wrangler d1 migrations apply sinapsis-alertas --remote
```

Lo corre el titular, porque cambia la base real (inscripciones y avisos viven ahí).

## Idiomas

- Sitio y dashboard en español e inglés, con selector ES | EN. La elección se guarda en
  `localStorage` (`finko-lang`) y es la misma para ambos; `?lang=en` fuerza el idioma.
- Siguen en español: el aviso de privacidad (versión legal), las notas y licencias del catálogo,
  las respuestas del MCP y los correos de aviso.

## Qué revisar cuando algo falla

1. `python run.py smoke --only <fuente>` para aislar el endpoint.
2. `evidence/runs/<corrida>-smoke.json`: HTTP, latencia, hash y error.
3. Si el código esperado cambió (por ejemplo, ahora exige clave), actualiza `probe.expect`
   y el `status` de la fuente en `registry/sources.yaml`.
4. Si el cambio es real y afecta un indicador, ajusta `registry/indicators.yaml`.
5. Nunca borres una corrida fallida: es la prueba del incidente.
6. Si un fetch mensual devuelve menos de la mitad de las filas que ya había, `datos-cada-mes.yml`
   lo descarta y conserva el histórico.

## Criterio de "drift"

- Una fuente marcada `verified` que deja de responder o cambia de código genera **drift**.
- Si la fuente es `critical` (BCRP, MEF, Banco Mundial, FMI), el comando termina con
  código 1 y puede usarse como alarma en CI.
- Un `400` en FRED o Banxico es esperado sin clave: documenta el requisito, no un fallo.

## Copias y auditoría

- `data/<id>.meta.json` guarda URL, HTTP, SHA-256 y ventana de cada extracción.
- `evidence/runs/` conserva el historial de corridas.
- `evidence/bodies/` conserva recortes de respuesta (ignorado por git por tamaño).
- `Mapa-APIs-banca-2026-11-10.pdf` y `evidence/BASELINE.md` fijan el corte original.
