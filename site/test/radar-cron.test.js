import { test } from 'node:test';
import assert from 'node:assert/strict';
import { triggerRadar } from '../src/worker.js';

const env = { GITHUB_DISPATCH_TOKEN: 'token-de-prueba', RADAR_REPO: 'org/repo', RADAR_WORKFLOW: 'radar.yml', RADAR_REF: 'main' };

test('dispara la tarea de GitHub con la rama y deploy', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(null, { status: 204 });
  };
  assert.deepEqual(await triggerRadar(env, fakeFetch), { dispatched: true, token_expires_at: null });
  assert.equal(calls[0].url, 'https://api.github.com/repos/org/repo/actions/workflows/radar.yml/dispatches');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].init.body), { ref: 'main', inputs: { deploy: true } });
  assert.equal(calls[0].init.headers.Authorization, 'Bearer token-de-prueba');
});

test('sin secreto no llama a GitHub', async () => {
  let called = false;
  const result = await triggerRadar({ ...env, GITHUB_DISPATCH_TOKEN: '' }, async () => { called = true; });
  assert.deepEqual(result, { skipped: true });
  assert.equal(called, false);
});

test('un rechazo de GitHub falla sin mostrar el token', async () => {
  const fakeFetch = async () => new Response('{"message":"Bad credentials"}', { status: 401 });
  await assert.rejects(triggerRadar(env, fakeFetch), (error) => {
    assert.match(error.message, /401/);
    assert.doesNotMatch(error.message, /token-de-prueba/);
    return true;
  });
});

import { parseTokenExpiry, warnTokenOwner } from '../src/worker.js';

function fakeDb(initial = null) {
  const db = { value: initial, sent: [] };
  db.prepare = (sql) => ({
    bind: (...args) => ({
      first: async () => (db.value ? { value: db.value } : null),
      run: async () => { if (sql.startsWith('INSERT')) db.value = args[1]; },
    }),
  });
  return db;
}

test('lee la fecha de vencimiento del encabezado de GitHub', () => {
  assert.equal(parseTokenExpiry('2027-03-01 12:00:00 UTC'), Date.UTC(2027, 2, 1, 12));
  assert.equal(parseTokenExpiry(null), null);
  assert.equal(parseTokenExpiry('basura'), null);
});

test('avisa al titular si el token vence pronto, una vez al día', async () => {
  const db = fakeDb();
  const sent = [];
  const header = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  const fullEnv = { ...env, DB: db, ALERTS_TEST_TO: 'yo@finko.fyi', EMAIL: { send: async (m) => sent.push(m) } };
  const fakeFetch = async () => new Response(null, { status: 204, headers: { 'github-authentication-token-expiration': header } });
  const result = await triggerRadar(fullEnv, fakeFetch);
  assert.ok(result.token_expires_at);
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /vence el/);
  assert.doesNotMatch(JSON.stringify(sent[0]), /token-de-prueba/);
  await triggerRadar(fullEnv, fakeFetch);
  assert.equal(sent.length, 1, 'no repite el mismo día');
});

test('no avisa si el token vence lejos y avisa si GitHub lo rechaza', async () => {
  const sent = [];
  const far = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  const fullEnv = { ...env, DB: fakeDb(), ALERTS_TEST_TO: 'yo@finko.fyi', EMAIL: { send: async (m) => sent.push(m) } };
  await triggerRadar(fullEnv, async () => new Response(null, { status: 204, headers: { 'github-authentication-token-expiration': far } }));
  assert.equal(sent.length, 0);
  await assert.rejects(triggerRadar(fullEnv, async () => new Response('{}', { status: 401 })));
  assert.match(sent[0].subject, /rechazó/);
});

test('sin destinatario no envía nada', async () => {
  assert.deepEqual(await warnTokenOwner({ ...env, ALERTS_TEST_TO: '' }, Date.now()), { warned: false });
});
