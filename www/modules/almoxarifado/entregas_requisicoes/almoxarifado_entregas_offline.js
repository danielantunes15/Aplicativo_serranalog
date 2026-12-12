// ==================== modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas_offline.js ====================
(function () {
    const KEY_CACHE_DADOS = 'serranalog_epi_offline_cache_v1';
    const KEY_FILA_ENTREGAS = 'serranalog_epi_offline_fila_v1';

    let itensEntregaOffline = [];
    let pecaSelOffline = null;

    // Canvas de assinatura offline
    let offCanvasColab = null, offCtxColab = null, offDrawColab = false, offHasColab = false;
    let offCanvasEnt = null, offCtxEnt = null, offDrawEnt = false, offHasEnt = false;

    // ==================== STORAGE LOCAL ====================
    function lerCacheOffline() {
        try {
            return JSON.parse(localStorage.getItem(KEY_CACHE_DADOS) || 'null') || {
                atualizado_em: null,
                pecas: [],
                colaboradores: []
            };
        } catch (e) {
            return { atualizado_em: null, pecas: [], colaboradores: [] };
        }
    }

    function salvarCacheOffline(dados) {
        localStorage.setItem(KEY_CACHE_DADOS, JSON.stringify(dados));
    }

    function lerFilaOffline() {
        try {
            return JSON.parse(localStorage.getItem(KEY_FILA_ENTREGAS) || '[]');
        } catch (e) {
            return [];
        }
    }

    function salvarFilaOffline(fila) {
        localStorage.setItem(KEY_FILA_ENTREGAS, JSON.stringify(fila));
        atualizarBarraOffline();
    }

    function base64ParaBlobOffline(base64, mimeType) {
        const byteCharacters = atob(base64.split(',')[1]);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        return new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
    }

    // ==================== INJEÇÃO DE INTERFACE ====================
    function injetarInterfaceOffline() {
        const container = document.querySelector('.almo-container');
        if (!container || document.getElementById('barraOfflineEntregas')) return;

        const barraHtml = `
        <div id="barraOfflineEntregas" style="background:#0f172a; border:1px solid #334155; border-radius:12px; padding:14px 16px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                <span id="badgeStatusRede" class="badge" style="background:#10b981; color:#fff; font-size:0.82rem;">
                    <i class="fas fa-wifi"></i> Online
                </span>
                <span id="infoCacheOffline" style="color:#94a3b8; font-size:0.82rem;">
                    Nenhum pacote baixado para campo.
                </span>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn-modern btn-dark" style="padding:8px 12px; font-size:0.84rem;" onclick="baixarDadosCampoOffline()">
                    <i class="fas fa-cloud-download-alt"></i> Baixar p/ Campo
                </button>
                <button type="button" class="btn-modern btn-success" style="padding:8px 12px; font-size:0.84rem;" onclick="abrirModalEntregaEpiOffline()">
                    <i class="fas fa-hard-hat"></i> Nova Entrega EPI (Offline)
                </button>
                <button type="button" id="btnSincronizarOffline" class="btn-modern btn-warning" style="padding:8px 12px; font-size:0.84rem; display:none;" onclick="sincronizarEntregasOffline()">
                    <i class="fas fa-cloud-upload-alt"></i> Sincronizar (<span id="qtdFilaOffline">0</span>)
                </button>
            </div>
        </div>`;

        const header = container.querySelector('.almo-header');
        if (header) {
            header.insertAdjacentHTML('afterend', barraHtml);
        } else {
            container.insertAdjacentHTML('afterbegin', barraHtml);
        }

        if (!document.getElementById('modalEntregaEpiOffline')) {
            const modalHtml = `
            <div id="modalEntregaEpiOffline" class="almo-modal" style="z-index:10050;">
                <div class="almo-modal-content" style="max-width:760px;">
                    <span class="almo-close" onclick="fecharModalEntregaEpiOffline()">&times;</span>
                    <h3 style="color:#34d399; margin-top:0; font-size:1.4rem; display:flex; align-items:center; gap:10px;">
                        <i class="fas fa-hard-hat"></i> Entrega de EPI / Material (Modo Campo)
                    </h3>
                    <p style="color:#94a3b8; font-size:0.88rem; margin-top:-6px; margin-bottom:16px;">
                        Funciona sem internet. Os dados e assinaturas ficam salvos no aparelho até sincronizar.
                    </p>

                    <div id="passoDadosEpiOffline">
                        <div class="baixa-os-box">
                            <label class="baixa-os-label"><i class="fas fa-user"></i> 1. Colaborador (Recebedor)</label>
                            <input type="text" id="offInputColab" list="offListaColabs" class="baixa-os-input" placeholder="Digite ou selecione o colaborador..." autocomplete="off">
                            <datalist id="offListaColabs"></datalist>
                        </div>

                        <div class="baixa-os-box">
                            <label class="baixa-os-label"><i class="fas fa-box-open"></i> 2. Adicionar EPIs / Materiais</label>
                            <div style="display:grid; grid-template-columns:2fr 0.7fr auto; gap:10px; align-items:end;" class="express-grid">
                                <div style="position:relative;">
                                    <input type="text" id="offInputPeca" class="baixa-os-input" placeholder="Buscar EPI por nome ou código..." oninput="filtrarPecasOffline()" onclick="filtrarPecasOffline()" autocomplete="off">
                                    <div id="offDropdownPecas" class="baixa-peca-dropdown"></div>
                                </div>
                                <div>
                                    <input type="number" id="offInputQtd" class="baixa-os-input" value="1" min="1" step="1" style="text-align:center; font-weight:bold;">
                                </div>
                                <div>
                                    <button type="button" class="btn-modern btn-primary" style="height:44px;" onclick="adicionarItemEpiOffline()">
                                        <i class="fas fa-plus"></i> Add
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div class="almo-table-container" style="background:#0f172a; min-height:110px; margin-bottom:16px;">
                            <table class="almo-table" style="min-width:460px;">
                                <thead>
                                    <tr>
                                        <th>EPI / Material</th>
                                        <th style="text-align:center; width:80px;">Qtd</th>
                                        <th style="text-align:center; width:70px;">Remover</th>
                                    </tr>
                                </thead>
                                <tbody id="offTbodyItens">
                                    <tr><td colspan="3" style="text-align:center; color:#64748b; padding:20px;">Nenhum item adicionado.</td></tr>
                                </tbody>
                            </table>
                        </div>

                        <div style="display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap;">
                            <button type="button" class="btn-modern btn-dark" onclick="fecharModalEntregaEpiOffline()">Cancelar</button>
                            <button type="button" class="btn-modern btn-success" onclick="irParaAssinaturaOffline()">
                                Colher Assinaturas <i class="fas fa-signature"></i>
                            </button>
                        </div>
                    </div>

                    <div id="passoAssinaturaEpiOffline" style="display:none; text-align:center;">
                        <div style="background:#fff; border-radius:8px; padding:12px; margin-bottom:14px;">
                            <p style="color:#0f172a; font-weight:bold; margin:0 0 8px 0;">1. Assinatura do Colaborador (Recebedor)</p>
                            <canvas id="offCanvasColab" width="500" height="160" style="border:2px dashed #cbd5e1; touch-action:none; width:100%; border-radius:6px;"></canvas>
                            <div style="text-align:right; margin-top:6px;">
                                <button type="button" class="btn-action-sm btn-warning" onclick="limparAssinaturaOffline('colab')"><i class="fas fa-eraser"></i> Limpar</button>
                            </div>
                        </div>

                        <div style="background:#fff; border-radius:8px; padding:12px; margin-bottom:16px;">
                            <p style="color:#0f172a; font-weight:bold; margin:0 0 8px 0;">2. Assinatura do Entregador</p>
                            <canvas id="offCanvasEnt" width="500" height="160" style="border:2px dashed #cbd5e1; touch-action:none; width:100%; border-radius:6px;"></canvas>
                            <div style="text-align:right; margin-top:6px;">
                                <button type="button" class="btn-action-sm btn-warning" onclick="limparAssinaturaOffline('ent')"><i class="fas fa-eraser"></i> Limpar</button>
                            </div>
                        </div>

                        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
                            <button type="button" class="btn-modern btn-dark" onclick="voltarDadosEpiOffline()"><i class="fas fa-arrow-left"></i> Voltar</button>
                            <button type="button" class="btn-modern btn-success" onclick="salvarEntregaNaFilaOffline()">
                                <i class="fas fa-save"></i> Salvar Entrega
                            </button>
                        </div>
                    </div>
                </div>
            </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);
        }

        atualizarBarraOffline();
    }

    function atualizarBarraOffline() {
        const badge = document.getElementById('badgeStatusRede');
        const info = document.getElementById('infoCacheOffline');
        const btnSync = document.getElementById('btnSincronizarOffline');
        const qtdSpan = document.getElementById('qtdFilaOffline');
        if (!badge) return;

        const online = navigator.onLine;
        badge.style.background = online ? '#10b981' : '#ef4444';
        badge.innerHTML = online
            ? '<i class="fas fa-wifi"></i> Online'
            : '<i class="fas fa-plane"></i> Offline (Campo)';

        const cache = lerCacheOffline();
        if (cache.atualizado_em) {
            const dt = new Date(cache.atualizado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
            info.innerHTML = `<i class="fas fa-check-circle" style="color:#34d399;"></i> Dados de campo baixados em <b>${dt}</b> (${cache.pecas.length} itens • ${cache.colaboradores.length} colabs)`;
        } else {
            info.innerHTML = '<i class="fas fa-exclamation-circle" style="color:#fbbf24;"></i> Clique em <b>Baixar p/ Campo</b> antes de sair para área sem sinal.';
        }

        const fila = lerFilaOffline();
        if (btnSync && qtdSpan) {
            qtdSpan.innerText = fila.length;
            btnSync.style.display = fila.length > 0 ? 'inline-flex' : 'none';
        }
    }

    // ==================== BAIXAR DADOS PARA CAMPO ====================
    window.baixarDadosCampoOffline = async function () {
        if (!navigator.onLine) {
            Swal.fire('Sem Internet', 'Conecte-se à internet antes de baixar os dados para uso em campo.', 'warning');
            return;
        }

        Swal.fire({ title: 'Baixando dados...', text: 'Salvando EPIs e colaboradores no aparelho.', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

        try {
            const pecas = (typeof db !== 'undefined' && db.getPecas) ? (await db.getPecas() || []) : [];

            let qColabs = window.supabaseClient
                .from('rh_colaboradores')
                .select('id, nome')
                .eq('status', 'Ativo')
                .order('nome');
            if (typeof window.aplicarFiltroFilial === 'function') {
                qColabs = window.aplicarFiltroFilial(qColabs);
            }
            const { data: colabs, error: errColabs } = await qColabs;
            if (errColabs) throw errColabs;

            const pacote = {
                atualizado_em: new Date().toISOString(),
                pecas: pecas.map(p => ({
                    id: p.id,
                    codigo: p.codigo || 'S/N',
                    nome: p.nome,
                    unidade: p.unidade || 'UN',
                    quantidade: parseFloat(p.quantidade || 0),
                    preco_medio: parseFloat(p.preco_medio || 0)
                })),
                colaboradores: (colabs || []).map(c => c.nome).filter(Boolean)
            };

            salvarCacheOffline(pacote);
            atualizarBarraOffline();

            Swal.fire('Pronto para o Campo!', `${pacote.pecas.length} itens e ${pacote.colaboradores.length} colaboradores salvos no celular.`, 'success');
        } catch (e) {
            console.error('[Offline] Erro ao baixar dados:', e);
            Swal.fire('Erro', 'Não foi possível baixar os dados: ' + (e.message || e), 'error');
        }
    };

    // ==================== MODAL NOVA ENTREGA EPI OFFLINE ====================
    window.abrirModalEntregaEpiOffline = function () {
        const cache = lerCacheOffline();
        if (!cache.pecas || cache.pecas.length === 0) {
            Swal.fire('Dados não baixados', 'Clique primeiro em "Baixar p/ Campo" enquanto estiver com internet.', 'warning');
            return;
        }

        itensEntregaOffline = [];
        pecaSelOffline = null;

        const datalist = document.getElementById('offListaColabs');
        if (datalist) {
            datalist.innerHTML = cache.colaboradores.map(nome => `<option value="${nome}">`).join('');
        }

        document.getElementById('offInputColab').value = '';
        document.getElementById('offInputPeca').value = '';
        document.getElementById('offInputQtd').value = '1';
        document.getElementById('offDropdownPecas').style.display = 'none';
        document.getElementById('passoDadosEpiOffline').style.display = 'block';
        document.getElementById('passoAssinaturaEpiOffline').style.display = 'none';

        renderizarItensEpiOffline();
        document.getElementById('modalEntregaEpiOffline').style.display = 'flex';
    };

    window.fecharModalEntregaEpiOffline = function () {
        document.getElementById('modalEntregaEpiOffline').style.display = 'none';
    };

    window.filtrarPecasOffline = function () {
        const inp = document.getElementById('offInputPeca');
        const dd = document.getElementById('offDropdownPecas');
        const cache = lerCacheOffline();
        const termo = (inp.value || '').trim().toLowerCase();
        pecaSelOffline = null;

        const filtradas = cache.pecas.filter(p =>
            !termo || p.nome.toLowerCase().includes(termo) || p.codigo.toLowerCase().includes(termo)
        ).slice(0, 30);

        if (filtradas.length === 0) {
            dd.innerHTML = '<div style="padding:10px; color:#94a3b8; text-align:center;">Nenhum item encontrado.</div>';
        } else {
            dd.innerHTML = filtradas.map(p => `
                <div class="baixa-peca-opt" onclick="selecionarPecaOffline(${p.id})">
                    <div>
                        <strong style="color:#f8fafc;">${p.nome}</strong><br>
                        <small style="color:#60a5fa; font-family:monospace;">${p.codigo}</small>
                    </div>
                    <span style="color:#34d399; font-weight:bold;">${p.quantidade} ${p.unidade}</span>
                </div>`).join('');
        }
        dd.style.display = 'block';
    };

    window.selecionarPecaOffline = function (id) {
        const cache = lerCacheOffline();
        const peca = cache.pecas.find(p => String(p.id) === String(id));
        if (!peca) return;
        pecaSelOffline = peca;
        document.getElementById('offInputPeca').value = `[${peca.codigo}] ${peca.nome}`;
        document.getElementById('offDropdownPecas').style.display = 'none';
    };

    window.adicionarItemEpiOffline = function () {
        if (!pecaSelOffline) {
            Swal.fire('Atenção', 'Selecione um EPI/material da lista.', 'warning');
            return;
        }
        const qtd = parseFloat(document.getElementById('offInputQtd').value || '0');
        if (isNaN(qtd) || qtd <= 0) {
            Swal.fire('Atenção', 'Informe uma quantidade válida.', 'warning');
            return;
        }

        const existente = itensEntregaOffline.find(i => String(i.peca_id) === String(pecaSelOffline.id));
        if (existente) {
            existente.quantidade += qtd;
        } else {
            itensEntregaOffline.push({
                peca_id: pecaSelOffline.id,
                codigo: pecaSelOffline.codigo,
                nome: pecaSelOffline.nome,
                unidade: pecaSelOffline.unidade,
                valor_unitario: pecaSelOffline.preco_medio || 0,
                quantidade: qtd
            });
        }

        pecaSelOffline = null;
        document.getElementById('offInputPeca').value = '';
        document.getElementById('offInputQtd').value = '1';
        renderizarItensEpiOffline();
    };

    window.removerItemEpiOffline = function (idx) {
        itensEntregaOffline.splice(idx, 1);
        renderizarItensEpiOffline();
    };

    function renderizarItensEpiOffline() {
        const tbody = document.getElementById('offTbodyItens');
        if (!tbody) return;
        if (itensEntregaOffline.length === 0) {
            tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:#64748b; padding:20px;">Nenhum item adicionado.</td></tr>';
            return;
        }
        tbody.innerHTML = itensEntregaOffline.map((item, idx) => `
            <tr>
                <td><strong style="color:#f8fafc;">${item.nome}</strong> <small style="color:#60a5fa;">(${item.codigo})</small></td>
                <td style="text-align:center; font-weight:bold; color:#34d399;">${item.quantidade} ${item.unidade}</td>
                <td style="text-align:center;">
                    <button type="button" class="btn-action-sm btn-danger" onclick="removerItemEpiOffline(${idx})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>`).join('');
    }

    // ==================== ASSINATURA OFFLINE ====================
    function initCanvasOffline() {
        const c1 = document.getElementById('offCanvasColab');
        const c2 = document.getElementById('offCanvasEnt');
        if (!c1 || !c2) return;

        if (offCanvasColab !== c1) {
            offCanvasColab = c1;
            offCtxColab = c1.getContext('2d');
            vincularEventosCanvasOffline(c1, offCtxColab, 'colab');
        }
        if (offCanvasEnt !== c2) {
            offCanvasEnt = c2;
            offCtxEnt = c2.getContext('2d');
            vincularEventosCanvasOffline(c2, offCtxEnt, 'ent');
        }
    }

    function vincularEventosCanvasOffline(canvas, ctx, tipo) {
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#000';
        const getPos = (e) => {
            const rect = canvas.getBoundingClientRect();
            const cx = e.touches ? e.touches[0].clientX : e.clientX;
            const cy = e.touches ? e.touches[0].clientY : e.clientY;
            return { x: (cx - rect.left) * (canvas.width / rect.width), y: (cy - rect.top) * (canvas.height / rect.height) };
        };
        const start = (e) => {
            e.preventDefault();
            if (tipo === 'colab') { offDrawColab = true; offHasColab = true; }
            else { offDrawEnt = true; offHasEnt = true; }
            const p = getPos(e);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
        };
        const move = (e) => {
            e.preventDefault();
            if (tipo === 'colab' ? !offDrawColab : !offDrawEnt) return;
            const p = getPos(e);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
        };
        const stop = () => {
            if (tipo === 'colab') offDrawColab = false;
            else offDrawEnt = false;
            ctx.closePath();
        };
        canvas.addEventListener('mousedown', start);
        canvas.addEventListener('mousemove', move);
        canvas.addEventListener('mouseup', stop);
        canvas.addEventListener('mouseout', stop);
        canvas.addEventListener('touchstart', start, { passive: false });
        canvas.addEventListener('touchmove', move, { passive: false });
        canvas.addEventListener('touchend', stop);
    }

    window.limparAssinaturaOffline = function (tipo) {
        if (tipo === 'colab' && offCtxColab) {
            offCtxColab.clearRect(0, 0, offCanvasColab.width, offCanvasColab.height);
            offHasColab = false;
        }
        if (tipo === 'ent' && offCtxEnt) {
            offCtxEnt.clearRect(0, 0, offCanvasEnt.width, offCanvasEnt.height);
            offHasEnt = false;
        }
    };

    window.irParaAssinaturaOffline = function () {
        const colab = (document.getElementById('offInputColab').value || '').trim();
        if (!colab) {
            Swal.fire('Atenção', 'Informe o nome do colaborador que está recebendo.', 'warning');
            return;
        }
        if (itensEntregaOffline.length === 0) {
            Swal.fire('Atenção', 'Adicione pelo menos um EPI/material.', 'warning');
            return;
        }
        document.getElementById('passoDadosEpiOffline').style.display = 'none';
        document.getElementById('passoAssinaturaEpiOffline').style.display = 'block';
        setTimeout(() => {
            initCanvasOffline();
            limparAssinaturaOffline('colab');
            limparAssinaturaOffline('ent');
        }, 150);
    };

    window.voltarDadosEpiOffline = function () {
        document.getElementById('passoAssinaturaEpiOffline').style.display = 'none';
        document.getElementById('passoDadosEpiOffline').style.display = 'block';
    };

    window.salvarEntregaNaFilaOffline = function () {
        const colab = (document.getElementById('offInputColab').value || '').trim();
        const username = window.currentUser ? window.currentUser.username : 'Campo';
        const agora = new Date().toISOString();

        const registro = {
            id_local: 'OFF_' + Date.now(),
            created_at: agora,
            colaborador_nome: colab,
            usuario_solicitante: username,
            usuario_entregador: username,
            assinatura_colab_base64: offHasColab && offCanvasColab ? offCanvasColab.toDataURL('image/png') : null,
            assinatura_ent_base64: offHasEnt && offCanvasEnt ? offCanvasEnt.toDataURL('image/png') : null,
            itens: [...itensEntregaOffline]
        };

        const fila = lerFilaOffline();
        fila.push(registro);
        salvarFilaOffline(fila);
        fecharModalEntregaEpiOffline();

        if (navigator.onLine) {
            Swal.fire({
                title: 'Entrega Salva!',
                text: 'Você está com internet agora. Deseja enviar para o banco de dados imediatamente?',
                icon: 'success',
                showCancelButton: true,
                confirmButtonText: 'Sim, Sincronizar',
                cancelButtonText: 'Depois'
            }).then(res => {
                if (res.isConfirmed) sincronizarEntregasOffline();
            });
        } else {
            Swal.fire('Salvo no Aparelho!', 'A entrega foi gravada offline. Assim que pegar internet, clique em Sincronizar.', 'success');
        }
    };

    // ==================== SINCRONIZAR COM SUPABASE ====================
    window.sincronizarEntregasOffline = async function () {
        const fila = lerFilaOffline();
        if (fila.length === 0) return;

        if (!navigator.onLine) {
            Swal.fire('Sem Internet', 'Aguarde recuperar o sinal de internet para sincronizar.', 'warning');
            return;
        }

        Swal.fire({ title: 'Sincronizando...', text: `Enviando ${fila.length} entrega(s) de campo para o banco...`, allowOutsideClick: false, didOpen: () => Swal.showLoading() });

        const restantes = [];
        let enviadas = 0;

        for (const reg of fila) {
            try {
                let colabUrl = null;
                let entUrl = null;
                const pastaColab = reg.colaborador_nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_').toUpperCase();

                if (reg.assinatura_colab_base64) {
                    const arq = `${pastaColab}/sig_colab_off_${Date.now()}_${Math.floor(Math.random() * 1000)}.png`;
                    const { error } = await window.supabaseClient.storage.from('assinaturas').upload(arq, base64ParaBlobOffline(reg.assinatura_colab_base64, 'image/png'), { contentType: 'image/png' });
                    colabUrl = !error ? window.supabaseClient.storage.from('assinaturas').getPublicUrl(arq).data.publicUrl : reg.assinatura_colab_base64;
                }

                if (reg.assinatura_ent_base64) {
                    const arq = `${pastaColab}/sig_ent_off_${Date.now()}_${Math.floor(Math.random() * 1000)}.png`;
                    const { error } = await window.supabaseClient.storage.from('assinaturas').upload(arq, base64ParaBlobOffline(reg.assinatura_ent_base64, 'image/png'), { contentType: 'image/png' });
                    entUrl = !error ? window.supabaseClient.storage.from('assinaturas').getPublicUrl(arq).data.publicUrl : reg.assinatura_ent_base64;
                }

                for (const item of reg.itens) {
                    let payloadReq = {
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
                    if (typeof window.injetarFilial === 'function') {
                        payloadReq = window.injetarFilial(payloadReq);
                    }

                    const { data: inserted, error: errIns } = await window.supabaseClient
                        .from('almoxarifado_requisicoes')
                        .insert([payloadReq])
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
                        nota_fiscal: `RM-RH #${inserted ? inserted.id : 'OFF'} (Campo)`
                    });
                }

                enviadas++;
            } catch (err) {
                console.error('[Offline] Falha ao sincronizar registro:', reg.id_local, err);
                restantes.push(reg);
            }
        }

        salvarFilaOffline(restantes);
        if (typeof carregarDadosEntregas === 'function') {
            await carregarDadosEntregas();
        }

        if (restantes.length === 0) {
            Swal.fire('Sincronização Concluída!', `${enviadas} entrega(s) enviada(s) ao banco de dados com sucesso.`, 'success');
        } else {
            Swal.fire('Sincronização Parcial', `${enviadas} enviada(s) e ${restantes.length} ainda pendente(s). Tente novamente com sinal estável.`, 'warning');
        }
    };

    // ==================== INICIALIZAÇÃO AUTOMÁTICA ====================
    const renderOriginal = window.renderizarAlmoxarifadoEntregas;
    window.renderizarAlmoxarifadoEntregas = async function () {
        injetarInterfaceOffline();
        if (navigator.onLine && typeof renderOriginal === 'function') {
            await renderOriginal();
        }
    };

    // Caso o script carregue depois do HTML já estar na tela
    setTimeout(injetarInterfaceOffline, 300);

    window.addEventListener('online', () => {
        atualizarBarraOffline();
        const fila = lerFilaOffline();
        if (fila.length > 0 && window.Swal) {
            Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'info',
                title: `Internet voltou! ${fila.length} entrega(s) aguardando sincronização.`,
                showConfirmButton: false,
                timer: 4000
            });
        }
    });

    window.addEventListener('offline', atualizarBarraOffline);
})();