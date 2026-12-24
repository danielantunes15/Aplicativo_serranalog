// ==================== scripts/sync_vendor_offline.mjs ====================
// Baixa todas as bibliotecas externas para www/vendor/ para funcionamento 100% offline.
// Executa localmente (npm run vendor:sync) e automaticamente no GitHub Actions.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const VENDOR_DIR = path.join(ROOT, 'www', 'vendor');

const ARQUIVOS = [
  {
    dest: 'sweetalert2/sweetalert2.all.min.js',
    url: 'https://cdn.jsdelivr.net/npm/sweetalert2@11/dist/sweetalert2.all.min.js'
  },
  {
    dest: 'supabase/supabase.min.js',
    url: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js'
  },
  {
    dest: 'leaflet/leaflet.js',
    url: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
  },
  {
    dest: 'leaflet/leaflet.css',
    url: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
  },
  {
    dest: 'leaflet/images/marker-icon.png',
    url: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png'
  },
  {
    dest: 'leaflet/images/marker-icon-2x.png',
    url: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png'
  },
  {
    dest: 'leaflet/images/marker-shadow.png',
    url: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png'
  },
  {
    dest: 'xlsx/xlsx.full.min.js',
    url: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
  },
  {
    dest: 'html5-qrcode/html5-qrcode.min.js',
    url: 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js'
  },
  {
    dest: 'fontawesome/css/all.min.css',
    url: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css'
  },
  {
    dest: 'fontawesome/webfonts/fa-solid-900.woff2',
    url: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/webfonts/fa-solid-900.woff2'
  },
  {
    dest: 'fontawesome/webfonts/fa-regular-400.woff2',
    url: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/webfonts/fa-regular-400.woff2'
  },
  {
    dest: 'fontawesome/webfonts/fa-brands-400.woff2',
    url: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/webfonts/fa-brands-400.woff2'
  }
];

async function baixarArquivo(item) {
  const destino = path.join(VENDOR_DIR, item.dest);
  await fs.mkdir(path.dirname(destino), { recursive: true });

  const resp = await fetch(item.url);
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} ao baixar ${item.url}`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  await fs.writeFile(destino, buf);
  console.log(`  [OK] www/vendor/${item.dest} (${(buf.length / 1024).toFixed(1)} KB)`);
}

async function main() {
  console.log('[Vendor Offline] Sincronizando bibliotecas locais em www/vendor/...');
  let falhas = 0;
  for (const item of ARQUIVOS) {
    try {
      await baixarArquivo(item);
    } catch (err) {
      falhas++;
      console.error(`  [ERRO] ${item.dest}: ${err.message}`);
    }
  }
  if (falhas > 0) {
    console.warn(`[Vendor Offline] Concluído com ${falhas} falha(s). O app usará fallback CDN onde necessário.`);
    process.exitCode = 1;
  } else {
    console.log('[Vendor Offline] Todas as bibliotecas offline baixadas com sucesso!');
  }
}

main();
