# Bitácora

Lo que cambió en finKO, por fecha. El detalle técnico está en cada PR.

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
- Inflación de noviembre: actualizar el post de coyuntura si sale antes de publicarlo.
- En una o dos semanas: revisar `mcp_uso` y decidir si siguen las respuestas del MCP en inglés y
  el historial de caídas por fuente.
- Publicar una versión nueva de la ficha MCP antes del 2 de enero de 2027.
