// ==================== MÓDULO: AUTENTICAÇÃO E USUÁRIOS (APP MOBILE - ONLINE + OFFLINE) ====================

window.currentUser = null;
window.permissoesGlobais = null;

const KEY_CACHE_PERMISSOES_AUTH = 'serranalog_permissoes_cache_v1';
const KEY_CACHE_FILIAIS_AUTH = 'serranalog_filiais_cache_v1';
let validacaoOnlineEmAndamento = false;

// Auxiliar para ler as filiais extras do usuário de qualquer formato salvo no banco
window.extrairFiliaisExtrasPermissoes = function(permissoesObj, userId, username) {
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

async function alertaApp(titulo, texto, icone = 'info') {
    if (typeof Swal !== 'undefined') {
        await Swal.fire({
            title: titulo,
            text: texto,
            icon: icone,
            background: '#1e293b',
            color: '#fff',
            confirmButtonColor: '#3b82f6'
        });
    } else {
        alert(`${titulo}\n${texto}`);
    }
}

async function revogarSessaoLocal(titulo, mensagem, motivoLog) {
    await alertaApp(titulo, mensagem, 'error');

    try {
        if (navigator.onLine && typeof window.registrarLogAuditoria === 'function' && window.currentUser) {
            await window.registrarLogAuditoria(
                'Autenticação',
                'Acesso Negado',
                `${motivoLog}: ${window.currentUser.username}`,
                'Crítico'
            );
        }
    } catch (e) {
        console.warn('Erro ao registrar log de revogação:', e);
    }

    try {
        if (window.supabaseClient) {
            await window.supabaseClient.auth.signOut();
        }
    } catch (e) {
        console.warn('Erro ao encerrar sessão no Supabase:', e);
    }

    localStorage.removeItem('ccol_user_session');
    localStorage.removeItem(KEY_CACHE_PERMISSOES_AUTH);
    window.currentUser = null;
    window.location.href = 'login.html';
}

// Valida a conta no Supabase quando houver internet; mantém a sessão salva se estiver sem sinal
async function validarSessaoNoServidor(emSegundoPlano = false) {
    if (!window.currentUser || !window.currentUser.username) return false;

    if (!navigator.onLine) {
        console.warn('[Auth] Sem internet: mantendo última sessão válida salva no aparelho.');
        return true;
    }

    if (validacaoOnlineEmAndamento) return true;
    validacaoOnlineEmAndamento = true;

    try {
        if (!window.supabaseClient) return true;

        const { data: dbUser, error } = await window.supabaseClient
            .from('usuarios')
            .select('*, filiais(nome)')
            .eq('username', window.currentUser.username)
            .maybeSingle();

        // Se ocorreu erro de rede/conexão, não revoga a sessão offline
        if (error) {
            const msg = String(error.message || '').toLowerCase();
            const erroDeRede = !navigator.onLine || msg.includes('fetch') || msg.includes('network') || msg.includes('timeout') || msg.includes('failed');
            if (erroDeRede) {
                console.warn('[Auth] Falha de rede ao validar conta. Mantendo sessão offline.');
                return true;
            }
            console.error('[Auth] Erro ao consultar usuário:', error);
            return true;
        }

        // Usuário excluído do banco
        if (!dbUser) {
            await revogarSessaoLocal(
                'Acesso Revogado',
                'Sua conta foi excluída ou desativada pelo administrador.',
                'Tentativa de acesso reprovada (Conta Inexistente)'
            );
            return false;
        }

        // Usuário inativo ou bloqueado
        const statusUser = String(dbUser.status || '').trim().toLowerCase();
        if (statusUser === 'inativo' || statusUser === 'bloqueado') {
            await revogarSessaoLocal(
                'Acesso Revogado',
                'Este usuário encontra-se inativo ou bloqueado no sistema.',
                'Tentativa de acesso reprovada (Conta Inativa/Bloqueada)'
            );
            return false;
        }

        // Atualiza dados da sessão válida
        window.currentUser.id = dbUser.id;
        window.currentUser.role = dbUser.role;
        window.currentUser.filial_base_id = dbUser.filial_id;
        window.currentUser.sessao_valida = true;
        window.currentUser.ultima_validacao_online = new Date().toISOString();

        if (dbUser.cargo_id) {
            window.currentUser.cargo_id = dbUser.cargo_id;
            const { data: cargoRow } = await window.supabaseClient
                .from('cargos')
                .select('nome')
                .eq('id', dbUser.cargo_id)
                .maybeSingle();
            if (cargoRow && cargoRow.nome) {
                window.currentUser.cargo_nome = cargoRow.nome;
            }
        }

        localStorage.setItem('ccol_user_session', JSON.stringify(window.currentUser));
        return true;
    } catch (err) {
        console.warn('[Auth] Erro de conexão na validação online (mantendo sessão offline):', err);
        return true;
    } finally {
        validacaoOnlineEmAndamento = false;
    }
}

window.fazerLogout = async function() {
    let confirmado = false;

    if (typeof Swal !== 'undefined') {
        const res = await Swal.fire({
            title: 'Sair do aplicativo?',
            text: 'Deseja encerrar sua sessão atual?',
            icon: 'question',
            showCancelButton: true,
            background: '#1e293b',
            color: '#fff',
            confirmButtonColor: '#ef4444',
            cancelButtonColor: '#475569',
            confirmButtonText: 'Sim, Sair',
            cancelButtonText: 'Cancelar'
        });
        confirmado = res.isConfirmed;
    } else {
        confirmado = confirm('Deseja realmente sair do sistema?');
    }

    if (confirmado) {
        try {
            if (navigator.onLine && window.supabaseClient) {
                await window.supabaseClient.auth.signOut();
            }
        } catch (e) {
            console.error("Erro ao deslogar do servidor de autenticação:", e);
        }

        try {
            if (navigator.onLine && typeof window.registrarLogAuditoria === 'function') {
                await window.registrarLogAuditoria('Autenticação', 'Logout', 'O usuário encerrou a sessão no aplicativo manualmente.', 'Info');
            }
        } catch (e) {
            console.error(e);
        }

        localStorage.removeItem('ccol_user_session');
        localStorage.removeItem(KEY_CACHE_PERMISSOES_AUTH);
        window.currentUser = null;
        window.location.href = 'login.html';
    }
};

window.trocarFilialSuperAdmin = async function(novoFilialIdRaw) {
    const filial_id = novoFilialIdRaw === 'CENTRAL' ? null : parseInt(novoFilialIdRaw, 10);
    let nomeFilial = "ADMINISTRADOR";

    if (filial_id !== null) {
        let filiais = [];
        try {
            if (navigator.onLine) {
                filiais = await db.getFiliais();
                if (filiais && filiais.length > 0) {
                    localStorage.setItem(KEY_CACHE_FILIAIS_AUTH, JSON.stringify(filiais));
                }
            }
        } catch (e) {
            console.warn('Erro ao buscar filiais online:', e);
        }
        if (!filiais || filiais.length === 0) {
            try { filiais = JSON.parse(localStorage.getItem(KEY_CACHE_FILIAIS_AUTH) || '[]'); } catch (e) { filiais = []; }
        }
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
        await window.registrarLogAuditoria('Sistema', 'Troca de Contexto', `O usuário ${window.currentUser.username} trocou a visualização para a filial: ${nomeFilial}`, 'Alerta');
    }

    window.currentUser.filial_id = filial_id;
    window.currentUser.filiais = { nome: nomeFilial };

    if (eraGlobalReal) {
        window.currentUser.is_global_session = true;
    }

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
            console.warn('[Auth] Erro ao buscar filiais online, usando cache:', e);
        }
    }
    if (!filiais || filiais.length === 0) {
        try { filiais = JSON.parse(localStorage.getItem(KEY_CACHE_FILIAIS_AUTH) || '[]'); } catch (e) { filiais = []; }
    }
    return filiais || [];
}

