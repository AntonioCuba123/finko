import { AsciiWave } from "./ascii-wave";
import { formatDateTime, useStatus, type Change } from "@/lib/status";
import { t } from "@/lib/i18n";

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

  return (
    <section id="fuentes" aria-labelledby="fuentes-title" className="relative py-32 overflow-hidden">
      <div className="absolute inset-0 flex items-center justify-center opacity-10 pointer-events-none" aria-hidden="true">
        <AsciiWave className="w-full h-full object-cover" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
            <p className="text-sm font-mono text-primary mb-3">{t("// ESTADO EN VIVO", "// LIVE STATUS")}</p>
            <h2 id="fuentes-title" className="text-3xl lg:text-5xl tracking-tight text-balance">
              {t("Revisamos las fuentes cada hora.", "We check the sources every hour.")}<br />{t("Esta es la prueba.", "Here is the proof.")}
            </h2>
        </div>

        {load.status === "error" && (
          <p className="mb-8 text-muted-foreground">
            {t("No se pudo cargar el estado de las fuentes. Intenta recargar la página.", "Could not load the source status. Try reloading the page.")}
          </p>
        )}

        <div className="p-6 rounded-xl bg-card border border-border card-shadow">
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
