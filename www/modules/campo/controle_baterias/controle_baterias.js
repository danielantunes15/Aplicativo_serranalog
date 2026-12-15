// ==================== www/modules/campo/controle_baterias/controle_baterias.js (VERSÃO APP CAMPO — 100% OFFLINE + SYNC) ====================

(function() {
    const HORAS_CICLO_PADRAO = 72;
    const MS_CICLO_PADRAO = HORAS_CICLO_PADRAO * 60 * 60 * 1000;
    const KEY_CACHE_BAT = 'serranalog_app_baterias_cache_v1';
    const KEY_FILA_BAT = 'serranalog_app_baterias_fila_offline_v1';

    let bateriasCache = [];
    let gruasAtivasCache = [];
    let timerAtualizacaoApp = null;
    let sincronizandoAgora = false;

    function getClient() {
        return window.supabaseClient || (window.db && window.db.supabase) || window.supabase;
    }

    function getFilialAtual() {
        if (typeof window.getFilialAtiva === 'function') {
            const f = window.getFilialAtiva();
            return f ? String(f) : null;
        }
        if (typeof currentUser !== 'undefined' && currentUser && currentUser.filial_id) {
            return String(currentUser.filial_id);
        }
        return null;
    }

    function getUsuarioLogadoNome() {
        if (typeof currentUser !== 'undefined' && currentUser) {
            return currentUser.nome || currentUser.username || 'Operador';
        }
        return 'Operador';
    }

    function notificarApp(msg, tipo = 'success') {
        if (typeof Swal !== 'undefined') {
            Swal.fire({
                toast: true,
                position: 'top',
                icon: tipo === 'error' ? 'error' : (tipo === 'warning' ? 'warning' : (tipo === 'info' ? 'info' : 'success')),
                title: msg,
                showConfirmButton: false,
                timer: 2800,
                background: '#1e293b',
                color: '#f8fafc'
            });
        } else {
            alert(msg);
        }
    }

    function formatarDataHora(iso) {
        if (!iso) return '-';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '-';
        return d.toLocaleString('pt-BR', {
            day: '2-digit', month: '2-digit',
            hour: '2-digit', minute: '2-digit'
        });
    }

    function calcularTempoDecorrido(iso) {
        if (!iso) return '-';
        const ms = Math.max(0, Date.now() - new Date(iso).getTime());
        const h = Math.floor(ms / 3600000);
        const m = Math.floor((ms % 3600000) / 60000);
        if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
        return `${h}h ${String(m).padStart(2, '0')}m`;
    }

    function renderBadgeConector(conector) {
        if (!conector) return '';
        const norm = String(conector).trim().toLowerCase();
        if (norm === 'verde') {
            return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"><i class="fas fa-plug"></i> Verde</span>`;
        }
        if (norm === 'cinza') {
            return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-500/25 text-slate-200 border border-slate-400/40"><i class="fas fa-plug"></i> Cinza</span>`;
        }
        return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40"><i class="fas fa-plug"></i> ${conector}</span>`;
    }

    // Cálculo de DESCARGA NA GRUA (100% -> 0% em 72h)
    function calcularStatusDescarga(instaladaIso) {
        if (!instaladaIso) {
            return {
                percentualRestante: 100,
                textoUso: '0h 00m',
                textoRestante: '72h restantes',
                nivel: 'ok'
            };
        }
        const inicio = new Date(instaladaIso).getTime();
        const usoMs = Math.max(0, Date.now() - inicio);
        const restanteMs = Math.max(0, MS_CICLO_PADRAO - usoMs);

        const percentualRestante = Math.max(0, Math.min(100, Math.round((restanteMs / MS_CICLO_PADRAO) * 100)));
        const horasUso = Math.floor(usoMs / 3600000);
        const minsUso = Math.floor((usoMs % 3600000) / 60000);
        const horasRest = Math.floor(restanteMs / 3600000);
        const minsRest = Math.floor((restanteMs % 3600000) / 60000);

        let nivel = 'ok';
        if (restanteMs === 0 || percentualRestante <= 15) nivel = 'critico';
        else if (percentualRestante <= 35) nivel = 'alerta';

        return {
            percentualRestante,
            textoUso: `${horasUso}h ${String(minsUso).padStart(2, '0')}m em uso`,
            textoRestante: restanteMs === 0 ? 'VENCIDA — TROCAR AGORA' : `${horasRest}h ${String(minsRest).padStart(2, '0')}m restantes`,
            nivel
        };
    }

    // ==================== CACHE LOCAL E FILA OFFLINE ====================
    function salvarCacheLocal() {
        try {
            localStorage.setItem(KEY_CACHE_BAT, JSON.stringify({
                baterias: bateriasCache,
                gruas: gruasAtivasCache,
                salvoEm: Date.now()
            }));
        } catch (e) {}
    }

    function carregarCacheLocal() {
        try {
            const raw = JSON.parse(localStorage.getItem(KEY_CACHE_BAT) || 'null');
            if (raw && Array.isArray(raw.baterias)) {
                bateriasCache = raw.baterias;
                gruasAtivasCache = Array.isArray(raw.gruas) ? raw.gruas : [];
                return true;
            }
        } catch (e) {}
        return false;
    }

    function lerFilaOffline() {
        try {
            const arr = JSON.parse(localStorage.getItem(KEY_FILA_BAT) || '[]');
            return Array.isArray(arr) ? arr : [];
        } catch (e) {
            return [];
        }
    }

    function salvarFilaOffline(fila) {
        try {
            localStorage.setItem(KEY_FILA_BAT, JSON.stringify(fila));
        } catch (e) {}
        renderizarBannerPendenciasApp();
        if (typeof window.atualizarBadgeSyncGlobal === 'function') {
            window.atualizarBadgeSyncGlobal();
        }
    }

    function enfileirarOperacaoOffline(op) {
        const fila = lerFilaOffline();
        fila.push({
            id_local: 'bat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
            criado_em: new Date().toISOString(),
            ...op
        });
        salvarFilaOffline(fila);
    }

    window.getPendenciasBateriasOffline = function() {
        return lerFilaOffline().length;
    };

    function renderizarBannerPendenciasApp() {
        const container = document.getElementById('listaAppBatGruas');
        if (!container) return;

        let banner = document.getElementById('bannerSyncBatOffline');
        const qtd = lerFilaOffline().length;

        if (qtd === 0) {
            if (banner) banner.remove();
            return;
        }

        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'bannerSyncBatOffline';
            banner.className = 'mb-3 p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-between gap-2 text-xs text-amber-200';
            container.parentNode.insertBefore(banner, container);
        }

        banner.innerHTML = `
            <div class="flex items-center gap-2">
                <i class="fas fa-cloud-upload-alt text-amber-400 text-sm"></i>
                <span><strong>${qtd}</strong> lançamento(s) salvo(s) offline aguardando sincronização.</span>
            </div>
            <button type="button" onclick="sincronizarBateriasOffline(true)" class="px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-extrabold text-[11px] shrink-0 active:scale-95">
                Sincronizar
            </button>
        `;
    }

    async function executarOperacaoNoSupabase(client, op) {
        if (op.acao === 'TROCA') {
            const { error: errInst } = await client.from('campo_baterias').update(op.updInst).eq('id', op.batInstId);
            if (errInst) throw errInst;

            if (op.batRetId && op.updRet) {
                const { error: errRet } = await client.from('campo_baterias').update(op.updRet).eq('id', op.batRetId);
                if (errRet) throw errRet;
            }

            const { error: errMov } = await client.from('campo_baterias_movimentacoes').insert([op.movPayload]);
            if (errMov) throw errMov;
        } else if (op.acao === 'ENVIO_ALMOX') {
            const { error: errUpd } = await client.from('campo_baterias').update(op.updBat).eq('id', op.batId);
            if (errUpd) throw errUpd;

            const { error: errMov } = await client.from('campo_baterias_movimentacoes').insert([op.movPayload]);
            if (errMov) throw errMov;
        }
    }

    window.sincronizarBateriasOffline = async function(feedback = false) {
        if (sincronizandoAgora) return { sincronizados: 0, pendentes: lerFilaOffline().length };
        const fila = lerFilaOffline();
        if (fila.length === 0) {
            if (feedback) notificarApp('Nenhuma pendência de baterias para sincronizar.', 'info');
            return { sincronizados: 0, pendentes: 0 };
        }
        if (!navigator.onLine) {
            if (feedback) notificarApp('Sem internet no momento. Os dados seguem salvos no aparelho.', 'warning');
            return { sincronizados: 0, pendentes: fila.length };
        }

        const client = getClient();
        if (!client) return { sincronizados: 0, pendentes: fila.length };

        sincronizandoAgora = true;
        const restantes = [];
        let enviados = 0;

        try {
            for (const op of fila) {
                try {
                    await executarOperacaoNoSupabase(client, op);
                    enviados++;
                } catch (err) {
                    console.warn('[App Baterias Sync] Falha ao sincronizar item:', op.id_local, err);
                    restantes.push(op);
                }
            }

            salvarFilaOffline(restantes);

            if (enviados > 0) {
                notificarApp(`${enviados} lançamento(s) de bateria sincronizado(s)!`, 'success');
                await window.carregarDadosBateriasApp(false);
            } else if (feedback && restantes.length > 0) {
                notificarApp('Não foi possível sincronizar agora. Tentaremos novamente quando o sinal estabilizar.', 'warning');
            }
        } finally {
            sincronizandoAgora = false;
        }

        return { sincronizados: enviados, pendentes: restantes.length };
    };

    // Dispara sincronização automática sempre que a internet voltar
    window.addEventListener('online', () => {
        if (lerFilaOffline().length > 0) {
            window.sincronizarBateriasOffline(false);
        }
    });

    // ==================== INICIALIZAÇÃO ====================
    window.initCampoControleBaterias = async function() {
        if (timerAtualizacaoApp) clearInterval(timerAtualizacaoApp);

        // Renderiza imediatamente do cache local (abertura instantânea offline)
        if (carregarCacheLocal()) {
            atualizarKPIsApp();
            window.renderizarPainelGruasApp();
            renderizarTransitoApp();
            renderizarBannerPendenciasApp();
        }

        // Se estiver online e houver pendências, sincroniza primeiro antes de baixar do servidor
        if (navigator.onLine && lerFilaOffline().length > 0) {
            await window.sincronizarBateriasOffline(false);
        }

        await window.carregarDadosBateriasApp(false);

        timerAtualizacaoApp = setInterval(() => {
            if (window.__paginaAtualApp !== 'campo_controle_baterias') {
                clearInterval(timerAtualizacaoApp);
                return;
            }
            window.renderizarPainelGruasApp();
            renderizarTransitoApp();
            atualizarKPIsApp();
            renderizarBannerPendenciasApp();
        }, 60000);
    };

    window.carregarDadosBateriasApp = async function(feedback = false) {
        if (!navigator.onLine) {
            renderizarBannerPendenciasApp();
            if (feedback) notificarApp('Sem internet. Exibindo dados salvos no aparelho.', 'warning');
            return;
        }

        // Evita sobrescrever cache local se ainda houver fila pendente
        if (lerFilaOffline().length > 0) {
            await window.sincronizarBateriasOffline(false);
            if (lerFilaOffline().length > 0) {
                renderizarBannerPendenciasApp();
                return;
            }
        }

        const client = getClient();
        if (!client) return;

        const filialId = getFilialAtual();

        try {
            let qBat = client.from('campo_baterias').select('*').order('codigo', { ascending: true });
            let qGruas = client
                .from('frotas_documentos')
                .select('placa, apelido, tipo_veiculo, ativo, data_fim')
                .ilike('tipo_veiculo', 'Grua')
                .eq('ativo', true)
                .is('data_fim', null)
                .order('apelido', { ascending: true });

            if (filialId) {
                qBat = qBat.eq('filial_id', filialId);
                if (!isNaN(parseInt(filialId, 10))) {
                    qGruas = qGruas.eq('filial_id', parseInt(filialId, 10));
                }
            }

            const [resBat, resGruas] = await Promise.all([qBat, qGruas]);
            if (resBat.error) throw resBat.error;

            bateriasCache = resBat.data || [];

            const gruasSet = new Set();
            if (!resGruas.error && resGruas.data) {
                resGruas.data.forEach(g => {
                    const apelido = (g.apelido || '').trim().toUpperCase();
                    const placa = (g.placa || '').trim().toUpperCase();
                    const ident = (apelido && placa && apelido !== placa) ? `${apelido} (${placa})` : (apelido || placa);
                    if (ident) gruasSet.add(ident);
                });
            }
            bateriasCache.forEach(b => {
                if (b.grua_atual) gruasSet.add(String(b.grua_atual).trim().toUpperCase());
            });
            gruasAtivasCache = [...gruasSet].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));

            salvarCacheLocal();
            atualizarKPIsApp();
            window.renderizarPainelGruasApp();
            renderizarTransitoApp();
            renderizarBannerPendenciasApp();

            if (feedback) notificarApp('Status atualizado!', 'info');
        } catch (err) {
            console.error('[App Baterias] Erro:', err);
            if (feedback) notificarApp('Erro ao atualizar: ' + (err.message || err), 'error');
        }
    };

    // ==================== ABAS ====================
    window.alternarAbaBateriasApp = function(aba) {
        const paneGruas = document.getElementById('paneAppBatGruas');
        const paneTransito = document.getElementById('paneAppBatTransito');
        const tabGruas = document.getElementById('tabAppBatGruas');
        const tabTransito = document.getElementById('tabAppBatTransito');

        if (aba === 'transito') {
            paneGruas?.classList.add('hidden');
            paneTransito?.classList.remove('hidden');
            tabGruas?.classList.remove('bg-emerald-600', 'text-white');
            tabGruas?.classList.add('bg-transparent', 'text-slate-300');
            tabTransito?.classList.remove('bg-transparent', 'text-slate-300');
            tabTransito?.classList.add('bg-emerald-600', 'text-white');
        } else {
            paneTransito?.classList.add('hidden');
            paneGruas?.classList.remove('hidden');
            tabTransito?.classList.remove('bg-emerald-600', 'text-white');
            tabTransito?.classList.add('bg-transparent', 'text-slate-300');
            tabGruas?.classList.remove('bg-transparent', 'text-slate-300');
            tabGruas?.classList.add('bg-emerald-600', 'text-white');
        }
    };

    // ==================== KPIs ====================
    function atualizarKPIsApp() {
        const instaladas = bateriasCache.filter(b => b.status === 'INSTALADA');
        const transito = bateriasCache.filter(b => b.status === 'EM_TRANSITO');
        const estoque = bateriasCache.filter(b => b.status === 'ESTOQUE');
        const urgentes = instaladas.filter(b => calcularStatusDescarga(b.instalada_em || b.updated_at || b.created_at).nivel === 'critico').length;

        const setTxt = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setTxt('kpiAppBatGruas', gruasAtivasCache.length);
        setTxt('kpiAppBatUrgentes', urgentes);
        setTxt('kpiAppBatTransito', transito.length);
        setTxt('kpiAppBatEstoque', estoque.length);

        const badge = document.getElementById('badgeAppBatTransito');
        if (badge) {
            if (transito.length > 0) {
                badge.textContent = transito.length;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }
    }

    // ==================== ABA 1: PAINEL DAS GRUAS (DESCARGA 72H) ====================
    window.renderizarPainelGruasApp = function() {
        const container = document.getElementById('listaAppBatGruas');
        if (!container) return;

        const termo = (document.getElementById('filtroAppBatGruas')?.value || '').trim().toLowerCase();

        const cardsData = gruasAtivasCache.map(nomeGrua => {
            const bats = bateriasCache.filter(b =>
                b.status === 'INSTALADA' &&
                String(b.grua_atual || '').trim().toUpperCase() === nomeGrua
            );

            let menorPercentual = 101;
            bats.forEach(b => {
                const st = calcularStatusDescarga(b.instalada_em || b.updated_at || b.created_at);
                if (st.percentualRestante < menorPercentual) menorPercentual = st.percentualRestante;
            });

            return {
                nomeGrua,
                baterias: bats,
                menorPercentual: bats.length > 0 ? menorPercentual : 999
            };
        }).filter(item => {
            if (!termo) return true;
            const matchGrua = item.nomeGrua.toLowerCase().includes(termo);
            const matchBat = item.baterias.some(b => `${b.codigo} ${b.tipo_conector || ''}`.toLowerCase().includes(termo));
            return matchGrua || matchBat;
        }).sort((a, b) => a.menorPercentual - b.menorPercentual);

        if (cardsData.length === 0) {
            container.innerHTML = `
                <div class="bg-slate-900/70 border border-slate-800 rounded-xl p-8 text-center text-slate-400 text-xs">
                    <i class="fas fa-truck-loading text-3xl text-slate-600 mb-2 block"></i>
                    Nenhuma grua encontrada.
                </div>
            `;
            return;
        }

        container.innerHTML = cardsData.map(item => {
            const semBat = item.baterias.length === 0;
            const bordaCard = semBat
                ? 'border-slate-700/70 bg-slate-900/70'
                : (item.menorPercentual <= 15
                    ? 'border-rose-500/70 bg-rose-950/20'
                    : (item.menorPercentual <= 35 ? 'border-amber-500/60 bg-amber-950/15' : 'border-emerald-500/40 bg-slate-900/90'));

            const batsHtml = semBat
                ? `<div class="rounded-lg bg-slate-950/60 border border-dashed border-slate-700 p-3 text-center text-xs text-slate-400">Sem bateria vinculada</div>`
                : item.baterias.map(b => {
                    const inicioUso = b.instalada_em || b.updated_at || b.created_at;
                    const st = calcularStatusDescarga(inicioUso);
                    const prevTroca = b.previsao_troca_em || (inicioUso ? new Date(new Date(inicioUso).getTime() + MS_CICLO_PADRAO).toISOString() : null);

                    const corBarra = st.nivel === 'critico' ? 'bg-rose-500' : (st.nivel === 'alerta' ? 'bg-amber-500' : 'bg-emerald-500');
                    const corTexto = st.nivel === 'critico' ? 'text-rose-400' : (st.nivel === 'alerta' ? 'text-amber-300' : 'text-emerald-400');

                    return `
                        <div class="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-2">
                            <div class="flex items-center justify-between gap-2">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="font-extrabold text-white text-sm">${b.codigo}</span>
                                    ${renderBadgeConector(b.tipo_conector)}
                                </div>
                                <span class="text-xs font-extrabold ${corTexto}">${st.percentualRestante}%</span>
                            </div>

                            <div class="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                                <div class="${corBarra} h-full transition-all" style="width:${st.percentualRestante}%"></div>
                            </div>

                            <div class="flex justify-between text-[11px]">
                                <span class="text-slate-400">${st.textoUso}</span>
                                <span class="font-bold ${corTexto}">${st.textoRestante}</span>
                            </div>

                            <div class="flex justify-between text-[10px] text-slate-400 pt-1.5 border-t border-slate-800/80">
                                <span>Colocada: <strong class="text-slate-200">${formatarDataHora(inicioUso)}</strong></span>
                                <span>Trocar em: <strong class="${corTexto}">${formatarDataHora(prevTroca)}</strong></span>
                            </div>
                        </div>
                    `;
                }).join('');

            return `
                <div class="rounded-2xl border ${bordaCard} p-3.5 space-y-3 shadow">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2 min-w-0">
                            <div class="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                                <i class="fas fa-truck-loading text-xs"></i>
                            </div>
                            <h3 class="text-sm font-extrabold text-white truncate">${item.nomeGrua}</h3>
                        </div>
                        <button type="button" onclick="abrirModalTrocaBateriaApp('${item.nomeGrua}')" class="px-3 py-1.5 rounded-lg bg-blue-600 active:scale-95 text-white text-xs font-bold shrink-0">
                            <i class="fas fa-exchange-alt mr-1"></i>${semBat ? 'Instalar' : 'Trocar'}
                        </button>
                    </div>
                    <div class="space-y-2">${batsHtml}</div>
                </div>
            `;
        }).join('');
    };

    // ==================== ABA 2: EM TRÂNSITO ====================
    function renderizarTransitoApp() {
        const container = document.getElementById('listaAppBatTransito');
        if (!container) return;

        const lista = bateriasCache
            .filter(b => b.status === 'EM_TRANSITO')
            .sort((a, b) => new Date(b.enviado_transito_em || b.updated_at || 0) - new Date(a.enviado_transito_em || a.updated_at || 0));

        if (lista.length === 0) {
            container.innerHTML = `
                <div class="bg-slate-900/70 border border-slate-800 rounded-xl p-8 text-center text-slate-400 text-xs">
                    <i class="fas fa-truck-moving text-3xl text-slate-600 mb-2 block"></i>
                    Nenhuma bateria em trânsito no momento.
                </div>
            `;
            return;
        }

        container.innerHTML = lista.map(b => `
            <div class="rounded-2xl border border-cyan-500/40 bg-slate-900/90 p-3.5 space-y-2.5 shadow">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-sm font-extrabold text-white">${b.codigo}</span>
                        ${renderBadgeConector(b.tipo_conector)}
                    </div>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                        EM TRÂNSITO • ${calcularTempoDecorrido(b.enviado_transito_em || b.updated_at)}
                    </span>
                </div>
                <div class="grid grid-cols-2 gap-2 text-xs bg-slate-950/70 rounded-xl p-2.5 border border-slate-800">
                    <div>
                        <span class="text-[10px] text-slate-500 block">Retirou (Campo)</span>
                        <strong class="text-white">${b.retirado_por || b.enviado_carga_por || '-'}</strong>
                    </div>
                    <div>
                        <span class="text-[10px] text-slate-500 block">Quem está levando</span>
                        <strong class="text-cyan-300">${b.transportador_por || '-'}</strong>
                    </div>
                    <div>
                        <span class="text-[10px] text-slate-500 block">Origem</span>
                        <strong class="text-blue-300">${b.origem_transito || 'Campo'}</strong>
                    </div>
                    <div>
                        <span class="text-[10px] text-slate-500 block">Enviado em</span>
                        <strong class="text-slate-300">${formatarDataHora(b.enviado_transito_em || b.updated_at)}</strong>
                    </div>
                </div>
            </div>
        `).join('');
    }

    // ==================== MODAIS ====================
    function abrirModalBatApp(id) {
        if (typeof window.appVibrate === 'function') window.appVibrate(15);
        const el = document.getElementById(id);
        if (el) el.style.display = 'flex';
    }

    window.fecharModalBatApp = function(id) {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    };

    // ==================== MODAL: TROCA DE BATERIA NA GRUA ====================
    window.aoSelecionarGruaNaTrocaApp = function() {
        const gruaSel = document.getElementById('appTrocaGrua')?.value || '';
        const selRet = document.getElementById('appTrocaBatRetirada');
        if (!selRet || !gruaSel) return;

        const batNaGrua = bateriasCache.find(b =>
            b.status === 'INSTALADA' &&
            String(b.grua_atual || '').trim().toUpperCase() === gruaSel.toUpperCase()
        );
        if (batNaGrua) selRet.value = batNaGrua.id;
    };

    window.abrirModalTrocaBateriaApp = function(gruaPreSelecionada = '') {
        const selGrua = document.getElementById('appTrocaGrua');
        const selRet = document.getElementById('appTrocaBatRetirada');
        const selInst = document.getElementById('appTrocaBatInstalada');

        selGrua.innerHTML = `<option value="">Selecione a grua...</option>` +
            gruasAtivasCache.map(g => `<option value="${g}">${g}</option>`).join('');

        const instaladas = bateriasCache.filter(b => b.status === 'INSTALADA' || b.status === 'MANUTENCAO');
        const disponiveis = bateriasCache.filter(b => b.status === 'ESTOQUE');

        selRet.innerHTML = `<option value="">Nenhuma / Não cadastrada</option>` +
            instaladas.map(b => `<option value="${b.id}">${b.codigo}${b.tipo_conector ? ' [' + b.tipo_conector + ']' : ''} (${b.grua_atual || 'Sem grua'})</option>`).join('');

        selInst.innerHTML = `<option value="">Selecione a bateria pronta...</option>` +
            disponiveis.map(b => `<option value="${b.id}">${b.codigo}${b.tipo_conector ? ' [' + b.tipo_conector + ']' : ''} — ${b.amperagem || ''}</option>`).join('');

        document.getElementById('appTrocaRetiradoPor').value = getUsuarioLogadoNome();
        document.getElementById('appTrocaTransportador').value = '';
        document.getElementById('appTrocaHorimetro').value = '';
        document.getElementById('appTrocaMotivo').value = 'Ciclo 72h (Preventiva)';
        document.getElementById('appTrocaObs').value = '';

        if (gruaPreSelecionada) {
            selGrua.value = gruaPreSelecionada;
            window.aoSelecionarGruaNaTrocaApp();
        }

        abrirModalBatApp('modalAppBatTroca');
    };

    window.salvarTrocaBateriaApp = async function() {
        const client = getClient();
        const grua = document.getElementById('appTrocaGrua').value.trim().toUpperCase();
        const batRetId = document.getElementById('appTrocaBatRetirada').value || null;
        const batInstId = document.getElementById('appTrocaBatInstalada').value || null;
        const retiradoPor = document.getElementById('appTrocaRetiradoPor').value.trim();
        const transportador = document.getElementById('appTrocaTransportador').value.trim();
        const horimetro = document.getElementById('appTrocaHorimetro').value;
        const motivo = document.getElementById('appTrocaMotivo').value;
        const obs = document.getElementById('appTrocaObs').value.trim();

        if (!grua || !batInstId) {
            notificarApp('Selecione a Grua e a Bateria Instalada.', 'warning');
            return;
        }
        if (batRetId && (!retiradoPor || !transportador)) {
            notificarApp('Informe quem retirou e quem está levando a bateria ao almoxarifado.', 'warning');
            return;
        }

        const btn = document.getElementById('btnSalvarTrocaApp');
        if (btn) btn.disabled = true;

        const batRet = batRetId ? bateriasCache.find(b => b.id === batRetId) : null;
        const batInst = bateriasCache.find(b => b.id === batInstId);
        const agora = new Date();
        const proxTroca = new Date(agora.getTime() + MS_CICLO_PADRAO);
        const usuario = getUsuarioLogadoNome();

        const updInst = {
            status: 'INSTALADA',
            grua_atual: grua,
            instalada_em: agora.toISOString(),
            previsao_troca_em: proxTroca.toISOString(),
            inicio_carga_em: null,
            previsao_fim_carga_em: null,
            enviado_transito_em: null,
            origem_transito: null,
            updated_at: agora.toISOString()
        };

        const updRet = batRetId ? {
            status: 'EM_TRANSITO',
            grua_atual: null,
            instalada_em: null,
            previsao_troca_em: null,
            inicio_carga_em: null,
            previsao_fim_carga_em: null,
            retirado_por: retiradoPor || usuario,
            transportador_por: transportador,
            enviado_transito_em: agora.toISOString(),
            origem_transito: grua,
            recebido_por: null,
            recebido_em: null,
            enviado_carga_por: retiradoPor || usuario,
            updated_at: agora.toISOString()
        } : null;

        const movPayload = {
            filial_id: getFilialAtual(),
            tipo: 'TROCA_GRUA',
            grua,
            bateria_retirada_id: batRetId,
            bateria_retirada_codigo: batRet ? batRet.codigo : null,
            bateria_instalada_id: batInstId,
            bateria_instalada_codigo: batInst ? batInst.codigo : null,
            enviado_por: retiradoPor || usuario,
            retirado_por: retiradoPor || usuario,
            transportador_por: transportador || null,
            responsavel_troca: retiradoPor || usuario,
            horimetro_grua: horimetro ? parseFloat(horimetro) : null,
            motivo,
            observacoes: obs || (batRetId ? 'Troca lançada via App. Bateria retirada enviada ao almoxarifado.' : 'Instalação lançada via App.'),
            data_movimentacao: agora.toISOString()
        };

        const operacao = { acao: 'TROCA', batInstId, updInst, batRetId, updRet, movPayload };

        // Atualiza imediatamente o cache local (funciona online e offline)
        if (batInst) Object.assign(batInst, updInst);
        if (batRet && updRet) Object.assign(batRet, updRet);
        salvarCacheLocal();
        atualizarKPIsApp();
        window.renderizarPainelGruasApp();
        renderizarTransitoApp();

        try {
            if (navigator.onLine && client) {
                await executarOperacaoNoSupabase(client, operacao);
                window.fecharModalBatApp('modalAppBatTroca');
                notificarApp(`Troca registrada na ${grua}!`);
                await window.carregarDadosBateriasApp(false);
            } else {
                enfileirarOperacaoOffline(operacao);
                window.fecharModalBatApp('modalAppBatTroca');
                notificarApp(`Salvo OFFLINE! Será sincronizado quando houver internet.`, 'warning');
            }
        } catch (err) {
            // Se falhou por instabilidade de rede, guarda na fila offline
            enfileirarOperacaoOffline(operacao);
            window.fecharModalBatApp('modalAppBatTroca');
            notificarApp(`Sem sinal estável: salvo na fila offline para sincronizar depois.`, 'warning');
        } finally {
            if (btn) btn.disabled = false;
        }
    };

    // ==================== MODAL: ENVIAR P/ ALMOXARIFADO (AVULSO) ====================
    window.abrirModalEnviarAlmoxApp = function() {
        const sel = document.getElementById('appEnvioBatSelect');
        const elegiveis = bateriasCache.filter(b => b.status !== 'EM_TRANSITO' && b.status !== 'CARREGANDO' && b.status !== 'DESCARTADA');

        sel.innerHTML = `<option value="">Selecione a bateria...</option>` +
            elegiveis.map(b => `<option value="${b.id}">${b.codigo}${b.tipo_conector ? ' [' + b.tipo_conector + ']' : ''} (${b.status}${b.grua_atual ? ' / ' + b.grua_atual : ''})</option>`).join('');

        document.getElementById('appEnvioRetiradoPor').value = getUsuarioLogadoNome();
        document.getElementById('appEnvioTransportador').value = '';
        document.getElementById('appEnvioObs').value = '';

        abrirModalBatApp('modalAppBatEnvio');
    };

    window.salvarEnvioAlmoxApp = async function() {
        const client = getClient();
        const batId = document.getElementById('appEnvioBatSelect').value;
        const retiradoPor = document.getElementById('appEnvioRetiradoPor').value.trim();
        const transportador = document.getElementById('appEnvioTransportador').value.trim();
        const obs = document.getElementById('appEnvioObs').value.trim();

        if (!batId || !retiradoPor || !transportador) {
            notificarApp('Selecione a bateria, quem retirou e quem está levando.', 'warning');
            return;
        }

        const btn = document.getElementById('btnSalvarEnvioApp');
        if (btn) btn.disabled = true;

        const bat = bateriasCache.find(b => b.id === batId);
        const agora = new Date();

        const updBat = {
            status: 'EM_TRANSITO',
            grua_atual: null,
            instalada_em: null,
            previsao_troca_em: null,
            inicio_carga_em: null,
            previsao_fim_carga_em: null,
            retirado_por: retiradoPor,
            transportador_por: transportador,
            enviado_transito_em: agora.toISOString(),
            origem_transito: bat?.grua_atual || 'Campo / Avulso',
            recebido_por: null,
            recebido_em: null,
            enviado_carga_por: retiradoPor,
            updated_at: agora.toISOString()
        };

        const movPayload = {
            filial_id: getFilialAtual(),
            tipo: 'ENVIO_TRANSITO',
            grua: bat?.grua_atual || null,
            bateria_retirada_id: batId,
            bateria_retirada_codigo: bat?.codigo || null,
            enviado_por: retiradoPor,
            retirado_por: retiradoPor,
            transportador_por: transportador,
            responsavel_troca: retiradoPor,
            data_movimentacao: agora.toISOString(),
            observacoes: obs || `Enviada ao almoxarifado via App por ${retiradoPor} (Transp: ${transportador}).`
        };

        const operacao = { acao: 'ENVIO_ALMOX', batId, updBat, movPayload };

        // Atualiza imediatamente o cache local
        if (bat) Object.assign(bat, updBat);
        salvarCacheLocal();
        atualizarKPIsApp();
        window.renderizarPainelGruasApp();
        renderizarTransitoApp();

        try {
            if (navigator.onLine && client) {
                await executarOperacaoNoSupabase(client, operacao);
                window.fecharModalBatApp('modalAppBatEnvio');
                notificarApp(`Bateria ${bat?.codigo || ''} enviada ao almoxarifado!`);
                await window.carregarDadosBateriasApp(false);
            } else {
                enfileirarOperacaoOffline(operacao);
                window.fecharModalBatApp('modalAppBatEnvio');
                notificarApp(`Salvo OFFLINE! Será sincronizado quando houver internet.`, 'warning');
            }
        } catch (err) {
            enfileirarOperacaoOffline(operacao);
            window.fecharModalBatApp('modalAppBatEnvio');
            notificarApp(`Sem sinal estável: salvo na fila offline para sincronizar depois.`, 'warning');
        } finally {
            if (btn) btn.disabled = false;
        }
    };
})();