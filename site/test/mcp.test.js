import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { licenseVerdict } from '../src/finko-data.js';

const STATUS = {
  generated_at: '2026-12-02T19:24:47+00:00',
  scopes: [{ id: 'peru', label: 'Perú' }, { id: 'internacional', label: 'Internacional' }],
  summary: { monitored: 2, responding: 1, states: { operativo: 1, caido: 1 }, last_check_at: '2026-12-02T19:24:47+00:00' },
  sources: [
    {
      id: 'bcrp', name: 'Banco Central de Reserva del Perú (BCRPData)', scope: 'peru', category: 'banco_central',
      auth: 'none', auth_label: 'Sin clave', url: 'https://estadisticas.bcrp.gob.pe/', monitored: true, state: 'operativo',
      license: { name: 'Reproducción con cita', commercial_use: 'Permitido con condiciones', redistribution: 'Con cita', attribution_required: true, url: 'https://bcrp/condiciones' },
      last_check: { at: '2026-12-02T19:24:47+00:00', ok: true, http: 200 },
      availability: { days: 14, checks: 300, ok: 297, pct: 99 },
      probe_target_label: 'la API de datos (consulta real, sin clave)',
    },
    {
      id: 'mef', name: 'Ministerio de Economía y Finanzas (Datos Abiertos)', scope: 'peru', category: 'gobierno',
      auth: 'none', auth_label: 'Sin clave', url: 'https://datosabiertos.mef.gob.pe/', monitored: true, state: 'caido',
      license: { name: 'Condiciones MEF', commercial_use: 'NE', redistribution: 'NE', attribution_required: true },
      last_check: { at: '2026-12-02T19:24:47+00:00', ok: false, http: 0 },
    },
  ],
  changes: [{ at: '2026-12-02T17:31:51+00:00', source_id: 'mef', from: { ok: true }, to: { ok: false, http: 0 } }],
};

const CATALOG = {
  archivos: { csv: 'https://finko.fyi/datos/finko-indicadores.csv' },
  series: [
    { id: 'pe_tc_sbs_venta', nombre: 'Tipo de cambio venta SBS', unidad: 'PEN por USD', frecuencia: 'diaria', fuente: 'BCRP', desde: '2026-11-27', hasta: '2026-11-30', cita: 'BCRP, serie TC.' },
    { id: 'intl_pib_per_crecimiento', nombre: 'Crecimiento del PBI real (WEO)', unidad: '%', frecuencia: 'anual', fuente: 'FMI', desde: '2024-01-01', hasta: '2025-01-01', cita: 'FMI.' },
  ],
  excluidas: [{ id: 'intl_com_cobre', motivo: 'Precio LME: licencia sin revisar' }],
};

const VALUES = [
  { meta: { id: 'pe_tc_sbs_venta' }, data: [
    { date: '2026-11-27', value: 3.37 }, { date: '2026-11-28', value: 3.38 }, { date: '2026-11-30', value: 3.39 },
  ] },
  { meta: { id: 'intl_pib_per_crecimiento' }, data: [
    { date: '2024-01-01', value: 3.3 }, { date: '2025-01-01', value: 3.0 }, { date: '2026-01-01', value: 2.9 },
  ] },
  { meta: { id: 'intl_com_cobre' }, data: [{ date: '2026-10-01', value: 480 }] },
];

function env(extra = {}) {
  const files = { '/data/status.json': STATUS, '/datos/catalogo.json': CATALOG, '/dashboard/data/indicators.json': VALUES };
  return {
    ASSETS: {
      fetch: async (request) => {
        const body = files[new URL(request.url).pathname];
        return body ? new Response(JSON.stringify(body)) : new Response('no', { status: 404 });
      },
    },
    ...extra,
  };
}

let nextId = 1;
async function rpc(method, params, e = env(), headers = {}) {
  const response = await worker.fetch(new Request('https://finko.fyi/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
  }), e);
  return { status: response.status, body: await response.json(), headers: response.headers };
}

