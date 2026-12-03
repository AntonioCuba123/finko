import { useEffect, useRef, useState } from "react";
import { AsciiWave } from "./ascii-wave";
import { formatDateTime, formatTime, useStatus, type Change } from "@/lib/status";
import { motionAllowed } from "@/lib/motion";
import { locale, t } from "@/lib/i18n";

function AnimatedCounter({ end, suffix = "" }: { end: number; suffix?: string }) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const [hasAnimated, setHasAnimated] = useState(false);

  useEffect(() => {
    if (!motionAllowed() || !("IntersectionObserver" in window)) {
      setCount(end);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated) {
          setHasAnimated(true);
          const duration = 1600;
          const startTime = performance.now();
          const animate = (currentTime: number) => {
            const progress = Math.min((currentTime - startTime) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setCount(Math.floor(eased * end));
            if (progress < 1) requestAnimationFrame(animate);
          };
          requestAnimationFrame(animate);
        }
      },
      { threshold: 0.5 },
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [end, hasAnimated]);

  return (
    <div ref={ref} className="font-mono text-4xl lg:text-6xl font-semibold tracking-tight">
      {count.toLocaleString(locale())}
      {suffix}
    </div>
  );
}

function ChangeLine({ change }: { change: Change }) {
  const recovered = change.to.ok;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <time dateTime={change.at} className="text-muted-foreground/60 w-44 shrink-0">
        {formatDateTime(change.at)}
      </time>
      <span className="text-foreground">{change.name}</span>
      <span className={recovered ? "state-ok" : "state-fail"}>
        {recovered ? t("Volvió", "Back") : t("Dejó de responder", "Stopped responding")}
      </span>
    </li>
  );
}

export function MetricsSection() {
  const load = useStatus();
  const data = load.status === "ready" ? load.data : null;
  const summary = data?.summary;
  const allResponding = summary ? summary.responding === summary.monitored : false;

  const metrics = summary
    ? [
        { value: summary.monitored, label: t("Fuentes con prueba automática", "Sources with automatic checks"), sublabel: t("Consulta anónima, sin clave", "Anonymous request, no key") },
        { value: summary.responding, label: t("Responden en el último chequeo", "Responded in the last check"), sublabel: t(`de ${summary.monitored} con prueba`, `of ${summary.monitored} checked`) },
        { value: summary.no_key, label: t("Sin clave ni cuenta", "No key or account"), sublabel: t(`de ${summary.sources} en el catálogo`, `of ${summary.sources} in the catalog`) },
        { value: data.changes.length, label: t("Cambios confirmados", "Confirmed changes"), sublabel: t("Caídas y regresos registrados", "Recorded outages and recoveries") },
      ]
    : [];

  return (
    <section id="fuentes" aria-labelledby="fuentes-title" className="relative py-32 overflow-hidden">
      <div className="absolute inset-0 flex items-center justify-center opacity-10 pointer-events-none" aria-hidden="true">
        <AsciiWave className="w-full h-full object-cover" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-16">
          <div className="max-w-2xl">
            <p className="text-sm font-mono text-primary mb-3">{t("// ESTADO EN VIVO", "// LIVE STATUS")}</p>
            <h2 id="fuentes-title" className="text-3xl lg:text-5xl tracking-tight text-balance mb-6">
              {t("Revisamos las fuentes cada hora.", "We check the sources every hour.")}<br />{t("Esta es la prueba.", "Here is the proof.")}
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              {t(
                "Una tarea programada consulta cada hora las fuentes con prueba automática y publica esta página. Lo que ves es el resultado del último chequeo, no una promesa.",
                "A scheduled job queries the checked sources every hour and publishes this page. What you see is the result of the last check, not a promise.",
              )}
            </p>
          </div>
          {summary && (
            <div className="flex items-center gap-3 font-mono text-sm text-muted-foreground">
              <span className={`w-2 h-2 rounded-full ${allResponding ? "dot-ok" : "dot-warn"} animate-pulse`} />
              <span>
                {t(`${summary.responding} de ${summary.monitored} responden`, `${summary.responding} of ${summary.monitored} respond`)}
              </span>
              <span className="text-border">|</span>
              <span title={formatDateTime(summary.last_check_at)}>{formatTime(summary.last_check_at)} (Lima)</span>
            </div>
          )}
        </div>

        {load.status === "error" && (
          <p className="mb-8 text-muted-foreground">
            {t("No se pudo cargar el estado de las fuentes. Intenta recargar la página.", "Could not load the source status. Try reloading the page.")}
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-border rounded-xl overflow-hidden card-shadow">
          {(metrics.length ? metrics : Array.from({ length: 4 }, () => null)).map((metric, index) => (
            <div key={metric?.label ?? index} className="bg-card p-8 flex flex-col gap-4 min-h-[180px]">
              {metric ? (
                <>
                  <div className="text-primary">
                    <AnimatedCounter end={metric.value} />
                  </div>
                  <div>
                    <div className="text-foreground font-medium">{metric.label}</div>
                    <div className="text-sm text-muted-foreground">{metric.sublabel}</div>
                  </div>
                </>
              ) : (
                <div className="font-mono text-4xl text-muted-foreground/40">—</div>
              )}
            </div>
          ))}
        </div>

        <div className="mt-12 p-6 rounded-xl bg-card border border-border card-shadow">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            <h3 className="font-mono text-sm text-muted-foreground">{t("Historial de cambios", "Change history")}</h3>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            {t(
              "Cuando un chequeo confirma que una fuente dejó de responder o volvió, queda aquí con su fecha. Por ejemplo, la caída del MEF y su regreso.",
              "When a check confirms that a source stopped responding or came back, it is listed here with its date. For example, the MEF outage and its recovery.",
            )}
          </p>
          <ol className="font-mono text-xs space-y-2 text-muted-foreground max-h-64 overflow-y-auto">
            {data && data.changes.length === 0 && <li>{t("Sin cambios registrados entre chequeos.", "No changes recorded between checks.")}</li>}
            {data?.changes.map((change) => (
              <ChangeLine key={`${change.source_id}-${change.at}`} change={change} />
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
