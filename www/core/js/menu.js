// ==================== www/core/js/menu.js (APP MOBILE v2.0.0 — BOTTOM NAV + HUB + GAVETA) ====================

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

const VERSAO_SISTEMA = '2.0.0-apk';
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
        'Gestão de Frotas': 'fas fa-truck-moving',
        'SSMA': 'fas fa-hard-hat',
        'RH': 'fas fa-users'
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
        </div>
    `;
}

function obterModuloRapidoBottomNav() {
    if (menusLiberadosAtuais.length === 0) return null;
    const ultimo = localStorage.getItem(KEY_ULTIMO_MODULO);
    if (ultimo) {
        const encontrado = menusLiberadosAtuais.find(m => m.id === ultimo);
        if (encontrado) return encontrado;
    }
    return menusLiberadosAtuais[0];
}

function renderizarBottomNavApp() {
    const nav = document.getElementById('bottom-nav');
    if (!nav) return;

    const modRapido = obterModuloRapidoBottomNav();
    const labelMod = modRapido ? modRapido.label : 'Módulos';
    const iconMod = modRapido ? modRapido.icon : 'fas fa-th-large';
    const alvoMod = modRapido ? modRapido.id : 'home';
    const modAtivo = paginaAtivaAtual !== 'home' && menusLiberadosAtuais.some(m => m.id === paginaAtivaAtual);

    nav.innerHTML = `
        <button type="button" class="bottom-nav-btn ${paginaAtivaAtual === 'home' ? 'active' : ''}" onclick="navegarPara('home', this)">
            <i class="fas fa-home"></i>
            <span>Início</span>
        </button>
        <button type="button" class="bottom-nav-btn ${modAtivo ? 'active' : ''}" onclick="navegarPara('${alvoMod}', this)">
            <i class="${iconMod}"></i>
            <span>${labelMod}</span>
        </button>
        <button type="button" class="bottom-nav-btn" onclick="abrirCentralSyncApp()">
            <i class="fas fa-cloud-upload-alt"></i>
            <span>Sync</span>
            <span id="badgeBottomNavSync" class="bottom-nav-badge" style="display:none;">0</span>
        </button>
        <button type="button" class="bottom-nav-btn" onclick="abrirDrawerMenuApp()">
            <i class="fas fa-bars"></i>
            <span>Menu</span>
        </button>
    `;

    if (typeof window.atualizarBadgeSyncGlobal === 'function') {
        window.atualizarBadgeSyncGlobal();
    }
}

window.toggleSetorDrawerApp = function (btn) {
    const group = btn ? btn.closest('.drawer-sector-group') : null;
    if (group) group.classList.toggle('collapsed');
};

function renderizarConteudoDrawerMenu(termoBusca = '') {
    const container = document.getElementById('listaSetoresMenuApp');
    if (!container) return;

    const termo = String(termoBusca || '').trim().toLowerCase();
    const filtrados = menusLiberadosAtuais.filter(m => {
        if (!termo) return true;
        return (
            String(m.label || '').toLowerCase().includes(termo) ||
            String(m.tituloTopo || '').toLowerCase().includes(termo) ||
            String(m.setor || '').toLowerCase().includes(termo)
        );
    });

    const homeItem = !termo ? `
        <button type="button" class="drawer-nav-item ${paginaAtivaAtual === 'home' ? 'active' : ''}" onclick="selecionarModuloDoDrawer('home')" style="margin-bottom: 8px;">
            <i class="fas fa-home"></i>
            <span>Início (Hub de Campo)</span>
        </button>` : '';

    if (filtrados.length === 0) {
        container.innerHTML = homeItem + `
            <div style="text-align:center; padding:24px 12px; color:#94a3b8; font-size:0.85rem;">
                <i class="fas fa-search" style="font-size:1.3rem; margin-bottom:8px; display:block; opacity:0.5;"></i>
                Nenhum módulo encontrado.
            </div>`;
        return;
    }

    const porSetor = {};
    filtrados.forEach(m => {
        const setor = m.setor || 'Operacional';
        if (!porSetor[setor]) porSetor[setor] = [];
        porSetor[setor].push(m);
    });

    container.innerHTML = homeItem + Object.keys(porSetor).map(setor => `
        <div class="drawer-sector-group">
            <button type="button" class="drawer-sector-header" onclick="toggleSetorDrawerApp(this)">
                <span class="drawer-sector-header-left">
                    <i class="${window.getIconSetor(setor)}"></i>
                    <span>${setor}</span>
                </span>
                <i class="fas fa-chevron-down drawer-sector-chevron"></i>
            </button>
            <div class="drawer-sector-items">
                ${porSetor[setor].map(m => `
                    <button type="button" class="drawer-nav-item ${paginaAtivaAtual === m.id ? 'active' : ''}" onclick="selecionarModuloDoDrawer('${m.id}')">
                        <i class="${m.icon}"></i>
                        <span>${m.label}</span>
                    </button>
                `).join('')}
            </div>
        </div>
    `).join('');
}

window.abrirDrawerMenuApp = function () {
    if (typeof window.appVibrate === 'function') window.appVibrate(15);
    const inp = document.getElementById('inputBuscaMenuApp');
    if (inp) inp.value = '';
    renderizarConteudoDrawerMenu('');

    document.getElementById('appSideDrawer')?.classList.add('open');
    document.getElementById('appSideDrawerOverlay')?.classList.add('open');
};

window.fecharDrawerMenuApp = function () {
    document.getElementById('appSideDrawer')?.classList.remove('open');
    document.getElementById('appSideDrawerOverlay')?.classList.remove('open');
};

window.filtrarDrawerMenuApp = function () {
    const inp = document.getElementById('inputBuscaMenuApp');
    renderizarConteudoDrawerMenu(inp ? inp.value : '');
};

window.selecionarModuloDoDrawer = function (pagina) {
    window.fecharDrawerMenuApp();
    window.navegarPara(pagina, null);
};

function aplicarPermissoesNaInterface(permissoesAtuais, navegarPrimeiro = true) {
    const userRole = (window.currentUser && window.currentUser.role) ? window.currentUser.role : 'Operacional';
    const userKey = window.currentUser ? 'user_' + window.currentUser.id : '';
    const cargoKey = (window.currentUser && window.currentUser.cargo_id) ? String(window.currentUser.cargo_id) : null;

    let meusMenus = [];
    if (cargoKey && permissoesAtuais[cargoKey]) {
        meusMenus = permissoesAtuais[cargoKey];
    } else if (permissoesAtuais[userRole]) {
        meusMenus = permissoesAtuais[userRole];
    }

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

    if (menusLiberados.length === 0) {
        const mainContent = document.getElementById('conteudo-principal');
        if (mainContent) {
            mainContent.innerHTML = `
                <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:65vh; text-align:center; padding:24px;">
                    <i class="fas fa-lock" style="font-size:3rem; color:#f59e0b; margin-bottom:16px;"></i>
                    <h2 style="color:#f8fafc; font-size:1.3rem; font-weight:800; margin-bottom:8px;">Sem permissão de acesso</h2>
                    <p style="color:#94a3b8; max-width:340px; line-height:1.5; font-size:0.9rem;">
                        Seu usuário não possui liberação para os módulos operacionais deste aplicativo. Solicite acesso ao administrador.
                    </p>
                </div>`;
        }
        return;
    }

    renderizarConteudoDrawerMenu('');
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
                if (!temCache) {
                    aplicarPermissoesNaInterface(permissoesRemotas, true);
                } else if (mudou) {
                    aplicarPermissoesNaInterface(permissoesRemotas, false);
                }
            }
        } catch (_) {
            if (!temCache) aplicarPermissoesNaInterface(permissoesLocais, true);
        }
    }
};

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
    if (elementoClicado && typeof window.appVibrate === 'function') {
        window.appVibrate(15);
    }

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

        if (typeof window.atualizarBadgeSyncGlobal === 'function') {
            window.atualizarBadgeSyncGlobal();
        }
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
