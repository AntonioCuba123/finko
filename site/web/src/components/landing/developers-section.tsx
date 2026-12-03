import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { t } from "@/lib/i18n";

// The page's own data is a public JSON file: show developers how to read it.
const getCodeExamples = () => [
  {
    label: "curl",
    code: `curl -s https://finko.fyi/data/status.json \\
  | jq '.sources[] | {id, state}'`,
    output: `{ "id": "bcrp", "state": "operativo" }`,
  },
  {
    label: "Python",
    code: `import httpx

data = httpx.get("https://finko.fyi/data/status.json").json()
${t("caidas", "down")} = [s["name"] for s in data["sources"]
          if s.get("state") in ("caido", "caida_oficial")]
print(${t("caidas", "down")} or "${t("Todas responden", "All responding")}")`,
    output: t("Todas responden", "All responding"),
  },
  {
    label: "Node",
    code: `const res = await fetch("https://finko.fyi/data/status.json")
const { summary, changes } = await res.json()

console.log(summary.responding, "/", summary.monitored)
console.log(changes[0]) // ${t("último cambio confirmado", "latest confirmed change")}`,
    output: `31 / 32`,
  },
];

const getFeatures = () => [
  { title: t("Sin clave", "No key"), description: t("Un archivo JSON público. No hay registro ni cupo que administrar.", "A public JSON file. No sign-up, no quota to manage.") },
  { title: t("Se actualiza cada hora", "Updated every hour"), description: t("Es el mismo archivo que alimenta la portada, con la fecha de cada chequeo.", "It's the same file that powers the home page, with the date of each check.") },
  { title: t("Estados explicados", "Explained statuses"), description: t("Cada fuente trae su estado (operativo, sin confirmar, caído…), el código HTTP y el tiempo de respuesta.", "Each source includes its state (operativo = up, sin_confirmar = unconfirmed, caido = down…), the HTTP code and the response time.") },
  { title: t("Licencias incluidas", "Licenses included"), description: t("Uso comercial, redistribución y cita de cada fuente, con el enlace al texto oficial.", "Commercial use, redistribution and attribution for each source, with a link to the official text.") },
  {
    title: t("Listo para agentes de IA", "Ready for AI agents"),
    description: t("Servidor MCP en finko.fyi/mcp, API REST con OpenAPI y llms.txt. Más abajo, cómo conectarlo.", "MCP server at finko.fyi/mcp, REST API with OpenAPI and llms.txt. How to connect it, below."),
  },
  {
    title: t("Series para descargar", "Downloadable series"),
    description: t("Tipo de cambio, inflación, PBI y materias primas en CSV y Parquet, con un notebook de ejemplo para Colab o Jupyter.", "Exchange rates, inflation, GDP and commodities in CSV and Parquet, with a sample notebook for Colab or Jupyter."),
  },
];

function highlightSyntax(line: string): string {
  const escaped = line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return escaped
    .replace(/("[^"]*"|'[^']*')/g, '<span class="state-ok">$1</span>')
    .replace(/\b(import|from|const|await|for|in|if|print|console)\b/g, '<span class="text-primary">$1</span>')
    .replace(/(\/\/.*$|#.*$)/g, '<span class="text-muted-foreground/50">$1</span>');
}

export function DevelopersSection() {
  const codeExamples = getCodeExamples();
  const features = getFeatures();
  const [activeTab, setActiveTab] = useState(0);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeExamples[activeTab].code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the code is still selectable.
    }
  };

  return (
    <section id="datos" aria-labelledby="datos-title" className="relative py-32 overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-16 items-start">
          <div>
            <p className="text-sm font-mono text-primary mb-3">{t("// PARA DESARROLLADORES", "// FOR DEVELOPERS")}</p>
            <h2 id="datos-title" className="text-3xl lg:text-5xl tracking-tight mb-6 text-balance">
              {t("El radar completo", "The whole radar")}<br />{t("es un JSON abierto.", "is an open JSON file.")}
            </h2>
            <p className="text-lg text-muted-foreground mb-10 leading-relaxed">
              {t(
                "Todo lo que ves arriba sale de un solo archivo. Léelo desde tu servidor, tu terminal o el navegador y úsalo para tus propias alertas.",
                "Everything on the home page comes from a single file. Read it from your server, your terminal or the browser and use it for your own alerts.",
              )}
            </p>

            <div className="grid gap-6">
              {features.map((feature) => (
                <div key={feature.title} className="flex gap-4">
                  <div className="w-1 bg-primary/30 rounded-full shrink-0" />
                  <div>
                    <h3 className="font-medium mb-1">{feature.title}</h3>
                    <p className="text-sm text-muted-foreground">{feature.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:sticky lg:top-32">
            <div className="rounded-xl overflow-hidden bg-card border border-border card-shadow">
              <div className="flex items-center gap-1 p-2 border-b border-border bg-secondary/30" role="tablist" aria-label={t("Ejemplos", "Examples")}>
                {codeExamples.map((example, idx) => (
                  <button
                    key={example.label}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === idx}
                    onClick={() => setActiveTab(idx)}
                    className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors ${
                      activeTab === idx ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {example.label}
                  </button>
                ))}
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="p-2 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label={t("Copiar código", "Copy code")}
                >
                  {copied ? <Check className="w-4 h-4 state-ok" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <div className="p-6 font-mono text-sm overflow-x-auto" role="tabpanel">
                <pre className="text-muted-foreground">
                  <code>
                    {codeExamples[activeTab].code.split("\n").map((line, i) => (
                      <div key={i} className="leading-relaxed">
                        <span className="text-muted-foreground/40 select-none w-8 inline-block">{i + 1}</span>
                        {/* Fixed example strings from this file, escaped before highlighting. */}
                        <span dangerouslySetInnerHTML={{ __html: highlightSyntax(line) }} />
                      </div>
                    ))}
                  </code>
                </pre>
              </div>

              <div className="border-t border-border p-4 bg-secondary/20">
                <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground mb-2">
                  <span className="state-ok">$</span>
                  <span>{t("salida de ejemplo", "sample output")}</span>
                </div>
                <div className="text-xs font-mono text-muted-foreground/60">{codeExamples[activeTab].output}</div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-4 text-sm">
              <a href="/data/status.json" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-mono">
                {t("Ver status.json", "View status.json")}
              </a>
              <span className="text-border">|</span>
              <a href="/datos/" className="text-muted-foreground hover:text-foreground font-mono">
                {t("Datos abiertos", "Open data")}
              </a>
              <span className="text-border">|</span>
              <a href="/openapi.json" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground font-mono">
                OpenAPI
              </a>
              <span className="text-border">|</span>
              <a href="/dashboard/" className="text-muted-foreground hover:text-foreground font-mono">
                {t("Abrir el dashboard", "Open the dashboard")}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
