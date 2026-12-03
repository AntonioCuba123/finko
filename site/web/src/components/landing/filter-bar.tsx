import { Search, X } from "lucide-react";
import { t } from "@/lib/i18n";

// Shared filter controls for the long source lists (estado y licencias).

export const normalize = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function matchesQuery(query: string, ...fields: (string | null | undefined)[]) {
  const q = normalize(query.trim());
  return !q || fields.some((field) => field && normalize(field).includes(q));
}

export interface Option {
  id: string;
  label: string;
  count?: number;
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="relative flex-1 min-w-[200px]">
      <span className="sr-only">{label}</span>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        className="w-full rounded-lg border border-border bg-card pl-9 pr-9 py-2 text-sm placeholder:text-muted-foreground/70 focus:outline-none focus:border-primary/60"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={t("Borrar búsqueda", "Clear search")}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </label>
  );
}

export function SelectBox({
  value,
  onChange,
  label,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  options: Option[];
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:border-primary/60"
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
            {option.count != null ? ` (${option.count})` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Pills({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((option) => {
        const pressed = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(option.id)}
            className={`px-3 py-1.5 rounded-lg text-sm font-mono border transition-colors ${
              pressed
                ? "bg-foreground text-background border-foreground"
                : "border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50"
            }`}
          >
            {option.label} {option.count != null && <span className="opacity-60">{option.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function ResultLine({ shown, total, onReset }: { shown: number; total: number; onReset?: () => void }) {
  return (
    <p className="text-xs font-mono text-muted-foreground" aria-live="polite">
      {shown === total ? t(`${total} fuentes`, `${total} sources`) : t(`${shown} de ${total} fuentes`, `${shown} of ${total} sources`)}
      {onReset && (
        <>
          {" · "}
          <button type="button" onClick={onReset} className="text-primary hover:underline">
            {t("quitar filtros", "clear filters")}
          </button>
        </>
      )}
    </p>
  );
}

export function ShowMore({
  hidden,
  expanded,
  onToggle,
}: {
  hidden: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  if (!expanded && hidden <= 0) return null;
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={onToggle}
      className="mt-6 px-6 py-3 rounded-lg border border-border text-sm font-mono hover:bg-secondary/50 transition-colors"
    >
      {expanded ? t("Ver menos", "Show less") : t(`Ver ${hidden} más`, `Show ${hidden} more`)}
    </button>
  );
}
