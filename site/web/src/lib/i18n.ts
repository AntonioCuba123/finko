// Idioma del sitio (es/en). Orden: ?lang= en la URL, la elección guardada y, si no hay,
// el idioma del navegador (español → es; cualquier otro → en). El HTML prerenderizado está en español.
// Cambiar de idioma vuelve a montar la página (LangRoot usa key={lang}), así que t() puede
// leer el idioma actual sin ser un hook.
import { createElement, Fragment, type ReactNode, useSyncExternalStore } from 'react';

export type Lang = 'es' | 'en';
const KEY = 'finko-lang';

function initial(): Lang {
  try {
    const param = new URLSearchParams(location.search).get('lang');
    if (param === 'es' || param === 'en') return param;
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {
    /* sin acceso a localStorage: seguimos con el navegador */
  }
  return (navigator.language || 'es').toLowerCase().startsWith('es') ? 'es' : 'en';
}

// Títulos de pestaña en inglés, por título original en español.
const TITLE_EN: Record<string, string> = {
  'finKO — Estado de APIs financieras abiertas': 'finKO — Status of open financial APIs',
  'Para desarrolladores y agentes de IA — finKO': 'For developers and AI agents — finKO',
  'Aviso de privacidad — finKO': 'Privacy notice — finKO',
  'Página no encontrada — finKO': 'Page not found — finKO',
};
const titleEs = document.title;

function applyDocument(lang: Lang): void {
  document.documentElement.lang = lang;
  document.title = lang === 'en' ? (TITLE_EN[titleEs] ?? titleEs) : titleEs;
}

let current: Lang = initial();
const listeners = new Set<() => void>();
applyDocument(current);

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  applyDocument(lang);
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* sin acceso a localStorage */
  }
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.set('lang', lang);
    history.replaceState(null, '', url);
  }
  listeners.forEach(fn => fn());
}

export function useLang(): Lang {
  return useSyncExternalStore(
    fn => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
  );
}

/** Texto en el idioma actual. */
export function t(es: string, en: string): string {
  return current === 'en' ? en : es;
}

/** Locale para fechas y números. */
export function locale(): string {
  return current === 'en' ? 'en-US' : 'es-PE';
}

/** Vuelve a montar la página al cambiar de idioma. */
export function LangRoot({ children }: { children: ReactNode }) {
  const lang = useLang();
  return createElement(Fragment, { key: lang }, children);
}

// Valores en español que vienen de /data/status.json (catálogo YAML).
const DATA_EN: Record<string, string> = {
  Peru: 'Peru',
  'Pagos en Peru': 'Payments in Peru',
  Internacional: 'International',
  'Banca abierta': 'Open banking',
  Bloqueado: 'Blocked',
  'No verificado': 'Not verified',
  Parcial: 'Partial',
  'Solo comercial': 'Commercial only',
  'Solo normativo': 'Regulatory only',
  Verificado: 'Verified',
  Certificado: 'Certificate',
  Convenio: 'Agreement',
  Cuenta: 'Account',
  'Sin clave': 'No key',
  NE: 'N/A',
  'Permitido con cita': 'Allowed with attribution',
  'Permitido con condiciones': 'Allowed with conditions',
  Restringido: 'Restricted',
  'Varia por conjunto': 'Varies by dataset',
  'Con cita': 'With attribution',
  Condicional: 'Conditional',
  No: 'No',
  Varia: 'Varies',
};

/** Traduce un valor corto del catálogo; si no lo conoce, lo deja como está. */
export function td(value?: string | null): string {
  if (!value) return value ?? '';
  return current === 'en' ? (DATA_EN[value] ?? value) : value;
}
