import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { buildAtom, badgeFor } from '../src/feeds.js';

const STATUS = {
  generated_at: '2026-12-02T20:41:56+00:00',
  sources: [
    { id: 'bcrp', name: 'BCRP', state: 'operativo' },
    { id: 'mef', name: 'MEF', state: 'caido' },
    { id: 'viejo', name: 'Sin estado', last_check: { ok: true } },
  ],
  changes: [
    { at: '2026-12-01T23:33:07+00:00', source_id: 'mef', name: 'MEF & <Datos>', from: { ok: false }, to: { ok: true, http: 200 } },
    { at: '2026-12-02T17:31:51+00:00', confirmed_at: '2026-12-02T18:24:51+00:00', source_id: 'mef', name: 'MEF', from: { ok: true, http: 200 }, to: { ok: false, http: 0 } },
  ],
};
const env = { ASSETS: { fetch: async () => new Response(JSON.stringify(STATUS)) } };

test('el feed Atom lista los cambios del más reciente al más antiguo y escapa XML', () => {
  const atom = buildAtom(STATUS);
  assert.ok(atom.indexOf('MEF dejó de responder') < atom.indexOf('volvió a responder'));
  assert.match(atom, /<updated>2026-12-02T18:24:51\+00:00<\/updated>/);
  assert.ok(atom.includes('MEF &amp; &lt;Datos&gt;'));
  assert.equal((atom.match(/<entry>/g) || []).length, 2);
});

test('insignias por estado y fuente desconocida', () => {
  assert.match(badgeFor(STATUS, 'bcrp').svg, /operativo/);
  assert.match(badgeFor(STATUS, 'mef').svg, /#b91c1c/);
  assert.match(badgeFor(STATUS, 'viejo').svg, /operativo/);
  assert.equal(badgeFor(STATUS, 'nada').status, 404);
});

test('rutas del Worker: /cambios.xml e /insignia/<id>.svg', async () => {
  const feed = await worker.fetch(new Request('https://finko.fyi/cambios.xml'), env);
  assert.equal(feed.status, 200);
  assert.match(feed.headers.get('Content-Type'), /atom\+xml/);
  const badge = await worker.fetch(new Request('https://finko.fyi/insignia/mef.svg'), env);
  assert.equal(badge.headers.get('Content-Type'), 'image/svg+xml; charset=utf-8');
  assert.match(await badge.text(), /caído/);
  assert.equal((await worker.fetch(new Request('https://finko.fyi/insignia/%3Cscript%3E.svg'), env)).status, 404);
});
