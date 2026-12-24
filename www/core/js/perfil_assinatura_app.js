// ==================== core/js/perfil_assinatura_app.js (PERFIL, RUBRICA TOUCH, PIN & SENHA MOBILE) ====================
(function () {
    let statusPerfilCache = null;
    let modoRubricaMobile = 'desenhar';
    let estiloCarimboMobile = 'elegante';
    let padStrokes = [];
    let desenhandoPad = false;
    let tracoAtual = [];

    function esc(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function notificar(msg, tipo = 'info') {
        if (typeof window.mostrarToast === 'function') window.mostrarToast(msg, tipo);
        else alert(msg);
    }

    async function sha256Texto(txt) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(txt || '')));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    function dataUrlParaBlob(dataUrl) {
        const partes = dataUrl.split(',');
        const mime = partes[0].match(/:(.*?);/)[1];
        const bin = atob(partes[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return new Blob([arr], { type: mime });
    }

    function gerarCarimboMobilePNG(nome, estilo) {
        const texto = String(nome || 'Assinatura').trim().toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
        const fontes = {
            elegante: 'italic 46px Georgia, "Times New Roman", serif',
            manuscrita: 'italic 600 42px "Segoe Script", cursive, serif',
            executiva: '700 40px "Inter", Arial, sans-serif'
        };
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 180;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let sz = 46;
        const build = s => (fontes[estilo] || fontes.elegante).replace(/\d+px/, `${s}px`);
        ctx.font = build(sz);
        while (ctx.measureText(texto).width > 580 && sz > 22) {
            sz -= 2;
            ctx.font = build(sz);
        }
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(texto, 320, 92);
        return canvas.toDataURL('image/png');
    }

    // ==================== PAD DE DESENHO TOUCH ====================
    function redesenharPadMobile() {
        const canvas = document.getElementById('appCanvasRubrica');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3.2;

        padStrokes.forEach(stroke => {
            if (stroke.length < 2) return;
            ctx.beginPath();
            ctx.moveTo(stroke[0].x, stroke[0].y);
            for (let i = 1; i < stroke.length; i++) ctx.lineTo(stroke[i].x, stroke[i].y);
            ctx.stroke();
        });
    }

    function inicializarPadMobile() {
        const canvas = document.getElementById('appCanvasRubrica');
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        canvas.width = Math.max(320, Math.round(rect.width * 2));
        canvas.height = Math.max(180, Math.round(rect.height * 2));
        padStrokes = [];
        redesenharPadMobile();

        const getPt = (e) => {
            const r = canvas.getBoundingClientRect();
            const touch = e.touches && e.touches[0] ? e.touches[0] : e;
            return {
                x: (touch.clientX - r.left) * (canvas.width / r.width),
                y: (touch.clientY - r.top) * (canvas.height / r.height)
            };
        };

        const start = (e) => {
            e.preventDefault();
            desenhandoPad = true;
            tracoAtual = [getPt(e)];
            padStrokes.push(tracoAtual);
        };
        const move = (e) => {
            if (!desenhandoPad) return;
            e.preventDefault();
            tracoAtual.push(getPt(e));
            redesenharPadMobile();
        };
        const end = () => { desenhandoPad = false; };

        canvas.onpointerdown = start;
        canvas.onpointermove = move;
        canvas.onpointerup = end;
        canvas.onpointercancel = end;
        canvas.ontouchstart = start;
        canvas.ontouchmove = move;
        canvas.ontouchend = end;
    }

    window.limparPadRubricaApp = function () {
        padStrokes = [];
        redesenharPadMobile();
    };

    window.desfazerPadRubricaApp = function () {
        padStrokes.pop();
        redesenharPadMobile();
    };

    window.alternarModoRubricaApp = function (modo) {
        modoRubricaMobile = modo;
        document.querySelectorAll('.app-rubrica-mode-btn').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-rub-mode') === modo);
        });
        const boxDes = document.getElementById('appBoxRubricaDesenhar');
        const boxCar = document.getElementById('appBoxRubricaCarimbo');
        if (boxDes) boxDes.style.display = modo === 'desenhar' ? 'block' : 'none';
        if (boxCar) boxCar.style.display = modo === 'carimbo' ? 'block' : 'none';
        if (modo === 'desenhar') setTimeout(inicializarPadMobile, 40);
        else atualizarPreviewCarimboMobile();
    };

    window.selecionarEstiloCarimboApp = function (estilo) {
        estiloCarimboMobile = estilo;
        atualizarPreviewCarimboMobile();
    };

    function atualizarPreviewCarimboMobile() {
        const img = document.getElementById('appPreviewCarimboImg');
        if (!img) return;
        const nome = (statusPerfilCache && statusPerfilCache.nome_completo) || (window.currentUser && (window.currentUser.nome_completo || window.currentUser.username)) || 'Assinatura';
        img.src = gerarCarimboMobilePNG(nome, estiloCarimboMobile);
    }

    // ==================== ABRIR PERFIL COMPLETO (3 ABAS) ====================
    window.abrirPerfilAssinaturaApp = async function (abaInicial = 'conta') {
        if (typeof window.appVibrate === 'function') window.appVibrate(15);
        const modal = document.getElementById('modalPerfilApp');
        if (!modal) return;

        const sessao = window.currentUser || {};
        const elAvatar = document.getElementById('perfilAppAvatarInitial');
        const elNome = document.getElementById('perfilAppNomeCompleto');
        const elUser = document.getElementById('perfilAppUser');
        const elRole = document.getElementById('perfilAppRole');
        const elVersao = document.getElementById('perfilAppVersao');
        const elPend = document.getElementById('perfilAppPendencias');

        if (elAvatar && typeof window.obterIniciaisUsuarioApp === 'function') elAvatar.textContent = window.obterIniciaisUsuarioApp(sessao);
        if (elNome) elNome.textContent = sessao.nome_completo || sessao.username || 'Usuário';
        if (elUser) elUser.textContent = `@${sessao.username || ''}`;
        if (elRole) elRole.textContent = sessao.cargo_nome || sessao.role || 'Operacional';

        if (typeof window.obterResumoFilasOfflineApp === 'function') {
            const r = await window.obterResumoFilasOfflineApp();
            if (elPend) {
                elPend.textContent = r.total > 0 ? `${r.total} pendente(s)` : 'Tudo sincronizado';
                elPend.style.color = r.total > 0 ? '#fbbf24' : '#34d399';
            }
        }

        if (elVersao) {
            try {
                const resp = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
                if (resp.ok) {
                    const j = await resp.json();
                    elVersao.textContent = 'v' + (j.version || '2.1.0');
                }
            } catch (_) {
                elVersao.textContent = 'v2.1.0';
            }
        }

        modal.style.display = 'flex';
        window.mudarAbaPerfilApp(abaInicial);

        // Carrega status real da assinatura digital (se online)
        if (navigator.onLine && window.supabaseClient && sessao.id) {
            try {
                const { data } = await window.supabaseClient.rpc('sgc_status_assinatura_usuario', {
                    p_usuario_id: Number(sessao.id),
                    p_filial_contexto: null
                });
                if (data && data.ok) {
                    statusPerfilCache = data;
                    window.currentUser.possui_pin_assinatura = !!data.possui_pin;
                    window.currentUser.assinatura_url = data.assinatura_url || null;
                    try { localStorage.setItem('ccol_user_session', JSON.stringify(window.currentUser)); } catch (_) {}
                    preencherStatusRubricaPinApp(data);
                }
            } catch (_) {}
        }
    };

    // Mantém compatibilidade com botões existentes que chamam abrirPainelPerfilApp()
    window.abrirPainelPerfilApp = () => window.abrirPerfilAssinaturaApp('conta');

    function preencherStatusRubricaPinApp(st) {
        const idOk = !!(st.cadastro_validado || (st.is_superadmin && st.cpf_valido));
        const elId = document.getElementById('perfilChipIdentidade');
        const elPin = document.getElementById('perfilChipPin');
        const elRub = document.getElementById('perfilChipRubrica');
        const boxAtual = document.getElementById('appRubricaSalvaPreview');
        const inpPinAtual = document.getElementById('appPinAtualWrap');
        const chkTermoWrap = document.getElementById('appTermoAssinWrap');

        if (elId) { elId.textContent = idOk ? 'Validada' : 'Pendente'; elId.style.color = idOk ? '#34d399' : '#fbbf24'; }
        if (elPin) { elPin.textContent = st.possui_pin ? 'Ativo' : 'Pendente'; elPin.style.color = st.possui_pin ? '#34d399' : '#f87171'; }
        if (elRub) { elRub.textContent = st.possui_rubrica ? 'Salva' : 'Nenhuma'; elRub.style.color = st.possui_rubrica ? '#34d399' : '#fbbf24'; }

        if (boxAtual) {
            boxAtual.innerHTML = st.assinatura_url
                ? `<div style="font-size:0.7rem; color:#94a3b8; margin-bottom:4px;">Rubrica atual salva:</div><div style="background:#fff; border-radius:8px; padding:6px; text-align:center;"><img src="${esc(st.assinatura_url)}" style="max-height:48px; max-width:100%; object-fit:contain;"></div>`
                : '';
        }
        if (inpPinAtual) inpPinAtual.style.display = st.possui_pin ? 'block' : 'none';
        if (chkTermoWrap) chkTermoWrap.style.display = st.termo_aceito ? 'none' : 'flex';
        atualizarPreviewCarimboMobile();
    }

    window.mudarAbaPerfilApp = function (aba) {
        document.querySelectorAll('.perfil-tab-btn').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-perfil-tab') === aba);
        });
        ['conta', 'rubrica', 'historico'].forEach(nome => {
            const pane = document.getElementById(`perfilPane-${nome}`);
            if (pane) pane.style.display = nome === aba ? 'block' : 'none';
        });

        if (aba === 'rubrica') {
            setTimeout(() => {
                if (modoRubricaMobile === 'desenhar') inicializarPadMobile();
                else atualizarPreviewCarimboMobile();
            }, 60);
        } else if (aba === 'historico') {
            carregarHistoricoAssinaturasApp();
        }
    };

    window.salvarRubricaPinApp = async function () {
        if (!navigator.onLine || !window.supabaseClient || !window.currentUser) {
            notificar('Conecte-se à internet para salvar sua Rubrica e PIN.', 'warning');
            return;
        }

        const pinAtual = (document.getElementById('appPinAtualInput')?.value || '').replace(/\D/g, '');
        const pinNovo = (document.getElementById('appPinNovoInput')?.value || '').replace(/\D/g, '');
        const pinConf = (document.getElementById('appPinConfInput')?.value || '').replace(/\D/g, '');
        const chkTermo = document.getElementById('appChkTermoLei');

        const jaTemPin = Boolean(statusPerfilCache && statusPerfilCache.possui_pin);
        const jaTemTermo = Boolean(statusPerfilCache && statusPerfilCache.termo_aceito);

        if (pinNovo) {
            if (pinNovo.length !== 6) { notificar('O PIN deve ter exatamente 6 números.', 'warning'); return; }
            if (pinNovo !== pinConf) { notificar('A confirmação do PIN não confere.', 'warning'); return; }
            if (jaTemPin && pinAtual.length !== 6) { notificar('Informe seu PIN atual (6 dígitos) para alterá-lo.', 'warning'); return; }
            if (!jaTemTermo && chkTermo && !chkTermo.checked) { notificar('Marque o Termo de Ciência (Lei nº 14.063/2020).', 'warning'); return; }
        }

        let rubricaDataUrl = null;
        if (modoRubricaMobile === 'desenhar' && padStrokes.length > 0) {
            const canvas = document.getElementById('appCanvasRubrica');
            if (canvas) rubricaDataUrl = canvas.toDataURL('image/png');
        } else if (modoRubricaMobile === 'carimbo') {
            const nome = (statusPerfilCache && statusPerfilCache.nome_completo) || window.currentUser.nome_completo || window.currentUser.username;
            rubricaDataUrl = gerarCarimboMobilePNG(nome, estiloCarimboMobile);
        }

        if (!pinNovo && !rubricaDataUrl) {
            notificar('Desenhe/gere uma rubrica ou informe um novo PIN para salvar.', 'warning');
            return;
        }

        const btn = document.getElementById('btnSalvarRubricaPinApp');
        if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...'; }

        try {
            let rubricaUrlFinal = null;
            if (rubricaDataUrl) {
                try {
                    const blob = dataUrlParaBlob(rubricaDataUrl);
                    const path = `perfis/user_${window.currentUser.id}_${Date.now()}.png`;
                    const { error: upErr } = await window.supabaseClient.storage.from('assinaturas').upload(path, blob, { contentType: 'image/png', upsert: true });
                    if (!upErr) {
                        const { data: pub } = window.supabaseClient.storage.from('assinaturas').getPublicUrl(path);
                        rubricaUrlFinal = pub && pub.publicUrl ? pub.publicUrl : rubricaDataUrl;
                    } else {
                        rubricaUrlFinal = rubricaDataUrl;
                    }
                } catch (_) {
                    rubricaUrlFinal = rubricaDataUrl;
                }
            }

            const { data, error } = await window.supabaseClient.rpc('sgc_salvar_perfil_assinatura', {
                p_usuario_id: Number(window.currentUser.id),
                p_pin_novo: pinNovo || null,
                p_pin_atual: pinAtual || null,
                p_assinatura_url: rubricaUrlFinal,
                p_aceitou_termo: !!(jaTemTermo || (chkTermo && chkTermo.checked)),
                p_termo_ip: null,
                p_termo_versao: 'v1.0'
            });
            if (error) throw error;
            if (!data || !data.ok) throw new Error((data && data.erro) || 'Falha ao salvar perfil.');

            notificar('Rubrica e PIN salvos com sucesso!', 'success');
            ['appPinAtualInput', 'appPinNovoInput', 'appPinConfInput'].forEach(id => {
                const el = document.getElementById(id); if (el) el.value = '';
            });
            await window.abrirPerfilAssinaturaApp('rubrica');
            if (typeof window.atualizarBadgePendenciasAssinaturaApp === 'function') {
                await window.atualizarBadgePendenciasAssinaturaApp();
            }
        } catch (err) {
            notificar('Erro ao salvar: ' + (err.message || err), 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-save"></i> Salvar Rubrica & PIN'; }
        }
    };

    async function carregarHistoricoAssinaturasApp() {
        const cont = document.getElementById('appListaHistoricoAssinaturas');
        if (!cont) return;
        if (!navigator.onLine || !window.supabaseClient || !window.currentUser) {
            cont.innerHTML = '<div style="text-align:center; padding:18px; color:#94a3b8; font-size:0.8rem;">Conecte-se à internet para consultar seu histórico de assinaturas.</div>';
            return;
        }

        cont.innerHTML = '<div style="text-align:center; padding:18px; color:#94a3b8; font-size:0.8rem;"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';
        try {
            const { data, error } = await window.supabaseClient
                .from('assinaturas_digitais')
                .select('codigo_verificacao, documento_tipo, documento_id, papel_assinante, assinado_em, revogada')
                .eq('usuario_id', Number(window.currentUser.id))
                .order('assinado_em', { ascending: false })
                .limit(25);
            if (error) throw error;
            if (!data || data.length === 0) {
                cont.innerHTML = '<div style="text-align:center; padding:20px; color:#94a3b8; font-size:0.8rem;">Você ainda não emitiu assinaturas digitais.</div>';
                return;
            }
            cont.innerHTML = data.map(a => `
                <div class="app-sig-hist-row">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                        <strong style="font-size:0.82rem; color:#f8fafc;">${esc(a.documento_tipo)} #${esc(a.documento_id)}</strong>
                        <span style="font-size:0.66rem; font-weight:800; padding:2px 7px; border-radius:999px; background:${a.revogada ? 'rgba(239,68,68,0.16); color:#f87171;' : 'rgba(16,185,129,0.15); color:#34d399;'}">${a.revogada ? 'Revogada' : 'Válida'}</span>
                    </div>
                    <div style="font-size:0.72rem; color:#94a3b8;">Papel: ${esc(a.papel_assinante)} • ${new Date(a.assinado_em).toLocaleString('pt-BR')}</div>
                    <div style="font-size:0.72rem; color:#38bdf8; font-family:monospace; font-weight:700;">Cód: ${esc(a.codigo_verificacao)}</div>
                </div>
            `).join('');
        } catch (err) {
            cont.innerHTML = `<div style="color:#f87171; font-size:0.8rem; text-align:center; padding:16px;">Erro: ${esc(err.message || err)}</div>`;
        }
    }

    window.trocarMinhaSenhaApp = async function () {
        if (!navigator.onLine || !window.supabaseClient || !window.currentUser) {
            notificar('Conecte-se à internet para alterar sua senha.', 'warning');
            return;
        }
        const atual = document.getElementById('appSenhaAtual')?.value || '';
        const nova = document.getElementById('appSenhaNova')?.value || '';
        const conf = document.getElementById('appSenhaConf')?.value || '';

        if (!atual) { notificar('Informe sua senha atual.', 'warning'); return; }
        if (nova.length < 8 || !/[a-zA-Z]/.test(nova) || !/[0-9]/.test(nova)) {
            notificar('A nova senha deve ter no mínimo 8 caracteres com letras e números.', 'warning');
            return;
        }
        if (nova !== conf) { notificar('A confirmação da nova senha não confere.', 'warning'); return; }

        try {
            const hashAtual = await sha256Texto(atual);
            const hashNova = await sha256Texto(nova);
            const { data, error } = await window.supabaseClient.rpc('sgc_trocar_minha_senha', {
                p_usuario_id: Number(window.currentUser.id),
                p_senha_atual_hash: hashAtual,
                p_senha_atual_raw: atual,
                p_senha_nova_hash: hashNova
            });
            if (error) throw error;
            if (!data || !data.ok) throw new Error((data && data.erro) || 'Senha atual incorreta.');

            try { await window.supabaseClient.auth.updateUser({ password: nova }); } catch (_) {}
            ['appSenhaAtual', 'appSenhaNova', 'appSenhaConf'].forEach(id => {
                const el = document.getElementById(id); if (el) el.value = '';
            });
            notificar('Senha alterada com sucesso!', 'success');
        } catch (err) {
            notificar('Erro ao trocar senha: ' + (err.message || err), 'error');
        }
    };
})();
