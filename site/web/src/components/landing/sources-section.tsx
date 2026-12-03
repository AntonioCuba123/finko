import { useEffect, useState } from "react";
import { AsciiDna } from "./ascii-dna";
import { checkMeta, checkSimple, formatDateTime, health, officialLabel, useStatus, type Source } from "@/lib/status";
import { locale, t, td } from "@/lib/i18n";
import { useInView } from "@/lib/use-in-view";
import { matchesQuery, Pills, ResultLine, SearchBox, SelectBox, ShowMore } from "./filter-bar";

const COMPACT_QUERY = "(max-width: 760px)";
const COMPACT_PREVIEW = 6;
const DESKTOP_PREVIEW = 9;

const healthFilters = () => [
  { id: "all", label: t("Todos", "All") },
  { id: "ok", label: t("Responde", "Responds") },
  { id: "problem", label: t("Con problemas", "With problems") },
  { id: "none", label: t("Sin prueba", "Not checked") },
];

function healthGroup(source: Source) {
  const tone = health(source).tone;
  if (tone === "ok") return "ok";
  if (tone === "none") return "none";
  return "problem";
}

function useCompact() {
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(COMPACT_QUERY);
    const update = () => setCompact(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return compact;
}

// What the provider itself confirms, kept apart from what our probe observed.
function OfficialStatus({ source }: { source: Source }) {
  if (source.scope !== "pagos") return null;
  const status = source.last_check?.provider_status;
  if (!source.status_page) {
    return <p className="mt-3 text-xs text-muted-foreground/70">{t("Sin página de estado oficial pública", "No public official status page")}</p>;
  }
  if (!status || status.error || !status.components?.length) {
    return <p className="mt-3 text-xs text-muted-foreground/70">{t("Estado oficial: no se pudo leer en el último chequeo", "Official status: could not be read in the last check")}</p>;
  }
  const pageUrl = status.page_url || source.status_page.replace(/\/api\/v2\/summary\.json$/, "");
  return (
    <div className="mt-3 rounded-lg bg-secondary/40 p-3">
      <p className="text-xs text-muted-foreground mb-2">
        {t("Estado oficial del proveedor", "Provider's official status")} ·{" "}
        <a href={pageUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
          {t("ver página", "view page")}
        </a>
      </p>
      <ul className="space-y-1 text-xs">
        {status.components.map((component) => (
          <li key={component.name} className="flex justify-between gap-3">
            <span className="text-muted-foreground">{component.name}</span>
            <span className={component.status === "operational" ? "state-ok" : "state-warn"}>
              {officialLabel(component.status) || component.status}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SourceCard({ source }: { source: Source }) {
  const state = health(source);
  const access = source.auth_label === "Sin clave" ? td("Sin clave") : `${t("Acceso", "Access")}: ${td(source.auth_label)}`;
  return (
    <article className="group relative bg-card rounded-lg p-5 border border-border card-shadow hover:border-primary/50 transition-all duration-300 flex flex-col">
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className={`flex items-center gap-2 text-xs font-mono state-${state.tone}`}>
          <span className={`w-2 h-2 rounded-full dot-${state.tone} ${state.tone === "ok" ? "animate-pulse" : ""}`} />
          {state.label}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground/70">{td(source.status_label)}</span>
      </div>
      <h4 className="font-semibold mb-2 leading-snug">
        {source.url ? (
          <a href={source.url} target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">
            {source.name}
          </a>
        ) : (
          source.name
        )}
      </h4>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {[access, ...source.formats.slice(0, 4).map((format) => format.toUpperCase())].map((tag) => (
          <span key={tag} className="font-mono text-[10px] px-2 py-0.5 rounded border border-border text-muted-foreground">
            {tag}
          </span>
        ))}
      </div>
      <p className="text-xs text-primary" title={source.last_check ? `${checkMeta(source)} · ${formatDateTime(source.last_check.at)}` : undefined}>
        {checkSimple(source)}
      </p>
      {source.probe_target_label && (
        <p className="text-[11px] text-muted-foreground mt-1">{t("Probamos", "We check")}: {source.probe_target_label}</p>
      )}
      {source.availability && (
        <p
          className="text-[11px] text-muted-foreground mt-1"
          title={t(`${source.availability.ok} de ${source.availability.checks} chequeos respondieron lo esperado (nuestros chequeos horarios, no un SLA del proveedor)`, `${source.availability.ok} of ${source.availability.checks} checks answered as expected (our hourly checks, not a provider SLA)`)}
        >
          {t(`Respondió el ${source.availability.pct.toLocaleString(locale())} % del tiempo (14 días)`, `Responded ${source.availability.pct.toLocaleString(locale())}% of the time (14 days)`)}
        </p>
      )}
      <OfficialStatus source={source} />
      {source.notes && (
        <p className="mt-3 text-xs text-muted-foreground leading-relaxed line-clamp-3" title={source.notes} lang="es">
          {source.notes}
        </p>
      )}
    </article>
  );
}

export function SourcesSection() {
  const load = useStatus();
  const compact = useCompact();
  const [active, setActive] = useState("all");
  const [query, setQuery] = useState("");
  const [healthFilter, setHealthFilter] = useState("all");
  const [expanded, setExpanded] = useState(false);
  const [sectionRef, isVisible] = useInView<HTMLElement>();

  const data = load.status === "ready" ? load.data : null;
  const all = data?.sources ?? [];
  const filtering = active !== "all" || healthFilter !== "all" || query.trim() !== "";
  const scopes = data
    ? [{ id: "all", label: t("Todas", "All"), count: all.length }, ...data.scopes.map((scope) => ({ ...scope, label: td(scope.label), count: all.filter((s) => s.scope === scope.id).length }))]
    : [];
  const healthOptions = healthFilters().map((option) => ({
    ...option,
    count: option.id === "all" ? all.length : all.filter((s) => healthGroup(s) === option.id).length,
  }));
  const items = all.filter(
    (source) =>
      (active === "all" || source.scope === active) &&
      (healthFilter === "all" || healthGroup(source) === healthFilter) &&
      matchesQuery(query, source.name, source.id, source.notes),
  );
  // Long lists bury the rest of the page: without filters show a preview first.
  const preview = compact ? COMPACT_PREVIEW : DESKTOP_PREVIEW;
  const collapsed = !filtering && !expanded && items.length > preview;
  const shown = collapsed ? items.slice(0, preview) : items;
  const reset = () => { setActive("all"); setHealthFilter("all"); setQuery(""); };

  return (
    <section id="lista-fuentes" ref={sectionRef} aria-labelledby="estado-title" className="relative py-32 bg-muted/30 overflow-x-clip scroll-mt-20">
      <div className="absolute right-0 top-24 opacity-10 pointer-events-none hidden lg:block" aria-hidden="true">
        <AsciiDna className="w-[600px] h-[500px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
        <div className={`max-w-3xl mb-10 transition-all duration-700 ${isVisible ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-8"}`}>
          <p className="text-sm font-mono text-primary mb-4">{t("// CADA FUENTE", "// EACH SOURCE")}</p>
          <h2 id="estado-title" className="text-4xl lg:text-5xl tracking-tight mb-6 text-balance">
            {t("Estado de cada fuente en el último chequeo.", "Status of each source in the last check.")}
          </h2>
        </div>

        {data && (
          <div className="md:sticky md:top-20 z-30 -mx-6 px-6 lg:-mx-8 lg:px-8 py-4 mb-6 bg-muted/80 backdrop-blur-xl border-y border-border/60 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <SearchBox value={query} onChange={setQuery} label={t("Buscar fuente (BCRP, SBS, Culqi…)", "Search sources (BCRP, SBS, Culqi…)")} />
              <SelectBox value={healthFilter} onChange={setHealthFilter} label={t("Estado", "Status")} options={healthOptions} />
            </div>
            <Pills value={active} onChange={setActive} options={scopes} label={t("Filtrar por ámbito", "Filter by scope")} />
            <ResultLine shown={items.length} total={all.length} onReset={filtering ? reset : undefined} />
          </div>
        )}

        {load.status === "loading" && <p className="text-muted-foreground">{t("Cargando estado…", "Loading status…")}</p>}
        {load.status === "error" && (
          <p className="text-muted-foreground">{t("No se pudo cargar el estado de las fuentes. Intenta recargar la página.", "Could not load the source status. Try reloading the page.")}</p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {shown.map((source) => (
            <SourceCard key={source.id} source={source} />
          ))}
        </div>

        {data && !items.length && (
          <p className="text-muted-foreground">{t("Ninguna fuente coincide con esos filtros.", "No source matches those filters.")}</p>
        )}

        {!filtering && (
          <ShowMore
            hidden={items.length - shown.length}
            expanded={expanded}
            onToggle={() => {
              if (expanded) sectionRef.current?.scrollIntoView({ block: "start" });
              setExpanded(!expanded);
            }}
          />
        )}

        <div className="mt-12 p-6 rounded-lg bg-foreground/5 border border-border text-sm text-muted-foreground leading-relaxed">
          {t(
            "Revisamos cada fuente una vez por hora, sin clave ni cuenta. Solo marcamos “no responde” si falla dos veces seguidas, para no alarmar por un corte de segundos. En los bancos y las pasarelas de pago solo podemos ver su página o su puerta de entrada, no operar con ellas: por eso cada tarjeta dice qué revisamos. Nada de esto garantiza continuidad.",
            "We check each source once an hour, with no key or account. We only mark “not responding” after two failures in a row, so a few seconds of downtime don't raise an alarm. For banks and payment gateways we can only see their page or entry point, not operate with them: that's why each card says what we check. None of this guarantees continuity.",
          )}{" "}
          <a href="/desarrolladores#metodologia" className="text-primary hover:underline">{t("Cómo lo medimos, en detalle", "How we measure it, in detail")}</a>.{" "}
          {t("¿Eres el proveedor y ves un error? Escríbenos a", "Are you the provider and see an error? Write to us at")}{" "}
          <a href="mailto:finko.peru@gmail.com" className="text-primary hover:underline">finko.peru@gmail.com</a>.
        </div>

        <p className="mt-10 text-muted-foreground">
          {t("Saber que una fuente responde es la mitad. La otra: si puedes usarla en un producto que vendes.", "Knowing a source responds is half of it. The other half: whether you can use it in a product you sell.")}{" "}
          <a href="#licencias" className="text-primary font-mono hover:underline">{t("Revisa las licencias ↓", "Check the licenses ↓")}</a>
        </p>
      </div>
    </section>
  );
}
