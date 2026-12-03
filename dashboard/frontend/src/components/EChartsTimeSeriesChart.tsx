import { useEffect, useMemo, useRef } from 'react';
import { LineChart } from 'echarts/charts';
import { DataZoomComponent, GridComponent, TooltipComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import type { EChartsOption } from 'echarts';
import { CanvasRenderer } from 'echarts/renderers';
import { loc, t } from '../i18n';
import { formatCompactNumber } from '../utils/format';

use([LineChart, DataZoomComponent, GridComponent, TooltipComponent, CanvasRenderer]);

type ChartColor = 'bloomberg-accent' | 'bloomberg-green' | 'bloomberg-red' | 'bloomberg-text';
export type EChartsRange = '1A' | '5A' | '10A';

interface EChartsTimeSeriesChartProps {
  data: Array<{ date: string; value: number }>;
  color: ChartColor;
  title: string;
  unit: string;
  range: EChartsRange;
  onRangeChange: (range: EChartsRange) => void;
  showRangeControls: boolean;
}

const COLOR_MAP: Record<ChartColor, string> = {
  'bloomberg-accent': '#ffb400',
  'bloomberg-green': '#00d47e',
  'bloomberg-red': '#ff4444',
  'bloomberg-text': '#e0e0e0',
};

const RANGE_MONTHS: Record<EChartsRange, number> = {
  '1A': 12,
  '5A': 60,
  '10A': 120,
};

const getRangeLabels = (): Record<EChartsRange, string> => ({
  '1A': t('Mostrar 1 año', 'Show 1 year'),
  '5A': t('Mostrar 5 años', 'Show 5 years'),
  '10A': t('Mostrar 10 años', 'Show 10 years'),
});

export function EChartsTimeSeriesChart({
  data,
  color,
  title,
  unit,
  range,
  onRangeChange,
  showRangeControls,
}: EChartsTimeSeriesChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReturnType<typeof init> | null>(null);
  const visibleData = useMemo(() => {
    const latestTimestamp = data.reduce((latest, point) => {
      const timestamp = Date.parse(point.date);
      return Number.isFinite(timestamp) ? Math.max(latest, timestamp) : latest;
    }, Number.NEGATIVE_INFINITY);

    if (!Number.isFinite(latestTimestamp)) return data;

    const earliestDate = new Date(latestTimestamp);
    earliestDate.setMonth(earliestDate.getMonth() - RANGE_MONTHS[range]);
    return data.filter((point) => {
      const timestamp = Date.parse(point.date);
      return Number.isFinite(timestamp) && timestamp >= earliestDate.getTime();
    });
  }, [data, range]);
  const strokeColor = COLOR_MAP[color];

  const option = useMemo<EChartsOption>(() => ({
    animation: false,
    grid: { top: 8, right: 10, bottom: 24, left: 42 },
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: '#0a0a0a',
      borderColor: '#333',
      textStyle: { color: '#e0e0e0', fontFamily: 'JetBrains Mono', fontSize: 10 },
      valueFormatter: (value) => `${formatCompactNumber(Number(value))} ${unit}`,
    },
    xAxis: {
      type: 'time',
      axisLine: { lineStyle: { color: '#1a1a1a' } },
      axisTick: { show: false },
      axisLabel: {
        color: '#777',
        fontFamily: 'JetBrains Mono',
        fontSize: 8,
        hideOverlap: true,
        formatter: (value) => new Date(value).toLocaleDateString(loc(), {
          month: 'short',
          year: '2-digit',
        }),
      },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      scale: true,
      splitNumber: 3,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: '#777',
        fontFamily: 'JetBrains Mono',
        fontSize: 8,
        formatter: (value) => formatCompactNumber(Number(value)),
      },
      splitLine: { lineStyle: { color: '#1a1a1a', type: 'dashed' } },
    },
    dataZoom: [{ type: 'inside', filterMode: 'none', zoomOnMouseWheel: false }],
    series: [{
      type: 'line',
      data: visibleData.map(point => [point.date, point.value]),
      showSymbol: false,
      smooth: false,
      lineStyle: { color: strokeColor, width: 1.6 },
      areaStyle: { color: strokeColor, opacity: 0.08 },
      emphasis: { focus: 'series' },
    }],
  }), [strokeColor, unit, visibleData]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = init(container, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(container);

    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, true);
  }, [option]);

  return (
    <div className="flex h-full min-h-0 flex-col" aria-label={t(`${title}, gráfico con ECharts`, `${title}, ECharts chart`)}>
      {showRangeControls && (
        <div className="flex h-5 shrink-0 items-center justify-end">
          <div className="flex gap-1" role="group" aria-label={t("Rango de todos los gráficos", "Range for all charts")}>
            {(Object.keys(RANGE_MONTHS) as EChartsRange[]).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={range === value}
                aria-label={getRangeLabels()[value]}
                onClick={(event) => {
                  event.stopPropagation();
                  onRangeChange(value);
                }}
                className={`border px-1 text-[9px] font-mono ${
                  range === value
                    ? 'border-bloomberg-accent text-bloomberg-accent'
                    : 'border-bloomberg-border text-bloomberg-textMuted hover:text-bloomberg-text'
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      )}
      <div ref={containerRef} className="min-h-0 flex-1" role="img" aria-label={`${t('Serie temporal', 'Time series')}: ${title}`} />
    </div>
  );
}
