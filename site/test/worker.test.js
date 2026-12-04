import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateSignup } from '../src/worker.js';

const base = { email: 'Ana@Empresa.pe ', segment: 'fintech', consent: true, interest: ' BCRP ', website: '' };

test('acepta una inscripción válida y normaliza el correo', () => {
  const result = validateSignup(base);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.value, { email: 'ana@empresa.pe', segment: 'fintech', interest: 'BCRP' });
  assert.equal(result.isBot, false);
});

test('acepta tesorería y academia, los mismos segmentos que permite la base de datos', () => {
  const sql = readFileSync(new URL('../migrations/0004_segmentos.sql', import.meta.url), 'utf8');
  const allowed = [...sql.match(/segment IN \(([^)]*)\)/)[1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
  assert.deepEqual(allowed, ['fintech', 'consultora', 'tesoreria', 'academia', 'otro']);
  for (const segment of allowed) assert.equal(validateSignup({ ...base, segment }).error, undefined, segment);
});

test('rechaza correo inválido, segmento desconocido y falta de consentimiento', () => {
  assert.match(validateSignup({ ...base, email: 'no-es-correo' }).error, /correo/);
  assert.match(validateSignup({ ...base, segment: 'banco' }).error, /dedicas/);
  assert.match(validateSignup({ ...base, consent: 'true' }).error, /consentimiento/);
  assert.match(validateSignup(null).error, /inválida/);
});

test('marca como bot cuando el honeypot viene lleno', () => {
  assert.equal(validateSignup({ ...base, website: 'http://spam' }).isBot, true);
});

test('recorta el interés a 500 caracteres', () => {
  assert.equal(validateSignup({ ...base, interest: 'x'.repeat(900) }).value.interest.length, 500);
});
