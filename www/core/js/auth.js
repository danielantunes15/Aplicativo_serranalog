// ==================== core/js/auth.js (APP MOBILE v2.0 — ONLINE + OFFLINE + CARGO REAL) ====================

window.currentUser = null;
window.permissoesGlobais = null;

const KEY_CACHE_PERMISSOES_AUTH = 'serranalog_permissoes_cache_v1';
const KEY_CACHE_FILIAIS_AUTH = 'serranalog_filiais_cache_v1';
let validacaoOnlineEmAndamento = false;

window.extrairFiliaisExtrasPermissoes = function (permissoesObj, userId, username) {
    if (!permissoesObj) return [];
    const keyId = `filiais_user_${userId}`;
    const keyName = username ? `filiais_username_${String(username).trim().toUpperCase()}` : '';

    let raw = permissoesObj[keyId] || (keyName ? permissoesObj[keyName] : null) || [];
    if (typeof raw === 'string') {
        try { raw = JSON.parse(raw); } catch (e) { raw = raw.split(','); }
    }
    if (!Array.isArray(raw)) return [];

    return raw
        .map(v => parseInt(String(v).trim(), 10))
        .filter(n => !isNaN(n) && n > 0);
};

window.obterIniciaisUsuarioApp = function (u = null) {
    const user = u || window.currentUser || {};
    const base = String(user.nome_completo || user.username || 'U').trim();
    const partes = base.split(/[\s._-]+/).filter(Boolean);
    if (partes.length >= 2) return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
    return base.slice(0, 2).toUpperCase() || 'U';
};

async function alertaApp(titulo, texto, icone = 'info') {
    if (typeof Swal !== 'undefined') {
        await Swal.fire({
            title: titulo, text: texto, icon: icone,
            background: '#1e293b', color: '#fff', confirmButtonColor: '#3b82f6'
        });
    } else {
        alert(`${titulo}\n${texto}`);
    }
}

async function revogarSessaoLocal(titulo, mensagem, motivoLog) {
    await alertaApp(titulo, mensagem, 'error');
    try {
        if (navigator.onLine && typeof window.registrarLogAuditoria === 'function' && window.currentUser) {
            await window.registrarLogAuditoria('Autenticação', 'Acesso Negado', `${motivoLog}: ${window.currentUser.username}`, 'Crítico');
        }
    } catch (_) {}
    try { if (window.supabaseClient) await window.supabaseClient.auth.signOut(); } catch (_) {}
    localStorage.removeItem('ccol_user_session');
    localStorage.removeItem(KEY_CACHE_PERMISSOES_AUTH);
    window.currentUser = null;
    window.location.href = 'login.html';
}

