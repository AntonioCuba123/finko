import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeChange, pendingChanges, buildEmail, processAlerts, unsubscribe } from '../src/alerts.js';

const down = { at: '2026-11-21T22:44:20+00:00', source_id: 'mef', name: 'Ministerio de Economía y Finanzas', from: { ok: true, http: 200 }, to: { ok: false, http: 0 } };
const up = { at: '2026-12-01T23:33:07+00:00', source_id: 'mef', name: 'Ministerio de Economía y Finanzas', from: { ok: false, http: 0 }, to: { ok: true, http: 200 } };

test('describe caídas y regresos', () => {
  assert.equal(describeChange(down).verb, 'dejó de responder');
  assert.equal(describeChange(down).detail, 'sin respuesta');
  assert.equal(describeChange(up).verb, 'volvió a responder');
  assert.equal(describeChange(up).detail, 'HTTP 200');
});

test('solo toma cambios posteriores a la marca, en orden', () => {
  const status = { changes: [up, down] };
  assert.deepEqual(pendingChanges(status, '2026-11-30T00:00:00+00:00'), [up]);
  assert.deepEqual(pendingChanges(status, null), [down, up]);
});

test('el correo trae asunto, texto, enlace de baja y escapa HTML', () => {
  const email = buildEmail([{ ...up, name: '<b>X</b>' }], 'https://finko.fyi/api/baja?t=abc');
  assert.match(email.subject, /volvió a responder/);
  assert.match(email.text, /api\/baja\?t=abc/);
  assert.ok(email.html.includes('&lt;b&gt;X&lt;/b&gt;'));
  assert.equal(buildEmail([down, up], 'u').subject, 'finKO: 2 cambios en las fuentes (1 sin responder)');
});

function fakeEnv({ mode = 'on', state = null, subscribers = [], changes = [down, up], sendFails = false } = {}) {
  const db = { state, sent: [], unsub: [] };
  const env = {
    ALERTS_MODE: mode,
    ALERTS_TEST_TO: 'prueba@finko.fyi',
    ASSETS: { fetch: async () => new Response(JSON.stringify({ changes })) },
    EMAIL: { send: async (msg) => { if (sendFails) { const e = new Error('x'); e.code = 'E_SENDER_NOT_VERIFIED'; throw e; } db.sent.push(msg); return { messageId: '1' }; } },
    DB: {
      prepare(sql) {
        return {
          bind(...args) {
            return {
              first: async () => (db.state ? { value: db.state } : null),
              all: async () => ({ results: subscribers }),
              run: async () => {
                if (sql.includes('alert_state')) db.state = args[1];
                if (sql.startsWith('DELETE FROM subscribers')) db.unsub.push(args[0]);
              },
            };
          },
        };
      },
    },
  };
  return { env, db };
}

test('apagado no hace nada', async () => {
  const { env, db } = fakeEnv({ mode: 'off' });
  assert.deepEqual(await processAlerts(env), { skipped: 'off' });
  assert.equal(db.sent.length, 0);
});

test('primera corrida en modo on: marca el último cambio y no reenvía el historial', async () => {
  const { env, db } = fakeEnv({ subscribers: [{ email: 'a@b.pe', unsubscribe_token: 'f'.repeat(32) }] });
  await processAlerts(env);
  assert.equal(db.state, up.at);
  assert.equal(db.sent.length, 0);
});

test('primera corrida en modo prueba: envía el último cambio solo a la dirección de prueba', async () => {
  const { env, db } = fakeEnv({ mode: 'test', subscribers: [{ email: 'a@b.pe', unsubscribe_token: 'f'.repeat(32) }] });
  const result = await processAlerts(env);
  assert.equal(result.sent, 1);
  assert.equal(db.sent[0].to, 'prueba@finko.fyi');
  assert.equal(db.state, up.at);
});

test('modo prueba con un solo cambio registrado: igual manda la muestra', async () => {
  const { env, db } = fakeEnv({ mode: 'test', changes: [down] });
  const result = await processAlerts(env);
  assert.equal(result.sent, 1);
  assert.match(db.sent[0].subject, /dejó de responder/);
  assert.equal(db.state, down.at);
});

test('primera corrida sin cambios: no marca ni envía', async () => {
  const { env, db } = fakeEnv({ mode: 'test', changes: [] });
  assert.deepEqual(await processAlerts(env), { initialized: null });
  assert.equal(db.sent.length, 0);
});

test('envía a cada inscrito con su enlace de baja y avanza la marca', async () => {
  const subs = [{ email: 'a@b.pe', unsubscribe_token: 'a'.repeat(32) }, { email: 'c@d.pe', unsubscribe_token: 'c'.repeat(32) }];
  const { env, db } = fakeEnv({ state: down.at, subscribers: subs });
  const result = await processAlerts(env);
  assert.equal(result.sent, 2);
  assert.match(db.sent[1].headers['List-Unsubscribe'], /t=c{32}/);
  assert.equal(db.sent[1].headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.equal(db.state, up.at);
});

test('si todos los envíos fallan, no avanza la marca para reintentar', async () => {
  const { env, db } = fakeEnv({ state: down.at, subscribers: [{ email: 'a@b.pe', unsubscribe_token: 'a'.repeat(32) }], sendFails: true });
  const result = await processAlerts(env);
  assert.equal(result.failed, 1);
  assert.equal(db.state, down.at);
});

test('la baja pide confirmación con GET y se aplica con POST', async () => {
  const { env, db } = fakeEnv();
  const token = 'b'.repeat(32);
  const url = new URL(`https://finko.fyi/api/baja?t=${token}`);
  const get = await unsubscribe(new Request(url), env, url);
  assert.match(await get.text(), /darme de baja/);
  assert.equal(db.unsub.length, 0);
  const post = await unsubscribe(new Request(url, { method: 'POST' }), env, url);
  assert.equal(post.status, 200);
  assert.deepEqual(db.unsub, [token]);
  const bad = new URL('https://finko.fyi/api/baja?t=nope');
  assert.equal((await unsubscribe(new Request(bad), env, bad)).status, 400);
});
