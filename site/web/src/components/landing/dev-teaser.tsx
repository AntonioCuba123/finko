import { ArrowRight } from "lucide-react";
import { t } from "@/lib/i18n";

// Short pointer from the home page to /desarrolladores, where the technical detail lives.
const getItems = () => [
  { title: t("Datos abiertos", "Open data"), text: t("Las series con licencia que lo permite, listas para Excel, Python o R.", "Series whose license allows it, ready for Excel, Python or R."), href: "/desarrolladores#datos" },
  { title: t("Tu asistente de IA", "Your AI assistant"), text: t("Conecta finKO a Claude, ChatGPT, Cursor y otros para preguntarle qué fuente funciona.", "Connect finKO to Claude, ChatGPT, Cursor and others and ask it which source works."), href: "/desarrolladores#agentes" },
  { title: t("Cómo lo medimos", "How we measure"), text: t("Qué revisamos en cada fuente, cada cuánto y qué evidencia guardamos.", "What we check in each source, how often and what evidence we keep."), href: "/desarrolladores#metodologia" },
];

export function DevTeaser() {
  return (
    <section aria-labelledby="dev-teaser-title" className="relative py-24 border-t border-border">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <p className="text-sm font-mono text-primary mb-3">{t("// PARA EQUIPOS TÉCNICOS", "// FOR TECHNICAL TEAMS")}</p>
        <h2 id="dev-teaser-title" className="text-3xl lg:text-4xl tracking-tight mb-10 text-balance">
          {t("¿Lo quieres en tu código o en tu asistente de IA?", "Want it in your code or your AI assistant?")}
        </h2>
        <div className="grid md:grid-cols-3 gap-6">
          {getItems().map((item) => (
            <a
              key={item.title}
              href={item.href}
              className="group rounded-xl p-6 border border-border/60 card-shadow hover:border-primary/50 transition-colors"
            >
              <h3 className="text-lg mb-2 flex items-center gap-2">
                {item.title}
                <ArrowRight className="w-4 h-4 text-primary transition-transform group-hover:translate-x-0.5" />
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{item.text}</p>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
