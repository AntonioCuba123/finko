# Informe Público Parcial: Mapa de Fuentes Financieras (2026-11-10)

**Autor:** Sinapsis Innovadora  
**Fecha de corte:** 10 de noviembre de 2026 (America/Lima)  
**Fuente primaria:** `Mapa-APIs-banca-2026-11-10.pdf` (SHA-256: `1e706e64ffe3e4867fd62d74e971b11895c637c61d5b81f4f6ac2a34da7347c5`)  
**Licencia del informe:** Los hallazgos y metodología pueden citarse con atribución. Los datos de terceros se comparten solo en los términos de sus licencias originales (ver matriz).  

--- 

## 1. Resumen ejecutivo

Este informe convierte el corte del *Mapa de APIs de banca* (17 páginas, 396 KB) en un catálogo ejecutable, con extracción reproducible, detección de cambios (*drift*) y matriz de licencias. El valor radica en la **verificación**, no en la redistribución de datos.

| Métrica | Valor |
| --- | --- |
| Fuentes en el catalogo | 23 |
| Fuentes verificadas (HTTP 200, cuerpo usable) | 10 |
| Fuentes parciales (docs si, datos no) | 2 |
| Fuentes solo comerciales o normativas | 5 |
| Fuentes bloqueadas o no verificadas | 6 |
| Indicadores Rastro extraídos y normalizados a CSV | 8 |
| Datos abiertos sin clave (Perú + contraste internacional) | 13 APIs anónimas |

--- 

## 2. Metodología

1. **Catálogo:** 24 fuentes versionadas en `registry/sources.yaml` con campos: id, nombre, scope, status, auth, license, probe (URL + códigos HTTP esperados), limits, notes.
2. **Set de indicadores Rastro:** 8 indicadores verificados en `registry/indicators.yaml`, cada uno con extractor definido (`bcrp_json`, `worldbank_json`, `sdmx_csv`, `sdmx_json`, `bcb_sgs_json`, `mef_datastore`).
3. **Extracción reproducible:** Pipeline `src/sinapsis/pipeline.py` descarga, parsea y normaliza a CSV (`data/<id>.csv`) con metadatos (`data/<id>.meta.json`) que incluyen URL, HTTP status, ventana temporal y hash SHA-256.
4. **Smoke tests:** `python run.py smoke` prueba cada endpoint definido en el catálogo y registra “drift” si una fuente verificada deja de responder o cambia de código.
5. **Matriz de licencias:** Generada automáticamente desde el catálogo (`docs/matriz-licencias.md`). Donde dice `NE` no se encontró texto oficial; no significa “libre”. Se incluye regla operativa: “`NE` no es libre hasta completarlo”.
6. **Documentos regenerables:** `python run.py report` re‑genera `docs/estado-fuentes.md`, `docs/matriz-licencias.md`, `docs/indicadores-rastro.md` e `evidence/INDEX.md` a partir del catálogo y la evidencia.

--- 

## 3. Hallazgos principales

### 3.1 Fuentes verificadas (dato abierto, sin clave)
| Fuente | Serie / Datos | Hallazgo |
| --- | --- | --- |
| **BCRPData** (Perú) | Tipo de cambio (`PD04640PD`), IPC (`PN01271PM`, `PN01273PM`) | 200 OK, series diarias y mensuales, sin clave ni cuenta. |
| **MEF Datos Abiertos** (Perú) | Deuda atendida (recurso `43b4001c-29dc-4453-bc97-42f49a02c316`) | 200 OK, 5 000 registros extraídos, paginable con `next`. |
| **Banco Mundial** (internacional) | PBI (`NY.GDP.MKTP.CD`), Población (`SP.POP.TOTL`) | 200 OK, 10 filas (última actualización 2026‑10‑08). |
| **FMI SDMX 3.0** (internacional) | Crecimiento del PBI real (`NGDP_RPCH`) | 200 OK, pero el filtro `startPeriod` no se aplica; devuelve serie completa desde 1980. |
| **BCE (Data Portal)** (internacional) | Tipo de cambio USD/EUR (`EXR.M.USD.EUR.SP00.A`) | 200 OK, CSV con `TIME_PERIOD` y `OBS_VALUE`. |
| **BIS** (internacional) | Tasa de política monetaria EE.UU. (`WS_CBPOL`) | 200 OK, CSV con `lastNObservations=24`. |
| **Banco Central de Brasil (SGS & Olinda)** (internacional) | Series SGS (IDs numéricos) y Olinda (OData) | 200 OK, 5 956 observaciones mensuales (ene 2012‑sep 2026), 37 instituciones, 6 modalidades de financiamento inmobiliario. |
| **BIS** | Tasa de política de EE.UU. | 200 OK, serie mensual (último valor 3,875 % oct 2025). |

