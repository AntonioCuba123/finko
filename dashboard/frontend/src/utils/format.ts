import { IndicatorId, IndicatorFrequency } from '../types/indicators';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

export function formatNumber(value: number, unit: string): string {
  const abs = Math.abs(value);

  if (unit.includes('%')) {
    // Levels and rates: no forced "+" sign (a 4.50 % rate is not a gain).
    return `${value.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
  }

  // Exchange rates ("PEN por USD"): three decimals, as the SBS publishes them.
  if (unit.includes(' por ')) {
    // Monedas de poco valor (peso chileno: ~0,004 soles) necesitan más decimales.
    if (Math.abs(value) > 0 && Math.abs(value) < 0.1) {
      return value.toLocaleString('es-PE', { maximumSignificantDigits: 4 });
    }
    return value.toLocaleString('es-PE', { minimumFractionDigits: 3, maximumFractionDigits: 4 });
  }

  // Already in millions (trade balance): whole numbers.
  if (unit.toLowerCase().includes('millones')) {
    return value.toLocaleString('es-PE', { maximumFractionDigits: 0 });
  }

  // Montos tabulares (p. ej. deuda MEF): no son una serie monetaria normalizada
  if (unit.includes('registro')) {
    return value.toLocaleString('es-PE', { maximumFractionDigits: 2 });
  }

  if (unit.includes('USD') || unit.includes('PEN') || unit.includes('BRL') || unit.includes('EUR')) {
    if (abs >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
    if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${(value / 1e3).toFixed(2)}K`;
    return value.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  if (unit.includes('personas')) {
    if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
    return value.toLocaleString('es-PE');
  }

  return value.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export function formatCompactNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(2)}K`;
  return value.toFixed(2);
}

export function formatDate(dateStr: string): string {
  try {
    const date = parseISO(dateStr);
    return format(date, 'dd/MM/yyyy', { locale: es });
  } catch {
    return dateStr;
  }
}

/** The period a value refers to, at the series' own resolution: 1 dic 2026, oct 2026, 2025. */
export function formatPeriod(dateStr: string, frequency?: IndicatorFrequency): string {
  try {
    const date = parseISO(dateStr);
    if (frequency === 'anual') return format(date, 'yyyy', { locale: es });
    if (frequency === 'mensual') return format(date, 'MMM yyyy', { locale: es });
    return format(date, 'd MMM yyyy', { locale: es });
  } catch {
    return dateStr;
  }
}

export function formatDateTime(dateStr: string): string {
  try {
    const date = parseISO(dateStr);
    return format(date, 'dd/MM/yyyy HH:mm', { locale: es });
  } catch {
    return dateStr;
  }
}

export function formatRelativeTime(dateStr: string): string {
  try {
    const date = parseISO(dateStr);
    return formatDistanceToNow(date, { addSuffix: true, locale: es });
  } catch {
    return dateStr;
  }
}

export type TrendPreference = 'higher' | 'lower' | 'neutral';

export function getTrendClass(
  current: number,
  previous: number,
  preference: TrendPreference = 'higher',
): 'positive' | 'negative' | 'neutral' {
  if (current === previous || preference === 'neutral') return 'neutral';
  const isPositive = preference === 'lower' ? current < previous : current > previous;
  return isPositive ? 'positive' : 'negative';
}

export function getTrendArrow(current: number, previous: number): string {
  if (current > previous) return '▲';
  if (current < previous) return '▼';
  return '◆';
}

export function getTrendChange(current: number, previous: number, unit: string): string {
  if (unit.toLowerCase().includes('registro')) return '—';
  if (unit.includes('%')) {
    const change = current - previous;
    return `${change >= 0 ? '+' : ''}${change.toFixed(2)} pp`;
  }
  if (previous === 0) return '—';
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}

export const INDICATOR_CONFIG: Record<IndicatorId, {
  emoji: string;
  shortName: string;
  color: string;
  trendPreference?: TrendPreference;
}> = {
  pe_tc_sbs_eur: { emoji: '€', shortName: 'TC euro', color: 'bloomberg-accent' },
  pe_tc_brl_mensual: { emoji: '🇧🇷', shortName: 'TC real', color: 'bloomberg-accent' },
  pe_tc_clp_mensual: { emoji: '🇨🇱', shortName: 'TC peso chileno', color: 'bloomberg-accent' },
  pe_tc_sbs_venta: { emoji: '💲', shortName: 'TC SBS', color: 'bloomberg-accent' },
  pe_ipc_var_mensual: { emoji: '📊', shortName: 'IPC Mensual', color: 'bloomberg-green', trendPreference: 'lower' },
  pe_ipc_var_12m: { emoji: '📈', shortName: 'IPC 12M', color: 'bloomberg-green', trendPreference: 'lower' },
  pe_tasa_referencia_bcrp: { emoji: '🏛️', shortName: 'Tasa BCRP', color: 'bloomberg-red', trendPreference: 'neutral' },
  pe_balanza_comercial: { emoji: '🚢', shortName: 'Balanza comercial', color: 'bloomberg-green', trendPreference: 'higher' },
  pe_pbi_var: { emoji: '📊', shortName: 'PBI total', color: 'bloomberg-green' },
  pe_pbi_agropecuario: { emoji: '🌾', shortName: 'Agropecuario', color: 'bloomberg-green' },
  pe_pbi_pesca: { emoji: '🐟', shortName: 'Pesca', color: 'bloomberg-green' },
  pe_pbi_mineria: { emoji: '⛏️', shortName: 'Minería e hidrocarburos', color: 'bloomberg-green' },
  pe_pbi_manufactura: { emoji: '🏭', shortName: 'Manufactura', color: 'bloomberg-green' },
  pe_pbi_electricidad: { emoji: '⚡', shortName: 'Electricidad y agua', color: 'bloomberg-green' },
  pe_pbi_construccion: { emoji: '🏗️', shortName: 'Construcción', color: 'bloomberg-green' },
  pe_pbi_comercio: { emoji: '🛒', shortName: 'Comercio', color: 'bloomberg-green' },
  pe_pbi_servicios: { emoji: '💼', shortName: 'Otros servicios', color: 'bloomberg-green' },
  pe_deuda_atendida_mef: { emoji: '🏦', shortName: 'Deuda MEF', color: 'bloomberg-accent', trendPreference: 'neutral' },
  intl_pib_per_usd: { emoji: '💰', shortName: 'PBI USD', color: 'bloomberg-green' },
  intl_poblacion_per: { emoji: '👥', shortName: 'Población', color: 'bloomberg-accent' },
  intl_pib_per_crecimiento: { emoji: '📈', shortName: 'Crec. PBI', color: 'bloomberg-green' },
  intl_tc_usd_eur: { emoji: '💶', shortName: 'USD/EUR', color: 'bloomberg-accent' },
  intl_tasa_politica_eeuu: { emoji: '🏛️', shortName: 'Tasa Fed', color: 'bloomberg-red' },
  intl_tc_usd_brl: { emoji: '🇧🇷', shortName: 'USD/BRL', color: 'bloomberg-accent' },
  intl_inflacion_per: { emoji: '📉', shortName: 'Inflación anual (BM)', color: 'bloomberg-green', trendPreference: 'lower' },
  intl_agricultura_per: { emoji: '🌾', shortName: 'Agricultura', color: 'bloomberg-accent' },
  intl_com_cobre: { emoji: '🟠', shortName: 'Cobre', color: 'bloomberg-accent' },
  intl_com_estano: { emoji: '🔩', shortName: 'Estaño', color: 'bloomberg-green' },
  intl_com_oro: { emoji: '🟡', shortName: 'Oro', color: 'bloomberg-accent' },
  intl_com_plata: { emoji: '⚪', shortName: 'Plata', color: 'bloomberg-text' },
  intl_com_plomo: { emoji: '🔧', shortName: 'Plomo', color: 'bloomberg-red' },
  intl_com_zinc: { emoji: '⚙️', shortName: 'Zinc', color: 'bloomberg-green' },
  intl_com_niquel: { emoji: '🔋', shortName: 'Níquel', color: 'bloomberg-accent' },
  intl_com_petroleo_wti: { emoji: '🛢️', shortName: 'WTI', color: 'bloomberg-red' },
  intl_com_cafe_arabica: { emoji: '☕', shortName: 'Café arábica', color: 'bloomberg-accent' },
  intl_com_cacao: { emoji: '🍫', shortName: 'Cacao', color: 'bloomberg-red' },
  intl_com_harina_pescado: { emoji: '🐟', shortName: 'Harina pescado', color: 'bloomberg-green' },
  intl_crypto_btc_usd: { emoji: '₿', shortName: 'Bitcoin', color: 'bloomberg-accent' },
};

export function getFrequencyRefreshMs(freq: IndicatorFrequency): number {
  switch (freq) {
    case 'diaria': return 5 * 60 * 1000; // 5 min
    case 'mensual': return 30 * 60 * 1000; // 30 min
    case 'anual': return 60 * 60 * 1000; // 1 hour
    case 'irregular': return 15 * 60 * 1000; // 15 min
  }
}