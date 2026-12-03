// Estado de las fuentes: lee /data/status.json (lo genera `python run.py site` cada hora).
// Todo el texto de terceros se pinta como texto de React; nunca como HTML.
import { useEffect, useState } from 'react';

export const STATUS_URL = '/data/status.json';
const LOCALE = 'es-PE';
const TIME_ZONE = 'America/Lima';

export interface Check {
  at: string;
  ok: boolean;
  http: number;
  elapsed_ms?: number | null;
  error?: string;
  provider_status?: {
    page_url?: string;
    error?: string;
    components?: { name: string; status: string }[];
  } | null;
}

export interface License {
  name: string;
  commercial_use: string;
  redistribution: string;
  attribution_required: boolean | null;
  url?: string | null;
}

export interface Source {
  id: string;
  name: string;
  scope: string;
  scope_label: string;
  status_label: string;
  auth_label: string;
  formats: string[];
  url?: string | null;
  verified_on?: string | null;
  notes?: string | null;
  monitored?: boolean;
  state?: string;
  status_page?: string | null;
  license: License;
  last_check?: Check | null;
  // Share of our hourly checks in the last 14 days that answered as expected.
  probe_target?: 'datos' | 'descriptor' | 'credenciales' | 'portal' | null;
  probe_target_label?: string | null;
  availability?: { days: number; checks: number; ok: number; pct: number } | null;
}

export interface Change {
  at: string;
  source_id: string;
  name: string;
  from: { ok: boolean; http: number };
  to: { ok: boolean; http: number };
}

export interface StatusData {
  generated_at: string;
  cutoff?: string;
  summary: {
    sources: number;
    verified: number;
    no_key: number;
    monitored: number;
    responding: number;
    indicators: number;
    last_check_at?: string | null;
    oldest_check_at?: string | null;
  };
  scopes: { id: string; label: string }[];
  sources: Source[];
  changes: Change[];
}

export type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: StatusData };

// One request for the whole page: every section reads the same promise.
let pending: Promise<StatusData> | null = null;
function fetchStatus(): Promise<StatusData> {
  pending ??= fetch(STATUS_URL, { headers: { Accept: 'application/json' } }).then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json() as Promise<StatusData>;
  });
  return pending;
}

export function useStatus(): Load {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    fetchStatus()
      .then(data => alive && setLoad({ status: 'ready', data }))
      .catch(() => alive && setLoad({ status: 'error' }));
    return () => { alive = false; };
  }, []);
  return load;
}

const validDate = (iso?: string | null) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

export function formatDateTime(iso?: string | null): string {
  const date = validDate(iso);
  return date
    ? new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short', timeZone: TIME_ZONE }).format(date)
    : '—';
}

export function formatTime(iso?: string | null): string {
  const date = validDate(iso);
  return date ? new Intl.DateTimeFormat(LOCALE, { timeStyle: 'short', timeZone: TIME_ZONE }).format(date) : '—';
}

export function formatShortDate(iso?: string | null): string {
  const date = validDate(iso);
  return date ? new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', timeZone: TIME_ZONE }).format(date) : '—';
}

export function relativeTime(iso?: string | null): string {
  const date = validDate(iso);
  if (!date) return '';
  const seconds = (date.getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return 'hace un momento';
}

export type Tone = 'ok' | 'warn' | 'fail' | 'none';
export interface Health { tone: Tone; label: string }

// Published state per source (src/sinapsis/site.py). Red only after two failed checks in a row:
// a single failure stays amber ("sin confirmar") so we never accuse a provider over one blip.
const STATE_VIEW: Record<string, Health> = {
  senal_debil: { tone: 'warn', label: 'Señal débil' },
  degradado: { tone: 'warn', label: 'Degradado, según el proveedor' },
  mantenimiento: { tone: 'warn', label: 'En mantenimiento, según el proveedor' },
  caida_oficial: { tone: 'fail', label: 'Caída informada por el proveedor' },
  bloqueado: { tone: 'warn', label: 'Bloqueó nuestra prueba' },
  sin_confirmar: { tone: 'warn', label: 'Falló una vez, sin confirmar' },
  caido: { tone: 'fail', label: 'No responde (confirmado)' },
  sin_datos_recientes: { tone: 'none', label: 'Sin datos recientes' },
  sin_prueba: { tone: 'none', label: 'Sin prueba automática' },
};

export function health(source: Source): Health {
  const check = source.last_check;
  if (source.state && source.state !== 'operativo' && STATE_VIEW[source.state]) return STATE_VIEW[source.state];
  if (!source.monitored || !check) return { tone: 'none', label: 'Sin prueba automática' };
  if (!check.ok) return { tone: 'fail', label: 'Cambió o no responde' };
  // Payment APIs need merchant credentials: an anonymous probe only shows the API answers.
  // Say what answered: a portal page loading is not an API working.
  if (source.probe_target === 'portal') return { tone: 'ok', label: 'Portal en línea' };
  if (source.probe_target === 'credenciales' || source.scope === 'pagos') return { tone: 'ok', label: 'API responde' };
  // ok with a non-200 code means the expected answer, e.g. 400 when the API requires a key.
  return check.http === 200 ? { tone: 'ok', label: 'Responde' } : { tone: 'ok', label: 'Sin cambios' };
}

// States published on the provider's own status page (Atlassian Statuspage).
export const OFFICIAL_LABEL: Record<string, string> = {
  operational: 'Operativo',
  degraded_performance: 'Rendimiento degradado',
  partial_outage: 'Caída parcial',
  major_outage: 'Caída mayor',
  under_maintenance: 'En mantenimiento',
  not_found: 'Componente no encontrado',
};

export function checkMeta(source: Source): string {
  const check = source.last_check;
  if (!check) return `Verificado en el corte: ${source.verified_on || 'NE'}`;
  const expected = check.ok && check.http !== 200 ? ' esperado' : '';
  const elapsed = check.elapsed_ms != null ? ` · ${check.elapsed_ms} ms` : '';
  const stale = source.state === 'sin_datos_recientes' ? ' · dato antiguo' : '';
  return `HTTP ${check.http || 'sin respuesta'}${expected}${elapsed} · ${relativeTime(check.at)}${stale}`;
}

/** Plain-language check line for the cards; the HTTP detail lives on /desarrolladores and the API. */
export function checkSimple(source: Source): string {
  const check = source.last_check;
  if (!check) return 'Sin prueba automática';
  const stale = source.state === 'sin_datos_recientes' ? ' (dato antiguo)' : '';
  return `Revisado ${relativeTime(check.at)}${stale}`;
}

/** Fecha del último chequeo, con el rango si la corrida fue parcial. */
export function checkRange(summary: StatusData['summary']): string {
  if (!summary.last_check_at) return '';
  return summary.oldest_check_at && summary.oldest_check_at !== summary.last_check_at
    ? `Chequeos entre ${formatDateTime(summary.oldest_check_at)} y ${formatDateTime(summary.last_check_at)}`
    : formatDateTime(summary.last_check_at);
}

// The radar runs every hour; three missed runs mean something upstream stopped.
export const STALE_AFTER_HOURS = 3;

export function staleHours(data: StatusData, now: number = Date.now()): number | null {
  const last = validDate(data.summary.last_check_at || data.generated_at);
  if (!last) return null;
  const hours = (now - last.getTime()) / 3_600_000;
  return hours >= STALE_AFTER_HOURS ? Math.floor(hours) : null;
}
