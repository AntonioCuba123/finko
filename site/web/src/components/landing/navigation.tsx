import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { getLang, setLang, t } from "@/lib/i18n";

// On the home page the anchors scroll; on other pages they go back to the home page.
const navLinks = () => [
  { name: t("El caso", "The case"), href: "/#caso" },
  { name: t("Fuentes", "Sources"), href: "/#fuentes" },
  { name: t("Licencias", "Licenses"), href: "/#licencias" },
  { name: t("Desarrolladores e IA", "Developers & AI"), href: "/desarrolladores" },
  { name: "Dashboard", href: "/dashboard/" },
];

/** ES | EN switch: the current language is highlighted and not clickable. */
export function LangToggle({ className = "" }: { className?: string }) {
  const lang = getLang();
  const item = (code: "es" | "en", label: string, name: string) =>
    lang === code ? (
      <span aria-current="true" className="px-2 py-1 rounded-md bg-secondary text-foreground">{label}</span>
    ) : (
      <button type="button" lang={code} onClick={() => setLang(code)} aria-label={name} className="px-2 py-1 rounded-md text-muted-foreground hover:text-foreground transition-colors">
        {label}
      </button>
    );
  return (
    <div role="group" aria-label={t("Idioma", "Language")} className={`flex items-center gap-1 font-mono text-xs ${className}`}>
      {item("es", "ES", "Ver en español")}
      {item("en", "EN", "View in English")}
    </div>
  );
}

export function Navigation() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        isScrolled || isMobileMenuOpen
          ? "bg-background/95 backdrop-blur-xl border-b border-border/50"
          : "bg-transparent"
      }`}
    >
      <nav className="max-w-7xl mx-auto px-6 lg:px-8" aria-label={t("Principal", "Main")}>
        <div className="flex items-center justify-between h-20">
          <a href="/" className="flex items-center text-foreground" aria-label={t("finKO, inicio", "finKO, home")}>
            <Logo className="h-7 w-auto" />
          </a>

          <div className="hidden md:flex items-center gap-1">
            {navLinks().map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors duration-200 rounded-lg hover:bg-secondary/50"
              >
                {link.name}
              </a>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-3">
            <LangToggle />
            <Button asChild size="sm" className="bg-foreground hover:bg-foreground/90 text-background">
              <a href="/#alertas">{t("Recibir avisos", "Get alerts")}</a>
            </Button>
          </div>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden p-2 rounded-lg hover:bg-secondary/50 transition-colors"
            aria-label={isMobileMenuOpen ? t("Cerrar menú", "Close menu") : t("Abrir menú", "Open menu")}
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        <div
          className={`md:hidden overflow-hidden transition-all duration-300 ${
            isMobileMenuOpen ? "max-h-[500px] pb-6" : "max-h-0"
          }`}
        >
          <div className="flex flex-col gap-2 pt-4 border-t border-border/50">
            {navLinks().map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setIsMobileMenuOpen(false)}
                className="px-4 py-3 text-muted-foreground hover:text-foreground hover:bg-secondary/50 rounded-lg transition-colors"
              >
                {link.name}
              </a>
            ))}
            <div className="flex flex-col gap-2 pt-4 mt-2 border-t border-border/50">
              <LangToggle className="px-2 pb-2" />
              <Button asChild className="bg-primary hover:bg-primary/90 text-primary-foreground">
                <a href="/#alertas" onClick={() => setIsMobileMenuOpen(false)}>{t("Recibir avisos", "Get alerts")}</a>
              </Button>
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
