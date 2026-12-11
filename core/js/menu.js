// ==================== core/js/menu.js (VERSÃO APK MANUTENÇÃO) ====================

window.MAPA_MENUS = [
    { id: 'os', label: 'Ordem de Serviço', setor: 'Manutenção', icon: 'fas fa-clipboard-list' },
    { id: 'servicos', label: 'Serviços', setor: 'Manutenção', icon: 'fas fa-toolbox' }
];

const pageCache = {};

const ROTAS = {
    'os': 'modules/manutencao/ordem_servico/os.html',
    'servicos': 'modules/manutencao/servicos/servicos.html'
};

const VERSAO_SISTEMA = "1.0.0-apk";

window.renderizarMenu = async function() {
    const container = document.getElementById('menu-container');
    if (!container) return;

    let permissoesAtuais = {};
    if (typeof db !== 'undefined' && typeof db.getPermissoesDB === 'function') {
        permissoesAtuais = await db.getPermissoesDB();
    } else if (typeof window.getPermissoes === 'function') {
        permissoesAtuais = window.getPermissoes();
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

    // Filtra apenas os menus permitidos dentre os 2 disponíveis no app
    const menusLiberados = window.MAPA_MENUS.filter(menu => isAdmin || meusMenus.includes(menu.id));

    let navHtml = '<nav class="main-nav" style="display: flex; gap: 10px; flex-wrap: wrap;">';
    menusLiberados.forEach(menu => {
        navHtml += `
            <button class="nav-item" data-menu-id="${menu.id}" onclick="navegarPara('${menu.id}', this)" style="display: inline-flex; align-items: center; gap: 8px; padding: 12px 18px; font-weight: 700;">
                <i class="${menu.icon}"></i> ${menu.label}
            </button>
        `;
    });
    navHtml += '</nav>';
    container.innerHTML = navHtml;

    // Abre automaticamente a primeira tela liberada para o usuário
    if (menusLiberados.length > 0) {
        const primeiroMenu = menusLiberados[0];
        const primeiroBtn = container.querySelector(`[data-menu-id="${primeiroMenu.id}"]`);
        window.navegarPara(primeiroMenu.id, primeiroBtn);
    } else {
        const mainContent = document.getElementById('conteudo-principal');
        if (mainContent) {
            mainContent.innerHTML = `
                <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 60vh; text-align: center; padding: 24px;">
                    <i class="fas fa-lock" style="font-size: 3rem; color: #f59e0b; margin-bottom: 16px;"></i>
                    <h2 style="color: #f8fafc; font-size: 1.4rem; margin-bottom: 8px;">Sem permissão de acesso</h2>
                    <p style="color: #94a3b8; max-width: 400px;">Seu usuário não possui permissão para acessar Ordem de Serviço ou Serviços. Solicite liberação ao administrador.</p>
                </div>
            `;
        }
    }
};

window.navegarPara = async function(pagina, elementoClicado) {
    if (!ROTAS[pagina]) return;

    if (elementoClicado) {
        document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
        elementoClicado.classList.add('active');
    }

    const mainContent = document.getElementById('conteudo-principal');
    if (!mainContent) return;

    try {
        if (!pageCache[pagina]) {
            mainContent.innerHTML = '<div style="padding: 30px; text-align: center; color: #fff;"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';
            const response = await fetch(`${ROTAS[pagina]}?v=${VERSAO_SISTEMA}`);
            if (!response.ok) throw new Error('Página não encontrada: ' + ROTAS[pagina]);
            pageCache[pagina] = await response.text();
        }

        mainContent.innerHTML = pageCache[pagina];

        if (pagina === 'os' && typeof window.alternarTelaOS === 'function') {
            window.alternarTelaOS('lista');
        }
        if (pagina === 'servicos' && typeof window.renderizarTelaServicos === 'function') {
            window.renderizarTelaServicos();
        }
    } catch (error) {
        console.error('Erro ao carregar página:', error);
        mainContent.innerHTML = `
            <div style="padding: 20px; text-align: center; color: #ef4444;">
                <h3>Erro de Navegação</h3>
                <p>${error.message}</p>
            </div>
        `;
    }
};