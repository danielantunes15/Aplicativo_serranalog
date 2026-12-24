// ==================== core/js/assinaturas_app.js (APROVAÇÕES & ASSINATURA DIGITAL MOBILE) ====================
(function () {
    let cachePendenciasApp = [];
    let filtroTipoAprovAtual = 'TODOS';
    let pinAtualDigitado = '';
    let contextoPinAtivo = null;
    let callbackSucessoPinExterno = null;
    let fichaAbertaPendencia = null;

    function esc(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function moeda(v) {
        return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    }

    function fmtData(iso) {
        if (!iso) return '—';
        const p = String(iso).slice(0, 10).split('-');
        return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : String(iso);
    }

    function fmtDataHora(iso) {
        if (!iso) return '—';
        try {
            return new Date(iso).toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: '2-digit',
                hour: '2-digit', minute: '2-digit'
            });
        } catch (_) {
            return String(iso);
        }
    }

    function notificar(msg, tipo = 'info') {
        if (typeof window.mostrarToast === 'function') window.mostrarToast(msg, tipo);
        else alert(msg);
    }

    function obterFilialContextoApp() {
        if (!window.currentUser) return null;
        const raw = window.currentUser.filial_id;
        if (raw === null || raw === undefined || raw === '' || raw === 'CENTRAL') return null;
        const n = parseInt(String(raw), 10);
        return isNaN(n) ? null : n;
    }

    // ==================== SHA-256 CANÔNICO (100% IDÊNTICO AO SGC WEB) ====================
    function canonicalizarObjeto(val) {
        if (val === null || val === undefined) return null;
        if (Array.isArray(val)) return val.map(canonicalizarObjeto);
        if (typeof val === 'object') {
            const out = {};
            Object.keys(val).sort().forEach(k => {
                if (val[k] !== undefined) out[k] = canonicalizarObjeto(val[k]);
            });
            return out;
        }
        return val;
    }

    window.gerarHashDocumentoSHA256App = async function (payload) {
        const texto = typeof payload === 'string'
            ? payload
            : JSON.stringify(canonicalizarObjeto(payload || {}));
        const bytes = new TextEncoder().encode(texto);
        const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(hashBuf))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('');
    };

    function montarPayloadOficialOcApp(oc) {
        const itensNorm = (Array.isArray(oc.itens) ? oc.itens : []).map(it => ({
            descricao: String(it.descricao || '').trim(),
            unidade: String(it.unidade || 'UN').trim(),
            quantidade: Number(it.quantidade || 0),
            valor_unitario: Number(it.valor_unitario || 0),
            subtotal: Number(it.subtotal || 0)
        }));
        return {
            documento_tipo: 'ORDEM_COMPRA',
            id: Number(oc.id),
            numero_ordem: String(oc.numero_ordem || '').trim(),
            tipo_ordem: String(oc.tipo_ordem || '').trim(),
            parceiro_nome: String(oc.parceiro_nome || '').trim(),
            parceiro_cpf_cnpj: String(oc.parceiro_cpf_cnpj || '').trim(),
            solicitante: String(oc.solicitante || oc.criado_por || '').trim(),
            data_emissao: String(oc.data_emissao || '').slice(0, 10),
            centro_custo: String(oc.centro_custo || '').trim(),
            placa_equipamento: String(oc.placa_equipamento || '').trim(),
            numero_os: String(oc.numero_os || '').trim(),
            itens: itensNorm,
            subtotal: Number(oc.subtotal || 0),
            desconto: Number(oc.desconto || 0),
            frete_despesas: Number(oc.frete_despesas || 0),
            valor_total: Number(oc.valor_total || 0),
            forma_pagamento: String(oc.forma_pagamento || '').trim(),
            condicao_pagamento: String(oc.condicao_pagamento || '').trim(),
            observacoes: String(oc.observacoes || '').trim()
        };
    }

    function montarPayloadOficialAdvApp(reg) {
        return {
            documento_tipo: 'ADVERTENCIA',
            id: Number(reg.id),
            colaborador_id: String(reg.colaborador_id || '').trim(),
            colaborador_nome: String(reg.colaborador_nome || '').trim(),
            colaborador_cpf: String(reg.colaborador_cpf || '').trim(),
            data_ocorrencia: String(reg.data_ocorrencia || '').slice(0, 10),
            data_aplicacao: String(reg.data_aplicacao || '').slice(0, 10),
            codigo_desvio: String(reg.codigo_desvio || '').trim(),
            natureza_desvio: String(reg.natureza_desvio || '').trim(),
            subnivel_desvio: String(reg.subnivel_desvio || '').trim(),
            descricao_desvio: String(reg.descricao_desvio || '').trim(),
            ocorrencia_numero: Number(reg.ocorrencia_numero || 1),
            nivel_aplicacao: String(reg.nivel_aplicacao || '').trim(),
            dias_suspensao: Number(reg.dias_suspensao || 0),
            data_inicio_suspensao: String(reg.data_inicio_suspensao || '').slice(0, 10),
            data_retorno_suspensao: String(reg.data_retorno_suspensao || '').slice(0, 10),
            placa_equipamento: String(reg.placa_equipamento || '').trim(),
            local_ocorrencia: String(reg.local_ocorrencia || '').trim(),
            relato_detalhado: String(reg.relato_detalhado || '').trim(),
            aplicado_por: String(reg.aplicado_por || reg.created_by || '').trim(),
            cidade_emissao: String(reg.cidade_emissao || 'Mucuri/BA').trim()
        };
    }

    // ==================== BADGE GLOBAL DE PENDÊNCIAS ====================
    window.atualizarBadgePendenciasAssinaturaApp = async function () {
        if (!navigator.onLine || !window.supabaseClient || !window.currentUser || !window.currentUser.id) {
            return cachePendenciasApp.length;
        }
        try {
            const { data, error } = await window.supabaseClient.rpc('sgc_listar_pendencias_usuario', {
                p_usuario_id: Number(window.currentUser.id),
                p_filial_contexto: obterFilialContextoApp()
            });
            if (error || !data || !data.ok) return 0;

            cachePendenciasApp = Array.isArray(data.pendencias) ? data.pendencias : [];
            const total = cachePendenciasApp.length;

            const badgeNav = document.getElementById('badgeBottomNavAprov');
            if (badgeNav) {
                badgeNav.textContent = total > 99 ? '99+' : String(total);
                badgeNav.style.display = total > 0 ? 'flex' : 'none';
            }

            const badgeLauncher = document.getElementById('badgeLauncherAprov');
            if (badgeLauncher) {
                badgeLauncher.textContent = String(total);
                badgeLauncher.style.display = total > 0 ? 'inline-flex' : 'none';
            }

            const avatarDot = document.getElementById('appHeaderAvatarDot');
            if (avatarDot) {
                const temPin = !!(window.currentUser && window.currentUser.possui_pin_assinatura);
                avatarDot.style.display = 'block';
                avatarDot.classList.toggle('alert', total > 0);
                avatarDot.classList.toggle('pronta', total === 0 && temPin);
            }

            return total;
        } catch (_) {
            return 0;
        }
    };

    // ==================== TELA DE APROVAÇÕES & ASSINATURAS ====================
    function obterEstiloPend(p) {
        const acao = String(p.acao_tipo || 'ASSINAR').toUpperCase();
        const papel = String(p.papel_assinante || '').toUpperCase();
        if (acao === 'APROVAR') {
            return { pillCls: 'st-aprovar', btnCls: 'aprovar', icon: 'fa-check-double', btnTxt: 'Aprovar (Gerente)' };
        }
        if (papel === 'SUPERVISOR') {
            return { pillCls: 'st-sup', btnCls: 'sup', icon: 'fa-signature', btnTxt: 'Assinar (Supervisor)' };
        }
        if (papel === 'COORDENADOR') {
            return { pillCls: 'st-coord', btnCls: 'coord', icon: 'fa-signature', btnTxt: 'Assinar (Coordenador)' };
        }
        if (papel === 'GERENTE') {
            return { pillCls: 'st-gerente', btnCls: 'pin', icon: 'fa-file-signature', btnTxt: 'Confirmar c/ PIN' };
        }
        return { pillCls: 'st-solic', btnCls: 'pin', icon: 'fa-signature', btnTxt: 'Assinar c/ PIN' };
    }

    window.filtrarAprovacoesApp = function (tipo) {
        if (typeof window.appVibrate === 'function') window.appVibrate(12);
        filtroTipoAprovAtual = tipo || 'TODOS';
        renderizarListaCardsAprovacoes();
    };

    function renderizarListaCardsAprovacoes() {
        const listaEl = document.getElementById('listaCardsAprovacoesApp');
        if (!listaEl) return;

        document.querySelectorAll('.aprov-chip[data-aprov-filter]').forEach(ch => {
            ch.classList.toggle('active', ch.getAttribute('data-aprov-filter') === filtroTipoAprovAtual);
        });

        const filtradas = cachePendenciasApp.filter(p => {
            if (filtroTipoAprovAtual === 'TODOS') return true;
            return String(p.documento_tipo || '').toUpperCase() === filtroTipoAprovAtual;
        });

        if (filtradas.length === 0) {
            listaEl.innerHTML = `
                <div class="aprov-empty-box">
                    <i class="fas fa-check-circle" style="font-size:2.2rem; color:#34d399;"></i>
                    <strong style="color:#f8fafc; font-size:0.98rem;">Tudo em dia por aqui!</strong>
                    <span style="color:#94a3b8; font-size:0.8rem; max-width:280px; line-height:1.45;">
                        Nenhum documento aguardando sua aprovação ou assinatura digital neste filtro.
                    </span>
                </div>`;
            return;
        }

        listaEl.innerHTML = filtradas.map(p => {
            const idxReal = cachePendenciasApp.indexOf(p);
            const st = obterEstiloPend(p);
            const isUrg = p.prioridade === 'Urgente';
            const valorHtml = (p.valor_total !== null && p.valor_total !== undefined)
                ? `<span>Valor: <strong style="color:#38bdf8;">${moeda(p.valor_total)}</strong></span>`
                : '';

            return `
                <div class="aprov-card ${isUrg ? 'urgente' : ''}">
                    <div class="aprov-card-badges">
                        <span class="aprov-stage-pill ${st.pillCls}">
                            <i class="fas ${st.icon}"></i> ${esc(p.etapa_label || p.status_documento)}
                        </span>
                        ${isUrg ? '<span class="aprov-urg-tag">Urgente</span>' : ''}
                    </div>
                    <div class="aprov-card-title">${esc(p.titulo_documento)}</div>
                    <div class="aprov-card-meta">
                        <span>Solic.: <strong>${esc(p.solicitante_nome || '—')}</strong></span>
                        ${valorHtml}
                        <span>${esc(p.filial_nome || '')}</span>
                        <span>${esc(fmtDataHora(p.criado_em))}</span>
                    </div>
                    ${p.direcionado_para ? `<div style="font-size:0.72rem; color:#fcd34d;"><i class="fas fa-user-tag"></i> Direcionado a: <strong>${esc(p.direcionado_para)}</strong></div>` : ''}
                    <div class="aprov-card-actions">
                        <button type="button" class="aprov-btn-sec" onclick="abrirFichaAprovacaoApp(${idxReal})">
                            <i class="fas fa-eye"></i> Detalhes
                        </button>
                        <button type="button" class="aprov-btn-pri ${st.btnCls}" onclick="executarAcaoPendenciaApp(${idxReal})">
                            <i class="fas ${st.icon}"></i> ${esc(st.btnTxt)}
                        </button>
                    </div>
                </div>`;
        }).join('');
    }

    window.renderizarTelaAprovacoesApp = async function () {
        const mainContent = document.getElementById('conteudo-principal');
        if (!mainContent) return;

        if (!navigator.onLine) {
            mainContent.innerHTML = `
                <div class="aprov-page-wrap">
                    <div class="aprov-empty-box">
                        <i class="fas fa-wifi" style="font-size:2rem; color:#f59e0b;"></i>
                        <strong style="color:#f8fafc;">Modo Offline</strong>
                        <span style="color:#94a3b8; font-size:0.8rem; max-width:280px; line-height:1.45;">
                            Aprovações e assinaturas digitais exigem conexão com a internet para validação criptográfica do PIN e registro de data/hora oficial no servidor.
                        </span>
                    </div>
                </div>`;
            return;
        }

        mainContent.innerHTML = `
            <div class="aprov-page-wrap">
                <div class="aprov-top-bar">
                    <div class="aprov-chips-scroll">
                        <button type="button" class="aprov-chip active" data-aprov-filter="TODOS" onclick="filtrarAprovacoesApp('TODOS')">
                            Todas (<span id="aprovCountTodas">0</span>)
                        </button>
                        <button type="button" class="aprov-chip" data-aprov-filter="ORDEM_COMPRA" onclick="filtrarAprovacoesApp('ORDEM_COMPRA')">
                            <i class="fas fa-file-invoice-dollar"></i> Ordens (<span id="aprovCountOc">0</span>)
                        </button>
                        <button type="button" class="aprov-chip" data-aprov-filter="ADVERTENCIA" onclick="filtrarAprovacoesApp('ADVERTENCIA')">
                            <i class="fas fa-gavel"></i> Advertências (<span id="aprovCountAdv">0</span>)
                        </button>
                    </div>
                    <div style="display:flex; gap:6px; flex-shrink:0;">
                        <button type="button" class="aprov-refresh-btn" style="background:rgba(245,158,11,0.16); border-color:rgba(245,158,11,0.45); color:#fbbf24;" onclick="navegarPara('nova_advertencia', this)" title="Nova Abordagem / Advertência">
                            <i class="fas fa-gavel"></i>
                        </button>
                        <button type="button" class="aprov-refresh-btn" onclick="renderizarTelaAprovacoesApp()" title="Atualizar pendências">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                    </div>
                </div>

                <div id="listaCardsAprovacoesApp">
                    <div class="mobile-skeleton-wrap">
                        <div class="mobile-skeleton-card lg"></div>
                        <div class="mobile-skeleton-card"></div>
                    </div>
                </div>
            </div>
        `;

        await window.atualizarBadgePendenciasAssinaturaApp();

        const cOc = cachePendenciasApp.filter(p => String(p.documento_tipo || '').toUpperCase() === 'ORDEM_COMPRA').length;
        const cAdv = cachePendenciasApp.filter(p => String(p.documento_tipo || '').toUpperCase() === 'ADVERTENCIA').length;
        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
        setTxt('aprovCountTodas', cachePendenciasApp.length);
        setTxt('aprovCountOc', cOc);
        setTxt('aprovCountAdv', cAdv);

        renderizarListaCardsAprovacoes();
    };

    // ==================== FICHA RESUMIDA MOBILE (BOTTOM SHEET) ====================
    window.abrirFichaAprovacaoApp = async function (idx) {
        const p = cachePendenciasApp[idx];
        if (!p || !window.supabaseClient) return;
        fichaAbertaPendencia = { pend: p, idx };

        if (typeof window.appVibrate === 'function') window.appVibrate(15);

        const modal = document.getElementById('modalFichaAprovacaoApp');
        const tituloEl = document.getElementById('fichaAprovAppTitulo');
        const bodyEl = document.getElementById('fichaAprovAppBody');
        const footEl = document.getElementById('fichaAprovAppFooter');
        if (!modal || !bodyEl) return;

        if (tituloEl) tituloEl.innerHTML = `<i class="fas fa-file-alt" style="color:#38bdf8;"></i> ${esc(p.numero_documento || p.documento_tipo)}`;
        bodyEl.innerHTML = '<div style="text-align:center; padding:26px; color:#94a3b8;"><i class="fas fa-spinner fa-spin"></i> Carregando detalhes...</div>';
        if (footEl) footEl.innerHTML = '';
        modal.style.display = 'flex';

        try {
            const docTipo = String(p.documento_tipo || '').toUpperCase();
            const docId = Number(p.documento_id);

            const [docRes, sigRes] = await Promise.all([
                docTipo === 'ORDEM_COMPRA'
                    ? window.supabaseClient.from('suprimentos_ordens_compra').select('*').eq('id', docId).single()
                    : (docTipo === 'ADVERTENCIA'
                        ? window.supabaseClient.from('rh_advertencias').select('*').eq('id', docId).single()
                        : Promise.resolve({ data: null })),
                window.supabaseClient
                    .from('assinaturas_digitais')
                    .select('papel_assinante, nome_assinante, cargo_na_data, assinado_em, codigo_verificacao')
                    .eq('documento_tipo', docTipo)
                    .eq('documento_id', String(p.documento_id))
                    .eq('revogada', false)
                    .order('assinado_em', { ascending: true })
            ]);

            const doc = docRes.data;
            const sigs = sigRes.data || [];

            let detalhesHtml = '';
            if (docTipo === 'ORDEM_COMPRA' && doc) {
                const itens = Array.isArray(doc.itens) ? doc.itens : [];
                detalhesHtml = `
                    <div class="ficha-mob-sec">
                        <h4>Resumo da Ordem</h4>
                        <div class="ficha-mob-kv">
                            <div><span>Valor Total</span><strong style="color:#38bdf8; font-size:1rem;">${moeda(doc.valor_total)}</strong></div>
                            <div><span>Status Atual</span><strong>${esc(doc.status)}</strong></div>
                            <div style="grid-column:span 2;"><span>Fornecedor / Cliente</span><strong>${esc(doc.parceiro_nome)}</strong></div>
                            <div><span>Solicitante</span><strong>${esc(doc.solicitante || doc.criado_por || '—')}</strong></div>
                            <div><span>Emissão</span><strong>${fmtData(doc.data_emissao)}</strong></div>
                            <div><span>Centro Custo</span><strong>${esc(doc.centro_custo || '—')}</strong></div>
                            <div><span>Placa / OS</span><strong>${esc([doc.placa_equipamento, doc.numero_os].filter(Boolean).join(' • ') || '—')}</strong></div>
                        </div>
                    </div>
                    <div class="ficha-mob-sec">
                        <h4>Itens / Serviços (${itens.length})</h4>
                        ${itens.map(it => `
                            <div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px solid rgba(148,163,184,0.1); font-size:0.78rem;">
                                <div style="color:#e2e8f0;"><strong>${Number(it.quantidade || 0)} ${esc(it.unidade || '')}</strong> — ${esc(it.descricao)}</div>
                                <strong style="color:#f8fafc; white-space:nowrap;">${moeda(it.subtotal)}</strong>
                            </div>
                        `).join('')}
                    </div>
                    ${doc.observacoes ? `<div class="ficha-mob-sec"><h4>Observações</h4><div style="font-size:0.78rem; color:#cbd5e1; white-space:pre-line;">${esc(doc.observacoes)}</div></div>` : ''}
                `;
            } else if (docTipo === 'ADVERTENCIA' && doc) {
                detalhesHtml = `
                    <div class="ficha-mob-sec">
                        <h4>Medida Disciplinar (RH)</h4>
                        <div class="ficha-mob-kv">
                            <div style="grid-column:span 2;"><span>Colaborador</span><strong>${esc(doc.colaborador_nome)}</strong></div>
                            <div><span>Medida</span><strong style="color:#fbbf24;">${esc(doc.nivel_aplicacao)}</strong></div>
                            <div><span>Ocorrência</span><strong>${doc.ocorrencia_numero || 1}ª (${esc(doc.natureza_desvio)})</strong></div>
                            <div><span>Código Matriz</span><strong>${esc(doc.codigo_desvio)}</strong></div>
                            <div><span>Data do Fato</span><strong>${fmtData(doc.data_ocorrencia)}</strong></div>
                            <div style="grid-column:span 2;"><span>Aplicador</span><strong>${esc(doc.aplicado_por || doc.created_by || '—')}</strong></div>
                        </div>
                    </div>
                    <div class="ficha-mob-sec">
                        <h4>Relato Detalhado</h4>
                        <div style="font-size:0.79rem; color:#e2e8f0; white-space:pre-line; line-height:1.45;">${esc(doc.relato_detalhado || doc.descricao_desvio || '—')}</div>
                    </div>
                `;
            } else {
                detalhesHtml = `<div class="ficha-mob-sec"><h4>Documento</h4><div style="font-size:0.84rem;">${esc(p.titulo_documento)}</div></div>`;
            }

            const sigsHtml = `
                <div class="ficha-mob-sec">
                    <h4>Assinaturas Já Registradas (${sigs.length})</h4>
                    ${sigs.length === 0
                        ? '<div style="font-size:0.78rem; color:#94a3b8;">Nenhuma assinatura digital registrada ainda.</div>'
                        : sigs.map(s => `
                            <div style="padding:6px 0; border-bottom:1px solid rgba(148,163,184,0.1); font-size:0.76rem;">
                                <div style="color:#34d399; font-weight:800;"><i class="fas fa-check-circle"></i> ${esc(s.papel_assinante)} — ${esc(s.nome_assinante)}</div>
                                <div style="color:#94a3b8;">${esc(s.cargo_na_data || '')} • ${fmtDataHora(s.assinado_em)} • <span style="color:#38bdf8; font-family:monospace;">${esc(s.codigo_verificacao)}</span></div>
                            </div>
                        `).join('')}
                </div>`;

            bodyEl.innerHTML = detalhesHtml + sigsHtml;

            const st = obterEstiloPend(p);
            const podeDevolver = ['ORDEM_COMPRA', 'ADVERTENCIA'].includes(docTipo) && ['SUPERVISOR', 'COORDENADOR', 'GERENTE'].includes(String(p.papel_assinante || '').toUpperCase());

            if (footEl) {
                footEl.innerHTML = `
                    <button type="button" class="native-sheet-btn" style="${st.btnCls === 'aprovar' ? 'background:linear-gradient(135deg,#0f766e,#0d9488);' : 'background:linear-gradient(135deg,#7c3aed,#6d28d9);'}" onclick="fecharSheetNativo('modalFichaAprovacaoApp'); executarAcaoPendenciaApp(${idx});">
                        <i class="fas ${st.icon}"></i> ${esc(st.btnTxt)}
                    </button>
                    ${podeDevolver ? `
                        <button type="button" class="native-sheet-btn" style="background:rgba(239,68,68,0.15); color:#fca5a5; border:1px solid rgba(239,68,68,0.4);" onclick="devolverPendenciaApp(${idx})">
                            <i class="fas fa-times-circle"></i> Devolver / Reprovar
                        </button>` : ''}
                `;
            }
        } catch (err) {
            bodyEl.innerHTML = `<div style="color:#f87171; text-align:center; padding:18px;">Erro ao carregar detalhes: ${esc(err.message || err)}</div>`;
        }
    };

    // ==================== EXECUTAR AÇÃO: APROVAR OU ABRIR TECLADO PIN ====================
    window.executarAcaoPendenciaApp = async function (idx) {
        const p = cachePendenciasApp[idx];
        if (!p || !window.supabaseClient) return;
        if (typeof window.appVibrate === 'function') window.appVibrate(18);

        const docTipo = String(p.documento_tipo || '').toUpperCase();
        const acaoTipo = String(p.acao_tipo || 'ASSINAR').toUpperCase();

        // Caso 1: Aprovação Gerencial (move para Aguardando Assinatura e já oferece confirmar com PIN)
        if (acaoTipo === 'APROVAR' && (docTipo === 'ORDEM_COMPRA' || docTipo === 'ADVERTENCIA')) {
            await aprovarDocumentoGerenteMobile(p);
            return;
        }

        // Caso 2: Assinatura Digital com PIN de 6 dígitos
        await abrirTecladoPinParaPendencia(p);
    };

    async function aprovarDocumentoGerenteMobile(p) {
        const docTipo = String(p.documento_tipo || '').toUpperCase();
        const docId = Number(p.documento_id);
        const tabela = docTipo === 'ORDEM_COMPRA' ? 'suprimentos_ordens_compra' : 'rh_advertencias';
        const colStatus = docTipo === 'ORDEM_COMPRA' ? 'status' : 'status_aprovacao';

        let conf = true;
        if (window.Swal) {
            const res = await window.Swal.fire({
                title: 'Aprovar documento?',
                text: `${p.titulo_documento} — Ao aprovar, ficará pronto para sua confirmação com PIN de 6 dígitos.`,
                icon: 'question',
                showCancelButton: true,
                confirmButtonText: 'Sim, Aprovar',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#0f766e',
                cancelButtonColor: '#475569',
                background: '#1e293b',
                color: '#f8fafc'
            });
            conf = res.isConfirmed;
        }
        if (!conf) return;

        const nomeGer = (window.currentUser && (window.currentUser.nome_completo || window.currentUser.username)) || 'Gerência';
        const gerId = window.currentUser ? Number(window.currentUser.id) : null;
        const agora = new Date().toISOString();

        try {
            const upd = {
                [colStatus]: 'Aguardando Assinatura',
                aprovado_por: nomeGer,
                aprovado_por_id: gerId,
                data_aprovacao: agora,
                reprovado_por: null,
                reprovado_em: null,
                motivo_reprovacao: null,
                updated_at: agora
            };
            const { error } = await window.supabaseClient.from(tabela).update(upd).eq('id', docId);
            if (error) throw error;

            if (typeof window.registrarLogAuditoria === 'function') {
                window.registrarLogAuditoria(
                    docTipo === 'ORDEM_COMPRA' ? 'Suprimentos' : 'RH - Advertências',
                    'Aprovação Gerencial (App)',
                    `${p.titulo_documento} aprovado pelo aplicativo; aguardando PIN.`,
                    'Info'
                );
            }

            notificar('Aprovação registrada! Confirme agora com seu PIN.', 'success');
            await window.atualizarBadgePendenciasAssinaturaApp();

            // Já abre o teclado de PIN na hora para finalizar em 2 toques
            const pendAtualizada = { ...p, acao_tipo: 'ASSINAR', papel_assinante: 'GERENTE', status_documento: 'Aguardando Assinatura' };
            await abrirTecladoPinParaPendencia(pendAtualizada);
        } catch (err) {
            notificar('Erro ao aprovar: ' + (err.message || err), 'error');
        }
    }

    window.devolverPendenciaApp = async function (idx) {
        const p = cachePendenciasApp[idx];
        if (!p || !window.supabaseClient) return;
        window.fecharSheetNativo('modalFichaAprovacaoApp');

        let motivo = '';
        if (window.Swal) {
            const { value } = await window.Swal.fire({
                title: 'Devolver / Reprovar',
                text: 'Informe o motivo da devolução para o solicitante:',
                input: 'textarea',
                inputPlaceholder: 'Ex: Revisar valores / complementar relato...',
                showCancelButton: true,
                confirmButtonText: 'Confirmar Devolução',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#e11d48',
                background: '#1e293b',
                color: '#f8fafc',
                inputValidator: (v) => (!v || v.trim().length < 5) ? 'Digite ao menos 5 caracteres.' : null
            });
            if (!value) return;
            motivo = value.trim();
        } else {
            motivo = prompt('Informe o motivo da devolução:');
            if (!motivo || motivo.trim().length < 5) return;
        }

        const docTipo = String(p.documento_tipo || '').toUpperCase();
        const tabela = docTipo === 'ORDEM_COMPRA' ? 'suprimentos_ordens_compra' : 'rh_advertencias';
        const colStatus = docTipo === 'ORDEM_COMPRA' ? 'status' : 'status_aprovacao';
        const nomeResp = (window.currentUser && (window.currentUser.nome_completo || window.currentUser.username)) || 'Gestor';
        const agora = new Date().toISOString();

        try {
            const { error } = await window.supabaseClient.from(tabela).update({
                [colStatus]: 'Reprovada',
                reprovado_por: `${nomeResp} (${p.papel_assinante || 'GESTOR'})`,
                reprovado_em: agora,
                motivo_reprovacao: motivo,
                solicitante_assinado_em: null,
                solicitante_assinatura_cod: null,
                supervisor_usuario_id: null,
                supervisor_nome: null,
                supervisor_assinado_em: null,
                supervisor_assinatura_cod: null,
                coordenador_usuario_id: null,
                coordenador_nome: null,
                coordenador_assinado_em: null,
                coordenador_assinatura_cod: null,
                aprovado_por: null,
                aprovado_por_id: null,
                data_aprovacao: null,
                gerente_assinado_em: null,
                gerente_assinatura_cod: null,
                updated_at: agora
            }).eq('id', Number(p.documento_id));
            if (error) throw error;

            notificar('Documento devolvido para revisão.', 'info');
            await window.renderizarTelaAprovacoesApp();
        } catch (err) {
            notificar('Erro ao devolver: ' + (err.message || err), 'error');
        }
    };

    // ==================== TECLADO NUMÉRICO NATIVO DE PIN ====================
    window.abrirTecladoPinExternoApp = async function (pendObj, onSucesso = null) {
        callbackSucessoPinExterno = typeof onSucesso === 'function' ? onSucesso : null;
        await abrirTecladoPinParaPendencia(pendObj);
    };

    async function abrirTecladoPinParaPendencia(p) {
        // Verifica rapidamente se o usuário já possui PIN configurado
        if (window.currentUser && window.currentUser.possui_pin_assinatura === false) {
            if (window.Swal) {
                const r = await window.Swal.fire({
                    title: 'PIN não configurado',
                    text: 'Você ainda não cadastrou sua Rubrica e PIN de 6 dígitos. Deseja configurar agora mesmo aqui no aplicativo?',
                    icon: 'info',
                    showCancelButton: true,
                    confirmButtonText: 'Configurar Agora',
                    cancelButtonText: 'Depois',
                    confirmButtonColor: '#7c3aed',
                    background: '#1e293b',
                    color: '#f8fafc'
                });
                if (r.isConfirmed && typeof window.abrirPerfilAssinaturaApp === 'function') {
                    window.abrirPerfilAssinaturaApp('rubrica');
                }
            }
            return;
        }

        contextoPinAtivo = p;
        pinAtualDigitado = '';

        const elTitle = document.getElementById('pinKeypadDocTitle');
        const elSub = document.getElementById('pinKeypadDocSub');
        const elErr = document.getElementById('pinKeypadErroMsg');
        if (elTitle) elTitle.textContent = p.titulo_documento || 'Assinar Documento';
        if (elSub) elSub.textContent = `Papel: ${p.papel_assinante || 'RESPONSAVEL'} • ${p.filial_nome || ''}`;
        if (elErr) elErr.textContent = '';

        atualizarBolinhasPin(false);
        const modal = document.getElementById('modalPinKeypadApp');
        if (modal) modal.style.display = 'flex';
    }

    function atualizarBolinhasPin(erro = false) {
        const dots = document.querySelectorAll('#pinDotsRow .pin-dot');
        dots.forEach((d, i) => {
            d.classList.toggle('filled', i < pinAtualDigitado.length);
            d.classList.toggle('error', erro);
        });
        const btnOk = document.getElementById('btnPinConfirmarKey');
        if (btnOk) btnOk.disabled = pinAtualDigitado.length !== 6;
    }

    window.digitarTeclaPinApp = function (digito) {
        if (typeof window.appVibrate === 'function') window.appVibrate(12);
        const elErr = document.getElementById('pinKeypadErroMsg');
        if (elErr) elErr.textContent = '';

        if (digito === 'BACK') {
            pinAtualDigitado = pinAtualDigitado.slice(0, -1);
            atualizarBolinhasPin(false);
            return;
        }
        if (digito === 'CLEAR') {
            pinAtualDigitado = '';
            atualizarBolinhasPin(false);
            return;
        }
        if (pinAtualDigitado.length >= 6) return;

        pinAtualDigitado += String(digito);
        atualizarBolinhasPin(false);

        // Auto-confirma ao completar os 6 dígitos com pequeno respiro visual
        if (pinAtualDigitado.length === 6) {
            setTimeout(() => {
                if (pinAtualDigitado.length === 6) window.confirmarAssinaturaPinApp();
            }, 180);
        }
    };

    window.confirmarAssinaturaPinApp = async function () {
        if (!contextoPinAtivo || pinAtualDigitado.length !== 6 || !window.supabaseClient || !window.currentUser) return;

        const elErr = document.getElementById('pinKeypadErroMsg');
        const btnOk = document.getElementById('btnPinConfirmarKey');
        if (btnOk) btnOk.disabled = true;
        if (elErr) { elErr.style.color = '#38bdf8'; elErr.textContent = 'Validando PIN e gravando assinatura...'; }

        try {
            const p = contextoPinAtivo;
            const docTipo = String(p.documento_tipo || '').toUpperCase();
            const docId = String(p.documento_id);

            // Busca o registro real para gerar o hash SHA-256 canônico 100% idêntico ao SGC Web
            let payloadOficial = p.resumo_dados || {};
            if (docTipo === 'ORDEM_COMPRA') {
                const { data: oc } = await window.supabaseClient.from('suprimentos_ordens_compra').select('*').eq('id', Number(docId)).single();
                if (oc) payloadOficial = montarPayloadOficialOcApp(oc);
            } else if (docTipo === 'ADVERTENCIA') {
                const { data: adv } = await window.supabaseClient.from('rh_advertencias').select('*').eq('id', Number(docId)).single();
                if (adv) payloadOficial = montarPayloadOficialAdvApp(adv);
            }

            const hashSha256 = await window.gerarHashDocumentoSHA256App(payloadOficial);
            const tagAgent = `SerranalogApp/${window.APP_VERSION_ATUAL || '2.1.0'} (Capacitor Android)`;

            const { data, error } = await window.supabaseClient.rpc('sgc_assinar_documento_digital', {
                p_usuario_id: Number(window.currentUser.id),
                p_pin: pinAtualDigitado,
                p_modulo_id: p.modulo_id,
                p_documento_tipo: docTipo,
                p_documento_id: docId,
                p_hash_documento_sha256: hashSha256,
                p_papel_assinante: String(p.papel_assinante || 'RESPONSAVEL').toUpperCase(),
                p_payload_resumo: p.resumo_dados || {},
                p_ip_origem: null,
                p_user_agent: tagAgent
            });

            if (error) throw error;
            if (!data || !data.ok) {
                if (typeof window.appVibrate === 'function') window.appVibrate([40, 40, 40]);
                pinAtualDigitado = '';
                atualizarBolinhasPin(true);
                if (elErr) {
                    elErr.style.color = '#f87171';
                    elErr.textContent = (data && data.erro) || 'PIN incorreto ou sem permissão.';
                }
                if (data && data.precisa_configurar_pin) {
                    window.fecharSheetNativo('modalPinKeypadApp');
                    if (typeof window.abrirPerfilAssinaturaApp === 'function') {
                        window.abrirPerfilAssinaturaApp('rubrica');
                    }
                }
                return;
            }

            if (typeof window.appVibrate === 'function') window.appVibrate([25, 40, 25]);
            window.fecharSheetNativo('modalPinKeypadApp');
            const cod = data.assinatura ? data.assinatura.codigo_verificacao : '';
            notificar(`Assinado com sucesso! Código: ${cod}`, 'success', 4000);

            await window.atualizarBadgePendenciasAssinaturaApp();
            if (typeof callbackSucessoPinExterno === 'function') {
                const cb = callbackSucessoPinExterno;
                callbackSucessoPinExterno = null;
                cb(data.assinatura || null);
                return;
            }
            if (window.__paginaAtualApp === 'aprovacoes') {
                await window.renderizarTelaAprovacoesApp();
            } else if (window.__paginaAtualApp === 'home' && typeof window.renderizarHomeHubApp === 'function') {
                await window.navegarPara('home', null);
            }
        } catch (err) {
            pinAtualDigitado = '';
            atualizarBolinhasPin(true);
            if (elErr) {
                elErr.style.color = '#f87171';
                elErr.textContent = err.message || 'Falha ao assinar documento.';
            }
        } finally {
            if (btnOk) btnOk.disabled = pinAtualDigitado.length !== 6;
        }
    };
})();