async function validarSessaoNoServidor(silencioso = false) {
    if (!window.currentUser || !window.currentUser.username) return false;
    if (!navigator.onLine || !window.supabaseClient) return true;
    if (validacaoOnlineEmAndamento) return true;

    validacaoOnlineEmAndamento = true;
    try {
        const consulta = window.supabaseClient
            .from('usuarios')
            .select('id, username, nome_completo, role, status, filial_id, cargo_id, colaborador_id, cpf, cadastro_validado, pin_assinatura_hash, assinatura_url')
            .eq('username', window.currentUser.username)
            .maybeSingle();

        const { data: dbUser, error } = await Promise.race([
            consulta,
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500))
        ]);

        if (error) {
            if (!silencioso) console.warn('[Auth] Falha temporária ao revalidar sessão (mantendo offline):', error.message);
            return true;
        }

        if (!dbUser) {
            await revogarSessaoLocal('Acesso Revogado', 'Sua conta foi excluída ou desativada pelo administrador.', 'Tentativa de acesso reprovada (Conta Inexistente)');
            return false;
        }

        const statusUser = String(dbUser.status || '').trim().toLowerCase();
        if (statusUser === 'inativo' || statusUser === 'bloqueado') {
            await revogarSessaoLocal('Acesso Revogado', 'Este usuário encontra-se inativo ou bloqueado no sistema.', 'Tentativa de acesso reprovada (Conta Inativa/Bloqueada)');
            return false;
        }

        window.currentUser.id = dbUser.id;
        window.currentUser.role = dbUser.role;
        window.currentUser.nome_completo = dbUser.nome_completo || window.currentUser.nome_completo || dbUser.username;
        window.currentUser.filial_base_id = dbUser.filial_id;
        window.currentUser.colaborador_id = dbUser.colaborador_id ?? null;
        window.currentUser.cadastro_validado = !!dbUser.cadastro_validado;
        window.currentUser.possui_pin_assinatura = !!(dbUser.pin_assinatura_hash && String(dbUser.pin_assinatura_hash).trim() !== '');
        window.currentUser.assinatura_url = dbUser.assinatura_url || null;
        window.currentUser.sessao_valida = true;
        window.currentUser.ultima_validacao_online = new Date().toISOString();
        if (dbUser.cargo_id) window.currentUser.cargo_id = dbUser.cargo_id;

        let cargoResolvido = '';
        try {
            const { data: cargoRpc } = await window.supabaseClient.rpc('sgc_cargo_exibicao_usuario', { p_usuario_id: Number(dbUser.id) });
            if (typeof cargoRpc === 'string' && cargoRpc.trim()) cargoResolvido = cargoRpc.trim();
        } catch (_) {}

        if (!cargoResolvido && dbUser.cargo_id) {
            const { data: cargoRow } = await window.supabaseClient.from('cargos').select('nome').eq('id', dbUser.cargo_id).maybeSingle();
            if (cargoRow && cargoRow.nome) cargoResolvido = String(cargoRow.nome).trim();
        }
        if ((!cargoResolvido || ['SUPERADMIN', 'ADMIN'].includes(cargoResolvido.toUpperCase())) && dbUser.colaborador_id) {
            const { data: rhRow } = await window.supabaseClient.from('rh_colaboradores').select('funcao').eq('id', dbUser.colaborador_id).maybeSingle();
            if (rhRow && rhRow.funcao) cargoResolvido = String(rhRow.funcao).trim();
        }
        if (cargoResolvido) window.currentUser.cargo_nome = cargoResolvido;

        localStorage.setItem('ccol_user_session', JSON.stringify(window.currentUser));
        atualizarElementosUsuarioHeader();
        return true;
    } catch (err) {
        console.warn('[Auth] Conexão lenta na validação online (mantendo sessão offline):', err.message || err);
        return true;
    } finally {
        validacaoOnlineEmAndamento = false;
    }
}

function atualizarElementosUsuarioHeader() {
    if (!window.currentUser) return;
    const elInit = document.getElementById('appHeaderUserInitial');
    if (elInit) elInit.textContent = window.obterIniciaisUsuarioApp(window.currentUser);
    const loggedUserEl = document.getElementById('loggedUserName');
    if (loggedUserEl) loggedUserEl.innerText = window.currentUser.username || '';
    const elDrawerUser = document.getElementById('drawerUserNome');
    if (elDrawerUser) elDrawerUser.textContent = window.currentUser.nome_completo || window.currentUser.username || '';
    const elDrawerCargo = document.getElementById('drawerUserCargo');
    if (elDrawerCargo) elDrawerCargo.textContent = window.currentUser.cargo_nome || window.currentUser.role || 'Operacional';
    const elLauncherInit = document.getElementById('launcherUserInitial');
    if (elLauncherInit) elLauncherInit.textContent = window.obterIniciaisUsuarioApp(window.currentUser);
}

window.fazerLogout = async function () {
    let confirmado = false;
    if (typeof Swal !== 'undefined') {
        const res = await Swal.fire({
            title: 'Sair do aplicativo?',
            text: 'Deseja encerrar sua sessão atual? Lançamentos offline pendentes permanecem salvos no aparelho.',
            icon: 'question',
            showCancelButton: true,
            background: '#1e293b', color: '#fff',
            confirmButtonColor: '#ef4444', cancelButtonColor: '#475569',
            confirmButtonText: 'Sim, Sair', cancelButtonText: 'Cancelar'
        });
        confirmado = res.isConfirmed;
    } else {
        confirmado = confirm('Deseja realmente sair do aplicativo?');
    }

    if (confirmado) {
        try { if (navigator.onLine && window.supabaseClient) await window.supabaseClient.auth.signOut(); } catch (_) {}
        try {
            if (navigator.onLine && typeof window.registrarLogAuditoria === 'function') {
                await window.registrarLogAuditoria('Autenticação', 'Logout', 'O usuário encerrou a sessão no aplicativo manualmente.', 'Info');
            }
        } catch (_) {}

        localStorage.removeItem('ccol_user_session');
        localStorage.removeItem(KEY_CACHE_PERMISSOES_AUTH);
        window.currentUser = null;
        window.location.href = 'login.html';
    }
};

