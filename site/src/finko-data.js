// What finKO knows, as plain functions over the files already published on the site.
// Shared by the MCP server (/mcp) and the REST API (/api/v1/*). Read-only: nothing here
// touches D1 or Rastro; every answer comes from status.json and /datos/.

export const SITE = 'https://finko.fyi';
export const DISCLAIMER =
  'Resumen operativo de finKO, no asesoría legal. Verifica el texto oficial de la licencia antes de un uso comercial.';

const STATUS_PATH = '/data/status.json';
const CATALOG_PATH = '/datos/catalogo.json';
// The dashboard file holds the values; only ids listed in the open-data catalog are served.
const VALUES_PATH = '/dashboard/data/indicators.json';

export const USES = {
  interno: 'Uso interno o análisis exploratorio',
  consultoria: 'Entregable de consultoría para un cliente',
  producto: 'Producto o servicio comercial',
  redistribuir: 'Publicar o redistribuir los datos',
};

export class NotFound extends Error {}
export class BadRequest extends Error {}

async function asset(env, path) {
  const response = await env.ASSETS.fetch(new Request(`${SITE}${path}`));
  if (!response.ok) throw new Error(`${path} respondió ${response.status}`);
  return response.json();
}

export const loadStatus = (env) => asset(env, STATUS_PATH);
export const loadCatalog = (env) => asset(env, CATALOG_PATH);

