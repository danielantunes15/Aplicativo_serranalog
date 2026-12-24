// ==================== login.js (APP MOBILE v2.0 — SEGURANÇA SGC + CACHE OFFLINE) ====================

const KEY_CACHE_FILIAIS = 'ccol_filiais_cache_v1';

let usuarioTemporario = null;
let listaFiliais = [];
let tentativasFalhas = 0;

window.alternarVisibilidadeSenha = function (inputId, btnEl) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const revelar = inp.type === 'password';
    inp.type = revelar ? 'text' : 'password';
    const ic = btnEl ? btnEl.querySelector('i') : null;
    if (ic) ic.className = revelar ? 'fas fa-eye-slash' : 'fas fa-eye';
};

function alertaLogin(titulo, texto, icone = 'warning') {
    if (typeof Swal !== 'undefined') {
        return Swal.fire({
            title: titulo,
            text: texto,
            icon: icone,
            background: '#1e293b',
            color: '#fff',
            confirmButtonColor: '#10b981'
        });
    }
    alert(`${titulo}\n${texto}`);
}

async function hashPassword(password) {
    const msgBuffer = new TextEncoder().encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function gerarCaptcha() {
    const num1 = Math.floor(Math.random() * 10) + 1;
    const num2 = Math.floor(Math.random() * 10) + 1;
    const inputCaptcha = document.getElementById('loginCaptcha');
    if (!inputCaptcha) return;
    inputCaptcha.placeholder = `Segurança: Quanto é ${num1} + ${num2}?`;
    inputCaptcha.value = '';
    inputCaptcha.required = true;
    document.getElementById('captchaResult').value = num1 + num2;
    document.getElementById('captchaContainer').style.display = 'block';
}

function preencherSelectFiliais(filiais) {
    const select = document.getElementById('loginFilial');
    if (!select) return;

    const valorAtual = select.value;
    select.innerHTML = '<option value="" disabled selected>Selecione a Base/Filial...</option>';

    (filiais || []).forEach(filial => {
        const option = document.createElement('option');
        option.value = filial.id;
        option.textContent = filial.nome;
        select.appendChild(option);
    });

    const optionGlobal = document.createElement('option');
    optionGlobal.value = 'CENTRAL';
    optionGlobal.textContent = 'ADMINISTRADOR (TODAS AS BASES)';
    optionGlobal.style.fontWeight = 'bold';
    optionGlobal.style.color = '#ffffff';
    select.appendChild(optionGlobal);

    const ultimaFilial = valorAtual || localStorage.getItem('ccol_ultima_filial');
    if (ultimaFilial && Array.from(select.options).some(o => String(o.value) === String(ultimaFilial))) {
        select.value = ultimaFilial;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const sessaoSalva = localStorage.getItem('ccol_user_session');
    if (sessaoSalva) {
        window.location.href = 'index.html';
        return;
    }
    carregarFiliaisDoBanco();
});

async function carregarFiliaisDoBanco() {
    const select = document.getElementById('loginFilial');
    if (!select) return;

    try {
        const cached = JSON.parse(localStorage.getItem(KEY_CACHE_FILIAIS) || '[]');
        if (Array.isArray(cached) && cached.length > 0) {
            listaFiliais = cached;
            preencherSelectFiliais(listaFiliais);
        }
    } catch (_) {}

    if (!navigator.onLine) {
        if (listaFiliais.length === 0) preencherSelectFiliais([]);
        return;
    }

    try {
        const buscaRemota = (async () => {
            if (typeof db !== 'undefined' && typeof db.getFiliais === 'function') {
                return await db.getFiliais();
            } else if (window.supabaseClient) {
                const { data } = await window.supabaseClient
                    .from('filiais')
                    .select('*')
                    .eq('status', 'Ativa')
                    .order('nome', { ascending: true });
                return data || [];
            }
            return [];
        })();

        const filiaisRemotas = await Promise.race([
            buscaRemota,
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500))
        ]);

        if (Array.isArray(filiaisRemotas) && filiaisRemotas.length > 0) {
            listaFiliais = filiaisRemotas;
            try { localStorage.setItem(KEY_CACHE_FILIAIS, JSON.stringify(listaFiliais)); } catch (_) {}
            preencherSelectFiliais(listaFiliais);
        } else if (listaFiliais.length === 0) {
            preencherSelectFiliais([]);
        }
    } catch (e) {
        console.warn('[Login] Usando filiais em cache:', e.message);
        if (listaFiliais.length === 0) {
            select.innerHTML = '<option value="" disabled selected>Sem internet para carregar bases</option>';
        }
    }
}