async function iniciarSistemaAutorizado() {
    const appLayout = document.getElementById('appLayout');
    if (appLayout) appLayout.style.display = 'flex';

    const filialNome = window.currentUser.filiais ? window.currentUser.filiais.nome : 'Matriz';
    const loggedUserEl = document.getElementById('loggedUserName');
    if (loggedUserEl) {
        loggedUserEl.innerText = window.currentUser.username;
    }

    const roleSpan = document.getElementById('loggedUserRole');

    // Carrega permissões do banco (se online) ou do cache local (se offline)
    let permissoesDoBanco = {};
    if (navigator.onLine) {
        try {
            permissoesDoBanco = await db.getPermissoesDB();
            if (permissoesDoBanco && Object.keys(permissoesDoBanco).length > 0) {
                localStorage.setItem(KEY_CACHE_PERMISSOES_AUTH, JSON.stringify(permissoesDoBanco));
            }
        } catch (e) {
            console.warn('[Auth] Falha ao buscar permissões online:', e);
        }
    }
    if (!permissoesDoBanco || Object.keys(permissoesDoBanco).length === 0) {
        try {
            permissoesDoBanco = JSON.parse(localStorage.getItem(KEY_CACHE_PERMISSOES_AUTH) || '{}');
        } catch (e) {
            permissoesDoBanco = {};
        }
    }

    window.permissoesGlobais = { ...permissoesPadrao, ...permissoesDoBanco };

    // Verifica se é usuário Global (SuperAdmin / Admin / Corporativo)
    const isGlobalUser = (
        window.currentUser.role === 'SuperAdmin' ||
        window.currentUser.role === 'Admin' ||
        window.currentUser.filial_base_id === null ||
        window.currentUser.filial_id === null ||
        window.currentUser.is_global_session === true
    );

    // Extrai todas as filiais adicionais liberadas para este usuário
    const extrasBanco = window.extrairFiliaisExtrasPermissoes(
        window.permissoesGlobais,
        window.currentUser.id,
        window.currentUser.username
    );
    const extrasSessao = Array.isArray(window.currentUser.filiais_permitidas)
        ? window.currentUser.filiais_permitidas.map(v => parseInt(v, 10)).filter(n => !isNaN(n))
        : [];

    const filialBaseUsuario = (window.currentUser.filial_base_id !== undefined && window.currentUser.filial_base_id !== null)
        ? parseInt(window.currentUser.filial_base_id, 10)
        : (window.currentUser.filial_id !== null ? parseInt(window.currentUser.filial_id, 10) : null);

    const todasFiliaisPermitidasUsuario = [...new Set([
        ...(filialBaseUsuario !== null && !isNaN(filialBaseUsuario) ? [filialBaseUsuario] : []),
        ...extrasBanco,
        ...extrasSessao
    ])];

    // Atualiza na sessão para manter sincronizado
    window.currentUser.filiais_permitidas = todasFiliaisPermitidasUsuario;
    localStorage.setItem('ccol_user_session', JSON.stringify(window.currentUser));

    if (roleSpan) {
        if (isGlobalUser) {
            obterFiliaisComCache(false).then(filiais => {
                let options = `<option value="CENTRAL" ${window.currentUser.filial_id === null ? 'selected' : ''}>ADMINISTRADOR</option>`;
                filiais.forEach(f => {
                    options += `<option value="${f.id}" ${Number(window.currentUser.filial_id) === Number(f.id) ? 'selected' : ''}>${f.nome}</option>`;
                });

                roleSpan.innerHTML = `
                    <select class="dark-select" onchange="trocarFilialSuperAdmin(this.value)">
                        ${options}
                    </select>
                `;
            });
        } else if (todasFiliaisPermitidasUsuario.length > 1) {
            obterFiliaisComCache(true).then(filiais => {
                const filiaisLiberadas = (filiais || []).filter(f => todasFiliaisPermitidasUsuario.includes(Number(f.id)));
                let options = '';
                filiaisLiberadas.forEach(f => {
                    const isSelected = Number(window.currentUser.filial_id) === Number(f.id) ? 'selected' : '';
                    options += `<option value="${f.id}" ${isSelected}>${f.nome}</option>`;
                });

                roleSpan.innerHTML = `
                    <select class="dark-select" onchange="trocarFilialSuperAdmin(this.value)" title="Alternar entre suas filiais liberadas">
                        ${options}
                    </select>
                `;
            });
        } else {
            roleSpan.innerHTML = `<i class="fas fa-building" style="margin-right: 4px;"></i> ${filialNome}`;
        }
    }

    if (navigator.onLine) {
        try {
            const resp = await fetch('https://api.ipify.org?format=json');
            const data = await resp.json();
            if (typeof window.registrarLogAuditoria === 'function') {
                window.registrarLogAuditoria('Autenticação', 'Login de Acesso', 'Usuário iniciou uma nova sessão no aplicativo.', 'Info', null, null, null, null, data.ip);
            }
        } catch (e) {
            if (typeof window.registrarLogAuditoria === 'function') {
                window.registrarLogAuditoria('Autenticação', 'Login de Acesso', 'Usuário iniciou uma nova sessão no aplicativo (IP indisponível).', 'Info');
            }
        }
    }

    if (typeof initDashboard === 'function') { await initDashboard(); }
    if (typeof window.iniciarSistema === 'function') { window.iniciarSistema(); }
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

    const sessaoAutorizada = await validarSessaoNoServidor(false);
    if (!sessaoAutorizada) return;

    iniciarSistemaAutorizado();
});

// Revalida automaticamente assim que o celular voltar a ter internet (bloqueia na hora se o usuário foi desativado)
window.addEventListener('online', () => {
    validarSessaoNoServidor(true);
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
        validarSessaoNoServidor(true);
    }
});

const permissoesPadrao = {
    "Admin": ["os", "servicos", "almoxarifado_entregas"],
    "Gerente": ["os", "servicos", "almoxarifado_entregas"],
    "Controle de Manutencao": ["os", "servicos"],
    "Almoxarifado": ["os", "almoxarifado_entregas"],
    "Mecanico": ["servicos"]
};

window.getPermissoes = function() { return window.permissoesGlobais || permissoesPadrao; };