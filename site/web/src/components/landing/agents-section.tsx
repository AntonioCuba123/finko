import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { useInView } from "@/lib/use-in-view";

const COMMAND = "claude mcp add --transport http finko https://finko.fyi/mcp";
const MCP_URL = "https://finko.fyi/mcp";

const tools = [
  {
    name: "estado_fuentes",
    question: "¿Qué APIs financieras de Perú están caídas ahora?",
  },
  {
    name: "puedo_usar",
    question: "¿Puedo usar los datos del Banco Mundial en mi producto? ¿Cómo los cito?",
  },
  {
    name: "fuente",
    question: "¿La API de la SMV pide clave? ¿Qué formatos entrega?",
  },
  {
    name: "buscar_series · serie",
    question: "Dame el precio del cobre de los últimos 12 meses, con su fuente.",
  },
];

// One entry per client: how to add a remote MCP server by URL. Keep each snippet minimal.
const clients = [
  {
    id: "claude",
    name: "Claude",
    how: "En claude.ai o Claude Desktop: Configuración → Conectores → Agregar conector personalizado y pega la URL.",
    code: MCP_URL,
  },
  { id: "claude-code", name: "Claude Code", how: "En la terminal:", code: COMMAND },
  {
    id: "chatgpt",
    name: "ChatGPT",
    how: "Configuración → Apps y conectores → activa el modo desarrollador y crea un conector con la URL (según tu plan).",
    code: MCP_URL,
  },
  {
    id: "openai",
    name: "API de OpenAI",
    how: "Responses API, como herramienta MCP remota:",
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
    how: "En ~/.cursor/mcp.json (o .cursor/mcp.json del proyecto):",
    code: `{
  "mcpServers": {
    "finko": { "url": "${MCP_URL}" }
  }
}`,
  },
  {
    id: "vscode",
    name: "VS Code · Copilot",
    how: "En .vscode/mcp.json:",
    code: `{
  "servers": {
    "finko": { "type": "http", "url": "${MCP_URL}" }
  }
}`,
  },
  {
    id: "windsurf",
    name: "Windsurf",
    how: "En ~/.codeium/windsurf/mcp_config.json:",
    code: `{
  "mcpServers": {
    "finko": { "serverUrl": "${MCP_URL}" }
  }
}`,
  },
  { id: "gemini", name: "Gemini CLI", how: "En la terminal:", code: `gemini mcp add --transport http finko ${MCP_URL}` },
  {
    id: "otros",
    name: "Otros",
    how: "Cualquier cliente compatible con MCP por HTTP (Streamable HTTP) usa esta URL, sin clave. Para GPT personalizados, Zapier o Make, usa la API REST de openapi.json.",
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
        aria-label={`Copiar ${label}`}
      >
        {copied ? <Check className="w-4 h-4 state-ok" /> : <Copy className="w-4 h-4" />}
      </button>
    </div>
  );
}

export function AgentsSection() {
  const [sectionRef, isVisible] = useInView<HTMLElement>(0.15);
  const fade = isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8";
  const [activeId, setActiveId] = useState(clients[0].id);
  const active = clients.find((client) => client.id === activeId) ?? clients[0];

  return (
    <section id="agentes" ref={sectionRef} aria-labelledby="agentes-title" className="relative py-32 overflow-hidden border-t border-border">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className={`max-w-3xl mb-14 transition-all duration-700 ${fade}`}>
          <p className="text-sm font-mono text-primary mb-3">// PARA AGENTES DE IA · MCP</p>
          <h2 id="agentes-title" className="text-3xl lg:text-5xl tracking-tight mb-6 text-balance">
            Tu agente de IA también puede preguntarle a finKO.
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            finKO es un servidor MCP público: conéctalo a Claude, ChatGPT, la API de OpenAI, Cursor, VS Code, Windsurf, Gemini u otro agente y podrá saber qué APIs
            financieras funcionan, si su licencia permite tu uso y traer series abiertas. Cada respuesta incluye la cita
            de la fuente original.
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-12 items-start">
          <div className={`transition-all duration-700 delay-100 ${fade}`}>
            <h3 className="font-medium mb-4">Lo que puedes preguntarle</h3>
            <ul className="grid gap-3">
              {tools.map((tool) => (
                <li key={tool.name} className="rounded-xl border border-border bg-card p-5 card-shadow">
                  <p className="text-base mb-2">“{tool.question}”</p>
                  <p className="font-mono text-xs text-muted-foreground">usa: {tool.name}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className={`transition-all duration-700 delay-200 ${fade}`}>
            <h3 className="font-medium mb-4">Cómo conectarlo</h3>
            <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Cliente de IA">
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
              <CopyBox text={active.code} label={`configuración para ${active.name}`} />
            </div>

            <p className="text-sm text-muted-foreground mb-6">
              Gratis, sin clave y de solo lectura (60 consultas por minuto). Las respuestas sobre licencias son un
              resumen operativo, no asesoría legal.
            </p>

            <div className="flex flex-wrap items-center gap-4 text-sm font-mono">
              <a href="/mcp" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                Servidor MCP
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
