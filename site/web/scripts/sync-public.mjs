// Copia el sitio compilado (dist/) a site/public, que publica el Worker.
// Solo reemplaza lo que genera este proyecto; data/, dashboard/, brand/ y el resto se conservan.
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const pub = fileURLToPath(new URL('../../public/', import.meta.url));

if (!existsSync(`${dist}index.html`)) {
  console.error('Falta dist/index.html: ejecuta "npm run build" primero.');
  process.exit(1);
}

// Archivos del diseno anterior y del build anterior.
const generated = ['index.html', 'privacidad.html', 'desarrolladores.html', '404.html', 'assets', 'app.js', 'styles.css', 'constellation.js'];
for (const name of generated) rmSync(`${pub}${name}`, { recursive: true, force: true });

for (const name of readdirSync(dist)) cpSync(`${dist}${name}`, `${pub}${name}`, { recursive: true });
console.log(`Sitio copiado a site/public: ${readdirSync(dist).join(', ')}`);
