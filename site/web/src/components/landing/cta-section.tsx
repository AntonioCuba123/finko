import { useState, type FormEvent } from "react";
import { AsciiCube } from "./ascii-cube";
import { useInView } from "@/lib/use-in-view";

type FormState = { kind: "idle" | "sending" | "ok" | "error"; message: string };

const SEGMENTS = [
  { value: "fintech", label: "Fintech o producto" },
  { value: "consultora", label: "Consultora o análisis" },
  { value: "otro", label: "Otro" },
];

const field =
  "w-full rounded-lg border border-background/20 bg-background/5 px-4 py-3 text-background placeholder:text-background/40 outline-none focus:border-primary focus:ring-2 focus:ring-primary/40";

export function CtaSection() {
  const [sectionRef, isVisible] = useInView<HTMLElement>(0.2);
  const [state, setState] = useState<FormState>({ kind: "idle", message: "" });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim();
    const emailInput = form.elements.namedItem("email") as HTMLInputElement;

    if (!email || !emailInput.checkValidity()) return setState({ kind: "error", message: "Ingresa un correo válido." });
    if (!data.get("segment")) return setState({ kind: "error", message: "Elige a qué te dedicas." });
    if (!data.get("consent")) return setState({ kind: "error", message: "Necesitamos tu consentimiento para escribirte." });

    setState({ kind: "sending", message: "Enviando…" });
    try {
      const response = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          segment: data.get("segment"),
          interest: String(data.get("interest") || "").trim(),
          consent: true,
          website: String(data.get("website") || ""),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudo registrar tu correo.");
      form.reset();
      setState({ kind: "ok", message: "Listo. Te avisaremos cuando una fuente cambie." });
    } catch (error) {
      setState({ kind: "error", message: error instanceof Error ? error.message : "No se pudo registrar tu correo." });
    }
  }

  return (
    <section id="alertas" ref={sectionRef} aria-labelledby="alertas-title" className="relative py-32 overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div
          className={`relative rounded-2xl overflow-hidden transition-all duration-1000 ${
            isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
          }`}
        >
          <div className="absolute inset-0 bg-foreground" />
          <div className="absolute inset-0 grid-pattern opacity-10" />
          <div className="absolute right-0 top-1/2 -translate-y-1/2 overflow-hidden opacity-25 pointer-events-none" aria-hidden="true">
            <AsciiCube className="w-[600px] h-[500px]" />
          </div>

          <div className="relative z-10 px-8 lg:px-16 py-16">
            <div className="grid lg:grid-cols-2 gap-12 items-start">
              <div className="max-w-xl">
                <h2 id="alertas-title" className="text-3xl lg:text-5xl tracking-tight mb-6 text-background text-balance">
                  Que el próximo timeout no lo descubra tu usuario.
                </h2>
                <p className="text-lg text-background/70 mb-8 leading-relaxed">
                  Te escribimos cuando una fuente deja de responder o vuelve, una vez confirmado el cambio en dos
                  chequeos seguidos. Cada aviso trae un enlace para darte de baja.
                </p>
                <p className="text-sm text-background/50 font-mono">Piloto · puedes darte de baja cuando quieras</p>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-5 rounded-xl bg-background/5 border border-background/15 p-6 lg:p-8">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-background mb-2">
                    Correo de trabajo
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    placeholder="nombre@empresa.com"
                    className={field}
                  />
                </div>

                <fieldset>
                  <legend className="block text-sm font-medium text-background mb-2">¿A qué te dedicas?</legend>
                  <div className="flex flex-wrap gap-2">
                    {SEGMENTS.map((segment) => (
                      <label key={segment.value} className="cursor-pointer">
                        <input type="radio" name="segment" value={segment.value} required className="peer sr-only" />
                        <span className="inline-block px-4 py-2 rounded-lg border border-background/20 text-sm text-background/80 peer-checked:bg-background peer-checked:text-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-primary transition-colors">
                          {segment.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="interest" className="block text-sm font-medium text-background mb-2">
                    ¿Qué fuentes o datos usa tu producto? <span className="text-background/50 font-normal">(opcional)</span>
                  </label>
                  <textarea
                    id="interest"
                    name="interest"
                    rows={3}
                    maxLength={500}
                    placeholder="Por ejemplo: deuda pública del MEF, tipo de cambio BCRP"
                    className={field}
                  />
                </div>

                {/* Honeypot: people never see it; bots fill it. */}
                <div className="absolute -left-[9999px] w-px h-px overflow-hidden" aria-hidden="true">
                  <label htmlFor="website">No completar</label>
                  <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
                </div>

                <label className="flex gap-3 text-sm text-background/70 leading-relaxed">
                  <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 shrink-0 accent-[#315EFB]" />
                  <span>
                    Acepto que finKO use mi correo y lo que cuento aquí solo para enviarme avisos sobre estas fuentes y
                    preguntarme por mi caso de uso, según el{" "}
                    <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="underline text-background">aviso de privacidad (se abre en otra pestaña)</a>. Puedo darme de
                    baja cuando quiera con el enlace de cualquier aviso.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={state.kind === "sending"}
                  className="w-full h-12 rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90 disabled:opacity-60 transition-colors"
                >
                  Quiero recibir avisos
                </button>

                <p
                  role="status"
                  aria-live="polite"
                  className={`min-h-5 text-sm ${state.kind === "error" ? "state-fail" : state.kind === "ok" ? "text-primary" : "text-background/60"}`}
                >
                  {state.message}
                </p>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
