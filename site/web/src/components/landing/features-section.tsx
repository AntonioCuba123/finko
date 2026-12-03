import { useEffect, useState } from "react";
import { AsciiCube } from "./ascii-cube";
import { useInView } from "@/lib/use-in-view";
import { motionAllowed } from "@/lib/motion";
import { t } from "@/lib/i18n";

// Animated ASCII icons, one per failure pattern we have recorded.
const asciiAnimations = {
  silence: (frame: number) => {
    const spin = ["◐", "◓", "◑", "◒"][frame % 4];
    const dots = ".".repeat((frame % 4) + 1).padEnd(4, " ");
    return t(`  pides los datos
  ${spin} esperando${dots}
  ┌──────────────┐
  │ sin respuesta│
  └──────────────┘`, `  you ask for data
  ${spin} waiting${dots}
  ┌──────────────┐
  │ no response  │
  └──────────────┘`);
  },
  html: (frame: number) =>
    frame % 4 < 2
      ? t(`  esperabas:
  tipo de cambio 3,75
  ─────────────────
  ✓ todo bien`, `  you expected:
  exchange rate 3.75
  ─────────────────
  ✓ all good`)
      : t(`  llegó:
  "acceso bloqueado"
  ─────────────────
  ✗ tu sistema falla`, `  you got:
  "access blocked"
  ─────────────────
  ✗ your system fails`),
  okay: (frame: number) => {
    const blink = frame % 2 === 0 ? "▮" : " ";
    return t(`  "todo OK" ${blink}
  pero el formato
  cambió sin aviso
  └─ tu sistema
     lee mal`, `  "all OK" ${blink}
  but the format
  changed silently
  └─ your system
     misreads it`);
  },
};

const getFeatures = () => [
  {
    title: t("Deja de responder", "It stops responding"),
    description: t(
      "Como el MEF: no hay mensaje de error, solo silencio. Tu sistema se queda esperando y no sabe qué pasó.",
      "Like the MEF: no error message, just silence. Your system keeps waiting and doesn't know what happened.",
    ),
    animationKey: "silence" as const,
  },
  {
    title: t("Responde otra cosa", "It returns something else"),
    description: t(
      "La API del BID entregaba datos el 10 de noviembre. El 21 de noviembre y el 1 de diciembre respondió con una página de “acceso bloqueado”. Tu sistema esperaba números y recibió un aviso: falla sin entender por qué.",
      "The IDB API returned data on November 10. On November 21 and December 1 it answered with an “access blocked” page. Your system expected numbers and got a notice: it fails without knowing why.",
    ),
    animationKey: "html" as const,
  },
  {
    title: t("Dice “OK”, pero algo cambió", "It says “OK”, but something changed"),
    description: t(
      "El BCRP responde bien, pero etiqueta sus datos con un formato distinto al real, y advierte que puede modificar su portal sin aviso. 11 de los 24 indicadores del catálogo dependen de él.",
      "Peru's central bank (BCRP) responds fine, but labels its data with a format that differs from the real one, and warns it may change its portal without notice. 11 of the 24 indicators in the catalog depend on it.",
    ),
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

function FeatureCard({ feature, index }: { feature: ReturnType<typeof getFeatures>[0]; index: number }) {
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
            <p className="text-sm font-mono text-primary mb-3">{t("// POR QUÉ PASA", "// WHY IT HAPPENS")}</p>
            <h2
              id="por-que-title"
              className={`text-3xl lg:text-5xl tracking-tight mb-6 transition-all duration-700 ${
                isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
              }`}
            >
              <span className="text-balance">{t("Nadie te promete que", "Nobody promises you")}</span>
              <br />
              <span className="text-balance">{t("la API seguirá igual.", "the API will stay the same.")}</span>
            </h2>
            <p
              className={`text-lg text-muted-foreground leading-relaxed max-w-lg transition-all duration-700 delay-100 ${
                isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
              }`}
            >
              {t(
                "Las fuentes públicas cambian por razones propias y rara vez lo anuncian. Tres patrones que registramos:",
                "Public sources change for their own reasons and rarely announce it. Three patterns we have recorded:",
              )}
            </p>
          </div>

          <div className="hidden lg:flex justify-center lg:justify-end" aria-hidden="true">
            <AsciiCube className="w-[480px] h-[420px]" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {getFeatures().map((feature, index) => (
            <FeatureCard key={feature.title} feature={feature} index={index} />
          ))}
        </div>

        <p className="mt-10 text-muted-foreground">
          {t(
            "Que una API “responda” no basta. La única forma de enterarte a tiempo es mirar seguido y guardar lo que viste.",
            "An API that “responds” is not enough. The only way to find out in time is to look often and keep a record of what you saw.",
          )}{" "}
          <a href="#fuentes" className="text-primary hover:underline">{t("Eso hacemos ↓", "That's what we do ↓")}</a>
        </p>
      </div>
    </section>
  );
}
