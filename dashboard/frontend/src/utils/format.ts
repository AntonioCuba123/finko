import { IndicatorId, IndicatorFrequency } from '../types/indicators';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import { enUS, es } from 'date-fns/locale';
import { getLang, loc } from '../i18n';

const dfLocale = () => (getLang() === 'en' ? enUS : es);

export function formatNumber(value: number, unit: string): string {
  const abs = Math.abs(value);

  if (unit.includes('%')) {
    // Levels and rates: no forced "+" sign (a 4.50 % rate is not a gain).
    return `${value.toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
  }

  // Exchange rates ("PEN por USD"): three decimals, as the SBS publishes them.
  if (unit.includes(' por ')) {
    // Monedas de poco valor (peso chileno: ~0,004 soles) necesitan más decimales.
    if (Math.abs(value) > 0 && Math.abs(value) < 0.1) {
      return value.toLocaleString(loc(), { maximumSignificantDigits: 4 });
    }
    return value.toLocaleString(loc(), { minimumFractionDigits: 3, maximumFractionDigits: 4 });
  }

  // Already in millions (trade balance): whole numbers.
  if (unit.toLowerCase().includes('millones')) {
    return value.toLocaleString(loc(), { maximumFractionDigits: 0 });
  }

  // Montos tabulares (p. ej. deuda MEF): no son una serie monetaria normalizada
  if (unit.includes('registro')) {
    return value.toLocaleString(loc(), { maximumFractionDigits: 2 });
  }

  if (unit.includes('USD') || unit.includes('PEN') || unit.includes('BRL') || unit.includes('EUR')) {
    if (abs >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
    if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${(value / 1e3).toFixed(2)}K`;
    return value.toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  if (unit.includes('personas')) {
    if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
    return value.toLocaleString(loc());
  }

  return value.toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 4 });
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
    return format(date, 'dd/MM/yyyy', { locale: dfLocale() });
  } catch {
    return dateStr;
  }
}

/** The period a value refers to, at the series' own resolution: 1 dic 2026, oct 2026, 2025. */
export function formatPeriod(dateStr: string, frequency?: IndicatorFrequency): string {
  try {
    const date = parseISO(dateStr);
    if (frequency === 'anual') return format(date, 'yyyy', { locale: dfLocale() });
    if (frequency === 'mensual') return format(date, 'MMM yyyy', { locale: dfLocale() });
    return format(date, 'd MMM yyyy', { locale: dfLocale() });
  } catch {
    return dateStr;
  }
}

export function formatDateTime(dateStr: string): string {
  try {
    const date = parseISO(dateStr);
    return format(date, 'dd/MM/yyyy HH:mm', { locale: dfLocale() });
  } catch {
    return dateStr;
  }
}

