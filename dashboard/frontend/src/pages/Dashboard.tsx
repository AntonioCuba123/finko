import { AlertTriangle } from 'lucide-react';
import { STATIC_MODE } from '../staticMode';
import { Panel } from '../components/Panel';
import { MetricCard } from '../components/MetricCard';
import { TimeSeriesChart } from '../components/TimeSeriesChart';
import { DataTable } from '../components/DataTable';
import { StatusBar } from '../components/StatusBar';
import { useWebSocket } from '../hooks/useWebSocket';
import { INDICATOR_CONFIG, formatNumber, formatPeriod, frequencyLabel, getTrendClass, getTrendArrow, getTrendChange, shortName, unitLabel } from '../utils/format';
import { getLang, loc, setLang, t } from '../i18n';
import { Fragment, lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { IndicatorData, IndicatorId } from '../types/indicators';
import type { EChartsRange } from '../components/EChartsTimeSeriesChart';

const Forecasts = lazy(() =>
  import('./Forecasts').then(module => ({ default: module.Forecasts })),
);
const News = lazy(() =>
  import('./News').then(module => ({ default: module.News })),
);

const viewFallback = (
  <div className="h-full flex items-center justify-center text-bloomberg-textMuted text-xs font-mono">
    {t('Cargando…', 'Loading…')}
  </div>
);

const EChartsTimeSeriesChart = lazy(() =>
  import('../components/EChartsTimeSeriesChart').then(module => ({
    default: module.EChartsTimeSeriesChart,
  }))
);

function exportCSV(indicator: IndicatorData | undefined) {
  if (!indicator || !indicator.data.length) return;
  const csvRows = [
    [t('Fecha', 'Date'), t('Valor', 'Value')],
    ...indicator.data.map(({ date, value }) => [date, String(value)]),
  ];
  const csvContent = 'data:text/csv;charset=utf-8,' +
    csvRows.map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `${indicator.meta.id}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function exportPDF(indicator: IndicatorData | undefined) {
  if (!indicator || !indicator.data.length) return;
  // Simple PDF export - show alert for now
  alert(t(
    `Exportando datos de ${indicator.meta.name} (${indicator.data.length} puntos). En implementación real generaría un archivo PDF con los gráficos y datos.`,
    `Exporting ${indicator.meta.name} (${indicator.data.length} points). A full version would generate a PDF with the charts and data.`,
  ));
}

function withLicenseAlert(indicator: IndicatorData): IndicatorData {
  if (indicator.license_alert) return indicator;

  const { license_name, license_restricted, status } = indicator.meta;
  const license_alert = license_restricted || status === 'license_restricted'
    ? { type: 'warning' as const, message: `${t('Licencia', 'License')}: ${license_name || t('requiere revisión', 'needs review')}` }
    : license_name
      ? { type: 'info' as const, message: `${t('Licencia', 'License')}: ${license_name}` }
      : { type: 'none' as const, message: '' };

  return { ...indicator, license_alert };
}

const INDICATOR_ORDER: IndicatorId[] = [
  'pe_tc_sbs_venta',
  'pe_ipc_var_mensual',
  'pe_ipc_var_12m',
  'pe_tasa_referencia_bcrp',
  'pe_balanza_comercial',
  'pe_credito_privado_var12m',
  'pe_credito_privado_saldo',
  'pe_pbi_var',
  'pe_pbi_agropecuario',
  'pe_pbi_pesca',
  'pe_pbi_mineria',
  'pe_pbi_manufactura',
  'pe_pbi_electricidad',
  'pe_pbi_construccion',
  'pe_pbi_comercio',
  'pe_pbi_servicios',
  'pe_tc_sbs_eur',
  'pe_tc_brl_mensual',
  'pe_tc_clp_mensual',
  'pe_deuda_atendida_mef',
  'intl_pib_per_usd',
  'intl_poblacion_per',
  'intl_pib_per_crecimiento',
  'intl_tc_usd_eur',
  'intl_tasa_politica_eeuu',
  'intl_tc_usd_brl',
  'intl_inflacion_per',
  'intl_agricultura_per',
  'intl_com_cobre',
  'intl_com_estano',
  'intl_com_oro',
  'intl_com_plata',
  'intl_com_plomo',
  'intl_com_zinc',
  'intl_com_niquel',
  'intl_com_petroleo_wti',
  'intl_com_cafe_arabica',
  'intl_com_cacao',
  'intl_com_harina_pescado',
  'intl_com_hierro',
  'intl_com_petroleo_brent',
  'intl_com_soja',
  'intl_com_maiz',
  'intl_com_trigo',
  'intl_com_azucar',
  'intl_com_aceite_palma',
  'intl_com_urea',
  'intl_com_dap',
  'intl_crypto_btc_usd',
];

type IndicatorGroup = 'peru' | 'sectors' | 'markets' | 'commodities' | 'digitalAssets';

const getIndicatorGroups = (): Record<IndicatorGroup, { label: string; ids: IndicatorId[] }> => ({
  peru: {
    label: t('Perú', 'Peru'),
    ids: [
      'pe_tc_sbs_venta',
      'pe_ipc_var_mensual',
      'pe_ipc_var_12m',
      'pe_tasa_referencia_bcrp',
      'pe_balanza_comercial',
      'pe_credito_privado_var12m',
      'pe_credito_privado_saldo',
      'intl_inflacion_per',
      'pe_deuda_atendida_mef',
      'intl_pib_per_usd',
      'intl_pib_per_crecimiento',
      'intl_poblacion_per',
      'intl_agricultura_per',
    ],
  },
  sectors: {
    label: t('Sectores (PBI)', 'Sectors (GDP)'),
    ids: ['pe_pbi_var', 'pe_pbi_agropecuario', 'pe_pbi_pesca', 'pe_pbi_mineria', 'pe_pbi_manufactura', 'pe_pbi_electricidad', 'pe_pbi_construccion', 'pe_pbi_comercio', 'pe_pbi_servicios'],
  },
  markets: {
    label: t('Divisas y tasas', 'FX and rates'),
    ids: ['pe_tc_sbs_eur', 'pe_tc_brl_mensual', 'pe_tc_clp_mensual', 'intl_tc_usd_eur', 'intl_tc_usd_brl', 'intl_tasa_politica_eeuu'],
  },
  commodities: {
    label: t('Materias primas', 'Commodities'),
    ids: [
      'intl_com_cobre',
      'intl_com_estano',
      'intl_com_plomo',
      'intl_com_zinc',
      'intl_com_niquel',
      'intl_com_hierro',
      'intl_com_oro',
      'intl_com_plata',
      'intl_com_petroleo_wti',
      'intl_com_petroleo_brent',
      'intl_com_soja',
      'intl_com_maiz',
      'intl_com_trigo',
      'intl_com_azucar',
      'intl_com_aceite_palma',
      'intl_com_cafe_arabica',
      'intl_com_cacao',
      'intl_com_harina_pescado',
      'intl_com_urea',
      'intl_com_dap',
    ],
  },
  digitalAssets: {
    label: t('Activos digitales', 'Digital assets'),
    ids: ['intl_crypto_btc_usd'],
  },
});

const INDICATOR_GROUP_ORDER: IndicatorGroup[] = ['peru', 'sectors', 'markets', 'commodities', 'digitalAssets'];

const getCommoditySectionStarts = (): Partial<Record<IndicatorId, string>> => ({
  intl_com_cobre: t('Metales industriales', 'Industrial metals'),
  intl_com_oro: t('Metales preciosos', 'Precious metals'),
  intl_com_petroleo_wti: t('Energía', 'Energy'),
  intl_com_soja: t('Agro y pesca', 'Agriculture and fishing'),
  intl_com_urea: t('Fertilizantes', 'Fertilizers'),
});

type View = 'indicadores' | 'estadisticas' | 'proyecciones' | 'noticias';

const getViews = () => [
  { id: 'indicadores', label: t('Indicadores', 'Indicators') },
  { id: 'proyecciones', label: t('Proyecciones', 'Forecasts') },
  { id: 'estadisticas', label: t('Estadísticas', 'Statistics') },
  { id: 'noticias', label: t('Noticias', 'News') },
  // Los pronosticos son internos: no se publican en la version web.
].filter(view => !(STATIC_MODE && view.id === 'proyecciones')) as { id: View; label: string }[];


function LicenseBadge({ license }: { license: NonNullable<IndicatorData['license_alert']> }) {
  if (license.type === 'none') return null;
  const colors = { warning: 'text-bloomberg-red', info: 'text-bloomberg-accent' };
  return (
    <div className="absolute top-1 right-1 flex items-center gap-1 text-xs font-mono" title={license.message}>
      <span className={`flex items-center gap-1 ${colors[license.type]}`}>
        <AlertTriangle className="w-3 h-3" />
        {license.message}
      </span>
    </div>
  );
}

// License alerts component
function LicenseAlerts({ indicators }: { indicators: IndicatorData[] }) {
  const restricted = indicators.filter(
    i => i.meta.license_restricted && i.license_alert?.type === "warning"
  );
  if (!restricted.length) return null;
  return (
    <div className="mt-2 p-2 text-xs font-mono text-bloomberg-red border-l-4 border-bloomberg-red bg-bloomberg-bg/50">
      <strong>{t('Licencias restringidas', 'Restricted licenses')}:</strong> {t(`${restricted.length} indicador(es) con licencia limitada. Ver documento.`, `${restricted.length} indicator(s) with a limited license. See document.`)}
    </div>
  );
}

function StatisticsView({ indicators }: { indicators: IndicatorData[] }) {
  const observationCount = indicators.reduce((total, indicator) => total + indicator.data.length, 0);
  const sourceCount = new Set(indicators.map(indicator => indicator.meta.source)).size;

  return (
    <div className="flex-1 overflow-y-auto p-2">
      <div className="grid grid-cols-12 gap-2">
        <Panel title={t("Indicadores cargados", "Indicators loaded")} className="col-span-12 sm:col-span-4">
          <div className="metric-value text-2xl">{indicators.length}</div>
          <div className="metric-label">{t("series con datos", "series with data")}</div>
        </Panel>
        <Panel title={t("Observaciones", "Observations")} className="col-span-12 sm:col-span-4">
          <div className="metric-value text-2xl">{observationCount.toLocaleString(loc())}</div>
          <div className="metric-label">{t("puntos disponibles", "data points")}</div>
        </Panel>
        <Panel title={t("Fuentes", "Sources")} className="col-span-12 sm:col-span-4">
          <div className="metric-value text-2xl">{sourceCount}</div>
          <div className="metric-label">{t("instituciones distintas", "distinct institutions")}</div>
        </Panel>

        <Panel
          title={t("Estadísticas descriptivas por indicador", "Descriptive statistics by indicator")}
          subtitle={t("Calculadas sobre toda la serie disponible; no compara unidades distintas.", "Computed over the full available series; units are not compared.")}
          className="col-span-12"
        >
          {indicators.length === 0 ? (
            <div className="py-4 text-center text-xs text-bloomberg-textMuted">
              {t('Esperando datos de los indicadores...', 'Waiting for indicator data...')}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table min-w-[1050px]">
                <thead>
                  <tr>
                    <th>{t('Indicador', 'Indicator')}</th>
                    <th>{t('Fuente', 'Source')}</th>
                    <th>{t('Frecuencia', 'Frequency')}</th>
                    <th className="text-right">N</th>
                    <th className="text-right">{t('Último valor', 'Latest value')}</th>
                    <th>{t('Fecha', 'Date')}</th>
                    <th className="text-right">{t('Mínimo', 'Minimum')}</th>
                    <th className="text-right">{t('Máximo', 'Maximum')}</th>
                    <th className="text-right">{t('Promedio', 'Average')}</th>
                    <th className="text-right">{t('Cambio vs. anterior', 'Change vs. previous')}</th>
                  </tr>
                </thead>
                <tbody>
                  {indicators.map(indicator => {
                    const values = indicator.data
                      .map(point => point.value)
                      .filter(Number.isFinite);
                    const count = values.length;
                    const latest = values[count - 1];
                    const previous = values[count - 2];
                    const latestPoint = indicator.data[indicator.data.length - 1];
                    const minimum = count
                      ? values.reduce((current, value) => Math.min(current, value), Infinity)
                      : undefined;
                    const maximum = count
                      ? values.reduce((current, value) => Math.max(current, value), -Infinity)
                      : undefined;
                    const average = count
                      ? values.reduce((total, value) => total + value, 0) / count
                      : undefined;

                    return (
                      <tr key={indicator.meta.id}>
                        <td>{shortName(indicator.meta.id)}</td>
                        <td>{indicator.meta.source}</td>
                        <td>{frequencyLabel(indicator.meta.frequency)}</td>
                        <td className="text-right tabular-nums">{count.toLocaleString(loc())}</td>
                        <td className="text-right tabular-nums">
                          {latest === undefined ? '—' : formatNumber(latest, indicator.meta.unit)}
                        </td>
                        <td>{latestPoint ? formatPeriod(latestPoint.date, indicator.meta.frequency) : '—'}</td>
                        <td className="text-right tabular-nums">
                          {minimum === undefined ? '—' : formatNumber(minimum, indicator.meta.unit)}
                        </td>
                        <td className="text-right tabular-nums">
                          {maximum === undefined ? '—' : formatNumber(maximum, indicator.meta.unit)}
                        </td>
                        <td className="text-right tabular-nums">
                          {average === undefined ? '—' : formatNumber(average, indicator.meta.unit)}
                        </td>
                        <td className={`text-right tabular-nums ${latest !== undefined && previous !== undefined ? getTrendClass(latest, previous, INDICATOR_CONFIG[indicator.meta.id].trendPreference) : ''}`}>
                          {latest !== undefined && previous !== undefined
                            ? getTrendChange(latest, previous, indicator.meta.unit)
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

export { LicenseBadge, LicenseAlerts };
export function Dashboard() {
  const [view, setView] = useState<View>('indicadores');
  const [indicatorGroup, setIndicatorGroup] = useState<IndicatorGroup>('peru');
  const [indicators, setIndicators] = useState<Map<IndicatorId, IndicatorData>>(new Map());
  const [selectedId, setSelectedId] = useState<IndicatorId>(INDICATOR_ORDER[0]);
  const [chartRange, setChartRange] = useState<EChartsRange>('5A');
  const INDICATOR_GROUPS = getIndicatorGroups();
  const COMMODITY_SECTION_STARTS = getCommoditySectionStarts();
  const VIEWS = getViews();

  // Manejo de accesos directos teclado Bloomberg-style
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'F1':
          setShowHelp(true);
          break;
        case 'F2':
          setView(prev => {
            const views: View[] = ['indicadores', 'proyecciones', 'estadisticas', 'noticias'];
            const nextIdx = (views.indexOf(prev) + 1) % views.length;
            return views[nextIdx];
          });
          break;
        case 'F3':
          // Actualizar datos
          break;
        case 'F4':
          // Exportar datos del indicador seleccionado
          const selectedIndicator = indicators.get(selectedId);
          if (selectedIndicator && selectedIndicator.data.length) {
            exportCSV(selectedIndicator);
          }
          break;
        case 'Escape':
          setShowHelp(false);
          break;
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [indicators, selectedId]);

  const [showHelp, setShowHelp] = useState(false);

  const { state: wsState } = useWebSocket((data) => {
    if (Array.isArray(data)) {
      const newMap = new Map<IndicatorId, IndicatorData>();
      data.forEach(d => newMap.set(d.meta.id, withLicenseAlert(d)));
      setIndicators(newMap);
    } else {
      setIndicators(prev => {
        const next = new Map(prev);
        next.set(data.meta.id, withLicenseAlert(data));
        return next;
      });
    }
  });

  const selectedIndicator = indicators.get(selectedId);

  const sortedIndicators = useMemo(() => {
    return INDICATOR_ORDER.map(id => indicators.get(id)).filter(Boolean) as IndicatorData[];
  }, [indicators]);

  const visibleIndicators = useMemo(() => {
    return INDICATOR_GROUPS[indicatorGroup].ids
      .map(id => indicators.get(id))
      .filter((indicator): indicator is IndicatorData => Boolean(indicator));
  }, [indicatorGroup, indicators]);

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-bloomberg-bg">
      {STATIC_MODE && (
        <header className="flex items-center justify-between gap-3 px-3 py-2 border-b border-bloomberg-border">
          <a
            href="/"
            className="flex items-center gap-2 text-sm font-mono text-bloomberg-text hover:text-bloomberg-accent"
            aria-label={t('Volver a finKO, página principal', 'Back to finKO home page')}
          >
            <span aria-hidden="true">←</span>
            <span className="font-semibold">finKO</span>
            <span className="text-bloomberg-textMuted hidden sm:inline">{t("· volver al estado de las fuentes", "· back to source status")}</span>
          </a>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-bloomberg-textMuted hidden md:inline">{t('Dashboard de indicadores', 'Indicators dashboard')}</span>
            <div className="flex items-center gap-1 text-xs font-mono" role="group" aria-label={t('Idioma', 'Language')}>
              {(['es', 'en'] as const).map(code =>
                getLang() === code ? (
                  <span key={code} aria-current="true" className="px-1.5 py-0.5 border border-bloomberg-accent text-bloomberg-accent">{code.toUpperCase()}</span>
                ) : (
                  <button key={code} type="button" onClick={() => setLang(code)} className="px-1.5 py-0.5 border border-bloomberg-border text-bloomberg-textMuted hover:text-bloomberg-text" aria-label={code === 'en' ? 'View in English' : 'Ver en español'}>
                    {code.toUpperCase()}
                  </button>
                ),
              )}
            </div>
          </div>
        </header>
      )}
      <div className="flex items-center gap-1 px-2 pt-2">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            onClick={() => setView(item.id)}
            className={`px-3 py-1 text-xs font-mono uppercase tracking-wider border ${
              view === item.id
                ? 'bg-bloomberg-accent text-black border-bloomberg-accent'
                : 'text-bloomberg-textMuted border-bloomberg-border hover:text-bloomberg-text'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {view === 'indicadores' && (
        <div className="flex items-center gap-1 px-2 pt-1">
          {INDICATOR_GROUP_ORDER.filter(group => indicators.size === 0 || INDICATOR_GROUPS[group].ids.some(id => indicators.has(id))).map(group => (
            <button
              key={group}
              type="button"
              aria-pressed={indicatorGroup === group}
              onClick={() => {
                setIndicatorGroup(group);
                setSelectedId(INDICATOR_GROUPS[group].ids.find(id => indicators.has(id)) ?? INDICATOR_GROUPS[group].ids[0]);
              }}
              className={`border px-3 py-1 text-xs font-mono ${
                indicatorGroup === group
                  ? 'border-bloomberg-accent text-bloomberg-accent'
                  : 'border-bloomberg-border text-bloomberg-textMuted hover:text-bloomberg-text'
              }`}
            >
              {INDICATOR_GROUPS[group].label}
              <span className="ml-2 text-[10px] opacity-70">{INDICATOR_GROUPS[group].ids.filter(id => indicators.size === 0 || indicators.has(id)).length}</span>
            </button>
          ))}
        </div>
      )}

      {view === 'estadisticas' ? (
        <StatisticsView indicators={sortedIndicators} />
      ) : view === 'proyecciones' ? (
        <Suspense fallback={viewFallback}>
          <Forecasts />
        </Suspense>
      ) : view === 'noticias' ? (
        <Suspense fallback={viewFallback}>
          <News />
        </Suspense>
      ) : (
      <div key={indicatorGroup} className="grid grid-cols-12 gap-2 p-2 h-full overflow-y-auto">
        {visibleIndicators.map((indicator) => {
          const config = INDICATOR_CONFIG[indicator.meta.id];
          const isSelected = selectedId === indicator.meta.id;
          const data = indicator.data;
          const latest = data[data.length - 1];
          const previous = data[data.length - 2];
          const trendClass = latest && previous ? getTrendClass(latest.value, previous.value, config.trendPreference) : 'neutral';
          const trendArrow = latest && previous ? getTrendArrow(latest.value, previous.value) : '◆';
          const trendPct = latest && previous ? getTrendChange(latest.value, previous.value, indicator.meta.unit) : '—';
          const chartColor = config.color as 'bloomberg-accent' | 'bloomberg-green' | 'bloomberg-red' | 'bloomberg-text';
          const sectionTitle = indicatorGroup === 'commodities'
            ? COMMODITY_SECTION_STARTS[indicator.meta.id]
            : undefined;

          return (
            <Fragment key={indicator.meta.id}>
              {sectionTitle && (
                <div className="col-span-12 border-b border-bloomberg-border pb-1 pt-2 text-[10px] font-mono uppercase tracking-wider text-bloomberg-textMuted">
                  {sectionTitle}
                </div>
              )}
              <Panel
                className={`relative col-span-12 md:col-span-6 lg:col-span-4 xl:col-span-3 sm:col-span-3 ${isSelected ? 'ring-1 ring-bloomberg-accent' : ''}`}
                onClick={() => setSelectedId(indicator.meta.id)}
              >
              <LicenseBadge license={indicator.license_alert ?? { type: 'none', message: '' }} />
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{config.emoji}</span>
                  <h3 className="panel-title">{shortName(indicator.meta.id)}</h3>
                  <span className={`text-xs font-mono ${trendClass}`}>{trendArrow} {trendPct}</span>
                </div>
                <span className="text-xs text-bloomberg-textMuted font-mono text-right" title={`${t('Frecuencia', 'Frequency')} ${frequencyLabel(indicator.meta.frequency)}`}>
                  {latest ? formatPeriod(latest.date, indicator.meta.frequency) : frequencyLabel(indicator.meta.frequency)}
                  {indicator.freshness?.status === 'stale' && (
                    <span className="ml-1 text-bloomberg-red" title={t(`El dato más reciente tiene ${indicator.freshness.age_days} días`, `The latest data point is ${indicator.freshness.age_days} days old`)}>· {t('atrasado', 'stale')}</span>
                  )}
                </span>
              </div>

              {latest && (
                <MetricCard
                  value={formatNumber(latest.value, indicator.meta.unit)}
                  unit={unitLabel(indicator.meta.unit)}
                  trendClass={trendClass}
                  sparklineData={data.slice(-30).map(d => d.value)}
                />
              )}

              <div className="mt-2 h-32">
                <Suspense fallback={<TimeSeriesChart data={data.slice(-60)} color={chartColor} />}>
                  <EChartsTimeSeriesChart
                    data={data}
                    color={chartColor}
                    title={indicator.meta.name}
                    unit={indicator.meta.unit}
                    range={chartRange}
                    onRangeChange={setChartRange}
                    showRangeControls={isSelected}
                  />
                </Suspense>
              </div>

              {indicator.attribution && (
                <p className="mt-1 text-[10px] font-mono text-bloomberg-textMuted">
                  {t('Fuente', 'Source')}:{' '}
                  {indicator.attribution.source_url ? (
                    <a href={indicator.attribution.source_url} target="_blank" rel="noopener noreferrer" className="underline hover:text-bloomberg-accent" onClick={e => e.stopPropagation()}>
                      {indicator.attribution.source_name}
                    </a>
                  ) : indicator.attribution.source_name}
                  {' · '}
                  {indicator.attribution.license_url ? (
                    <a href={indicator.attribution.license_url} target="_blank" rel="noopener noreferrer" className="underline hover:text-bloomberg-accent" onClick={e => e.stopPropagation()}>
                      {indicator.attribution.license}
                    </a>
                  ) : indicator.attribution.license}
                </p>
              )}

              <div className="mt-2 max-h-24 overflow-y-auto">
                <DataTable
                  data={data.slice(-10).reverse()}
                  formatValue={(v: number) => formatNumber(v, indicator.meta.unit)}
                  formatDate={(date: string) => formatPeriod(date, indicator.meta.frequency)}
                />
                <div className="mt-2 flex gap-2 text-xs">
                  <button onClick={() => exportCSV(indicator)} className="text-bloomberg-textMuted hover:text-bloomberg-accent" title={t("Exportar CSV", "Export CSV")}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15l3-3L9 6l-3 3" />
                    </svg>
                  </button>
                  <button onClick={() => exportPDF(indicator)} className="text-bloomberg-textMuted hover:text-bloomberg-accent" title={t("Exportar PNG", "Export PNG")}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 8 8 16 3 8" />
                    </svg>
                  </button>
                </div>
              </div>
              </Panel>
            </Fragment>
          );
        })}

        <StatusBar wsState={wsState} freshness={selectedIndicator?.freshness} source={selectedIndicator?.meta.source} licenseAlert={selectedIndicator?.license_alert} />
        <LicenseAlerts indicators={sortedIndicators} />
      </div>
      )}

      {showHelp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-sm border border-bloomberg-border bg-bloomberg-panel p-4 font-mono text-sm">
            <h2 id="shortcuts-title" className="mb-3 text-bloomberg-accent">{t("Atajos del teclado", "Keyboard shortcuts")}</h2>
            <ul className="space-y-2 text-bloomberg-textMuted">
              <li>F1 — {t('Mostrar ayuda', 'Show help')}</li>
              <li>F2 — {t('Cambiar vista', 'Switch view')}</li>
              <li>F4 — {t('Exportar indicador seleccionado a CSV', 'Export selected indicator to CSV')}</li>
              <li>Esc — {t('Cerrar ayuda', 'Close help')}</li>
            </ul>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="mt-4 border border-bloomberg-border px-3 py-1 text-bloomberg-text hover:text-bloomberg-accent"
            >
              {t('Cerrar', 'Close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}