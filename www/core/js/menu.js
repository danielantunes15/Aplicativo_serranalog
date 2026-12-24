// ==================== www/core/js/menu.js (APP MOBILE v2.1.0 — MENU MODERNO NATIVO) ====================

window.APP_VERSION_ATUAL = '2.1.0';

window.MAPA_MENUS = [
    { id: 'servicos', label: 'Serviços', tituloTopo: 'Serviços (Oficina)', setor: 'Manutenção', icon: 'fas fa-toolbox' },
    { id: 'almoxarifado_entregas', label: 'Entregas / EPI', tituloTopo: 'Entrega de Materiais & EPIs', setor: 'Almoxarifado', icon: 'fas fa-hard-hat' },
    { id: 'comboio_abastecimento', label: 'Comboio', tituloTopo: 'Abastecimento Comboio', setor: 'Logística', icon: 'fas fa-gas-pump' },
    { id: 'campo_controle_baterias', label: 'Baterias', tituloTopo: 'Baterias — Campo & Gruas', setor: 'Campo', icon: 'fas fa-car-battery' },
    { id: 'frota_leves', label: 'Frota Leve', tituloTopo: 'Checklist Frota Leve', setor: 'Gestão de Frotas', icon: 'fas fa-car-side' }
];

const pageCache = {};

const ROTAS = {
    servicos: 'modules/manutencao/servicos/servicos.html',
    almoxarifado_entregas: 'modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas.html',
    comboio_abastecimento: 'modules/logistica/comboio_abastecimento/comboio_abastecimento.html',
    campo_controle_baterias: 'modules/campo/controle_baterias/controle_baterias.html',
    frota_leves: 'modules/gestao_frotas/frotas_leves/frotas_leves_app.html'
};

const VERSAO_SISTEMA = '2.1.0-apk';
const KEY_CACHE_PERMISSOES = 'serranalog_permissoes_cache_v1';
const KEY_ULTIMO_MODULO = 'serranalog_app_ultimo_modulo';

let menusLiberadosAtuais = [];
let paginaAtivaAtual = 'home';

window.getIconSetor = function (setor) {
    const icones = {
        'Manutenção': 'fas fa-tools',
        'Almoxarifado': 'fas fa-boxes',
        'Logística': 'fas fa-truck',
        'Campo': 'fas fa-tractor',
        'Gestão de Frotas': 'fas fa-truck-moving'
    };
    return icones[setor] || 'fas fa-folder';
};

function lerPermissoesCacheLocal() {
    try {
        const raw = localStorage.getItem(KEY_CACHE_PERMISSOES);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
        return {};
    }
}

function htmlSkeletonModulo() {
    return `
        <div class="mobile-skeleton-wrap">
            <div class="mobile-skeleton-card lg"></div>
            <div class="mobile-skeleton-card"></div>
            <div class="mobile-skeleton-card"></div>
        </div>`;
}

// ==================== BARRA INFERIOR MODERNA (5 SLOTS + BOTÃO CENTRAL +) ====================
function renderizarBottomNavApp() {
    const nav = document.getElementById('bottom-nav');
    if (!nav) return;

    const isHome = paginaAtivaAtual === 'home';
    const isAprov = paginaAtivaAtual === 'aprovacoes';
    const isModulo = !isHome && !isAprov;

    nav.innerHTML = `
        <button type="button" class="bottom-nav-btn ${isHome ? 'active' : ''}" onclick="navegarPara('home', this)">
            <i class="fas fa-home"></i>
            <span>Início</span>
        </button>

        <button type="button" class="bottom-nav-btn ${isAprov ? 'active' : ''}" onclick="navegarPara('aprovacoes', this)">
            <i class="fas fa-file-signature"></i>
            <span>Aprovações</span>
            <span id="badgeBottomNavAprov" class="bottom-nav-badge purple" style="display:none;">0</span>
        </button>

        <div class="bottom-nav-fab-slot">
            <button type="button" class="bottom-nav-fab" onclick="abrirQuickActionsApp()" aria-label="Ação Rápida" title="Novo Lançamento Rápido">
                <i class="fas fa-plus"></i>
            </button>
        </div>

        <button type="button" class="bottom-nav-btn" onclick="abrirCentralSyncApp()">
            <i class="fas fa-cloud-upload-alt"></i>
            <span>Sync</span>
            <span id="badgeBottomNavSync" class="bottom-nav-badge" style="display:none;">0</span>
        </button>

        <button type="button" class="bottom-nav-btn ${isModulo ? 'active' : ''}" onclick="abrirMenuLauncherApp()">
            <i class="fas fa-th-large"></i>
            <span>Menu</span>
        </button>
    `;

    if (typeof window.atualizarBadgeSyncGlobal === 'function') window.atualizarBadgeSyncGlobal();
    if (typeof window.atualizarBadgePendenciasAssinaturaApp === 'function') window.atualizarBadgePendenciasAssinaturaApp();
}

