// Public, read-only views of status.json for people and tools that do not use the site:
//   /cambios.xml          Atom feed of confirmed changes (for feed readers, Slack, etc.)
//   /insignia/<id>.svg    status badge of one source, for READMEs and internal dashboards

import { describeChange } from './alerts.js';
import { loadStatus, SITE } from './finko-data.js';

const xml = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

export function buildAtom(status) {
  const changes = [...(status.changes || [])]
    .filter((change) => change && typeof change.at === 'string')
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 50);
  const updated = changes[0]?.confirmed_at || changes[0]?.at || status.generated_at;
  const entries = changes.map((change) => {
    const { verb, detail } = describeChange(change);
    const name = change.name || change.source_id;
    const when = change.confirmed_at || change.at;
    return `  <entry>
    <id>tag:finko.fyi,2026:cambio/${xml(change.source_id)}/${xml(change.at)}</id>
    <title>${xml(`${name} ${verb}`)}</title>
    <updated>${xml(when)}</updated>
    <published>${xml(change.at)}</published>
    <link rel="alternate" href="${SITE}/#fuentes"/>
    <category term="${xml(change.source_id)}"/>
    <content type="text">${xml(`${name} ${verb} (${detail}). Cambio confirmado en dos chequeos seguidos. Detalle: ${SITE}/api/v1/fuentes/${change.source_id}`)}</content>
  </entry>`;
  });
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="es">
  <id>${SITE}/cambios.xml</id>
  <title>finKO · cambios en las APIs financieras abiertas</title>
  <subtitle>Fuentes que dejan de responder o vuelven, confirmado en dos chequeos seguidos.</subtitle>
  <link rel="self" href="${SITE}/cambios.xml"/>
  <link rel="alternate" href="${SITE}/"/>
  <updated>${xml(updated)}</updated>
  <author><name>finKO</name><email>finko.peru@gmail.com</email></author>
${entries.join('\n')}
</feed>
`;
}

const BADGE_STATES = {
  operativo: ['operativo', '#15803d'],
  senal_debil: ['señal débil', '#b45309'],
  caido: ['caído', '#b91c1c'],
  caida_oficial: ['caída oficial', '#b91c1c'],
  bloqueado: ['bloqueado', '#c2410c'],
  sin_prueba: ['sin prueba', '#6b7280'],
};

// Verdana 11px, the usual badge font: about 6.5 px per character is close enough.
const textWidth = (text) => Math.round([...text].length * 6.5) + 12;

export function buildBadge(label, value, color) {
  const left = textWidth(label);
  const right = textWidth(value);
  const total = left + right;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="20" role="img" aria-label="${xml(`${label}: ${value}`)}">
  <title>${xml(`${label}: ${value}`)}</title>
  <clipPath id="r"><rect width="${total}" height="20" rx="3"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${left}" height="20" fill="#12141c"/>
    <rect x="${left}" width="${right}" height="20" fill="${color}"/>
  </g>
  <g fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11" text-anchor="middle">
    <text x="${left / 2}" y="14">${xml(label)}</text>
    <text x="${left + right / 2}" y="14">${xml(value)}</text>
  </g>
</svg>`;
}

function stateOf(source) {
  if (source.state) return source.state;
  if (!source.last_check) return 'sin_prueba';
  return source.last_check.ok ? 'operativo' : 'caido';
}

export function badgeFor(status, id) {
  const source = status.sources.find((s) => s.id === id);
  if (!source) return { status: 404, svg: buildBadge('finKO', 'fuente desconocida', '#6b7280') };
  const [value, color] = BADGE_STATES[stateOf(source)] || [stateOf(source), '#6b7280'];
  return { status: 200, svg: buildBadge(`finKO · ${source.id}`, value, color) };
}

export async function handleFeeds(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Método no permitido.', { status: 405 });
  const status = await loadStatus(env);
  if (url.pathname === '/cambios.xml') {
    return new Response(buildAtom(status), {
      headers: {
        'Content-Type': 'application/atom+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }
  const match = url.pathname.match(/^\/insignia\/([a-z0-9_-]+)\.svg$/);
  if (match) {
    const badge = badgeFor(status, match[1]);
    return new Response(badge.svg, {
      status: badge.status,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        // Short cache: READMEs (GitHub's camo proxy) should see state changes within minutes.
        'Cache-Control': 'public, max-age=300',
        'Access-Control-Allow-Origin': '*',
        // An SVG served from our domain must not run scripts even if opened directly.
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
      },
    });
  }
  return new Response('No encontrado.', { status: 404 });
}
