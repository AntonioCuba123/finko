import { useEffect, useState } from "react";
import { AsciiCube } from "./ascii-cube";
import { useInView } from "@/lib/use-in-view";
import { motionAllowed } from "@/lib/motion";

// Animated ASCII icons, one per failure pattern we have recorded.
const asciiAnimations = {
  silence: (frame: number) => {
    const spin = ["◐", "◓", "◑", "◒"][frame % 4];
    const dots = ".".repeat((frame % 4) + 1).padEnd(4, " ");
    return `  GET /api/deuda
  ${spin} esperando${dots}
  ┌──────────────┐
  │ sin respuesta│
  └──────────────┘`;
  },
  html: (frame: number) => {
    const json = `  esperabas:
  { "valor": 101.2 }`;
    const html = `  llegó:
  <html>403 bloqueo`;
    return frame % 4 < 2
      ? `${json}
  ─────────────────
  ✓ parser OK`
      : `${html}
  ─────────────────
  ✗ parser falla`;
  },
  okay: (frame: number) => {
    const blink = frame % 2 === 0 ? "▮" : " ";
    return `  HTTP 200 OK ${blink}
  Content-Type:
    text/html
  cuerpo: JSON
  └─ no es lo que dice`;
  },
};

const features = [
  {
    title: "Deja de responder",
    description:
      "Como el MEF: sin código de error, solo silencio. Tu cliente HTTP espera hasta el timeout y no sabe qué pasó.",
    animationKey: "silence" as const,
  },
  {
    title: "Esperabas JSON, llega HTML",
    description:
      "La API del BID respondía JSON con HTTP 200 el 10 de noviembre. El 21 de noviembre y el 1 de diciembre, nuestros chequeos recibieron un 403 con una página de bloqueo de Cloudflare: un parser que esperaba JSON recibe HTML. El bloqueo puede depender de la IP o del cliente que consulta; no sabemos si afecta a todos.",
    animationKey: "html" as const,
  },
  {
    title: "Un “OK” que engaña",
    description:
      "El BCRP entrega JSON con Content-Type: text/html. Responde bien, pero no como dice. 11 de los 24 indicadores del catálogo dependen del BCRP, que además advierte que puede modificar su portal sin aviso.",
    animationKey: "okay" as const,
  },
];

function AnimatedAscii({ animationKey }: { animationKey: keyof typeof asciiAnimations }) {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (!motionAllowed()) return;
    const interval = setInterval(() => setFrame((f) => f + 1), 400);
    return () => clearInterval(interval);
  }, []);

  return (
    <pre className="font-mono text-xs text-primary leading-tight whitespace-pre" aria-hidden="true">
      {asciiAnimations[animationKey](frame)}
    </pre>
  );
}

function FeatureCard({ feature, index }: { feature: (typeof features)[0]; index: number }) {
  const [cardRef, isVisible] = useInView<HTMLElement>(0.2);

  return (
    <article
      ref={cardRef}
      className={`group relative rounded-xl p-8 card-shadow border border-border/60 transition-all duration-700 hover:border-primary/50 ${
        isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
      }`}
      style={{ transitionDelay: `${index * 100}ms` }}
    >
      <div className="mb-6 h-24 flex items-center">
        <AnimatedAscii animationKey={feature.animationKey} />
      </div>
      <h3 className="text-lg mb-2">{feature.title}</h3>
      <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
    </article>
  );
}

export function FeaturesSection() {
  const [sectionRef, isVisible] = useInView<HTMLElement>();

  return (
    <section id="por-que" ref={sectionRef} aria-labelledby="por-que-title" className="relative py-32 overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-16 items-center mb-20">
          <div>
            <p className="text-sm font-mono text-primary mb-3">// POR QUÉ PASA</p>
            <h2
              id="por-que-title"
              className={`text-3xl lg:text-5xl tracking-tight mb-6 transition-all duration-700 ${
                isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
              }`}
            >
              <span className="text-balance">Nadie te promete que</span>
              <br />
              <span className="text-balance">la API seguirá igual.</span>
            </h2>
            <p
              className={`text-lg text-muted-foreground leading-relaxed max-w-lg transition-all duration-700 delay-100 ${
                isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
              }`}
            >
              Las fuentes públicas cambian por razones propias y rara vez lo anuncian. Tres patrones que
              registramos:
            </p>
          </div>

          <div className="hidden lg:flex justify-center lg:justify-end" aria-hidden="true">
            <AsciiCube className="w-[480px] h-[420px]" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {features.map((feature, index) => (
            <FeatureCard key={feature.title} feature={feature} index={index} />
          ))}
        </div>

        <p className="mt-10 text-muted-foreground">
          Un HTTP 200 no basta. La única forma de enterarte a tiempo es mirar seguido y guardar lo que viste.{" "}
          <a href="#fuentes" className="text-primary font-mono hover:underline">Eso hacemos ↓</a>
        </p>
      </div>
    </section>
  );
}
