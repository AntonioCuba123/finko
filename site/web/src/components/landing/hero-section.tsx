import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { AsciiWave } from "./ascii-wave";
import { checkRange, formatShortDate, useStatus } from "@/lib/status";
import { t } from "@/lib/i18n";

export function HeroSection() {
  const [isVisible, setIsVisible] = useState(false);
  const load = useStatus();

  useEffect(() => {
    setIsVisible(true);
  }, []);

  const summary = load.status === "ready" ? load.data.summary : null;
  const stats = [
    { value: summary ? String(summary.sources) : "—", label: t("fuentes en el catálogo.", "sources in the catalog."), caption: t("CATÁLOGO", "CATALOG") },
    { value: summary ? String(summary.no_key) : "—", label: t("sin clave ni cuenta.", "with no key or account."), caption: t("ACCESO ABIERTO", "OPEN ACCESS") },
    {
      value: summary ? `${summary.responding}/${summary.monitored}` : "—",
      label: t("responden en el último chequeo.", "responded in the last check."),
      caption: t("PRUEBA AUTOMÁTICA", "AUTOMATIC CHECK"),
    },
    {
      value: summary ? formatShortDate(summary.last_check_at) : "—",
      label: t("fecha del último chequeo.", "date of the last check."),
      caption: t("CADA HORA", "EVERY HOUR"),
      title: summary ? checkRange(summary) : undefined,
    },
  ];

  const fade = isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4";

  return (
    <section className="relative min-h-screen flex flex-col justify-center overflow-hidden pt-20">
      <div className="absolute inset-0 grid-pattern opacity-50" />

      <div className="absolute inset-0 opacity-30 pointer-events-none overflow-hidden" aria-hidden="true">
        <AsciiWave className="w-full h-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8 py-12 lg:py-24">
        <div className={`flex justify-center mb-6 transition-all duration-700 ${fade}`}>
          <a
            href="/desarrolladores#agentes"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs sm:text-sm text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
          >
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-primary-foreground">{t("Nuevo", "New")}</span>
            {t("Conecta finKO a Claude, ChatGPT, Cursor y más (MCP)", "Connect finKO to Claude, ChatGPT, Cursor and more (MCP)")}
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className={`flex justify-center mb-10 transition-all duration-700 ${fade}`}>
          <p className="font-mono text-xs sm:text-sm text-primary text-center">
            {t("// Para fintechs y equipos de producto que integran datos financieros públicos", "// For fintechs and product teams that integrate public financial data")}
          </p>
        </div>

        <div className="text-center max-w-5xl mx-auto mb-10">
          <h1
            className={`text-5xl md:text-7xl tracking-tight leading-[0.95] mb-8 transition-all duration-700 delay-100 ${fade}`}
          >
            <span className="text-balance">{t("Tu API pública no te va a avisar", "Your public API won't tell you")}</span>{" "}
            <span className="glitch text-primary" data-text={t("cuando falle.", "when it fails.")}>{t("cuando falle.", "when it fails.")}</span>
          </h1>

          <p className={`text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed transition-all duration-700 delay-200 ${fade}`}>
            {t(
              "Bancos centrales, ministerios y organismos publican datos que tu producto usa todos los días. Ninguno firma un contrato contigo: cuando su API cambia o deja de responder, rara vez hay aviso. Nosotros las revisamos cada hora y te contamos qué cambió.",
              "Central banks, ministries and agencies publish data your product uses every day. None of them signs a contract with you: when their API changes or stops responding, there is rarely a warning. We check them every hour and tell you what changed.",
            )}
          </p>
        </div>

        <div className={`flex flex-col sm:flex-row items-center justify-center gap-3 mb-20 transition-all duration-700 delay-300 ${fade}`}>
          <Button
            asChild
            size="lg"
            className="bg-foreground hover:bg-foreground/90 text-background px-6 h-11 text-sm font-medium group"
          >
            <a href="#alertas">
              {t("Recibir avisos de cambios", "Get change alerts")}
              <ArrowRight className="w-4 h-4 ml-2 transition-transform group-hover:translate-x-0.5" />
            </a>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="h-11 px-6 text-sm font-medium border-border hover:bg-secondary/50 bg-transparent"
          >
            <a href="#caso">{t("Ver un caso real", "See a real case")}</a>
          </Button>
        </div>

        <div
          className={`grid grid-cols-2 lg:grid-cols-4 gap-px bg-border rounded-xl overflow-hidden card-shadow transition-all duration-700 delay-400 ${fade}`}
          aria-live="polite"
        >
          {stats.map((stat) => (
            <div
              key={stat.caption}
              className="p-6 lg:p-8 flex justify-between min-h-[140px] bg-background flex-col"
              title={stat.title}
            >
              <div>
                <span className="text-xl lg:text-2xl font-semibold">{stat.value}</span>
                <span className="text-muted-foreground text-sm lg:text-base"> {stat.label}</span>
              </div>
              <div className="font-mono text-xs text-muted-foreground/60 tracking-widest mt-4" aria-hidden="true">
                {stat.caption}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