async function resolverCargoRealLogin(dbUser) {
    let cargoNome = '';
    if (window.supabaseClient && dbUser && dbUser.id) {
        try {
            const { data } = await window.supabaseClient.rpc('sgc_cargo_exibicao_usuario', { p_usuario_id: Number(dbUser.id) });
            if (typeof data === 'string' && data.trim()) return data.trim();
        } catch (_) {}

        try {
            if (dbUser.cargo_id) {
                const { data: cRow } = await window.supabaseClient.from('cargos').select('nome').eq('id', dbUser.cargo_id).maybeSingle();
                if (cRow && cRow.nome) cargoNome = String(cRow.nome).trim();
            }
            if ((!cargoNome || ['SUPERADMIN', 'ADMIN'].includes(cargoNome.toUpperCase())) && dbUser.colaborador_id) {
                const { data: rhRow } = await window.supabaseClient.from('rh_colaboradores').select('funcao').eq('id', dbUser.colaborador_id).maybeSingle();
                if (rhRow && rhRow.funcao) cargoNome = String(rhRow.funcao).trim();
            }
        } catch (_) {}
    }
    return cargoNome || dbUser.role || 'Operacional';
}

window.realizarLogin = async function (event) {
    if (event) event.preventDefault();
    const filialId = document.getElementById('loginFilial').value;
    const userStr = document.getElementById('loginUser').value.trim().toUpperCase();
    const passStr = document.getElementById('loginPass').value;
    const btn = document.getElementById('btnLogin');

    if (!filialId) { alertaLogin('Atenção', 'Por favor, selecione uma base/filial.', 'warning'); return; }
    if (!userStr || !passStr) { alertaLogin('Atenção', 'Preencha seu usuário e senha.', 'warning'); return; }

    if (!navigator.onLine) {
        alertaLogin('Sem Internet', 'Para fazer login inicial é necessário estar conectado à internet. Depois de logado, o app funciona normalmente offline.', 'info');
        return;
    }

    if (tentativasFalhas >= 2) {
        const inputCaptcha = document.getElementById('loginCaptcha').value;
        const expected = document.getElementById('captchaResult').value;
        if (inputCaptcha !== expected) {
            alertaLogin('Verificação', 'Resposta de segurança incorreta. Tente novamente.', 'warning');
            gerarCaptcha();
            return;
        }
    }

    const prevText = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Autenticando...';
    btn.disabled = true;

    try {
        const emailFantasma = `${userStr.toLowerCase()}@serranalog.com`;
        let dbUser = null;
        let authIdSeguro = null;

        const { data: authData, error: authError } = await window.supabaseClient.auth.signInWithPassword({
            email: emailFantasma,
            password: passStr
        });

        if (authError) {
            const hashedPass = await hashPassword(passStr);
            dbUser = await db.getUsuarioByUsername(userStr);

            if (!dbUser || (dbUser.senha_hash !== hashedPass && dbUser.senha_hash !== passStr)) {
                tentativasFalhas++;
                if (tentativasFalhas >= 2) gerarCaptcha();
                alertaLogin('Acesso Negado', 'Usuário ou senha incorretos.', 'error');
                btn.innerHTML = prevText;
                btn.disabled = false;
                return;
            }

            if (!dbUser.auth_id && !dbUser.primeiro_acesso) {
                const { data: signUpData } = await window.supabaseClient.auth.signUp({
                    email: emailFantasma,
                    password: passStr
                });
                if (signUpData && signUpData.user) {
                    authIdSeguro = signUpData.user.id;
                    await window.supabaseClient.from('usuarios').update({ auth_id: authIdSeguro }).eq('id', dbUser.id);
                }
            }
        } else {
            authIdSeguro = authData.user.id;
            dbUser = await db.getUsuarioByUsername(userStr);
            if (dbUser && !dbUser.auth_id) {
                await window.supabaseClient.from('usuarios').update({ auth_id: authIdSeguro }).eq('id', dbUser.id);
            }
        }

        if (!dbUser) {
            tentativasFalhas++;
            if (tentativasFalhas >= 2) gerarCaptcha();
            alertaLogin('Perfil não encontrado', 'Usuário não encontrado na base operacional.', 'error');
            btn.innerHTML = prevText;
            btn.disabled = false;
            return;
        }

        const statusStr = String(dbUser.status || 'Ativo').trim().toLowerCase();
        if (statusStr === 'inativo' || statusStr === 'bloqueado') {
            await window.supabaseClient.auth.signOut().catch(() => {});
            alertaLogin('Conta Inativa', 'Este usuário encontra-se inativo ou bloqueado. Contate o administrador.', 'error');
            btn.innerHTML = prevText;
            btn.disabled = false;
            return;
        }

        tentativasFalhas = 0;
        const isGlobalAdmin = (dbUser.role === 'SuperAdmin' || dbUser.role === 'Admin' || dbUser.filial_id === null);
        const filialIdComparacao = (filialId === 'CENTRAL') ? null : parseInt(filialId, 10);

        let filiaisExtrasLiberadas = [];
        try {
            const extrasRel = typeof db.getFiliaisExtrasUsuario === 'function'
                ? await db.getFiliaisExtrasUsuario(dbUser.id)
                : null;
            if (Array.isArray(extrasRel) && extrasRel.length > 0) {
                filiaisExtrasLiberadas = extrasRel;
            } else if (typeof db.getPermissoesDB === 'function') {
                const perms = await db.getPermissoesDB();
                const rawList = (perms && (perms[`filiais_user_${dbUser.id}`] || perms[`filiais_username_${String(dbUser.username).trim().toUpperCase()}`])) || [];
                if (Array.isArray(rawList)) {
                    filiaisExtrasLiberadas = rawList.map(v => parseInt(String(v).trim(), 10)).filter(n => !isNaN(n) && n > 0);
                }
            }
        } catch (errPerm) {
            console.warn('Aviso ao checar filiais extras no login:', errPerm);
        }

        const temAcessoFilialSelecionada = (
            isGlobalAdmin ||
            Number(dbUser.filial_id) === Number(filialIdComparacao) ||
            (filialIdComparacao !== null && filiaisExtrasLiberadas.includes(Number(filialIdComparacao)))
        );

        if (!temAcessoFilialSelecionada) {
            alertaLogin('Acesso Negado', 'Seu usuário não tem permissão para a base/filial selecionada.', 'error');
            await window.supabaseClient.auth.signOut().catch(() => {});
            btn.innerHTML = prevText;
            btn.disabled = false;
            return;
        }

        localStorage.setItem('ccol_ultima_filial', String(filialId));

        let nomeFilialFinal = 'Base Geral';
        if (filialId === 'CENTRAL') {
            nomeFilialFinal = 'ADMINISTRADOR';
        } else {
            const fSel = listaFiliais.find(f => Number(f.id) === Number(filialId));
            if (fSel) nomeFilialFinal = fSel.nome;
        }

        const todasFiliaisPermitidas = [...new Set([
            ...(dbUser.filial_id !== null ? [Number(dbUser.filial_id)] : []),
            ...filiaisExtrasLiberadas
        ])];

        const cargoNomeResolvido = await resolverCargoRealLogin(dbUser);

        const sessaoData = {
            id: dbUser.id,
            username: dbUser.username,
            nome_completo: dbUser.nome_completo || dbUser.username,
            role: dbUser.role || 'Operacional',
            cargo_id: dbUser.cargo_id || null,
            cargo_nome: cargoNomeResolvido,
            colaborador_id: dbUser.colaborador_id ?? null,
            cadastro_validado: !!dbUser.cadastro_validado,
            possui_pin_assinatura: !!(dbUser.pin_assinatura_hash && String(dbUser.pin_assinatura_hash).trim() !== ''),
            filial_id: filialIdComparacao,
            filial_base_id: dbUser.filial_id,
            filiais_permitidas: todasFiliaisPermitidas,
            filiais: { nome: nomeFilialFinal },
            primeiro_acesso: !!dbUser.primeiro_acesso,
            auth_id: authIdSeguro || dbUser.auth_id
        };

        if (sessaoData.primeiro_acesso) {
            usuarioTemporario = sessaoData;
            document.getElementById('section-login').style.display = 'none';
            document.getElementById('section-primeiro-acesso').style.display = 'block';
            btn.innerHTML = prevText;
            btn.disabled = false;
        } else {
            localStorage.setItem('ccol_user_session', JSON.stringify(sessaoData));
            window.location.href = 'index.html';
        }
    } catch (e) {
        console.error('Erro geral no login:', e);
        alertaLogin('Erro de Conexão', 'Não foi possível conectar com o servidor. Verifique sua internet.', 'error');
        btn.innerHTML = prevText;
        btn.disabled = false;
    }
};

