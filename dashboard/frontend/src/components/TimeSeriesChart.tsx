// Lightweight SVG preview shown while the ECharts chart chunk loads.
// Kept dependency-free on purpose so it does not pull a chart library
// into the main bundle.

interface TimeSeriesChartProps {
  data: Array<{ date: string; value: number }>;
  color: 'bloomberg-accent' | 'bloomberg-green' | 'bloomberg-red' | 'bloomberg-text';
}

const COLOR_MAP = {
  'bloomberg-accent': '#ffb400',
  'bloomberg-green': '#00d47e',
  'bloomberg-red': '#ff4444',
  'bloomberg-text': '#e0e0e0',
};

const WIDTH = 100;
const HEIGHT = 40;

export function TimeSeriesChart({ data, color }: TimeSeriesChartProps) {
  const values = data.map(d => d.value).filter(Number.isFinite);
  if (values.length < 2) {
    return <div className="h-full flex items-center justify-center text-bloomberg-textMuted text-xs">Sin datos</div>;
  }

  const strokeColor = COLOR_MAP[color];
  const gradientId = `preview-gradient-${color}`;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = WIDTH / (values.length - 1);
  const points = values.map((value, i) => {
    const x = i * step;
    const y = HEIGHT - ((value - min) / span) * (HEIGHT - 4) - 2;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const line = `M${points.join(' L')}`;
  const area = `${line} L${WIDTH},${HEIGHT} L0,${HEIGHT} Z`;

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      className="w-full h-full"
      role="img"
      aria-label="Vista previa de la serie"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity={0.25} />
          <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
