// REST version of the MCP tools, for OpenAPI clients (GPT actions, Zapier, Make, scripts).
// GET only, no key, CORS open. Documented in public/openapi.json.

import { BadRequest, NotFound, canUse, economicPanorama, searchSeries, seriesValues, sourceDetail, sourcesStatus } from './finko-data.js';

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=300',
  'Access-Control-Allow-Origin': '*',
};

function reply(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: status === 200 ? HEADERS : { ...HEADERS, 'Cache-Control': 'no-store' },
  });
}

const routes = [
  [/^\/api\/v1\/estado$/, (env, q) => sourcesStatus(env, { ambito: q.get('ambito') || undefined, solo_problemas: q.get('solo_problemas') === 'true' })],
  [/^\/api\/v1\/fuentes\/([^/]+)$/, (env, q, m) => sourceDetail(env, decodeURIComponent(m[1]))],
  [/^\/api\/v1\/fuentes\/([^/]+)\/puedo-usar$/, (env, q, m) => canUse(env, decodeURIComponent(m[1]), q.get('uso'))],
  [/^\/api\/v1\/series$/, (env, q) => searchSeries(env, q.get('q') || '')],
  [/^\/api\/v1\/series\/([^/]+)$/, (env, q, m) => seriesValues(env, decodeURIComponent(m[1]), {
    desde: q.get('desde') || undefined,
    hasta: q.get('hasta') || undefined,
    max: q.get('max') || undefined,
    calculo: q.get('calculo') || undefined,
  })],
  [/^\/api\/v1\/panorama$/, (env, q) => economicPanorama(env, { grupos: q.get('grupos') ? q.get('grupos').split(',').map((g) => g.trim()).filter(Boolean) : undefined })],
];

export async function handleApiV1(request, env, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' } });
  }
  if (request.method !== 'GET') return reply({ error: 'Método no permitido: solo GET.' }, 405);
  for (const [pattern, run] of routes) {
    const match = url.pathname.match(pattern);
    if (!match) continue;
    try {
      return reply(await run(env, url.searchParams, match));
    } catch (error) {
      if (error instanceof BadRequest) return reply({ error: error.message }, 400);
      if (error instanceof NotFound) return reply({ error: error.message }, 404);
      console.error('api v1', url.pathname, error);
      return reply({ error: 'Error interno; intenta de nuevo en unos minutos.' }, 500);
    }
  }
  return reply({ error: 'No encontrado. Ver https://finko.fyi/openapi.json' }, 404);
}
