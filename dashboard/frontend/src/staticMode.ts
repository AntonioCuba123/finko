// Version web (finko.fyi/dashboard): lee archivos JSON que la tarea horaria regenera,
// en lugar del backend con WebSocket. Se activa al compilar con VITE_STATIC=1.
export const STATIC_MODE = import.meta.env.VITE_STATIC === '1';

export const dataUrl = (file: string) => `${import.meta.env.BASE_URL}data/${file}`;

export interface Attribution {
  source_name: string;
  source_url?: string | null;
  license: string;
  license_url?: string | null;
}
