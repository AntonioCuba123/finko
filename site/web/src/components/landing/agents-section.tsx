import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { useInView } from "@/lib/use-in-view";
import { t } from "@/lib/i18n";

const COMMAND = "claude mcp add --transport http finko https://finko.fyi/mcp";
const MCP_URL = "https://finko.fyi/mcp";

const getTools = () => [
  {
    name: "estado_fuentes",
    question: t("¿Qué APIs financieras de Perú están caídas ahora?", "Which Peruvian financial APIs are down right now?"),
  },
  {
    name: "puedo_usar",
    question: t("¿Puedo usar los datos del Banco Mundial en mi producto? ¿Cómo los cito?", "Can I use World Bank data in my product? How do I cite it?"),
  },
  {
    name: "fuente",
    question: t("¿La API de la SMV pide clave? ¿Qué formatos entrega?", "Does the SMV API require a key? What formats does it return?"),
  },
  {
    name: "panorama_economico",
    question: t("¿Cómo está la economía peruana hoy? Dame los datos con su fuente.", "How is Peru's economy doing today? Give me the data with sources."),
  },
  {
    name: "buscar_series · serie",
    question: t("Dame el precio del cobre de los últimos 12 meses, con su fuente.", "Give me the copper price for the last 12 months, with its source."),
  },
];

// One entry per client: how to add a remote MCP server by URL. Keep each snippet minimal.
const getClients = () => [
  {
    id: "claude",
    name: "Claude",
    how: t("En claude.ai o Claude Desktop: Configuración → Conectores → Agregar conector personalizado y pega la URL.", "In claude.ai or Claude Desktop: Settings → Connectors → Add custom connector and paste the URL."),
    code: MCP_URL,
  },
  { id: "claude-code", name: "Claude Code", how: t("En la terminal:", "In the terminal:"), code: COMMAND },
  {
    id: "chatgpt",
    name: "ChatGPT",
    how: t("Configuración → Apps y conectores → activa el modo desarrollador y crea un conector con la URL (según tu plan).", "Settings → Apps & Connectors → turn on developer mode and create a connector with the URL (depending on your plan)."),
    code: MCP_URL,
  },
  {
    id: "openai",
    name: t("API de OpenAI", "OpenAI API"),
    how: t("Responses API, como herramienta MCP remota:", "Responses API, as a remote MCP tool:"),
    code: `tools=[{
  "type": "mcp",
  "server_label": "finko",
  "server_url": "${MCP_URL}",
  "require_approval": "never"
}]`,
  },
  {
    id: "cursor",
    name: "Cursor",
    how: t("En ~/.cursor/mcp.json (o .cursor/mcp.json del proyecto):", "In ~/.cursor/mcp.json (or the project's .cursor/mcp.json):"),
    code: `{
  "mcpServers": {
    "finko": { "url": "${MCP_URL}" }
  }
}`,
  },
  {
    id: "vscode",
    name: "VS Code · Copilot",
    how: t("En .vscode/mcp.json:", "In .vscode/mcp.json:"),
    code: `{
  "servers": {
    "finko": { "type": "http", "url": "${MCP_URL}" }
  }
}`,
  },
  {
    id: "windsurf",
    name: "Windsurf",
    how: t("En ~/.codeium/windsurf/mcp_config.json:", "In ~/.codeium/windsurf/mcp_config.json:"),
    code: `{
  "mcpServers": {
    "finko": { "serverUrl": "${MCP_URL}" }
  }
}`,
  },
  { id: "gemini", name: "Gemini CLI", how: t("En la terminal:", "In the terminal:"), code: `gemini mcp add --transport http finko ${MCP_URL}` },
  {
    id: "otros",
    name: t("Otros", "Others"),
    how: t("Cualquier cliente compatible con MCP por HTTP (Streamable HTTP) usa esta URL, sin clave. Para GPT personalizados, Zapier o Make, usa la API REST de openapi.json.", "Any MCP client over HTTP (Streamable HTTP) uses this URL, no key needed. For custom GPTs, Zapier or Make, use the REST API in openapi.json."),
    code: MCP_URL,
  },
];

