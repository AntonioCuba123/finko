// Idioma del dashboard (es/en). Comparte la elección con el sitio (misma clave en localStorage):
// ?lang= en la URL, la elección guardada o el idioma del navegador.
// Cambiar de idioma vuelve a montar la app (App usa key={lang}), así que t() no necesita ser un hook.
import { useSyncExternalStore } from 'react';

export type Lang = 'es' | 'en';
const KEY = 'finko-lang';

function initial(): Lang {
  try {
    const param = new URLSearchParams(location.search).get('lang');
    if (param === 'es' || param === 'en') return param;
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {
    /* sin acceso a localStorage */
  }
  return (navigator.language || 'es').toLowerCase().startsWith('es') ? 'es' : 'en';
}

const TITLE = { es: 'Dashboard de indicadores — finKO', en: 'Indicators dashboard — finKO' };

let current: Lang = initial();
const listeners = new Set<() => void>();

function applyDocument(lang: Lang): void {
  document.documentElement.lang = lang;
  document.title = TITLE[lang];
}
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

/** Locale para números y fechas con Intl. */
export function loc(): string {
  return current === 'en' ? 'en-US' : 'es-PE';
}
