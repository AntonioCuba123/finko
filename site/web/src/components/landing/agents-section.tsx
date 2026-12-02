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

const clients = [
  { name: "Claude Code", how: "Un comando en la terminal (abajo)." },
  { name: "Claude, ChatGPT, Cursor y otros", how: "Agrega un conector MCP remoto con la URL de finKO. No necesita clave." },
  { name: "GPT personalizados, Zapier, Make", how: "Usa la API REST descrita en openapi.json." },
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
    <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 font-mono text-xs sm:text-sm">
      <code className="flex-1 overflow-x-auto whitespace-nowrap">{text}</code>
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

  return (
    <section id="agentes" ref={sectionRef} aria-labelledby="agentes-title" className="relative py-32 overflow-hidden border-t border-border">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className={`max-w-3xl mb-14 transition-all duration-700 ${fade}`}>
          <p className="text-sm font-mono text-primary mb-3">// PARA AGENTES DE IA · MCP</p>
          <h2 id="agentes-title" className="text-3xl lg:text-5xl tracking-tight mb-6 text-balance">
            Tu agente de IA también puede preguntarle a finKO.
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            finKO es un servidor MCP público: conéctalo a Claude, ChatGPT, Cursor u otro agente y podrá saber qué APIs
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
            <ul className="grid gap-4 mb-8">
              {clients.map((client) => (
                <li key={client.name} className="flex gap-4">
                  <div className="w-1 bg-primary/30 rounded-full shrink-0" />
                  <div>
                    <p className="font-medium">{client.name}</p>
                    <p className="text-sm text-muted-foreground">{client.how}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="grid gap-3 mb-8">
              <p className="text-xs font-mono text-muted-foreground">URL del servidor MCP</p>
              <CopyBox text={MCP_URL} label="URL del servidor MCP" />
              <p className="text-xs font-mono text-muted-foreground mt-2">Claude Code</p>
              <CopyBox text={COMMAND} label="comando de Claude Code" />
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
