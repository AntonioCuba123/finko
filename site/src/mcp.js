// finKO as an MCP server (Streamable HTTP, stateless, JSON responses) at /mcp.
// No session, no auth, read-only: each POST carries one JSON-RPC message and gets one answer.
// Tools wrap src/finko-data.js, the same logic as the REST API.

import {
  BadRequest,
  CALCS,
  NotFound,
  PANORAMA_GROUPS,
  SITE,
  USES,
  canUse,
  economicPanorama,
  searchSeries,
  seriesValues,
  sourceDetail,
  sourcesStatus,
} from './finko-data.js';
import { recordUse } from './usage.js';

export const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_BODY_BYTES = 64 * 1024;

export const SERVER_INFO = { name: 'finko', title: 'finKO', version: '1.0.5', websiteUrl: SITE };

const INSTRUCTIONS = `finKO vigila cada hora las APIs financieras abiertas de Perú y la región (BCRP, SBS, SMV, MEF, Banco Mundial, FMI, bancos centrales, pasarelas de pago y banca abierta).
Usa estado_fuentes para saber qué responde ahora, fuente para el detalle de una, puedo_usar antes de recomendar una fuente para un producto o para redistribuir datos, buscar_series / serie para valores de las series de datos abiertos (serie calcula variaciones y promedios con el parámetro calculo) y panorama_economico para el último dato de los indicadores clave de Perú en una sola llamada.
Al mostrar valores, incluye la cita de la fuente que trae cada respuesta. Lo que dice puedo_usar es un resumen operativo, no asesoría legal.`;

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export const TOOLS = [
  {
    name: 'estado_fuentes',
    title: 'Estado de las fuentes',
    description:
      'Estado actual (cada hora) de las APIs financieras que sigue finKO: si responden, código HTTP, si piden clave y los últimos cambios confirmados.',
    inputSchema: {
      type: 'object',
      properties: {
        ambito: { type: 'string', enum: ['peru', 'pagos', 'internacional', 'banca_abierta'], description: 'Filtra por ámbito.' },
        solo_problemas: { type: 'boolean', description: 'Solo fuentes monitoreadas que no están operativas.' },
      },
      additionalProperties: false,
    },
    annotations: { title: 'Estado de las fuentes', ...READ_ONLY },
    run: (env, args) => sourcesStatus(env, args),
  },
  {
    name: 'fuente',
    title: 'Detalle de una fuente',
    description:
      'Ficha de una fuente: documentación, formatos, límites, si pide clave, licencia completa, último chequeo y sus cambios recientes. Acepta el id (bcrp, sbs, mef…) o parte del nombre.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Id o parte del nombre de la fuente, por ejemplo "bcrp" o "Banco Mundial".' } },
      required: ['id'],
      additionalProperties: false,
    },
    annotations: { title: 'Detalle de una fuente', ...READ_ONLY },
    run: (env, args) => sourceDetail(env, args.id),
  },
  {
    name: 'puedo_usar',
    title: '¿Puedo usar esta fuente?',
    description:
      'Dice si la licencia de una fuente permite un uso (interno, consultoría, producto comercial o redistribuir) y cómo citarla. Resumen operativo, no asesoría legal.',
    inputSchema: {
      type: 'object',
      properties: {
        fuente: { type: 'string', description: 'Id o parte del nombre de la fuente.' },
        uso: { type: 'string', enum: Object.keys(USES), description: Object.entries(USES).map(([k, v]) => `${k}: ${v}`).join('; ') },
      },
      required: ['fuente', 'uso'],
      additionalProperties: false,
    },
    annotations: { title: '¿Puedo usar esta fuente?', ...READ_ONLY },
    run: (env, args) => canUse(env, args.fuente, args.uso),
  },
  {
    name: 'buscar_series',
    title: 'Buscar series',
    description:
      'Busca en las series de datos abiertos de finKO (tipo de cambio, inflación, PBI, materias primas…). Sin texto, lista todas. Devuelve id, fuente, licencia, cobertura y cita.',
    inputSchema: {
      type: 'object',
      properties: { texto: { type: 'string', description: 'Palabras a buscar, por ejemplo "inflación Lima" o "cacao".' } },
      additionalProperties: false,
    },
    annotations: { title: 'Buscar series', ...READ_ONLY },
    run: (env, args) => searchSeries(env, args.texto),
  },
  {
    name: 'serie',
    title: 'Valores de una serie',
    description:
      'Valores de una serie de datos abiertos (id de buscar_series), con su unidad, fuente y cita. Fechas opcionales en AAAA, AAAA-MM o AAAA-MM-DD; como máximo 1000 observaciones. Con calculo devuelve variaciones o promedios ya calculados.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Id de la serie, por ejemplo "pe_tc_sbs_venta".' },
        desde: { type: 'string', description: 'Fecha inicial (inclusive).' },
        hasta: { type: 'string', description: 'Fecha final (inclusive).' },
        max: { type: 'integer', minimum: 1, maximum: 1000, description: 'Máximo de observaciones (las más recientes).' },
        calculo: {
          type: 'string',
          enum: Object.keys(CALCS),
          description: `Opcional. ${Object.entries(CALCS).map(([k, v]) => `${k}: ${v}`).join('; ')}. Las tasas y porcentajes cambian en puntos porcentuales (pp); los saldos que pueden ser negativos (balanza comercial), en su propia unidad; los demás niveles, en %.`,
        },
      },
      required: ['id'],
      additionalProperties: false,
    },
    annotations: { title: 'Valores de una serie', ...READ_ONLY },
    run: (env, args) => seriesValues(env, args.id, args),
  },
  {
    name: 'panorama_economico',
    title: 'Panorama económico de Perú',
    description:
      'Último dato publicado de los indicadores clave de Perú (inflación, tasa del BCRP, crédito, PBI, balanza comercial, tipo de cambio y materias primas: metales, petróleo, productos agrícolas y pesqueros, fertilizantes), con su variación frente al dato anterior y frente a hace 12 meses, la fuente y la cita. Úsalo para preguntas como "¿cómo está la economía peruana?". Solo datos: no interpreta ni recomienda.',
    inputSchema: {
      type: 'object',
      properties: {
        grupos: {
          type: 'array',
          items: { type: 'string', enum: Object.keys(PANORAMA_GROUPS) },
          description: 'Grupos a incluir; sin este parámetro, todos.',
        },
      },
      additionalProperties: false,
    },
    annotations: { title: 'Panorama económico de Perú', ...READ_ONLY },
    run: (env, args) => economicPanorama(env, args),
  },
];