### 3.2 Fuentes con restrictions de licencia
| Fuente | Licencia detectada | Hallazgo |
| --- | --- | --- |
| **MEF** | `NE` (no se encontró texto oficial) | `commercial_use: unknown`, `redistribution: unknown`. **No usar en producto vendido sin completar.** |
| **FMI** | `NE` en esta ronda | `commercial_use: unknown`, `redistribution: unknown`. Citar fuente y fecha de acceso. |
| **OCDE** | `NE` (páginas de términos devolvieron 403) | `commercial_use: unknown`, `redistribution: unknown`. |
| **BCB** | `NE` (no se localizó ficha de licencia) | `commercial_use: unknown`, `redistribution: unknown`. |
| **SBS (Perú)** | `blocked` | Portal bloqueado por Incapsula en el corte; el tipo de cambio SBS cubre vía BCRP `PD04640PD`. |
| **México** | `regulatory_only` | Norma del DOF del 4‑jun‑2020 existe, pero no se probó el endpoint de ningún banco. |
| **Reino Unido (Open Banking)** | `partial` | Estandares públicos; la Directory API exige certificado mTLS y no sirve para acceso anónimo. |

### 3.3 Hallazgos técnicos
- **BCRP** acepta cualquier código de serie (hasta 10 series por consulta). El probe usa `expect: [200]` y `contains: "periods"`.
- **Banco Mundial** devuelve 502 transitorios; el smoke test los detecta como *drift*, no como fallo permanente.
- **BCB** rechaza más de 20 valores por consulta (solución: usar `ultimos/20` en el indicador `intl_tc_usd_brl`).
- **MEF** necesita `resource_id` en la URL; sin él devuelve 400.
- **FMI** ignora `startPeriod` en la ruta probada; la respuesta trae la serie completa desde 1980. Documentado, no “arreglado” a la fuerza.
- **BBVA Perú** responde 403 por protección anti‑bot (severidad informativa; no afecta indicadores Rastro).

--- 

## 4. Set de indicadores Rastro (listo para usar)

| Indicador | Fuente | Frecuencia | Unidad | Estado | Última extracción (fecha) | Filas |
| --- | --- | --- | --- | --- | --- | --- |
| **pe_tc_sbs_venta** | BCRPData | diaria | PEN por USD | Verificado | 10‑nov‑2026 | 65 |
| **pe_ipc_var_mensual** | BCRPData | mensual | % | Verificado | 10‑nov‑2026 | 36 |
| **pe_ipc_var_12m** | BCRPData | mensual | % | Verificado | 10‑nov‑2026 | 36 |
| **pe_deuda_atendida_mef** | MEF Datos Abiertos | irregular | segun registro (PEN/USD) | Verificado | 10‑nov‑2026 | 5 000 |
| **intl_pib_per_usd** | Banco Mundial | anual | USD corrientes | Verificado | 10‑nov‑2026 | 10 |
| **intl_poblacion_per** | Banco Mundial | anual | personas | Verificado | 10‑nov‑2026 | 10 |
| **intl_pib_per_crecimiento** | FMI WEO | anual | % | Verificado | 10‑nov‑2026 | 52 |
| **intl_tc_usd_eur** | BCE | mensual | USD por EUR | Verificado | 10‑nov‑2026 | 11 |
| **intl_tasa_politica_eeuu** | BIS | mensual | % | Verificado | 10‑nov‑2026 | 24 |
| **intl_tc_usd_brl** | BCB SGS | diaria | BRL por USD | Verificado | 10‑nov‑2026 | 20 |

*Los metadatos completos (URL, HTTP status, ventana, SHA‑256) están en `data/<id>.meta.json`.*

--- 

## 5. Matriz de licencias y uso permitido

