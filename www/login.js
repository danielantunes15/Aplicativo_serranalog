// ==================== login.js (APP MOBILE - ABERTURA INSTANTÂNEA OFFLINE) ====================

const KEY_CACHE_FILIAIS = 'ccol_filiais_cache_v1';

let usuarioTemporario = null;
let listaFiliais = [];
let tentativasFalhas = 0;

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
    optionGlobal.textContent = 'ADMINISTRADOR';
    optionGlobal.style.fontWeight = 'bold';
    optionGlobal.style.color = '#ffffff';
    select.appendChild(optionGlobal);

    // Mantém seleção atual ou restaura a última filial usada no aparelho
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

    // 1. Restaura filiais do cache local instantaneamente (0ms, funciona sem internet)
    try {
        const cached = JSON.parse(localStorage.getItem(KEY_CACHE_FILIAIS) || '[]');
        if (Array.isArray(cached) && cached.length > 0) {
            listaFiliais = cached;
            preencherSelectFiliais(listaFiliais);
        }
    } catch (_) {}

    // Se estiver sem internet e não tiver cache, libera ao menos a opção ADMINISTRADOR
    if (!navigator.onLine) {
        if (listaFiliais.length === 0) {
            preencherSelectFiliais([]);
        }
        return;
    }

    // 2. Atualiza do banco em segundo plano com timeout de 3.5s para nunca travar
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
            try {
                localStorage.setItem(KEY_CACHE_FILIAIS, JSON.stringify(listaFiliais));
            } catch (_) {}
            preencherSelectFiliais(listaFiliais);
        } else if (listaFiliais.length === 0) {
            preencherSelectFiliais([]);
        }
    } catch (e) {
        console.warn('[Login] Usando filiais em cache (sem resposta do servidor):', e.message);
        if (listaFiliais.length === 0) {
            select.innerHTML = '<option value="" disabled selected>Sem internet para carregar filiais</option>';
        }
    }
}