window.trocarFilialSuperAdmin = async function (novoFilialIdRaw) {
    const filial_id = novoFilialIdRaw === 'CENTRAL' ? null : parseInt(novoFilialIdRaw, 10);
    let nomeFilial = 'ADMINISTRADOR';

    if (filial_id !== null) {
        const filiais = await obterFiliaisComCache(false);
        const f = filiais.find(x => Number(x.id) === Number(filial_id));
        if (f) nomeFilial = f.nome;
    }

    const eraGlobalReal = (
        window.currentUser.role === 'SuperAdmin' ||
        window.currentUser.role === 'Admin' ||
        window.currentUser.filial_base_id === null ||
        window.currentUser.is_global_session === true
    );

    if (navigator.onLine && typeof window.registrarLogAuditoria === 'function') {
        await window.registrarLogAuditoria('Sistema', 'Troca de Contexto', `Trocou a base no aplicativo para: ${nomeFilial}`, 'Alerta');
    }

    window.currentUser.filial_id = filial_id;
    window.currentUser.filiais = { nome: nomeFilial };
    if (eraGlobalReal) window.currentUser.is_global_session = true;

    localStorage.setItem('ccol_user_session', JSON.stringify(window.currentUser));
    window.location.reload();
};

async function obterFiliaisComCache(usarAdmin = false) {
    let filiais = [];
    if (navigator.onLine) {
        try {
            filiais = (usarAdmin && typeof db.getTodasFiliaisAdmin === 'function')
                ? await db.getTodasFiliaisAdmin()
                : await db.getFiliais();
            if (filiais && filiais.length > 0) {
                localStorage.setItem(KEY_CACHE_FILIAIS_AUTH, JSON.stringify(filiais));
            }
        } catch (e) {
            console.warn('[Auth] Usando filiais em cache:', e);
        }
    }
    if (!filiais || filiais.length === 0) {
        try { filiais = JSON.parse(localStorage.getItem(KEY_CACHE_FILIAIS_AUTH) || '[]'); } catch (_) { filiais = []; }
    }
    return filiais || [];
}

window.obterFiliaisDisponiveisUsuarioApp = async function () {
    const u = window.currentUser;
    if (!u) return { podeTrocar: false, isGlobal: false, filiais: [] };

    const isGlobal = (
        u.role === 'SuperAdmin' ||
        u.role === 'Admin' ||
        u.filial_base_id === null ||
        u.filial_id === null ||
        u.is_global_session === true
    );

    if (isGlobal) {
        const todas = await obterFiliaisComCache(false);
        return { podeTrocar: true, isGlobal: true, filiais: todas };
    }

    const permitidas = Array.isArray(u.filiais_permitidas) ? u.filiais_permitidas.map(Number) : [];
    if (permitidas.length > 1) {
        const todas = await obterFiliaisComCache(true);
        const filtradas = todas.filter(f => permitidas.includes(Number(f.id)));
        return { podeTrocar: filtradas.length > 1, isGlobal: false, filiais: filtradas };
    }
    return { podeTrocar: false, isGlobal: false, filiais: [] };
};

