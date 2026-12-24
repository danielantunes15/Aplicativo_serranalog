// ==================== core/js/home_hub.js (HUB INICIAL DE CAMPO — PRÁTICO COM 1 MÃO) ====================
(function () {
    function esc(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function obterSaudacao() {
        const h = new Date().getHours();
        if (h < 12) return 'Bom dia';
        if (h < 18) return 'Boa tarde';
        return 'Boa noite';
    }

    function obterPrimeiroNome(user) {
        const base = String((user && (user.nome_completo || user.username)) || 'Colaborador').trim();
        const primeiro = base.split(/[\s._-]+/).filter(Boolean)[0] || base;
        return primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
    }

    const META_MODULOS = {
        servicos: {
            cor: '#38bdf8',
            bg: 'rgba(56, 189, 248, 0.14)',
            desc: 'Ordens de Serviço e apontamento',
            acaoLabel: 'Ver O.S. Oficina',
            acaoIcon: 'fas fa-wrench',
            acaoFn: null
        },
        comboio_abastecimento: {
            cor: '#fbbf24',
            bg: 'rgba(251, 191, 36, 0.14)',
            desc: 'Lançar diesel e horímetro',
            acaoLabel: 'Novo Abastecimento',
            acaoIcon: 'fas fa-gas-pump',
            acaoFn: 'abrirModalComboio',
            syncKey: 'comboio'
        },
        frota_leves: {
            cor: '#34d399',
            bg: 'rgba(52, 211, 153, 0.14)',
            desc: 'Saída, retorno e fotos',
            acaoLabel: 'Novo Checklist',
            acaoIcon: 'fas fa-clipboard-check',
            acaoFn: 'abrirFormChecklistFLApp',
            syncKey: 'frotasLeves'
        },
        almoxarifado_entregas: {
            cor: '#a78bfa',
            bg: 'rgba(167, 139, 250, 0.14)',
            desc: 'Entregas de materiais e EPIs',
            acaoLabel: 'Entregar EPI',
            acaoIcon: 'fas fa-hard-hat',
            acaoFn: 'abrirModalNovaEntregaEPI',
            syncKey: 'epi'
        },
        campo_controle_baterias: {
            cor: '#fb7185',
            bg: 'rgba(251, 113, 133, 0.14)',
            desc: 'Troca de baterias em gruas',
            acaoLabel: 'Trocar Bateria',
            acaoIcon: 'fas fa-car-battery',
            acaoFn: 'abrirModalTrocaBateriaApp',
            syncKey: 'baterias'
        }
    };

    window.renderizarHomeHubApp = async function (menusLiberados = []) {
        const mainContent = document.getElementById('conteudo-principal');
        if (!mainContent) return;

        const u = window.currentUser || {};
        const nomeCurto = obterPrimeiroNome(u);
        const cargo = u.cargo_nome || u.role || 'Operacional';
        const filialNome = (u.filiais && u.filiais.nome) ? u.filiais.nome : 'Base Geral';
        const online = navigator.onLine;
        const resumoSync = typeof window.obterResumoFilasOfflineApp === 'function'
            ? await window.obterResumoFilasOfflineApp()
            : { epi: 0, comboio: 0, baterias: 0, frotasLeves: 0, total: 0 };

        const acoesRapidas = menusLiberados.map(m => {
            const meta = META_MODULOS[m.id] || {};
            return {
                id: m.id,
                label: meta.acaoLabel || m.label,
                icon: meta.acaoIcon || m.icon,
                cor: meta.cor || '#38bdf8',
                bg: meta.bg || 'rgba(56,189,248,0.14)',
                fn: meta.acaoFn || ''
            };
        });

        const cardsModulosHtml = menusLiberados.map(m => {
            const meta = META_MODULOS[m.id] || { cor: '#38bdf8', bg: 'rgba(56,189,248,0.14)', desc: m.setor };
            const qtdPendMod = meta.syncKey ? Number(resumoSync[meta.syncKey] || 0) : 0;
            const badgeMod = qtdPendMod > 0
                ? `<span class="hub-mod-badge" data-hub-sync-key="${meta.syncKey}">${qtdPendMod} offline</span>`
                : `<span class="hub-mod-badge" data-hub-sync-key="${meta.syncKey || ''}" style="display:none;">0</span>`;

            return `
                <button type="button" class="hub-mod-card" onclick="navegarPara('${esc(m.id)}', this)">
                    ${badgeMod}
                    <div class="hub-mod-icon" style="background:${meta.bg}; color:${meta.cor};">
                        <i class="${esc(m.icon)}"></i>
                    </div>
                    <strong class="hub-mod-title">${esc(m.label)}</strong>
                    <span class="hub-mod-desc">${esc(meta.desc || m.setor)}</span>
                </button>`;
        }).join('');

        mainContent.innerHTML = `
            <div class="hub-campo-wrap">
                <div class="hub-hero-card">
                    <div class="hub-hero-top">
                        <div>
                            <div class="hub-greeting">${obterSaudacao()}, <strong>${esc(nomeCurto)}</strong></div>
                            <div class="hub-role-line">${esc(cargo)}</div>
                        </div>
                        <span class="hub-net-pill ${online ? 'on' : 'off'}">
                            <i class="fas ${online ? 'fa-wifi' : 'fa-plane'}"></i> ${online ? 'Online' : 'Offline'}
                        </span>
                    </div>
                    <button type="button" class="hub-branch-pill" onclick="abrirPainelPerfilApp()" title="Ver perfil ou alternar base">
                        <i class="fas fa-building"></i>
                        <span>${esc(filialNome)}</span>
                        <i class="fas fa-chevron-right hub-branch-arrow"></i>
                    </button>
                </div>

                <div id="hubSyncBannerSlot"></div>
                <div id="hubAssinaturasSlot"></div>

                ${acoesRapidas.length > 0 ? `
                    <div class="hub-section-block">
                        <div class="hub-section-title">
                            <i class="fas fa-bolt" style="color:#fbbf24;"></i> Ações Rápidas (1 toque)
                        </div>
                        <div class="hub-quick-scroll">
                            ${acoesRapidas.map(a => `
                                <button type="button" class="hub-quick-chip" onclick="abrirAcaoRapidaApp('${esc(a.id)}', '${esc(a.fn)}')">
                                    <span class="hub-quick-ic" style="background:${a.bg}; color:${a.cor};"><i class="${esc(a.icon)}"></i></span>
                                    <span>${esc(a.label)}</span>
                                </button>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                <div class="hub-section-block">
                    <div class="hub-section-title">
                        <i class="fas fa-th-large" style="color:#38bdf8;"></i> Meus Módulos
                    </div>
                    <div class="hub-mod-grid">
                        ${cardsModulosHtml}
                    </div>
                </div>
            </div>
        `;

        window.atualizarCardsSyncHub(resumoSync);
        carregarResumoPendenciasAssinaturaHub();
    };

    window.atualizarCardsSyncHub = function (resumo) {
        const slot = document.getElementById('hubSyncBannerSlot');
        if (slot && resumo) {
            if (resumo.total > 0) {
                slot.innerHTML = `
                    <div class="hub-alert-card sync">
                        <div class="hub-alert-text">
                            <strong><i class="fas fa-cloud-upload-alt"></i> ${resumo.total} lançamento(s) aguardando envio</strong>
                            <span>Salvos com segurança no aparelho. Toque para sincronizar agora.</span>
                        </div>
                        <button type="button" class="hub-alert-btn" onclick="abrirCentralSyncApp()">Sincronizar</button>
                    </div>`;
            } else {
                slot.innerHTML = '';
            }
        }

        if (resumo) {
            document.querySelectorAll('[data-hub-sync-key]').forEach(el => {
                const k = el.getAttribute('data-hub-sync-key');
                if (!k) return;
                const qtd = Number(resumo[k] || 0);
                el.textContent = `${qtd} offline`;
                el.style.display = qtd > 0 ? 'inline-flex' : 'none';
            });
        }
    };

    async function carregarResumoPendenciasAssinaturaHub() {
        const slot = document.getElementById('hubAssinaturasSlot');
        if (!slot || !navigator.onLine || !window.supabaseClient || !window.currentUser || !window.currentUser.id) return;

        try {
            const rawFilial = window.currentUser.filial_id;
            const filialCtx = (rawFilial === null || rawFilial === undefined || rawFilial === '' || rawFilial === 'CENTRAL')
                ? null
                : parseInt(String(rawFilial), 10);

            const { data, error } = await window.supabaseClient.rpc('sgc_listar_pendencias_usuario', {
                p_usuario_id: Number(window.currentUser.id),
                p_filial_contexto: isNaN(filialCtx) ? null : filialCtx
            });
            if (error || !data || !data.ok) return;

            const total = Number(data.total || 0);
            if (total > 0) {
                slot.innerHTML = `
                    <div class="hub-alert-card sign">
                        <div class="hub-alert-text">
                            <strong><i class="fas fa-file-signature"></i> ${total} documento(s) aguardando você no SGC</strong>
                            <span>Ordens de Compra ou Advertências aguardando sua aprovação/assinatura.</span>
                        </div>
                        <button type="button" class="hub-alert-btn sign" onclick="window.open('https://serranaflorestal.com', '_blank')">Abrir SGC</button>
                    </div>`;
            }
        } catch (_) {}
    }
})();
