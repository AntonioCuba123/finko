import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Panel } from '../components/Panel';
import type {
  ForecastAvailability,
  ForecastAvailabilityResponse,
  ForecastResponse,
} from '../types/forecasts';
import { formatDate, formatNumber } from '../utils/format';

const ForecastChart = lazy(() =>
  import('../components/ForecastChart').then(module => ({
    default: module.ForecastChart,
  }))
);

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error desconocido al solicitar la proyección.';
}

export function Forecasts() {
  const [availability, setAvailability] = useState<ForecastAvailability[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/forecasts/available', { signal: controller.signal })
      .then(async response => {
        const payload = await response.json() as ForecastAvailabilityResponse | { detail?: string };
        if (!response.ok) {
          throw new Error('detail' in payload && payload.detail
            ? payload.detail
            : 'No se pudo consultar la disponibilidad de proyecciones.');
        }
        return payload as ForecastAvailabilityResponse;
      })
      .then(payload => {
        setAvailability(payload.indicators);
        const firstAvailable = payload.indicators.find(indicator => indicator.available);
        setSelectedId(firstAvailable?.indicator_id ?? '');
      })
      .catch(error => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setAvailabilityError(getErrorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setAvailabilityLoading(false);
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const selected = availability.find(indicator => indicator.indicator_id === selectedId);
    if (!selectedId || !selected?.available) {
      setForecast(null);
      setForecastError(null);
      return;
    }

    const controller = new AbortController();
    setForecast(null);
    setForecastError(null);
    setForecastLoading(true);
    fetch(`/api/forecasts/${encodeURIComponent(selectedId)}`, { signal: controller.signal })
      .then(async response => {
        const payload = await response.json() as ForecastResponse | { detail?: string };
        if (!response.ok) {
          throw new Error('detail' in payload && payload.detail
            ? payload.detail
            : 'No se pudo calcular la proyección.');
        }
        return payload as ForecastResponse;
      })
      .then(setForecast)
      .catch(error => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setForecastError(getErrorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setForecastLoading(false);
      });

    return () => controller.abort();
  }, [availability, selectedId]);

  const selectedIndicator = useMemo(
    () => availability.find(indicator => indicator.indicator_id === selectedId),
    [availability, selectedId],
  );
  const selectedModelScore = forecast?.model_scores.find(
    score => score.model === forecast.selected_model,
  );

  return (
    <div className="flex-1 overflow-y-auto p-2">
      <Panel
        title="Proyecciones a tres meses"
        subtitle="Pronósticos mensuales experimentales; no son recomendaciones de inversión."
      >
        {availabilityLoading ? (
          <div className="py-8 text-center text-xs text-bloomberg-textMuted">
            Consultando series disponibles...
          </div>
        ) : availabilityError ? (
          <div role="alert" className="border-l-2 border-bloomberg-red px-3 py-2 text-sm text-bloomberg-red">
            {availabilityError}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="forecast-indicator" className="text-xs font-mono text-bloomberg-textMuted">
                Indicador
              </label>
              <select
                id="forecast-indicator"
                value={selectedId}
                onChange={event => setSelectedId(event.target.value)}
                className="border border-bloomberg-border bg-bloomberg-bg px-2 py-1 text-xs font-mono text-bloomberg-text"
              >
                {availability.map(indicator => (
                  <option
                    key={indicator.indicator_id}
                    value={indicator.indicator_id}
                    disabled={!indicator.available}
                  >
                    {indicator.name}{indicator.available ? '' : ` — ${indicator.reason ?? 'No disponible'}`}
                  </option>
                ))}
              </select>
              {selectedIndicator && (
                <span className="text-[10px] font-mono text-bloomberg-textMuted">
                  {selectedIndicator.observations} observaciones
                  {selectedIndicator.last_observed_date
                    ? ` · último dato ${formatDate(selectedIndicator.last_observed_date)}`
                    : ''}
                </span>
              )}
            </div>

            {forecastLoading && (
              <div className="py-8 text-center text-xs text-bloomberg-textMuted">
                Evaluando modelos con validación temporal...
              </div>
            )}
            {forecastError && (
              <div role="alert" className="mt-3 border-l-2 border-bloomberg-red px-3 py-2 text-sm text-bloomberg-red">
                {forecastError}
              </div>
            )}
            {!forecastLoading && !forecastError && !selectedId && (
              <div className="py-8 text-center text-xs text-bloomberg-textMuted">
                No hay series aptas para proyección. Se requieren datos mensuales regulares con historial suficiente.
              </div>
            )}
            {forecast && (
              <>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="border border-bloomberg-border p-2">
                    <div className="metric-label">Modelo seleccionado</div>
                    <div className="text-sm font-mono text-bloomberg-accent">{forecast.selected_model}</div>
                  </div>
                  <div className="border border-bloomberg-border p-2">
                    <div className="metric-label">MASE · menor es mejor</div>
                    <div className="text-sm font-mono text-bloomberg-text">
                      {selectedModelScore?.mase == null
                        ? '—'
                        : formatNumber(selectedModelScore.mase, '')}
                    </div>
                  </div>
                  <div className="border border-bloomberg-border p-2">
                    <div className="metric-label">Datos usados / cortes</div>
                    <div className="text-sm font-mono text-bloomberg-text">
                      {forecast.observations} / {forecast.validation_folds}
                    </div>
                  </div>
                </div>
                {selectedModelScore?.model === 'Persistencia (último valor)' && (
                  <div className="mt-2 border-l-2 border-bloomberg-accent px-3 py-2 text-xs text-bloomberg-textMuted">
                    Entre los modelos que pudieron validarse, la persistencia obtuvo el mejor resultado o quedó empatada; no se eligió un modelo más complejo.
                  </div>
                )}

                <div className="mt-2 border border-bloomberg-border p-2">
                  <div className="mb-1 flex flex-wrap justify-between gap-2 text-[10px] font-mono text-bloomberg-textMuted">
                    <span>
                      Entrenamiento: {formatDate(forecast.history_start)} — {formatDate(forecast.history_end)}
                      {' · '}gráfico: {formatDate(forecast.history[0]?.date ?? forecast.history_end)} — {formatDate(forecast.history_end)}
                    </span>
                    <span>
                      Intervalo empírico 80% · calculado {new Date(forecast.generated_at).toLocaleString('es-PE')}
                    </span>
                  </div>
                  <Suspense fallback={<div className="h-[360px] animate-pulse bg-bloomberg-bg" />}>
                    <ForecastChart
                      history={forecast.history}
                      forecasts={forecast.forecasts}
                      name={forecast.name}
                      unit={forecast.unit}
                    />
                  </Suspense>
                </div>

                <div className="mt-2 overflow-x-auto">
                  <table className="data-table min-w-[600px]">
                    <thead>
                      <tr>
                        <th>Modelo</th>
                        <th className="text-right">MASE</th>
                        <th className="text-right">MAE</th>
                        <th className="text-right">Cortes</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {forecast.model_scores.map(score => (
                        <tr key={score.model}>
                          <td className={score.model === forecast.selected_model ? 'text-bloomberg-accent' : ''}>
                            {score.model}
                          </td>
                          <td className="text-right">
                            {score.mase == null ? '—' : formatNumber(score.mase, '')}
                          </td>
                          <td className="text-right">
                            {score.mae == null ? '—' : formatNumber(score.mae, forecast.unit)}
                          </td>
                          <td className="text-right">{score.folds}</td>
                          <td>
                            {score.available
                              ? score.model === forecast.selected_model ? 'Seleccionado' : 'Evaluado'
                              : score.detail}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}
