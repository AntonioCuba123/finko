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

export async function seriesValues(env, id, { desde, hasta, max, calculo } = {}) {
  if (!id || typeof id !== 'string') throw new BadRequest('falta el id de la serie (ver buscar_series)');
  if (calculo && !CALCS[calculo]) throw new BadRequest(`cálculo desconocido: ${calculo}. Usa: ${Object.keys(CALCS).join(', ')}`);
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
    .filter((point) => !card.hasta || point.fecha <= card.hasta);
  // Calculate over the whole series first, so the first months of the range have their base.
  if (calculo) points = applyCalc(points, calculo, card.unidad, card.frecuencia, card.id);
  points = points
    .filter((point) => !desde || point.fecha >= desde.slice(0, point.fecha.length))
    .filter((point) => !hasta || point.fecha.slice(0, hasta.length) <= hasta);
  const limit = Math.min(Math.max(Number(max) || MAX_POINTS, 1), MAX_POINTS);
  const truncated = points.length > limit;
  if (truncated) points = points.slice(-limit);
  return {
    ...seriesCard(card),
    calculo: calculo
      ? {
          tipo: calculo,
          descripcion: CALCS[calculo],
          unidad: calculo === 'promedio_anual' ? card.unidad : { pp: 'pp (puntos porcentuales)', '%': '%' }[deltaUnit(card.unidad, card.id)] ?? card.unidad,
        }
      : null,
    datos: points,
    recortado: truncated ? `se devuelven las últimas ${limit} observaciones` : null,
  };
}

// ---- Cálculos sobre una serie (variaciones y promedios), para que el agente no haga la aritmética.

export const CALCS = {
  var_12m: 'Cambio frente al mismo período de hace 12 meses',
  var_mensual: 'Cambio frente al período de hace 1 mes',
  promedio_anual: 'Promedio de cada año calendario',
};

const isRate = (unit) => String(unit || '').includes('%');
// Balances can cross zero (a surplus turns into a deficit), so a % change is meaningless:
// they change in their own unit (e.g. millones US$).
const BALANCES = new Set(['pe_balanza_comercial']);

export function deltaUnit(unit, id) {
  if (isRate(unit)) return 'pp';
  if (BALANCES.has(id)) return unit;
  return '%';
}

function daysInMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

// Same day N months back, clamped to the end of the month (31 mar - 1 mes = 28/29 feb).
export function shiftMonths(fecha, months) {
  const [y, m, d] = fecha.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const day = Math.min(d || 1, daysInMonth(target.getUTCFullYear(), target.getUTCMonth()));
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), day)).toISOString().slice(0, 10);
}

const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// Last observation on or before the target date, if it is close enough (weekends, holidays).
function pointAt(points, target, toleranceDays = 7) {
  let found = null;
  for (const point of points) {
    if (point.fecha > target) break;
    found = point;
  }
  return found && dayDiff(found.fecha, target) <= toleranceDays ? found : null;
}

