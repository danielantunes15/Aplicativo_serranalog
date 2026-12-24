// ==================== core/js/mobile_native.js (EXPERIÊNCIA NATIVA ANDROID + SYNC 4 FILAS + PERFIL) ====================
(function () {
    const KEY_FILA_EPI = 'serranalog_epi_offline_fila_v1';
    const KEY_FILA_COMBOIO = 'sgc_comboio_fila_offline_v1';
    const KEY_FILA_BATERIAS = 'serranalog_app_baterias_fila_offline_v1';
    const IDB_FL_NAME = 'serranalog_app_frotas_leves_db';
    const IDB_FL_STORE = 'fila_offline';

    let ultimoToqueVoltar = 0;
    let timerExitToast = null;
    let ultimoResumoSync = { epi: 0, comboio: 0, baterias: 0, frotasLeves: 0, total: 0 };

    window.appVibrate = function (pattern = 18) {
        try {
            if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
        } catch (_) {}
    };

    function contarFilaLocalStorage(chave) {
        try {
            const arr = JSON.parse(localStorage.getItem(chave) || '[]');
            return Array.isArray(arr) ? arr.length : 0;
        } catch (_) {
            return 0;
        }
    }

    function contarFilaIndexedDBFrotasLeves() {
        return new Promise((resolve) => {
            if (!('indexedDB' in window)) return resolve(0);
            try {
                const req = indexedDB.open(IDB_FL_NAME, 1);
                req.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(IDB_FL_STORE)) {
                        db.createObjectStore(IDB_FL_STORE, { keyPath: 'local_id' });
                    }
                };
                req.onsuccess = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(IDB_FL_STORE)) {
                        db.close();
                        return resolve(0);
                    }
                    try {
                        const tx = db.transaction(IDB_FL_STORE, 'readonly');
                        const countReq = tx.objectStore(IDB_FL_STORE).count();
                        countReq.onsuccess = () => { db.close(); resolve(Number(countReq.result || 0)); };
                        countReq.onerror = () => { db.close(); resolve(0); };
                    } catch (_) {
                        db.close();
                        resolve(0);
                    }
                };
                req.onerror = () => resolve(0);
            } catch (_) {
                resolve(0);
            }
        });
    }

    window.obterResumoFilasOfflineApp = async function () {
        const epi = contarFilaLocalStorage(KEY_FILA_EPI);
        const comboio = contarFilaLocalStorage(KEY_FILA_COMBOIO);
        const baterias = contarFilaLocalStorage(KEY_FILA_BATERIAS);
        const frotasLeves = await contarFilaIndexedDBFrotasLeves();
        const total = epi + comboio + baterias + frotasLeves;
        ultimoResumoSync = { epi, comboio, baterias, frotasLeves, total };
        return ultimoResumoSync;
    };

    window.atualizarBadgeSyncGlobal = async function () {
        const r = await window.obterResumoFilasOfflineApp();

        const btnHeader = document.getElementById('btnCentralSyncHeader');
        const badgeHeader = document.getElementById('badgeSyncTotalHeader');
        if (btnHeader) btnHeader.classList.toggle('has-pending', r.total > 0);
        if (badgeHeader) {
            badgeHeader.textContent = r.total > 99 ? '99+' : String(r.total);
            badgeHeader.style.display = r.total > 0 ? 'flex' : 'none';
        }

        const badgeNav = document.getElementById('badgeBottomNavSync');
        if (badgeNav) {
            badgeNav.textContent = r.total > 99 ? '99+' : String(r.total);
            badgeNav.style.display = r.total > 0 ? 'flex' : 'none';
        }

        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
        setTxt('syncQtdEpi', r.epi);
        setTxt('syncQtdComboio', r.comboio);
        setTxt('syncQtdBaterias', r.baterias);
        setTxt('syncQtdFrotasLeves', r.frotasLeves);

        const elRede = document.getElementById('syncStatusRede');
        if (elRede) {
            elRede.textContent = navigator.onLine ? 'Online' : 'Offline (Sem Sinal)';
            elRede.style.color = navigator.onLine ? '#34d399' : '#f87171';
        }

        if (window.__paginaAtualApp === 'home' && typeof window.atualizarCardsSyncHub === 'function') {
            window.atualizarCardsSyncHub(r);
        }

        return r;
    };

    function atualizarBannerOffline() {
        const banner = document.getElementById('offlineBanner');
        if (banner) banner.style.display = navigator.onLine ? 'none' : 'flex';

        const dotRede = document.getElementById('appHeaderNetDot');
        if (dotRede) {
            dotRede.classList.toggle('online', navigator.onLine);
            dotRede.title = navigator.onLine ? 'Online' : 'Offline';
        }
        window.atualizarBadgeSyncGlobal();
    }

    window.fecharSheetNativo = function (id) {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    };

    window.abrirCentralSyncApp = async function () {
        window.appVibrate(15);
        await window.atualizarBadgeSyncGlobal();
        const modal = document.getElementById('modalCentralSyncApp');
        if (modal) modal.style.display = 'flex';
    };

    window.sincronizarTudoApp = async function (silencioso = false) {
        if (!silencioso) window.appVibrate(22);
        if (!navigator.onLine) {
            if (!silencioso && typeof window.mostrarToast === 'function') {
                window.mostrarToast('Sem internet. Aguarde o sinal voltar para enviar os registros.', 'warning');
            }
            return;
        }

        const r = await window.obterResumoFilasOfflineApp();
        if (r.total === 0) {
            if (!silencioso) {
                window.fecharSheetNativo('modalCentralSyncApp');
                if (typeof window.mostrarToast === 'function') {
                    window.mostrarToast('Tudo em dia! Nenhum lançamento offline pendente.', 'success');
                }
            }
            return;
        }

        const btn = document.getElementById('btnSincronizarTudoApp');
        if (btn && !silencioso) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sincronizando 4 filas...';
        }

        try {
            if (r.comboio > 0 && typeof window.sincronizarFilaOfflineComboio === 'function') {
                await window.sincronizarFilaOfflineComboio(true);
            }
            if (r.epi > 0 && typeof window.sincronizarEntregasOffline === 'function') {
                await window.sincronizarEntregasOffline();
            }
            if (r.baterias > 0 && typeof window.sincronizarBateriasOffline === 'function') {
                await window.sincronizarBateriasOffline(false);
            }
            if (r.frotasLeves > 0 && typeof window.sincronizarTudoOfflineFLApp === 'function') {
                await window.sincronizarTudoOfflineFLApp(true);
            }

            const pos = await window.atualizarBadgeSyncGlobal();
            if (!silencioso) {
                window.appVibrate([25, 45, 25]);
                window.fecharSheetNativo('modalCentralSyncApp');
                if (typeof window.mostrarToast === 'function') {
                    window.mostrarToast(
                        pos.total === 0
                            ? 'Todos os lançamentos offline foram sincronizados!'
                            : `Sincronização concluída (${pos.total} pendente(s) restante(s)).`,
                        pos.total === 0 ? 'success' : 'warning'
                    );
                }
            }
        } catch (e) {
            console.error('[MobileNative] Erro na sincronização global:', e);
            if (!silencioso && typeof window.mostrarToast === 'function') {
                window.mostrarToast('Alguns itens não puderam ser enviados agora. Tente novamente.', 'error');
            }
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-sync-alt"></i> Sincronizar Tudo Agora';
            }
        }
    };

    window.abrirPainelPerfilApp = async function () {
        window.appVibrate(15);
        const sessao = window.currentUser || null;
        const r = await window.obterResumoFilasOfflineApp();

        const elAvatar = document.getElementById('perfilAppAvatarInitial');
        const elNome = document.getElementById('perfilAppNomeCompleto');
        const elUser = document.getElementById('perfilAppUser');
        const elRole = document.getElementById('perfilAppRole');
        const elVersao = document.getElementById('perfilAppVersao');
        const elPend = document.getElementById('perfilAppPendencias');

        if (elAvatar && typeof window.obterIniciaisUsuarioApp === 'function') {
            elAvatar.textContent = window.obterIniciaisUsuarioApp(sessao);
        }
        if (elNome) elNome.textContent = sessao ? (sessao.nome_completo || sessao.username || 'Usuário') : '---';
        if (elUser) elUser.textContent = sessao ? `@${sessao.username || ''}` : '---';
        if (elRole) elRole.textContent = sessao ? (sessao.cargo_nome || sessao.role || 'Operacional') : '---';

        if (elPend) {
            elPend.textContent = r.total > 0 ? `${r.total} pendente(s)` : 'Tudo sincronizado';
            elPend.style.color = r.total > 0 ? '#fbbf24' : '#34d399';
        }

        if (elVersao) {
            elVersao.textContent = 'Carregando...';
            try {
                const resp = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
                if (resp.ok) {
                    const data = await resp.json();
                    elVersao.textContent = 'v' + (data.version || '2.0.0');
                } else {
                    elVersao.textContent = 'v2.0.0';
                }
            } catch (_) {
                elVersao.textContent = 'Offline';
            }
        }

        const modal = document.getElementById('modalPerfilApp');
        if (modal) modal.style.display = 'flex';
    };

    window.limparCacheSeguroApp = async function () {
        window.appVibrate(20);
        if (window.Swal) {
            const conf = await window.Swal.fire({
                title: 'Limpar Cache do App?',
                text: 'Recarrega arquivos temporários para melhorar desempenho. Seu login e TODOS os lançamentos offline (EPI, Comboio, Baterias e Frota Leve) serão preservados.',
                icon: 'question',
                showCancelButton: true,
                confirmButtonColor: '#3b82f6', cancelButtonColor: '#475569',
                confirmButtonText: 'Sim, limpar', cancelButtonText: 'Cancelar',
                background: '#1e293b', color: '#f8fafc'
            });
            if (!conf.isConfirmed) return;
        }

        try {
            const chavesProtegidas = new Set([
                'ccol_user_session',
                'ccol_ultima_filial',
                'ccol_filiais_cache_v1',
                'serranalog_filiais_cache_v1',
                'serranalog_permissoes_cache_v1',
                'serranalog_app_ultimo_modulo',
                KEY_FILA_EPI,
                KEY_FILA_COMBOIO,
                KEY_FILA_BATERIAS
            ]);

            Object.keys(localStorage).forEach(k => {
                if (!chavesProtegidas.has(k) && !k.includes('offline') && !k.includes('fila')) {
                    localStorage.removeItem(k);
                }
            });

            if ('caches' in window) {
                const nomes = await caches.keys();
                await Promise.all(nomes.map(n => caches.delete(n)));
            }

            window.location.reload();
        } catch (e) {
            console.error('[MobileNative] Erro ao limpar cache:', e);
        }
    };

    function mostrarToastSair() {
        const toast = document.getElementById('nativeExitToast');
        if (!toast) return;
        toast.style.display = 'block';
        if (timerExitToast) clearTimeout(timerExitToast);
        timerExitToast = setTimeout(() => { toast.style.display = 'none'; }, 2000);
    }

    function tentarFecharModalAberto() {
        if (window.Swal && typeof window.Swal.isVisible === 'function' && window.Swal.isVisible()) {
            window.Swal.close();
            return true;
        }

        const sideDrawer = document.getElementById('appSideDrawer');
        if (sideDrawer && sideDrawer.classList.contains('open')) {
            if (typeof window.fecharDrawerMenuApp === 'function') window.fecharDrawerMenuApp();
            return true;
        }

        const modaisServicos = [
            { id: 'modalRevisaoKit', fn: 'fecharModalRevisaoKit' },
            { id: 'modalFinalizarOS', fn: 'fecharModalFinalizarOS' },
            { id: 'modalAssumirOS', fn: 'fecharModalAssumirOS' },
            { id: 'modalApontamentoOS', fn: 'mecanicoFecharModal' }
        ];
        for (const item of modaisServicos) {
            const el = document.getElementById(item.id);
            if (el && el.style.display === 'flex') {
                if (typeof window[item.fn] === 'function') window[item.fn]();
                else el.style.display = 'none';
                return true;
            }
        }

        for (const id of ['modalPerfilApp', 'modalCentralSyncApp']) {
            const el = document.getElementById(id);
            if (el && el.style.display === 'flex') {
                window.fecharSheetNativo(id);
                return true;
            }
        }

        const modalComboio = document.getElementById('modalComboioForm');
        if (modalComboio && !modalComboio.classList.contains('hidden')) {
            if (typeof window.fecharModalComboio === 'function') window.fecharModalComboio();
            else modalComboio.classList.add('hidden');
            return true;
        }

        for (const id of ['modalAppBatTroca', 'modalAppBatEnvio']) {
            const el = document.getElementById(id);
            if (el && !el.classList.contains('hidden')) {
                el.classList.add('hidden');
                el.classList.remove('flex');
                return true;
            }
        }

        const modalFinFL = document.getElementById('modalFinalizarFLApp');
        if (modalFinFL && !modalFinFL.classList.contains('hidden')) {
            if (typeof window.fecharModalFinalizarFLApp === 'function') window.fecharModalFinalizarFLApp();
            else modalFinFL.classList.add('hidden');
            return true;
        }

        for (const id of ['modalEntregaExpressaApp', 'modalAvaliarFilaApp', 'modalNovaEntregaEPI']) {
            const el = document.getElementById(id);
            if (el && el.style.display === 'flex') {
                if (typeof window.fecharModalAppEntregas === 'function') window.fecharModalAppEntregas(id);
                else el.style.display = 'none';
                return true;
            }
        }

        const modaisGenericos = document.querySelectorAll('.modal, .almo-modal');
        for (const m of modaisGenericos) {
            const st = window.getComputedStyle(m);
            if (st && st.display !== 'none' && st.visibility !== 'hidden') {
                m.style.display = 'none';
                return true;
            }
        }

        return false;
    }

    function registrarBotaoVoltarAndroid() {
        const CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
        if (!CapApp || typeof CapApp.addListener !== 'function') return;

        CapApp.addListener('backButton', () => {
            if (tentarFecharModalAberto()) {
                window.appVibrate(15);
                return;
            }

            if (window.__paginaAtualApp && window.__paginaAtualApp !== 'home' && typeof window.navegarPara === 'function') {
                window.appVibrate(15);
                window.navegarPara('home', null);
                return;
            }

            const agora = Date.now();
            if (agora - ultimoToqueVoltar < 2000) {
                CapApp.exitApp();
            } else {
                ultimoToqueVoltar = agora;
                window.appVibrate(20);
                mostrarToastSair();
            }
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        atualizarBannerOffline();
        registrarBotaoVoltarAndroid();

        setInterval(window.atualizarBadgeSyncGlobal, 6000);

        window.addEventListener('online', () => {
            atualizarBannerOffline();
            window.sincronizarTudoApp(true);
        });
        window.addEventListener('offline', atualizarBannerOffline);
        window.addEventListener('storage', window.atualizarBadgeSyncGlobal);
    });
})();
