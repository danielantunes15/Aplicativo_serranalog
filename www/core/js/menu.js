// ==================== www/core/js/menu.js (MENU HAMBÚRGUER AUTO-INJETÁVEL — INDEPENDE DE CACHE DO INDEX.HTML) ====================

window.MAPA_MENUS = [
    { id: 'servicos', label: 'Serviços', tituloTopo: 'Serviços (Oficina)', setor: 'Manutenção', icon: 'fas fa-toolbox' },
    { id: 'almoxarifado_entregas', label: 'Entregas / EPI', tituloTopo: 'Entrega de Materiais & EPIs', setor: 'Almoxarifado', icon: 'fas fa-hard-hat' },
    { id: 'comboio_abastecimento', label: 'Comboio', tituloTopo: 'Abastecimento Comboio', setor: 'Logística', icon: 'fas fa-gas-pump' },
    { id: 'campo_controle_baterias', label: 'Baterias', tituloTopo: 'Baterias — Campo & Gruas', setor: 'Campo', icon: 'fas fa-car-battery' },
    { id: 'frota_leves', label: 'Checklist Frota Leve', tituloTopo: 'Frota Leve — Checklist', setor: 'Gestão de Frotas', icon: 'fas fa-car-side' }
];

const pageCache = {};

const ROTAS = {
    'servicos': 'modules/manutencao/servicos/servicos.html',
    'almoxarifado_entregas': 'modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas.html',
    'comboio_abastecimento': 'modules/logistica/comboio_abastecimento/comboio_abastecimento.html',
    'campo_controle_baterias': 'modules/campo/controle_baterias/controle_baterias.html',
    'frota_leves': 'modules/gestao_frotas/frotas_leves/frotas_leves_app.html'
};

const VERSAO_SISTEMA = "1.1.5-apk";
const KEY_CACHE_PERMISSOES = "serranalog_permissoes_cache_v1";

let menusLiberadosAtuais = [];
let paginaAtivaAtual = null;

window.getIconSetor = function(setor) {
    const icones = {
        'Manutenção': 'fas fa-tools',
        'Almoxarifado': 'fas fa-boxes',
        'Logística': 'fas fa-truck',
        'Campo': 'fas fa-tractor',
        'Gestão de Frotas': 'fas fa-truck-moving',
        'SSMA': 'fas fa-hard-hat',
        'RH': 'fas fa-users',
        'Controladoria': 'fas fa-sitemap',
        'Indicadores': 'fas fa-chart-line',
        'Monitoramento': 'fas fa-desktop',
        'Gerencial': 'fas fa-briefcase',
        'Tecnologia': 'fas fa-microchip',
        'Configurações': 'fas fa-cog'
    };
    return icones[setor] || 'fas fa-folder';
};

