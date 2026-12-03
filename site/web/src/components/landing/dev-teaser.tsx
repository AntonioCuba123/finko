import { ArrowRight } from "lucide-react";

// Short pointer from the home page to /desarrolladores, where the technical detail lives.
const items = [
  { title: "Datos abiertos", text: "Las series con licencia que lo permite, listas para Excel, Python o R.", href: "/desarrolladores#datos" },
  { title: "Tu asistente de IA", text: "Conecta finKO a Claude, ChatGPT, Cursor y otros para preguntarle qué fuente funciona.", href: "/desarrolladores#agentes" },
  { title: "Cómo lo medimos", text: "Qué revisamos en cada fuente, cada cuánto y qué evidencia guardamos.", href: "/desarrolladores#metodologia" },
];

export function DevTeaser() {
  return (
    <section aria-labelledby="dev-teaser-title" className="relative py-24 border-t border-border">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <p className="text-sm font-mono text-primary mb-3">// PARA EQUIPOS TÉCNICOS</p>
        <h2 id="dev-teaser-title" className="text-3xl lg:text-4xl tracking-tight mb-10 text-balance">
          ¿Lo quieres en tu código o en tu asistente de IA?
        </h2>
        <div className="grid md:grid-cols-3 gap-6">
          {items.map((item) => (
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
