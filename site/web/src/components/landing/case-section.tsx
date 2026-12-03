import { useEffect, useState } from "react";
import { useInView } from "@/lib/use-in-view";
import { motionAllowed } from "@/lib/motion";
import { t } from "@/lib/i18n";

// Real case, recorded in our runs (evidence/runs). Same structure as the template's
// "how it works": the steps cycle and the window shows what each check saw.
const getSteps = () => [
  {
    date: t("10 nov 2026", "Nov 10, 2026"),
    datetime: "2026-11-10",
    title: t("Funciona", "Working"),
    tone: "ok",
    description: t("La consulta de la deuda atendida devuelve los datos sin problema.", "The debt-service query returns the data without issues."),
    log: t(`chequeo  mef · deuda atendida
respuesta  datos correctos
estado     funciona`, `check    mef · debt service
response   correct data
status     working`),
  },
  {
    date: t("13 nov 2026", "Nov 13, 2026"),
    datetime: "2026-11-13",
    title: t("Primera señal", "First sign"),
    tone: "fail",
    description: t("La consulta se queda esperando y nunca llega respuesta. No hay ningún mensaje de error.", "The query hangs and no response ever arrives. There is no error message at all."),
    log: t(`chequeo  mef · deuda atendida
respuesta  ninguna (se agotó la espera)
estado     falla sin aviso`, `check    mef · debt service
response   none (timed out)
status     silent failure`),
  },
  {
    date: t("21 nov 2026", "Nov 21, 2026"),
    datetime: "2026-11-21",
    title: t("Sin respuesta", "No response"),
    tone: "fail",
    description: t("Dos revisiones seguidas sin respuesta. Confirmamos la caída y enviamos el aviso.", "Two checks in a row with no response. We confirmed the outage and sent the alert."),
    log: t(`chequeo  mef · 2 revisiones
respuesta  ninguna · ninguna
estado     caída confirmada
aviso      enviado`, `check    mef · 2 checks
response   none · none
status     outage confirmed
alert      sent`),
  },
  {
    date: t("1 dic 2026", "Dec 1, 2026"),
    datetime: "2026-12-01",
    title: t("Vuelve", "Back"),
    tone: "ok",
    description: t("La API vuelve a responder con datos. Avisamos que volvió.", "The API responds with data again. We announced it was back."),
    log: t(`chequeo  mef · deuda atendida
respuesta  datos correctos
estado     volvió`, `check    mef · debt service
response   correct data
status     back`),
  },
] as const;

const toneLabel = (tone: "ok" | "fail") => (tone === "ok" ? t("Responde", "Responds") : t("Falla", "Fails"));

export function CaseSection() {
  const steps = getSteps();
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
          <p className="text-sm font-mono text-primary mb-3">{t("// CASO REAL · REGISTRADO EN NUESTRAS CORRIDAS", "// REAL CASE · RECORDED IN OUR RUNS")}</p>
          <h2
            id="caso-title"
            className={`text-3xl lg:text-5xl tracking-tight mb-6 transition-all duration-700 ${
              isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
            }`}
          >
            <span className="text-balance">{t("La API del MEF dejó de responder.", "Peru's Finance Ministry API stopped responding.")}</span>{" "}
            <span className="text-balance text-primary">{t("Nadie avisó.", "Nobody said a word.")}</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            {t(
              "La API de datos abiertos del Ministerio de Economía y Finanzas publica, entre otros, la deuda atendida. Es una de las 4 fuentes críticas de nuestro catálogo. Esto es lo que vimos:",
              "The open data API of Peru's Ministry of Economy and Finance (MEF) publishes, among other things, public debt service. It is one of the 4 critical sources in our catalog. This is what we saw:",
            )}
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
                <span className="text-xs font-mono text-muted-foreground">{t("chequeo", "check")}-{step.datetime}.log</span>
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
                  {toneLabel(step.tone)} · {step.date}
                </div>
              </div>
            </div>

            <p className="mt-4 text-sm text-muted-foreground">
              {t(
                "No sabemos cuánto duró ni si estuvo caída todo el tiempo: falló el 13 y el 21 de noviembre y respondía otra vez el 1 de diciembre. Entre esas fechas no hubo chequeos.",
                "We don't know how long it lasted or whether it was down the whole time: it failed on November 13 and 21 and was responding again on December 1. There were no checks between those dates.",
              )}
            </p>
          </div>
        </div>

        <div className="mt-16 p-6 rounded-xl bg-foreground/5 border border-primary/20">
          <div className="flex items-start gap-4">
            <pre className="font-mono text-2xl text-primary mt-1" aria-hidden="true">!</pre>
            <div>
              <h3 className="text-lg mb-2">{t("Escenario hipotético: si tu producto dependiera de esta API", "Hypothetical scenario: if your product depended on this API")}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {t(
                  "No verías ningún error en pantalla. Los datos de deuda simplemente dejarían de actualizarse en tu producto, y nadie lo notaría hasta que un cliente pregunte. El cliente es hipotético; la caída es real y quedó registrada.",
                  "You wouldn't see any error on screen. The debt data would simply stop updating in your product, and nobody would notice until a customer asked. The customer is hypothetical; the outage is real and on record.",
                )}
              </p>
            </div>
          </div>
        </div>

        <p className="mt-10 text-muted-foreground">
          {t("No es un caso aislado. Las APIs públicas fallan de formas que un monitoreo simple no ve.", "It's not an isolated case. Public APIs fail in ways simple monitoring misses.")}{" "}
          <a href="#por-que" className="text-primary hover:underline">{t("Así fallan ↓", "How they fail ↓")}</a>
        </p>
      </div>
    </section>
  );
}