// ==================== QUICK ACTIONS BOTTOM SHEET (BOTÃO CENTRAL +) ====================
window.abrirQuickActionsApp = function () {
    if (typeof window.appVibrate === 'function') window.appVibrate(18);
    const grid = document.getElementById('gridQuickActionsApp');
    const modal = document.getElementById('modalQuickActionsApp');
    if (!grid || !modal) return;

    const metaMap = window.APP_META_MODULOS || {};
    const itens = menusLiberadosAtuais.map(m => {
        const meta = metaMap[m.id] || {};
        return `
            <button type="button" class="quick-sheet-tile" onclick="fecharSheetNativo('modalQuickActionsApp'); abrirAcaoRapidaApp('${m.id}', '${meta.acaoFn || ''}');">
                <div class="quick-sheet-ic" style="background:${meta.bg || 'rgba(56,189,248,0.15)'}; color:${meta.cor || '#38bdf8'};">
                    <i class="${meta.acaoIcon || m.icon}"></i>
                </div>
                <strong>${meta.acaoLabel || m.label}</strong>
                <span>${m.setor}</span>
            </button>`;
    });

    itens.push(`
        <button type="button" class="quick-sheet-tile" onclick="fecharSheetNativo('modalQuickActionsApp'); navegarPara('aprovacoes', null);">
            <div class="quick-sheet-ic" style="background:rgba(168,85,247,0.16); color:#c084fc;">
                <i class="fas fa-file-signature"></i>
            </div>
            <strong>Assinar Pendências</strong>
            <span>O.C. &amp; Advertências</span>
        </button>
    `);

    grid.innerHTML = itens.join('');
    modal.style.display = 'flex';
};

// ==================== MODERN NATIVE APP LAUNCHER SHEET (MENU) ====================
function renderizarGridLauncherApp(termoBusca = '') {
    const grid = document.getElementById('gridModulosLauncherApp');
    if (!grid) return;

    const termo = String(termoBusca || '').trim().toLowerCase();
    const metaMap = window.APP_META_MODULOS || {};

    const filtrados = menusLiberadosAtuais.filter(m => {
        if (!termo) return true;
        return (
            String(m.label || '').toLowerCase().includes(termo) ||
            String(m.tituloTopo || '').toLowerCase().includes(termo) ||
            String(m.setor || '').toLowerCase().includes(termo)
        );
    });

    if (filtrados.length === 0) {
        grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:18px; color:#94a3b8; font-size:0.82rem;">Nenhum módulo encontrado.</div>';
        return;
    }

    grid.innerHTML = filtrados.map(m => {
        const meta = metaMap[m.id] || { cor: '#38bdf8', bg: 'rgba(56,189,248,0.15)' };
        const ativo = paginaAtivaAtual === m.id;
        return `
            <button type="button" class="launcher-app-tile ${ativo ? 'active' : ''}" onclick="selecionarModuloDoLauncher('${m.id}')">
                <div class="launcher-app-ic" style="background:${meta.bg}; color:${meta.cor};">
                    <i class="${m.icon}"></i>
                </div>
                <div class="launcher-app-txt">
                    <strong>${m.label}</strong>
                    <span>${m.setor}</span>
                </div>
            </button>`;
    }).join('');
}

window.abrirMenuLauncherApp = function () {
    if (typeof window.appVibrate === 'function') window.appVibrate(15);
    const inp = document.getElementById('inputBuscaMenuApp');
    if (inp) inp.value = '';
    renderizarGridLauncherApp('');

    const modal = document.getElementById('modalMenuLauncherApp');
    if (modal) modal.style.display = 'flex';
    if (typeof window.atualizarBadgePendenciasAssinaturaApp === 'function') {
        window.atualizarBadgePendenciasAssinaturaApp();
    }
};

window.fecharMenuLauncherApp = function () {
    window.fecharSheetNativo('modalMenuLauncherApp');
};

window.filtrarDrawerMenuApp = function () {
    const inp = document.getElementById('inputBuscaMenuApp');
    renderizarGridLauncherApp(inp ? inp.value : '');
};

window.selecionarModuloDoLauncher = function (pagina) {
    window.fecharMenuLauncherApp();
    window.navegarPara(pagina, null);
};

// Aliases de compatibilidade
window.abrirDrawerMenuApp = window.abrirMenuLauncherApp;
window.fecharDrawerMenuApp = window.fecharMenuLauncherApp;
window.selecionarModuloDoDrawer = window.selecionarModuloDoLauncher;

