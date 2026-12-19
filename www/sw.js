// ==================== www/sw.js (CACHE OFFLINE COMPLETO — SERRANALOG APP) ====================

const CACHE_NAME = 'serranalog-app-cache-v1.1.5';

const ASSETS_LOCAIS = [
    './',
    './index.html',
    './login.html',
    './login.css',
    './login.js',
    './assets/logo.png',
    './assets/logoverde.png',

    // Core CSS
    './core/css/global.css',
    './core/css/auth.css',
    './core/css/responsividade.css',
    './core/css/mobile_app.css',

    // Core JS
    './core/js/config_manutencao.js',
    './core/js/database.js',
    './core/js/auth.js',
    './core/js/estado.js',
    './core/js/menu.js',
    './core/js/exportacao.js',
    './core/js/app.js',
    './core/js/mobile_native.js',
    './core/js/apk_updater.js',

    // Módulos
    './modules/manutencao/servicos/servicos.html',
    './modules/manutencao/servicos/servicos.css',
    './modules/manutencao/servicos/servicos.js',
    './modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas.html',
    './modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas.js',
    './modules/logistica/comboio_abastecimento/comboio_abastecimento.html',
    './modules/logistica/comboio_abastecimento/comboio_abastecimento.js',
    './modules/logistica/comboio_abastecimento/comboio_formulario.js',
    './modules/campo/controle_baterias/controle_baterias.html',
    './modules/campo/controle_baterias/controle_baterias.js',
    './modules/gestao_frotas/frotas_leves/frotas_leves_app.html',
    './modules/gestao_frotas/frotas_leves/frotas_leves_app.js'
];

// Instalação: pré-carrega todos os arquivos essenciais no cache offline
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return Promise.allSettled(
                ASSETS_LOCAIS.map((url) => cache.add(url).catch(() => null))
            );
        })
    );
    self.skipWaiting();
});

// Ativação: remove caches de versões antigas
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys
                    .filter((key) => key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            );
        })
    );
    self.clients.claim();
});

// Interceptação de requisições:
// - Ignora chamadas de API (Supabase, version.json, métodos POST/PUT/PATCH/DELETE)
// - Para arquivos do app: Cache-First com atualização em segundo plano (Stale-While-Revalidate)
self.addEventListener('fetch', (event) => {
    const req = event.request;

    if (req.method !== 'GET') return;

    const url = new URL(req.url);

    // Nunca faz cache de requisições ao Supabase ou verificação de versão
    if (
        url.hostname.includes('supabase.co') ||
        url.pathname.endsWith('version.json')
    ) {
        return;
    }

    // Apenas arquivos do próprio app (mesma origem)
    if (url.origin === self.location.origin) {
        event.respondWith(
            caches.match(req, { ignoreSearch: true }).then((cachedResponse) => {
                const fetchPromise = fetch(req)
                    .then((networkResponse) => {
                        if (networkResponse && networkResponse.status === 200) {
                            const clone = networkResponse.clone();
                            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
                        }
                        return networkResponse;
                    })
                    .catch(() => cachedResponse);

                return cachedResponse || fetchPromise;
            })
        );
    }
});