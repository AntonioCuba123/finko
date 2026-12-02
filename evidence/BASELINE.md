# Linea base de evidencia

Este repositorio parte de un unico artefacto superviviente: el PDF del informe.
El paquete de evidencia que el propio informe cita **no estaba presente** en el
directorio de trabajo. Esta linea base deja constancia de lo que hay, de lo que
falta y de como se reconstruyo el resto.

## Artefacto original

| Campo | Valor |
| --- | --- |
| Archivo | `Mapa-APIs-banca-2026-11-10.pdf` |
| Paginas | 17 |
| Bytes | 396,207 |
| SHA-256 | `1e706e64ffe3e4867fd62d74e971b11895c637c61d5b81f4f6ac2a34da7347c5` |
| MD5 | `4cd1bd44fde780666f778d83083dfd60` |
| Fecha de corte | 2026-11-10 (America/Lima) |
| Estado declarado | Revisado, con dictamenes QC99 y re-QC99 aplicados |

Verificacion:

```bash
python -c "import hashlib,pathlib; b=pathlib.Path('Mapa-APIs-banca-2026-11-10.pdf').read_bytes(); print(hashlib.sha256(b).hexdigest())"
```

## Paquete faltante

El PDF remite a estos artefactos, que no se encontraron:

- `evidencia/INDICE.md` y los archivos de respuesta citados uno por uno.
- `tabla-resumen.csv`.
- `MD5SUMS.txt` del paquete.
- Copias `_preQC99` y `_preQC99b` del informe y la tabla.

Consecuencia: las afirmaciones del PDF siguen siendo la referencia del corte, pero no
se pueden auditar contra los cuerpos originales. Por eso el proyecto **no reutiliza**
esos hashes: genera evidencia nueva y propia al ejecutar `python run.py smoke` y
`python run.py fetch`.

## Reconstruccion

| Reconstruido | Fuente | Estado |
| --- | --- | --- |
| Catalogo de 24 fuentes | Fichas del PDF | Versionado en `registry/sources.yaml` |
| Set de 10 indicadores | Series y endpoints probados en vivo | `registry/indicators.yaml` |
| Disponibilidad actual | Consultas reales 2026-11-10 | `evidence/runs/` + `evidence/INDEX.md` |
| Licencias | Citas del PDF + URL oficial | `docs/matriz-licencias.md` |

## Protocolo de verificacion

Se mantiene el criterio del informe original:

- **Verificado**: consulta real, HTTP documentado y cuerpo del formato esperado con
  observaciones o registros reconocibles.
- **No verificado**: exige clave o cuenta no disponible, timeout, 403/404/5xx
  persistente, bloqueo anti-bot o cuerpo no usable.
- **NE**: no se encontro el dato (licencia, limite, endpoint).

Cada corrida escribe en `evidence/runs/` el codigo HTTP, la latencia, el SHA-256 del
cuerpo completo y, en `evidence/bodies/`, un recorte del cuerpo. Los datos extraidos
guardan ademas `data/<id>.meta.json` con la ventana consultada y la URL exacta.
