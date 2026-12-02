import type { DataPoint } from './indicators';

export interface ForecastAvailability {
  indicator_id: string;
  name: string;
  unit: string;
  observations: number;
  last_observed_date?: string | null;
  available: boolean;
  reason?: string | null;
}

export interface ForecastAvailabilityResponse {
  indicators: ForecastAvailability[];
  count: number;
}

export interface ForecastPoint {
  date: string;
  forecast: number;
  lower_80: number;
  upper_80: number;
}

export interface ForecastModelScore {
  model: string;
  mae?: number | null;
  mase?: number | null;
  folds: number;
  available: boolean;
  detail?: string | null;
}

export interface ForecastResponse {
  indicator_id: string;
  name: string;
  unit: string;
  selected_model: string;
  observations: number;
  history_start: string;
  history_end: string;
  validation_folds: number;
  history: DataPoint[];
  model_scores: ForecastModelScore[];
  forecasts: ForecastPoint[];
  generated_at: string;
}
