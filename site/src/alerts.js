// Avisos automáticos: después de cada publicación, el Worker lee /data/status.json,
// toma los cambios confirmados que aún no avisó y escribe a cada inscrito activo.
// ALERTS_MODE: "off" (nada), "test" (solo a ALERTS_TEST_TO), "on" (a todos los inscritos).

const STATE_KEY = 'last_change_at';
// Sorts before any ISO date: "nothing sent yet" without being an empty (falsy) mark.
const BEFORE_EVERYTHING = '0000-01-01T00:00:00+00:00';
const MAX_RECIPIENTS_PER_RUN = 500;
const SITE = 'https://finko.fyi';

export function describeChange(change) {
  const to = change.to || {};
  const from = change.from || {};
  const http = to.http ? `HTTP ${to.http}` : 'sin respuesta';
  if (to.ok && !from.ok) return { verb: 'volvió a responder', detail: http, ok: true };
  if (!to.ok && from.ok) return { verb: 'dejó de responder', detail: http, ok: false };
  return { verb: 'cambió de estado', detail: `${from.http || 'sin respuesta'} → ${http}`, ok: Boolean(to.ok) };
}

export function pendingChanges(status, lastAt) {
  const changes = Array.isArray(status?.changes) ? status.changes : [];
  return changes
    .filter((change) => change && typeof change.at === 'string' && (!lastAt || change.at > lastAt))
    .sort((a, b) => a.at.localeCompare(b.at));
}

