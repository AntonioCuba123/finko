import { useEffect, useMemo, useRef } from 'react';
import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import type { EChartsOption } from 'echarts';
import { CanvasRenderer } from 'echarts/renderers';
import type { DataPoint } from '../types/indicators';
import type { ForecastPoint } from '../types/forecasts';
import { formatCompactNumber } from '../utils/format';

use([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

interface ForecastChartProps {
  history: DataPoint[];
  forecasts: ForecastPoint[];
  name: string;
  unit: string;
}

export function ForecastChart({ history, forecasts, name, unit }: ForecastChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReturnType<typeof init> | null>(null);
  const option = useMemo<EChartsOption>(() => {
    const visibleHistory = history.slice(-24);
    const anchor = visibleHistory[visibleHistory.length - 1];
    const forecastLine = anchor
      ? [[anchor.date, anchor.value] as [string, number], ...forecasts.map(point => [point.date, point.forecast] as [string, number])]
      : forecasts.map(point => [point.date, point.forecast] as [string, number]);
    const lowerBand = anchor
      ? [[anchor.date, anchor.value] as [string, number], ...forecasts.map(point => [point.date, point.lower_80] as [string, number])]
      : forecasts.map(point => [point.date, point.lower_80] as [string, number]);
    const intervalWidth = anchor
      ? [[anchor.date, 0] as [string, number], ...forecasts.map(point => [point.date, point.upper_80 - point.lower_80] as [string, number])]
      : forecasts.map(point => [point.date, point.upper_80 - point.lower_80] as [string, number]);

    return {
      animation: false,
      grid: { top: 16, right: 20, bottom: 32, left: 56 },
      legend: {
        top: 0,
        textStyle: { color: '#999', fontFamily: 'JetBrains Mono', fontSize: 10 },
        data: ['Histórico', 'Proyección puntual'],
      },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: '#0a0a0a',
        borderColor: '#333',
        textStyle: { color: '#e0e0e0', fontFamily: 'JetBrains Mono', fontSize: 10 },
        valueFormatter: value => `${formatCompactNumber(Number(value))} ${unit}`,
      },
      xAxis: {
        type: 'time',
        axisLine: { lineStyle: { color: '#333' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#777',
          fontFamily: 'JetBrains Mono',
          fontSize: 9,
          hideOverlap: true,
          formatter: value => new Date(value).toLocaleDateString('es-PE', {
            month: 'short',
            year: '2-digit',
          }),
        },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        scale: true,
        splitNumber: 5,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: '#777',
          fontFamily: 'JetBrains Mono',
          fontSize: 9,
          formatter: value => formatCompactNumber(Number(value)),
        },
        splitLine: { lineStyle: { color: '#1a1a1a', type: 'dashed' } },
      },
      series: [
        {
          name: 'Histórico',
          type: 'line',
          data: visibleHistory.map(point => [point.date, point.value]),
          showSymbol: false,
          lineStyle: { color: '#00d47e', width: 1.8 },
          itemStyle: { color: '#00d47e' },
        },
        {
          name: 'Intervalo inferior',
          type: 'line',
          data: lowerBand,
          stack: 'forecast-band',
          showSymbol: false,
          lineStyle: { opacity: 0 },
          itemStyle: { opacity: 0 },
          areaStyle: { opacity: 0 },
          tooltip: { show: false },
        },
        {
          name: 'Proyección 80%',
          type: 'line',
          data: intervalWidth,
          stack: 'forecast-band',
          showSymbol: false,
          lineStyle: { opacity: 0 },
          itemStyle: { opacity: 0 },
          areaStyle: { color: '#ffb400', opacity: 0.16 },
          tooltip: { show: false },
        },
        {
          name: 'Proyección puntual',
          type: 'line',
          data: forecastLine,
          showSymbol: true,
          symbolSize: 5,
          lineStyle: { color: '#ffb400', width: 2, type: 'dashed' },
          itemStyle: { color: '#ffb400' },
        },
      ],
    };
  }, [forecasts, history, unit]);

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
    <div
      ref={containerRef}
      className="h-[360px] w-full"
      role="img"
      aria-label={`Historial y proyección a tres meses: ${name}`}
    />
  );
}
