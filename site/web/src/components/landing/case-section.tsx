import { useEffect, useState } from "react";
import { useInView } from "@/lib/use-in-view";
import { motionAllowed } from "@/lib/motion";

// Real case, recorded in our runs (evidence/runs). Same structure as the template's
// "how it works": the steps cycle and the window shows what each check saw.
const steps = [
  {
    date: "10 nov 2026",
    datetime: "2026-11-10",
    title: "Funciona",
    tone: "ok",
    description: "La extracción del indicador de deuda atendida responde con HTTP 200.",
    log: `chequeo  mef · deuda atendida
resultado  HTTP 200
cuerpo     JSON utilizable
estado     responde`,
  },
  {
    date: "13 nov 2026",
    datetime: "2026-11-13",
    title: "Primera señal",
    tone: "fail",
    description: "La extracción falla por timeout (ConnectTimeout). No hay mensaje de error que leer.",
    log: `chequeo  mef · deuda atendida
resultado  ConnectTimeout
cuerpo     (vacío)
estado     falla, sin código de error`,
  },
  {
    date: "21 nov 2026",
    datetime: "2026-11-21",
    title: "Sin respuesta",
    tone: "fail",
    description: "Dos chequeos terminan sin respuesta (status 0) y la extracción vuelve a fallar por timeout.",
    log: `chequeo  mef · 2 pruebas
resultado  status 0 · status 0
extracción ConnectTimeout
estado     no responde`,
  },
  {
    date: "1 dic 2026",
    datetime: "2026-12-01",
    title: "Vuelve",
    tone: "ok",
    description: "La API responde otra vez con HTTP 200.",
    log: `chequeo  mef · deuda atendida
resultado  HTTP 200
cuerpo     JSON utilizable
estado     volvió`,
  },
] as const;

const TONE_LABEL = { ok: "Responde", fail: "Falla" } as const;

