// ==================== modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas.js (APP MOBILE NATIVO + QR EXPRESSO + OFFLINE) ====================
(function () {
    const KEY_CACHE_CAMPO = 'serranalog_epi_offline_cache_v2';
    const KEY_CACHE_REQS = 'serranalog_entregas_reqs_cache_v1';
    const KEY_FILA_CAMPO = 'serranalog_epi_offline_fila_v1';

    let abaAtivaApp = 'pendentes';
    let origemFiltroApp = 'TODOS';
    let categoriaEpiAtiva = 'EPI';

    let requisicoesOnline = [];
    let pecasOnline = [];
    let gruposVisiveisCache = [];

    // Avaliação de item da fila
    let grupoFilaAtual = null;
    let itensAprovadosFilaPendenteSig = [];
    let operacaoFilaOfflinePendente = null;

    // Entrega Expressa (QR Code)
    let itensExpressosApp = [];
    let html5QrScannerApp = null;
    let modoCameraExpressa = null;
    let bloqueioLeituraQr = false;

    // Nova Entrega EPI (Offline)
    let itensNovaEntrega = [];
    let pecaSelecionadaApp = null;

    // Canvas Nova Entrega
    let cColab = null, ctxColab = null, drawColab = false, hasColab = false;
    let cEnt = null, ctxEnt = null, drawEnt = false, hasEnt = false;

    // Canvas Fila Online/Offline
    let fcColab = null, fctxColab = null, fdrawColab = false, fhasColab = false;
    let fcEnt = null, fctxEnt = null, fdrawEnt = false, fhasEnt = false;

    // ==================== STORAGE LOCAL ====================
    function lerCacheCampo() {
        try {
            return JSON.parse(localStorage.getItem(KEY_CACHE_CAMPO) || 'null') || {
                atualizado_em: null,
                pecas: [],
                colaboradores: []
            };
        } catch (e) {
            return { atualizado_em: null, pecas: [], colaboradores: [] };
        }
    }

    function salvarCacheCampo(dados) {
        try {
            localStorage.setItem(KEY_CACHE_CAMPO, JSON.stringify(dados));
        } catch (e) {
            console.warn('[AppEntregas] Erro ao salvar cache de campo:', e);
        }
    }

    function lerCacheRequisicoes() {
        try {
            return JSON.parse(localStorage.getItem(KEY_CACHE_REQS) || 'null') || {
                atualizado_em: null,
                requisicoes: []
            };
        } catch (e) {
            return { atualizado_em: null, requisicoes: [] };
        }
    }

    function salvarCacheRequisicoes(lista) {
        try {
            localStorage.setItem(KEY_CACHE_REQS, JSON.stringify({
                atualizado_em: new Date().toISOString(),
                requisicoes: lista || []
            }));
        } catch (e) {
            console.warn('[AppEntregas] Erro ao salvar cache de requisições:', e);
        }
    }

    function lerFilaCampo() {
        try {
            return JSON.parse(localStorage.getItem(KEY_FILA_CAMPO) || '[]');
        } catch (e) {
            return [];
        }
    }

    function salvarFilaCampo(fila) {
        localStorage.setItem(KEY_FILA_CAMPO, JSON.stringify(fila));
        atualizarStatusRedeUI();
    }

    function base64ParaBlob(base64, mimeType) {
        const byteChars = atob(base64.split(',')[1]);
        const byteNums = new Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) byteNums[i] = byteChars.charCodeAt(i);
        return new Blob([new Uint8Array(byteNums)], { type: mimeType });
    }

    function obterIniciais(nome) {
        const partes = (nome || 'SL').trim().split(/\s+/);
        if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
        return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
    }

    function extrairCategoriaPeca(p) {
        const catBruta = (p.categoria || p.grupo || p.tipo || p.subcategoria || p.classificacao || '').toString().trim();
        return catBruta || 'GERAL';
    }

    function ehItemEPI(p) {
        if (!p) return false;
        if (p.eh_epi === true || p.is_epi === true) return true;
        if (p.ca && String(p.ca).trim() !== '') return true;
        if (p.numero_ca && String(p.numero_ca).trim() !== '') return true;

        const texto = [
            p.categoria,
            p.tipo,
            p.grupo,
            p.subcategoria,
            p.classificacao,
            p.localizacao
        ].map(v => String(v || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')).join(' ');

        return (
            texto.includes('EPI') ||
            texto.includes('E.P.I') ||
            texto.includes('PROTECAO') ||
            texto.includes('SEGURANCA') ||
            texto.includes('UNIFORME')
        );
    }

    function mapearPecasParaCache(lista) {
        return (lista || []).map(p => ({
            id: p.id,
            codigo: p.codigo || 'S/N',
            nome: p.nome,
            unidade: p.unidade || 'UN',
            localizacao: p.localizacao || '',
            categoria: extrairCategoriaPeca(p),
            is_epi: ehItemEPI(p),
            quantidade: parseFloat(p.quantidade || 0),
            preco_medio: parseFloat(p.preco_medio || 0)
        }));
    }

    // ==================== INICIALIZAÇÃO ====================
    window.renderizarAlmoxarifadoEntregas = async function () {
        const cacheCampo = lerCacheCampo();
        const cacheReqs = lerCacheRequisicoes();
        if (cacheCampo.pecas && cacheCampo.pecas.length > 0) {
            pecasOnline = cacheCampo.pecas;
        }
        if (cacheReqs.requisicoes && cacheReqs.requisicoes.length > 0) {
            requisicoesOnline = cacheReqs.requisicoes;
        }

        atualizarStatusRedeUI();
        atualizarContadoresUI();
        atualizarAbasUI();
        renderizarCardsEntregas();

        if (navigator.onLine) {
            await carregarFilaOnlineApp(true);
        }
    };

    function atualizarContadoresUI() {
        const todosGrupos = agruparOnline(requisicoesOnline);
        const hojeStr = new Date().toLocaleDateString('pt-BR');
        const qtdPend = todosGrupos.filter(g => g.status === 'Pendente').length;
        const qtdHoje = todosGrupos.filter(g => g.status === 'Aprovado' && g.data && new Date(g.data).toLocaleDateString('pt-BR') === hojeStr).length;

        const badgeFila = document.getElementById('badgeFilaApp');
        const kpiPend = document.getElementById('kpiAppPendentes');
        const kpiHoje = document.getElementById('kpiAppHoje');
        if (badgeFila) badgeFila.innerText = qtdPend;
        if (kpiPend) kpiPend.innerText = qtdPend;
        if (kpiHoje) kpiHoje.innerText = qtdHoje;
    }

    function atualizarStatusRedeUI() {
        const dot = document.getElementById('appNetDot');
        const lbl = document.getElementById('appNetLabel');
        const info = document.getElementById('appCacheInfo');
        const banner = document.getElementById('appSyncBanner');
        const syncCount = document.getElementById('appSyncCount');
        const badgeOff = document.getElementById('badgeOfflineApp');
        const kpiOff = document.getElementById('kpiAppOffline');
        if (!dot) return;

        const online = navigator.onLine;
        dot.classList.toggle('offline', !online);
        if (lbl) lbl.innerText = online ? 'Online (Auto-Cache)' : 'Offline (Modo Campo)';

        const cache = lerCacheCampo();
        const cacheReqs = lerCacheRequisicoes();
        const qtdPendentesSalvos = agruparOnline(cacheReqs.requisicoes || []).filter(g => g.status === 'Pendente').length;

        if (info) {
            if (cache.atualizado_em) {
                const dt = new Date(cache.atualizado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
                const qtdEpis = cache.pecas.filter(p => p.is_epi).length;
                info.innerText = `Salvo ${dt} • ${qtdPendentesSalvos} fila • ${qtdEpis} EPIs`;
            } else {
                info.innerText = 'Sincronizando dados para uso offline...';
            }
        }

        const fila = lerFilaCampo();
        if (badgeOff) badgeOff.innerText = fila.length;
        if (kpiOff) kpiOff.innerText = fila.length;
        if (syncCount) syncCount.innerText = fila.length;
        if (banner) banner.style.display = fila.length > 0 ? 'flex' : 'none';
    }

    // ==================== BAIXAR DADOS MANUALMENTE ====================
    window.baixarDadosCampoOffline = async function () {
        if (!navigator.onLine) {
            Swal.fire('Sem Internet', 'Conecte-se à internet para atualizar o pacote offline. Você ainda pode entregar os pedidos já salvos no telefone.', 'info');
            return;
        }

        Swal.fire({ title: 'Salvando tudo offline...', text: 'Baixando fila pendente, EPIs e colaboradores.', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

        try {
            await carregarFilaOnlineApp(true);
            const cache = lerCacheCampo();
            const qtdEpis = cache.pecas.filter(p => p.is_epi).length;
            const qtdPend = agruparOnline(requisicoesOnline).filter(g => g.status === 'Pendente').length;

            Swal.fire(
                'Tudo Salvo no Telefone!',
                `${qtdPend} pedido(s) pendente(s), ${qtdEpis} EPI(s) (${cache.pecas.length} itens) e ${cache.colaboradores.length} colaboradores prontos para uso sem internet.`,
                'success'
            );
        } catch (e) {
            console.error('[AppEntregas] Erro ao baixar:', e);
            Swal.fire('Erro', 'Falha ao baixar dados: ' + (e.message || e), 'error');
        }
    };

    // ==================== CARREGAR FILA ONLINE + AUTO-CACHE ====================
    async function carregarFilaOnlineApp(atualizarColaboradores = false) {
        if (!navigator.onLine || !window.supabaseClient) return;

        try {
            const todasPecas = (typeof db !== 'undefined' && db.getPecas) ? (await db.getPecas() || []) : [];
            const pecasMapeadas = mapearPecasParaCache(todasPecas);
            pecasOnline = pecasMapeadas;

            let qColab = window.supabaseClient.from('almoxarifado_requisicoes').select('*').order('id', { ascending: false }).limit(100);
            if (typeof window.aplicarFiltroFilial === 'function') qColab = window.aplicarFiltroFilial(qColab);
            const { data: reqsColab } = await qColab;

            let qOS = window.supabaseClient.from('os_pecas_utilizadas').select('*').order('id', { ascending: false }).limit(100);
            if (typeof window.aplicarFiltroFilial === 'function') qOS = window.aplicarFiltroFilial(qOS);
            const { data: reqsOS } = await qOS;

            const mapaOS = {};
            if (reqsOS && reqsOS.length > 0) {
                const idsOS = [...new Set(reqsOS.map(r => r.os_id).filter(Boolean))];
                if (idsOS.length > 0) {
                    const { data: listaOS } = await window.supabaseClient
                        .from('ordens_servico')
                        .select('id, numero_os, placa')
                        .in('id', idsOS);
                    (listaOS || []).forEach(o => { mapaOS[String(o.id)] = o; });
                }
            }

            const unificadas = [];
            (reqsColab || []).forEach(r => unificadas.push({ ...r, source_table: 'almoxarifado_requisicoes' }));
            (reqsOS || []).forEach(r => {
                const infoOS = mapaOS[String(r.os_id)];
                unificadas.push({
                    ...r,
                    numero_os: infoOS ? (infoOS.numero_os || r.os_id) : r.os_id,
                    placa: infoOS ? (infoOS.placa || r.placa || '') : (r.placa || ''),
                    source_table: 'os_pecas_utilizadas'
                });
            });
            unificadas.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

            const filaPendenteEnvio = lerFilaCampo();
            const idsJaBaixadosOffline = new Map();
            filaPendenteEnvio.forEach(op => {
                if (op.tipo === 'BAIXA_FILA_EXISTENTE' && Array.isArray(op.itens)) {
                    op.itens.forEach(it => {
                        idsJaBaixadosOffline.set(`${it.source_table}_${it.id}`, it.decisao);
                    });
                }
            });

            requisicoesOnline = unificadas.map(r => {
                const statusOffline = idsJaBaixadosOffline.get(`${r.source_table}_${r.id}`);
                return statusOffline ? { ...r, status: statusOffline } : r;
            });

            salvarCacheRequisicoes(requisicoesOnline);

            const cacheAnterior = lerCacheCampo();
            let colaboradoresLista = cacheAnterior.colaboradores || [];

            if (atualizarColaboradores || colaboradoresLista.length === 0) {
                let qColabs = window.supabaseClient
                    .from('rh_colaboradores')
                    .select('id, nome')
                    .eq('status', 'Ativo')
                    .order('nome');
                if (typeof window.aplicarFiltroFilial === 'function') {
                    qColabs = window.aplicarFiltroFilial(qColabs);
                }
                const { data: colabs } = await qColabs;
                if (colabs) {
                    colaboradoresLista = colabs.map(c => c.nome).filter(Boolean);
                }
            }

            salvarCacheCampo({
                atualizado_em: new Date().toISOString(),
                pecas: pecasMapeadas,
                colaboradores: colaboradoresLista
            });

            atualizarStatusRedeUI();
            atualizarContadoresUI();
            renderizarCardsEntregas();
        } catch (e) {
            console.warn('[AppEntregas] Erro ao atualizar online (mantendo cache local):', e);
            atualizarContadoresUI();
            renderizarCardsEntregas();
        }
    }

    function agruparOnline(lista) {
        const map = {};
        (lista || []).forEach(r => {
            const chave = r.source_table === 'almoxarifado_requisicoes'
                ? `${r.created_at}_${r.colaborador_nome}`
                : `${r.created_at}_${r.os_id || r.centro_custo}`;
            if (!map[chave]) {
                map[chave] = {
                    chave,
                    data: r.created_at,
                    origem: r.source_table,
                    titulo: r.source_table === 'almoxarifado_requisicoes'
                        ? (r.colaborador_nome || 'Colaborador')
                        : (r.centro_custo || `O.S #${r.numero_os || r.os_id} ${r.placa ? '• ' + r.placa : ''}`),
                    subtitulo: r.source_table === 'almoxarifado_requisicoes'
                        ? `EPI / Colab • Solicitante: ${r.usuario_solicitante || '-'}`
                        : `Oficina • Mecânico: ${r.mecanico_responsavel || r.mecanico || '-'}`,
                    status: r.status || 'Pendente',
                    itens: []
                };
            }
            if (!r.status || r.status === 'Pendente') map[chave].status = 'Pendente';
            map[chave].itens.push(r);
        });
        return Object.values(map);
    }

    // ==================== ENTREGA EXPRESSA (QR CODE + CÂMERA NATIVA) ====================
    window.abrirEntregaExpressaApp = function () {
        pararCameraExpressa();
        itensExpressosApp = [];

        const inpOS = document.getElementById('appExpInputOS');
        const inpPeca = document.getElementById('appExpInputPeca');
        const btnCamPeca = document.getElementById('appExpBtnCamPeca');
        const btnConf = document.getElementById('appExpBtnConfirmar');
        const resumo = document.getElementById('appExpResumoOS');
        const lista = document.getElementById('appExpListaPecas');

        if (inpOS) { inpOS.value = ''; inpOS.disabled = false; }
        if (inpPeca) { inpPeca.value = ''; inpPeca.disabled = true; inpPeca.placeholder = 'Aguardando O.S...'; }
        if (btnCamPeca) btnCamPeca.disabled = true;
        if (btnConf) btnConf.disabled = true;
        if (resumo) resumo.style.display = 'none';
        if (lista) {
            lista.innerHTML = '<div style="text-align:center; color:#64748b; font-size:0.82rem; padding:18px 8px;">Leia o QR Code ou digite o número da O.S. acima para carregar as peças pendentes.</div>';
        }

        document.getElementById('modalEntregaExpressaApp').style.display = 'flex';
    };

    window.iniciarCameraExpressa = async function (modo) {
        if (typeof Html5Qrcode === 'undefined') {
            Swal.fire('Leitor Indisponível', 'Biblioteca de câmera não carregada. Digite o código manualmente.', 'warning');
            return;
        }

        await pararCameraExpressa();
        modoCameraExpressa = modo;
        bloqueioLeituraQr = false;

        const box = document.getElementById('appQrBox');
        const lbl = document.getElementById('appQrLabel');
        if (lbl) lbl.innerText = modo === 'OS' ? 'Aponte a câmera para o QR Code da O.S.' : 'Aponte a câmera para o código de barras da Peça';
        if (box) box.style.display = 'block';

        try {
            html5QrScannerApp = new Html5Qrcode('appQrReader');
            await html5QrScannerApp.start(
                { facingMode: 'environment' },
                { fps: 10, qrbox: { width: 230, height: 230 } },
                (decodedText) => {
                    if (bloqueioLeituraQr) return;
                    bloqueioLeituraQr = true;
                    setTimeout(() => { bloqueioLeituraQr = false; }, 1600);

                    if (modoCameraExpressa === 'OS') {
                        pararCameraExpressa();
                        processarLeituraOSApp(decodedText);
                    } else {
                        processarLeituraPecaApp(decodedText);
                    }
                }
            );
        } catch (err) {
            console.error('[QR Express]', err);
            pararCameraExpressa();
            Swal.fire('Câmera', 'Não foi possível abrir a câmera. Verifique a permissão do aplicativo ou digite o número.', 'warning');
        }
    };

    window.pararCameraExpressa = async function () {
        const box = document.getElementById('appQrBox');
        if (box) box.style.display = 'none';
        if (html5QrScannerApp) {
            try {
                await html5QrScannerApp.stop();
                await html5QrScannerApp.clear();
            } catch (e) {}
            html5QrScannerApp = null;
        }
    };

    window.processarLeituraOSApp = async function (valorLido) {
        const val = String(valorLido || '').trim().toUpperCase();
        const osIdStr = val.replace('OS-', '').replace(/^0+/, '').trim();
        const inpOS = document.getElementById('appExpInputOS');
        if (inpOS) inpOS.value = val;

        if (!osIdStr || !/^\d+$/.test(osIdStr)) {
            Swal.fire({ toast: true, position: 'top-end', icon: 'error', title: 'Código de O.S. inválido', showConfirmButton: false, timer: 2000 });
            return;
        }

        const numeroLido = parseInt(osIdStr, 10);
        let idsReais = [String(numeroLido)];
        let osInfoObj = null;

        if (navigator.onLine && window.supabaseClient) {
            Swal.fire({ title: 'Buscando O.S...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
            try {
                const { data: osData } = await window.supabaseClient
                    .from('ordens_servico')
                    .select('id, numero_os, placa')
                    .or(`id.eq.${numeroLido},numero_os.eq.${numeroLido}`);

                if (osData && osData.length > 0) {
                    idsReais = osData.map(o => String(o.id));
                    osInfoObj = osData[0];
                }
                await carregarFilaOnlineApp(false);
            } finally {
                Swal.close();
            }
        }

        const pendentes = requisicoesOnline.filter(r =>
            r.source_table === 'os_pecas_utilizadas' &&
            (idsReais.includes(String(r.os_id)) || String(r.numero_os) === String(numeroLido)) &&
            (!r.status || r.status === 'Pendente')
        );

        if (pendentes.length === 0) {
            Swal.fire('Sem Pedidos Pendentes', `A O.S. #${numeroLido} não possui peças pendentes de entrega.`, 'warning');
            return;
        }

        itensExpressosApp = pendentes.map(req => {
            const p = pecasOnline.find(x => String(x.id) === String(req.peca_id));
            const est = p ? parseFloat(p.quantidade || 0) : 0;
            return {
                ...req,
                peca_nome: p ? p.nome : `Peça #${req.peca_id}`,
                peca_codigo: p ? (p.codigo || 'S/N') : 'S/N',
                peca_local: p ? (p.localizacao || 'S/N') : 'S/N',
                estoque_atual: est,
                falta_estoque: est < parseFloat(req.quantidade || 0),
                checked: false
            };
        });

        document.getElementById('appExpOsNum').innerText = `O.S #${osInfoObj ? (osInfoObj.numero_os || osInfoObj.id) : numeroLido}`;
        document.getElementById('appExpOsPlaca').innerText = pendentes[0].placa || (osInfoObj ? osInfoObj.placa : 'Oficina') || 'Oficina';
        document.getElementById('appExpOsMec').innerText = `Mecânico: ${pendentes[0].mecanico_responsavel || pendentes[0].mecanico || '-'}`;
        document.getElementById('appExpResumoOS').style.display = 'block';

        const inpPeca = document.getElementById('appExpInputPeca');
        if (inpPeca) { inpPeca.disabled = false; inpPeca.placeholder = 'Bipe ou digite o código da peça...'; }
        document.getElementById('appExpBtnCamPeca').disabled = false;

        renderizarListaExpressaApp();
    };

    window.processarLeituraPecaApp = function (valorLido) {
        const val = String(valorLido || '').trim().toUpperCase();
        if (!val) return;

        const idx = itensExpressosApp.findIndex(i => !i.checked && String(i.peca_codigo).toUpperCase() === val);
        if (idx === -1) {
            const jaMarcado = itensExpressosApp.some(i => i.checked && String(i.peca_codigo).toUpperCase() === val);
            Swal.fire({
                toast: true, position: 'top-end',
                icon: jaMarcado ? 'info' : 'error',
                title: jaMarcado ? 'Peça já conferida!' : 'Peça não está nesta O.S.',
                showConfirmButton: false, timer: 2000
            });
        } else if (itensExpressosApp[idx].falta_estoque) {
            Swal.fire('Sem Saldo', `Estoque insuficiente para ${itensExpressosApp[idx].peca_nome}.`, 'error');
        } else {
            itensExpressosApp[idx].checked = true;
            Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: `Confirmada: ${itensExpressosApp[idx].peca_nome}`, showConfirmButton: false, timer: 1600 });
            renderizarListaExpressaApp();
            if (itensExpressosApp.every(i => i.checked || i.falta_estoque)) {
                pararCameraExpressa();
            }
        }

        const inpPeca = document.getElementById('appExpInputPeca');
        if (inpPeca) inpPeca.value = '';
    };

    window.toggleItemExpressoApp = function (idx) {
        const item = itensExpressosApp[idx];
        if (!item) return;
        if (!item.checked && item.falta_estoque) {
            Swal.fire('Sem Saldo', `Saldo disponível: ${item.estoque_atual}.`, 'error');
            return;
        }
        item.checked = !item.checked;
        renderizarListaExpressaApp();
    };

    function renderizarListaExpressaApp() {
        const box = document.getElementById('appExpListaPecas');
        const btnConf = document.getElementById('appExpBtnConfirmar');
        if (!box) return;

        box.innerHTML = itensExpressosApp.map((item, idx) => `
            <div class="app-exp-item ${item.checked ? 'checked' : ''}" onclick="toggleItemExpressoApp(${idx})">
                <div style="min-width:0;">
                    <strong style="color:#f8fafc; font-size:0.86rem; display:block;">${item.peca_nome}</strong>
                    <small style="color:#60a5fa; font-family:monospace;">${item.peca_codigo}</small>
                    <small style="color:#94a3b8;"> • Local: ${item.peca_local} • Qtd: <b style="color:#fff;">${item.quantidade}</b></small>
                    ${item.falta_estoque ? `<div style="color:#f87171; font-size:0.72rem; font-weight:700;">Sem saldo (${item.estoque_atual})</div>` : ''}
                </div>
                <div style="flex-shrink:0;">
                    ${item.checked
                        ? '<i class="fas fa-check-circle fa-lg" style="color:#10b981;"></i>'
                        : '<i class="far fa-circle fa-lg" style="color:#64748b;"></i>'}
                </div>
            </div>
        `).join('');

        if (btnConf) btnConf.disabled = !itensExpressosApp.some(i => i.checked);
    }

    window.confirmarEntregaExpressaApp = async function () {
        const marcados = itensExpressosApp.filter(i => i.checked);
        if (marcados.length === 0) return;

        const btn = document.getElementById('appExpBtnConfirmar');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processando...';

        const username = window.currentUser ? window.currentUser.username : 'Almoxarifado';
        const agora = new Date().toISOString();

        // Modo Offline: salva baixa na fila local
        if (!navigator.onLine) {
            const itensOff = marcados.map(req => ({
                id: req.id,
                source_table: 'os_pecas_utilizadas',
                peca_id: req.peca_id,
                nome: req.peca_nome,
                unidade: 'UN',
                quantidade: req.quantidade,
                valor_unitario: req.valor_unitario || 0,
                decisao: 'Aprovado',
                placa: req.placa || 'Oficina',
                os_id: req.os_id,
                numero_os: req.numero_os || req.os_id
            }));

            const fila = lerFilaCampo();
            fila.push({
                tipo: 'BAIXA_FILA_EXISTENTE',
                id_local: 'OFF_QR_' + Date.now(),
                created_at: agora,
                titulo: `O.S #${marcados[0].numero_os || marcados[0].os_id} (QR)`,
                colaborador_nome: `O.S #${marcados[0].numero_os || marcados[0].os_id}`,
                usuario_entregador: username,
                itens: itensOff
            });
            salvarFilaCampo(fila);
            aplicarBaixaNoCacheLocal(itensOff);
            fecharModalAppEntregas('modalEntregaExpressaApp');
            renderizarCardsEntregas();
            Swal.fire('Salvo Offline!', 'Baixa da O.S. gravada no celular. Envie quando voltar o sinal.', 'success');
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check-double"></i> Confirmar Baixa das Peças';
            return;
        }

        try {
            for (const req of marcados) {
                await window.supabaseClient.from('os_pecas_utilizadas').update({
                    status: 'Aprovado',
                    usuario_entregador: username,
                    data_assinatura: agora
                }).eq('id', req.id);

                const p = pecasOnline.find(x => String(x.id) === String(req.peca_id));
                await db.addMovimentacao({
                    peca_id: req.peca_id,
                    tipo: 'saida',
                    quantidade: req.quantidade,
                    valor_unitario: req.valor_unitario || (p ? p.preco_medio : 0),
                    usuario: username,
                    data_movimentacao: agora,
                    cavalo: req.placa || 'Oficina',
                    os_id: req.os_id,
                    nota_fiscal: `O.S #${req.numero_os || req.os_id} (Expresso)`
                });
            }

            fecharModalAppEntregas('modalEntregaExpressaApp');
            Swal.fire('Baixa Concluída!', `${marcados.length} peça(s) baixada(s) na O.S. com sucesso.`, 'success');
            await carregarFilaOnlineApp(false);
        } catch (e) {
            console.error('[QR Express] Erro:', e);
            Swal.fire('Erro', 'Falha ao dar baixa nas peças.', 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check-double"></i> Confirmar Baixa das Peças';
        }
    };

    // ==================== ABAS, FILTROS E CARDS ====================
    function atualizarAbasUI() {
        ['pendentes', 'offline', 'hoje'].forEach(aba => {
            const el = document.getElementById('seg-' + aba);
            if (el) el.classList.toggle('active', abaAtivaApp === aba);
        });
        const chipsOrigem = document.getElementById('appChipsOrigem');
        if (chipsOrigem) {
            chipsOrigem.style.display = abaAtivaApp === 'offline' ? 'none' : 'flex';
        }
    }

    window.trocarAbaAppEntregas = function (aba) {
        abaAtivaApp = aba;
        atualizarAbasUI();
        renderizarCardsEntregas();
    };

    window.filtrarOrigemApp = function (origem, btn) {
        origemFiltroApp = origem;
        document.querySelectorAll('#appChipsOrigem .app-filter-chip').forEach(el => el.classList.remove('active'));
        if (btn) btn.classList.add('active');
        renderizarCardsEntregas();
    };

    window.renderizarCardsEntregas = function () {
        const container = document.getElementById('listaEntregasMobile');
        if (!container) return;

        const termo = (document.getElementById('appBuscaEntregas')?.value || '').trim().toLowerCase();

        if (abaAtivaApp === 'offline') {
            const fila = lerFilaCampo().filter(r => {
                const titulo = (r.titulo || r.colaborador_nome || '').toLowerCase();
                return !termo || titulo.includes(termo) || (r.itens || []).some(i => (i.nome || '').toLowerCase().includes(termo));
            });

            if (fila.length === 0) {
                container.innerHTML = `<div style="text-align:center; color:#64748b; padding:36px 12px; font-size:0.88rem;">
                    <i class="fas fa-check-circle fa-2x" style="margin-bottom:8px; color:#334155;"></i><br>
                    Nenhuma entrega offline aguardando envio.
                </div>`;
                return;
            }

            container.innerHTML = fila.map(reg => {
                const dt = new Date(reg.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
                const titulo = reg.titulo || reg.colaborador_nome || 'Entrega Campo';
                const tipoLabel = reg.tipo === 'BAIXA_FILA_EXISTENTE' ? 'Baixa da Fila (Offline)' : 'Nova Entrega EPI (Offline)';
                const itensHtml = (reg.itens || []).map(i => `
                    <div class="app-ent-item-row">
                        <span>${i.nome || 'Item #' + i.peca_id}</span>
                        <span class="app-ent-item-qty">${i.decisao === 'Recusado' ? 'Recusado' : `${i.quantidade} ${i.unidade || 'UN'}`}</span>
                    </div>`).join('');
                return `
                <div class="app-ent-card">
                    <div class="app-card-head">
                        <div class="app-avatar off">${obterIniciais(titulo)}</div>
                        <div class="app-card-meta">
                            <h4 class="app-ent-title">${titulo}</h4>
                            <div class="app-ent-sub"><i class="far fa-clock"></i> ${dt} • ${tipoLabel}</div>
                        </div>
                        <span class="app-status-chip" style="background:#f59e0b;">Enviar</span>
                    </div>
                    <div class="app-ent-items">${itensHtml}</div>
                </div>`;
            }).join('');
            return;
        }

        const hojeStr = new Date().toLocaleDateString('pt-BR');
        let grupos = agruparOnline(requisicoesOnline);

        if (abaAtivaApp === 'pendentes') {
            grupos = grupos.filter(g => g.status === 'Pendente');
        } else if (abaAtivaApp === 'hoje') {
            grupos = grupos.filter(g => g.data && new Date(g.data).toLocaleDateString('pt-BR') === hojeStr);
        }

        if (origemFiltroApp !== 'TODOS') {
            grupos = grupos.filter(g => g.origem === origemFiltroApp);
        }

        if (termo) {
            grupos = grupos.filter(g =>
                g.titulo.toLowerCase().includes(termo) ||
                g.subtitulo.toLowerCase().includes(termo) ||
                g.itens.some(item => {
                    const p = pecasOnline.find(x => String(x.id) === String(item.peca_id));
                    return p && (p.nome.toLowerCase().includes(termo) || (p.codigo || '').toLowerCase().includes(termo));
                })
            );
        }

        gruposVisiveisCache = grupos;

        if (grupos.length === 0) {
            container.innerHTML = `<div style="text-align:center; color:#64748b; padding:36px 12px; font-size:0.88rem;">Nenhuma requisição encontrada neste filtro.</div>`;
            return;
        }

        container.innerHTML = grupos.map((g, idx) => {
            const dt = g.data ? new Date(g.data).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';
            const corStatus = g.status === 'Aprovado' ? '#10b981' : (g.status === 'Pendente' ? '#f59e0b' : (g.status === 'Devolvido' ? '#64748b' : '#ef4444'));
            const isPendente = g.status === 'Pendente';
            const isAprovado = g.status === 'Aprovado';
            const avatarClass = g.origem === 'almoxarifado_requisicoes' ? 'epi' : '';

            const itensHtml = g.itens.map(item => {
                const p = pecasOnline.find(x => String(x.id) === String(item.peca_id));
                const loc = p && p.localizacao ? `<div><span class="app-loc-tag"><i class="fas fa-map-marker-alt"></i> ${p.localizacao}</span></div>` : '';
                return `<div class="app-ent-item-row">
                    <div>${p ? p.nome : 'Item #' + item.peca_id}${loc}</div>
                    <span class="app-ent-item-qty">${item.quantidade}</span>
                </div>`;
            }).join('');

            return `
            <div class="app-ent-card ${isPendente ? 'clickable' : ''}" ${isPendente ? `onclick="abrirAvaliacaoFilaApp(${idx})"` : ''}>
                <div class="app-card-head">
                    <div class="app-avatar ${avatarClass}">${obterIniciais(g.titulo)}</div>
                    <div class="app-card-meta">
                        <h4 class="app-ent-title">${g.titulo}</h4>
                        <div class="app-ent-sub">${g.subtitulo} • ${dt}</div>
                    </div>
                    <span class="app-status-chip" style="background:${corStatus};">${g.status}</span>
                </div>
                <div class="app-ent-items">${itensHtml}</div>
                ${isPendente ? `
                <div class="app-card-actions">
                    <button type="button" class="app-card-action-btn" onclick="event.stopPropagation(); abrirAvaliacaoFilaApp(${idx})">
                        <i class="fas fa-boxes"></i> ${navigator.onLine ? 'Separar e Entregar' : 'Entregar Offline'}
                    </button>
                </div>` : (isAprovado && navigator.onLine ? `
                <div class="app-card-actions">
                    <button type="button" class="app-card-action-btn warn" onclick="event.stopPropagation(); estornarGrupoApp(${idx})">
                        <i class="fas fa-undo"></i> Estornar / Devolver
                    </button>
                </div>` : '')}
            </div>`;
        }).join('');
    };

    // ==================== AÇÃO DA FILA (ONLINE E OFFLINE) ====================
    window.abrirAvaliacaoFilaApp = function (idx) {
        const grupo = gruposVisiveisCache[idx];
        if (!grupo) return;

        grupoFilaAtual = grupo;
        operacaoFilaOfflinePendente = null;
        const pendentes = grupo.itens.filter(i => !i.status || i.status === 'Pendente');
        if (pendentes.length === 0) return;

        document.getElementById('evalFilaTitulo').innerText = grupo.titulo;
        document.getElementById('evalFilaSub').innerText = `${grupo.subtitulo} • ${pendentes.length} item(ns)`;

        const listaEl = document.getElementById('evalFilaListaItens');
        listaEl.innerHTML = pendentes.map((req, i) => {
            const p = pecasOnline.find(x => String(x.id) === String(req.peca_id));
            const nome = p ? p.nome : `Item #${req.peca_id}`;
            const loc = p && p.localizacao ? ` • Local: ${p.localizacao}` : '';
            const est = p ? parseFloat(p.quantidade || 0) : 0;
            const qtdPed = parseFloat(req.quantidade || 0);
            const semSaldo = est <= 0;
            const qtdSug = Math.min(qtdPed, est);

            return `
            <div class="app-eval-item">
                <div>
                    <strong style="color:#f8fafc; font-size:0.88rem;">${nome}</strong><br>
                    <small style="color:${est < qtdPed ? '#f87171' : '#34d399'}; font-weight:700;">Estoque: ${est} • Pedido: ${qtdPed}${loc}</small>
                </div>
                <div class="app-eval-controls">
                    <input type="number" id="evalQtd_${i}" class="app-input" style="padding:8px; text-align:center; font-weight:800;" value="${qtdSug > 0 ? qtdSug : qtdPed}" min="0.01" max="${est > 0 ? est : qtdPed}" ${semSaldo ? 'disabled' : ''}>
                    <select id="evalDec_${i}" class="app-input" style="padding:8px; font-weight:700;">
                        ${semSaldo ? '' : '<option value="Aprovado">✅ Entregar</option>'}
                        <option value="Recusado" ${semSaldo ? 'selected' : ''}>❌ Recusar</option>
                        <option value="Pendente">⏳ Manter Pendente</option>
                    </select>
                </div>
            </div>`;
        }).join('');

        document.getElementById('stepAvaliarItensFila').style.display = 'block';
        document.getElementById('stepAssinaturaFila').style.display = 'none';
        document.getElementById('modalAvaliarFilaApp').style.display = 'flex';
    };

    window.aprovarTodosFilaApp = function () {
        if (!grupoFilaAtual) return;
        const pendentes = grupoFilaAtual.itens.filter(i => !i.status || i.status === 'Pendente');
        pendentes.forEach((req, i) => {
            const p = pecasOnline.find(x => String(x.id) === String(req.peca_id));
            const est = p ? parseFloat(p.quantidade || 0) : 0;
            const sel = document.getElementById(`evalDec_${i}`);
            const inp = document.getElementById(`evalQtd_${i}`);
            if (sel && est > 0) {
                sel.value = 'Aprovado';
                if (inp && parseFloat(inp.value) > est) inp.value = est;
            }
        });
    };

    function aplicarBaixaNoCacheLocal(itensProcessados) {
        const mapaDecisao = new Map();
        itensProcessados.forEach(it => mapaDecisao.set(`${it.source_table}_${it.id}`, it));

        requisicoesOnline = requisicoesOnline.map(r => {
            const proc = mapaDecisao.get(`${r.source_table}_${r.id}`);
            if (!proc) return r;
            return { ...r, status: proc.decisao, quantidade: proc.quantidade };
        });

        salvarCacheRequisicoes(requisicoesOnline);
        atualizarContadoresUI();
    }

    window.confirmarSeparacaoFilaApp = async function () {
        if (!grupoFilaAtual) return;
        const pendentes = grupoFilaAtual.itens.filter(i => !i.status || i.status === 'Pendente');
        const btn = document.getElementById('btnConfirmarFilaApp');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processando...';

        const username = window.currentUser ? window.currentUser.username : 'Almoxarifado';
        const agora = new Date().toISOString();

        if (!navigator.onLine) {
            try {
                const itensOffline = [];
                for (let i = 0; i < pendentes.length; i++) {
                    const req = pendentes[i];
                    const dec = document.getElementById(`evalDec_${i}`).value;
                    if (dec === 'Pendente') continue;

                    const p = pecasOnline.find(x => String(x.id) === String(req.peca_id));
                    const qtd = parseFloat(document.getElementById(`evalQtd_${i}`).value) || parseFloat(req.quantidade);

                    itensOffline.push({
                        id: req.id,
                        source_table: req.source_table,
                        peca_id: req.peca_id,
                        nome: p ? p.nome : `Item #${req.peca_id}`,
                        unidade: p ? (p.unidade || 'UN') : 'UN',
                        quantidade: qtd,
                        valor_unitario: req.valor_unitario || (p ? p.preco_medio : 0),
                        decisao: dec,
                        colaborador_nome: req.colaborador_nome || grupoFilaAtual.titulo,
                        centro_custo: req.centro_custo || null,
                        placa: req.placa || 'Oficina',
                        os_id: req.os_id || null,
                        numero_os: req.numero_os || req.os_id || null
                    });
                }

                if (itensOffline.length === 0) {
                    fecharModalAppEntregas('modalAvaliarFilaApp');
                    return;
                }

                const precisaAssinatura = itensOffline.some(x => x.decisao === 'Aprovado' && x.source_table === 'almoxarifado_requisicoes');
                operacaoFilaOfflinePendente = {
                    tipo: 'BAIXA_FILA_EXISTENTE',
                    id_local: 'OFF_FILA_' + Date.now(),
                    created_at: agora,
                    titulo: grupoFilaAtual.titulo,
                    colaborador_nome: grupoFilaAtual.titulo,
                    usuario_entregador: username,
                    assinatura_colab_base64: null,
                    assinatura_ent_base64: null,
                    itens: itensOffline
                };

                if (precisaAssinatura) {
                    document.getElementById('stepAvaliarItensFila').style.display = 'none';
                    document.getElementById('stepAssinaturaFila').style.display = 'block';
                    setTimeout(() => { initCanvasFila(); limparCanvasFila('colab'); limparCanvasFila('ent'); }, 150);
                } else {
                    const fila = lerFilaCampo();
                    fila.push(operacaoFilaOfflinePendente);
                    salvarFilaCampo(fila);
                    aplicarBaixaNoCacheLocal(itensOffline);
                    operacaoFilaOfflinePendente = null;
                    fecharModalAppEntregas('modalAvaliarFilaApp');
                    renderizarCardsEntregas();
                    Swal.fire('Salvo Offline!', 'A entrega foi gravada no aparelho. Quando voltar a internet, toque em Enviar.', 'success');
                }
            } finally {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-check"></i> Confirmar Entrega';
            }
            return;
        }

        const aprovados = [];
        try {
            for (let i = 0; i < pendentes.length; i++) {
                const req = pendentes[i];
                const dec = document.getElementById(`evalDec_${i}`).value;
                if (dec === 'Pendente') continue;

                const tabela = req.source_table === 'almoxarifado_requisicoes' ? 'almoxarifado_requisicoes' : 'os_pecas_utilizadas';
                const p = pecasOnline.find(x => String(x.id) === String(req.peca_id));

                if (dec === 'Aprovado') {
                    const qtd = parseFloat(document.getElementById(`evalQtd_${i}`).value) || parseFloat(req.quantidade);
                    const est = p ? parseFloat(p.quantidade || 0) : 0;
                    if (qtd <= 0 || qtd > est) {
                        Swal.fire('Saldo Insuficiente', `Saldo disponível para ${p ? p.nome : 'item'}: ${est}.`, 'warning');
                        continue;
                    }

                    await window.supabaseClient.from(tabela).update({
                        status: 'Aprovado',
                        quantidade: qtd,
                        usuario_entregador: username,
                        data_assinatura: agora
                    }).eq('id', req.id);

                    const mov = {
                        peca_id: req.peca_id,
                        tipo: 'saida',
                        quantidade: qtd,
                        valor_unitario: req.valor_unitario || (p ? p.preco_medio : 0),
                        usuario: username,
                        data_movimentacao: agora
                    };
                    if (req.source_table === 'almoxarifado_requisicoes') {
                        mov.setor_destino = 'Colaborador: ' + req.colaborador_nome;
                        mov.nota_fiscal = `RM-RH #${req.id}`;
                    } else if (req.centro_custo) {
                        mov.setor_destino = req.centro_custo;
                        mov.nota_fiscal = `RM-Int #${req.id}`;
                    } else {
                        mov.cavalo = req.placa || 'Oficina';
                        mov.os_id = req.os_id;
                        mov.nota_fiscal = `O.S #${req.numero_os || req.os_id}`;
                    }
                    await db.addMovimentacao(mov);
                    aprovados.push({ ...req, quantidade: qtd });
                } else if (dec === 'Recusado') {
                    await window.supabaseClient.from(tabela).update({ status: 'Recusado' }).eq('id', req.id);
                }
            }

            if (aprovados.length > 0 && aprovados.some(x => x.source_table === 'almoxarifado_requisicoes')) {
                itensAprovadosFilaPendenteSig = aprovados;
                document.getElementById('stepAvaliarItensFila').style.display = 'none';
                document.getElementById('stepAssinaturaFila').style.display = 'block';
                setTimeout(() => { initCanvasFila(); limparCanvasFila('colab'); limparCanvasFila('ent'); }, 150);
            } else {
                fecharModalAppEntregas('modalAvaliarFilaApp');
                Swal.fire('Concluído!', 'Requisição atualizada com sucesso.', 'success');
                await carregarFilaOnlineApp(false);
            }
        } catch (e) {
            console.error('[AppEntregas] Erro ao processar fila:', e);
            Swal.fire('Erro', 'Falha ao processar entrega.', 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check"></i> Confirmar Entrega';
        }
    };

    window.voltarStepFila = function () {
        document.getElementById('stepAssinaturaFila').style.display = 'none';
        document.getElementById('stepAvaliarItensFila').style.display = 'block';
    };

    function initCanvasFila() {
        const el1 = document.getElementById('filaCanvasColab');
        const el2 = document.getElementById('filaCanvasEnt');
        if (!el1 || !el2) return;
        if (fcColab !== el1) { fcColab = el1; fctxColab = el1.getContext('2d'); bindCanvasGeneric(el1, fctxColab, v => { fdrawColab = v; if (v) fhasColab = true; }, () => fdrawColab); }
        if (fcEnt !== el2) { fcEnt = el2; fctxEnt = el2.getContext('2d'); bindCanvasGeneric(el2, fctxEnt, v => { fdrawEnt = v; if (v) fhasEnt = true; }, () => fdrawEnt); }
    }

    window.limparCanvasFila = function (tipo) {
        if (tipo === 'colab' && fctxColab) { fctxColab.clearRect(0, 0, fcColab.width, fcColab.height); fhasColab = false; }
        if (tipo === 'ent' && fctxEnt) { fctxEnt.clearRect(0, 0, fcEnt.width, fcEnt.height); fhasEnt = false; }
    };

    window.finalizarEntregaFilaAssinada = async function () {
        const btn = document.getElementById('btnFinalizarAssinaturaFila');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';

        if (operacaoFilaOfflinePendente) {
            try {
                operacaoFilaOfflinePendente.assinatura_colab_base64 = fhasColab && fcColab ? fcColab.toDataURL('image/png') : null;
                operacaoFilaOfflinePendente.assinatura_ent_base64 = fhasEnt && fcEnt ? fcEnt.toDataURL('image/png') : null;

                const fila = lerFilaCampo();
                fila.push(operacaoFilaOfflinePendente);
                salvarFilaCampo(fila);
                aplicarBaixaNoCacheLocal(operacaoFilaOfflinePendente.itens);
                operacaoFilaOfflinePendente = null;

                fecharModalAppEntregas('modalAvaliarFilaApp');
                renderizarCardsEntregas();
                Swal.fire('Salvo no Celular!', 'Entrega e assinaturas gravadas offline. Quando voltar a internet, toque em Enviar.', 'success');
            } finally {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-check-double"></i> Finalizar';
            }
            return;
        }

        try {
            const base = itensAprovadosFilaPendenteSig[0];
            const pasta = (base.colaborador_nome || 'COLAB').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_').toUpperCase();
            let colabUrl = null, entUrl = null;

            if (fhasColab && fcColab) {
                const b64 = fcColab.toDataURL('image/png');
                const arq = `${pasta}/sig_colab_${Date.now()}.png`;
                const { error } = await window.supabaseClient.storage.from('assinaturas').upload(arq, base64ParaBlob(b64, 'image/png'), { contentType: 'image/png' });
                colabUrl = !error ? window.supabaseClient.storage.from('assinaturas').getPublicUrl(arq).data.publicUrl : b64;
            }
            if (fhasEnt && fcEnt) {
                const b64 = fcEnt.toDataURL('image/png');
                const arq = `${pasta}/sig_ent_${Date.now()}.png`;
                const { error } = await window.supabaseClient.storage.from('assinaturas').upload(arq, base64ParaBlob(b64, 'image/png'), { contentType: 'image/png' });
                entUrl = !error ? window.supabaseClient.storage.from('assinaturas').getPublicUrl(arq).data.publicUrl : b64;
            }

            const upd = {};
            if (colabUrl) upd.assinatura_url = colabUrl;
            if (entUrl) upd.assinatura_entregador_url = entUrl;

            if (Object.keys(upd).length > 0) {
                for (const item of itensAprovadosFilaPendenteSig) {
                    await window.supabaseClient.from('almoxarifado_requisicoes').update(upd).eq('id', item.id);
                }
            }

            fecharModalAppEntregas('modalAvaliarFilaApp');
            Swal.fire('Entrega Concluída!', 'Itens baixados e assinaturas salvas com sucesso.', 'success');
            await carregarFilaOnlineApp(false);
        } catch (e) {
            console.error('[AppEntregas] Erro assinatura fila:', e);
            Swal.fire('Erro', 'Não foi possível salvar as assinaturas.', 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check-double"></i> Finalizar';
        }
    };

    // ==================== ESTORNO RÁPIDO NA ABA HOJE ====================
    window.estornarGrupoApp = async function (idx) {
        if (!navigator.onLine) return Swal.fire('Sem Internet', 'Conecte-se à internet para estornar uma entrega.', 'warning');
        const grupo = gruposVisiveisCache[idx];
        if (!grupo) return;
        const aprovados = grupo.itens.filter(i => i.status === 'Aprovado');
        if (aprovados.length === 0) return;

        const { value: motivo, isConfirmed } = await Swal.fire({
            title: 'Estornar Entrega?',
            text: 'Informe o motivo para devolver os itens ao estoque:',
            input: 'text',
            inputPlaceholder: 'Ex: Item não utilizado, pedido duplicado...',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#ef4444',
            confirmButtonText: 'Estornar',
            cancelButtonText: 'Cancelar',
            inputValidator: v => (!v || v.trim().length < 3) ? 'Informe um motivo válido!' : null
        });
        if (!isConfirmed) return;

        try {
            for (const req of aprovados) {
                const p = pecasOnline.find(x => String(x.id) === String(req.peca_id));
                const tabela = grupo.origem === 'almoxarifado_requisicoes' ? 'almoxarifado_requisicoes' : 'os_pecas_utilizadas';
                await window.supabaseClient.from(tabela).update({ status: 'Devolvido' }).eq('id', req.id);
                await db.addMovimentacao({
                    peca_id: req.peca_id,
                    tipo: 'entrada',
                    quantidade: req.quantidade,
                    valor_unitario: req.valor_unitario || (p ? p.preco_medio : 0),
                    nota_fiscal: 'Estorno/Devolução',
                    fornecedor: 'Devolução Interna',
                    observacao: `Estorno App: ${motivo.trim()}`,
                    usuario: window.currentUser ? window.currentUser.username : 'Sistema',
                    data_movimentacao: new Date().toISOString()
                });
            }
            Swal.fire('Estornado!', 'Itens devolvidos ao estoque.', 'success');
            await carregarFilaOnlineApp(false);
        } catch (e) {
            console.error('[AppEntregas] Erro ao estornar:', e);
            Swal.fire('Erro', 'Não foi possível concluir o estorno.', 'error');
        }
    };

    // ==================== NOVA ENTREGA EPI (OFFLINE + CATEGORIAS DINÂMICAS) ====================
    function renderizarChipsCategoriasEPI(cache) {
        const box = document.getElementById('epiChipsCategorias');
        if (!box) return;

        const qtdEpi = cache.pecas.filter(p => p.is_epi).length;
        const categoriasUnicas = [...new Set(cache.pecas.map(p => p.categoria).filter(Boolean))].sort();

        if (categoriaEpiAtiva === 'EPI' && qtdEpi === 0) {
            categoriaEpiAtiva = 'TODAS';
        }

        let html = '';
        if (qtdEpi > 0) {
            html += `<button type="button" class="app-filter-chip ${categoriaEpiAtiva === 'EPI' ? 'epi-active' : ''}" onclick="selecionarCategoriaEPI('EPI')">
                <i class="fas fa-hard-hat"></i> EPI (${qtdEpi})
            </button>`;
        }
        html += `<button type="button" class="app-filter-chip ${categoriaEpiAtiva === 'TODAS' ? 'active' : ''}" onclick="selecionarCategoriaEPI('TODAS')">
            Todas (${cache.pecas.length})
        </button>`;

        categoriasUnicas.forEach(cat => {
            const catEsc = cat.replace(/'/g, "\\'");
            const ativa = categoriaEpiAtiva === cat ? 'active' : '';
            html += `<button type="button" class="app-filter-chip ${ativa}" onclick="selecionarCategoriaEPI('${catEsc}')">${cat}</button>`;
        });

        box.innerHTML = html;
    }

    window.selecionarCategoriaEPI = function (cat) {
        categoriaEpiAtiva = cat;
        const cache = lerCacheCampo();
        renderizarChipsCategoriasEPI(cache);
        filtrarPecasAppEPI();
    };

    window.abrirModalNovaEntregaEPI = function () {
        const cache = lerCacheCampo();
        if (!cache.pecas || cache.pecas.length === 0) {
            Swal.fire('Sem catálogo local', 'Conecte-se à internet uma vez para o aplicativo salvar os EPIs automaticamente.', 'warning');
            return;
        }

        itensNovaEntrega = [];
        pecaSelecionadaApp = null;
        categoriaEpiAtiva = cache.pecas.some(p => p.is_epi) ? 'EPI' : 'TODAS';

        renderizarChipsCategoriasEPI(cache);

        document.getElementById('epiListaColabs').innerHTML = cache.colaboradores.map(n => `<option value="${n}">`).join('');
        document.getElementById('epiInputColab').value = '';
        document.getElementById('epiInputPeca').value = '';
        document.getElementById('epiInputQtd').value = '1';
        document.getElementById('epiDropdownPecas').style.display = 'none';
        document.getElementById('stepDadosEPI').style.display = 'block';
        document.getElementById('stepAssinaturaEPI').style.display = 'none';

        renderizarItensNovaEntrega();
        document.getElementById('modalNovaEntregaEPI').style.display = 'flex';
    };

    window.fecharModalAppEntregas = function (id) {
        if (id === 'modalEntregaExpressaApp') {
            pararCameraExpressa();
        }
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    };

    window.filtrarPecasAppEPI = function () {
        const inp = document.getElementById('epiInputPeca');
        const dd = document.getElementById('epiDropdownPecas');
        const cache = lerCacheCampo();
        const termo = (inp.value || '').trim().toLowerCase();
        pecaSelecionadaApp = null;

        let base = cache.pecas;
        if (categoriaEpiAtiva === 'EPI') {
            base = base.filter(p => p.is_epi);
        } else if (categoriaEpiAtiva !== 'TODAS') {
            base = base.filter(p => p.categoria === categoriaEpiAtiva);
        }

        const lista = base.filter(p =>
            !termo ||
            p.nome.toLowerCase().includes(termo) ||
            p.codigo.toLowerCase().includes(termo) ||
            (p.categoria || '').toLowerCase().includes(termo)
        ).slice(0, 30);

        dd.innerHTML = lista.length === 0
            ? '<div style="padding:10px; color:#94a3b8; text-align:center;">Nenhum produto encontrado nesta categoria.</div>'
            : lista.map(p => `
                <div class="app-dropdown-opt" onclick="selecionarPecaAppEPI(${p.id})">
                    <div>
                        <strong>${p.nome}</strong><br>
                        <small style="color:#60a5fa;">${p.codigo}</small>
                        <small style="color:#94a3b8; margin-left:6px;">• ${p.categoria}</small>
                    </div>
                    <span style="color:#34d399; font-weight:700; white-space:nowrap;">${p.quantidade} ${p.unidade}</span>
                </div>`).join('');
        dd.style.display = 'block';
    };

    window.selecionarPecaAppEPI = function (id) {
        const cache = lerCacheCampo();
        const p = cache.pecas.find(x => String(x.id) === String(id));
        if (!p) return;
        pecaSelecionadaApp = p;
        document.getElementById('epiInputPeca').value = `[${p.codigo}] ${p.nome}`;
        document.getElementById('epiDropdownPecas').style.display = 'none';
    };

    window.adicionarItemAppEPI = function () {
        if (!pecaSelecionadaApp) return Swal.fire('Atenção', 'Selecione um item da lista.', 'warning');
        const qtd = parseFloat(document.getElementById('epiInputQtd').value || '0');
        if (isNaN(qtd) || qtd <= 0) return Swal.fire('Atenção', 'Informe uma quantidade válida.', 'warning');

        const existe = itensNovaEntrega.find(i => String(i.peca_id) === String(pecaSelecionadaApp.id));
        if (existe) existe.quantidade += qtd;
        else {
            itensNovaEntrega.push({
                peca_id: pecaSelecionadaApp.id,
                codigo: pecaSelecionadaApp.codigo,
                nome: pecaSelecionadaApp.nome,
                unidade: pecaSelecionadaApp.unidade,
                valor_unitario: pecaSelecionadaApp.preco_medio || 0,
                quantidade: qtd
            });
        }

        pecaSelecionadaApp = null;
        document.getElementById('epiInputPeca').value = '';
        document.getElementById('epiInputQtd').value = '1';
        renderizarItensNovaEntrega();
    };

    window.removerItemAppEPI = function (idx) {
        itensNovaEntrega.splice(idx, 1);
        renderizarItensNovaEntrega();
    };

    function renderizarItensNovaEntrega() {
        const box = document.getElementById('epiListaItensSelecionados');
        if (!box) return;
        if (itensNovaEntrega.length === 0) {
            box.innerHTML = '<span style="color:#64748b; text-align:center; padding:6px; font-size:0.82rem;">Nenhum item adicionado ainda.</span>';
            return;
        }
        box.innerHTML = itensNovaEntrega.map((i, idx) => `
            <div class="app-ent-item-row" style="padding:4px 0; border-bottom:1px solid #1e293b;">
                <span>${i.nome}</span>
                <div style="display:flex; align-items:center; gap:8px;">
                    <span class="app-ent-item-qty">${i.quantidade} ${i.unidade}</span>
                    <button type="button" class="app-btn-sm" style="background:#ef4444; padding:4px 8px;" onclick="removerItemAppEPI(${idx})"><i class="fas fa-trash"></i></button>
                </div>
            </div>`).join('');
    }

    // ==================== ASSINATURAS GENÉRICAS ====================
    function bindCanvasGeneric(canvas, ctx, setDrawing, isDrawing) {
        ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#000';
        const pos = (e) => {
            const r = canvas.getBoundingClientRect();
            const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
            const y = (e.touches ? e.touches[0].clientY : e.clientY) - r.top;
            return { x: x * (canvas.width / r.width), y: y * (canvas.height / r.height) };
        };
        const start = (e) => { e.preventDefault(); setDrawing(true); const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
        const move = (e) => { e.preventDefault(); if (!isDrawing()) return; const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
        const end = () => { setDrawing(false); ctx.closePath(); };
        canvas.addEventListener('mousedown', start);
        canvas.addEventListener('mousemove', move);
        canvas.addEventListener('mouseup', end);
        canvas.addEventListener('touchstart', start, { passive: false });
        canvas.addEventListener('touchmove', move, { passive: false });
        canvas.addEventListener('touchend', end);
    }

    function initCanvasApp() {
        const el1 = document.getElementById('appCanvasColab');
        const el2 = document.getElementById('appCanvasEnt');
        if (!el1 || !el2) return;
        if (cColab !== el1) { cColab = el1; ctxColab = el1.getContext('2d'); bindCanvasGeneric(el1, ctxColab, v => { drawColab = v; if (v) hasColab = true; }, () => drawColab); }
        if (cEnt !== el2) { cEnt = el2; ctxEnt = el2.getContext('2d'); bindCanvasGeneric(el2, ctxEnt, v => { drawEnt = v; if (v) hasEnt = true; }, () => drawEnt); }
    }

    window.limparCanvasApp = function (tipo) {
        if (tipo === 'colab' && ctxColab) { ctxColab.clearRect(0, 0, cColab.width, cColab.height); hasColab = false; }
        if (tipo === 'ent' && ctxEnt) { ctxEnt.clearRect(0, 0, cEnt.width, cEnt.height); hasEnt = false; }
    };

    window.avancarAssinaturaAppEPI = function () {
        const colab = (document.getElementById('epiInputColab').value || '').trim();
        if (!colab) return Swal.fire('Atenção', 'Informe o colaborador.', 'warning');
        if (itensNovaEntrega.length === 0) return Swal.fire('Atenção', 'Adicione pelo menos um item.', 'warning');

        document.getElementById('stepDadosEPI').style.display = 'none';
        document.getElementById('stepAssinaturaEPI').style.display = 'block';
        setTimeout(() => { initCanvasApp(); limparCanvasApp('colab'); limparCanvasApp('ent'); }, 150);
    };

    window.voltarDadosAppEPI = function () {
        document.getElementById('stepAssinaturaEPI').style.display = 'none';
        document.getElementById('stepDadosEPI').style.display = 'block';
    };

    window.salvarEntregaAppEPI = function () {
        const colab = (document.getElementById('epiInputColab').value || '').trim();
        const user = window.currentUser ? window.currentUser.username : 'Campo';
        const agora = new Date().toISOString();

        const fila = lerFilaCampo();
        fila.push({
            tipo: 'NOVA_ENTREGA_EPI',
            id_local: 'OFF_' + Date.now(),
            created_at: agora,
            titulo: colab,
            colaborador_nome: colab,
            usuario_solicitante: user,
            usuario_entregador: user,
            assinatura_colab_base64: hasColab && cColab ? cColab.toDataURL('image/png') : null,
            assinatura_ent_base64: hasEnt && cEnt ? cEnt.toDataURL('image/png') : null,
            itens: [...itensNovaEntrega]
        });

        salvarFilaCampo(fila);
        fecharModalAppEntregas('modalNovaEntregaEPI');
        trocarAbaAppEntregas('offline');

        if (navigator.onLine) {
            Swal.fire({
                title: 'Entrega Registrada!',
                text: 'Você está com internet. Deseja enviar para o banco de dados agora?',
                icon: 'success',
                showCancelButton: true,
                confirmButtonText: 'Sim, Enviar',
                cancelButtonText: 'Depois'
            }).then(r => { if (r.isConfirmed) sincronizarEntregasOffline(); });
        } else {
            Swal.fire('Salvo no Celular!', 'Quando pegar internet, toque em Enviar.', 'success');
        }
    };

    // ==================== SINCRONIZAR OFFLINE (FILA + NOVAS ENTREGAS) ====================
    window.sincronizarEntregasOffline = async function () {
        const fila = lerFilaCampo();
        if (fila.length === 0) return;
        if (!navigator.onLine) return Swal.fire('Sem Internet', 'Aguarde o sinal voltar para sincronizar.', 'warning');

        Swal.fire({ title: 'Sincronizando...', text: `Enviando ${fila.length} registro(s)...`, allowOutsideClick: false, didOpen: () => Swal.showLoading() });

        const restantes = [];
        let enviadas = 0;

        for (const reg of fila) {
            try {
                let colabUrl = null, entUrl = null;
                const nomeBase = reg.colaborador_nome || reg.titulo || 'CAMPO';
                const pasta = nomeBase.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_').toUpperCase();

                if (reg.assinatura_colab_base64) {
                    const arq = `${pasta}/sig_colab_off_${Date.now()}_${Math.floor(Math.random() * 1000)}.png`;
                    const { error } = await window.supabaseClient.storage.from('assinaturas').upload(arq, base64ParaBlob(reg.assinatura_colab_base64, 'image/png'), { contentType: 'image/png' });
                    colabUrl = !error ? window.supabaseClient.storage.from('assinaturas').getPublicUrl(arq).data.publicUrl : reg.assinatura_colab_base64;
                }
                if (reg.assinatura_ent_base64) {
                    const arq = `${pasta}/sig_ent_off_${Date.now()}_${Math.floor(Math.random() * 1000)}.png`;
                    const { error } = await window.supabaseClient.storage.from('assinaturas').upload(arq, base64ParaBlob(reg.assinatura_ent_base64, 'image/png'), { contentType: 'image/png' });
                    entUrl = !error ? window.supabaseClient.storage.from('assinaturas').getPublicUrl(arq).data.publicUrl : reg.assinatura_ent_base64;
                }

                if (reg.tipo === 'BAIXA_FILA_EXISTENTE') {
                    for (const item of reg.itens) {
                        const tabela = item.source_table === 'almoxarifado_requisicoes' ? 'almoxarifado_requisicoes' : 'os_pecas_utilizadas';

                        if (item.decisao === 'Aprovado') {
                            const upd = {
                                status: 'Aprovado',
                                quantidade: item.quantidade,
                                usuario_entregador: reg.usuario_entregador,
                                data_assinatura: reg.created_at
                            };
                            if (item.source_table === 'almoxarifado_requisicoes') {
                                if (colabUrl) upd.assinatura_url = colabUrl;
                                if (entUrl) upd.assinatura_entregador_url = entUrl;
                            }
                            const { error: errUpd } = await window.supabaseClient.from(tabela).update(upd).eq('id', item.id);
                            if (errUpd) throw errUpd;

                            const mov = {
                                peca_id: Number(item.peca_id),
                                tipo: 'saida',
                                quantidade: item.quantidade,
                                valor_unitario: item.valor_unitario || 0,
                                usuario: reg.usuario_entregador,
                                data_movimentacao: reg.created_at
                            };
                            if (item.source_table === 'almoxarifado_requisicoes') {
                                mov.setor_destino = 'Colaborador: ' + (item.colaborador_nome || nomeBase);
                                mov.nota_fiscal = `RM-RH #${item.id} (Offline)`;
                            } else if (item.centro_custo) {
                                mov.setor_destino = item.centro_custo;
                                mov.nota_fiscal = `RM-Int #${item.id} (Offline)`;
                            } else {
                                mov.cavalo = item.placa || 'Oficina';
                                mov.os_id = item.os_id;
                                mov.nota_fiscal = `O.S #${item.numero_os || item.os_id} (Offline)`;
                            }
                            await db.addMovimentacao(mov);
                        } else if (item.decisao === 'Recusado') {
                            const { error: errRec } = await window.supabaseClient.from(tabela).update({ status: 'Recusado' }).eq('id', item.id);
                            if (errRec) throw errRec;
                        }
                    }
                } else {
                    for (const item of reg.itens) {
                        let payload = {
                            peca_id: Number(item.peca_id),
                            quantidade: item.quantidade,
                            colaborador_nome: reg.colaborador_nome,
                            usuario_solicitante: reg.usuario_solicitante,
                            usuario_entregador: reg.usuario_entregador,
                            status: 'Aprovado',
                            data_assinatura: reg.created_at,
                            assinatura_url: colabUrl,
                            assinatura_entregador_url: entUrl,
                            created_at: reg.created_at
                        };
                        if (typeof window.injetarFilial === 'function') payload = window.injetarFilial(payload);

                        const { data: ins, error: errIns } = await window.supabaseClient
                            .from('almoxarifado_requisicoes')
                            .insert([payload])
                            .select('id')
                            .single();
                        if (errIns) throw errIns;

                        await db.addMovimentacao({
                            peca_id: Number(item.peca_id),
                            tipo: 'saida',
                            quantidade: item.quantidade,
                            valor_unitario: item.valor_unitario || 0,
                            usuario: reg.usuario_entregador,
                            data_movimentacao: reg.created_at,
                            setor_destino: 'Colaborador: ' + reg.colaborador_nome,
                            nota_fiscal: `RM-RH #${ins ? ins.id : 'OFF'} (Campo)`
                        });
                    }
                }
                enviadas++;
            } catch (err) {
                console.error('[AppEntregas] Falha sync:', err);
                restantes.push(reg);
            }
        }

        salvarFilaCampo(restantes);
        await carregarFilaOnlineApp(false);

        if (restantes.length === 0) {
            Swal.fire('Sincronizado!', `${enviadas} entrega(s) enviada(s) com sucesso.`, 'success');
        } else {
            Swal.fire('Envio Parcial', `${enviadas} enviada(s) e ${restantes.length} pendente(s).`, 'warning');
        }
    };

    window.addEventListener('online', () => {
        atualizarStatusRedeUI();
        carregarFilaOnlineApp(false);
        if (lerFilaCampo().length > 0 && window.Swal) {
            Swal.fire({ toast: true, position: 'top-end', icon: 'info', title: 'Internet voltou! Toque em Enviar.', showConfirmButton: false, timer: 4000 });
        }
    });
    window.addEventListener('offline', () => {
        atualizarStatusRedeUI();
        renderizarCardsEntregas();
    });
})();