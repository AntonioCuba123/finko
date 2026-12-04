// Cloudflare Worker: serves the static page (ASSETS) and stores alert signups in D1.
// Its cron trigger asks GitHub Actions to run the hourly radar (see triggerRadar).
// Only /api/* and /mcp reach this code first (see run_worker_first in wrangler.jsonc).
// /mcp and /api/v1/* are the read-only doors for AI agents and scripts (see mcp.js, api-v1.js).
// A second cron sends the change alerts once the hourly publication is live (see alerts.js).

import { processAlerts, unsubscribe } from './alerts.js';
import { handleMcp, CORS as MCP_CORS } from './mcp.js';
import { handleApiV1 } from './api-v1.js';
import { handleFeeds } from './feeds.js';

// Not exported: the Workers runtime only accepts handlers or functions as named exports of the entry module.
const ALERTS_CRON = '47 * * * *';

// Must match the CHECK in migrations/0004_segmentos.sql.
const SEGMENTS = new Set(['fintech', 'consultora', 'tesoreria', 'academia', 'otro']);
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;
const MAX_BODY_BYTES = 4096;

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

function sameOrigin(request, url) {
  const origin = request.headers.get('Origin');
  // Browsers always send Origin on cross-site POSTs; a missing header means a non-browser client.
  return origin === null || origin === url.origin;
}

async function readJson(request) {
  const type = request.headers.get('Content-Type') || '';
  if (!type.includes('application/json')) return null;
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

export function validateSignup(body) {
  if (!body) return { error: 'Solicitud inválida.' };

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return { error: 'Ingresa un correo válido.' };

  const segment = typeof body.segment === 'string' ? body.segment : '';
  if (!SEGMENTS.has(segment)) return { error: 'Elige a qué te dedicas.' };

  if (body.consent !== true) return { error: 'Necesitamos tu consentimiento para escribirte.' };

  const interest = typeof body.interest === 'string' ? body.interest.trim().slice(0, 500) : '';
  const isBot = typeof body.website === 'string' && body.website.trim() !== '';

  return { value: { email, segment, interest }, isBot };
}

async function subscribe(request, env, url) {
  if (!sameOrigin(request, url)) return json({ error: 'Origen no permitido.' }, 403);

  const result = validateSignup(await readJson(request));
  if (result.error) return json({ error: result.error }, 400);
  // Honeypot filled: answer as if it worked so bots get no signal.
  if (result.isBot) return json({ ok: true });

  const { email, segment, interest } = result.value;
  const now = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO subscribers (email, segment, interest, consent_at, created_at, updated_at, unsubscribe_token)
       VALUES (?1, ?2, ?3, ?4, ?4, ?4, lower(hex(randomblob(16))))
       ON CONFLICT(email) DO UPDATE SET
         segment = excluded.segment,
         unsubscribe_token = COALESCE(subscribers.unsubscribe_token, excluded.unsubscribe_token),
         interest = CASE WHEN excluded.interest = '' THEN subscribers.interest ELSE excluded.interest END,
         consent_at = excluded.consent_at,
         updated_at = excluded.updated_at`,
    ).bind(email, segment, interest, now).run();
  } catch (error) {
    console.error('subscribe failed', error);
    return json({ error: 'No pudimos registrar tu correo. Intenta de nuevo en unos minutos.' }, 500);
  }

  // Same answer for new and existing emails: no way to probe who is subscribed.
  return json({ ok: true });
}

// GitHub's own schedule is best effort and skipped the first hours of this workflow, so the
// Worker's cron dispatches the radar instead. The token needs only "Actions: write" on this
// repository; it lives in the Worker secret GITHUB_DISPATCH_TOKEN, never in the code.
export async function triggerRadar(env, fetchImpl = fetch) {
  if (!env.GITHUB_DISPATCH_TOKEN) {
    console.warn('radar: falta el secreto GITHUB_DISPATCH_TOKEN; no se dispara la tarea');
    return { skipped: true };
  }
  const repo = env.RADAR_REPO;
  const workflow = env.RADAR_WORKFLOW || 'radar-cada-hora.yml';
  const response = await fetchImpl(
    `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'finko-radar-cron',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref: env.RADAR_REF || 'main', inputs: { deploy: true } }),
    },
  );
  if (response.status !== 204) {
    // Never log the token; the status and GitHub's message are enough to diagnose.
    const detail = (await response.text()).slice(0, 300);
    if (response.status === 401) await warnTokenOwner(env, null);
    throw new Error(`radar: GitHub respondio ${response.status}: ${detail}`);
  }
  const expiresAt = parseTokenExpiry(response.headers.get('github-authentication-token-expiration'));
  if (expiresAt && expiresAt - Date.now() < TOKEN_WARN_MS) await warnTokenOwner(env, expiresAt);
  return { dispatched: true, token_expires_at: expiresAt ? new Date(expiresAt).toISOString() : null };
}