export function formatRelativeTime(dateStr: string): string {
  try {
    const date = parseISO(dateStr);
    return formatDistanceToNow(date, { addSuffix: true, locale: dfLocale() });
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
  pe_credito_privado_var12m: { emoji: '🏦', shortName: 'Crédito privado (12m)', color: 'bloomberg-accent', trendPreference: 'neutral' },
  pe_credito_privado_saldo: { emoji: '💳', shortName: 'Crédito privado (saldo)', color: 'bloomberg-accent', trendPreference: 'neutral' },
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
  intl_com_hierro: { emoji: '⛏️', shortName: 'Hierro', color: 'bloomberg-red' },
  intl_com_petroleo_brent: { emoji: '🛢️', shortName: 'Brent', color: 'bloomberg-red' },
  intl_com_soja: { emoji: '🫘', shortName: 'Soya', color: 'bloomberg-green' },
  intl_com_maiz: { emoji: '🌽', shortName: 'Maíz', color: 'bloomberg-accent' },
  intl_com_trigo: { emoji: '🌾', shortName: 'Trigo', color: 'bloomberg-accent' },
  intl_com_azucar: { emoji: '🍬', shortName: 'Azúcar', color: 'bloomberg-text' },
  intl_com_aceite_palma: { emoji: '🌴', shortName: 'Aceite palma', color: 'bloomberg-green' },
  intl_com_urea: { emoji: '🧪', shortName: 'Urea', color: 'bloomberg-accent' },
  intl_com_dap: { emoji: '🧪', shortName: 'DAP', color: 'bloomberg-green' },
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
// Nombres cortos en inglés (el catálogo y sus fuentes están en español).
const SHORT_EN: Partial<Record<IndicatorId, string>> = {
  pe_tc_sbs_eur: 'Euro FX', pe_tc_brl_mensual: 'Real FX', pe_tc_clp_mensual: 'Chilean peso FX', pe_tc_sbs_venta: 'SBS USD FX',
  pe_ipc_var_mensual: 'CPI monthly', pe_ipc_var_12m: 'CPI 12M', pe_tasa_referencia_bcrp: 'BCRP policy rate',
  pe_balanza_comercial: 'Trade balance', pe_credito_privado_var12m: 'Private credit (12m)', pe_credito_privado_saldo: 'Private credit (stock)',
  pe_pbi_var: 'Total GDP', pe_pbi_agropecuario: 'Agriculture', pe_pbi_pesca: 'Fishing', pe_pbi_mineria: 'Mining & hydrocarbons',
  pe_pbi_manufactura: 'Manufacturing', pe_pbi_electricidad: 'Electricity & water', pe_pbi_construccion: 'Construction',
  pe_pbi_comercio: 'Retail & trade', pe_pbi_servicios: 'Other services', pe_deuda_atendida_mef: 'MEF debt',
  intl_pib_per_usd: 'GDP USD', intl_poblacion_per: 'Population', intl_pib_per_crecimiento: 'GDP growth',
  intl_tasa_politica_eeuu: 'Fed rate', intl_inflacion_per: 'Annual inflation (WB)', intl_agricultura_per: 'Agriculture',
  intl_com_cobre: 'Copper', intl_com_estano: 'Tin', intl_com_oro: 'Gold', intl_com_plata: 'Silver', intl_com_plomo: 'Lead',
  intl_com_niquel: 'Nickel', intl_com_cafe_arabica: 'Arabica coffee', intl_com_cacao: 'Cocoa', intl_com_harina_pescado: 'Fishmeal',
  intl_com_hierro: 'Iron ore', intl_com_petroleo_brent: 'Brent', intl_com_soja: 'Soybeans', intl_com_maiz: 'Corn',
  intl_com_trigo: 'Wheat', intl_com_azucar: 'Sugar', intl_com_aceite_palma: 'Palm oil', intl_com_urea: 'Urea', intl_com_dap: 'DAP',
};

export function shortName(id: IndicatorId): string {
  return getLang() === 'en' ? (SHORT_EN[id] ?? INDICATOR_CONFIG[id].shortName) : INDICATOR_CONFIG[id].shortName;
}

const UNIT_EN: Record<string, string> = {
  'PEN por USD': 'PEN per USD', 'PEN por EUR': 'PEN per EUR', 'PEN por BRL': 'PEN per BRL', 'PEN por CLP': 'PEN per CLP',
  'USD por EUR': 'USD per EUR', 'USD por BRL': 'USD per BRL', 'millones US$': 'US$ million', 'millones S/': 'S/ million',
  'USD corrientes': 'current USD', personas: 'people', '% del PIB': '% of GDP',
  'USD por tonelada métrica': 'USD per metric ton', 'USD por onza troy': 'USD per troy ounce', 'USD por barril': 'USD per barrel',
  'USD por kilogramo': 'USD per kilogram',
};

/** Unidad para mostrar; la lógica de formato sigue usando la unidad original en español. */
export function unitLabel(unit: string): string {
  return getLang() === 'en' ? (UNIT_EN[unit] ?? unit) : unit;
}

const FREQ_EN: Record<string, string> = { diaria: 'daily', mensual: 'monthly', anual: 'annual', irregular: 'irregular' };

export function frequencyLabel(freq: string): string {
  return getLang() === 'en' ? (FREQ_EN[freq] ?? freq) : freq;
}
