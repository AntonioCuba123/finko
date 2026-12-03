import { AsciiTorus } from "./ascii-torus";
import { formatDateTime, useStatus } from "@/lib/status";
import { useInView } from "@/lib/use-in-view";
import { t } from "@/lib/i18n";

// Methodology, in the template's "security" layout: how each claim on the page is backed.
// Each step has a small terminal-style vignette: lines of [text, tone] segments.
type Tone = "dim" | "fg" | "ok" | "fail" | "warn" | "accent";
type Line = [string, Tone][];

const TONE: Record<Tone, string> = {
  dim: "text-muted-foreground/60",
  fg: "text-foreground/90",
  ok: "state-ok",
  fail: "state-fail",
  warn: "state-warn",
  accent: "text-primary",
};

const getVignettes = (): Line[][] => [
  [
    [["$ ", "dim"], ["GET", "accent"], [" /datastore ", "fg"], ["──────►", "dim"]],
    [[t("  sin clave · sin cuenta", "  no key · no account"), "dim"]],
    [["  ◄────── ", "dim"], ["200 OK", "ok"], [" 593 ms", "dim"]],
  ],
  [
    [[t("┌─ evidencia ─────────┐", "┌─ evidence ──────────┐"), "dim"]],
    [["│ ", "dim"], ["sha256 ", "accent"], ["9f3a…c71e", "fg"], ["  │", "dim"]],
    [["└──────────── ", "dim"], [t("guardado ✓", "saved ✓"), "ok"]],
  ],
  [
    [["◷ ", "accent"], [t("último chequeo", "last check"), "fg"]],
    [[t("  junto a cada estado", "  next to each status"), "fg"], [t(" (hora Lima)", " (Lima time)"), "dim"]],
    [["  > 36 h ⇒ ", "dim"], [t("sin datos recientes", "no recent data"), "warn"]],
  ],
  [
    [["✓ ✓ ", "ok"], ["✗", "fail"], [t(" ── sin confirmar", " ── unconfirmed"), "warn"]],
    [["✓ ✓ ", "ok"], ["✗ ✗", "fail"], [" ─► ", "dim"], [t("no responde", "not responding"), "fail"]],
    [[t("      └ recién ahí avisamos", "      └ only then we alert"), "dim"]],
  ],
  [
    [[t("nuestra prueba  ", "our check      "), "dim"], ["● ", "ok"], [t("responde", "responds"), "fg"]],
    [[t("página oficial  ", "official page  "), "dim"], ["● ", "warn"], [t("degradado", "degraded"), "fg"]],
    [[t("└ cada una con su fuente", "└ each with its source"), "dim"]],
  ],
  [
    [[t("licencia ", "license "), "dim"], [t("✓ con cita", "✓ with attribution"), "ok"], [t(" ─► serie", " ─► series"), "fg"]],
    [[t("licencia ", "license "), "dim"], [t("✗ restringida", "✗ restricted"), "fail"], [" ─► ×", "dim"]],
    [[t("licencia ", "license "), "dim"], [t("? NE", "? N/A"), "warn"], [t(" ─► no se usa", " ─► not used"), "dim"]],
  ],
];

function Vignette({ lines }: { lines: Line[] }) {
  return (
    <div className="mb-5 rounded-lg border border-border bg-background/70 overflow-hidden" aria-hidden="true">
      <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-border/60">
        <span className="w-2 h-2 rounded-full bg-muted-foreground/30" />
        <span className="w-2 h-2 rounded-full bg-muted-foreground/30" />
        <span className="w-2 h-2 rounded-full bg-muted-foreground/30" />
      </div>
      <pre className="px-3 py-3 font-mono text-[11px] sm:text-xs leading-relaxed overflow-x-auto">
        {lines.map((line, i) => (
          <div key={i}>
            {line.map(([text, tone], j) => (
              <span key={j} className={TONE[tone]}>{text}</span>
            ))}
          </div>
        ))}
      </pre>
    </div>
  );
}