export function CaseSection() {
  const [activeStep, setActiveStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sectionRef, isVisible] = useInView<HTMLElement>();

  useEffect(() => {
    if (paused || !motionAllowed()) return;
    const interval = setInterval(() => setActiveStep((prev) => (prev + 1) % steps.length), 4000);
    return () => clearInterval(interval);
  }, [paused]);

  const step = steps[activeStep];

  return (
    <section
      id="caso"
      ref={sectionRef}
      aria-labelledby="caso-title"
      className="relative py-32 overflow-hidden bg-secondary/30"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="mb-20 max-w-3xl">
          <p className="text-sm font-mono text-primary mb-3">// CASO REAL · REGISTRADO EN NUESTRAS CORRIDAS</p>
          <h2
            id="caso-title"
            className={`text-3xl lg:text-5xl tracking-tight mb-6 transition-all duration-700 ${
              isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
            }`}
          >
            <span className="text-balance">La API del MEF dejó de responder.</span>{" "}
            <span className="text-balance text-primary">Ningún código de error lo avisó.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            La API de datos abiertos del Ministerio de Economía y Finanzas publica, entre otros, la deuda
            atendida. Es una de las 4 fuentes críticas de nuestro catálogo. Esto es lo que vimos:
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-16 items-start">
          <ol className="space-y-2" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
            {steps.map((item, index) => (
              <li key={item.datetime}>
                <button
                  type="button"
                  onClick={() => { setActiveStep(index); setPaused(true); }}
                  aria-current={activeStep === index ? "step" : undefined}
                  className={`w-full text-left p-6 rounded-xl border transition-all duration-300 ${
                    activeStep === index
                      ? "bg-card border-primary/50 card-shadow"
                      : "bg-transparent border-transparent hover:bg-card/50"
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <time
                      dateTime={item.datetime}
                      className={`font-mono text-sm w-24 shrink-0 transition-colors ${
                        activeStep === index ? "text-primary" : "text-muted-foreground"
                      }`}
                    >
                      {item.date}
                    </time>
                    <div className="flex-1">
                      <h3 className="text-lg mb-1 flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full dot-${item.tone}`} aria-hidden="true" />
                        {item.title}
                      </h3>
                      <p
                        className={`text-sm leading-relaxed transition-colors ${
                          activeStep === index ? "text-muted-foreground" : "text-muted-foreground/60"
                        }`}
                      >
                        {item.description}
                      </p>
                    </div>
                  </div>

                  {activeStep === index && !paused && (
                    <div className="mt-4 ml-28" aria-hidden="true">
                      <div className="h-0.5 bg-border rounded-full overflow-hidden">
                        <div className="h-full bg-primary rounded-full animate-[progress_4s_linear]" style={{ width: "100%" }} />
                      </div>
                    </div>
                  )}
                </button>
              </li>
            ))}
          </ol>

          <div className="lg:sticky lg:top-32">
            <div className="rounded-xl overflow-hidden bg-card border border-border card-shadow">
              <div className="px-4 py-3 border-b border-border flex items-center gap-3 bg-secondary/30">
                <div className="flex gap-1.5" aria-hidden="true">
                  <div className="w-3 h-3 rounded-full bg-muted-foreground/20" />
                  <div className="w-3 h-3 rounded-full bg-muted-foreground/20" />
                  <div className="w-3 h-3 rounded-full bg-muted-foreground/20" />
                </div>
                <span className="text-xs font-mono text-muted-foreground">chequeo-{step.datetime}.log</span>
              </div>

              <div className="p-6 font-mono text-sm min-h-[200px]" aria-live="polite">
                <pre className="text-muted-foreground whitespace-pre-wrap">
                  {step.log.split("\n").map((line, i) => {
                    const [, key = line, value = ""] = line.match(/^(\S+)\s+(.*)$/) ?? [];
                    return (
                      <div
                        key={`${activeStep}-${i}`}
                        className="leading-relaxed animate-in fade-in slide-in-from-left-2"
                        style={{ animationDelay: `${i * 50}ms` }}
                      >
                        <span className="text-muted-foreground/40 select-none w-6 inline-block">{i + 1}</span>
                        <span className="text-primary">{key.padEnd(11, " ")}</span>
                        <span className="text-foreground">{value}</span>
                      </div>
                    );
                  })}
                </pre>
              </div>

              <div className="border-t border-border p-4 bg-secondary/20 font-mono text-xs">
                <div className={`flex items-center gap-2 state-${step.tone}`}>
                  <span className={`w-2 h-2 rounded-full dot-${step.tone} animate-pulse`} />
                  {TONE_LABEL[step.tone]} · {step.date}
                </div>
              </div>
            </div>

            <p className="mt-4 text-sm text-muted-foreground">
              No sabemos cuánto duró ni si estuvo caída todo el tiempo: falló el 13 y el 21 de noviembre y
              respondía otra vez el 1 de diciembre. Entre esas fechas no hubo chequeos.
            </p>
          </div>
        </div>

        <div className="mt-16 p-6 rounded-xl bg-foreground/5 border border-primary/20">
          <div className="flex items-start gap-4">
            <pre className="font-mono text-2xl text-primary mt-1" aria-hidden="true">!</pre>
            <div>
              <h3 className="text-lg mb-2">Escenario hipotético: si tu producto dependiera de esta API</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                No verías un código de error, solo timeouts. El proceso de ingesta se queda esperando o vuelve
                vacío, y los datos de deuda quedan congelados en tu producto sin que nadie lo note. El cliente
                es hipotético; la caída es real y quedó registrada.
              </p>
            </div>
          </div>
        </div>

        <p className="mt-10 text-muted-foreground">
          No es un caso aislado. Las APIs públicas fallan de formas que un monitoreo simple no ve.{" "}
          <a href="#por-que" className="text-primary font-mono hover:underline">Así fallan ↓</a>
        </p>
      </div>
    </section>
  );
}
