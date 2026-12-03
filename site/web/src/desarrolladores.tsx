import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./globals.css";
import { Navigation } from "@/components/landing/navigation";
import { SecuritySection } from "@/components/landing/security-section";
import { DevelopersSection } from "@/components/landing/developers-section";
import { AgentsSection } from "@/components/landing/agents-section";
import { FooterSection } from "@/components/landing/footer-section";
import { LangRoot, t } from "@/lib/i18n";

// Technical detail moved off the home page: open data, REST/MCP and methodology.
function Developers() {
  return (
    <>
      <Navigation />
      <main className="relative min-h-screen overflow-x-clip">
        <header className="relative pt-40 pb-8">
          <div className="absolute inset-0 grid-pattern opacity-40 pointer-events-none" />
          <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
            <p className="text-sm font-mono text-primary mb-3">{t("// PARA DESARROLLADORES Y AGENTES DE IA", "// FOR DEVELOPERS AND AI AGENTS")}</p>
            <h1 className="text-4xl lg:text-6xl tracking-tight mb-6 text-balance">{t("finKO en tu código y en tu asistente", "finKO in your code and your assistant")}</h1>
            <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed">
              {t(
                "Datos abiertos, una API sin clave, un servidor MCP para agentes de IA y el detalle de cómo revisamos cada fuente.",
                "Open data, a keyless API, an MCP server for AI agents and the details of how we check each source.",
              )}
            </p>
            <nav className="mt-8 flex flex-wrap gap-3 font-mono text-sm" aria-label={t("En esta página", "On this page")}>
              <a href="#datos" className="px-3 py-1.5 rounded-full border border-border hover:border-primary/50">{t("Datos y API", "Data and API")}</a>
              <a href="#agentes" className="px-3 py-1.5 rounded-full border border-border hover:border-primary/50">{t("Agentes de IA (MCP)", "AI agents (MCP)")}</a>
              <a href="#metodologia" className="px-3 py-1.5 rounded-full border border-border hover:border-primary/50">{t("Metodología", "Methodology")}</a>
            </nav>
          </div>
        </header>
        <DevelopersSection />
        <AgentsSection />
        <SecuritySection />
      </main>
      <FooterSection />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LangRoot>
      <Developers />
    </LangRoot>
  </StrictMode>,
);
