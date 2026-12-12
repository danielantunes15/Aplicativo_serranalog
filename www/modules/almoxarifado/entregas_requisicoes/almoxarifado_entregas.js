// ==================== modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas.js (APP MOBILE NATIVO) ====================
(function () {
    const KEY_CACHE_CAMPO = 'serranalog_epi_offline_cache_v1';
    const KEY_FILA_CAMPO = 'serranalog_epi_offline_fila_v1';

    let abaAtivaApp = 'pendentes';
    let requisicoesOnline = [];
    let pecasOnline = [];
    let gruposVisiveisCache = [];

    // Estado da avaliação de item da fila
    let grupoFilaAtual = null;
    let itensAprovadosFilaPendenteSig = [];

    // Estado de Nova Entrega EPI (Offline)
    let itensNovaEntrega = [];
    let pecaSelecionadaApp = null;

    // Canvas Nova Entrega
    let cColab = null, ctxColab = null, drawColab = false, hasColab = false;
    let cEnt = null, ctxEnt = null, drawEnt = false, hasEnt = false;

    // Canvas Fila Online
    let fcColab = null, fctxColab = null, fdrawColab = false, fhasColab = false;
    let fcEnt = null, fctxEnt = null, fdrawEnt = false, fhasEnt = false;

    // ==================== UTILITÁRIOS ====================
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
        localStorage.setItem(KEY_CACHE_CAMPO, JSON.stringify(dados));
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

    function ehProdutoEPI(peca) {
        if (!peca) return false;
        const campos = [
            peca.categoria,
            peca.tipo,
            peca.grupo,
            peca.subcategoria,
            peca.classificacao
        ].map(v => String(v || '').toUpperCase()).join(' ');

        return campos.includes('EPI');
    }

    // ==================== INICIALIZAÇÃO ====================
    window.renderizarAlmoxarifadoEntregas = async function () {
        atualizarStatusRedeUI();
        if (navigator.onLine) {
            await carregarFilaOnlineApp();
        } else {
            abaAtivaApp = 'offline';
            atualizarAbasUI();
            renderizarCardsEntregas();
        }
    };

    function atualizarStatusRedeUI() {
        const dot = document.getElementById('appNetDot');
        const lbl = document.getElementById('appNetLabel');
        const info = document.getElementById('appCacheInfo');
        const banner = document.getElementById('appSyncBanner');
        const syncCount = document.getElementById('appSyncCount');
        const badgeOff = document.getElementById('badgeOfflineApp');
        if (!dot) return;

        const online = navigator.onLine;
        dot.classList.toggle('offline', !online);
        if (lbl) lbl.innerText = online ? 'Online' : 'Offline (Modo Campo)';

        const cache = lerCacheCampo();
        if (info) {
            if (cache.atualizado_em) {
                const dt = new Date(cache.atualizado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
                info.innerText = `Campo: ${dt} • ${cache.pecas.length} EPIs`;
            } else {
                info.innerText = 'Baixe os dados antes de ir p/ campo';
            }
        }

        const fila = lerFilaCampo();
        if (badgeOff) badgeOff.innerText = fila.length;
        if (syncCount) syncCount.innerText = fila.length;
        if (banner) banner.style.display = fila.length > 0 ? 'flex' : 'none';
    }

    // ==================== BAIXAR DADOS PARA CAMPO (APENAS EPI) ====================
    window.baixarDadosCampoOffline = async function () {
        if (!navigator.onLine) {
            Swal.fire('Sem Internet', 'Conecte-se à internet antes de baixar os dados para o campo.', 'warning');
            return;
        }

        Swal.fire({ title: 'Baixando...', text: 'Salvando EPIs e colaboradores no aparelho.', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

        try {
            const todasPecas = (typeof db !== 'undefined' && db.getPecas) ? (await db.getPecas() || []) : [];
            const apenasEpis = todasPecas.filter(ehProdutoEPI);

            let qColabs = window.supabaseClient
                .from('rh_colaboradores')
                .select('id, nome')
                .eq('status', 'Ativo')
                .order('nome');
            if (typeof window.aplicarFiltroFilial === 'function') {
                qColabs = window.aplicarFiltroFilial(qColabs);
            }
            const { data: colabs, error } = await qColabs;
            if (error) throw error;

            salvarCacheCampo({
                atualizado_em: new Date().toISOString(),
                pecas: apenasEpis.map(p => ({
                    id: p.id,
                    codigo: p.codigo || 'S/N',
                    nome: p.nome,
                    unidade: p.unidade || 'UN',
                    quantidade: parseFloat(p.quantidade || 0),
                    preco_medio: parseFloat(p.preco_medio || 0)
                })),
                colaboradores: (colabs || []).map(c => c.nome).filter(Boolean)
            });

            atualizarStatusRedeUI();
            Swal.fire('Pronto para o Campo!', `${apenasEpis.length} EPI(s) e ${(colabs || []).length} colaboradores salvos offline.`, 'success');
        } catch (e) {
            console.error('[AppEntregas] Erro ao baixar:', e);
            Swal.fire('Erro', 'Falha ao baixar dados: ' + (e.message || e), 'error');
        }
    };

    // ==================== CARREGAR FILA ONLINE ====================
    async function carregarFilaOnlineApp() {
        try {
            pecasOnline = (typeof db !== 'undefined' && db.getPecas) ? (await db.getPecas() || []) : [];
            if (!window.supabaseClient) return;

            let qColab = window.supabaseClient.from('almoxarifado_requisicoes').select('*').order('id', { ascending: false }).limit(80);
            if (typeof window.aplicarFiltroFilial === 'function') qColab = window.aplicarFiltroFilial(qColab);
            const { data: reqsColab } = await qColab;

            let qOS = window.supabaseClient.from('os_pecas_utilizadas').select('*').order('id', { ascending: false }).limit(80);
            if (typeof window.aplicarFiltroFilial === 'function') qOS = window.aplicarFiltroFilial(qOS);
            const { data: reqsOS } = await qOS;

            const unificadas = [];
            (reqsColab || []).forEach(r => unificadas.push({ ...r, source_table: 'almoxarifado_requisicoes' }));
            (reqsOS || []).forEach(r => unificadas.push({ ...r, source_table: 'os_pecas_utilizadas' }));
            unificadas.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

            requisicoesOnline = unificadas;
            const pendentesCount = agruparOnline(requisicoesOnline).filter(g => g.status === 'Pendente').length;
            const badgeFila = document.getElementById('badgeFilaApp');
            if (badgeFila) badgeFila.innerText = pendentesCount;

            renderizarCardsEntregas();
        } catch (e) {
            console.warn('[AppEntregas] Erro ao carregar fila:', e);
            renderizarCardsEntregas();
        }
    }

    function agruparOnline(lista) {
        const map = {};
        lista.forEach(r => {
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
                        : (r.centro_custo || `O.S #${r.os_id}`),
                    subtitulo: r.source_table === 'almoxarifado_requisicoes'
                        ? `Solicitante: ${r.usuario_solicitante || '-'}`
                        : `Mecânico: ${r.mecanico || '-'}`,
                    status: r.status || 'Pendente',
                    itens: []
                };
            }
            if (!r.status || r.status === 'Pendente') map[chave].status = 'Pendente';
            map[chave].itens.push(r);
        });
        return Object.values(map);
    }

    // ==================== ABAS E CARDS ====================
    function atualizarAbasUI() {
        ['pendentes', 'offline', 'hoje'].forEach(aba => {
            const el = document.getElementById('seg-' + aba);
            if (el) el.classList.toggle('active', abaAtivaApp === aba);
        });
    }

    window.trocarAbaAppEntregas = function (aba) {
        abaAtivaApp = aba;
        atualizarAbasUI();
        renderizarCardsEntregas();
    };

    window.renderizarCardsEntregas = function () {
        const container = document.getElementById('listaEntregasMobile');
        if (!container) return;

        const termo = (document.getElementById('appBuscaEntregas')?.value || '').trim().toLowerCase();

        if (abaAtivaApp === 'offline') {
            const fila = lerFilaCampo().filter(r =>
                !termo ||
                r.colaborador_nome.toLowerCase().includes(termo) ||
                r.itens.some(i => i.nome.toLowerCase().includes(termo))
            );

            if (fila.length === 0) {
                container.innerHTML = `<div style="text-align:center; color:#64748b; padding:36px 12px; font-size:0.88rem;">
                    <i class="fas fa-check-circle fa-2x" style="margin-bottom:8px; color:#334155;"></i><br>
                    Nenhuma entrega offline aguardando envio.
                </div>`;
                return;
            }

            container.innerHTML = fila.map(reg => {
                const dt = new Date(reg.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
                const itensHtml = reg.itens.map(i => `<div class="app-ent-item-row"><span>${i.nome}</span><span class="app-ent-item-qty">${i.quantidade} ${i.unidade}</span></div>`).join('');
                return `
                <div class="app-ent-card">
                    <div class="app-card-head">
                        <div class="app-avatar off">${obterIniciais(reg.colaborador_nome)}</div>
                        <div class="app-card-meta">
                            <h4 class="app-ent-title">${reg.colaborador_nome}</h4>
                            <div class="app-ent-sub"><i class="far fa-clock"></i> ${dt} • Salvo no aparelho</div>
                        </div>
                        <span class="app-status-chip" style="background:#f59e0b;">Offline</span>
                    </div>
                    <div class="app-ent-items">${itensHtml}</div>
                </div>`;
            }).join('');
            return;
        }

        if (!navigator.onLine) {
            container.innerHTML = `<div style="text-align:center; color:#94a3b8; padding:34px 12px; font-size:0.88rem;">
                <i class="fas fa-wifi-slash fa-2x" style="margin-bottom:10px; color:#ef4444;"></i><br>
                Sem internet. Use o botão <b>+ Nova Entrega EPI</b> abaixo para registrar no campo.
            </div>`;
            return;
        }

        const hojeStr = new Date().toLocaleDateString('pt-BR');
        let grupos = agruparOnline(requisicoesOnline);

        if (abaAtivaApp === 'pendentes') {
            grupos = grupos.filter(g => g.status === 'Pendente');
        } else if (abaAtivaApp === 'hoje') {
            grupos = grupos.filter(g => g.data && new Date(g.data).toLocaleDateString('pt-BR') === hojeStr);
        }

        if (termo) {
            grupos = grupos.filter(g =>
                g.titulo.toLowerCase().includes(termo) ||
                g.subtitulo.toLowerCase().includes(termo)
            );
        }

        gruposVisiveisCache = grupos;

        if (grupos.length === 0) {
            container.innerHTML = `<div style="text-align:center; color:#64748b; padding:36px 12px; font-size:0.88rem;">Nenhuma requisição encontrada.</div>`;
            return;
        }

        container.innerHTML = grupos.map((g, idx) => {
            const dt = g.data ? new Date(g.data).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';
            const corStatus = g.status === 'Aprovado' ? '#10b981' : (g.status === 'Pendente' ? '#f59e0b' : '#64748b');
            const isPendente = g.status === 'Pendente';
            const avatarClass = g.origem === 'almoxarifado_requisicoes' ? 'epi' : '';

            const itensHtml = g.itens.map(item => {
                const p = pecasOnline.find(x => String(x.id) === String(item.peca_id));
                return `<div class="app-ent-item-row"><span>${p ? p.nome : 'Item #' + item.peca_id}</span><span class="app-ent-item-qty">${item.quantidade}</span></div>`;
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
                <button type="button" class="app-card-action-btn" onclick="event.stopPropagation(); abrirAvaliacaoFilaApp(${idx})">
                    <i class="fas fa-boxes"></i> Separar e Entregar
                </button>` : ''}
            </div>`;
        }).join('');
    };

    // ==================== AÇÃO AO CLICAR NA FILA (SEPARAR & ENTREGAR) ====================
    window.abrirAvaliacaoFilaApp = function (idx) {
        const grupo = gruposVisiveisCache[idx];
        if (!grupo) return;

        grupoFilaAtual = grupo;
        const pendentes = grupo.itens.filter(i => !i.status || i.status === 'Pendente');
        if (pendentes.length === 0) return;

        document.getElementById('evalFilaTitulo').innerText = grupo.titulo;
        document.getElementById('evalFilaSub').innerText = `${grupo.subtitulo} • ${pendentes.length} item(ns)`;

        const listaEl = document.getElementById('evalFilaListaItens');
        listaEl.innerHTML = pendentes.map((req, i) => {
            const p = pecasOnline.find(x => String(x.id) === String(req.peca_id));
            const nome = p ? p.nome : `Item #${req.peca_id}`;
            const est = p ? parseFloat(p.quantidade || 0) : 0;
            const qtdPed = parseFloat(req.quantidade || 0);
            const semSaldo = est <= 0;
            const qtdSug = Math.min(qtdPed, est);

            return `
            <div class="app-eval-item">
                <div class="app-eval-top">
                    <div>
                        <strong style="color:#f8fafc; font-size:0.88rem;">${nome}</strong><br>
                        <small style="color:${est < qtdPed ? '#f87171' : '#34d399'}; font-weight:700;">Estoque: ${est} • Pedido: ${qtdPed}</small>
                    </div>
                </div>
                <div class="app-eval-controls">
                    <input type="number" id="evalQtd_${i}" class="app-input" style="padding:8px; text-align:center; font-weight:800;" value="${qtdSug > 0 ? qtdSug : qtdPed}" min="0.01" max="${est}" ${semSaldo ? 'disabled' : ''}>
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

    window.confirmarSeparacaoFilaApp = async function () {
        if (!grupoFilaAtual) return;
        const pendentes = grupoFilaAtual.itens.filter(i => !i.status || i.status === 'Pendente');
        const btn = document.getElementById('btnConfirmarFilaApp');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processando...';

        const aprovados = [];
        try {
            const username = window.currentUser ? window.currentUser.username : 'Almoxarifado';
            const agora = new Date().toISOString();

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
                    } else {
                        mov.cavalo = req.placa || 'Oficina';
                        mov.os_id = req.os_id;
                        mov.nota_fiscal = `O.S #${req.os_id}`;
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
                await carregarFilaOnlineApp();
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
            await carregarFilaOnlineApp();
        } catch (e) {
            console.error('[AppEntregas] Erro assinatura fila:', e);
            Swal.fire('Erro', 'Não foi possível salvar as assinaturas.', 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check-double"></i> Finalizar';
        }
    };

    // ==================== NOVA ENTREGA EPI (OFFLINE / CAMPO) ====================
    window.abrirModalNovaEntregaEPI = function () {
        const cache = lerCacheCampo();
        if (!cache.pecas || cache.pecas.length === 0) {
            Swal.fire('Baixe os dados primeiro', 'Toque em "Baixar Campo" enquanto tiver internet para carregar EPIs e colaboradores.', 'warning');
            return;
        }

        itensNovaEntrega = [];
        pecaSelecionadaApp = null;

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
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    };

    window.filtrarPecasAppEPI = function () {
        const inp = document.getElementById('epiInputPeca');
        const dd = document.getElementById('epiDropdownPecas');
        const cache = lerCacheCampo();
        const termo = (inp.value || '').trim().toLowerCase();
        pecaSelecionadaApp = null;

        const lista = cache.pecas.filter(p =>
            !termo || p.nome.toLowerCase().includes(termo) || p.codigo.toLowerCase().includes(termo)
        ).slice(0, 25);

        dd.innerHTML = lista.length === 0
            ? '<div style="padding:10px; color:#94a3b8; text-align:center;">Nenhum EPI encontrado.</div>'
            : lista.map(p => `
                <div class="app-dropdown-opt" onclick="selecionarPecaAppEPI(${p.id})">
                    <div><strong>${p.nome}</strong><br><small style="color:#60a5fa;">${p.codigo}</small></div>
                    <span style="color:#34d399; font-weight:700;">${p.quantidade} ${p.unidade}</span>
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
        if (!pecaSelecionadaApp) return Swal.fire('Atenção', 'Selecione um EPI da lista.', 'warning');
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
            box.innerHTML = '<span style="color:#64748b; text-align:center; padding:6px; font-size:0.82rem;">Nenhum EPI adicionado ainda.</span>';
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
        if (itensNovaEntrega.length === 0) return Swal.fire('Atenção', 'Adicione pelo menos um EPI.', 'warning');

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
            id_local: 'OFF_' + Date.now(),
            created_at: agora,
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

    // ==================== SINCRONIZAR OFFLINE ====================
    window.sincronizarEntregasOffline = async function () {
        const fila = lerFilaCampo();
        if (fila.length === 0) return;
        if (!navigator.onLine) return Swal.fire('Sem Internet', 'Aguarde o sinal voltar para sincronizar.', 'warning');

        Swal.fire({ title: 'Sincronizando...', text: `Enviando ${fila.length} entrega(s)...`, allowOutsideClick: false, didOpen: () => Swal.showLoading() });

        const restantes = [];
        let enviadas = 0;

        for (const reg of fila) {
            try {
                let colabUrl = null, entUrl = null;
                const pasta = reg.colaborador_nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_').toUpperCase();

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
                enviadas++;
            } catch (err) {
                console.error('[AppEntregas] Falha sync:', err);
                restantes.push(reg);
            }
        }

        salvarFilaCampo(restantes);
        await carregarFilaOnlineApp();

        if (restantes.length === 0) {
            Swal.fire('Sincronizado!', `${enviadas} entrega(s) enviada(s) com sucesso.`, 'success');
        } else {
            Swal.fire('Envio Parcial', `${enviadas} enviada(s) e ${restantes.length} pendente(s).`, 'warning');
        }
    };

    window.addEventListener('online', () => {
        atualizarStatusRedeUI();
        if (lerFilaCampo().length > 0 && window.Swal) {
            Swal.fire({ toast: true, position: 'top-end', icon: 'info', title: 'Internet voltou! Toque em Enviar.', showConfirmButton: false, timer: 4000 });
        }
    });
    window.addEventListener('offline', atualizarStatusRedeUI);
})();