const round = (value, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits;

// Rates and percentages change in percentage points; levels change in percent.
export function change(current, previous, unit, id) {
  if (previous === null || previous === undefined || current === null || current === undefined) return null;
  const kind = deltaUnit(unit, id);
  if (kind !== '%') return { valor: round(current - previous), unidad: kind };
  if (previous === 0) return null;
  return { valor: round((current / previous - 1) * 100), unidad: '%' };
}

export function applyCalc(points, calc, unit, frequency, id) {
  if (calc === 'promedio_anual') {
    const years = new Map();
    for (const point of points) {
      const year = point.fecha.slice(0, 4);
      const entry = years.get(year) || { suma: 0, n: 0 };
      entry.suma += point.valor;
      entry.n += 1;
      years.set(year, entry);
    }
    return [...years].map(([year, { suma, n }]) => ({ fecha: year, valor: round(suma / n), observaciones: n }));
  }
  const months = calc === 'var_12m' ? 12 : 1;
  if (calc === 'var_mensual' && frequency === 'anual') throw new BadRequest('var_mensual no aplica a una serie anual');
  const out = [];
  for (const point of points) {
    const base = pointAt(points, shiftMonths(point.fecha, -months));
    const delta = base ? change(point.valor, base.valor, unit, id) : null;
    if (delta) out.push({ fecha: point.fecha, valor: delta.valor, actual: point.valor, base: { fecha: base.fecha, valor: base.valor } });
  }
  return out;
}

// ---- Panorama: el último dato de los indicadores clave, con su variación y su cita.

export const PANORAMA_GROUPS = {
  precios: ['pe_ipc_var_12m', 'pe_ipc_var_mensual'],
  politica_monetaria: ['pe_tasa_referencia_bcrp', 'intl_tasa_politica_eeuu'],
  credito: ['pe_credito_privado_var12m', 'pe_credito_privado_saldo'],
  actividad: ['pe_pbi_var', 'pe_pbi_mineria', 'pe_pbi_construccion', 'pe_pbi_comercio'],
  sector_externo: ['pe_balanza_comercial', 'pe_tc_sbs_venta'],
  // Metales, energía, agro y pesca, fertilizantes. Cualquier otra serie intl_com_* del catálogo se agrega al final.
  materias_primas: [
    'intl_com_cobre', 'intl_com_oro', 'intl_com_plata', 'intl_com_zinc', 'intl_com_plomo', 'intl_com_estano', 'intl_com_niquel', 'intl_com_hierro',
    'intl_com_petroleo_wti', 'intl_com_petroleo_brent',
    'intl_com_cafe_arabica', 'intl_com_cacao', 'intl_com_harina_pescado', 'intl_com_soja', 'intl_com_maiz', 'intl_com_trigo', 'intl_com_azucar', 'intl_com_aceite_palma',
    'intl_com_urea', 'intl_com_dap',
  ],
};

const COMMODITY_PREFIX = 'intl_com_';

function groupIds(group, catalog) {
  const ids = PANORAMA_GROUPS[group];
  if (group !== 'materias_primas') return ids;
  const extra = catalog.series.map((series) => series.id).filter((id) => id.startsWith(COMMODITY_PREFIX) && !ids.includes(id));
  return [...ids, ...extra];
}

export async function economicPanorama(env, { grupos } = {}) {
  const wanted = grupos && grupos.length ? grupos : Object.keys(PANORAMA_GROUPS);
  const unknown = wanted.filter((group) => !PANORAMA_GROUPS[group]);
  if (unknown.length) throw new BadRequest(`grupo desconocido: ${unknown.join(', ')}. Usa: ${Object.keys(PANORAMA_GROUPS).join(', ')}`);
  const [catalog, values] = await Promise.all([loadCatalog(env), asset(env, VALUES_PATH)]);
  const byId = new Map(values.map((item) => [item.meta.id, item]));
  const missing = [];
  const result = {};
  for (const group of wanted) {
    result[group] = [];
    for (const id of groupIds(group, catalog)) {
      const card = catalog.series.find((series) => series.id === id);
      const points = (byId.get(id)?.data || [])
        .filter((point) => point.value !== null && point.value !== undefined)
        .map((point) => ({ fecha: String(point.date).slice(0, 10), valor: point.value }))
        .filter((point) => !card?.hasta || point.fecha <= card.hasta);
      if (!card || !points.length) {
        missing.push(id);
        continue;
      }
      const last = points[points.length - 1];
      const previous = points.length > 1 ? points[points.length - 2] : null;
      const yearAgo = pointAt(points, shiftMonths(last.fecha, -12));
      result[group].push({
        id,
        nombre: card.nombre,
        unidad: card.unidad,
        frecuencia: card.frecuencia,
        ultimo: last,
        anterior: previous,
        variacion_vs_anterior: previous ? change(last.valor, previous.valor, card.unidad, id) : null,
        hace_12_meses: yearAgo,
        variacion_12m: yearAgo ? change(last.valor, yearAgo.valor, card.unidad, id) : null,
        fuente: card.fuente,
        cita: card.cita,
      });
    }
  }
  return {
    descripcion: 'Último dato publicado de indicadores clave de Perú y su contexto, con la variación frente al dato anterior y frente a hace 12 meses. Las tasas y porcentajes cambian en puntos porcentuales (pp); los saldos que pueden ser negativos (balanza comercial), en su propia unidad; los demás niveles, en %.',
    grupos: result,
    no_disponibles: missing,
    nota: 'Cada indicador tiene su propia fecha: compara fechas antes de relacionarlos. Es una descripción de datos públicos, no una recomendación de inversión.',
    ver: `${SITE}/dashboard/`,
  };
}
