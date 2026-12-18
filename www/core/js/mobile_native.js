// ==================== core/js/mobile_native.js (EXPERIÊNCIA NATIVA ANDROID + SYNC UNIFICADA + PERFIL) ====================
(function () {
    const KEY_FILA_EPI = 'serranalog_epi_offline_fila_v1';
    const KEY_FILA_COMBOIO = 'sgc_comboio_fila_offline_v1';

    let ultimoToqueVoltar = 0;
    let timerExitToast = null;

    // ==================== VIBRAÇÃO TÁTIL (HAPTICS) ====================
    window.appVibrate = function (pattern = 20) {
        try {
            if (navigator && typeof navigator.vibrate === 'function') {
                navigator.vibrate(pattern);
            }
        } catch (_) {}
    };

    // ==================== LEITURA DAS FILAS OFFLINE ====================
    function contarFilaLocal(chave) {
        try {
            const arr = JSON.parse(localStorage.getItem(chave) || '[]');
            return Array.isArray(arr) ? arr.length : 0;
        } catch (_) {
            return 0;
        }
    }

    window.atualizarBadgeSyncGlobal = function () {
        const qtdEpi = contarFilaLocal(KEY_FILA_EPI);
        const qtdComboio = contarFilaLocal(KEY_FILA_COMBOIO);
        const total = qtdEpi + qtdComboio;

        const btn = document.getElementById('btnCentralSyncHeader');
        const badge = document.getElementById('badgeSyncTotalHeader');
        if (btn) btn.classList.toggle('has-pending', total > 0);
        if (badge) {
            badge.textContent = String(total);
            badge.style.display = total > 0 ? 'flex' : 'none';
        }

        const elEpi = document.getElementById('syncQtdEpi');
        const elCmb = document.getElementById('syncQtdComboio');
        const elRede = document.getElementById('syncStatusRede');
        if (elEpi) elEpi.textContent = String(qtdEpi);
        if (elCmb) elCmb.textContent = String(qtdComboio);
        if (elRede) {
            elRede.textContent = navigator.onLine ? 'Online' : 'Offline (Sem Internet)';
            elRede.style.color = navigator.onLine ? '#34d399' : '#f87171';
        }
    };

    // ==================== BANNER OFFLINE GLOBAL ====================
    function atualizarBannerOffline() {
        const banner = document.getElementById('offlineBanner');
        if (banner) {
            banner.style.display = navigator.onLine ? 'none' : 'flex';
        }
        window.atualizarBadgeSyncGlobal();
    }

    // ==================== SHEETS NATIVOS ====================
    window.fecharSheetNativo = function (id) {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    };

    window.abrirCentralSyncApp = function () {
        window.appVibrate(15);
        window.atualizarBadgeSyncGlobal();
        const modal = document.getElementById('modalCentralSyncApp');
        if (modal) modal.style.display = 'flex';
    };

    window.sincronizarTudoApp = async function () {
        window.appVibrate(25);
        if (!navigator.onLine) {
            if (window.Swal) {
                window.Swal.fire({
                    icon: 'warning',
                    title: 'Sem Internet',
                    text: 'Aguarde o sinal voltar para enviar os registros pendentes.',
                    background: '#1e293b',
                    color: '#f8fafc'
                });
            }
            return;
        }

        const qtdEpi = contarFilaLocal(KEY_FILA_EPI);
        const qtdComboio = contarFilaLocal(KEY_FILA_COMBOIO);
        if (qtdEpi === 0 && qtdComboio === 0) {
            window.fecharSheetNativo('modalCentralSyncApp');
            if (window.Swal) {
                window.Swal.fire({
                    icon: 'success',
                    title: 'Tudo em dia!',
                    text: 'Não há nenhum lançamento offline pendente de envio.',
                    timer: 1800,
                    showConfirmButton: false,
                    background: '#1e293b',
                    color: '#f8fafc'
                });
            }
            return;
        }

        const btn = document.getElementById('btnSincronizarTudoApp');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sincronizando...';
        }

        try {
            if (qtdComboio > 0 && typeof window.sincronizarFilaOfflineComboio === 'function') {
                await window.sincronizarFilaOfflineComboio(true);
            }
            if (qtdEpi > 0 && typeof window.sincronizarEntregasOffline === 'function') {
                await window.sincronizarEntregasOffline();
            }

            window.appVibrate([30, 50, 30]);
            window.atualizarBadgeSyncGlobal();
            window.fecharSheetNativo('modalCentralSyncApp');
        } catch (e) {
            console.error('[MobileNative] Erro na sincronização global:', e);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-sync-alt"></i> Sincronizar Tudo Agora';
            }
        }
    };

    // ==================== PERFIL & SOBRE O APP ====================
    window.abrirPainelPerfilApp = async function () {
        window.appVibrate(15);
        const sessao = (typeof window.currentUser !== 'undefined' && window.currentUser) ? window.currentUser : null;

        const elUser = document.getElementById('perfilAppUser');
        const elRole = document.getElementById('perfilAppRole');
        const elFilial = document.getElementById('perfilAppFilial');
        const elVersao = document.getElementById('perfilAppVersao');
        const elPend = document.getElementById('perfilAppPendencias');

        if (elUser) elUser.textContent = sessao ? (sessao.username || sessao.nome || 'Usuário') : '---';
        if (elRole) elRole.textContent = sessao ? (sessao.role || 'Operacional') : '---';
        if (elFilial) elFilial.textContent = sessao && sessao.filiais ? (sessao.filiais.nome || 'Base Geral') : 'Base Geral';

        const totalPend = contarFilaLocal(KEY_FILA_EPI) + contarFilaLocal(KEY_FILA_COMBOIO);
        if (elPend) {
            elPend.textContent = totalPend > 0 ? `${totalPend} pendente(s)` : 'Nenhuma';
            elPend.style.color = totalPend > 0 ? '#fbbf24' : '#34d399';
        }

        if (elVersao) {
            elVersao.textContent = 'Carregando...';
            try {
                const resp = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
                if (resp.ok) {
                    const data = await resp.json();
                    elVersao.textContent = 'v' + (data.version || '1.0.0');
                } else {
                    elVersao.textContent = 'Local';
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
                text: 'Isso recarrega os arquivos temporários para resolver lentidão. Seus lançamentos offline pendentes e seu login NÃO serão apagados.',
                icon: 'question',
                showCancelButton: true,
                confirmButtonColor: '#3b82f6',
                cancelButtonColor: '#475569',
                confirmButtonText: 'Sim, limpar',
                cancelButtonText: 'Cancelar',
                background: '#1e293b',
                color: '#f8fafc'
            });
            if (!conf.isConfirmed) return;
        }

        try {
            // Preserva chaves críticas (sessão + filas offline pendentes)
            const chavesProtegidas = new Set([
                'ccol_user_session',
                'ccol_ultima_filial',
                KEY_FILA_EPI,
                KEY_FILA_COMBOIO
            ]);

            Object.keys(localStorage).forEach(k => {
                if (!chavesProtegidas.has(k)) {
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

    // ==================== BOTÃO VOLTAR FÍSICO DO ANDROID ====================
    function mostrarToastSair() {
        const toast = document.getElementById('nativeExitToast');
        if (!toast) return;
        toast.style.display = 'block';
        if (timerExitToast) clearTimeout(timerExitToast);
        timerExitToast = setTimeout(() => { toast.style.display = 'none'; }, 2000);
    }

    function tentarFecharModalAberto() {
        // 1. SweetAlert2
        if (window.Swal && typeof window.Swal.isVisible === 'function' && window.Swal.isVisible()) {
            window.Swal.close();
            return true;
        }

        // 1.5. Menu Lateral Esquerdo (Hambúrguer)
        const sideDrawer = document.getElementById('appSideDrawer');
        if (sideDrawer && sideDrawer.classList.contains('open')) {
            if (typeof window.fecharDrawerMenuApp === 'function') window.fecharDrawerMenuApp();
            return true;
        }

        // 1.6. Modais Fullscreen do módulo Serviços (ordem de prioridade)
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

        // 2. Sheets nativos globais
        for (const id of ['modalPerfilApp', 'modalCentralSyncApp']) {
            const el = document.getElementById(id);
            if (el && el.style.display === 'flex') {
                window.fecharSheetNativo(id);
                return true;
            }
        }

        // 3. Modal Comboio
        const modalComboio = document.getElementById('modalComboioForm');
        if (modalComboio && !modalComboio.classList.contains('hidden')) {
            if (typeof window.fecharModalComboio === 'function') window.fecharModalComboio();
            else modalComboio.classList.add('hidden');
            return true;
        }

        // 4. Modais Entregas / EPI / QR Express
        for (const id of ['modalEntregaExpressaApp', 'modalAvaliarFilaApp', 'modalNovaEntregaEPI']) {
            const el = document.getElementById(id);
            if (el && el.style.display === 'flex') {
                if (typeof window.fecharModalAppEntregas === 'function') window.fecharModalAppEntregas(id);
                else el.style.display = 'none';
                return true;
            }
        }

        // 5. Outros modais genéricos (Serviços / O.S.)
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
            // Prioridade 1: Fechar qualquer modal/bottom-sheet aberto
            if (tentarFecharModalAberto()) {
                window.appVibrate(15);
                return;
            }

            // Prioridade 2: Voltar para a primeira aba se estiver em outra aba
            const botoesNav = document.querySelectorAll('#bottom-nav .bottom-nav-btn');
            if (botoesNav.length > 1 && !botoesNav[0].classList.contains('active')) {
                window.appVibrate(15);
                botoesNav[0].click();
                return;
            }

            // Prioridade 3: Duplo toque para sair do aplicativo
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

    // ==================== INICIALIZAÇÃO ====================
    document.addEventListener('DOMContentLoaded', () => {
        atualizarBannerOffline();
        registrarBotaoVoltarAndroid();

        // Monitora filas offline de forma leve para manter o selo do topo sempre exato
        setInterval(window.atualizarBadgeSyncGlobal, 4000);

        window.addEventListener('online', () => {
            atualizarBannerOffline();
            if (typeof window.sincronizarFilaOfflineComboio === 'function') {
                window.sincronizarFilaOfflineComboio(true);
            }
        });
        window.addEventListener('offline', atualizarBannerOffline);
        window.addEventListener('storage', window.atualizarBadgeSyncGlobal);
    });
})();