const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).body.result;

test('initialize negocia la versión y anuncia herramientas', async () => {
  const { body, headers } = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.equal(body.result.protocolVersion, '2025-06-18');
  assert.equal(body.result.serverInfo.name, 'finko');
  assert.ok(body.result.capabilities.tools);
  assert.equal(headers.get('Access-Control-Allow-Origin'), '*');
  const unknown = await rpc('initialize', { protocolVersion: '1999-01-01' });
  assert.equal(unknown.body.result.protocolVersion, '2025-11-25');
});

test('las notificaciones reciben 202 sin cuerpo y GET es 405', async () => {
  const note = await worker.fetch(new Request('https://finko.fyi/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
  }), env());
  assert.equal(note.status, 202);
  const get = await worker.fetch(new Request('https://finko.fyi/mcp'), env());
  assert.equal(get.status, 405);
});

test('tools/list publica las seis herramientas, todas de solo lectura', async () => {
  const { body } = await rpc('tools/list', {});
  assert.deepEqual(body.result.tools.map((t) => t.name), ['estado_fuentes', 'fuente', 'puedo_usar', 'buscar_series', 'serie', 'panorama_economico']);
  assert.ok(body.result.tools.every((t) => t.annotations.readOnlyHint && !('run' in t)));
});

test('estado_fuentes filtra problemas', async () => {
  const result = await call('estado_fuentes', { solo_problemas: true });
  assert.deepEqual(result.structuredContent.fuentes.map((s) => s.id), ['mef']);
  assert.equal(result.structuredContent.resumen.responden, 1);
});

test('fuente acepta parte del nombre y trae sus cambios', async () => {
  const result = await call('fuente', { id: 'economía' });
  assert.equal(result.structuredContent.id, 'mef');
  assert.equal(result.structuredContent.cambios.length, 1);
  assert.equal((await call('fuente', { id: 'bcrp' })).structuredContent.disponibilidad_14d.porcentaje, 99);
  assert.equal(result.structuredContent.disponibilidad_14d, null);
  assert.match((await call('fuente', { id: 'bcrp' })).structuredContent.que_probamos, /API de datos/);
  const missing = await call('fuente', { id: 'nada' });
  assert.equal(missing.isError, true);
});

test('puedo_usar aplica la regla de la matriz de licencias', async () => {
  const bcrp = (await call('puedo_usar', { fuente: 'bcrp', uso: 'producto' })).structuredContent;
  assert.equal(bcrp.respuesta, 'con_condiciones');
  assert.match(bcrp.cita, /Banco Central de Reserva/);
  const mef = (await call('puedo_usar', { fuente: 'mef', uso: 'redistribuir' })).structuredContent;
  assert.equal(mef.respuesta, 'sin_verificar');
  assert.equal((await call('puedo_usar', { fuente: 'mef', uso: 'interno' })).structuredContent.respuesta, 'si');
  assert.equal((await call('puedo_usar', { fuente: 'bcrp', uso: 'vender' })).isError, true);
  assert.equal(licenseVerdict({ commercial_use: 'Restringido', redistribution: 'No' }, 'producto').respuesta, 'no');
  assert.equal(licenseVerdict({ commercial_use: 'Permitido con cita', redistribution: 'Con cita' }, 'redistribuir').respuesta, 'si');
});

test('buscar_series ignora tildes y mayúsculas', async () => {
  const result = (await call('buscar_series', { texto: 'CAMBIO sbs' })).structuredContent;
  assert.deepEqual(result.series.map((s) => s.id), ['pe_tc_sbs_venta']);
  assert.equal((await call('buscar_series', {})).structuredContent.series.length, 2);
});

