import { useEffect, useState } from "react";
import { AsciiDna } from "./ascii-dna";
import { checkMeta, formatDateTime, health, OFFICIAL_LABEL, useStatus, type Source } from "@/lib/status";
import { useInView } from "@/lib/use-in-view";

const COMPACT_QUERY = "(max-width: 760px)";
const COMPACT_PREVIEW = 6;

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
    return <p className="mt-3 text-xs text-muted-foreground/70">Sin página de estado oficial pública</p>;
  }
  if (!status || status.error || !status.components?.length) {
    return <p className="mt-3 text-xs text-muted-foreground/70">Estado oficial: no se pudo leer en el último chequeo</p>;
  }
  const pageUrl = status.page_url || source.status_page.replace(/\/api\/v2\/summary\.json$/, "");
  return (
    <div className="mt-3 rounded-lg bg-secondary/40 p-3">
      <p className="text-xs text-muted-foreground mb-2">
        Estado oficial del proveedor ·{" "}
        <a href={pageUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
          ver página
        </a>
      </p>
      <ul className="space-y-1 text-xs">
        {status.components.map((component) => (
          <li key={component.name} className="flex justify-between gap-3">
            <span className="text-muted-foreground">{component.name}</span>
            <span className={component.status === "operational" ? "state-ok" : "state-warn"}>
              {OFFICIAL_LABEL[component.status] || component.status}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SourceCard({ source }: { source: Source }) {
  const state = health(source);
  const access = source.auth_label === "Sin clave" ? "Sin clave" : `Acceso: ${source.auth_label}`;
  return (
    <article className="group relative bg-card rounded-lg p-5 border border-border card-shadow hover:border-primary/50 transition-all duration-300 flex flex-col">
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className={`flex items-center gap-2 text-xs font-mono state-${state.tone}`}>
          <span className={`w-2 h-2 rounded-full dot-${state.tone} ${state.tone === "ok" ? "animate-pulse" : ""}`} />
          {state.label}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground/70">{source.status_label}</span>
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
      <p className="font-mono text-xs text-primary" title={source.last_check ? formatDateTime(source.last_check.at) : undefined}>
        {checkMeta(source)}
      </p>
      {source.availability && (
        <p
          className="font-mono text-[11px] text-muted-foreground mt-1"
          title={`${source.availability.ok} de ${source.availability.checks} chequeos respondieron lo esperado (nuestros chequeos horarios, no un SLA del proveedor)`}
        >
          Disponibilidad 14 días: {source.availability.pct.toLocaleString("es-PE")} %
        </p>
      )}
      <OfficialStatus source={source} />
      {source.notes && <p className="mt-3 text-xs text-muted-foreground leading-relaxed">{source.notes}</p>}
    </article>
  );
}

export function SourcesSection() {
  const load = useStatus();
  const compact = useCompact();
  const [active, setActive] = useState("all");
  const [expanded, setExpanded] = useState(false);
  const [sectionRef, isVisible] = useInView<HTMLElement>();

  const data = load.status === "ready" ? load.data : null;
  const scopes = data ? [{ id: "all", label: "Todas" }, ...data.scopes] : [];
  const items = data ? data.sources.filter((source) => active === "all" || source.scope === active) : [];
  // On phones the full list is ~10 screens long and buries the call to action: show a preview first.
  const collapsed = compact && !expanded && items.length > COMPACT_PREVIEW;
  const shown = collapsed ? items.slice(0, COMPACT_PREVIEW) : items;

  return (
    <section id="lista-fuentes" ref={sectionRef} aria-labelledby="estado-title" className="relative py-32 bg-muted/30 overflow-hidden scroll-mt-20">
      <div className="absolute right-0 top-24 opacity-10 pointer-events-none hidden lg:block" aria-hidden="true">
        <AsciiDna className="w-[600px] h-[500px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
        <div className={`max-w-3xl mb-10 transition-all duration-700 ${isVisible ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-8"}`}>
          <p className="text-sm font-mono text-primary mb-4">// CADA FUENTE</p>
          <h2 id="estado-title" className="text-4xl lg:text-5xl tracking-tight mb-6 text-balance">
            Estado de cada fuente en el último chequeo.
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 mb-8" role="group" aria-label="Filtrar por ámbito">
          {scopes.map((scope) => {
            const count = scope.id === "all" ? data!.sources.length : data!.sources.filter((s) => s.scope === scope.id).length;
            const pressed = active === scope.id;
            return (
              <button
                key={scope.id}
                type="button"
                aria-pressed={pressed}
                onClick={() => setActive(scope.id)}
                className={`px-4 py-2 rounded-lg text-sm font-mono border transition-colors ${
                  pressed
                    ? "bg-foreground text-background border-foreground"
                    : "border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                }`}
              >
                {scope.label} <span className="opacity-60">{count}</span>
              </button>
            );
          })}
        </div>

        {load.status === "loading" && <p className="text-muted-foreground">Cargando estado…</p>}
        {load.status === "error" && (
          <p className="text-muted-foreground">No se pudo cargar el estado de las fuentes. Intenta recargar la página.</p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {shown.map((source) => (
            <SourceCard key={source.id} source={source} />
          ))}
        </div>

        {compact && items.length > COMPACT_PREVIEW && (
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => {
              if (!collapsed) sectionRef.current?.scrollIntoView({ block: "start" });
              setExpanded(collapsed);
            }}
            className="mt-6 px-6 py-3 rounded-lg border border-border text-sm font-mono hover:bg-secondary/50 transition-colors"
          >
            {collapsed ? `Ver las ${items.length} fuentes` : "Ver menos"}
          </button>
        )}

        <div className="mt-12 grid lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-lg bg-foreground/5 border border-border text-sm text-muted-foreground leading-relaxed">
            Cada fuente con prueba automática se consulta sin clave ni cuenta, y si falla se repite una vez.
            “Responde” significa HTTP 200 y cuerpo utilizable en el último chequeo; “Sin cambios”, que devolvió la
            respuesta esperada (por ejemplo, 400 cuando la API exige clave). Una falla aislada queda en ámbar como
            “sin confirmar”; solo marcamos “no responde” tras dos chequeos fallidos seguidos. Un chequeo de más de
            36 horas se muestra como “sin datos recientes”. Ninguno garantiza continuidad.
          </div>
          <div className="p-6 rounded-lg bg-foreground/5 border border-border text-sm text-muted-foreground leading-relaxed">
            <strong className="text-foreground">APIs de pagos:</strong> operar con ellas exige credenciales de comercio,
            así que la prueba anónima solo confirma que la API del proveedor responde con su propio formato (por
            ejemplo, su error de autenticación). No prueba que un pago se procese. Cuando el proveedor publica su
            estado oficial, lo mostramos aparte, tal como él lo informa. “Señal débil” indica que la prueba solo
            llega a la capa de entrada del proveedor. ¿Eres el proveedor y ves un error? Escríbenos a{" "}
            <a href="mailto:finko.peru@gmail.com" className="text-primary hover:underline">finko.peru@gmail.com</a> y lo
            corregimos.
          </div>
        </div>

        <p className="mt-10 text-muted-foreground">
          Saber que una fuente responde es la mitad. La otra: si puedes usarla en un producto que vendes.{" "}
          <a href="#licencias" className="text-primary font-mono hover:underline">Revisa las licencias ↓</a>
        </p>
      </div>
    </section>
  );
}
