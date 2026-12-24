// ==================== core/js/audit_app.js (AUDITORIA NATIVA [APP] + TOASTS MOBILE) ====================
(function () {
    const GEO_CACHE_KEY = 'serranalog_app_geo_v1';
    const APP_VER = '2.0.0';
    let promessaGeo = null;

    function detectarTagPlataformaApp() {
        try {
            if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) {
                const plat = typeof window.Capacitor.getPlatform === 'function' ? window.Capacitor.getPlatform() : 'android';
                return `SerranalogApp/${APP_VER} (Capacitor ${plat})`;
            }
        } catch (_) {}
        const ua = (navigator && navigator.userAgent) ? navigator.userAgent : '';
        if (/; wv\)/i.test(ua) || /Capacitor/i.test(ua)) {
            return `SerranalogApp/${APP_VER} (Capacitor Android)`;
        }
        return `SerranalogApp/${APP_VER} (WebMobile)`;
    }

    async function obterGeoSilenciosaApp() {
        if (!navigator.onLine) return { ip: null, localizacao: null, uf: null, coordenadas: null };
        try {
            const cached = sessionStorage.getItem(GEO_CACHE_KEY);
            if (cached) return JSON.parse(cached);
        } catch (_) {}

        if (promessaGeo) return promessaGeo;

        promessaGeo = (async () => {
            const fallback = { ip: null, localizacao: null, uf: null, coordenadas: null };
            const fetchTimeout = (url, ms = 2500) => {
                const ctrl = new AbortController();
                const t = setTimeout(() => ctrl.abort(), ms);
                return fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(t));
            };
            try {
                const resp = await fetchTimeout('https://ipwho.is/');
                if (resp.ok) {
                    const d = await resp.json();
                    if (d && d.success !== false) {
                        const uf = d.region_code || d.region || '';
                        const cidade = d.city || '';
                        const loc = cidade ? (uf ? `${cidade} - ${uf}` : cidade) : (d.country || null);
                        const coords = (d.latitude && d.longitude) ? `${d.latitude},${d.longitude}` : null;
                        const geo = { ip: d.ip || null, localizacao: loc, uf: uf || null, coordenadas: coords };
                        try { sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(geo)); } catch (_) {}
                        return geo;
                    }
                }
            } catch (_) {}
            return fallback;
        })();

        return promessaGeo;
    }

    window.registrarLogAuditoria = async function (
        modulo,
        acao,
        detalhes,
        severidade = 'Info',
        dados_anteriores = null,
        dados_novos = null,
        tabela_afetada = null,
        registro_id = null,
        ip_address = null
    ) {
        if (!navigator.onLine || !window.supabaseClient) return;
        const usuarioLogado = (window.currentUser && window.currentUser.username) ? window.currentUser.username : 'Sistema';
        const moduloLimpo = modulo || 'App Mobile';
        const geo = await obterGeoSilenciosaApp();
        const tagApp = detectarTagPlataformaApp();
        const ua = (navigator && navigator.userAgent) ? navigator.userAgent.substring(0, 120) : '';

        const logData = {
            usuario: usuarioLogado,
            modulo: moduloLimpo,
            acao: `[${moduloLimpo}] ${acao}`,
            detalhes: detalhes,
            severidade: severidade,
            dados_anteriores: dados_anteriores,
            dados_novos: dados_novos,
            tabela_afetada: tabela_afetada,
            registro_id: registro_id ? String(registro_id) : null,
            ip_address: ip_address || geo.ip || null,
            localizacao: geo.localizacao || null,
            uf: geo.uf || null,
            coordenadas: geo.coordenadas || null,
            dispositivo: `${tagApp} | ${ua}`.substring(0, 180),
            data_hora: new Date().toISOString()
        };

        if (typeof window.injetarFilial === 'function') {
            const d = window.injetarFilial({});
            if (d.filial_id !== undefined) logData.filial_id = d.filial_id;
        }

        try {
            const { error } = await window.supabaseClient.from('logs_exclusao').insert([logData]);
            if (error && (String(error.message || '').includes('column') || error.code === '42703')) {
                delete logData.modulo;
                delete logData.dispositivo;
                delete logData.localizacao;
                delete logData.uf;
                delete logData.coordenadas;
                await window.supabaseClient.from('logs_exclusao').insert([logData]);
            }
        } catch (e) {
            console.warn('[AppAudit] Aviso ao gravar log:', e && e.message ? e.message : e);
        }
    };

    window.mostrarToast = function (mensagem, tipo = 'info', duracao = 3000) {
        let box = document.getElementById('appMobileToastContainer');
        if (!box) {
            box = document.createElement('div');
            box.id = 'appMobileToastContainer';
            box.className = 'app-toast-container';
            document.body.appendChild(box);
        }

        const icones = {
            success: 'fas fa-check-circle',
            error: 'fas fa-times-circle',
            warning: 'fas fa-exclamation-triangle',
            info: 'fas fa-info-circle'
        };

        const el = document.createElement('div');
        el.className = `app-toast app-toast-${tipo}`;
        el.innerHTML = `<i class="${icones[tipo] || icones.info}"></i><span>${String(mensagem || '').replace(/</g, '&lt;')}</span>`;
        box.appendChild(el);

        requestAnimationFrame(() => el.classList.add('show'));
        setTimeout(() => {
            el.classList.remove('show');
            setTimeout(() => el.remove(), 220);
        }, duracao);
    };
})();