test('serie filtra fechas, respeta el catálogo y no sirve series excluidas', async () => {
  const tc = (await call('serie', { id: 'pe_tc_sbs_venta', desde: '2026-11-28' })).structuredContent;
  assert.deepEqual(tc.datos.map((p) => p.valor), [3.38, 3.39]);
  assert.equal(tc.cita, 'BCRP, serie TC.');
  const last = (await call('serie', { id: 'pe_tc_sbs_venta', max: 1 })).structuredContent;
  assert.deepEqual(last.datos, [{ fecha: '2026-11-30', valor: 3.39 }]);
  // The IMF projection (2026) is past the catalog's last date and never served.
  const imf = (await call('serie', { id: 'intl_pib_per_crecimiento' })).structuredContent;
  assert.deepEqual(imf.datos.map((p) => p.fecha), ['2024-01-01', '2025-01-01']);
  const lme = await call('serie', { id: 'intl_com_cobre' });
  assert.equal(lme.isError, true);
  assert.match(lme.content[0].text, /LME/);
  assert.equal((await call('serie', { id: 'pe_tc_sbs_venta', desde: 'ayer' })).isError, true);
});

test('método desconocido y JSON roto', async () => {
  assert.equal((await rpc('nada/por/aqui', {})).body.error.code, -32601);
  const broken = await worker.fetch(new Request('https://finko.fyi/mcp', { method: 'POST', body: '{', headers: { 'Content-Type': 'application/json' } }), env());
  assert.equal(broken.status, 400);
  assert.equal((await broken.json()).error.code, -32700);
});

test('API REST: estado, puedo-usar, series y errores', async () => {
  const get = async (path) => {
    const response = await worker.fetch(new Request(`https://finko.fyi${path}`), env());
    return { status: response.status, body: await response.json(), cors: response.headers.get('Access-Control-Allow-Origin') };
  };
  const estado = await get('/api/v1/estado?solo_problemas=true');
  assert.equal(estado.status, 200);
  assert.equal(estado.cors, '*');
  assert.deepEqual(estado.body.fuentes.map((s) => s.id), ['mef']);
  assert.equal((await get('/api/v1/fuentes/bcrp/puedo-usar?uso=redistribuir')).body.respuesta, 'si');
  assert.equal((await get('/api/v1/fuentes/bcrp')).body.id, 'bcrp');
  assert.equal((await get('/api/v1/series?q=pbi')).body.series[0].id, 'intl_pib_per_crecimiento');
  assert.equal((await get('/api/v1/series/pe_tc_sbs_venta?hasta=2026-11-27')).body.datos.length, 1);
  assert.equal((await get('/api/v1/series/intl_com_cobre')).status, 404);
  assert.equal((await get('/api/v1/fuentes/bcrp/puedo-usar?uso=x')).status, 400);
  assert.equal((await get('/api/v1/nada')).status, 404);
});

test('límite por IP devuelve 429', async () => {
  const limited = env({ API_LIMITER: { limit: async () => ({ success: false }) } });
  const response = await worker.fetch(new Request('https://finko.fyi/api/v1/estado'), limited);
  assert.equal(response.status, 429);
  const mcp = await rpc('ping', {}, limited);
  assert.equal(mcp.status, 429);
});

test('publica la llave pública del registro MCP', async () => {
  const response = await worker.fetch(new Request('https://finko.fyi/.well-known/mcp-registry-auth'), env({ MCP_REGISTRY_AUTH: 'v=MCPv1; k=ed25519; p=abc=' }));
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'v=MCPv1; k=ed25519; p=abc=');
  assert.equal((await worker.fetch(new Request('https://finko.fyi/.well-known/mcp-registry-auth'), env())).status, 404);
});

test('el navegador ve una página de ayuda; un cliente MCP recibe 405', async () => {
  const page = await worker.fetch(new Request('https://finko.fyi/mcp', { headers: { Accept: 'text/html,application/xhtml+xml' } }), env());
  assert.equal(page.status, 200);
  assert.match(await page.text(), /claude mcp add/);
  const sse = await worker.fetch(new Request('https://finko.fyi/mcp', { headers: { Accept: 'text/event-stream' } }), env());
  assert.equal(sse.status, 405);
});