window.salvarNovaSenha = async function () {
    const p1 = document.getElementById('newPass1').value;
    const p2 = document.getElementById('newPass2').value;
    const btn = document.getElementById('btnSalvarSenha');

    if (p1.length < 8 || !/[a-zA-Z]/.test(p1) || !/[0-9]/.test(p1)) {
        alertaLogin('Senha fraca', 'A nova senha deve ter no mínimo 8 caracteres contendo letras e números.', 'warning');
        return;
    }
    if (p1 !== p2) {
        alertaLogin('Senhas diferentes', 'As senhas digitadas não coincidem.', 'warning');
        return;
    }

    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando credencial...';
    btn.disabled = true;

    try {
        const emailFantasma = `${usuarioTemporario.username.toLowerCase()}@serranalog.com`;
        let authIdSeguro = usuarioTemporario.auth_id;

        if (!authIdSeguro) {
            const { data: signUpData, error: signUpError } = await window.supabaseClient.auth.signUp({
                email: emailFantasma,
                password: p1
            });
            if (signUpError) {
                console.error('Erro ao registrar no Supabase Auth:', signUpError);
                alertaLogin('Erro de Segurança', 'Não foi possível gerar sua credencial. Contate o administrador.', 'error');
                btn.innerHTML = 'Salvar e Acessar';
                btn.disabled = false;
                return;
            }
            authIdSeguro = signUpData.user.id;
        } else {
            await window.supabaseClient.auth.updateUser({ password: p1 });
        }

        const hashedNewPass = await hashPassword(p1);
        const { error: dbError } = await window.supabaseClient.from('usuarios')
            .update({
                senha_hash: hashedNewPass,
                primeiro_acesso: false,
                auth_id: authIdSeguro,
                senha_alterada_em: new Date().toISOString()
            })
            .eq('id', usuarioTemporario.id);

        if (dbError) throw dbError;

        usuarioTemporario.primeiro_acesso = false;
        usuarioTemporario.auth_id = authIdSeguro;
        localStorage.setItem('ccol_user_session', JSON.stringify(usuarioTemporario));
        window.location.href = 'index.html';
    } catch (e) {
        console.error('Erro fatal ao salvar senha:', e);
        alertaLogin('Erro de Comunicação', 'Falha na comunicação com o servidor.', 'error');
        btn.innerHTML = 'Salvar e Acessar';
        btn.disabled = false;
    }
};
