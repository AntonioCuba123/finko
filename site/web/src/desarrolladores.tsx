import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./globals.css";
import { Navigation } from "@/components/landing/navigation";
import { SecuritySection } from "@/components/landing/security-section";
import { DevelopersSection } from "@/components/landing/developers-section";
import { AgentsSection } from "@/components/landing/agents-section";
import { FooterSection } from "@/components/landing/footer-section";

// Technical detail moved off the home page: open data, REST/MCP and methodology.
function Developers() {
  return (
    <>
      <Navigation />
      <main className="relative min-h-screen overflow-x-clip">
        <header className="relative pt-40 pb-8">
          <div className="absolute inset-0 grid-pattern opacity-40 pointer-events-none" />
          <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8">
            <p className="text-sm font-mono text-primary mb-3">// PARA DESARROLLADORES Y AGENTES DE IA</p>
            <h1 className="text-4xl lg:text-6xl tracking-tight mb-6 text-balance">finKO en tu código y en tu asistente</h1>
            <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed">
              Datos abiertos, una API sin clave, un servidor MCP para agentes de IA y el detalle de cómo revisamos cada
              fuente.
            </p>
            <nav className="mt-8 flex flex-wrap gap-3 font-mono text-sm" aria-label="En esta página">
              <a href="#datos" className="px-3 py-1.5 rounded-full border border-border hover:border-primary/50">Datos y API</a>
              <a href="#agentes" className="px-3 py-1.5 rounded-full border border-border hover:border-primary/50">Agentes de IA (MCP)</a>
              <a href="#metodologia" className="px-3 py-1.5 rounded-full border border-border hover:border-primary/50">Metodología</a>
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
    <Developers />
  </StrictMode>,
);
