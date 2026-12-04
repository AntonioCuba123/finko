import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { applyCalc, change, shiftMonths } from '../src/finko-data.js';

const monthly = (from, values) =>
  values.map((value, i) => ({ date: shiftMonths(from, i), value }));

const CATALOG = {
  archivos: {},
  series: [
    { id: 'pe_ipc_var_12m', nombre: 'Inflación 12 meses', unidad: '%', frecuencia: 'mensual', fuente: 'BCRP', hasta: '2026-10-01', cita: 'BCRP, IPC.' },
    { id: 'pe_credito_privado_saldo', nombre: 'Crédito privado', unidad: 'millones S/', frecuencia: 'mensual', fuente: 'BCRP', hasta: '2026-10-01', cita: 'BCRP, crédito.' },
    { id: 'pe_tc_sbs_venta', nombre: 'TC SBS', unidad: 'PEN por USD', frecuencia: 'diaria', fuente: 'BCRP', hasta: '2026-12-01', cita: 'BCRP, TC.' },
    { id: 'intl_com_cafe_arabica', nombre: 'Café arábica', unidad: 'USD/kg', frecuencia: 'mensual', fuente: 'Banco Mundial', hasta: '2026-10-01', cita: 'Banco Mundial, Pink Sheet.' },
    { id: 'intl_com_litio', nombre: 'Litio', unidad: 'USD/t', frecuencia: 'mensual', fuente: 'Banco Mundial', hasta: '2026-10-01', cita: 'Banco Mundial, Pink Sheet.' },
  ],
  excluidas: [],
};

const VALUES = [
  // 1,0 in Oct 2025 … 5,0 in Oct 2026; a projection past "hasta" must be ignored.
  { meta: { id: 'pe_ipc_var_12m' }, data: [...monthly('2025-10-01', [1, 1.5, 2, 2, 2.5, 3, 3, 3.5, 4, 4, 4.5, 4.5, 5]), { date: '2026-11-01', value: 99 }] },
  { meta: { id: 'pe_credito_privado_saldo' }, data: monthly('2025-10-01', [400, 401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 420, 440]) },
  // Daily series: 1 Dec 2025 is a Monday; the 2026 point falls on a weekday too.
  { meta: { id: 'pe_tc_sbs_venta' }, data: [{ date: '2025-11-28', value: 3.4 }, { date: '2026-11-30', value: 3.47 }, { date: '2026-12-01', value: 3.5 }] },
  { meta: { id: 'intl_com_cafe_arabica' }, data: monthly('2026-09-01', [8, 9]) },
  { meta: { id: 'intl_com_litio' }, data: monthly('2026-09-01', [10000, 11000]) },
];

function env(extra = {}) {
  const files = { '/datos/catalogo.json': CATALOG, '/dashboard/data/indicators.json': VALUES };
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
async function rpc(method, params, e = env(), ctx) {
  const response = await worker.fetch(new Request('https://finko.fyi/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
  }), e, ctx);
  return (await response.json()).result;
}
const call = async (name, args, e, ctx) => rpc('tools/call', { name, arguments: args }, e, ctx);

test('cambios: pp para tasas, % para niveles', () => {
  assert.deepEqual(change(5.25, 1.35, '%'), { valor: 3.9, unidad: 'pp' });
  assert.deepEqual(change(110, 100, 'millones S/'), { valor: 10, unidad: '%' });
  assert.equal(change(1, 0, 'USD'), null);
  // A balance that can cross zero changes in its own unit, never in %.
  assert.deepEqual(change(-200, 300, 'millones US$', 'pe_balanza_comercial'), { valor: -500, unidad: 'millones US$' });
  assert.deepEqual(change(3948, 4623, 'millones US$', 'pe_balanza_comercial'), { valor: -675, unidad: 'millones US$' });
  assert.deepEqual(change(110, 100, 'millones US$', 'otra_serie'), { valor: 10, unidad: '%' });
  assert.deepEqual(
    applyCalc([{ fecha: '2026-01-01', valor: 100 }, { fecha: '2026-02-01', valor: -50 }], 'var_mensual', 'millones US$', 'mensual', 'pe_balanza_comercial').map((p) => p.valor),
    [-150],
  );
  assert.equal(shiftMonths('2026-03-31', -1), '2026-02-28');
  assert.equal(shiftMonths('2026-10-01', -12), '2025-10-01');
});