// ==================== AUTO-INJEÇÃO DO BOTÃO HAMBÚRGUER + GAVETA LATERAL ====================
function garantirEstruturaMenuHamburguer() {
    // 1. Injeta CSS do hambúrguer e da gaveta lateral
    if (!document.getElementById('app-hamburger-drawer-css')) {
        const style = document.createElement('style');
        style.id = 'app-hamburger-drawer-css';
        style.textContent = `
            #bottom-nav, .mobile-bottom-nav {
                display: none !important;
            }
            .main-content, #conteudo-principal {
                padding-bottom: 18px !important;
            }
            .mobile-btn-hamburger {
                width: 38px !important;
                height: 38px !important;
                border-radius: 10px !important;
                background: rgba(99, 102, 241, 0.16) !important;
                border: 1.5px solid rgba(99, 102, 241, 0.45) !important;
                color: #f8fafc !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                font-size: 1.15rem !important;
                cursor: pointer !important;
                flex-shrink: 0 !important;
                margin-right: 2px !important;
                transition: transform 0.12s ease, background 0.15s ease !important;
            }
            .mobile-btn-hamburger:active {
                transform: scale(0.92) !important;
                background: rgba(99, 102, 241, 0.32) !important;
            }
            .side-drawer-overlay {
                position: fixed !important;
                inset: 0 !important;
                z-index: 15000 !important;
                background: rgba(2, 6, 23, 0.74) !important;
                backdrop-filter: blur(4px) !important;
                -webkit-backdrop-filter: blur(4px) !important;
                opacity: 0;
                pointer-events: none;
                transition: opacity 0.24s ease;
            }
            .side-drawer-overlay.open {
                opacity: 1 !important;
                pointer-events: auto !important;
            }
            .side-drawer-panel {
                position: fixed !important;
                top: 0 !important;
                left: 0 !important;
                bottom: 0 !important;
                z-index: 15001 !important;
                width: 84vw !important;
                max-width: 320px !important;
                background: linear-gradient(180deg, #0f172a 0%, #0b1220 100%) !important;
                border-right: 1px solid rgba(148, 163, 184, 0.2) !important;
                box-shadow: 12px 0 36px rgba(0, 0, 0, 0.6) !important;
                display: flex !important;
                flex-direction: column !important;
                transform: translateX(-105%);
                transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
                padding-top: env(safe-area-inset-top, 0px);
                padding-bottom: env(safe-area-inset-bottom, 0px);
            }
            .side-drawer-panel.open {
                transform: translateX(0) !important;
            }
            .side-drawer-header {
                display: flex !important;
                align-items: center !important;
                justify-content: space-between !important;
                gap: 10px !important;
                padding: 14px !important;
                border-bottom: 1px solid rgba(148, 163, 184, 0.14) !important;
                background: rgba(30, 41, 59, 0.6) !important;
            }
            .side-drawer-brand {
                display: flex !important;
                align-items: center !important;
                gap: 10px !important;
                min-width: 0 !important;
            }
            .side-drawer-brand img {
                width: 34px !important;
                height: 34px !important;
                object-fit: contain !important;
                flex-shrink: 0 !important;
            }
            .side-drawer-brand-text {
                display: flex !important;
                flex-direction: column !important;
                min-width: 0 !important;
            }
            .side-drawer-brand-text strong {
                color: #f8fafc !important;
                font-size: 0.95rem !important;
                font-weight: 800 !important;
                white-space: nowrap !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
            }
            .side-drawer-brand-text span {
                color: #34d399 !important;
                font-size: 0.72rem !important;
                font-weight: 700 !important;
            }
            .side-drawer-close {
                width: 34px !important;
                height: 34px !important;
                border-radius: 9px !important;
                background: rgba(148, 163, 184, 0.12) !important;
                border: 1px solid rgba(148, 163, 184, 0.22) !important;
                color: #cbd5e1 !important;
                font-size: 1.15rem !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                cursor: pointer !important;
            }
            .side-drawer-search {
                display: flex !important;
                align-items: center !important;
                gap: 8px !important;
                margin: 12px 12px 6px 12px !important;
                padding: 0 11px !important;
                height: 40px !important;
                background: #1e293b !important;
                border: 1px solid #334155 !important;
                border-radius: 10px !important;
            }
            .side-drawer-search i { color: #94a3b8 !important; font-size: 0.88rem !important; }
            .side-drawer-search input {
                flex: 1 !important;
                min-width: 0 !important;
                background: transparent !important;
                border: none !important;
                color: #f8fafc !important;
                font-size: 0.88rem !important;
                outline: none !important;
            }
            .side-drawer-body {
                flex: 1 !important;
                overflow-y: auto !important;
                padding: 8px 10px 14px 10px !important;
            }
            .drawer-sector-group { margin-bottom: 10px !important; }
            .drawer-sector-header {
                width: 100% !important;
                display: flex !important;
                align-items: center !important;
                justify-content: space-between !important;
                gap: 8px !important;
                background: rgba(30, 41, 59, 0.6) !important;
                border: 1px solid rgba(148, 163, 184, 0.14) !important;
                border-radius: 10px !important;
                padding: 9px 11px !important;
                color: #cbd5e1 !important;
                font-size: 0.78rem !important;
                font-weight: 800 !important;
                text-transform: uppercase !important;
                letter-spacing: 0.04em !important;
                cursor: pointer !important;
            }
            .drawer-sector-header-left {
                display: flex !important;
                align-items: center !important;
                gap: 8px !important;
            }
            .drawer-sector-header-left i { color: #818cf8 !important; width: 16px !important; text-align: center !important; }
            .drawer-sector-chevron { font-size: 0.72rem !important; color: #94a3b8 !important; transition: transform 0.2s ease !important; }
            .drawer-sector-group.collapsed .drawer-sector-chevron { transform: rotate(-90deg) !important; }
            .drawer-sector-items {
                display: flex !important;
                flex-direction: column !important;
                gap: 4px !important;
                padding: 6px 0 2px 6px !important;
            }
            .drawer-sector-group.collapsed .drawer-sector-items { display: none !important; }
            .drawer-nav-item {
                width: 100% !important;
                display: flex !important;
                align-items: center !important;
                gap: 11px !important;
                padding: 10px 12px !important;
                border-radius: 10px !important;
                background: transparent !important;
                border: 1px solid transparent !important;
                color: #cbd5e1 !important;
                font-size: 0.9rem !important;
                font-weight: 700 !important;
                text-align: left !important;
                cursor: pointer !important;
            }
            .drawer-nav-item i { width: 20px !important; text-align: center !important; font-size: 1rem !important; color: #94a3b8 !important; }
            .drawer-nav-item.active {
                background: rgba(99, 102, 241, 0.22) !important;
                border-color: rgba(99, 102, 241, 0.55) !important;
                color: #ffffff !important;
            }
            .drawer-nav-item.active i { color: #818cf8 !important; }
            .side-drawer-footer {
                padding: 10px 12px !important;
                border-top: 1px solid rgba(148, 163, 184, 0.14) !important;
                background: rgba(15, 23, 42, 0.95) !important;
                display: grid !important;
                grid-template-columns: 1fr 1fr !important;
                gap: 8px !important;
            }
            .side-drawer-foot-btn {
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                gap: 6px !important;
                padding: 9px 10px !important;
                border-radius: 9px !important;
                background: #1e293b !important;
                border: 1px solid #334155 !important;
                color: #e2e8f0 !important;
                font-size: 0.8rem !important;
                font-weight: 700 !important;
                cursor: pointer !important;
            }
            .side-drawer-foot-btn.danger {
                background: rgba(239, 68, 68, 0.14) !important;
                border-color: rgba(239, 68, 68, 0.4) !important;
                color: #fca5a5 !important;
            }
        `;
        document.head.appendChild(style);
    }

    // 2. Injeta o botão hambúrguer no canto superior esquerdo (ao lado da logo) se ainda não existir
    if (!document.getElementById('btnHamburgerMenuApp')) {
        const brand = document.querySelector('.mobile-header-brand');
        if (brand) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'btnHamburgerMenuApp';
            btn.className = 'mobile-btn-hamburger';
            btn.title = 'Abrir Menu de Módulos';
            btn.setAttribute('aria-label', 'Abrir Menu');
            btn.innerHTML = '<i class="fas fa-bars"></i>';
            btn.onclick = () => window.abrirDrawerMenuApp();
            brand.insertBefore(btn, brand.firstChild);
        }
    }

    // 3. Injeta a gaveta lateral esquerda se ainda não existir no DOM
    if (!document.getElementById('appSideDrawer')) {
        const oldModal = document.getElementById('modalMenuApp');
        if (oldModal) oldModal.remove();

        document.body.insertAdjacentHTML('beforeend', `
            <div id="appSideDrawerOverlay" class="side-drawer-overlay" onclick="fecharDrawerMenuApp()"></div>
            <aside id="appSideDrawer" class="side-drawer-panel" aria-label="Menu de Módulos">
                <div class="side-drawer-header">
                    <div class="side-drawer-brand">
                        <img src="assets/logoverde.png" alt="Serranalog" onerror="this.src='assets/logo.png'">
                        <div class="side-drawer-brand-text">
                            <strong>Serranalog Florestal</strong>
                            <span id="drawerFilialAtiva">Carregando...</span>
                        </div>
                    </div>
                    <button type="button" class="side-drawer-close" onclick="fecharDrawerMenuApp()" aria-label="Fechar Menu">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="side-drawer-search">
                    <i class="fas fa-search"></i>
                    <input type="text" id="inputBuscaMenuApp" placeholder="Buscar módulo ou setor..." oninput="filtrarDrawerMenuApp()" autocomplete="off">
                </div>
                <div id="listaSetoresMenuApp" class="side-drawer-body"></div>
                <div class="side-drawer-footer">
                    <button type="button" class="side-drawer-foot-btn" onclick="fecharDrawerMenuApp(); abrirPainelPerfilApp();">
                        <i class="fas fa-user-circle" style="color:#34d399;"></i> Perfil / App
                    </button>
                    <button type="button" class="side-drawer-foot-btn danger" onclick="fecharDrawerMenuApp(); fazerLogout();">
                        <i class="fas fa-sign-out-alt"></i> Sair
                    </button>
                </div>
            </aside>
        `);
    }
}

