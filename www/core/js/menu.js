// ==================== core/js/menu.js (ABERTURA INSTANTÂNEA + SKELETON LOADING + HAPTICS) ====================

window.MAPA_MENUS = [
    { id: 'servicos', label: 'Serviços', tituloTopo: 'Serviços (Oficina)', setor: 'Manutenção', icon: 'fas fa-toolbox' },
    { id: 'almoxarifado_entregas', label: 'Entregas / EPI', tituloTopo: 'Entrega de Materiais & EPIs', setor: 'Almoxarifado', icon: 'fas fa-hard-hat' },
    { id: 'comboio_abastecimento', label: 'Comboio', tituloTopo: 'Abastecimento Comboio', setor: 'Logística', icon: 'fas fa-gas-pump' }
];

const pageCache = {};

const ROTAS = {
    'servicos': 'modules/manutencao/servicos/servicos.html',
    'almoxarifado_entregas': 'modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas.html',
    'comboio_abastecimento': 'modules/logistica/comboio_abastecimento/comboio_abastecimento.html'
};

const VERSAO_SISTEMA = "1.1.0-apk";
const KEY_CACHE_PERMISSOES = "serranalog_permissoes_cache_v1";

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
        bottomNav.style.display = 'flex';
        bottomNav.innerHTML = menusLiberados.map(menu => `
            <button type="button" class="bottom-nav-btn" data-menu-id="${menu.id}" onclick="navegarPara('${menu.id}', this)">
                <i class="${menu.icon}"></i>
                <span>${menu.label}</span>
            </button>
        `).join('');
    }

    if (navegarPrimeiro) {
        const primeiroMenu = menusLiberados[0];
        const primeiroBtn = bottomNav.querySelector(`[data-menu-id="${primeiroMenu.id}"]`);
        window.navegarPara(primeiroMenu.id, primeiroBtn);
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

    document.querySelectorAll('.bottom-nav-btn').forEach(el => el.classList.remove('active'));
    if (elementoClicado) {
        elementoClicado.classList.add('active');
    }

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