test('serie con calculo=var_12m y var_mensual', async () => {
  const ipc = (await call('serie', { id: 'pe_ipc_var_12m', calculo: 'var_12m' })).structuredContent;
  assert.equal(ipc.calculo.unidad, 'pp (puntos porcentuales)');
  assert.deepEqual(ipc.datos, [{ fecha: '2026-10-01', valor: 4, actual: 5, base: { fecha: '2025-10-01', valor: 1 } }]);
  const credito = (await call('serie', { id: 'pe_credito_privado_saldo', calculo: 'var_mensual', desde: '2026-09' })).structuredContent;
  assert.equal(credito.calculo.unidad, '%');
  assert.deepEqual(credito.datos.map((p) => p.valor), [2.439, 4.7619]);
  const tc = (await call('serie', { id: 'pe_tc_sbs_venta', calculo: 'var_12m' })).structuredContent;
  // 1 Dec 2026 compares with 28 Nov 2025 (the last business day before 1 Dec 2025).
  assert.equal(tc.datos.at(-1).base.fecha, '2025-11-28');
  assert.equal((await call('serie', { id: 'pe_ipc_var_12m', calculo: 'otra' })).isError, true);
});

test('serie con calculo=promedio_anual', async () => {
  const avg = (await call('serie', { id: 'pe_credito_privado_saldo', calculo: 'promedio_anual' })).structuredContent;
  assert.deepEqual(avg.datos.map((p) => [p.fecha, p.observaciones]), [['2025', 3], ['2026', 10]]);
  assert.equal(avg.datos[0].valor, 401);
  assert.equal(applyCalc([], 'promedio_anual', '%', 'mensual').length, 0);
});

test('panorama_economico: último dato, variaciones, cita y faltantes', async () => {
  const result = await call('panorama_economico', {});
  const data = result.structuredContent;
  const ipc = data.grupos.precios.find((i) => i.id === 'pe_ipc_var_12m');
  assert.deepEqual(ipc.ultimo, { fecha: '2026-10-01', valor: 5 });
  assert.deepEqual(ipc.variacion_12m, { valor: 4, unidad: 'pp' });
  assert.deepEqual(ipc.variacion_vs_anterior, { valor: 0.5, unidad: 'pp' });
  assert.equal(ipc.cita, 'BCRP, IPC.');
  assert.deepEqual(data.grupos.credito[0].variacion_12m, { valor: 10, unidad: '%' });
  assert.ok(data.no_disponibles.includes('intl_com_cobre'));
  // Materias primas: más allá de cobre, oro y WTI, y las nuevas del catálogo entran solas.
  assert.deepEqual(data.grupos.materias_primas.map((i) => i.id), ['intl_com_cafe_arabica', 'intl_com_litio']);
  assert.deepEqual(data.grupos.materias_primas[0].variacion_vs_anterior, { valor: 12.5, unidad: '%' });
  assert.match(data.nota, /no una recomendación/);
  const solo = (await call('panorama_economico', { grupos: ['credito'] })).structuredContent;
  assert.deepEqual(Object.keys(solo.grupos), ['credito']);
  assert.equal((await call('panorama_economico', { grupos: ['nada'] })).isError, true);
});

test('API REST: /api/v1/panorama y calculo en series', async () => {
  const get = async (path) => (await worker.fetch(new Request(`https://finko.fyi${path}`), env())).json();
  assert.deepEqual(Object.keys((await get('/api/v1/panorama?grupos=precios')).grupos), ['precios']);
  assert.equal((await get('/api/v1/series/pe_ipc_var_12m?calculo=var_12m')).datos[0].valor, 4);
});

test('cuenta el uso sin datos personales y no falla sin la tabla', async () => {
  const writes = [];
  const pending = [];
  const DB = {
    prepare: (sql) => ({
      bind: (...args) => ({ run: async () => { writes.push({ sql, args }); } }),
    }),
  };
  const ctx = { waitUntil: (promise) => pending.push(promise) };
  await rpc('initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'Claude-Code <script>', version: '1' } }, env({ DB }), ctx);
  await call('panorama_economico', { grupos: ['credito'] }, env({ DB }), ctx);
  await Promise.all(pending);
  assert.deepEqual(writes.map((w) => w.args.slice(1)), [['cliente', 'claude-code script'], ['herramienta', 'panorama_economico']]);
  assert.match(writes[0].sql, /ON CONFLICT/);
  // If the table does not exist yet, the answer still arrives.
  const broken = { prepare: () => ({ bind: () => ({ run: async () => { throw new Error('no such table: mcp_uso'); } }) }) };
  const result = await call('panorama_economico', { grupos: ['credito'] }, env({ DB: broken }), ctx);
  assert.equal(result.isError, false);
  await Promise.all(pending);
});