const getMethodSteps = () => [
  {
    title: t("Consulta real, sin clave", "Real request, no key"),
    description: t(
      "Cada fuente con prueba automática se consulta con una petición anónima a su endpoint público. Nada se afirma sin una respuesta registrada.",
      "Each checked source is queried with an anonymous request to its public endpoint. Nothing is claimed without a recorded response.",
    ),
  },
  {
    title: t("Evidencia guardada", "Evidence kept"),
    description: t(
      "De cada chequeo queda la URL, el código HTTP, el tiempo de respuesta, la huella SHA-256 y un recorte del cuerpo.",
      "Each check keeps the URL, the HTTP code, the response time, the SHA-256 fingerprint and an excerpt of the body.",
    ),
  },
  {
    title: t("La fecha manda", "The date rules"),
    description: t(
      "Un endpoint verificado puede caerse o empezar a pedir clave. Mostramos siempre cuándo se hizo cada prueba.",
      "A verified endpoint can go down or start requiring a key. We always show when each check was made.",
    ),
  },
  {
    title: t("Dos fallas antes de acusar", "Two failures before blaming"),
    description: t(
      "Una falla aislada queda como “sin confirmar”. Solo decimos que una fuente no responde tras dos chequeos fallidos seguidos.",
      "A single failure stays “unconfirmed”. We only say a source is not responding after two failed checks in a row.",
    ),
  },
  {
    title: t("Lo oficial, aparte", "Official status, kept apart"),
    description: t(
      "Si el proveedor publica su página de estado, la mostramos tal como él la informa, separada de lo que vio nuestra prueba.",
      "If the provider publishes a status page, we show it as reported, separate from what our check saw.",
    ),
  },
  {
    title: t("Licencias antes que datos", "Licenses before data"),
    description: t(
      "Publicamos el estado y las condiciones de uso de cada fuente. Series, solo de las que permiten redistribuir citándolas.",
      "We publish each source's status and terms of use. Series only from those that allow redistribution with attribution.",
    ),
  },
];

const getEvidence = () => [
  { name: "URL", status: t("consultada", "queried") },
  { name: "HTTP", status: t("código", "code") },
  { name: "ms", status: t("tiempo", "time") },
  { name: "SHA-256", status: t("huella", "fingerprint") },
  { name: t("cuerpo", "body"), status: t("recorte", "excerpt") },
];

export function SecuritySection() {
  const [sectionRef, isVisible] = useInView<HTMLElement>();
  const load = useStatus();
  const cutoff = load.status === "ready" && load.data.cutoff ? load.data.cutoff : "10/11/2026";
  const generated = load.status === "ready" ? formatDateTime(load.data.generated_at) : null;
  const fade = isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8";
  const vignettes = getVignettes();

  return (
    <section id="metodologia" ref={sectionRef} aria-labelledby="metodologia-title" className="relative py-32 bg-muted/30 overflow-hidden">
      <div className="absolute right-0 bottom-0 opacity-5 pointer-events-none" aria-hidden="true">
        <AsciiTorus className="w-[500px] h-[450px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
        <div className={`text-center max-w-3xl mx-auto mb-16 transition-all duration-700 ${fade}`}>
          <p className="text-sm font-mono text-primary mb-4">{t("// METODOLOGÍA", "// METHODOLOGY")}</p>
          <h2 id="metodologia-title" className="text-4xl lg:text-5xl tracking-tight mb-6 text-balance">
            {t("Cómo verificamos.", "How we verify.")}
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            {t("Cada estado de esta página sale de una consulta real y queda guardado. Si no lo probamos, lo decimos.", "Every status on this page comes from a real request and is kept on record. If we didn't check it, we say so.")}
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
          {getMethodSteps().map((step, index) => (
            <article
              key={step.title}
              className={`bg-card rounded-xl p-6 border border-border card-shadow transition-all duration-500 hover:border-primary/50 ${fade}`}
              style={{ transitionDelay: `${index * 50}ms` }}
            >
              <Vignette lines={vignettes[index]} />
              <h3 className="mb-2">{step.title}</h3>
              <p className="text-sm text-muted-foreground">{step.description}</p>
            </article>
          ))}
        </div>

        <div className={`rounded-xl bg-card border border-border card-shadow p-8 transition-all duration-700 delay-300 ${fade}`}>
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <h3 className="text-lg mb-2">{t("Qué guardamos de cada chequeo", "What we keep from each check")}</h3>
              <p className="text-sm text-muted-foreground">
                {t("Corte base", "Baseline cutoff")}: {cutoff}.{generated ? t(` Página generada el ${generated}.`, ` Page generated on ${generated}.`) : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-4 justify-center md:justify-end">
              {getEvidence().map((item) => (
                <div key={item.name} className="flex flex-col items-center gap-2 px-6 py-4 rounded-lg bg-muted/50 border border-border">
                  <span className="font-mono text-xs text-primary">{item.name}</span>
                  <span className="text-xs text-muted-foreground">{item.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className={`mt-8 p-6 rounded-xl bg-foreground/5 border border-primary/20 transition-all duration-700 delay-400 ${fade}`}>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {t("Publicamos el estado de las fuentes y sus condiciones de uso. En el", "We publish the status of the sources and their terms of use. In the")}{" "}
            <a href="/dashboard/" className="text-primary hover:underline">dashboard</a>{" "}
            {t(
              "mostramos series solo de las fuentes que permiten redistribuir citándolas, siempre con la cita y la licencia. Los datos pertenecen a sus titulares.",
              "we only show series from sources that allow redistribution with attribution, always with the citation and license. The data belongs to its owners.",
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
