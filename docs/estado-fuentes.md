# Estado de las fuentes

Generado: 2026-12-02 15:36 (America/Lima) · Fuente: `registry/sources.yaml` e `registry/indicators.yaml`.

Panorama operativo del catalogo: que responde hoy, que exige credenciales y que no se pudo verificar.

## Resumen

| Metrica | Valor |
| --- | ---: |
| Fuentes en el catalogo | 36 |
| Verificadas en el corte | 13 |
| Parciales (documentacion si, datos no) | 2 |
| Solo comerciales o normativas | 15 |
| Bloqueadas o no verificadas | 6 |

Un estado `Verificado` significa que una consulta real devolvio HTTP 200 y un cuerpo utilizable
en el corte del 2026-11-10; no garantiza continuidad. La columna `Ultimo chequeo` refleja el
smoke test mas reciente ejecutado con `python run.py smoke`.

## Perú

| Fuente | Estado | Acceso | Formatos | Ultimo chequeo | Limites | Notas |
| --- | --- | --- | --- | --- | --- | --- |
| [Banco Central de Reserva del Perú (BCRPData)](https://estadisticas.bcrp.gob.pe/estadisticas/series/api/) | Verificado | Sin clave | json, csv, xml, xls, txt, jsonp | OK 200 | NE (sin cupo publicado); máximo 10 series por consulta | No exige registro. Advierte que puede modificar el portal sin aviso. JSON y CSV llegan con Content-Type text/html. |
| [Ministerio de Economía y Finanzas (Datos Abiertos)](https://api.datosabiertos.mef.gob.pe/DatosAbiertos/v1/datastore_search) | Verificado | Sin clave | json, csv | OK 200 | NE como cuota; hay paginación con el enlace next | Datastore_search responde sin clave. Recurso probado: deuda atendida (123,018 registros). Otros conjuntos: NE. Se recomienda consultar las condiciones oficiale… |
| [Superintendencia del Mercado de Valores (SMV)](https://www.smv.gob.pe/SMV.OpenData.Web/) | Parcial | Sin clave | soap, wsdl, xml | OK 200 | NE | Portal y WSDL en línea, pero el POST SOAP devolvió 404/500 en el corte. ODbL exige compartir la base derivada bajo la misma licencia. |
| [BBVA Perú APIs](https://www.bbva.pe/empresas/apis-bbva.html) | Solo comercial | Convenio | html | FALLO 403 | NE | APIs empresariales (pagos, recaudos, notificaciones); sin portal público de datos. |
| [BCP Open Economy](https://www.viabcp.com/empresas/open-economy) | Solo comercial | Convenio | html | OK 200 | NE | Oferta de Open APIs para empresas; no es un endpoint público de series. |
| [Interbank - integración técnica](https://interbank.pe/empresas-instituciones/integracion-tecnica) | Solo comercial | Convenio | html | OK 200 | NE | Se presenta como Open Banking, pero pide credenciales del cliente: integración de aliado, no dato abierto. |
| [Scotiabank Developer Portal](https://developer.scotiabank.com/en.html) | Solo comercial | Cuenta | html | OK 200 | NE | Portal del grupo, no de Scotiabank Perú. Open Banking figura como próximamente. |
| [Superintendencia de Banca, Seguros y AFP (SBS)](https://www.sbs.gob.pe/) | Bloqueado | NE | html | sin chequeo | NE | Portal bloqueado por Incapsula en el corte; no se encontró API oficial. El tipo de cambio SBS se cubre vía BCRP PD04640PD. ODbL exige compartir la base derivad… |
| [Plataforma Nacional de Datos Abiertos](https://www.datosabiertos.gob.pe/) | No verificado | NE | html | OK 200 | NE | Catálogo web en línea; package_search y package_list dieron 404 y el ejemplo Datastore devolvió HTML. data.json dio 504. |

## Pagos en Perú

| Fuente | Estado | Acceso | Formatos | Ultimo chequeo | Limites | Notas |
| --- | --- | --- | --- | --- | --- | --- |
| [Culqi](https://api.culqi.com/v2/) | Solo comercial | API key | json | OK 401 esperado | NE | Sin página de estado pública encontrada. La prueba anónima recibe el error de autenticación propio de la API. |
| [Izipay](https://api.micuentaweb.pe/api-payment/V4/) | Solo comercial | Cuenta | json | OK 200 | NE | Sin página de estado pública encontrada. Sin credenciales responde 200 con un error propio de la API (método no permitido). |
| [Kushki (Perú)](https://api.kushkipagos.com/) | Solo comercial | API key | json | OK 403 esperado | NE | Publica estado oficial con componentes de Perú. La prueba anónima solo llega al gateway (403 genérico): señal débil. |
| [Mercado Pago (Perú)](https://api.mercadopago.com/) | Solo comercial | API key | json | OK 401 esperado | NE | Publica estado oficial; MPE es el sitio de Perú. |
| [Niubiz](https://apiprod.vnforapps.com/) | Solo comercial | Cuenta | json | OK 400 esperado | NE | Sin página de estado pública encontrada. El endpoint de seguridad responde 400 sin credenciales: señal débil, solo muestra la capa de entrada. |
| [Openpay Perú](https://api.openpay.pe/v1/) | Solo comercial | API key | json | OK 401 esperado | NE | Pasarela del grupo BBVA. Sin página de estado pública encontrada. Sin credenciales devuelve su error 1002 (llave o comercio inválidos). |
| [PagoEfectivo](https://services.pagoefectivo.pe/v1/) | Solo comercial | Cuenta | json | OK 400 esperado | NE | Sin página de estado pública encontrada. Un POST vacío recibe la validación propia de la API (pide IdService y AccessKey). La documentación bloquea clientes au… |
| [PayU Latam (Perú)](https://api.payulatam.com/payments-api/4.0/) | Solo comercial | Cuenta | json, xml | OK 404 esperado | NE | Publica estado oficial con componentes de Perú, incluido Yape, que no tiene API pública propia. |
| [Prometeo (open banking)](https://banking.prometeoapi.net/) | Solo comercial | API key | json | OK 401 esperado | NE | Conecta cuentas de bancos peruanos y pagos cuenta a cuenta. Sin página de estado pública encontrada; la documentación pide contraseña. |
| [dLocal (Perú)](https://api.dlocal.com/) | Solo comercial | API key | json | OK 400 esperado | NE | Publica estado oficial con un componente de Perú. Sin firma devuelve su error 5001 (falta X-Date). |

## Internacional

| Fuente | Estado | Acceso | Formatos | Ultimo chequeo | Limites | Notas |
| --- | --- | --- | --- | --- | --- | --- |
| [Banco Central Europeo (Data Portal)](https://data-api.ecb.europa.eu/service/) | Verificado | Sin clave | csv, json, xml | OK 200 | NE (504 intermitentes en el corte; reintentar) | SDMX. La URL antigua sdw-wsrest no responde; usar data-api.ecb.europa.eu. |
| [Banco Central do Brasil (Olinda OData)](https://olinda.bcb.gov.br/olinda/servico/) | Verificado | Sin clave | json, odata | OK 200 | NE | Conjuntos OData; en la prueba, tasas de interés mensuales por institución. |
| [Banco Central do Brasil (SGS)](https://api.bcb.gov.br/dados/serie/bcdata.sgs.{codigo}/dados) | Verificado | Sin clave | json, csv | OK 200 | NE | Series de tiempo diarias. Fechas en formato dd/mm/yyyy. |
| [Banco Interamericano de Desarrollo (datos abiertos)](https://data.iadb.org/api/3/action/) | Verificado | Sin clave | json, xlsx, csv | FALLO 403 | NE | Action API de CKAN (225 conjuntos). Leer package_show de cada dataset antes de usarlo. Desde el 21/11/2026 el smoke recibe HTTP 403 con página de bloqueo de Cl… |
| [Banco Mundial (API v2 de indicadores)](https://api.worldbank.org/v2/) | Verificado | Sin clave | json, xml | OK 200 | NE; paginación con page y per_page | Acepta date= y mrv=. Respeta restricciones de conjuntos de terceros. |
| [Banco Mundial (Commodity Price Data / Pink Sheet)](https://www.worldbank.org/en/research/commodity-markets) | Verificado | Sin clave | xlsx | OK 200 | NE; precios internacionales nominales mensuales en USD | La página oficial publica el XLSX mensual vigente. Contiene precios de referencia globales, no precios locales peruanos; se debe citar al Banco Mundial. |
| [Banco de Pagos Internacionales (BIS)](https://stats.bis.org/api/v2/) | Verificado | Sin clave | csv, sdmx | OK 200 | NE; el BIS puede limitar o suspender una IP y retirar o cambiar las API | CSV verificado; otros formatos SDMX: NE. En la clave, dejar la dimension no fijada con dos puntos (D.US..). Se recomienda registrar IP en el directorio del BIS… |
| [Coinbase Exchange API](https://api.exchange.coinbase.com/) | Verificado | Sin clave | json | OK 200 | Máximo 300 velas por consulta; granularidad diaria disponible | Endpoint público probado sin autenticación. La disponibilidad pública no implica permiso de redistribución o uso comercial; verificar los términos aplicables a… |
| [Fondo Monetario Internacional (SDMX 3.0)](https://api.imf.org/external/sdmx/3.0/) | Verificado | Sin clave | json, xml, sdmx | OK 200 | NE | Sin clave en las rutas probadas. El filtro startPeriod no se aplicó como se esperaba: devuelve la serie completa desde 1980. Se conserva tal cual. Para uso com… |
| [OCDE (API SDMX)](https://sdmx.oecd.org/public/rest) | Verificado | Sin clave | csv, json, xml | OK 200 | NE | API funciona; páginas de términos oficiales bloqueadas (403). Usar format=csvfile o jsondata. Citar fuente y fecha de acceso. |
| [Banco Central de Chile (API BDE)](https://si3.bcentral.cl/SieteRestWS/SieteRestWS.ashx) | No verificado | Token | rest, xml, json | sin chequeo | NE | Exige cuenta en la BDE y API Key Token. Sin token devuelve HTML 'Error Page' con HTTP 200. |
| [Banco de México (SIE API)](https://www.banxico.org.mx/SieAPIRest/service/v1/) | No verificado | Token | json, xml, html | OK 400 esperado | Por token: 80/min y 40,000/día (oportunos y metadatos); 200 cada 5 min y 10,000… | Token en cabecera Bmx-Token o parametro token. Hasta 20 series por consulta. No se probó con token. |
| [CAF - Banco de Desarrollo de América Latina y el Caribe](https://www.caf.com/es/) | No verificado | NE | NE | sin chequeo | NE | Sitio y Scioteca no respondieron o devolvieron Incapsula. No se ubico API de series. |
| [FRED (Federal Reserve Bank of St. Louis)](https://api.stlouisfed.org/fred/) | No verificado | API key | json, xml | OK 400 esperado | NE (no publica cupos numéricos) | Todas las solicitudes exigen api_key. La consulta sin clave devuelve 400. No apto para producto vendido sin revision legal. |

## Banca abierta

| Fuente | Estado | Acceso | Formatos | Ultimo chequeo | Limites | Notas |
| --- | --- | --- | --- | --- | --- | --- |
| [Open Finance Brasil (datos abiertos de productos)](https://data.directory.openbankingbrasil.org.br/participants) | Verificado | Sin clave | json, rest | OK 200 | NE como cupo único; cada institución publica sus términos | Estándar regulado de Brasil: un directorio público de 105 organizaciones y APIs de datos abiertos de productos (cuentas, préstamos, tarjetas, seguros) sin clav… |
| [Open Banking UK (estándares y directorio)](https://standards.openbanking.org.uk/) | Parcial | Certificado | html, openapi | OK 200 | NE; Directory API requiere certificado mTLS de participante | Estándares de Open Data son públicos; la Directory API exige certificado de participante (mTLS) y no sirve para acceso anónimo. Los estándares en sí son reutil… |
| [México - APIs de datos abiertos (Ley Fintech)](https://www.dof.gob.mx/) | Solo normativo | NE | json, rest | sin chequeo | NE como cupo único | Disposiciones del 4-jun-2020: APIs REST/JSON, cajeros, sucursales y productos; llave de aplicación u OAuth 2.0. No se probó el endpoint de ningún banco. |

## Como refrescar

```bash
python run.py smoke              # prueba cada endpoint con probe definido
python run.py smoke --only bcrp  # una sola fuente
python run.py report             # regenera este documento
```
