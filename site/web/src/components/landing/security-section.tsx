import { AsciiTorus } from "./ascii-torus";
import { formatDateTime, useStatus } from "@/lib/status";
import { useInView } from "@/lib/use-in-view";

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

const vignettes: Line[][] = [
  [
    [["$ ", "dim"], ["GET", "accent"], [" /datastore ", "fg"], ["──────►", "dim"]],
    [["  sin clave · sin cuenta", "dim"]],
    [["  ◄────── ", "dim"], ["200 OK", "ok"], [" 593 ms", "dim"]],
  ],
  [
    [["┌─ evidencia ─────────┐", "dim"]],
    [["│ ", "dim"], ["sha256 ", "accent"], ["9f3a…c71e", "fg"], ["  │", "dim"]],
    [["└──────────── ", "dim"], ["guardado ✓", "ok"]],
  ],
  [
    [["◷ ", "accent"], ["último chequeo", "fg"]],
    [["  junto a cada estado", "fg"], [" (hora Lima)", "dim"]],
    [["  > 36 h ⇒ ", "dim"], ["sin datos recientes", "warn"]],
  ],
  [
    [["✓ ✓ ", "ok"], ["✗", "fail"], [" ── sin confirmar", "warn"]],
    [["✓ ✓ ", "ok"], ["✗ ✗", "fail"], [" ─► ", "dim"], ["no responde", "fail"]],
    [["      └ recién ahí avisamos", "dim"]],
  ],
  [
    [["nuestra prueba  ", "dim"], ["● ", "ok"], ["responde", "fg"]],
    [["página oficial  ", "dim"], ["● ", "warn"], ["degradado", "fg"]],
    [["└ cada una con su fuente", "dim"]],
  ],
  [
    [["licencia ", "dim"], ["✓ con cita", "ok"], [" ─► serie", "fg"]],
    [["licencia ", "dim"], ["✗ restringida", "fail"], [" ─► ×", "dim"]],
    [["licencia ", "dim"], ["? NE", "warn"], [" ─► no se usa", "dim"]],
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

const methodSteps = [
  {
    title: "Consulta real, sin clave",
    description:
      "Cada fuente con prueba automática se consulta con una petición anónima a su endpoint público. Nada se afirma sin una respuesta registrada.",
  },
  {
    title: "Evidencia guardada",
    description:
      "De cada chequeo queda la URL, el código HTTP, el tiempo de respuesta, la huella SHA-256 y un recorte del cuerpo.",
  },
  {
    title: "La fecha manda",
    description:
      "Un endpoint verificado puede caerse o empezar a pedir clave. Mostramos siempre cuándo se hizo cada prueba.",
  },
  {
    title: "Dos fallas antes de acusar",
    description:
      "Una falla aislada queda como “sin confirmar”. Solo decimos que una fuente no responde tras dos chequeos fallidos seguidos.",
  },
  {
    title: "Lo oficial, aparte",
    description:
      "Si el proveedor publica su página de estado, la mostramos tal como él la informa, separada de lo que vio nuestra prueba.",
  },
  {
    title: "Licencias antes que datos",
    description:
      "Publicamos el estado y las condiciones de uso de cada fuente. Series, solo de las que permiten redistribuir citándolas.",
  },
];

const evidence = [
  { name: "URL", status: "consultada" },
  { name: "HTTP", status: "código" },
  { name: "ms", status: "tiempo" },
  { name: "SHA-256", status: "huella" },
  { name: "cuerpo", status: "recorte" },
];

export function SecuritySection() {
  const [sectionRef, isVisible] = useInView<HTMLElement>();
  const load = useStatus();
  const cutoff = load.status === "ready" && load.data.cutoff ? load.data.cutoff : "10/11/2026";
  const generated = load.status === "ready" ? formatDateTime(load.data.generated_at) : null;
  const fade = isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8";

  return (
    <section id="metodologia" ref={sectionRef} aria-labelledby="metodologia-title" className="relative py-32 bg-muted/30 overflow-hidden">
      <div className="absolute right-0 bottom-0 opacity-5 pointer-events-none" aria-hidden="true">
        <AsciiTorus className="w-[500px] h-[450px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
        <div className={`text-center max-w-3xl mx-auto mb-16 transition-all duration-700 ${fade}`}>
          <p className="text-sm font-mono text-primary mb-4">// METODOLOGÍA</p>
          <h2 id="metodologia-title" className="text-4xl lg:text-5xl tracking-tight mb-6 text-balance">
            Cómo verificamos.
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Cada estado de esta página sale de una consulta real y queda guardado. Si no lo probamos, lo decimos.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
          {methodSteps.map((step, index) => (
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
              <h3 className="text-lg mb-2">Qué guardamos de cada chequeo</h3>
              <p className="text-sm text-muted-foreground">
                Corte base: {cutoff}.{generated ? ` Página generada el ${generated}.` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-4 justify-center md:justify-end">
              {evidence.map((item) => (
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
            Publicamos el estado de las fuentes y sus condiciones de uso. En el{" "}
            <a href="/dashboard/" className="text-primary hover:underline">dashboard</a> mostramos series solo de las
            fuentes que permiten redistribuir citándolas, siempre con la cita y la licencia. Los datos pertenecen a sus
            titulares.
          </p>
        </div>
      </div>
    </section>
  );
}
