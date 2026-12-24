// ==================== core/js/home_hub.js (HUB INICIAL DE CAMPO v2.2) ====================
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

    window.APP_META_MODULOS = {
        servicos: {
            cor: '#38bdf8',
            bg: 'rgba(56, 189, 248, 0.15)',
            desc: 'Ordens de Serviço e oficina',
            acaoLabel: 'Ver O.S. Oficina',
            acaoIcon: 'fas fa-wrench',
            acaoFn: null
        },
        comboio_abastecimento: {
            cor: '#fbbf24',
            bg: 'rgba(251, 191, 36, 0.15)',
            desc: 'Diesel, litros e horímetro',
            acaoLabel: 'Novo Abastecimento',
            acaoIcon: 'fas fa-gas-pump',
            acaoFn: 'abrirModalComboio',
            syncKey: 'comboio'
        },
        frota_leves: {
            cor: '#34d399',
            bg: 'rgba(52, 211, 153, 0.15)',
            desc: 'Saída, retorno e fotos',
            acaoLabel: 'Checklist Frota',
            acaoIcon: 'fas fa-clipboard-check',
            acaoFn: 'abrirFormChecklistFLApp',
            syncKey: 'frotasLeves'
        },
        almoxarifado_entregas: {
            cor: '#a78bfa',
            bg: 'rgba(167, 139, 250, 0.15)',
            desc: 'Entregas de EPIs e peças',
            acaoLabel: 'Entregar EPI',
            acaoIcon: 'fas fa-hard-hat',
            acaoFn: 'abrirModalNovaEntregaEPI',
            syncKey: 'epi'
        },
        campo_controle_baterias: {
            cor: '#fb7185',
            bg: 'rgba(251, 113, 133, 0.15)',
            desc: 'Trocas de bateria em gruas',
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

        const metaMap = window.APP_META_MODULOS;
        const acoesRapidas = [
            { id: 'scanner_360', label: 'Scanner / Placa 360º', icon: 'fas fa-qrcode', cor: '#22d3ee', bg: 'rgba(34,211,238,0.16)', fn: '' },
            { id: 'pasta_frota', label: 'CRLV & AET', icon: 'fas fa-folder-open', cor: '#60a5fa', bg: 'rgba(96,165,250,0.16)', fn: '' },
            ...menusLiberados.map(m => {
                const meta = metaMap[m.id] || {};
                return {
                    id: m.id,
                    label: meta.acaoLabel || m.label,
                    icon: meta.acaoIcon || m.icon,
                    cor: meta.cor || '#38bdf8',
                    bg: meta.bg || 'rgba(56,189,248,0.15)',
                    fn: meta.acaoFn || ''
                };
            }),
            { id: 'nova_advertencia', label: 'Nova Abordagem', icon: 'fas fa-gavel', cor: '#fbbf24', bg: 'rgba(251,191,36,0.16)', fn: '' }
        ];

        const cardsModulosHtml = menusLiberados.map(m => {
            const meta = metaMap[m.id] || { cor: '#38bdf8', bg: 'rgba(56,189,248,0.15)', desc: m.setor };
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
                    <button type="button" class="hub-branch-pill" onclick="abrirPerfilAssinaturaApp('conta')" title="Ver perfil ou alternar base">
                        <i class="fas fa-building"></i>
                        <span>${esc(filialNome)}</span>
                        <i class="fas fa-chevron-right hub-branch-arrow"></i>
                    </button>
                </div>

                <div id="hubSyncBannerSlot"></div>
                <div id="hubAssinaturasSlot"></div>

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

                <div class="hub-section-block">
                    <div class="hub-section-title">
                        <i class="fas fa-th-large" style="color:#38bdf8;"></i> Meus Módulos &amp; Consultas
                    </div>
                    <div class="hub-mod-grid">
                        ${cardsModulosHtml}
                        <button type="button" class="hub-mod-card" onclick="navegarPara('scanner_360', this)">
                            <div class="hub-mod-icon" style="background:rgba(34,211,238,0.15); color:#22d3ee;">
                                <i class="fas fa-qrcode"></i>
                            </div>
                            <strong class="hub-mod-title">Scanner 360º</strong>
                            <span class="hub-mod-desc">QR/Placa: O.S., engate e diesel</span>
                        </button>
                        <button type="button" class="hub-mod-card" onclick="navegarPara('pasta_frota', this)">
                            <div class="hub-mod-icon" style="background:rgba(96,165,250,0.15); color:#60a5fa;">
                                <i class="fas fa-folder-open"></i>
                            </div>
                            <strong class="hub-mod-title">Pasta da Frota</strong>
                            <span class="hub-mod-desc">CRLV &amp; AET p/ uso offline</span>
                        </button>
                        <button type="button" class="hub-mod-card" onclick="navegarPara('aprovacoes', this)">
                            <span id="hubCardBadgeAprov" class="hub-mod-badge" style="display:none; background:rgba(168,85,247,0.22); border-color:rgba(168,85,247,0.5); color:#e9d5ff;">0</span>
                            <div class="hub-mod-icon" style="background:rgba(168,85,247,0.15); color:#c084fc;">
                                <i class="fas fa-file-signature"></i>
                            </div>
                            <strong class="hub-mod-title">Aprovações</strong>
                            <span class="hub-mod-desc">Assinar O.C. e Advertências</span>
                        </button>
                        <button type="button" class="hub-mod-card" onclick="navegarPara('nova_advertencia', this)">
                            <div class="hub-mod-icon" style="background:rgba(245,158,11,0.15); color:#fbbf24;">
                                <i class="fas fa-gavel"></i>
                            </div>
                            <strong class="hub-mod-title">Abordagem RH</strong>
                            <span class="hub-mod-desc">Lançar e assinar com PIN</span>
                        </button>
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
                            <span>Salvos com segurança no aparelho. Toque para inspecionar ou enviar.</span>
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
        if (!slot || !navigator.onLine) return;

        let total = 0;
        if (typeof window.atualizarBadgePendenciasAssinaturaApp === 'function') {
            total = await window.atualizarBadgePendenciasAssinaturaApp();
        }

        const cardBadge = document.getElementById('hubCardBadgeAprov');
        if (cardBadge) {
            cardBadge.textContent = `${total} pend.`;
            cardBadge.style.display = total > 0 ? 'inline-flex' : 'none';
        }

        if (total > 0) {
            slot.innerHTML = `
                <div class="hub-alert-card sign">
                    <div class="hub-alert-text">
                        <strong><i class="fas fa-file-signature"></i> ${total} documento(s) aguardando você</strong>
                        <span>Aprove ou assine com seu PIN de 6 dígitos aqui mesmo no app.</span>
                    </div>
                    <button type="button" class="hub-alert-btn sign" onclick="navegarPara('aprovacoes', this)">Assinar</button>
                </div>`;
        } else if (window.currentUser && window.currentUser.possui_pin_assinatura === false) {
            slot.innerHTML = `
                <div class="hub-alert-card sign">
                    <div class="hub-alert-text">
                        <strong><i class="fas fa-pen-nib"></i> Configure sua Assinatura Digital</strong>
                        <span>Crie sua rubrica com o dedo e seu PIN de 6 dígitos em 30 segundos.</span>
                    </div>
                    <button type="button" class="hub-alert-btn sign" onclick="abrirPerfilAssinaturaApp('rubrica')">Configurar</button>
                </div>`;
        }
    }
})();
