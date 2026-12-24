// ==================== core/js/advertencia_app.js (NOVA ABORDAGEM / ADVERTÊNCIA RH NO APP) ====================
(function () {
    let colabsCacheAdv = [];
    let matrizCacheAdv = [];
    let historicoAdvCache = [];
    let alcadaCacheAdv = { filial_tem_coordenador: false, supervisores: [], coordenadores: [], gerentes: [] };

    function esc(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function hojeISO() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function notificar(msg, tipo = 'info') {
        if (typeof window.mostrarToast === 'function') window.mostrarToast(msg, tipo);
        else alert(msg);
    }

    function determinarNivelMatriz(item, nOcor) {
        if (!item) return 'Orientação Educativa Notificada';
        const nStr = `${Math.max(1, parseInt(nOcor, 10) || 1)}ª`;
        if (item.nivel_1_orientacao === nStr) return 'Orientação Educativa Notificada';
        if (item.nivel_2_adv_1 === nStr) return 'Advertência Escrita (1ª)';
        if (item.nivel_3_adv_2 === nStr) return 'Advertência Escrita (2ª)';
        if (item.nivel_4_suspensao === nStr) return 'Suspensão Temporária do contrato de trabalho';
        if (item.nivel_5_rescisao === nStr) return 'Rescisão do Contrato de Trabalho';
        return 'Rescisão do Contrato de Trabalho';
    }

    window.renderizarTelaNovaAdvertenciaApp = async function () {
        const mainContent = document.getElementById('conteudo-principal');
        if (!mainContent) return;

        if (!navigator.onLine) {
            mainContent.innerHTML = `
                <div class="aprov-page-wrap">
                    <div class="aprov-empty-box">
                        <i class="fas fa-wifi" style="font-size:2rem; color:#f59e0b;"></i>
                        <strong style="color:#f8fafc;">Conexão necessária</strong>
                        <span style="color:#94a3b8; font-size:0.8rem; max-width:280px; line-height:1.45;">
                            O lançamento de Abordagem / Advertência consulta o histórico disciplinar na Matriz e exige assinatura digital com PIN online.
                        </span>
                    </div>
                </div>`;
            return;
        }

        mainContent.innerHTML = '<div class="mobile-skeleton-wrap"><div class="mobile-skeleton-card lg"></div><div class="mobile-skeleton-card lg"></div></div>';

        try {
            const client = window.supabaseClient;
            const rawFilial = window.currentUser && window.currentUser.filial_id;
            const filialId = (rawFilial !== null && rawFilial !== undefined && rawFilial !== '' && rawFilial !== 'CENTRAL')
                ? parseInt(String(rawFilial), 10)
                : null;

            let qCol = client.from('colaboradores').select('id, nome, cod_funcionario, funcao, cpf, filial_id, status, ativo, data_desligamento').order('nome');
            let qHist = client.from('rh_advertencias').select('id, colaborador_id, matriz_id, codigo_desvio');
            if (filialId !== null && !isNaN(filialId)) {
                qCol = qCol.eq('filial_id', filialId);
                qHist = qHist.eq('filial_id', filialId);
            }

            const [rCol, rMat, rHist, rAlc] = await Promise.all([
                qCol,
                client.from('rh_matriz_consequencias').select('*').eq('ativo', true).order('codigo'),
                qHist,
                client.rpc('sgc_listar_alcada_oc', { p_modulo_id: 'rh_advertencias', p_filial_id: isNaN(filialId) ? null : filialId })
            ]);

            colabsCacheAdv = (rCol.data || []).filter(c =>
                c.ativo !== false && !c.data_desligamento &&
                !String(c.status || 'ATIVO').toUpperCase().includes('INATIVO') &&
                !String(c.status || 'ATIVO').toUpperCase().includes('DESLIGADO')
            );
            matrizCacheAdv = rMat.data || [];
            historicoAdvCache = rHist.data || [];
            alcadaCacheAdv = (rAlc.data && rAlc.data.ok)
                ? rAlc.data
                : { filial_tem_coordenador: false, supervisores: [], coordenadores: [], gerentes: [] };

            const hoje = hojeISO();
            const aplicador = (window.currentUser && (window.currentUser.nome_completo || window.currentUser.username)) || 'Usuário';

            const optColabs = colabsCacheAdv.map(c => `<option value="${esc(c.id)}">${esc(c.nome)} (${esc(c.funcao || '-')})</option>`).join('');
            const optMat = matrizCacheAdv.map(m => `<option value="${m.id}">[${esc(m.codigo)}] (${esc(m.natureza)}) ${esc(String(m.descricao || '').slice(0, 72))}</option>`).join('');

            const optSup = (alcadaCacheAdv.supervisores || []).map(s => `<option value="${s.id}" data-nome="${esc(s.nome_completo)}">${esc(s.nome_completo)} — ${esc(s.cargo_nome)}</option>`).join('');
            const optCoord = (alcadaCacheAdv.coordenadores || []).map(c => `<option value="${c.id}" data-nome="${esc(c.nome_completo)}">${esc(c.nome_completo)} — ${esc(c.cargo_nome)}</option>`).join('');
            const optGer = (alcadaCacheAdv.gerentes || []).map(g => `<option value="${g.id}" data-nome="${esc(g.nome_completo)}">${esc(g.nome_completo)} — ${esc(g.cargo_nome)}</option>`).join('');

            mainContent.innerHTML = `
                <form id="formAdvMobileApp" class="aprov-page-wrap" onsubmit="salvarEAssinarAdvertenciaMobileApp(event)">
                    <div class="adv-mob-card">
                        <div class="adv-mob-sec-title"><i class="fas fa-gavel" style="color:#fbbf24;"></i> Dados da Abordagem / Medida</div>

                        <label class="adv-mob-lbl">Colaborador *</label>
                        <input type="text" id="advMobBuscaColab" class="adv-mob-input" placeholder="Filtrar nome do colaborador..." oninput="filtrarSelectAdvMobile('colab')" autocomplete="off">
                        <select id="advMobColab" class="adv-mob-select" required onchange="recalcularSugestaoAdvMobile()">
                            <option value="">Selecione o colaborador...</option>
                            ${optColabs}
                        </select>

                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                            <div>
                                <label class="adv-mob-lbl">Data do Ocorrido *</label>
                                <input type="date" id="advMobDataFato" class="adv-mob-input" value="${hoje}" required>
                            </div>
                            <div>
                                <label class="adv-mob-lbl">Placa / Equip.</label>
                                <input type="text" id="advMobPlaca" class="adv-mob-input" placeholder="Ex: RQV2A64">
                            </div>
                        </div>

                        <label class="adv-mob-lbl">Enquadramento na Matriz (DVS) *</label>
                        <input type="text" id="advMobBuscaMat" class="adv-mob-input" placeholder="Filtrar código DVS ou palavra..." oninput="filtrarSelectAdvMobile('matriz')" autocomplete="off">
                        <select id="advMobMatriz" class="adv-mob-select" required onchange="recalcularSugestaoAdvMobile()">
                            <option value="">Selecione o desvio da Matriz...</option>
                            ${optMat}
                        </select>

                        <div id="advMobSugestaoBox" style="display:none; padding:10px 12px; border-radius:10px; background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.4); font-size:0.76rem; color:#fde68a;"></div>

                        <div style="display:grid; grid-template-columns:1fr 90px; gap:8px;">
                            <div>
                                <label class="adv-mob-lbl">Medida Disciplinar *</label>
                                <select id="advMobNivel" class="adv-mob-select" required onchange="toggleSuspensaoAdvMobile()">
                                    <option value="Orientação Educativa Notificada">1. Orientação Educativa</option>
                                    <option value="Advertência Escrita (1ª)">2. Advertência Escrita (1ª)</option>
                                    <option value="Advertência Escrita (2ª)">3. Advertência Escrita (2ª)</option>
                                    <option value="Suspensão Temporária do contrato de trabalho">4. Suspensão Temporária</option>
                                    <option value="Rescisão do Contrato de Trabalho">5. Rescisão Contratual</option>
                                </select>
                            </div>
                            <div>
                                <label class="adv-mob-lbl">Ocorrência</label>
                                <input type="number" id="advMobOcorNum" class="adv-mob-input" min="1" value="1">
                            </div>
                        </div>

                        <div id="advMobBoxSusp" style="display:none; grid-template-columns:1fr 1fr; gap:8px; background:rgba(249,115,22,0.12); border:1px solid rgba(249,115,22,0.35); border-radius:10px; padding:10px;">
                            <div>
                                <label class="adv-mob-lbl">Dias Suspensão</label>
                                <input type="number" id="advMobDiasSusp" class="adv-mob-input" min="1" max="30" value="1">
                            </div>
                            <div>
                                <label class="adv-mob-lbl">Início Suspensão</label>
                                <input type="date" id="advMobIniSusp" class="adv-mob-input" value="${hoje}">
                            </div>
                        </div>

                        <label class="adv-mob-lbl">Local / Fazenda</label>
                        <input type="text" id="advMobLocal" class="adv-mob-input" placeholder="Ex: Pátio / BR-101 / Fazenda...">

                        <label class="adv-mob-lbl">Relato Detalhado do Fato *</label>
                        <textarea id="advMobRelato" class="adv-mob-textarea" rows="4" required placeholder="Descreva data, horário, local e o fato apurado (sairá no corpo da Carta)..."></textarea>
                    </div>

                    <div class="adv-mob-card">
                        <div class="adv-mob-sec-title"><i class="fas fa-signature" style="color:#c084fc;"></i> Alçada &amp; Assinatura Digital</div>
                        <div style="font-size:0.75rem; color:#94a3b8; margin-bottom:4px;">Aplicador: <strong style="color:#38bdf8;">${esc(aplicador)}</strong></div>

                        <label class="adv-mob-lbl">Supervisor Responsável</label>
                        <select id="advMobSupDest" class="adv-mob-select">
                            <option value="">Qualquer Supervisor da Filial</option>
                            ${optSup}
                        </select>

                        ${alcadaCacheAdv.filial_tem_coordenador ? `
                            <label class="adv-mob-lbl">Coordenador da Filial</label>
                            <select id="advMobCoordDest" class="adv-mob-select">
                                <option value="__QUALQUER__">Qualquer Coordenador da Filial</option>
                                <option value="__SEM_COORD__">Pular Coordenador (Sup. → Gerente)</option>
                                ${optCoord}
                            </select>` : ''}

                        <label class="adv-mob-lbl">Gerente / Aprovador</label>
                        <select id="advMobGerDest" class="adv-mob-select">
                            <option value="">Qualquer Gerente / Aprovador</option>
                            ${optGer}
                        </select>
                    </div>

                    <button type="submit" id="btnEnviarAdvMobile" class="native-sheet-btn" style="background:linear-gradient(135deg,#7c3aed,#6d28d9); margin-top:0;">
                        <i class="fas fa-signature"></i> Salvar e Assinar com PIN
                    </button>
                </form>
            `;
        } catch (err) {
            mainContent.innerHTML = `<div class="aprov-empty-box"><strong style="color:#f87171;">Erro ao carregar módulo</strong><span style="font-size:0.78rem; color:#94a3b8;">${esc(err.message || err)}</span></div>`;
        }
    };

    window.filtrarSelectAdvMobile = function (tipo) {
        if (tipo === 'colab') {
            const termo = (document.getElementById('advMobBuscaColab')?.value || '').trim().toLowerCase();
            const sel = document.getElementById('advMobColab');
            if (!sel) return;
            const atual = sel.value;
            sel.innerHTML = '<option value="">Selecione o colaborador...</option>' +
                colabsCacheAdv
                    .filter(c => !termo || String(c.nome || '').toLowerCase().includes(termo) || String(c.funcao || '').toLowerCase().includes(termo))
                    .map(c => `<option value="${esc(c.id)}">${esc(c.nome)} (${esc(c.funcao || '-')})</option>`).join('');
            sel.value = atual;
        } else {
            const termo = (document.getElementById('advMobBuscaMat')?.value || '').trim().toLowerCase();
            const sel = document.getElementById('advMobMatriz');
            if (!sel) return;
            const atual = sel.value;
            sel.innerHTML = '<option value="">Selecione o desvio da Matriz...</option>' +
                matrizCacheAdv
                    .filter(m => !termo || String(m.codigo || '').toLowerCase().includes(termo) || String(m.descricao || '').toLowerCase().includes(termo) || String(m.natureza || '').toLowerCase().includes(termo))
                    .map(m => `<option value="${m.id}">[${esc(m.codigo)}] (${esc(m.natureza)}) ${esc(String(m.descricao || '').slice(0, 72))}</option>`).join('');
            sel.value = atual;
        }
    };

    window.toggleSuspensaoAdvMobile = function () {
        const nivel = document.getElementById('advMobNivel')?.value || '';
        const box = document.getElementById('advMobBoxSusp');
        if (box) box.style.display = nivel.includes('Suspensão') ? 'grid' : 'none';
    };

    window.recalcularSugestaoAdvMobile = function () {
        const colabId = document.getElementById('advMobColab')?.value;
        const matId = document.getElementById('advMobMatriz')?.value;
        const box = document.getElementById('advMobSugestaoBox');
        if (!box || !matId) { if (box) box.style.display = 'none'; return; }

        const item = matrizCacheAdv.find(m => String(m.id) === String(matId));
        if (!item) return;

        let ant = 0;
        if (colabId) {
            historicoAdvCache.forEach(h => {
                if (String(h.colaborador_id) === String(colabId) && (String(h.matriz_id) === String(item.id) || h.codigo_desvio === item.codigo)) {
                    ant++;
                }
            });
        }
        const prox = ant + 1;
        const sugerida = determinarNivelMatriz(item, prox);

        document.getElementById('advMobOcorNum').value = prox;
        document.getElementById('advMobNivel').value = sugerida;
        window.toggleSuspensaoAdvMobile();

        box.style.display = 'block';
        box.innerHTML = `<strong>Matriz (${esc(item.codigo)} • ${esc(item.natureza)}):</strong> ${prox}ª ocorrência → Sugestão: <u>${esc(sugerida)}</u> (${ant} anterior(es) neste código).`;
    };

    window.salvarEAssinarAdvertenciaMobileApp = async function (event) {
        if (event) event.preventDefault();
        if (!navigator.onLine || !window.supabaseClient || !window.currentUser) {
            notificar('Conecte-se à internet para registrar e assinar.', 'warning');
            return;
        }

        const colabId = document.getElementById('advMobColab')?.value;
        const matId = document.getElementById('advMobMatriz')?.value;
        const colab = colabsCacheAdv.find(c => String(c.id) === String(colabId));
        const item = matrizCacheAdv.find(m => String(m.id) === String(matId));
        if (!colab || !item) {
            notificar('Selecione o colaborador e o desvio da Matriz.', 'warning');
            return;
        }

        const nivel = document.getElementById('advMobNivel').value;
        const isSusp = nivel.includes('Suspensão');
        const diasSusp = isSusp ? (parseInt(document.getElementById('advMobDiasSusp')?.value, 10) || 1) : 0;
        const iniSusp = isSusp ? (document.getElementById('advMobIniSusp')?.value || null) : null;
        let retSusp = null;
        if (isSusp && iniSusp && diasSusp > 0) {
            const dt = new Date(iniSusp + 'T00:00:00');
            dt.setDate(dt.getDate() + diasSusp);
            retSusp = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        }

        const selSup = document.getElementById('advMobSupDest');
        const supId = selSup && selSup.value ? Number(selSup.value) : null;
        const supNome = (selSup && selSup.selectedIndex > 0) ? selSup.options[selSup.selectedIndex].getAttribute('data-nome') : null;

        const selCoord = document.getElementById('advMobCoordDest');
        const exigeCoord = Boolean(alcadaCacheAdv.filial_tem_coordenador && selCoord && selCoord.value !== '__SEM_COORD__');
        const coordId = (exigeCoord && selCoord && /^\d+$/.test(selCoord.value)) ? Number(selCoord.value) : null;
        const coordNome = (coordId && selCoord && selCoord.selectedIndex >= 0) ? selCoord.options[selCoord.selectedIndex].getAttribute('data-nome') : null;

        const selGer = document.getElementById('advMobGerDest');
        const gerId = selGer && selGer.value ? Number(selGer.value) : null;
        const gerNome = (selGer && selGer.selectedIndex > 0) ? selGer.options[selGer.selectedIndex].getAttribute('data-nome') : null;

        const aplicador = window.currentUser.nome_completo || window.currentUser.username || 'Sistema';
        const hoje = hojeISO();
        const rawFilial = window.currentUser.filial_id;
        const filialAtiva = (rawFilial !== null && rawFilial !== undefined && rawFilial !== '' && rawFilial !== 'CENTRAL') ? parseInt(String(rawFilial), 10) : null;

        const payload = {
            filial_id: colab.filial_id || filialAtiva,
            colaborador_id: String(colab.id),
            colaborador_nome: colab.nome || '',
            colaborador_matricula: colab.cod_funcionario ? String(colab.cod_funcionario) : null,
            colaborador_funcao: colab.funcao || null,
            colaborador_cpf: colab.cpf || null,
            data_ocorrencia: document.getElementById('advMobDataFato').value || hoje,
            data_aplicacao: hoje,
            matriz_id: item.id,
            codigo_desvio: item.codigo,
            natureza_desvio: item.natureza,
            subnivel_desvio: item.subnivel || null,
            descricao_desvio: item.descricao,
            ocorrencia_numero: parseInt(document.getElementById('advMobOcorNum').value, 10) || 1,
            nivel_aplicacao: nivel,
            dias_suspensao: diasSusp,
            data_inicio_suspensao: iniSusp,
            data_retorno_suspensao: retSusp,
            placa_equipamento: (document.getElementById('advMobPlaca')?.value || '').trim().toUpperCase() || null,
            local_ocorrencia: (document.getElementById('advMobLocal')?.value || '').trim() || null,
            relato_detalhado: (document.getElementById('advMobRelato')?.value || '').trim(),
            aplicado_por: aplicador,
            status_assinatura: 'Pendente Assinatura',
            status_aprovacao: 'Rascunho',
            solicitante_usuario_id: Number(window.currentUser.id),
            solicitante_username: window.currentUser.username,
            supervisor_destino_id: supId,
            supervisor_destino_nome: supNome,
            exige_coordenador: exigeCoord,
            coordenador_destino_id: coordId,
            coordenador_destino_nome: coordNome,
            gerente_destino_id: gerId,
            gerente_destino_nome: gerNome,
            cidade_emissao: 'Mucuri/BA',
            created_by: aplicador,
            updated_by: aplicador,
            updated_at: new Date().toISOString()
        };

        const btn = document.getElementById('btnEnviarAdvMobile');
        if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...'; }

        try {
            const { data: inserida, error } = await window.supabaseClient
                .from('rh_advertencias')
                .insert([payload])
                .select('id')
                .single();
            if (error) throw error;

            notificar('Abordagem salva! Digite seu PIN para assinar e encaminhar.', 'success');

            if (typeof window.abrirTecladoPinExternoApp === 'function' && inserida && inserida.id) {
                await window.abrirTecladoPinExternoApp({
                    modulo_id: 'rh_advertencias',
                    documento_tipo: 'ADVERTENCIA',
                    documento_id: String(inserida.id),
                    papel_assinante: 'SOLICITANTE',
                    titulo_documento: `${nivel} — ${colab.nome}`,
                    filial_nome: (window.currentUser.filiais && window.currentUser.filiais.nome) || '',
                    resumo_dados: {
                        'Colaborador': colab.nome,
                        'Código Desvio': item.codigo,
                        'Natureza': item.natureza,
                        'Medida': nivel
                    }
                }, () => {
                    window.navegarPara('aprovacoes', null);
                });
            } else {
                await window.navegarPara('aprovacoes', null);
            }
        } catch (err) {
            notificar('Erro ao salvar abordagem: ' + (err.message || err), 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-signature"></i> Salvar e Assinar com PIN'; }
        }
    };
})();
