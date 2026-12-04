export type IndicatorId =
  | 'pe_tc_sbs_venta'
  | 'pe_tc_sbs_eur'
  | 'pe_tc_brl_mensual'
  | 'pe_tc_clp_mensual'
  | 'pe_ipc_var_mensual'
  | 'pe_ipc_var_12m'
  | 'pe_tasa_referencia_bcrp'
  | 'pe_balanza_comercial'
  | 'pe_credito_privado_var12m'
  | 'pe_credito_privado_saldo'
  | 'pe_pbi_var'
  | 'pe_pbi_agropecuario'
  | 'pe_pbi_pesca'
  | 'pe_pbi_mineria'
  | 'pe_pbi_manufactura'
  | 'pe_pbi_electricidad'
  | 'pe_pbi_construccion'
  | 'pe_pbi_comercio'
  | 'pe_pbi_servicios'
  | 'pe_deuda_atendida_mef'
  | 'intl_pib_per_usd'
  | 'intl_poblacion_per'
  | 'intl_pib_per_crecimiento'
  | 'intl_tc_usd_eur'
  | 'intl_tasa_politica_eeuu'
  | 'intl_tc_usd_brl'
  | 'intl_inflacion_per'
  | 'intl_agricultura_per'
  | 'intl_com_cobre'
  | 'intl_com_estano'
  | 'intl_com_oro'
  | 'intl_com_plata'
  | 'intl_com_plomo'
  | 'intl_com_zinc'
  | 'intl_com_niquel'
  | 'intl_com_petroleo_wti'
  | 'intl_com_cafe_arabica'
  | 'intl_com_cacao'
  | 'intl_com_harina_pescado'
  | 'intl_com_hierro'
  | 'intl_com_petroleo_brent'
  | 'intl_com_soja'
  | 'intl_com_maiz'
  | 'intl_com_trigo'
  | 'intl_com_azucar'
  | 'intl_com_aceite_palma'
  | 'intl_com_urea'
  | 'intl_com_dap'
  | 'intl_crypto_btc_usd';

export type IndicatorSource = 'bcrp' | 'mef' | 'worldbank' | 'worldbank_pink_sheet' | 'imf' | 'ecb' | 'bis' | 'bcb_sgs' | 'coinbase';

export type IndicatorFrequency = 'diaria' | 'mensual' | 'anual' | 'irregular';
export type IndicatorStatus = 'verified' | 'por_revisar' | 'degraded' | 'failed' | 'license_restricted';

export interface IndicatorMeta {
  id: IndicatorId;
  name: string;
  source: IndicatorSource;
  extractor: string;
  frequency: IndicatorFrequency;
  unit: string;
  status: IndicatorStatus;
  series?: string;
  verified_title?: string;
  lookback_days?: number;
  resource_id?: string;
  license_name?: string;  // Nueva: nombre de la licencia para display
  license_url?: string;   // Nueva: URL de la licencia para display
  license_restricted?: boolean;  // Nueva: si requiere atención
}

export interface DataPoint {
  date: string;
  value: number;
}

export interface ObservationFreshness {
  latest_date?: string | null;
  age_days?: number | null;
  status: 'fresh' | 'stale' | 'unknown' | 'future';
}

export interface IndicatorData {
  meta: IndicatorMeta;
  data: DataPoint[];
  last_updated: string;
  freshness?: ObservationFreshness;
  sha256?: string;
  license_alert?: { type: 'warning' | 'info' | 'none'; message: string };
  attribution?: import('../staticMode').Attribution;
}

export interface WSMessage {
  type: 'init' | 'update' | 'heartbeat' | 'error';
  payload: IndicatorData | IndicatorData[] | { message: string } | null;
  timestamp: string;
}

export interface WSConnectionState {
  status: 'connecting' | 'connected' | 'disconnected' | 'error' | 'snapshot';
  lastMessage?: string;
  reconnectAttempts: number;
}