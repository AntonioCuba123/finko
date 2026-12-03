// Uso del servidor MCP, sin datos personales: cuántas veces por día se llama cada herramienta y
// qué programa cliente se conecta (por ejemplo "claude-code"). Nada de IP, argumentos ni respuestas.
// Escribe en D1 (tabla mcp_uso, migración 0003) sin demorar la respuesta; si falla, no pasa nada.

const clean = (name) =>
  String(name || 'desconocido')
    .toLowerCase()
    .replace(/[^a-z0-9._ -]/g, '')
    .trim()
    .slice(0, 40) || 'desconocido';

export function recordUse(env, ctx, tipo, nombre) {
  if (!env?.DB) return;
  const fecha = new Date().toISOString().slice(0, 10);
  const write = env.DB.prepare(
    'INSERT INTO mcp_uso (fecha, tipo, nombre, llamadas) VALUES (?, ?, ?, 1) ON CONFLICT (fecha, tipo, nombre) DO UPDATE SET llamadas = llamadas + 1',
  )
    .bind(fecha, tipo, clean(nombre))
    .run()
    .catch((error) => console.warn('mcp_uso', error?.message || error));
  if (ctx?.waitUntil) ctx.waitUntil(write);
}
