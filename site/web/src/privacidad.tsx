import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./globals.css";
import { Navigation } from "@/components/landing/navigation";
import { FooterSection } from "@/components/landing/footer-section";
// Texto legal propio (no datos de terceros), escrito y revisado en este repositorio.
import privacyHtml from "./content/privacidad.html?raw";

function Privacy() {
  return (
    <>
      <Navigation />
      <main className="relative pt-40 pb-32">
        <div className="absolute inset-0 grid-pattern opacity-40 pointer-events-none" />
        <article className="relative z-10 max-w-3xl mx-auto px-6 lg:px-8">
          <p className="text-sm font-mono text-primary mb-3">// LEY N.º 29733, LEY DE PROTECCIÓN DE DATOS PERSONALES</p>
          <h1 className="text-4xl lg:text-6xl tracking-tight mb-10">Aviso de privacidad</h1>
          <div className="legal" dangerouslySetInnerHTML={{ __html: privacyHtml }} />
        </article>
      </main>
      <FooterSection />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Privacy />
  </StrictMode>,
);
