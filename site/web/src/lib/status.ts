// Estado de las fuentes: lee /data/status.json (lo genera `python run.py site` cada hora).
// Todo el texto de terceros se pinta como texto de React; nunca como HTML.
import { useEffect, useState } from 'react';
import { locale, t } from './i18n';

export const STATUS_URL = '/data/status.json';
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
    ? new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short', timeZone: TIME_ZONE }).format(date)
    : '—';
}

export function formatTime(iso?: string | null): string {
  const date = validDate(iso);
  return date ? new Intl.DateTimeFormat(locale(), { timeStyle: 'short', timeZone: TIME_ZONE }).format(date) : '—';
}

export function formatShortDate(iso?: string | null): string {
  const date = validDate(iso);
  return date ? new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', timeZone: TIME_ZONE }).format(date) : '—';
}

export function relativeTime(iso?: string | null): string {
  const date = validDate(iso);
  if (!date) return '';
  const seconds = (date.getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return t('hace un momento', 'just now');
}

export type Tone = 'ok' | 'warn' | 'fail' | 'none';
export interface Health { tone: Tone; label: string }

// Published state per source (src/sinapsis/site.py). Red only after two failed checks in a row:
// a single failure stays amber ("sin confirmar") so we never accuse a provider over one blip.
const STATE_VIEW = (): Record<string, Health> => ({
  senal_debil: { tone: 'warn', label: t('Señal débil', 'Weak signal') },
  degradado: { tone: 'warn', label: t('Degradado, según el proveedor', 'Degraded, per the provider') },
  mantenimiento: { tone: 'warn', label: t('En mantenimiento, según el proveedor', 'Under maintenance, per the provider') },
  caida_oficial: { tone: 'fail', label: t('Caída informada por el proveedor', 'Outage reported by the provider') },
  bloqueado: { tone: 'warn', label: t('Bloqueó nuestra prueba', 'Blocked our check') },
  sin_confirmar: { tone: 'warn', label: t('Falló una vez, sin confirmar', 'Failed once, unconfirmed') },
  caido: { tone: 'fail', label: t('No responde (confirmado)', 'Not responding (confirmed)') },
  sin_datos_recientes: { tone: 'none', label: t('Sin datos recientes', 'No recent data') },
  sin_prueba: { tone: 'none', label: t('Sin prueba automática', 'No automatic check') },
});

export function health(source: Source): Health {
  const check = source.last_check;
  const view = STATE_VIEW();
  if (source.state && source.state !== 'operativo' && view[source.state]) return view[source.state];
  if (!source.monitored || !check) return { tone: 'none', label: t('Sin prueba automática', 'No automatic check') };
  if (!check.ok) return { tone: 'fail', label: t('Cambió o no responde', 'Changed or not responding') };
  // Payment APIs need merchant credentials: an anonymous probe only shows the API answers.
  // Say what answered: a portal page loading is not an API working.
  if (source.probe_target === 'portal') return { tone: 'ok', label: t('Portal en línea', 'Portal online') };
  if (source.probe_target === 'credenciales' || source.scope === 'pagos') return { tone: 'ok', label: t('API responde', 'API responds') };
  // ok with a non-200 code means the expected answer, e.g. 400 when the API requires a key.
  return check.http === 200 ? { tone: 'ok', label: t('Responde', 'Responds') } : { tone: 'ok', label: t('Sin cambios', 'No changes') };
}

// States published on the provider's own status page (Atlassian Statuspage).
const OFFICIAL: Record<string, [string, string]> = {
  operational: ['Operativo', 'Operational'],
  degraded_performance: ['Rendimiento degradado', 'Degraded performance'],
  partial_outage: ['Caída parcial', 'Partial outage'],
  major_outage: ['Caída mayor', 'Major outage'],
  under_maintenance: ['En mantenimiento', 'Under maintenance'],
  not_found: ['Componente no encontrado', 'Component not found'],
};

export function officialLabel(status: string): string | undefined {
  const pair = OFFICIAL[status];
  return pair ? t(pair[0], pair[1]) : undefined;
}

export function checkMeta(source: Source): string {
  const check = source.last_check;
  if (!check) return `${t('Verificado en el corte', 'Verified at cutoff')}: ${source.verified_on || 'NE'}`;
  const expected = check.ok && check.http !== 200 ? t(' esperado', ' expected') : '';
  const elapsed = check.elapsed_ms != null ? ` · ${check.elapsed_ms} ms` : '';
  const stale = source.state === 'sin_datos_recientes' ? t(' · dato antiguo', ' · old data') : '';
  return `HTTP ${check.http || t('sin respuesta', 'no response')}${expected}${elapsed} · ${relativeTime(check.at)}${stale}`;
}

/** Plain-language check line for the cards; the HTTP detail lives on /desarrolladores and the API. */
export function checkSimple(source: Source): string {
  const check = source.last_check;
  if (!check) return t('Sin prueba automática', 'No automatic check');
  const stale = source.state === 'sin_datos_recientes' ? t(' (dato antiguo)', ' (old data)') : '';
  return `${t('Revisado', 'Checked')} ${relativeTime(check.at)}${stale}`;
}

/** Fecha del último chequeo, con el rango si la corrida fue parcial. */
export function checkRange(summary: StatusData['summary']): string {
  if (!summary.last_check_at) return '';
  return summary.oldest_check_at && summary.oldest_check_at !== summary.last_check_at
    ? t(`Chequeos entre ${formatDateTime(summary.oldest_check_at)} y ${formatDateTime(summary.last_check_at)}`, `Checks between ${formatDateTime(summary.oldest_check_at)} and ${formatDateTime(summary.last_check_at)}`)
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
