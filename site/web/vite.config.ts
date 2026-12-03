import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Sitio de finKO (finko.fyi). Compila a dist/ y scripts/sync-public.mjs lo copia a
// site/public, que publica el Worker. data/ y dashboard/ de site/public no se tocan.
export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': here('./src') } },
  // En desarrollo se sirven los datos reales (data/status.json, brand/) desde site/public.
  publicDir: command === 'serve' ? '../public' : false,
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: here('./index.html'),
        privacidad: here('./privacidad.html'),
        desarrolladores: here('./desarrolladores.html'),
        notFound: here('./404.html'),
      },
    },
  },
}));
