import { useEffect, useState } from "react";
import { Check, Copy, ArrowRight } from "lucide-react";
import { useInView } from "@/lib/use-in-view";
import { locale, t } from "@/lib/i18n";

// The same data the MCP tool panorama_economico returns, read from the public REST door.
const PANORAMA_URL = "/api/v1/panorama?grupos=precios,politica_monetaria,credito,actividad,sector_externo,materias_primas";
// What a monthly Peru macro bulletin opens with; the rest stays in the dashboard and the API.
const FEATURED = [
  "pe_ipc_var_12m",
  "pe_tasa_referencia_bcrp",
  "pe_tc_sbs_venta",
  "pe_pbi_var",
  "pe_credito_privado_var12m",
  "pe_balanza_comercial",
  "intl_com_cobre",
  "intl_com_oro",
];

type Point = { fecha: string; valor: number };
type Delta = { valor: number; unidad: "pp" | "%" } | null;
type Indicator = {
  id: string;
  nombre: string;
  unidad: string;
  frecuencia: string;
  ultimo: Point;
  variacion_vs_anterior: Delta;
  variacion_12m: Delta;
  fuente: string;
  cita: string;
};
type Load = { status: "loading" } | { status: "error" } | { status: "ready"; items: Indicator[] };

const PILOT_MAIL = () =>
  "mailto:finko.peru@gmail.com?subject=" +
  encodeURIComponent(t("Piloto finKO para nuestro informe macro", "finKO pilot for our macro report")) +
  "&body=" +
  encodeURIComponent(
    t(
      "Hola, nos interesa el piloto.\n\nEquipo u organización:\nQué informe preparamos y cada cuánto:\nFuentes que usamos (BCRP, INEI, MEF, Banco Mundial…):\nCuánto nos toma hoy armarlo:\n",
      "Hi, we're interested in the pilot.\n\nTeam or organization:\nWhich report we prepare and how often:\nSources we use (BCRP, INEI, MEF, World Bank…):\nHow long it takes us today:\n",
    ),
  );

function formatValue(value: number) {
  const digits = Math.abs(value) >= 1000 ? 0 : 2;
  return new Intl.NumberFormat(locale(), { maximumFractionDigits: digits, minimumFractionDigits: digits === 0 ? 0 : 1 }).format(value);
}

function formatDate(fecha: string, frecuencia: string) {
  const date = new Date(`${fecha}T12:00:00Z`);
  const options: Intl.DateTimeFormatOptions =
    frecuencia === "mensual" || frecuencia === "trimestral"
      ? { month: "short", year: "numeric", timeZone: "UTC" }
      : frecuencia === "anual"
        ? { year: "numeric", timeZone: "UTC" }
        : { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat(locale(), options).format(date);
}

function formatDelta(delta: Delta) {
  if (!delta) return "—";
  const sign = delta.valor > 0 ? "+" : delta.valor < 0 ? "−" : "";
  const value = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(Math.abs(delta.valor));
  return `${sign}${value} ${delta.unidad}`;
}

const SHORT_SOURCES: [prefix: string, es: string, en: string][] = [
  ["Banco Central de Reserva", "BCRP", "BCRP"],
  ["Banco Mundial", "Banco Mundial", "World Bank"],
  ["Fondo Monetario", "FMI", "IMF"],
  ["Banco Central Europeo", "BCE", "ECB"],
  ["Banco de Pagos", "BIS", "BIS"],
];

function shortSource(fuente: string) {
  const known = SHORT_SOURCES.find(([prefix]) => fuente.startsWith(prefix));
  return known ? t(known[1], known[2]) : fuente;
}

function usePanorama(): Load {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    fetch(PANORAMA_URL)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { grupos: Record<string, Indicator[]> }) => {
        const byId = new Map(Object.values(data.grupos).flat().map((item) => [item.id, item]));
        const items = FEATURED.map((id) => byId.get(id)).filter((item): item is Indicator => Boolean(item));
        if (alive) setLoad(items.length ? { status: "ready", items } : { status: "error" });
      })
      .catch(() => alive && setLoad({ status: "error" }));
    return () => {
      alive = false;
    };
  }, []);
  return load;
}

function IndicatorCard({ item }: { item: Indicator }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.cita);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the citation stays readable in the title */
    }
  };
  return (
    <article className="bg-card p-5 flex flex-col gap-3">
      <h3 className="text-sm text-muted-foreground leading-snug min-h-10">{item.nombre}</h3>
      <p className="text-2xl lg:text-3xl tracking-tight">
        {formatValue(item.ultimo.valor)} <span className="text-sm text-muted-foreground">{item.unidad}</span>
      </p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs font-mono">
        <dt className="text-muted-foreground/70">{t("dato de", "as of")}</dt>
        <dd>{formatDate(item.ultimo.fecha, item.frecuencia)}</dd>
        <dt className="text-muted-foreground/70">{t("vs. anterior", "vs. previous")}</dt>
        <dd>{formatDelta(item.variacion_vs_anterior)}</dd>
        <dt className="text-muted-foreground/70">{t("vs. hace 12 m", "vs. 12 m ago")}</dt>
        <dd>{formatDelta(item.variacion_12m)}</dd>
      </dl>
      <div className="mt-auto pt-3 border-t border-border flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground font-mono truncate" title={item.fuente}>
          {shortSource(item.fuente)}
        </span>
        <button
          type="button"
          onClick={copy}
          title={item.cita}
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline shrink-0"
          aria-label={t(`Copiar la cita de ${item.nombre}`, `Copy the citation for ${item.nombre}`)}
        >
          {copied ? <Check className="w-3.5 h-3.5 state-ok" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? t("Copiada", "Copied") : t("Copiar cita", "Copy citation")}
        </button>
      </div>
    </article>
  );
}

