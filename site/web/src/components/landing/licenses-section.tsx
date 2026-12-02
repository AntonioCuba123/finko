import { Fragment, useEffect, useState } from "react";
import { AsciiCube } from "./ascii-cube";
import { useStatus } from "@/lib/status";
import { useInView } from "@/lib/use-in-view";

const COMPACT_QUERY = "(max-width: 760px)";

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

  const data = load.status === "ready" ? load.data : null;
  // On phones each source is a stacked card: show the first scope (Peru) and offer the rest.
  const collapsed = compact && !expanded && (data?.scopes.length ?? 0) > 1;
  const scopes = data ? (collapsed ? data.scopes.slice(0, 1) : data.scopes) : [];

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
                {scopes.map((scope) => {
                  const items = data!.sources.filter((source) => source.scope === scope.id);
                  if (!items.length) return null;
                  return (
                    <Fragment key={scope.id}>
                      <tr className="border-t border-border">
                        <td colSpan={6} className="px-4 py-3 font-mono text-xs text-primary uppercase tracking-wider">
                          {scope.label}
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

        {compact && data && data.scopes.length > 1 && (
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => {
              if (!collapsed) sectionRef.current?.scrollIntoView({ block: "start" });
              setExpanded(collapsed);
            }}
            className="mt-6 px-6 py-3 rounded-lg border border-border text-sm font-mono hover:bg-secondary/50 transition-colors"
          >
            {collapsed ? `Ver las ${data.sources.length} fuentes` : "Ver menos"}
          </button>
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
          <a href="#metodologia" className="text-primary font-mono hover:underline">Así verificamos ↓</a>
        </p>
      </div>
    </section>
  );
}
