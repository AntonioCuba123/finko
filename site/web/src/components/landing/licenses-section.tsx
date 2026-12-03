import { Fragment, useEffect, useState } from "react";
import { AsciiCube } from "./ascii-cube";
import { useStatus } from "@/lib/status";
import { useInView } from "@/lib/use-in-view";
import { t, td } from "@/lib/i18n";
import { matchesQuery, Pills, ResultLine, SearchBox, SelectBox, ShowMore, type Option } from "./filter-bar";

const COMPACT_QUERY = "(max-width: 760px)";
const PREVIEW_ROWS = 8;

function valueOptions(values: string[], all: string): Option[] {
  const counts = new Map<string, number>();
  values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  return [{ id: "all", label: all, count: values.length }, ...[...counts].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, label: td(id), count }))];
}

function citation(required: boolean | null) {
  if (required == null) return td("NE");
  return required ? t("Sí", "Yes") : "No";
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
    ? [{ id: "all", label: t("Todas", "All"), count: all.length }, ...data.scopes.map((s) => ({ ...s, label: td(s.label), count: all.filter((x) => x.scope === s.id).length }))]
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
          <p className="text-sm font-mono text-primary mb-4">{t("// LICENCIAS", "// LICENSES")}</p>
          <h2 id="licencias-title" className="text-4xl lg:text-5xl tracking-tight mb-6 text-balance">
            {t("¿Puedes usarla en un producto que vendes?", "Can you use it in a product you sell?")}
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            {t(
              "Antes de integrar una fuente, mira si permite uso comercial, si puedes redistribuir sus datos y cómo exige que la cites. Resumen operativo, no asesoría legal.",
              "Before integrating a source, check whether it allows commercial use, whether you can redistribute its data and how it requires attribution. An operational summary, not legal advice.",
            )}{" "}
            <strong className="text-foreground">{td("NE")}</strong>{" "}
            {t("significa que no encontramos texto oficial: no equivale a uso libre.", "means we found no official text: it does not mean free use.")}
          </p>
        </div>

        {data && (
          <div className="mb-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <SearchBox value={query} onChange={setQuery} label={t("Buscar fuente o licencia (CC BY, BCRP…)", "Search source or license (CC BY, BCRP…)")} />
              <SelectBox value={commercial} onChange={setCommercial} label={t("Uso comercial", "Commercial use")} options={valueOptions(all.map((s) => s.license.commercial_use), t("Todos", "All"))} />
              <SelectBox value={redistribution} onChange={setRedistribution} label={t("Redistribución", "Redistribution")} options={valueOptions(all.map((s) => s.license.redistribution), t("Todas", "All"))} />
            </div>
            <Pills value={scope} onChange={setScope} options={scopeOptions} label={t("Filtrar licencias por ámbito", "Filter licenses by scope")} />
            <ResultLine shown={matches.length} total={all.length} onReset={filtering ? reset : undefined} />
          </div>
        )}

        <div className="rounded-xl bg-card border border-border card-shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="hidden md:table-header-group bg-secondary/30">
                <tr className="text-left font-mono text-xs text-muted-foreground">
                  {[t("Fuente", "Source"), t("Licencia", "License"), t("Uso comercial", "Commercial use"), t("Redistribución", "Redistribution"), t("Cita", "Attribution"), t("Texto oficial", "Official text")].map((label) => (
                    <th key={label} scope="col" className="px-4 py-3 font-normal">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {load.status === "loading" && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-muted-foreground">{t("Cargando licencias…", "Loading licenses…")}</td>
                  </tr>
                )}
                {load.status === "error" && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-muted-foreground">{t("No se pudieron cargar las licencias.", "Could not load the licenses.")}</td>
                  </tr>
                )}
                {scopes.map((group) => {
                  const items = matches.filter((source) => source.scope === group.id && visible.has(source.id));
                  if (!items.length) return null;
                  return (
                    <Fragment key={group.id}>
                      <tr className="border-t border-border">
                        <td colSpan={6} className="px-4 py-3 font-mono text-xs text-primary uppercase tracking-wider">
                          {td(group.label)}
                        </td>
                      </tr>
                      {items.map((source) => {
                        const license = source.license;
                        const cells = [
                          [t("Licencia", "License"), license.name],
                          [t("Uso comercial", "Commercial use"), td(license.commercial_use)],
                          [t("Redistribución", "Redistribution"), td(license.redistribution)],
                          [t("Cita", "Attribution"), citation(license.attribution_required)],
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
                              <span className="md:hidden font-mono text-xs text-muted-foreground/60">{t("Texto oficial", "Official text")}: </span>
                              {license.url ? (
                                <a href={license.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                  {t("Ver texto", "View text")}
                                </a>
                              ) : (
                                <span className="text-muted-foreground">{td("NE")}</span>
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

        {data && !matches.length && <p className="mt-4 text-muted-foreground">{t("Ninguna fuente coincide con esos filtros.", "No source matches those filters.")}</p>}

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
                <h3 className="text-2xl lg:text-3xl mb-4">{t("¿Quieres ver los datos?", "Want to see the data?")}</h3>
                <p className="text-muted-foreground mb-6">
                  {t(
                    "El dashboard muestra series solo de las fuentes que permiten redistribuir citándolas, y cada serie va con su fuente y su licencia.",
                    "The dashboard only shows series from sources that allow redistribution with attribution, and each series carries its source and license.",
                  )}
                </p>
                <a
                  href="/dashboard/"
                  className="inline-block px-6 py-3 bg-foreground text-background rounded-lg font-medium hover:bg-foreground/90 transition-colors"
                >
                  {t("Abrir el dashboard", "Open the dashboard")}
                </a>
              </div>
              <div className="font-mono text-xs text-muted-foreground space-y-2 bg-background/50 rounded-lg p-6 border border-border" aria-hidden="true">
                <div className="text-primary mb-2">{t("// Así viaja cada serie en el dashboard", "// How each series travels in the dashboard")}</div>
                <div>{'"attribution": {'}</div>
                <div className="pl-4">
                  <span className="text-primary">"source_name"</span>: <span className="state-ok">{t('"Banco Mundial (API v2 de indicadores)"', '"World Bank (Indicators API v2)"')}</span>,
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
          {t("¿Por qué confiar en estos datos? Porque cada afirmación tiene una respuesta registrada detrás.", "Why trust this data? Because every claim has a recorded response behind it.")}{" "}
          <a href="/desarrolladores#metodologia" className="text-primary font-mono hover:underline">{t("Así verificamos ↓", "How we verify ↓")}</a>
        </p>
      </div>
    </section>
  );
}