window.realizarLogin = async function(event) {
    if (event) event.preventDefault();
    const filialId = document.getElementById('loginFilial').value;
    const userStr = document.getElementById('loginUser').value.trim().toUpperCase();
    const passStr = document.getElementById('loginPass').value;
    const btn = document.getElementById('btnLogin');

    if (!filialId) { alertaLogin('Atenção', 'Por favor, selecione uma filial válida.', 'warning'); return; }
    if (!userStr || !passStr) { alertaLogin('Atenção', 'Preencha seu usuário e senha.', 'warning'); return; }

    if (!navigator.onLine) {
        alertaLogin('Sem Internet', 'Para fazer o primeiro login é necessário estar conectado à internet. Depois de logado, o app funciona offline.', 'info');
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
            console.warn("Login Auth falhou. Tentando validação legada para migração...");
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
                const { data: signUpData, error: signUpError } = await window.supabaseClient.auth.signUp({
                    email: emailFantasma,
                    password: passStr
                });
                if (signUpError) {
                    console.error("ERRO NO SUPABASE AUTH (signUp):", signUpError);
                } else if (signUpData && signUpData.user) {
                    authIdSeguro = signUpData.user.id;
                    await window.supabaseClient.from('usuarios')
                        .update({ auth_id: authIdSeguro })
                        .eq('id', dbUser.id);
                }
            }
        } else {
            authIdSeguro = authData.user.id;
            dbUser = await db.getUsuarioByUsername(userStr);

            if (dbUser && !dbUser.auth_id) {
                await window.supabaseClient.from('usuarios')
                    .update({ auth_id: authIdSeguro })
                    .eq('id', dbUser.id);
            }
        }

        if (dbUser) {
            tentativasFalhas = 0;
            const isGlobalAdmin = (dbUser.role === 'SuperAdmin' || dbUser.filial_id === null);
            const filialIdComparacao = (filialId === 'CENTRAL') ? null : parseInt(filialId, 10);

            let filiaisExtrasLiberadas = [];
            try {
                if (typeof db !== 'undefined' && typeof db.getPermissoesDB === 'function') {
                    const perms = await db.getPermissoesDB();
                    const rawById = perms ? perms[`filiais_user_${dbUser.id}`] : null;
                    const rawByName = perms ? perms[`filiais_username_${String(dbUser.username).trim().toUpperCase()}`] : null;
                    const rawList = rawById || rawByName || [];
                    if (Array.isArray(rawList)) {
                        filiaisExtrasLiberadas = rawList.map(v => parseInt(String(v).trim(), 10)).filter(n => !isNaN(n) && n > 0);
                    }
                }
            } catch (errPerm) {
                console.warn("Aviso ao checar filiais extras no login:", errPerm);
            }

            const temAcessoFilialSelecionada = (
                isGlobalAdmin ||
                Number(dbUser.filial_id) === Number(filialIdComparacao) ||
                (filialIdComparacao !== null && filiaisExtrasLiberadas.includes(Number(filialIdComparacao)))
            );

            if (!temAcessoFilialSelecionada) {
                alertaLogin('Acesso Negado', 'Seu usuário não tem permissão para a filial selecionada.', 'error');
                await window.supabaseClient.auth.signOut();
                btn.innerHTML = prevText;
                btn.disabled = false;
                return;
            }

            localStorage.setItem('ccol_ultima_filial', String(filialId));

            let nomeFilialFinal = "Base Geral";
            let filialIdFinal = filialIdComparacao;

            if (filialId === 'CENTRAL') {
                nomeFilialFinal = "ADMINISTRADOR";
            } else {
                const filialSelecionada = listaFiliais.find(f => Number(f.id) === Number(filialId));
                if (filialSelecionada) nomeFilialFinal = filialSelecionada.nome;
            }

            const todasFiliaisPermitidas = [...new Set([
                ...(dbUser.filial_id !== null ? [Number(dbUser.filial_id)] : []),
                ...filiaisExtrasLiberadas
            ])];

            const sessaoData = {
                id: dbUser.id,
                username: dbUser.username,
                role: dbUser.role || 'Operacional',
                cargo_id: dbUser.cargo_id || null,
                filial_id: filialIdFinal,
                filial_base_id: dbUser.filial_id,
                filiais_permitidas: todasFiliaisPermitidas,
                filiais: { nome: nomeFilialFinal },
                primeiro_acesso: dbUser.primeiro_acesso,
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
        } else {
            tentativasFalhas++;
            if (tentativasFalhas >= 2) gerarCaptcha();
            alertaLogin('Perfil não encontrado', 'Perfil não encontrado no banco de dados da operação.', 'error');
            btn.innerHTML = prevText;
            btn.disabled = false;
        }
    } catch (e) {
        console.error("Erro geral no login: ", e);
        alertaLogin('Erro de Conexão', 'Não foi possível conectar com o servidor. Verifique sua internet.', 'error');
        btn.innerHTML = prevText;
        btn.disabled = false;
    }
};

window.salvarNovaSenha = async function() {
    const p1 = document.getElementById('newPass1').value;
    const p2 = document.getElementById('newPass2').value;
    const btn = document.getElementById('btnSalvarSenha');

    if (p1.length < 5) { alertaLogin('Senha curta', 'A nova senha deve ter no mínimo 5 caracteres.', 'warning'); return; }
    if (p1 !== p2) { alertaLogin('Senhas diferentes', 'As senhas digitadas não coincidem.', 'warning'); return; }

    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Criando credencial segura...';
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
                console.error("Erro ao registrar no Supabase Auth:", signUpError);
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
                auth_id: authIdSeguro
            })
            .eq('id', usuarioTemporario.id);

        if (dbError) throw dbError;

        usuarioTemporario.primeiro_acesso = false;
        usuarioTemporario.auth_id = authIdSeguro;
        localStorage.setItem('ccol_user_session', JSON.stringify(usuarioTemporario));
        window.location.href = 'index.html';
    } catch (e) {
        console.error("Erro fatal ao salvar senha:", e);
        alertaLogin('Erro de Comunicação', 'Falha na comunicação com o servidor.', 'error');
        btn.innerHTML = 'Salvar e Acessar';
        btn.disabled = false;
    }
};