// ==================== PERMISSÕES E BOOT DO MENU ====================
function aplicarPermissoesNaInterface(permissoesAtuais, navegarPrimeiro = true) {
    const userRole = (window.currentUser && window.currentUser.role) ? window.currentUser.role : 'Operacional';
    const userKey = window.currentUser ? 'user_' + window.currentUser.id : '';
    const cargoKey = (window.currentUser && window.currentUser.cargo_id) ? String(window.currentUser.cargo_id) : null;

    let meusMenus = [];
    if (cargoKey && permissoesAtuais[cargoKey]) meusMenus = permissoesAtuais[cargoKey];
    else if (permissoesAtuais[userRole]) meusMenus = permissoesAtuais[userRole];

    if (userKey && permissoesAtuais[userKey] && !permissoesAtuais[userKey].includes('__RESET__')) {
        meusMenus = permissoesAtuais[userKey];
    }

    const isGlobalAdmin = !!(window.currentUser && (
        window.currentUser.role === 'SuperAdmin' ||
        window.currentUser.filial_id === null ||
        window.currentUser.is_global_session === true
    ));
    const isAdmin = isGlobalAdmin || userRole === 'Admin';

    const menusLiberados = window.MAPA_MENUS.filter(menu => isAdmin || (Array.isArray(meusMenus) && meusMenus.includes(menu.id)));
    menusLiberadosAtuais = menusLiberados;

    renderizarGridLauncherApp('');
    renderizarBottomNavApp();

    if (navegarPrimeiro) {
        window.navegarPara('home', null);
    }
}

window.renderizarMenu = async function () {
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
                if (!temCache) aplicarPermissoesNaInterface(permissoesRemotas, true);
                else if (mudou) aplicarPermissoesNaInterface(permissoesRemotas, false);
            }
        } catch (_) {
            if (!temCache) aplicarPermissoesNaInterface(permissoesLocais, true);
        }
    }
};

// ==================== NAVEGAÇÃO & AÇÕES RÁPIDAS 1 TOQUE ====================
window.abrirAcaoRapidaApp = async function (pagina, fnAcao) {
    if (typeof window.appVibrate === 'function') window.appVibrate(18);
    await window.navegarPara(pagina, null);
    if (fnAcao && typeof window[fnAcao] === 'function') {
        setTimeout(() => {
            try { window[fnAcao](); } catch (e) { console.warn('[AcaoRapida]', e); }
        }, 260);
    }
};

window.navegarPara = async function (pagina, elementoClicado) {
    if (elementoClicado && typeof window.appVibrate === 'function') window.appVibrate(15);

    const mainContent = document.getElementById('conteudo-principal');
    const tituloEl = document.getElementById('appHeaderTitle');
    const btnVoltar = document.getElementById('btnVoltarHomeHeader');
    const logoHeader = document.getElementById('appHeaderLogoImg');
    if (!mainContent) return;

    if (pagina === 'home') {
        paginaAtivaAtual = 'home';
        window.__paginaAtualApp = 'home';
        if (tituloEl) tituloEl.innerText = 'Serranalog';
        if (btnVoltar) btnVoltar.style.display = 'none';
        if (logoHeader) logoHeader.style.display = 'block';
        renderizarBottomNavApp();
        if (typeof window.renderizarHomeHubApp === 'function') {
            await window.renderizarHomeHubApp(menusLiberadosAtuais);
        }
        mainContent.scrollTop = 0;
        return;
    }

    if (pagina === 'aprovacoes') {
        paginaAtivaAtual = 'aprovacoes';
        window.__paginaAtualApp = 'aprovacoes';
        if (tituloEl) tituloEl.innerText = 'Aprovações & Assinaturas';
        if (btnVoltar) btnVoltar.style.display = 'inline-flex';
        if (logoHeader) logoHeader.style.display = 'none';
        renderizarBottomNavApp();
        if (typeof window.renderizarTelaAprovacoesApp === 'function') {
            await window.renderizarTelaAprovacoesApp();
        }
        mainContent.scrollTop = 0;
        return;
    }

    if (!ROTAS[pagina]) return;

    paginaAtivaAtual = pagina;
    window.__paginaAtualApp = pagina;
    try { localStorage.setItem(KEY_ULTIMO_MODULO, pagina); } catch (_) {}

    const menuInfo = window.MAPA_MENUS.find(m => m.id === pagina);
    if (tituloEl && menuInfo) tituloEl.innerText = menuInfo.tituloTopo || menuInfo.label;
    if (btnVoltar) btnVoltar.style.display = 'inline-flex';
    if (logoHeader) logoHeader.style.display = 'none';

    renderizarBottomNavApp();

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

        if (typeof window.atualizarBadgeSyncGlobal === 'function') window.atualizarBadgeSyncGlobal();
    } catch (error) {
        console.error('Erro ao carregar módulo:', error);
        mainContent.innerHTML = `
            <div style="padding:28px; text-align:center; color:#f87171;">
                <i class="fas fa-exclamation-triangle fa-2x" style="margin-bottom:10px;"></i>
                <h3 style="margin:0 0 8px 0;">Erro ao carregar módulo</h3>
                <p style="color:#94a3b8; font-size:0.88rem;">${error.message}</p>
            </div>`;
    }
};
