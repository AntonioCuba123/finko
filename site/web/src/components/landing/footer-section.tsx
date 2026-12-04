import { Logo } from "@/components/logo";
import { useStatus } from "@/lib/status";
import { t } from "@/lib/i18n";

const getFooterLinks = () => ({
  [t("Fuentes", "Sources")]: [
    { name: t("Estado en vivo", "Live status"), href: "/#fuentes" },
    { name: t("Lista de fuentes", "Source list"), href: "/#lista-fuentes" },
    { name: t("Licencias", "Licenses"), href: "/#licencias" },
    { name: t("Metodología", "Methodology"), href: "/desarrolladores#metodologia" },
    { name: t("El caso MEF", "The MEF case"), href: "/#caso" },
  ],
  [t("Datos", "Data")]: [
    { name: "Dashboard", href: "/dashboard/" },
    { name: t("Datos abiertos", "Open data"), href: "/datos/" },
    { name: t("Agentes de IA (MCP)", "AI agents (MCP)"), href: "/desarrolladores#agentes" },
    { name: "llms.txt", href: "/llms.txt", external: true },
    { name: t("Código abierto (GitHub)", "Open source (GitHub)"), href: "https://github.com/AntonioCuba123/finko", external: true },
    { name: "status.json", href: "/data/status.json", external: true },
    { name: t("Para desarrolladores", "For developers"), href: "/desarrolladores#datos" },
  ],
  finKO: [
    { name: t("Recibir avisos", "Get alerts"), href: "/#alertas" },
    { name: "finko.peru@gmail.com", href: "mailto:finko.peru@gmail.com" },
  ],
  Legal: [{ name: t("Privacidad", "Privacy"), href: "/privacidad" }],
});

export function FooterSection() {
  const load = useStatus();
  const summary = load.status === "ready" ? load.data.summary : null;
  const allResponding = summary ? summary.responding === summary.monitored : false;

  return (
    <footer className="relative border-t border-border">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="py-16">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-8">
            <div className="col-span-2">
              <a href="/" className="inline-flex items-center mb-6 text-foreground" aria-label={t("finKO, inicio", "finKO, home")}>
                <Logo className="h-6 w-auto" />
              </a>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                {t(
                  "Estado de las APIs financieras abiertas de Perú y la región: si responden, si piden clave y qué permite su licencia.",
                  "Status of open financial APIs in Peru and the region: whether they respond, whether they need a key and what their license allows.",
                )}
              </p>
              <p className="text-xs text-muted-foreground/70 leading-relaxed">
                {t(
                  "Información con fines informativos; no es asesoría legal ni de inversión. El estado de cada fuente corresponde a la fecha de su último chequeo y no garantiza continuidad del servicio. Cada fuente se rige por las condiciones de su titular.",
                  "For information purposes only; not legal or investment advice. Each source's status reflects the date of its last check and does not guarantee continuity of service. Each source is governed by its owner's terms.",
                )}
              </p>
              <a href="https://serverdex.io/server/fyi-finko-finko?utm_source=badge" className="inline-block mt-6">
                <img src="/insignias/serverdex.svg" alt={t("finKO — en Serverdex", "finKO — listed on Serverdex")} width={123} height={40} loading="lazy" />
              </a>
            </div>

            {Object.entries(getFooterLinks()).map(([title, links]) => (
              <div key={title}>
                <h3 className="text-sm font-medium mb-4">{title}</h3>
                <ul className="space-y-3">
                  {links.map((link) => (
                    <li key={link.name}>
                      <a
                        href={link.href}
                        {...("external" in link && link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                        className="text-sm text-muted-foreground hover:text-foreground transition-colors break-all">
                        {link.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="py-6 border-t border-border flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            {new Date().getFullYear()} · {t("Un proyecto de Sinapsis Innovadora S.A.C.", "A Sinapsis Innovadora S.A.C. project")}
          </p>
          {summary && (
            <a href="/#lista-fuentes" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
              <span className={`w-1.5 h-1.5 rounded-full ${allResponding ? "dot-ok" : "dot-warn"}`} />
              {t(`${summary.responding} de ${summary.monitored} fuentes responden`, `${summary.responding} of ${summary.monitored} sources respond`)}
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