function lerPermissoesCacheLocal() {
    try {
        return JSON.parse(localStorage.getItem(KEY_CACHE_PERMISSOES) || '{}');
    } catch (e) {
        return {};
    }
}

function htmlSkeletonModulo() {
    return `
        <div class="app-skeleton-wrap">
            <div class="app-skeleton-box" style="height:58px;"></div>
            <div class="app-skeleton-row">
                <div class="app-skeleton-box" style="height:64px;"></div>
                <div class="app-skeleton-box" style="height:64px;"></div>
                <div class="app-skeleton-box" style="height:64px;"></div>
            </div>
            <div class="app-skeleton-box" style="height:44px;"></div>
            <div class="app-skeleton-box" style="height:120px;"></div>
            <div class="app-skeleton-box" style="height:120px;"></div>
        </div>
    `;
}

function normalizarBuscaMenu(txt) {
    return String(txt || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

window.toggleSetorDrawerApp = function(btn) {
    const group = btn.closest('.drawer-sector-group');
    if (group) group.classList.toggle('collapsed');
};

function renderizarConteudoDrawerMenu(termoBusca = '') {
    garantirEstruturaMenuHamburguer();
    const container = document.getElementById('listaSetoresMenuApp');
    if (!container) return;

    const elFilial = document.getElementById('drawerFilialAtiva');
    if (elFilial) {
        const filialNome = (typeof currentUser !== 'undefined' && currentUser && currentUser.filiais && currentUser.filiais.nome)
            ? currentUser.filiais.nome
            : 'Visão Corporativa';
        elFilial.textContent = filialNome;
    }

    const termo = normalizarBuscaMenu(termoBusca);
    const filtrados = menusLiberadosAtuais.filter(m => {
        if (!termo) return true;
        return (
            normalizarBuscaMenu(m.label).includes(termo) ||
            normalizarBuscaMenu(m.tituloTopo).includes(termo) ||
            normalizarBuscaMenu(m.setor).includes(termo)
        );
    });

    if (filtrados.length === 0) {
        container.innerHTML = `
            <div style="text-align:center; color:#64748b; padding:28px 12px; font-size:0.86rem;">
                Nenhum módulo encontrado para "${termoBusca}".
            </div>
        `;
        return;
    }

    const grupos = {};
    filtrados.forEach(menu => {
        const setor = menu.setor || 'Geral';
        if (!grupos[setor]) grupos[setor] = [];
        grupos[setor].push(menu);
    });

    container.innerHTML = Object.entries(grupos).map(([setor, itens]) => `
        <div class="drawer-sector-group">
            <button type="button" class="drawer-sector-header" onclick="toggleSetorDrawerApp(this)">
                <span class="drawer-sector-header-left">
                    <i class="${window.getIconSetor(setor)}"></i>
                    <span>${setor}</span>
                </span>
                <i class="fas fa-chevron-down drawer-sector-chevron"></i>
            </button>
            <div class="drawer-sector-items">
                ${itens.map(m => `
                    <button type="button" class="drawer-nav-item ${paginaAtivaAtual === m.id ? 'active' : ''}" onclick="selecionarModuloDoDrawer('${m.id}')">
                        <i class="${m.icon}"></i>
                        <span>${m.label}</span>
                    </button>
                `).join('')}
            </div>
        </div>
    `).join('');
}

window.abrirDrawerMenuApp = function() {
    garantirEstruturaMenuHamburguer();
    if (typeof window.appVibrate === 'function') window.appVibrate(15);
    const inp = document.getElementById('inputBuscaMenuApp');
    if (inp) inp.value = '';
    renderizarConteudoDrawerMenu('');

    const drawer = document.getElementById('appSideDrawer');
    const overlay = document.getElementById('appSideDrawerOverlay');
    if (overlay) overlay.classList.add('open');
    if (drawer) drawer.classList.add('open');
};

window.fecharDrawerMenuApp = function() {
    const drawer = document.getElementById('appSideDrawer');
    const overlay = document.getElementById('appSideDrawerOverlay');
    if (drawer) drawer.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
};

window.filtrarDrawerMenuApp = function() {
    const inp = document.getElementById('inputBuscaMenuApp');
    renderizarConteudoDrawerMenu(inp ? inp.value : '');
};

window.selecionarModuloDoDrawer = function(pagina) {
    window.fecharDrawerMenuApp();
    window.navegarPara(pagina, null);
};

function aplicarPermissoesNaInterface(permissoesAtuais, navegarPrimeiro = true) {
    garantirEstruturaMenuHamburguer();
    const bottomNav = document.getElementById('bottom-nav');
    if (bottomNav) {
        bottomNav.style.display = 'none';
        bottomNav.innerHTML = '';
    }

    const userRole = (typeof currentUser !== 'undefined' && currentUser && currentUser.role) ? currentUser.role : 'Operacional';
    const userKey = (typeof currentUser !== 'undefined' && currentUser) ? 'user_' + currentUser.id : '';
    const cargoKey = (typeof currentUser !== 'undefined' && currentUser && currentUser.cargo_id) ? currentUser.cargo_id.toString() : null;

    let meusMenus = [];
    if (cargoKey && permissoesAtuais[cargoKey]) {
        meusMenus = permissoesAtuais[cargoKey];
    } else if (permissoesAtuais[userRole]) {
        meusMenus = permissoesAtuais[userRole];
    }

    if (userKey && permissoesAtuais[userKey] && !permissoesAtuais[userKey].includes('__RESET__')) {
        meusMenus = permissoesAtuais[userKey];
    }

    const isGlobalAdmin = (
        typeof currentUser !== 'undefined' && currentUser && (
            currentUser.role === 'SuperAdmin' ||
            currentUser.filial_id === null ||
            currentUser.is_global_session === true
        )
    );
    const isAdmin = isGlobalAdmin || userRole === 'Admin';

    const menusLiberados = window.MAPA_MENUS.filter(menu => isAdmin || meusMenus.includes(menu.id));
    menusLiberadosAtuais = menusLiberados;

    if (menusLiberados.length === 0) {
        const mainContent = document.getElementById('conteudo-principal');
        if (mainContent) {
            mainContent.innerHTML = `
                <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 65vh; text-align: center; padding: 24px;">
                    <i class="fas fa-lock" style="font-size: 3rem; color: #f59e0b; margin-bottom: 16px;"></i>
                    <h2 style="color: #f8fafc; font-size: 1.35rem; font-weight: 800; margin-bottom: 8px;">Sem permissão de acesso</h2>
                    <p style="color: #94a3b8; max-width: 360px; line-height: 1.5;">
                        Seu usuário não possui liberação para os módulos deste aplicativo. Solicite acesso ao administrador.
                    </p>
                </div>
            `;
        }
        return;
    }

    renderizarConteudoDrawerMenu('');

    if (navegarPrimeiro) {
        window.navegarPara(menusLiberados[0].id, null);
    }
}

window.renderizarMenu = async function() {
    garantirEstruturaMenuHamburguer();
    const permissoesLocais = lerPermissoesCacheLocal();
    const temCache = Object.keys(permissoesLocais).length > 0;

    if (temCache || !navigator.onLine) {
        aplicarPermissoesNaInterface(permissoesLocais, true);
    }

    if (navigator.onLine && typeof db !== 'undefined' && typeof db.getPermissoesDB === 'function') {
        try {
            const permissoesRemotas = await Promise.race([
                db.getPermissoesDB(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500))
            ]);
            if (permissoesRemotas && Object.keys(permissoesRemotas).length > 0) {
                const mudou = JSON.stringify(permissoesRemotas) !== JSON.stringify(permissoesLocais);
                localStorage.setItem(KEY_CACHE_PERMISSOES, JSON.stringify(permissoesRemotas));
                if (!temCache) {
                    aplicarPermissoesNaInterface(permissoesRemotas, true);
                } else if (mudou) {
                    aplicarPermissoesNaInterface(permissoesRemotas, false);
                }
            }
        } catch (e) {
            if (!temCache) {
                aplicarPermissoesNaInterface(permissoesLocais, true);
            }
        }
    }
};

window.navegarPara = async function(pagina, elementoClicado) {
    if (!ROTAS[pagina]) return;
    garantirEstruturaMenuHamburguer();

    if (elementoClicado && typeof window.appVibrate === 'function') {
        window.appVibrate(15);
    }

    paginaAtivaAtual = pagina;
    window.__paginaAtualApp = pagina;

    const menuInfo = window.MAPA_MENUS.find(m => m.id === pagina);
    const tituloEl = document.getElementById('appHeaderTitle');
    if (tituloEl && menuInfo) {
        tituloEl.innerText = menuInfo.tituloTopo || menuInfo.label;
    }

    const mainContent = document.getElementById('conteudo-principal');
    if (!mainContent) return;

    try {
        if (!pageCache[pagina]) {
            mainContent.innerHTML = htmlSkeletonModulo();
            const response = await fetch(`${ROTAS[pagina]}?v=${VERSAO_SISTEMA}`);
            if (!response.ok) throw new Error('Página não encontrada: ' + ROTAS[pagina]);
            pageCache[pagina] = await response.text();
        }

        mainContent.innerHTML = pageCache[pagina];
        mainContent.scrollTop = 0;

        if (pagina === 'servicos' && typeof window.renderizarTelaServicos === 'function') {
            window.renderizarTelaServicos();
        } else if (pagina === 'almoxarifado_entregas' && typeof window.renderizarAlmoxarifadoEntregas === 'function') {
            window.renderizarAlmoxarifadoEntregas();
        } else if (pagina === 'comboio_abastecimento' && typeof window.initComboioAbastecimento === 'function') {
            window.initComboioAbastecimento();
        } else if (pagina === 'campo_controle_baterias' && typeof window.initCampoControleBaterias === 'function') {
            window.initCampoControleBaterias();
        } else if (pagina === 'frota_leves' && typeof window.initFrotaLevesApp === 'function') {
            window.initFrotaLevesApp();
        }

        if (typeof window.atualizarBadgeSyncGlobal === 'function') {
            window.atualizarBadgeSyncGlobal();
        }
    } catch (error) {
        console.error('Erro ao carregar página:', error);
        mainContent.innerHTML = `
            <div style="padding: 24px; text-align: center; color: #f87171;">
                <i class="fas fa-exclamation-triangle fa-2x" style="margin-bottom: 10px;"></i>
                <h3 style="margin: 0 0 8px 0;">Erro ao carregar módulo</h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">${error.message}</p>
            </div>
        `;
    }
};