async function iniciarSistemaAutorizado() {
    const appLayout = document.getElementById('appLayout');
    if (appLayout) appLayout.style.display = 'flex';

    atualizarElementosUsuarioHeader();

    let permissoesDoBanco = {};
    if (navigator.onLine) {
        try {
            permissoesDoBanco = await Promise.race([
                db.getPermissoesDB(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500))
            ]);
            if (permissoesDoBanco && Object.keys(permissoesDoBanco).length > 0) {
                localStorage.setItem(KEY_CACHE_PERMISSOES_AUTH, JSON.stringify(permissoesDoBanco));
            }
        } catch (_) {}
    }
    if (!permissoesDoBanco || Object.keys(permissoesDoBanco).length === 0) {
        try { permissoesDoBanco = JSON.parse(localStorage.getItem(KEY_CACHE_PERMISSOES_AUTH) || '{}'); } catch (_) { permissoesDoBanco = {}; }
    }
    window.permissoesGlobais = { ...permissoesPadrao, ...permissoesDoBanco };

    let extrasRelacional = null;
    if (navigator.onLine && typeof db.getFiliaisExtrasUsuario === 'function') {
        try { extrasRelacional = await db.getFiliaisExtrasUsuario(window.currentUser.id); } catch (_) {}
    }
    const extrasLegado = window.extrairFiliaisExtrasPermissoes(window.permissoesGlobais, window.currentUser.id, window.currentUser.username);
    const extrasSessao = Array.isArray(window.currentUser.filiais_permitidas)
        ? window.currentUser.filiais_permitidas.map(v => parseInt(v, 10)).filter(n => !isNaN(n))
        : [];

    const filialBaseUsuario = (window.currentUser.filial_base_id !== undefined && window.currentUser.filial_base_id !== null)
        ? parseInt(window.currentUser.filial_base_id, 10)
        : (window.currentUser.filial_id !== null ? parseInt(window.currentUser.filial_id, 10) : null);

    const todasFiliaisPermitidas = [...new Set([
        ...(filialBaseUsuario !== null && !isNaN(filialBaseUsuario) ? [filialBaseUsuario] : []),
        ...(Array.isArray(extrasRelacional) ? extrasRelacional : []),
        ...extrasLegado,
        ...extrasSessao
    ])];

    window.currentUser.filiais_permitidas = todasFiliaisPermitidas;
    localStorage.setItem('ccol_user_session', JSON.stringify(window.currentUser));

    const infoFiliais = await window.obterFiliaisDisponiveisUsuarioApp();
    const renderizarSeletorFilial = (containerEl) => {
        if (!containerEl) return;
        const nomeAtual = (window.currentUser.filiais && window.currentUser.filiais.nome) ? window.currentUser.filiais.nome : 'Base Geral';
        if (infoFiliais.podeTrocar) {
            let opts = infoFiliais.isGlobal
                ? `<option value="CENTRAL" ${window.currentUser.filial_id === null ? 'selected' : ''}>ADMINISTRADOR (TODAS)</option>`
                : '';
            infoFiliais.filiais.forEach(f => {
                opts += `<option value="${f.id}" ${Number(window.currentUser.filial_id) === Number(f.id) ? 'selected' : ''}>${f.nome}</option>`;
            });
            containerEl.innerHTML = `<select class="app-branch-select" onchange="trocarFilialSuperAdmin(this.value)">${opts}</select>`;
        } else {
            containerEl.innerHTML = `<span class="app-branch-static"><i class="fas fa-building"></i> ${nomeAtual}</span>`;
        }
    };

    renderizarSeletorFilial(document.getElementById('drawerBranchSlot'));
    renderizarSeletorFilial(document.getElementById('perfilAppBranchSlot'));

    if (navigator.onLine && typeof window.registrarLogAuditoria === 'function') {
        window.registrarLogAuditoria('Autenticação', 'Login de Acesso', 'Sessão iniciada no Aplicativo Serranalog.', 'Info');
    }

    if (typeof initDashboard === 'function') await initDashboard();
    if (typeof window.iniciarSistema === 'function') window.iniciarSistema();
    if (typeof window.atualizarBadgePendenciasAssinaturaApp === 'function') {
        window.atualizarBadgePendenciasAssinaturaApp();
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const sessaoSalva = localStorage.getItem('ccol_user_session');
    if (!sessaoSalva) {
        window.location.href = 'login.html';
        return;
    }

    try {
        window.currentUser = JSON.parse(sessaoSalva);
    } catch (e) {
        localStorage.removeItem('ccol_user_session');
        window.location.href = 'login.html';
        return;
    }

    if (!window.currentUser || !window.currentUser.username) {
        localStorage.removeItem('ccol_user_session');
        window.location.href = 'login.html';
        return;
    }

    const autorizado = await validarSessaoNoServidor(false);
    if (!autorizado) return;

    iniciarSistemaAutorizado();
});

window.addEventListener('online', () => { validarSessaoNoServidor(true); });
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) validarSessaoNoServidor(true);
});

const permissoesPadrao = {
    'Admin': ['servicos', 'almoxarifado_entregas', 'comboio_abastecimento', 'campo_controle_baterias', 'frota_leves'],
    'Gerente': ['servicos', 'almoxarifado_entregas', 'comboio_abastecimento', 'campo_controle_baterias', 'frota_leves'],
    'Controle de Manutencao': ['servicos'],
    'Almoxarifado': ['almoxarifado_entregas'],
    'Mecanico': ['servicos']
};

window.getPermissoes = function () { return window.permissoesGlobais || permissoesPadrao; };