function CopyBox({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the text is still selectable.
    }
  };
  return (
    <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 font-mono text-xs sm:text-sm">
      <pre className="flex-1 overflow-x-auto whitespace-pre"><code>{text}</code></pre>
      <button
        type="button"
        onClick={copy}
        className="p-1 text-muted-foreground hover:text-foreground transition-colors shrink-0"
        aria-label={`${t("Copiar", "Copy")} ${label}`}
      >
        {copied ? <Check className="w-4 h-4 state-ok" /> : <Copy className="w-4 h-4" />}
      </button>
    </div>
  );
}

export function AgentsSection() {
  const [sectionRef, isVisible] = useInView<HTMLElement>(0.15);
  const fade = isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8";
  const clients = getClients();
  const [activeId, setActiveId] = useState(clients[0].id);
  const active = clients.find((client) => client.id === activeId) ?? clients[0];

  return (
    <section id="agentes" ref={sectionRef} aria-labelledby="agentes-title" className="relative py-32 overflow-hidden border-t border-border">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className={`max-w-3xl mb-14 transition-all duration-700 ${fade}`}>
          <p className="text-sm font-mono text-primary mb-3">{t("// PARA AGENTES DE IA · MCP", "// FOR AI AGENTS · MCP")}</p>
          <h2 id="agentes-title" className="text-3xl lg:text-5xl tracking-tight mb-6 text-balance">
            {t("Tu agente de IA también puede preguntarle a finKO.", "Your AI agent can ask finKO too.")}
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            {t(
              "finKO es un servidor MCP público: conéctalo a Claude, ChatGPT, la API de OpenAI, Cursor, VS Code, Windsurf, Gemini u otro agente y podrá saber qué APIs financieras funcionan, si su licencia permite tu uso y traer series abiertas. Cada respuesta incluye la cita de la fuente original.",
              "finKO is a public MCP server: connect it to Claude, ChatGPT, the OpenAI API, Cursor, VS Code, Windsurf, Gemini or another agent, and it can tell which financial APIs work, whether their license allows your use, and fetch open series. Every answer includes the original source citation. Tool answers are in Spanish.",
            )}
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-12 items-start">
          <div className={`transition-all duration-700 delay-100 ${fade}`}>
            <h3 className="font-medium mb-4">{t("Lo que puedes preguntarle", "What you can ask it")}</h3>
            <ul className="grid gap-3">
              {getTools().map((tool) => (
                <li key={tool.name} className="rounded-xl border border-border bg-card p-5 card-shadow">
                  <p className="text-base mb-2">“{tool.question}”</p>
                  <p className="font-mono text-xs text-muted-foreground">{t("usa", "uses")}: {tool.name}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className={`transition-all duration-700 delay-200 ${fade}`}>
            <h3 className="font-medium mb-4">{t("Cómo conectarlo", "How to connect it")}</h3>
            <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label={t("Cliente de IA", "AI client")}>
              {clients.map((client) => (
                <button
                  key={client.id}
                  type="button"
                  role="tab"
                  aria-selected={client.id === active.id}
                  onClick={() => setActiveId(client.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-mono border transition-colors ${
                    client.id === active.id
                      ? "bg-foreground text-background border-foreground"
                      : "border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                  }`}
                >
                  {client.name}
                </button>
              ))}
            </div>
            <div role="tabpanel" className="grid gap-3 mb-8">
              <p className="text-sm text-muted-foreground">{active.how}</p>
              <CopyBox text={active.code} label={t(`configuración para ${active.name}`, `${active.name} configuration`)} />
            </div>

            <p className="text-sm text-muted-foreground mb-6">
              {t(
                "Gratis, sin clave y de solo lectura (60 consultas por minuto). Las respuestas sobre licencias son un resumen operativo, no asesoría legal.",
                "Free, keyless and read-only (60 requests per minute). License answers are an operational summary, not legal advice.",
              )}
            </p>

            <div className="flex flex-wrap items-center gap-4 text-sm font-mono">
              <a href="/mcp" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                {t("Servidor MCP", "MCP server")}
              </a>
              <span className="text-border">|</span>
              <a href="/openapi.json" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground">
                OpenAPI
              </a>
              <span className="text-border">|</span>
              <a href="/llms.txt" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground">
                llms.txt
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