function formatLima(iso) {
  return new Date(iso).toLocaleString('es-PE', { timeZone: 'America/Lima', dateStyle: 'medium', timeStyle: 'short' });
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

export function buildEmail(changes, unsubscribeUrl) {
  const items = changes.map((change) => ({
    ...describeChange(change),
    name: change.name || change.source_id,
    at: formatLima(change.at),
  }));
  const down = items.filter((item) => !item.ok).length;
  const subject = items.length === 1
    ? `finKO: ${items[0].name} ${items[0].verb}`
    : `finKO: ${items.length} cambios en las fuentes${down ? ` (${down} sin responder)` : ''}`;

  const text = [
    'Hola:',
    '',
    'Estos son los cambios confirmados en las fuentes que sigue finKO (cada uno, tras dos chequeos seguidos):',
    '',
    ...items.map((item) => `- ${item.name} ${item.verb} (${item.detail}) · ${item.at}`),
    '',
    `Estado de todas las fuentes: ${SITE}/#lista-fuentes`,
    '',
    'Recibes este correo porque te inscribiste en finko.fyi.',
    `Darte de baja: ${unsubscribeUrl}`,
  ].join('\n');

  const rows = items.map((item) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb">
          <strong>${escapeHtml(item.name)}</strong> ${escapeHtml(item.verb)}
          <span style="color:${item.ok ? '#15803d' : '#b91c1c'}">(${escapeHtml(item.detail)})</span><br>
          <span style="color:#6b7280;font-size:13px">${escapeHtml(item.at)}</span>
        </td>
      </tr>`).join('');

  const html = `<!DOCTYPE html><html lang="es"><body style="margin:0;padding:24px;background:#f7f8fc;font-family:Segoe UI,Arial,sans-serif;color:#12141c">
  <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:24px">
    <p style="margin:0 0 4px;font-weight:700;font-size:18px">fin<span style="color:#315EFB">KO</span></p>
    <p style="margin:0 0 16px;color:#6b7280;font-size:13px">Estado de APIs financieras abiertas</p>
    <p style="margin:0 0 8px">Estos son los cambios confirmados en las fuentes que seguimos (cada uno, tras dos chequeos seguidos):</p>
    <table role="presentation" style="width:100%;border-collapse:collapse">${rows}
    </table>
    <p style="margin:20px 0"><a href="${SITE}/#lista-fuentes" style="background:#315EFB;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Ver el estado de todas las fuentes</a></p>
    <p style="margin:24px 0 0;color:#6b7280;font-size:12px">Recibes este correo porque te inscribiste en finko.fyi. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#6b7280">Darte de baja</a>.</p>
  </div></body></html>`;

  return { subject, text, html };
}

async function readState(env) {
  const row = await env.DB.prepare('SELECT value FROM alert_state WHERE key = ?1').bind(STATE_KEY).first();
  return row ? row.value : null;
}

async function writeState(env, value) {
  await env.DB.prepare(
    `INSERT INTO alert_state (key, value, updated_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).bind(STATE_KEY, value, new Date().toISOString()).run();
}

async function recipients(env, mode) {
  if (mode === 'test') {
    const to = (env.ALERTS_TEST_TO || '').trim();
    return to ? [{ email: to, unsubscribe_token: '0'.repeat(32) }] : [];
  }
  const { results } = await env.DB.prepare(
    `SELECT email, unsubscribe_token FROM subscribers
     WHERE unsubscribe_token IS NOT NULL
     ORDER BY created_at LIMIT ?1`,
  ).bind(MAX_RECIPIENTS_PER_RUN).all();
  return results || [];
}

export async function processAlerts(env) {
  const mode = env.ALERTS_MODE || 'off';
  if (mode !== 'test' && mode !== 'on') return { skipped: 'off' };

  const response = await env.ASSETS.fetch(new Request(`${SITE}/data/status.json`));
  if (!response.ok) throw new Error(`avisos: status.json respondió ${response.status}`);
  const status = await response.json();

  const lastAt = await readState(env);
  const latest = (status.changes || []).reduce((max, change) => (change?.at > max ? change.at : max), '');
  if (!lastAt) {
    // First run: remember where we are and do not resend the whole history.
    // In test mode, start one change back so the test inbox gets a real sample right away.
    const ordered = pendingChanges(status, null);
    if (mode !== 'test' || !ordered.length) {
      if (latest) await writeState(env, latest);
      return { initialized: latest || null };
    }
    // Test mode: start just before the latest change so the test inbox gets one real sample,
    // even when there is a single change on record.
    const previous = ordered.length > 1 ? ordered[ordered.length - 2].at : null;
    await writeState(env, previous || BEFORE_EVERYTHING);
    return processAlerts(env);
  }

  const changes = pendingChanges(status, lastAt);
  if (!changes.length) return { sent: 0 };

  const list = await recipients(env, mode);
  let sent = 0;
  const failures = [];
  for (const recipient of list) {
    const unsubscribeUrl = `${SITE}/api/baja?t=${encodeURIComponent(recipient.unsubscribe_token)}`;
    const email = buildEmail(changes, unsubscribeUrl);
    try {
      await env.EMAIL.send({
        from: { email: env.ALERTS_FROM || 'avisos@finko.fyi', name: 'finKO' },
        to: recipient.email,
        replyTo: env.ALERTS_REPLY_TO || 'finko.peru@gmail.com',
        subject: email.subject,
        text: email.text,
        html: email.html,
        headers: {
          'List-Unsubscribe': `<${unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      });
      sent += 1;
    } catch (error) {
      // Never log addresses: the error code is enough to diagnose.
      failures.push(error?.code || error?.name || 'error');
    }
  }

  // Advance only if at least one email left (or there was nobody to write to),
  // so a broken binding retries next hour instead of losing the change.
  if (sent > 0 || list.length === 0) await writeState(env, changes[changes.length - 1].at);
  if (failures.length) console.error('avisos: envíos fallidos', failures);
  return { sent, failed: failures.length, changes: changes.length, mode };
}

function page(title, body, status = 200) {
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · finKO</title></head>
<body style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:64px auto;padding:0 24px;color:#12141c">
<p style="font-weight:700;font-size:20px">fin<span style="color:#315EFB">KO</span></p>${body}
<p><a href="/" style="color:#315EFB">Volver a finko.fyi</a></p></body></html>`;
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// GET shows a button (mail scanners prefetch links and must not unsubscribe anyone);
// POST unsubscribes, which also serves the one-click List-Unsubscribe-Post from mail clients.
export async function unsubscribe(request, env, url) {
  const token = (url.searchParams.get('t') || '').trim();
  if (!/^[0-9a-f]{32}$/.test(token)) {
    return page('Enlace no válido', '<p>El enlace de baja no es válido. Escríbenos a finko.peru@gmail.com y te damos de baja.</p>', 400);
  }
  if (request.method === 'GET') {
    return page('Darte de baja', `<p>¿Quieres dejar de recibir los avisos de finKO?</p>
<form method="post" action="/api/baja?t=${token}"><button type="submit" style="background:#315EFB;color:#fff;border:0;padding:10px 16px;border-radius:8px;font-size:15px;cursor:pointer">Sí, darme de baja</button></form>`);
  }
  if (request.method !== 'POST') return page('Método no permitido', '<p>Método no permitido.</p>', 405);
  // The privacy notice promises deletion on unsubscribe: remove the row, not just flag it.
  await env.DB.prepare('DELETE FROM subscribers WHERE unsubscribe_token = ?1').bind(token).run();
  // Same answer whether or not the token existed.
  return page('Baja confirmada', '<p>Listo. Borramos tu inscripción y ya no te enviaremos avisos. Si fue un error, vuelve a inscribirte en finko.fyi.</p>');
}