| Fuente | Licencia | Uso comercial | Redistribución | Cita | Observación |
| --- | --- | --- | --- | --- | --- |
| **BCRPData** | Uso informativo; reproducción total o parcial con cita de la fuente; sin garantía de continuidad | Permitido con condiciones | Con cita | Si | `attribution_required: true` |
| **MEF Datos Abiertos** | `NE` (no se encontró texto oficial) | `unknown` | `unknown` | No / NE | Pendiente completar antes de uso vendido. |
| **Banco Mundial** | CC BY 4.0 | Permitido con atribución | Con atribución | Si | `attribution_required: true` |
| **FMI** | `NE` en esta ronda; citar fuente y fecha de acceso | `unknown` | `unknown` | `true` | El filtro `startPeriod` no se aplicó como se esperaba. |
| **BCE** | Uso libre de la información citando al BCE; si se vende, avisar al comprador que es gratuita en el sitio | Permitido con condiciones | Con atribución | Si | `attribution_required: true` |
| **BIS** | Uso no restringido con cita del BIS; reglas para traducciones y uso comercial | Permitido con atribución | Con atribución | Si | `attribution_required: true` |
| **BCB (Brasil)** | `NE` (no se localizó ficha de licencia) | `unknown` | `unknown` | No / NE | Pendiente completar. |
| **SBS (Perú)** | `blocked` | `restricted` | `no` | No / NE | Portal bloqueado por Incapsula; tipo de cambio cubierto vía BCRP. |
| **BBVA Perú** | Terminos del proveedor; requiere convenio | `restricted` | `no` | No / NE | APIs empresariales, sin portal publico de datos. |

*Regla operativa:* 1) Uso interno y análisis exploratorio: cualquier fuente, registrando URL y fecha. 2) Entregable de consultoría: citar fuente y fecha; evitar fuentes con uso comercial restringido salvo autorización. 3) Producto vendido o dato redistribuido: solo fuentes con uso comercial permitido y licencia completa; dejar rastro del texto legal. 4) Ante duda: no publicar. `NE` no significa libre.

--- 

## 6. Citas y atribuciones

Plantillas en `docs/como-citar.md`. Regla general: **fuente, serie o conjunto, fecha de consulta y URL**. La fecha de consulta es la del archivo `data/<indicador>.meta.json`, no la del corte del informe.

**Ejemplos:**

- **BCRP (BCRPData):**  
  > Banco Central de Reserva del Perú. BCRPData, serie `PD04640PD` (Tipo de cambio - TC Sistema bancario SBS, venta), consultada el 2026‑11‑10.  
  > https://estadisticas.bcrp.gob.pe/estadisticas/series/api/

- **MEF (Datos Abiertos):**  
  > Ministerio de Economía y Finanzas. Datos Abiertos, recurso `43b4001c-29dc-4453-bc97-42f49a02c316` (deuda atendida), consultado el 2026‑11‑10.  
  > https://datosabiertos.mef.gob.pe/

- **Banco Mundial:**  
  > World Bank. World Development Indicators, indicador `NY.GDP.MKTP.CD` (GDP, current US$), consultado el 2026‑11‑10. Licencia CC BY 4.0.  
  > https://api.worldbank.org/v2/

- **FMI:**  
  > International Monetary Fund. World Economic Outlook (WEO), indicador `NGDP_RPCH`, consultado el 2026‑11‑10.  
  > https://api.imf.org/external/sdmx/3.0/

- **BCE:**  
  > European Central Bank. Exchange rates, serie `EXR.M.USD.EUR.SP00.A`, consultada el 2026‑11‑10. Fuente: BCE.  
  > https://data-api.ecb.europa.eu/service/

--- 

## 7. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Un endpoint cae y el informe queda desactualizado | Fecha de corte visible + smoke test + nota de caducidad. |
| Una licencia `NE` se usa como si fuera libre | Matriz explícita; regla “`NE` no es libre”. |
| Se promete continuidad del servicio | Hablar de asociaciones y fecha de consulta, no de garantías. |
| El informe se lee como asesoría legal | Descargo y remisión al texto oficial de cada fuente. |

--- 

## 8. Próximos pasos (plan sugerido)

| Plazo | Actividad |
| --- | --- |
| **30 días** | Catálogo corriendo, smoke semanal, set de indicadores de Rastro cerrado. Informe público parcial listo para revisión legal y QC editorial. |
| **60 días** | Revisión de licencias `NE` (MEF, FMI, OCDE, BCB). Definir si se publica una versión ampliada o se mantiene la versión actual. |
| **90 días** | Piloto de suscripción con un cliente (consultora, regulador o fintech); medir uso y disposición a pagar por refresco mensual. |

--- 

## 8. Cómo usar este repositorio

```bash
# 1. Validar el catalogo
python run.py validate

# 2. Probar disponibilidad de endpoints (sin claves)
python run.py smoke

# 3. Extraer los indicadores a data/
python run.py fetch --all   # o --indicator <id>

# 4. Regenerar documentos de estado y licencias
python run.py report

# 5. (Opcional) Publicar el informe
#   - Revisar docs/informe-publico-parcial.md
#   - Aplicar checklist de precondiciones 
```

--- 

**Fin del informe público parcial.**  