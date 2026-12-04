import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./globals.css";
import { Navigation } from "@/components/landing/navigation";
import { HeroSection } from "@/components/landing/hero-section";
import { StaleBanner } from "@/components/landing/stale-banner";
import { CaseSection } from "@/components/landing/case-section";
import { ReportSection } from "@/components/landing/report-section";
import { FeaturesSection } from "@/components/landing/features-section";
import { MetricsSection } from "@/components/landing/metrics-section";
import { SourcesSection } from "@/components/landing/sources-section";
import { LicensesSection } from "@/components/landing/licenses-section";
import { DevTeaser } from "@/components/landing/dev-teaser";
import { CtaSection } from "@/components/landing/cta-section";
import { FooterSection } from "@/components/landing/footer-section";
import { LangRoot } from "@/lib/i18n";

// Old links (LinkedIn, MCP registry) point to /#agentes, /#metodologia or /#datos: those now live on /desarrolladores.
const MOVED = new Set(["#agentes", "#metodologia", "#datos"]);
const goIfMoved = () => {
  if (MOVED.has(location.hash)) location.replace(`/desarrolladores${location.hash}`);
};
goIfMoved();
window.addEventListener("hashchange", goIfMoved);

function Home() {
  return (
    <>
      <Navigation />
      <main className="relative min-h-screen overflow-x-clip">
        <StaleBanner />
        <HeroSection />
        <CaseSection />
        <ReportSection />
        <FeaturesSection />
        <MetricsSection />
        <SourcesSection />
        <LicensesSection />
        <DevTeaser />
        <CtaSection />
      </main>
      <FooterSection />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LangRoot>
      <Home />
    </LangRoot>
  </StrictMode>,
);
