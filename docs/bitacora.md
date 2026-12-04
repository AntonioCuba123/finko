# Bitácora

Lo que cambió en finKO, por fecha. El detalle técnico está en cada PR.

## 4 de diciembre de 2026

- **MCP** (#87, #89): `panorama_economico` trae las 20 materias primas del catálogo (antes solo
  cobre, oro y WTI); las nuevas `intl_com_*` entran solas. La balanza comercial varía en millones de
  US$, no en %, también en `serie` con `calculo` y en `/api/v1`. Ficha **1.0.5** preparada.
- **Portada** (#89): sección «Para tu informe mensual» (8 indicadores con fecha, variación y cita
  para copiar) y piloto para equipos de estudios (correo con cuatro preguntas, sin formulario).
  Fuera repeticiones (contadores duplicados, etiqueta MCP del hero, escenario hipotético del caso
  MEF). La línea superior del hero ahora habla a equipos, no solo a fintechs.
- **Avisos** (#90): segmentos «Tesorería o finanzas corporativas» y «Academia o prensa». Migración
  0004 aplicada en producción antes de fusionar (0 inscritos a esa fecha).
- **Directorios** (#87, #88): insignia de Serverdex en el pie y los README; `glama.json` en el repo
  público.
- **LinkedIn** (borradores sin publicar): tasa real negativa y materias primas de noviembre, con
  imágenes 1080×1350.

## 3 de diciembre de 2026

- **Sitio en inglés** (#82): selector ES | EN en la portada, /desarrolladores, 404 y privacidad.
- **Crédito al sector privado** (#83): dos series del BCRP (variación 12 meses `PN00507MM` y saldo
  `PN00505MM`, sociedades de depósito, a tipo de cambio constante). La serie del sistema
  financiero total llega solo hasta mayo de 2026; por eso se usa esta.
- **Dashboard en inglés** (#83), con la misma elección de idioma que el sitio.
- **MCP** (#84): nueva herramienta `panorama_economico` (y `/api/v1/panorama`); `serie` calcula
  variaciones y promedios (`calculo`); conteo de uso sin datos personales en la tabla `mcp_uso`
  (migración 0003, aplicada en producción). Aviso de privacidad actualizado.
- **Registro oficial de MCP**: versiones 1.0.3 y 1.0.4 publicadas. mcptry: 100/100, primeros
  puestos de más de 6 000 servidores de Finanzas y Pagos.
- **Repo público** sincronizado tres veces.
- **LinkedIn** (borradores en `mff-main/linkedin/`, sin publicar): registro de un MCP, primer
  puesto en mcptry y coyuntura económica (subida de tasa del BCRP del 13 de noviembre).

### Pendiente

- Titular: entrevistas con fintechs, correo al MEF, mensaje al BBVA, confirmar el RUC (#58),
  borrar `C:\Users\Ricardo\mff-web`, revisar `docs/piloto-pagos-lista.md` (aparece borrado en la
  copia principal sin que nadie lo pidiera).
- Inflación de noviembre: actualizar los posts de coyuntura y de tasa real (texto e imagen) si sale
  antes de publicarlos; la actualización de datos automática es el 18 de diciembre.
- En una o dos semanas: revisar `mcp_uso` y decidir si siguen las respuestas del MCP en inglés y
  el historial de caídas por fuente.
- Titular: publicar la ficha MCP 1.0.5 cuando esté en línea (comando en `docs/operacion.md`). La
  siguiente, antes de 30 días desde esa publicación.
