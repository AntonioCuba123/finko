import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./globals.css";
import { Navigation } from "@/components/landing/navigation";
import { HeroSection } from "@/components/landing/hero-section";
import { StaleBanner } from "@/components/landing/stale-banner";
import { CaseSection } from "@/components/landing/case-section";
import { FeaturesSection } from "@/components/landing/features-section";
import { MetricsSection } from "@/components/landing/metrics-section";
import { SourcesSection } from "@/components/landing/sources-section";
import { LicensesSection } from "@/components/landing/licenses-section";
import { SecuritySection } from "@/components/landing/security-section";
import { DevelopersSection } from "@/components/landing/developers-section";
import { AgentsSection } from "@/components/landing/agents-section";
import { CtaSection } from "@/components/landing/cta-section";
import { FooterSection } from "@/components/landing/footer-section";

function Home() {
  return (
    <>
      <Navigation />
      <main className="relative min-h-screen overflow-x-hidden">
        <StaleBanner />
        <HeroSection />
        <CaseSection />
        <FeaturesSection />
        <MetricsSection />
        <SourcesSection />
        <LicensesSection />
        <SecuritySection />
        <DevelopersSection />
        <AgentsSection />
        <CtaSection />
      </main>
      <FooterSection />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Home />
  </StrictMode>,
);