const TOKEN_WARN_MS = 14 * 24 * 3600 * 1000;
const TOKEN_WARN_KEY = 'token_warned_on';

// GitHub sends e.g. "2027-03-01 12:00:00 UTC" for tokens with an expiration date.
export function parseTokenExpiry(header) {
  if (!header) return null;
  const at = Date.parse(header.replace(' UTC', 'Z').replace(' ', 'T'));
  return Number.isNaN(at) ? null : at;
}

// Emails the owner (ALERTS_TEST_TO) at most once a day while the dispatch token is about to
// expire or was rejected: without it the hourly radar stops and the site goes stale.
export async function warnTokenOwner(env, expiresAt) {
  const to = (env.ALERTS_TEST_TO || '').trim();
  if (!to || !env.EMAIL || !env.DB) return { warned: false };
  const today = new Date().toISOString().slice(0, 10);
  const row = await env.DB.prepare('SELECT value FROM alert_state WHERE key = ?1').bind(TOKEN_WARN_KEY).first();
  if (row?.value === today) return { warned: false };
  const when = expiresAt ? new Date(expiresAt).toISOString().slice(0, 10) : null;
  const subject = when
    ? `finKO: el token de GitHub del radar vence el ${when}`
    : 'finKO: GitHub rechazó el token del radar (401)';
  const text = `${when ? `El token GITHUB_DISPATCH_TOKEN vence el ${when}.` : 'GitHub rechazó el token GITHUB_DISPATCH_TOKEN: el radar horario no se está ejecutando.'}

Para renovarlo:
1. GitHub → Settings → Developer settings → Fine-grained tokens: genera uno nuevo solo para el repositorio, con "Actions: Read and write".
2. En la carpeta site: npx wrangler secret put GITHUB_DISPATCH_TOKEN

Este aviso se envía como máximo una vez al día.`;
  try {
    await env.EMAIL.send({
      from: { email: env.ALERTS_FROM || 'avisos@finko.fyi', name: 'finKO' },
      to,
      subject,
      text,
    });
  } catch (error) {
    console.error('aviso de token: no se pudo enviar', error?.code || error?.message);
    return { warned: false };
  }
  await env.DB.prepare(
    `INSERT INTO alert_state (key, value, updated_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).bind(TOKEN_WARN_KEY, today, new Date().toISOString()).run();
  return { warned: true };
}

// Per-IP limit for the agent doors (binding API_LIMITER in wrangler.jsonc). Without the
// binding (local tests) there is no limit. Never blocks the site itself.
export async function overLimit(request, env) {
  if (!env.API_LIMITER) return false;
  const key = request.headers.get('CF-Connecting-IP') || 'anon';
  const { success } = await env.API_LIMITER.limit({ key });
  return !success;
}

export default {
  async scheduled(controller, env, ctx) {
    if (controller.cron === ALERTS_CRON) {
      ctx.waitUntil(processAlerts(env).then((result) => console.log('avisos', JSON.stringify(result))));
      return;
    }
    ctx.waitUntil(triggerRadar(env));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/subscribe') {
      if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405, { Allow: 'POST' });
      return subscribe(request, env, url);
    }

    if (url.pathname === '/api/baja') return unsubscribe(request, env, url);

    if (url.pathname === '/.well-known/mcp-registry-auth') {
      if (!env.MCP_REGISTRY_AUTH) return new Response('No encontrado.', { status: 404 });
      return new Response(env.MCP_REGISTRY_AUTH, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
      });
    }

    if (url.pathname === '/cambios.xml' || url.pathname.startsWith('/insignia/')) return handleFeeds(request, env, url);

    const agentDoor = url.pathname === '/mcp' || url.pathname.startsWith('/api/v1/');
    if (agentDoor && request.method !== 'OPTIONS' && (await overLimit(request, env))) {
      return json({ error: 'Demasiadas consultas: espera un minuto.' }, 429, { 'Retry-After': '60', ...MCP_CORS });
    }
    if (url.pathname === '/mcp') return handleMcp(request, env, ctx);
    if (url.pathname.startsWith('/api/v1/')) return handleApiV1(request, env, url);

    if (url.pathname.startsWith('/api/')) return json({ error: 'No encontrado.' }, 404);

    return env.ASSETS.fetch(request);
  },
};