const BY_NAME = new Map(TOOLS.map((tool) => [tool.name, tool]));

const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export async function handleMessage(message, env, ctx) {
  if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return rpcError(message?.id, -32600, 'Invalid Request');
  }
  const { id, method, params = {} } = message;
  // Notifications (no id) get no answer.
  if (id === undefined || id === null) return null;

  switch (method) {
    case 'initialize': {
      recordUse(env, ctx, 'cliente', params.clientInfo?.name);
      const requested = params.protocolVersion;
      return rpcResult(id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(requested) ? requested : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, { tools: TOOLS.map(({ run, ...tool }) => tool) });
    case 'tools/call': {
      const tool = BY_NAME.get(params.name);
      if (!tool) return rpcError(id, -32602, `Herramienta desconocida: ${params.name}`);
      recordUse(env, ctx, 'herramienta', tool.name);
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      try {
        const data = await tool.run(env, args);
        return rpcResult(id, {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
          structuredContent: data,
          isError: false,
        });
      } catch (error) {
        if (!(error instanceof BadRequest || error instanceof NotFound)) console.error('mcp tool', params.name, error);
        const text = error instanceof BadRequest || error instanceof NotFound
          ? error.message
          : 'Error interno de finKO; intenta de nuevo en unos minutos.';
        return rpcResult(id, { content: [{ type: 'text', text }], isError: true });
      }
    }
    case 'resources/list':
      return rpcResult(id, { resources: [] });
    case 'prompts/list':
      return rpcResult(id, { prompts: [] });
    default:
      return rpcError(id, -32601, `Método no soportado: ${method}`);
  }
}

