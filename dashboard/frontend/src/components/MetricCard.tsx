interface MetricCardProps {
  value: string;
  unit: string;
  trendClass: 'positive' | 'negative' | 'neutral';
  sparklineData: number[];
}

export function MetricCard({ value, unit, trendClass, sparklineData }: MetricCardProps) {
  const sparklinePoints = sparklineData.map((v, i) => ({ value: v, index: i }));
  const minVal = Math.min(...sparklineData);
  const maxVal = Math.max(...sparklineData);
  const range = maxVal - minVal || 1;

  return (
    <div className="mb-2">
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <div className={`metric-value text-3xl md:text-4xl ${trendClass}`}>
          {value}
        </div>
        <div className="text-xs text-bloomberg-textMuted font-mono whitespace-nowrap">
          {unit}
        </div>
      </div>
      {sparklineData.length > 1 && (
        <div className="sparkline relative" style={{ height: '40px' }}>
          <svg viewBox={`0 0 ${sparklineData.length} 40`} preserveAspectRatio="none" className="w-full h-full">
            <defs>
              <linearGradient id="sparkline-gradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={trendClass === 'positive' ? '#00d47e' : trendClass === 'negative' ? '#ff4444' : '#ffb400'} stopOpacity="0.3" />
                <stop offset="100%" stopColor={trendClass === 'positive' ? '#00d47e' : trendClass === 'negative' ? '#ff4444' : '#ffb400'} stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d={sparklinePoints.map((p, i) => {
                const x = i;
                const y = 40 - ((p.value - minVal) / range) * 36 - 2;
                return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
              }).join(' ')}
              stroke={trendClass === 'positive' ? '#00d47e' : trendClass === 'negative' ? '#ff4444' : '#ffb400'}
              strokeWidth="1.5"
              fill="url(#sparkline-gradient)"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
}