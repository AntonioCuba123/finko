import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./globals.css";
import { Navigation } from "@/components/landing/navigation";
import { AsciiWave } from "@/components/landing/ascii-wave";
import { Button } from "@/components/ui/button";

function NotFound() {
  return (
    <>
      <Navigation />
      <main className="relative min-h-screen flex items-center overflow-hidden pt-20">
        <div className="absolute inset-0 grid-pattern opacity-50" />
        <div className="absolute inset-0 opacity-20 pointer-events-none" aria-hidden="true">
          <AsciiWave className="w-full h-full" />
        </div>
        <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <p className="font-mono text-sm text-primary mb-6">// HTTP 404</p>
          <h1 className="text-5xl md:text-7xl tracking-tight mb-8">Esta página no existe.</h1>
          <p className="text-lg text-muted-foreground mb-10">
            A diferencia de las APIs que vigilamos, aquí sí te avisamos.
          </p>
          <Button asChild size="lg" className="bg-foreground hover:bg-foreground/90 text-background h-11 px-6">
            <a href="/">Volver al inicio</a>
          </Button>
        </div>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <NotFound />
  </StrictMode>,
);