const HELP_PAGE = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Servidor MCP · finKO</title><link rel="stylesheet" href="/datos/estilo.css"></head>
<body><header><a href="/" class="logo">fin<span>KO</span></a> <a href="/">← volver a finko.fyi</a></header>
<main><h1>Servidor MCP de finKO</h1>
<p>Esta dirección es para agentes de IA (Claude, ChatGPT, Cursor y otros clientes MCP), no para el navegador.
Conéctala a tu agente y pregúntale, por ejemplo: «¿Está funcionando la API del MEF y puedo usar sus datos en mi app?».</p>
<h2>Conectar</h2>
<pre><code>claude mcp add --transport http finko https://finko.fyi/mcp</code></pre>
<p>En otros clientes, agrega un servidor MCP remoto de tipo <em>Streamable HTTP</em> con la URL <code>https://finko.fyi/mcp</code>. No necesita clave.</p>
<h2>Herramientas</h2>
<ul><li><code>estado_fuentes</code>: qué APIs responden ahora</li><li><code>fuente</code>: ficha de una fuente</li>
<li><code>puedo_usar</code>: si la licencia permite tu uso y cómo citar</li><li><code>buscar_series</code> y <code>serie</code>: datos abiertos con su cita, con variaciones y promedios ya calculados</li>
<li><code>panorama_economico</code>: el último dato de los indicadores clave de Perú en una sola llamada</li></ul>
<p>También: <a href="/openapi.json">API REST (OpenAPI)</a> · <a href="/llms.txt">llms.txt</a> · <a href="/datos/">datos abiertos</a>.</p>
<p class="note">Solo lectura, 60 consultas por minuto por IP. Las respuestas sobre licencias no son asesoría legal. Contamos cuántas veces se usa cada herramienta por día, sin IP ni contenido de las consultas.</p>
</main></body></html>`;

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
  'Access-Control-Max-Age': '86400',
};

function respond(body, status = 200, extra = {}) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS, ...extra },
  });
}

export async function handleMcp(request, env, ctx) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  // A person opening /mcp in a browser gets a short page; MCP clients (Accept: text/event-stream) get the 405.
  const accept = request.headers.get('Accept') || '';
  if (request.method === 'GET' && accept.includes('text/html') && !accept.includes('text/event-stream')) {
    return new Response(HELP_PAGE, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
    });
  }
  if (request.method === 'GET' || request.method === 'DELETE') {
    // Stateless server: no SSE stream to open and no session to close.
    return respond(rpcError(null, -32000, 'Método no permitido: usa POST con JSON-RPC.'), 405, { Allow: 'POST, OPTIONS' });
  }
  if (request.method !== 'POST') return respond(rpcError(null, -32000, 'Método no permitido.'), 405, { Allow: 'POST, OPTIONS' });

  const version = request.headers.get('Mcp-Protocol-Version');
  if (version && !SUPPORTED_VERSIONS.includes(version)) {
    return respond(rpcError(null, -32600, `Versión de protocolo no soportada: ${version}`), 400);
  }

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return respond(rpcError(null, -32600, 'Solicitud demasiado grande.'), 413);
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return respond(rpcError(null, -32700, 'Parse error'), 400);
  }

  if (Array.isArray(payload)) {
    // JSON-RPC batches (protocol 2025-03-26).
    if (!payload.length || payload.length > 20) return respond(rpcError(null, -32600, 'Invalid Request'), 400);
    const answers = (await Promise.all(payload.map((message) => handleMessage(message, env, ctx)))).filter(Boolean);
    return answers.length ? respond(answers) : new Response(null, { status: 202, headers: CORS });
  }
  const answer = await handleMessage(payload, env, ctx);
  return answer ? respond(answer) : new Response(null, { status: 202, headers: CORS });
}
