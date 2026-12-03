import { Logo } from "@/components/logo";
import { useStatus } from "@/lib/status";

const footerLinks = {
  Fuentes: [
    { name: "Estado en vivo", href: "/#fuentes" },
    { name: "Lista de fuentes", href: "/#lista-fuentes" },
    { name: "Licencias", href: "/#licencias" },
    { name: "Metodología", href: "/desarrolladores#metodologia" },
    { name: "El caso MEF", href: "/#caso" },
  ],
  Datos: [
    { name: "Dashboard", href: "/dashboard/" },
    { name: "Datos abiertos", href: "/datos/" },
    { name: "Agentes de IA (MCP)", href: "/desarrolladores#agentes" },
    { name: "llms.txt", href: "/llms.txt", external: true },
    { name: "Código abierto (GitHub)", href: "https://github.com/AntonioCuba123/finko", external: true },
    { name: "status.json", href: "/data/status.json", external: true },
    { name: "Para desarrolladores", href: "/desarrolladores#datos" },
  ],
  finKO: [
    { name: "Recibir avisos", href: "/#alertas" },
    { name: "finko.peru@gmail.com", href: "mailto:finko.peru@gmail.com" },
  ],
  Legal: [{ name: "Privacidad", href: "/privacidad" }],
};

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
              <a href="/" className="inline-flex items-center mb-6 text-foreground" aria-label="finKO, inicio">
                <Logo className="h-6 w-auto" />
              </a>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                Estado de las APIs financieras abiertas de Perú y la región: si responden, si piden clave y qué
                permite su licencia.
              </p>
              <p className="text-xs text-muted-foreground/70 leading-relaxed">
                Información con fines informativos; no es asesoría legal ni de inversión. El estado de cada fuente
                corresponde a la fecha de su último chequeo y no garantiza continuidad del servicio. Cada fuente se
                rige por las condiciones de su titular.
              </p>
            </div>

            {Object.entries(footerLinks).map(([title, links]) => (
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
            {new Date().getFullYear()} · Un proyecto de Sinapsis Innovadora S.A.C.
          </p>
          {summary && (
            <a href="/#lista-fuentes" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
              <span className={`w-1.5 h-1.5 rounded-full ${allResponding ? "dot-ok" : "dot-warn"}`} />
              {summary.responding} de {summary.monitored} fuentes responden
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
