// ==================== core/js/menu.js (NAVEGAÇÃO HÍBRIDA ESCALÁVEL + DRAWER POR SETOR) ====================

window.MAPA_MENUS = [
    { id: 'servicos', label: 'Serviços', tituloTopo: 'Serviços (Oficina)', setor: 'Manutenção', icon: 'fas fa-toolbox' },
    { id: 'almoxarifado_entregas', label: 'Entregas / EPI', tituloTopo: 'Entrega de Materiais & EPIs', setor: 'Almoxarifado', icon: 'fas fa-hard-hat' },
    { id: 'comboio_abastecimento', label: 'Comboio', tituloTopo: 'Abastecimento Comboio', setor: 'Logística', icon: 'fas fa-gas-pump' },
    { id: 'campo_controle_baterias', label: 'Baterias', tituloTopo: 'Baterias — Campo & Gruas', setor: 'Campo', icon: 'fas fa-car-battery' }
];

const pageCache = {};

const ROTAS = {
    'servicos': 'modules/manutencao/servicos/servicos.html',
    'almoxarifado_entregas': 'modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas.html',
    'comboio_abastecimento': 'modules/logistica/comboio_abastecimento/comboio_abastecimento.html',
    'campo_controle_baterias': 'modules/campo/controle_baterias/controle_baterias.html'
};

const MAX_ATALHOS_BARRA = 3;
const VERSAO_SISTEMA = "1.1.2-apk";
const KEY_CACHE_PERMISSOES = "serranalog_permissoes_cache_v1";

let menusLiberadosAtuais = [];
let paginaAtivaAtual = null;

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

function renderizarConteudoDrawerMenu(termoBusca = '') {
    const container = document.getElementById('listaSetoresMenuApp');
    if (!container) return;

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

    // Agrupa automaticamente os módulos pelo campo "setor"
    const grupos = {};
    filtrados.forEach(menu => {
        const setor = menu.setor || 'Geral';
        if (!grupos[setor]) grupos[setor] = [];
        grupos[setor].push(menu);
    });

    container.innerHTML = Object.entries(grupos).map(([setor, itens]) => `
        <div class="menu-sector-block">
            <div class="menu-sector-title">${setor}</div>
            <div class="menu-grid">
                ${itens.map(m => `
                    <button type="button" class="menu-grid-card ${paginaAtivaAtual === m.id ? 'active' : ''}" onclick="selecionarModuloDoDrawer('${m.id}')">
                        <div class="menu-grid-icon"><i class="${m.icon}"></i></div>
                        <div class="menu-grid-text">
                            <strong>${m.label}</strong>
                            <span>${m.tituloTopo || m.setor}</span>
                        </div>
                    </button>
                `).join('')}
            </div>
        </div>
    `).join('');
}

window.abrirDrawerMenuApp = function() {
    if (typeof window.appVibrate === 'function') window.appVibrate(15);
    const inp = document.getElementById('inputBuscaMenuApp');
    if (inp) inp.value = '';
    renderizarConteudoDrawerMenu('');
    const modal = document.getElementById('modalMenuApp');
    if (modal) modal.style.display = 'flex';
};

window.fecharDrawerMenuApp = function() {
    const modal = document.getElementById('modalMenuApp');
    if (modal) modal.style.display = 'none';
};

window.filtrarDrawerMenuApp = function() {
    const inp = document.getElementById('inputBuscaMenuApp');
    renderizarConteudoDrawerMenu(inp ? inp.value : '');
};

window.selecionarModuloDoDrawer = function(pagina) {
    window.fecharDrawerMenuApp();
    const btnBarra = document.querySelector(`#bottom-nav [data-menu-id="${pagina}"]`);
    window.navegarPara(pagina, btnBarra || null);
};

function aplicarPermissoesNaInterface(permissoesAtuais, navegarPrimeiro = true) {
    const bottomNav = document.getElementById('bottom-nav');
    if (!bottomNav) return;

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
        bottomNav.style.display = 'none';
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

    if (menusLiberados.length <= 1) {
        bottomNav.style.display = 'none';
        bottomNav.innerHTML = '';
    } else {
        // Exibe até 3 atalhos principais + botão "Menu" (quando há 3 ou mais módulos)
        const atalhosPrincipais = menusLiberados.slice(0, MAX_ATALHOS_BARRA);
        const mostrarBotaoMenu = menusLiberados.length >= 3;

        bottomNav.style.display = 'flex';
        bottomNav.innerHTML = atalhosPrincipais.map(menu => `
            <button type="button" class="bottom-nav-btn" data-menu-id="${menu.id}" onclick="navegarPara('${menu.id}', this)">
                <i class="${menu.icon}"></i>
                <span>${menu.label}</span>
            </button>
        `).join('') + (mostrarBotaoMenu ? `
            <button type="button" class="bottom-nav-btn" data-menu-id="__menu__" onclick="abrirDrawerMenuApp()">
                <i class="fas fa-th-large"></i>
                <span>Menu</span>
            </button>
        ` : '');
    }

    if (navegarPrimeiro) {
        const primeiroMenu = menusLiberados[0];
        const primeiroBtn = bottomNav.querySelector(`[data-menu-id="${primeiroMenu.id}"]`);
        window.navegarPara(primeiroMenu.id, primeiroBtn);
    } else if (paginaAtivaAtual) {
        destacarBotaoBarra(paginaAtivaAtual);
    }
}

function destacarBotaoBarra(pagina) {
    document.querySelectorAll('.bottom-nav-btn').forEach(el => el.classList.remove('active'));
    const btnDireto = document.querySelector(`#bottom-nav [data-menu-id="${pagina}"]`);
    if (btnDireto) {
        btnDireto.classList.add('active');
    } else {
        const btnMenu = document.querySelector('#bottom-nav [data-menu-id="__menu__"]');
        if (btnMenu) btnMenu.classList.add('active');
    }
}

window.renderizarMenu = async function() {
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

    if (elementoClicado && typeof window.appVibrate === 'function') {
        window.appVibrate(15);
    }

    paginaAtivaAtual = pagina;
    window.__paginaAtualApp = pagina;
    destacarBotaoBarra(pagina);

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