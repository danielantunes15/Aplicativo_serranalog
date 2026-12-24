// ==================== core/js/mobile_native.js (v2.2 — SYNC INSPECTOR 4 FILAS + SOL FORTE + BACK NATIVO) ====================
(function () {
    const KEY_FILA_EPI = 'serranalog_epi_offline_fila_v1';
    const KEY_FILA_COMBOIO = 'sgc_comboio_fila_offline_v1';
    const KEY_FILA_BATERIAS = 'serranalog_app_baterias_fila_offline_v1';
    const KEY_TEMA_APP = 'serranalog_app_tema';
    const IDB_FL_NAME = 'serranalog_app_frotas_leves_db';
    const IDB_FL_STORE = 'fila_offline';
    const DOCS_CACHE_STORAGE = 'serranalog-docs-frota-v1';

    let ultimoToqueVoltar = 0;
    let timerExitToast = null;

    function esc(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function fmtDataCurta(iso) {
        if (!iso) return '—';
        try {
            return new Date(iso).toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
            });
        } catch (_) {
            return String(iso);
        }
    }

    window.appVibrate = function (pattern = 18) {
        try {
            if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
        } catch (_) {}
    };

    // ==================== MODO SOL FORTE (ALTO CONTRASTE DIURNO) ====================
    function aplicarTemaApp(tema) {
        const isSol = tema === 'sol';
        document.body.classList.toggle('theme-sol-forte', isSol);
        const btnTop = document.getElementById('btnToggleSolForte');
        if (btnTop) {
            btnTop.innerHTML = isSol ? '<i class="fas fa-moon"></i>' : '<i class="fas fa-sun"></i>';
            btnTop.title = isSol ? 'Voltar para Modo Escuro' : 'Ativar Modo Sol Forte (Alto Contraste)';
        }
        const lblPerfil = document.getElementById('perfilTemaLabel');
        if (lblPerfil) {
            lblPerfil.textContent = isSol ? 'Sol Forte (Alto Contraste)' : 'Escuro (Padrão)';
        }
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) metaTheme.setAttribute('content', isSol ? '#ffffff' : '#0f172a');
    }

    window.alternarTemaSolForteApp = function () {
        window.appVibrate(15);
        const atual = document.body.classList.contains('theme-sol-forte') ? 'sol' : 'escuro';
        const proximo = atual === 'sol' ? 'escuro' : 'sol';
        try { localStorage.setItem(KEY_TEMA_APP, proximo); } catch (_) {}
        aplicarTemaApp(proximo);
        if (typeof window.mostrarToast === 'function') {
            window.mostrarToast(
                proximo === 'sol' ? 'Modo Sol Forte (Alto Contraste) ativado!' : 'Modo Escuro ativado.',
                'info',
                2000
            );
        }
    };

    // ==================== LEITURA DETALHADA DAS 4 FILAS OFFLINE ====================
    function lerArrayLS(chave) {
        try {
            const arr = JSON.parse(localStorage.getItem(chave) || '[]');
            return Array.isArray(arr) ? arr : [];
        } catch (_) {
            return [];
        }
    }

    function salvarArrayLS(chave, arr) {
        try { localStorage.setItem(chave, JSON.stringify(arr || [])); } catch (_) {}
    }

    function listarTodosIndexedDBFrotasLeves() {
        return new Promise((resolve) => {
            if (!('indexedDB' in window)) return resolve([]);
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
                        return resolve([]);
                    }
                    try {
                        const tx = db.transaction(IDB_FL_STORE, 'readonly');
                        const getReq = tx.objectStore(IDB_FL_STORE).getAll();
                        getReq.onsuccess = () => { db.close(); resolve(Array.isArray(getReq.result) ? getReq.result : []); };
                        getReq.onerror = () => { db.close(); resolve([]); };
                    } catch (_) {
                        db.close();
                        resolve([]);
                    }
                };
                req.onerror = () => resolve([]);
            } catch (_) {
                resolve([]);
            }
        });
    }

    function removerItemIndexedDBFrotasLeves(localId) {
        return new Promise((resolve) => {
            if (!('indexedDB' in window)) return resolve(false);
            try {
                const req = indexedDB.open(IDB_FL_NAME, 1);
                req.onsuccess = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(IDB_FL_STORE)) { db.close(); return resolve(false); }
                    const tx = db.transaction(IDB_FL_STORE, 'readwrite');
                    tx.objectStore(IDB_FL_STORE).delete(localId);
                    tx.oncomplete = () => { db.close(); resolve(true); };
                    tx.onerror = () => { db.close(); resolve(false); };
                };
                req.onerror = () => resolve(false);
            } catch (_) {
                resolve(false);
            }
        });
    }

    window.obterResumoFilasOfflineApp = async function () {
        const epiArr = lerArrayLS(KEY_FILA_EPI);
        const cmbArr = lerArrayLS(KEY_FILA_COMBOIO);
        const batArr = lerArrayLS(KEY_FILA_BATERIAS);
        const flArr = await listarTodosIndexedDBFrotasLeves();
        const total = epiArr.length + cmbArr.length + batArr.length + flArr.length;
        return {
            epi: epiArr.length,
            comboio: cmbArr.length,
            baterias: batArr.length,
            frotasLeves: flArr.length,
            total
        };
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

    // ==================== INSPEÇÃO E REENVIO INDIVIDUAL NA CENTRAL DE SYNC ====================
    async function renderizarListaInspecaoSync() {
        const cont = document.getElementById('listaInspecaoItensSync');
        if (!cont) return;

        const epiArr = lerArrayLS(KEY_FILA_EPI);
        const cmbArr = lerArrayLS(KEY_FILA_COMBOIO);
        const batArr = lerArrayLS(KEY_FILA_BATERIAS);
        const flArr = await listarTodosIndexedDBFrotasLeves();

        const itens = [];

        epiArr.forEach((it, idx) => {
            const qtdItens = Array.isArray(it.itens) ? it.itens.length : 0;
            itens.push({
                fila: 'EPI',
                chaveId: it.id_local || String(idx),
                idx,
                moduloLabel: 'Entregas / EPI',
                cor: '#a78bfa',
                titulo: it.titulo || it.colaborador_nome || 'Entrega EPI',
                sub: `${qtdItens} item(ns) • ${fmtDataCurta(it.created_at)}`,
                erro: it._erroSync || ''
            });
        });

        cmbArr.forEach((it, idx) => {
            itens.push({
                fila: 'COMBOIO',
                chaveId: it._offlineId || it.inspection_id || String(idx),
                idx,
                moduloLabel: 'Comboio',
                cor: '#fbbf24',
                titulo: `${it.equipamento || 'Equipamento'} — ${Number(it.litros || 0)} L`,
                sub: `Horím./KM: ${it.horimetro_km || '—'} • ${fmtDataCurta(it._salvoEm || it.data_hora)}`,
                erro: it._erroSync || ''
            });
        });

        batArr.forEach((it, idx) => {
            itens.push({
                fila: 'BATERIAS',
                chaveId: it.id_local || String(idx),
                idx,
                moduloLabel: 'Baterias',
                cor: '#fb7185',
                titulo: it.acao === 'ENVIO_ALMOX' ? 'Envio p/ Almoxarifado' : `Troca de Bateria (${(it.movPayload && it.movPayload.grua) || 'Grua'})`,
                sub: fmtDataCurta(it.criado_em),
                erro: it._erroSync || ''
            });
        });

        flArr.forEach((it, idx) => {
            const placa = (it.checklist_payload && it.checklist_payload.placa) || (it.mov_payload && it.mov_payload.placa) || 'Frota Leve';
            const tipoTxt = it.tipo === 'FINALIZAR_USO' ? 'Finalizar Uso' : 'Checklist Saída';
            itens.push({
                fila: 'FROTAS_LEVES',
                chaveId: String(it.local_id),
                idx,
                moduloLabel: 'Frota Leve',
                cor: '#34d399',
                titulo: `${tipoTxt} — ${placa}`,
                sub: fmtDataCurta(it.criado_em || it.created_at),
                erro: it._erroSync || ''
            });
        });

        if (itens.length === 0) {
            cont.innerHTML = '<div style="text-align:center; padding:12px; font-size:0.78rem; color:#34d399;"><i class="fas fa-check-circle"></i> Nenhum item pendente nas filas offline.</div>';
            return;
        }

        cont.innerHTML = itens.map(item => `
            <div class="sync-item-card">
                <div style="flex:1; min-width:0;">
                    <span style="display:inline-block; font-size:0.64rem; font-weight:800; text-transform:uppercase; color:${item.cor}; margin-bottom:2px;">${esc(item.moduloLabel)}</span>
                    <div style="font-size:0.82rem; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(item.titulo)}</div>
                    <div style="font-size:0.71rem; color:#94a3b8;">${esc(item.sub)}</div>
                    ${item.erro ? `<div style="font-size:0.69rem; color:#f87171; margin-top:2px;"><i class="fas fa-exclamation-circle"></i> ${esc(item.erro)}</div>` : ''}
                </div>
                <div style="display:flex; gap:6px; flex-shrink:0;">
                    <button type="button" class="sync-item-btn retry" onclick="reenviarFilaIndividualApp('${item.fila}')" title="Reenviar agora">
                        <i class="fas fa-paper-plane"></i>
                    </button>
                    <button type="button" class="sync-item-btn drop" onclick="descartarItemFilaOfflineApp('${item.fila}', '${esc(item.chaveId)}', ${item.idx})" title="Descartar item travado">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `).join('');
    }

    window.reenviarFilaIndividualApp = async function (filaTipo) {
        window.appVibrate(18);
        if (!navigator.onLine) {
            if (typeof window.mostrarToast === 'function') window.mostrarToast('Sem sinal para reenviar agora.', 'warning');
            return;
        }
        try {
            if (filaTipo === 'EPI' && typeof window.sincronizarEntregasOffline === 'function') {
                await window.sincronizarEntregasOffline();
            } else if (filaTipo === 'COMBOIO' && typeof window.sincronizarFilaOfflineComboio === 'function') {
                await window.sincronizarFilaOfflineComboio(false);
            } else if (filaTipo === 'BATERIAS' && typeof window.sincronizarBateriasOffline === 'function') {
                await window.sincronizarBateriasOffline(true);
            } else if (filaTipo === 'FROTAS_LEVES' && typeof window.sincronizarTudoOfflineFLApp === 'function') {
                await window.sincronizarTudoOfflineFLApp(false);
            }
        } catch (e) {
            console.warn('[SyncIndividual] Erro:', e);
        } finally {
            await window.atualizarBadgeSyncGlobal();
            await renderizarListaInspecaoSync();
        }
    };

    window.descartarItemFilaOfflineApp = async function (filaTipo, chaveId, idxFallback) {
        window.appVibrate(20);
        let conf = true;
        if (window.Swal) {
            const r = await window.Swal.fire({
                title: 'Descartar lançamento offline?',
                text: 'Use apenas se este registro estiver duplicado ou travado. Ele será removido permanentemente deste aparelho.',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Sim, descartar',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#ef4444',
                cancelButtonColor: '#475569',
                background: '#1e293b',
                color: '#f8fafc'
            });
            conf = r.isConfirmed;
        } else {
            conf = confirm('Deseja descartar este registro offline permanentemente?');
        }
        if (!conf) return;

        if (filaTipo === 'EPI') {
            const arr = lerArrayLS(KEY_FILA_EPI);
            const pos = arr.findIndex(x => String(x.id_local) === String(chaveId));
            arr.splice(pos >= 0 ? pos : idxFallback, 1);
            salvarArrayLS(KEY_FILA_EPI, arr);
        } else if (filaTipo === 'COMBOIO') {
            const arr = lerArrayLS(KEY_FILA_COMBOIO);
            const pos = arr.findIndex(x => String(x._offlineId || x.inspection_id) === String(chaveId));
            arr.splice(pos >= 0 ? pos : idxFallback, 1);
            salvarArrayLS(KEY_FILA_COMBOIO, arr);
            if (typeof window.atualizarIndicadorOfflineComboio === 'function') window.atualizarIndicadorOfflineComboio();
        } else if (filaTipo === 'BATERIAS') {
            const arr = lerArrayLS(KEY_FILA_BATERIAS);
            const pos = arr.findIndex(x => String(x.id_local) === String(chaveId));
            arr.splice(pos >= 0 ? pos : idxFallback, 1);
            salvarArrayLS(KEY_FILA_BATERIAS, arr);
        } else if (filaTipo === 'FROTAS_LEVES') {
            await removerItemIndexedDBFrotasLeves(chaveId);
        }

        if (typeof window.mostrarToast === 'function') window.mostrarToast('Registro removido da fila offline.', 'info');
        await window.atualizarBadgeSyncGlobal();
        await renderizarListaInspecaoSync();
    };

    // ==================== BANNER & SHEETS NATIVOS ====================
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
        await renderizarListaInspecaoSync();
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
                if (typeof window.mostrarToast === 'function') window.mostrarToast('Tudo em dia! Nenhum lançamento offline pendente.', 'success');
            }
            return;
        }

        const btn = document.getElementById('btnSincronizarTudoApp');
        if (btn && !silencioso) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sincronizando 4 filas...';
        }

        try {
            if (r.comboio > 0 && typeof window.sincronizarFilaOfflineComboio === 'function') await window.sincronizarFilaOfflineComboio(true);
            if (r.epi > 0 && typeof window.sincronizarEntregasOffline === 'function') await window.sincronizarEntregasOffline();
            if (r.baterias > 0 && typeof window.sincronizarBateriasOffline === 'function') await window.sincronizarBateriasOffline(false);
            if (r.frotasLeves > 0 && typeof window.sincronizarTudoOfflineFLApp === 'function') await window.sincronizarTudoOfflineFLApp(true);

            const pos = await window.atualizarBadgeSyncGlobal();
            await renderizarListaInspecaoSync();
            if (!silencioso) {
                window.appVibrate([25, 45, 25]);
                if (pos.total === 0) window.fecharSheetNativo('modalCentralSyncApp');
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
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-sync-alt"></i> Sincronizar Tudo Agora';
            }
        }
    };

    window.limparCacheSeguroApp = async function () {
        window.appVibrate(20);
        if (window.Swal) {
            const conf = await window.Swal.fire({
                title: 'Limpar Cache do App?',
                text: 'Recarrega arquivos temporários. Seu login, tema, PDFs da Pasta da Frota e TODAS as 4 filas offline serão preservados.',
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
                'serranalog_pasta_frota_cache_v1',
                KEY_TEMA_APP,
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
                await Promise.all(nomes.filter(n => n !== DOCS_CACHE_STORAGE).map(n => caches.delete(n)));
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
        if (window.Swal && typeof window.Swal.isVisible === 'function' && window.Swal.isVisible()) {
            window.Swal.close();
            return true;
        }

        const camBox = document.getElementById('scanner360CameraBox');
        if (camBox && camBox.style.display !== 'none' && typeof window.pararCameraScanner360App === 'function') {
            window.pararCameraScanner360App();
            return true;
        }

        for (const id of [
            'modalPinKeypadApp',
            'modalFichaAprovacaoApp',
            'modalQuickActionsApp',
            'modalMenuLauncherApp',
            'modalPerfilApp',
            'modalCentralSyncApp'
        ]) {
            const el = document.getElementById(id);
            if (el && el.style.display === 'flex') {
                window.fecharSheetNativo(id);
                return true;
            }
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
        try {
            const temaSalvo = localStorage.getItem(KEY_TEMA_APP) || 'escuro';
            aplicarTemaApp(temaSalvo);
        } catch (_) {}

        atualizarBannerOffline();
        registrarBotaoVoltarAndroid();
        setInterval(window.atualizarBadgeSyncGlobal, 6000);

        window.addEventListener('online', () => {
            atualizarBannerOffline();
            window.sincronizarTudoApp(true);
            if (typeof window.atualizarBadgePendenciasAssinaturaApp === 'function') {
                window.atualizarBadgePendenciasAssinaturaApp();
            }
        });
        window.addEventListener('offline', atualizarBannerOffline);
        window.addEventListener('storage', window.atualizarBadgeSyncGlobal);
    });
})();
