-- Uso del servidor MCP por día: llamadas por herramienta y conexiones por programa cliente.
-- Sin IP ni contenido de las consultas.
CREATE TABLE IF NOT EXISTS mcp_uso (
  fecha TEXT NOT NULL,
  tipo TEXT NOT NULL,
  nombre TEXT NOT NULL,
  llamadas INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (fecha, tipo, nombre)
);
