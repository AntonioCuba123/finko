# Operacion y refresco

El catalogo se mantiene con tres comandos y una regla: **cada afirmacion lleva fecha**.

## Cadencia sugerida

| Actividad | Frecuencia | Comando | Responsable |
| --- | --- | --- | --- |
| Pagina publica (smoke + datos + deploy) | Diaria, 07:00 | `scripts\publish-site.ps1` | Automatico (tarea local) |
| Smoke test de fuentes | Semanal | `python run.py smoke` | Datos |
| Extraccion de indicadores | Mensual | `python run.py fetch --all` | Datos |
| Regeneracion de documentos | Mensual, tras el fetch | `python run.py report` | Datos |
| Revision de licencias `NE` | Trimestral | editar `registry/sources.yaml` | Legal + Datos |
| Revision del set de indicadores | Trimestral | editar `registry/indicators.yaml` | Producto |

Los endpoints cambian sin aviso: el BCE ya mostro 504 intermitentes y el Banco Mundial
un 502 transitorio durante la puesta en marcha. El smoke test no garantiza continuidad;
solo detecta el cambio a tiempo.

## Ejecucion manual

```powershell
powershell -ExecutionPolicy Bypass -File scripts\refresh.ps1
```

El script corre smoke, fetch y report, y agrega todo a `evidence/refresh.log`.

## Programar en Windows

Con el Programador de tareas, una tarea semanal que ejecute:

```text
Programa:   powershell.exe
Argumentos: -ExecutionPolicy Bypass -File "C:\ruta\al\proyecto\scripts\refresh.ps1"
Iniciar en: C:\ruta\al\proyecto
```

Si `python` no esta en el PATH del usuario de la tarea, usa la ruta absoluta del
ejecutable dentro del script.

## Pagina publica (tarea diaria)

La tarea `Sinapsis - publicar sitio` del Programador de tareas corre todos los dias a las
07:00 `scripts\publish-site.ps1`: smoke, `python run.py site` y `npx wrangler deploy` desde
`site/`. Si el equipo estaba apagado, corre al encenderlo. Solo publica si los datos del
sitio se generaron bien; el registro queda en `evidence/site-refresh.log`.

Requisitos: sesion iniciada en Windows con el mismo usuario y `wrangler` con sesion activa
en Cloudflare (`npx wrangler whoami`). Si el token vence, el log mostrara el error de
autenticacion: correr `npx wrangler login` dentro de `site/`.

```powershell
Start-ScheduledTask -TaskName "Sinapsis - publicar sitio"     # correrla ahora
Get-ScheduledTaskInfo -TaskName "Sinapsis - publicar sitio"   # ultimo resultado
Disable-ScheduledTask -TaskName "Sinapsis - publicar sitio"   # pausarla
```

Cada corrida agrega un archivo en `evidence/runs/`; se versionan cuando convenga, como
las demas corridas.

## Que revisar cuando algo falla

1. `python run.py smoke --only <fuente>` para aislar el endpoint.
2. `evidence/runs/<corrida>-smoke.json`: HTTP, latencia, hash y error.
3. Si el codigo esperado cambio (por ejemplo, ahora exige clave), actualiza `probe.expect`
   y el `status` de la fuente en `registry/sources.yaml`.
4. Si el cambio es real y afecta un indicador, ajusta `registry/indicators.yaml`.
5. Nunca borres una corrida fallida: es la prueba del incidente.

## Criterio de "drift"

- Una fuente marcada `verified` que deja de responder o cambia de codigo genera **drift**.
- Si la fuente es `critical` (BCRP, MEF, Banco Mundial, FMI), el comando termina con
  codigo 1 y puede usarse como alarma en CI.
- Un `400` en FRED o Banxico es esperado sin clave: documenta el requisito, no un fallo.

## Copias y auditoria

- `data/<id>.meta.json` guarda URL, HTTP, SHA-256 y ventana de cada extraccion.
- `evidence/runs/` conserva el historial de corridas.
- `evidence/bodies/` conserva recortes de respuesta (ignorado por git por tamano).
- `Mapa-APIs-banca-2026-11-10.pdf` y `evidence/BASELINE.md` fijan el corte original.
