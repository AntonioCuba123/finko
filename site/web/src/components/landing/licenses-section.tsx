import { Fragment, useEffect, useState } from "react";
import { AsciiCube } from "./ascii-cube";
import { useStatus } from "@/lib/status";
import { useInView } from "@/lib/use-in-view";
import { matchesQuery, Pills, ResultLine, SearchBox, SelectBox, ShowMore, type Option } from "./filter-bar";

const COMPACT_QUERY = "(max-width: 760px)";
const PREVIEW_ROWS = 8;

function valueOptions(values: string[], all: string): Option[] {
  const counts = new Map<string, number>();
  values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  return [{ id: "all", label: all, count: values.length }, ...[...counts].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, label: id, count }))];
}

function citation(required: boolean | null) {
  if (required == null) return "NE";
  return required ? "Sí" : "No";
}

export function LicensesSection() {
  const load = useStatus();
  const [sectionRef, isVisible] = useInView<HTMLElement>();
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(COMPACT_QUERY);
    const update = () => setCompact(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("all");
  const [commercial, setCommercial] = useState("all");
  const [redistribution, setRedistribution] = useState("all");

  const data = load.status === "ready" ? load.data : null;
  const all = data?.sources ?? [];
  const filtering = query.trim() !== "" || scope !== "all" || commercial !== "all" || redistribution !== "all";
  const scopeOptions: Option[] = data
    ? [{ id: "all", label: "Todas", count: all.length }, ...data.scopes.map((s) => ({ ...s, count: all.filter((x) => x.scope === s.id).length }))]
    : [];
  const matches = all.filter(
    (source) =>
      (scope === "all" || source.scope === scope) &&
      (commercial === "all" || source.license.commercial_use === commercial) &&
      (redistribution === "all" || source.license.redistribution === redistribution) &&
      matchesQuery(query, source.name, source.id, source.license.name),
  );
  // Without filters show only the first rows (desktop) or the first scope (phones); filters show everything.
  const limit = compact ? 4 : PREVIEW_ROWS;
  const collapsed = !filtering && !expanded && matches.length > limit;
  const visible = new Set((collapsed ? matches.slice(0, limit) : matches).map((s) => s.id));
  const scopes = data ? data.scopes : [];
  const reset = () => { setQuery(""); setScope("all"); setCommercial("all"); setRedistribution("all"); };

  return (
    <section id="licencias" ref={sectionRef} aria-labelledby="licencias-title" className="relative py-32 overflow-hidden">
      <div className="absolute left-10 top-1/3 opacity-5 pointer-events-none hidden xl:block" aria-hidden="true">
        <AsciiCube className="w-[400px] h-[350px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
        <div
          className={`text-center max-w-3xl mx-auto mb-16 transition-all duration-700 ${
            isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
          }`}
        >
          <p className="text-sm font-mono text-primary mb-4">// LICENCIAS</p>
          <h2 id="licencias-title" className="text-4xl lg:text-5xl tracking-tight mb-6 text-balance">
            ¿Puedes usarla en un producto que vendes?
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Antes de integrar una fuente, mira si permite uso comercial, si puedes redistribuir sus datos y cómo
            exige que la cites. Resumen operativo, no asesoría legal. <strong className="text-foreground">NE</strong>{" "}
            significa que no encontramos texto oficial: no equivale a uso libre.
          </p>
        </div>

        {data && (
          <div className="mb-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <SearchBox value={query} onChange={setQuery} label="Buscar fuente o licencia (CC BY, BCRP…)" />
              <SelectBox value={commercial} onChange={setCommercial} label="Uso comercial" options={valueOptions(all.map((s) => s.license.commercial_use), "Todos")} />
              <SelectBox value={redistribution} onChange={setRedistribution} label="Redistribución" options={valueOptions(all.map((s) => s.license.redistribution), "Todas")} />
            </div>
            <Pills value={scope} onChange={setScope} options={scopeOptions} label="Filtrar licencias por ámbito" />
            <ResultLine shown={matches.length} total={all.length} onReset={filtering ? reset : undefined} />
          </div>
        )}

        <div className="rounded-xl bg-card border border-border card-shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="hidden md:table-header-group bg-secondary/30">
                <tr className="text-left font-mono text-xs text-muted-foreground">
                  {["Fuente", "Licencia", "Uso comercial", "Redistribución", "Cita", "Texto oficial"].map((label) => (
                    <th key={label} scope="col" className="px-4 py-3 font-normal">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {load.status === "loading" && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-muted-foreground">Cargando licencias…</td>
                  </tr>
                )}
                {load.status === "error" && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-muted-foreground">No se pudieron cargar las licencias.</td>
                  </tr>
                )}
                {scopes.map((group) => {
                  const items = matches.filter((source) => source.scope === group.id && visible.has(source.id));
                  if (!items.length) return null;
                  return (
                    <Fragment key={group.id}>
                      <tr className="border-t border-border">
                        <td colSpan={6} className="px-4 py-3 font-mono text-xs text-primary uppercase tracking-wider">
                          {group.label}
                        </td>
                      </tr>
                      {items.map((source) => {
                        const license = source.license;
                        const cells = [
                          ["Licencia", license.name],
                          ["Uso comercial", license.commercial_use],
                          ["Redistribución", license.redistribution],
                          ["Cita", citation(license.attribution_required)],
                        ];
                        return (
                          <tr key={source.id} className="border-t border-border/60 block md:table-row px-4 py-3 md:p-0">
                            <td className="block md:table-cell md:px-4 md:py-3 font-medium text-foreground align-top">
                              {source.name}
                            </td>
                            {cells.map(([label, value]) => (
                              <td key={label} className="block md:table-cell md:px-4 md:py-3 text-muted-foreground align-top">
                                <span className="md:hidden font-mono text-xs text-muted-foreground/60">{label}: </span>
                                {value}
                              </td>
                            ))}
                            <td className="block md:table-cell md:px-4 md:py-3 align-top">
                              <span className="md:hidden font-mono text-xs text-muted-foreground/60">Texto oficial: </span>
                              {license.url ? (
                                <a href={license.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                  Ver texto
                                </a>
                              ) : (
                                <span className="text-muted-foreground">NE</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {data && !matches.length && <p className="mt-4 text-muted-foreground">Ninguna fuente coincide con esos filtros.</p>}

        {!filtering && (
          <ShowMore
            hidden={matches.length - visible.size}
            expanded={expanded}
            onToggle={() => {
              if (expanded) sectionRef.current?.scrollIntoView({ block: "start" });
              setExpanded(!expanded);
            }}
          />
        )}

        <div className="mt-12 relative overflow-hidden rounded-2xl bg-gradient-to-br from-card to-muted/50 border border-border card-shadow">
          <div className="relative z-10 p-8 lg:p-12">
            <div className="grid lg:grid-cols-2 gap-8 items-center">
              <div>
                <h3 className="text-2xl lg:text-3xl mb-4">¿Quieres ver los datos?</h3>
                <p className="text-muted-foreground mb-6">
                  El dashboard muestra series solo de las fuentes que permiten redistribuir citándolas, y cada
                  serie va con su fuente y su licencia.
                </p>
                <a
                  href="/dashboard/"
                  className="inline-block px-6 py-3 bg-foreground text-background rounded-lg font-medium hover:bg-foreground/90 transition-colors"
                >
                  Abrir el dashboard
                </a>
              </div>
              <div className="font-mono text-xs text-muted-foreground space-y-2 bg-background/50 rounded-lg p-6 border border-border" aria-hidden="true">
                <div className="text-primary mb-2">// Así viaja cada serie en el dashboard</div>
                <div>{'"attribution": {'}</div>
                <div className="pl-4">
                  <span className="text-primary">"source_name"</span>: <span className="state-ok">"Banco Mundial (API v2 de indicadores)"</span>,
                </div>
                <div className="pl-4">
                  <span className="text-primary">"license"</span>: <span className="state-ok">"CC BY 4.0"</span>,
                </div>
                <div className="pl-4">
                  <span className="text-primary">"license_url"</span>: <span className="state-ok">"data.worldbank.org/summary-terms-of-use"</span>
                </div>
                <div>{"}"}</div>
              </div>
            </div>
          </div>
          <div className="absolute inset-0 opacity-5 grid-pattern pointer-events-none" />
        </div>

        <p className="mt-10 text-muted-foreground">
          ¿Por qué confiar en estos datos? Porque cada afirmación tiene una respuesta registrada detrás.{" "}
          <a href="/desarrolladores#metodologia" className="text-primary font-mono hover:underline">Así verificamos ↓</a>
        </p>
      </div>
    </section>
  );
}
