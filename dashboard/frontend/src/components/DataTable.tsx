interface DataTableProps {
  data: Array<{ date: string; value: number }>;
  formatValue: (value: number) => string;
  formatDate: (date: string) => string;
}

export function DataTable({ data, formatValue, formatDate }: DataTableProps) {
  if (!data.length) return <div className="text-bloomberg-textMuted text-xs text-center py-4">Sin datos</div>;

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>Fecha</th>
          <th className="text-right">Valor</th>
        </tr>
      </thead>
      <tbody>
        {data.map((row, i) => (
          <tr key={i}>
            <td className="font-mono">{formatDate(row.date)}</td>
            <td className="text-right font-mono tabular-nums">{formatValue(row.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}