function normalize(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

// Older status.json files have no "state": fall back to the last check.
function stateOf(source) {
  if (source.state) return source.state;
  if (!source.last_check) return 'sin_prueba';
  return source.last_check.ok ? 'operativo' : 'caido';
}

function sourceSummary(source) {
  const check = source.last_check || {};
  return {
    id: source.id,
    nombre: source.name,
    ambito: source.scope,
    estado: stateOf(source),
    http: check.http ?? null,
    ultimo_chequeo: check.at ?? null,
    clave: source.auth_label || source.auth,
    // What the automatic check reaches: a portal page loading is not an API working.
    que_probamos: source.probe_target_label || null,
    // Share of our hourly checks in the last 14 days that answered as expected (not a vendor SLA).
    disponibilidad_14d: source.availability
      ? { porcentaje: source.availability.pct, chequeos: source.availability.checks, ok: source.availability.ok }
      : null,
  };
}

export async function sourcesStatus(env, { ambito, solo_problemas } = {}) {
  const status = await loadStatus(env);
  if (ambito && !status.scopes.some((scope) => scope.id === ambito)) {
    throw new BadRequest(`ámbito desconocido: ${ambito}. Usa uno de: ${status.scopes.map((s) => s.id).join(', ')}`);
  }
  let sources = status.sources.filter((source) => !ambito || source.scope === ambito);
  if (solo_problemas) sources = sources.filter((source) => source.monitored && stateOf(source) !== 'operativo');
  return {
    generado: status.generated_at,
    resumen: {
      monitoreadas: status.summary.monitored,
      responden: status.summary.responding,
      estados: status.summary.states,
      ultimo_chequeo: status.summary.last_check_at,
    },
    estados_posibles: {
      operativo: 'respondió como se esperaba',
      senal_debil: 'respondió, pero con una señal débil (por ejemplo, contenido inesperado)',
      caido: 'no respondió en dos chequeos seguidos',
      caida_oficial: 'el proveedor reporta una caída en su página de estado',
      bloqueado: 'rechaza consultas automáticas (firewall o bloqueo)',
      sin_prueba: 'no se monitorea (requiere convenio o credenciales)',
    },
    fuentes: sources.map(sourceSummary),
    ultimos_cambios: (status.changes || []).slice(-5).reverse(),
    ver: `${SITE}/#fuentes`,
  };
}

function findSource(status, query) {
  const exact = status.sources.find((source) => source.id === query);
  if (exact) return { source: exact, matches: [] };
  const q = normalize(query);
  const matches = status.sources.filter(
    (source) => normalize(source.id).includes(q) || normalize(source.name).includes(q),
  );
  if (matches.length === 1) return { source: matches[0], matches: [] };
  return { source: null, matches };
}

async function resolveSource(env, query) {
  if (!query || typeof query !== 'string') throw new BadRequest('falta el id o nombre de la fuente');
  const status = await loadStatus(env);
  const { source, matches } = findSource(status, query);
  if (!source) {
    if (matches.length) {
      throw new BadRequest(
        `"${query}" coincide con varias fuentes: ${matches.map((m) => `${m.id} (${m.name})`).join('; ')}`,
      );
    }
    throw new NotFound(`no hay una fuente "${query}". Lista completa con estado_fuentes.`);
  }
  return { status, source };
}

export async function sourceDetail(env, query) {
  const { status, source } = await resolveSource(env, query);
  return {
    ...sourceSummary(source),
    categoria: source.category,
    verificada: source.status_label,
    documentacion: source.url,
    formatos: source.formats,
    limites: source.limits,
    notas: source.notes,
    licencia: source.license,
    pagina_de_estado: source.status_page,
    ultimo_chequeo: source.last_check,
    cambios: (status.changes || []).filter((change) => change.source_id === source.id).slice(-5).reverse(),
    aviso: DISCLAIMER,
  };
}

// The operating rule from docs/matriz-licencias.md, applied to one source and one use.
export function licenseVerdict(license, use) {
  const commercial = normalize(license?.commercial_use);
  const redistribution = normalize(license?.redistribution);
  const unknown = (field) => !field || field === 'ne';

  if (use === 'interno') {
    return {
      respuesta: 'si',
      motivo: 'El uso interno y el análisis exploratorio son posibles con cualquier fuente del catálogo; registra la URL y la fecha de consulta.',
    };
  }
  if (use === 'consultoria' || use === 'producto') {
    if (commercial.startsWith('restringido')) {
      return { respuesta: 'no', motivo: 'El uso comercial está restringido: requiere convenio o autorización del titular.' };
    }
    if (commercial.startsWith('permitido con condiciones')) {
      return { respuesta: 'con_condiciones', motivo: 'Permitido, con una condición adicional de la licencia (léela abajo) y citando la fuente.' };
    }
    if (commercial.startsWith('permitido')) {
      return { respuesta: 'si', motivo: 'Permitido citando la fuente.' };
    }
    if (commercial.startsWith('varia')) {
      return { respuesta: 'sin_verificar', motivo: 'La licencia varía por conjunto de datos: revisa la ficha de cada uno.' };
    }
    return { respuesta: 'sin_verificar', motivo: 'No se encontró texto oficial sobre uso comercial: trátalo como no autorizado hasta verificarlo.' };
  }
  if (use === 'redistribuir') {
    if (redistribution === 'no') return { respuesta: 'no', motivo: 'La licencia no permite redistribuir los datos.' };
    if (redistribution === 'con cita') return { respuesta: 'si', motivo: 'Se puede redistribuir citando la fuente.' };
    if (redistribution === 'condicional') {
      return { respuesta: 'con_condiciones', motivo: 'Redistribución condicionada (por ejemplo, ODbL exige compartir la base derivada con la misma licencia).' };
    }
    if (redistribution.startsWith('varia')) {
      return { respuesta: 'sin_verificar', motivo: 'Varía por conjunto de datos: revisa la ficha de cada uno.' };
    }
    if (unknown(redistribution)) {
      return { respuesta: 'sin_verificar', motivo: 'No se encontró texto oficial sobre redistribución: trátalo como no autorizado hasta verificarlo.' };
    }
  }
  throw new BadRequest(`uso desconocido: ${use}. Usa uno de: ${Object.keys(USES).join(', ')}`);
}

export async function canUse(env, query, use) {
  if (!USES[use]) throw new BadRequest(`uso desconocido: ${use}. Usa uno de: ${Object.keys(USES).join(', ')}`);
  const { source } = await resolveSource(env, query);
  const license = source.license || {};
  return {
    fuente: source.id,
    nombre: source.name,
    uso: use,
    uso_descripcion: USES[use],
    ...licenseVerdict(license, use),
    licencia: license.name || 'NE',
    licencia_url: license.url || null,
    cita_requerida: Boolean(license.attribution_required),
    cita: `Fuente: ${source.name} (${source.url}). Consultado vía finKO (${SITE}).`,
    aviso: DISCLAIMER,
  };
}

function seriesCard(series) {
  const { cita, ...rest } = series;
  return { ...rest, cita };
}

export async function searchSeries(env, text) {
  const catalog = await loadCatalog(env);
  const q = normalize(text);
  const words = q.split(/\s+/).filter(Boolean);
  const found = catalog.series.filter((series) => {
    const haystack = normalize(`${series.id} ${series.nombre} ${series.fuente} ${series.unidad} ${series.frecuencia}`);
    return words.every((word) => haystack.includes(word));
  });
  return {
    consulta: text || '',
    series: (words.length ? found : catalog.series).map(seriesCard),
    excluidas: catalog.excluidas,
    descargas: catalog.archivos,
  };
}

const MAX_POINTS = 1000;

export async function seriesValues(env, id, { desde, hasta, max } = {}) {
  if (!id || typeof id !== 'string') throw new BadRequest('falta el id de la serie (ver buscar_series)');
  for (const [name, value] of [['desde', desde], ['hasta', hasta]]) {
    if (value && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(value)) throw new BadRequest(`${name} debe ser AAAA, AAAA-MM o AAAA-MM-DD`);
  }
  const catalog = await loadCatalog(env);
  const card = catalog.series.find((series) => series.id === id);
  if (!card) {
    const excluded = catalog.excluidas.find((series) => series.id === id);
    if (excluded) throw new NotFound(`la serie ${id} no se publica: ${excluded.motivo}`);
    throw new NotFound(`no hay una serie "${id}" en los datos abiertos. Usa buscar_series.`);
  }
  const values = await asset(env, VALUES_PATH);
  const item = values.find((indicator) => indicator.meta.id === id);
  let points = (item?.data || [])
    .filter((point) => point.value !== null && point.value !== undefined)
    .map((point) => ({ fecha: String(point.date).slice(0, 10), valor: point.value }))
    // Same rule as the catalog (e.g. no IMF projections): never past its last published date.
    .filter((point) => !card.hasta || point.fecha <= card.hasta)
    .filter((point) => !desde || point.fecha >= desde)
    .filter((point) => !hasta || point.fecha.slice(0, hasta.length) <= hasta);
  const limit = Math.min(Math.max(Number(max) || MAX_POINTS, 1), MAX_POINTS);
  const truncated = points.length > limit;
  if (truncated) points = points.slice(-limit);
  return {
    ...seriesCard(card),
    datos: points,
    recortado: truncated ? `se devuelven las últimas ${limit} observaciones` : null,
  };
}