export function ReportSection() {
  const [sectionRef, isVisible] = useInView<HTMLElement>(0.1);
  const load = usePanorama();
  const fade = isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8";

  return (
    <section id="informe" ref={sectionRef} aria-labelledby="informe-title" className="relative py-32 overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className={`max-w-3xl mb-12 transition-all duration-700 ${fade}`}>
          <p className="text-sm font-mono text-primary mb-3">{t("// PARA TU INFORME MENSUAL", "// FOR YOUR MONTHLY REPORT")}</p>
          <h2 id="informe-title" className="text-3xl lg:text-5xl tracking-tight mb-6 text-balance">
            {t("Cada cifra con su fecha y su fuente.", "Every figure with its date and its source.")}
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            {t(
              "Armar el seguimiento macro de Perú es repetir lo mismo cada mes: encontrar la serie correcta, verificar el último dato, comparar con el mes anterior y con hace un año, y dejar constancia de dónde salió. Aquí está hecho con los datos oficiales del último chequeo.",
              "Putting together Peru's macro update means repeating the same steps every month: finding the right series, checking the latest figure, comparing it with last month and last year, and recording where it came from. Here it's done with the official data from the latest check.",
            )}
          </p>
        </div>

        <div className={`transition-all duration-700 delay-200 ${fade}`} aria-live="polite">
          {load.status === "loading" && (
            <p className="text-sm text-muted-foreground font-mono">{t("Cargando los últimos datos…", "Loading the latest data…")}</p>
          )}
          {load.status === "error" && (
            <p className="text-sm text-muted-foreground">
              {t("No se pudieron cargar los datos ahora. Están también en el ", "The data couldn't be loaded right now. It's also in the ")}
              <a href="/dashboard/" className="text-primary hover:underline">dashboard</a>.
            </p>
          )}
          {load.status === "ready" && (
            <>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-px bg-border rounded-xl overflow-hidden card-shadow">
                {load.items.map((item) => (
                  <IndicatorCard key={item.id} item={item} />
                ))}
              </div>
              <p className="mt-4 text-xs text-muted-foreground/70 leading-relaxed">
                {t(
                  "Cada indicador tiene su propia fecha: compáralas antes de relacionarlos. Las tasas cambian en puntos porcentuales (pp); la balanza comercial, en millones de US$; los demás niveles, en %. Datos públicos, no recomendación de inversión.",
                  "Each indicator has its own date: compare them before relating them. Rates change in percentage points (pp); the trade balance, in millions of US$; other levels, in %. Series names are in Spanish, as the sources publish them. Public data, not investment advice.",
                )}
              </p>
            </>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-mono">
            <a href="/dashboard/" className="text-primary hover:underline">{t("Más indicadores en el dashboard", "More indicators in the dashboard")}</a>
            <span className="text-border">|</span>
            <a href="/desarrolladores#agentes" className="text-muted-foreground hover:text-foreground">{t("Pídeselo a tu asistente de IA", "Ask your AI assistant")}</a>
            <span className="text-border">|</span>
            <a href="/datos/" className="text-muted-foreground hover:text-foreground">{t("Series en CSV", "Series as CSV")}</a>
          </div>
        </div>

        <div
          id="piloto"
          className={`mt-16 rounded-2xl border border-border bg-secondary/20 p-8 lg:p-12 grid lg:grid-cols-[1.4fr_1fr] gap-10 items-center transition-all duration-700 delay-300 ${fade}`}
        >
          <div>
            <p className="text-sm font-mono text-primary mb-3">{t("// PILOTO PARA EQUIPOS DE ESTUDIOS", "// PILOT FOR RESEARCH TEAMS")}</p>
            <h3 className="text-2xl lg:text-3xl tracking-tight mb-4 text-balance">
              {t("¿Publicas un seguimiento macro de Perú cada mes?", "Do you publish a monthly macro update on Peru?")}
            </h3>
            <p className="text-muted-foreground leading-relaxed mb-6">
              {t(
                "Te acompañamos en dos cierres reales de tu informe. Medimos juntos cuánto tiempo te ahorra finKO y cuántas verificaciones manuales deja de pedirte. Si no te ahorra trabajo, lo sabremos los dos.",
                "We work alongside you on two real cycles of your report. Together we measure how much time finKO saves you and how many manual checks it removes. If it doesn't save you work, we'll both know.",
              )}
            </p>
            <ul className="grid gap-2 text-sm text-muted-foreground">
              <li className="flex gap-2"><span className="state-ok">✓</span>{t("Para consultoras, equipos de estudios económicos y tesorerías.", "For consultancies, economic research teams and treasuries.")}</li>
              <li className="flex gap-2"><span className="state-ok">✓</span>{t("Partimos de las series que ya usas en tu informe.", "We start from the series you already use in your report.")}</li>
              <li className="flex gap-2"><span className="state-ok">✓</span>{t("Al final te quedas con la medición, decidas o no seguir.", "At the end you keep the measurement, whether or not you continue.")}</li>
            </ul>
          </div>
          <div className="flex flex-col gap-3">
            <a
              href={PILOT_MAIL()}
              className="group inline-flex items-center justify-center h-12 px-6 rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors"
            >
              {t("Quiero el piloto", "I want the pilot")}
              <ArrowRight className="w-4 h-4 ml-2 transition-transform group-hover:translate-x-0.5" />
            </a>
            <p className="text-xs text-muted-foreground leading-relaxed text-center">
              {t(
                "Abre un correo a finko.peru@gmail.com con cuatro preguntas. Solo usamos tu respuesta para conversar sobre el piloto.",
                "Opens an email to finko.peru@gmail.com with four questions. We only use your reply to talk about the pilot.",
              )}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
