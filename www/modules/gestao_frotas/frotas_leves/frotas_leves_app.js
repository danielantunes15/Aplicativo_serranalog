// ==================== www/modules/gestao_frotas/frotas_leves/frotas_leves_app.js ====================

(function () {
    const GRUPOS_CHECKLIST = [
        {
            titulo: "1. Níveis e Fluidos",
            icone: "fas fa-oil-can",
            itens: [
                "Óleo lubrificante do(s) Motor(es)",
                "Refrigerante do(s) Radiador(es)",
                "Fluido da Direção Hidráulica",
                "Fluido da Embreagem",
                "Fluido do Freio"
            ]
        },
        {
            titulo: "2. Mecânica, Vazamentos e Sistemas",
            icone: "fas fa-cogs",
            itens: [
                "Motor (Carter, Juntas, Componentes)",
                "Sistema(s) de refrigeração",
                "Sistema(s) de combustível",
                "Bomba(s) hidraulica(s)",
                "Sistema de transmissão",
                "Cubos de Rodas / Diferenciais",
                "Sistema hidráulico (Mangueiras, etc)",
                "Sistema Freio (Mangueiras, etc)",
                "Motor(es) (ruídos e vibrações)",
                "Caixa de marchas/Transmissão",
                "Embreagem (desgaste, etc)",
                "Direção (folgas, etc)",
                "Freio serviço / estacionamento",
                "Motor de partida (Arranque)",
                "Alternador e Correia acionamento",
                "Radiador e ventoinha (sujeira, etc)",
                "Suspensão",
                "Engate e troca de marcha"
            ]
        },
        {
            titulo: "3. Lataria, Cabine e Conforto",
            icone: "fas fa-car",
            itens: [
                "Pintura / Lataria / Assoalho/ Parachoque",
                "Adesivos / Rótulos / Placas",
                "Fechaduras/Maçanetas/Trincos/Botões",
                "Painel/Acabamento das Portas e acentos",
                "Vidros/Limpadores/Retrovisores/esguinch",
                "Ar condicionado e ventilação interna",
                "Limpeza e organização"
            ]
        },
        {
            titulo: "4. Elétrica, Iluminação e Painel",
            icone: "fas fa-bolt",
            itens: [
                "Lanternas dianteiras e traseiras",
                "Luzes internas e Instrumentos do Painel",
                "Tacógrafo/Conta giro/ Velocimetro",
                "Buzina(s) / Sirene e Luz de ré",
                "Bateria(s) (fixação, contatos, etc)",
                "Faróis / Iluminação geral"
            ]
        },
        {
            titulo: "5. Segurança, Rodagem e Documentação",
            icone: "fas fa-shield-alt",
            itens: [
                "Macaco / Triângulo / Chave Roda",
                "Extintor(es) de incêndio",
                "Pneus (desgaste, corte, calibração)",
                "Rodas, porcas (fixação, trincas, etc)",
                "Documento do veiculo"
            ]
        }
    ];

    const IDB_NAME = 'serranalog_app_frotas_leves_db';
    const IDB_STORE = 'fila_offline';
    const CACHE_VEICULOS_KEY = 'fl_app_cache_veiculos_v1';
    const CACHE_COLABS_KEY = 'fl_app_cache_colabs_v1';

    let veiculosCache = [];
    let movimentacoesAbertas = [];
    let colaboradoresCache = [];
    let estadoItens = {};
    let assinando = false;
    let assinaturaTemTraco = false;
    let sincronizando = false;

    // ==================== UTILITÁRIOS ====================
    function getSupa() {
        if (window.supabaseClient && typeof window.supabaseClient.from === 'function') return window.supabaseClient;
        if (window._supabase && typeof window._supabase.from === 'function') return window._supabase;
        if (typeof supabase !== 'undefined' && supabase && typeof supabase.from === 'function') return supabase;
        if (typeof db !== 'undefined' && db) {
            if (db.supabase && typeof db.supabase.from === 'function') return db.supabase;
            if (db.client && typeof db.client.from === 'function') return db.client;
        }
        return null;
    }

    function getUser() {
        return window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
    }

    function getFilialId() {
        const u = getUser();
        return u && u.filial_id ? u.filial_id : null;
    }

    function getUsuarioNome() {
        const u = getUser();
        return u ? (u.nome || u.username || 'Motorista') : 'Motorista';
    }

    function toast(msg, tipo = 'success') {
        if (typeof window.mostrarToast === 'function') window.mostrarToast(msg, tipo);
        else if (typeof Swal !== 'undefined') Swal.fire({ icon: tipo === 'error' ? 'error' : (tipo === 'info' ? 'info' : 'success'), title: msg, toast: true, position: 'top-end', showConfirmButton: false, timer: 3000, background: '#1e293b', color: '#f8fafc' });
        else alert(msg);
    }

    function esc(str) {
        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function fmtDataHora(iso) {
        if (!iso) return '-';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '-';
        return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    }

    function agoraLocalInput() {
        const d = new Date();
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function tempoEmUso(iso) {
        if (!iso) return '-';
        const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
        const d = Math.floor(diffMin / 1440);
        const h = Math.floor((diffMin % 1440) / 60);
        const m = diffMin % 60;
        if (d > 0) return `${d}d ${h}h`;
        if (h > 0) return `${h}h ${m}min`;
        return `${m}min`;
    }

    // ==================== INDEXEDDB (OFFLINE) ====================
    function abrirIDB() {
        return new Promise((resolve, reject) => {
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = (e) => {
                const database = e.target.result;
                if (!database.objectStoreNames.contains(IDB_STORE)) {
                    database.createObjectStore(IDB_STORE, { keyPath: 'local_id' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    async function salvarFilaOffline(item) {
        const database = await abrirIDB();
        return new Promise((resolve, reject) => {
            const tx = database.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(item);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    }

    async function listarFilaOffline() {
        try {
            const database = await abrirIDB();
            return new Promise((resolve, reject) => {
                const tx = database.transaction(IDB_STORE, 'readonly');
                const req = tx.objectStore(IDB_STORE).getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => reject(req.error);
            });
        } catch {
            return [];
        }
    }

    async function removerFilaOffline(localId) {
        const database = await abrirIDB();
        return new Promise((resolve, reject) => {
            const tx = database.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).delete(localId);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    }

    // ==================== COMPRESSÃO E UPLOAD ====================
    function comprimirImagem(file, maxW = 1024, qualidade = 0.72) {
        if (typeof window.comprimirImagemMobile === 'function') {
            return window.comprimirImagemMobile(file, { maxW, maxH: maxW, qualidade });
        }
        return new Promise((resolve, reject) => {
            const img = new Image();
            const url = URL.createObjectURL(file);
            img.onload = () => {
                URL.revokeObjectURL(url);
                let w = img.width, h = img.height;
                if (w > maxW) {
                    h = Math.round((h * maxW) / w);
                    w = maxW;
                }
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Falha ao comprimir')), 'image/jpeg', qualidade);
            };
            img.onerror = () => reject(new Error('Imagem inválida'));
            img.src = url;
        });
    }

    async function uploadStorage(blob, pasta, nomeBase) {
        const supa = getSupa();
        if (!supa) throw new Error('Supabase indisponível');
        const caminho = `${pasta}/${Date.now()}_${nomeBase}`;
        const { error } = await supa.storage
            .from('frotas-leves-evidencias')
            .upload(caminho, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
        if (error) throw error;
        const { data } = supa.storage.from('frotas-leves-evidencias').getPublicUrl(caminho);
        return data?.publicUrl || null;
    }

    async function processarItemOffline(item) {
        const supa = getSupa();
        if (!supa) throw new Error('Sem conexão');

        if (item.tipo === 'CHECKLIST_SAIDA') {
            const urlsEv = [null, null, null];
            for (let i = 0; i < 3; i++) {
                if (item.evidencias_blobs?.[i]) {
                    urlsEv[i] = await uploadStorage(item.evidencias_blobs[i], `evidencias/${item.checklist_payload.placa}`, `ev0${i + 1}.jpg`);
                }
            }
            const assUrl = item.assinatura_blob
                ? await uploadStorage(item.assinatura_blob, `assinaturas/${item.checklist_payload.placa}`, 'assinatura.png')
                : null;

            const { error: errChk } = await supa.from('frotas_leves_checklists').insert([{
                ...item.checklist_payload,
                evidencia_01: urlsEv[0],
                evidencia_02: urlsEv[1],
                evidencia_03: urlsEv[2],
                assinatura_url: assUrl
            }]);
            if (errChk) throw errChk;

            if (item.mov_payload) {
                const { error: errMov } = await supa.from('frotas_leves_movimentacoes').insert([item.mov_payload]);
                if (errMov) throw errMov;
            }
            if (item.cfg_payload) {
                const { error: errCfg } = await supa.from('frotas_leves_config').upsert([item.cfg_payload], { onConflict: 'frota_documento_id' });
                if (errCfg) throw errCfg;
            }
        } else if (item.tipo === 'FINALIZAR_USO') {
            const { error: errMov } = await supa
                .from('frotas_leves_movimentacoes')
                .update(item.mov_update)
                .eq('id', item.mov_id);
            if (errMov) throw errMov;

            if (item.cfg_payload) {
                const { error: errCfg } = await supa.from('frotas_leves_config').upsert([item.cfg_payload], { onConflict: 'frota_documento_id' });
                if (errCfg) throw errCfg;
            }
        }
    }

    window.sincronizarTudoOfflineFLApp = async function (silencioso = false) {
        if (sincronizando || !navigator.onLine) return;
        const fila = await listarFilaOffline();
        atualizarBannerOffline(fila.length);
        if (fila.length === 0) {
            if (!silencioso) toast('Tudo sincronizado!', 'info');
            return;
        }

        sincronizando = true;
        let ok = 0;
        try {
            for (const item of fila) {
                try {
                    await processarItemOffline(item);
                    await removerFilaOffline(item.local_id);
                    ok++;
                } catch (e) {
                    console.warn('[FL App Sync] Falha item:', e);
                }
            }
            const rest = await listarFilaOffline();
            atualizarBannerOffline(rest.length);
            if (ok > 0) {
                toast(`${ok} registro(s) offline enviado(s)!`);
                await window.initFrotaLevesApp();
            } else if (!silencioso) {
                toast('Não foi possível enviar agora. Tente novamente com sinal.', 'error');
            }
        } finally {
            sincronizando = false;
        }
    };

    function atualizarBannerOffline(qtd) {
        const btn = document.getElementById('flAppBtnSyncOffline');
        const cnt = document.getElementById('flAppOfflineCount');
        if (!btn || !cnt) return;
        cnt.textContent = qtd;
        btn.classList.toggle('hidden', qtd === 0);
    }

    function atualizarStatusRede() {
        const el = document.getElementById('flAppStatusRede');
        if (!el) return;
        el.innerHTML = navigator.onLine
            ? '<i class="fas fa-wifi mr-1"></i>Online'
            : '<i class="fas fa-plane mr-1 text-amber-400"></i><span class="text-amber-400">Offline (salva no celular)</span>';
    }

    window.addEventListener('online', () => {
        atualizarStatusRede();
        window.sincronizarTudoOfflineFLApp(true);
    });
    window.addEventListener('offline', atualizarStatusRede);

    // ==================== INICIALIZAÇÃO DO MÓDULO NO APP ====================
    window.initFrotaLevesApp = async function () {
        document.getElementById('flAppTelaForm')?.classList.add('hidden');
        document.getElementById('flAppTelaHome')?.classList.remove('hidden');
        atualizarStatusRede();

        const supa = getSupa();
        const filialId = getFilialId();

        // Carrega cache local imediatamente (para abrir rápido mesmo offline)
        try {
            veiculosCache = JSON.parse(localStorage.getItem(CACHE_VEICULOS_KEY) || '[]');
            colaboradoresCache = JSON.parse(localStorage.getItem(CACHE_COLABS_KEY) || '[]');
        } catch {}

        if (navigator.onLine && supa) {
            // 1. Veículos Leves de frotas_documentos + configs
            try {
                let docs = [];
                if (typeof db !== 'undefined' && typeof db.getFrotasDocumentos === 'function') {
                    docs = (await db.getFrotasDocumentos()) || [];
                } else {
                    let q = supa.from('frotas_documentos').select('*');
                    if (filialId) q = q.eq('filial_id', filialId);
                    const { data } = await q;
                    docs = data || [];
                }

                const leves = docs.filter(v => {
                    if (v.ativo === false) return false;
                    const cat = String(v.tipo_veiculo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
                    return cat.includes('LEVE');
                });

                const mapaCfg = new Map();
                let qCfg = supa.from('frotas_leves_config').select('*');
                if (filialId) qCfg = qCfg.eq('filial_id', filialId);
                const { data: cfgs } = await qCfg;
                (cfgs || []).forEach(c => mapaCfg.set(String(c.frota_documento_id), c));

                veiculosCache = leves.map(doc => {
                    const docId = String(doc.id || doc.placa);
                    const cfg = mapaCfg.get(docId) || {};
                    return {
                        doc_id: docId,
                        filial_id: doc.filial_id || null,
                        placa: (doc.placa || '').toUpperCase(),
                        modelo: doc.marca_modelo || 'Frota Leve',
                        regime_uso: cfg.regime_uso || 'COMPARTILHADO',
                        motorista_fixo: cfg.motorista_fixo || '',
                        setor_responsavel: cfg.setor_responsavel || '',
                        km_atual: Number(cfg.km_atual || 0)
                    };
                }).sort((a, b) => a.placa.localeCompare(b.placa));

                localStorage.setItem(CACHE_VEICULOS_KEY, JSON.stringify(veiculosCache));
            } catch (e) {
                console.warn('[FL App] Erro ao carregar veículos:', e);
            }

            // 2. Colaboradores ativos do RH
            try {
                let colabs = [];
                if (typeof db !== 'undefined' && typeof db.getColaboradores === 'function') {
                    colabs = (await db.getColaboradores()) || [];
                } else {
                    let q = supa.from('colaboradores').select('nome, funcao, status, filial_id');
                    if (filialId) q = q.eq('filial_id', filialId);
                    const { data } = await q;
                    colabs = data || [];
                }
                colaboradoresCache = colabs
                    .filter(c => c && c.nome && !['inativo', 'desligado', 'demitido'].includes(String(c.status || 'ativo').toLowerCase()))
                    .map(c => ({ nome: String(c.nome).trim(), funcao: c.funcao || '' }))
                    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
                localStorage.setItem(CACHE_COLABS_KEY, JSON.stringify(colaboradoresCache));
            } catch (e) {
                console.warn('[FL App] Erro ao carregar colaboradores:', e);
            }

            // 3. Movimentações em aberto (para o motorista poder finalizar quando parar o carro)
            try {
                let qMov = supa.from('frotas_leves_movimentacoes').select('*').eq('status', 'EM_ABERTO').order('data_saida', { ascending: false });
                if (filialId) qMov = qMov.eq('filial_id', filialId);
                const { data: movs } = await qMov;
                movimentacoesAbertas = movs || [];
            } catch (e) {
                console.warn('[FL App] Erro ao carregar movimentações:', e);
            }
        }

        const fila = await listarFilaOffline();
        atualizarBannerOffline(fila.length);
        renderizarEmUsoApp();

        if (navigator.onLine && fila.length > 0) {
            window.sincronizarTudoOfflineFLApp(true);
        }
    };

    function renderizarEmUsoApp() {
        const container = document.getElementById('flAppListaEmUso');
        const countEl = document.getElementById('flAppCountEmUso');
        if (!container) return;

        if (countEl) countEl.textContent = movimentacoesAbertas.length;

        if (movimentacoesAbertas.length === 0) {
            container.innerHTML = `
                <div class="bg-slate-800/60 border border-slate-700/70 rounded-2xl p-6 text-center text-slate-400">
                    <i class="fas fa-check-circle text-2xl text-emerald-500/60 mb-2"></i>
                    <p class="text-sm font-semibold text-slate-300">Nenhum veículo em circulação em aberto.</p>
                    <p class="text-xs mt-1">Toque em "Novo Checklist" acima para iniciar o uso de um veículo.</p>
                </div>`;
            return;
        }

        container.innerHTML = movimentacoesAbertas.map(m => `
            <div class="bg-slate-800/90 border border-slate-700 rounded-2xl p-4 space-y-3">
                <div class="flex items-start justify-between gap-2">
                    <div>
                        <div class="text-base font-extrabold text-white">${esc(m.placa)}</div>
                        <div class="text-xs text-slate-400">${esc(m.modelo)}</div>
                    </div>
                    <span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                        <i class="far fa-clock mr-1"></i>${tempoEmUso(m.data_saida)}
                    </span>
                </div>
                <div class="text-xs space-y-1 border-t border-slate-700/70 pt-2">
                    <div class="flex justify-between"><span class="text-slate-400">Condutor:</span><strong class="text-white">${esc(m.condutor_atual)}</strong></div>
                    <div class="flex justify-between"><span class="text-slate-400">Destino:</span><span class="text-slate-200">${esc(m.destino)}</span></div>
                    <div class="flex justify-between"><span class="text-slate-400">Início / KM:</span><span class="text-slate-300">${fmtDataHora(m.data_saida)} • ${Number(m.km_saida || 0).toLocaleString('pt-BR')} km</span></div>
                </div>
                <button type="button" onclick="abrirModalFinalizarFLApp('${m.id}')" class="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer">
                    <i class="fas fa-flag-checkered"></i> Finalizar Uso (Registrar Parada)
                </button>
            </div>
        `).join('');
    }

    // ==================== FINALIZAR UTILIZAÇÃO (HORÁRIO FIM) ====================
    window.abrirModalFinalizarFLApp = function (movId) {
        const mov = movimentacoesAbertas.find(m => String(m.id) === String(movId));
        if (!mov) return;

        document.getElementById('flAppFinMovId').value = mov.id;
        document.getElementById('flAppFinDocId').value = mov.frota_documento_id;
        document.getElementById('flAppFinPlaca').value = mov.placa;
        document.getElementById('flAppFinFilialId').value = mov.filial_id || '';
        document.getElementById('flAppFinKmSaida').value = mov.km_saida || 0;
        document.getElementById('flAppFinDataSaida').value = mov.data_saida || '';

        document.getElementById('flAppFinResumoPlaca').textContent = `${mov.placa} — ${mov.modelo || ''}`;
        document.getElementById('flAppFinResumoCondutor').textContent = `Condutor: ${mov.condutor_atual} • Destino: ${mov.destino}`;
        document.getElementById('flAppFinResumoSaida').textContent = `Início: ${fmtDataHora(mov.data_saida)} • KM Inicial: ${Number(mov.km_saida || 0).toLocaleString('pt-BR')} km`;

        document.getElementById('flAppFinHoraFim').value = agoraLocalInput();
        document.getElementById('flAppFinKmFinal').value = mov.km_saida || '';
        document.getElementById('flAppFinObs').value = '';

        document.getElementById('modalFlAppFinalizar').classList.remove('hidden');
    };

    window.fecharModalFinalizarFLApp = function () {
        document.getElementById('modalFlAppFinalizar')?.classList.add('hidden');
    };

    window.confirmarFinalizacaoFLApp = async function () {
        const movId = document.getElementById('flAppFinMovId').value;
        const docId = document.getElementById('flAppFinDocId').value;
        const placa = document.getElementById('flAppFinPlaca').value;
        const filialRaw = document.getElementById('flAppFinFilialId').value;
        const kmSaida = parseFloat(document.getElementById('flAppFinKmSaida').value || 0);
        const dataSaidaVal = document.getElementById('flAppFinDataSaida').value;
        const horaFimVal = document.getElementById('flAppFinHoraFim').value;
        const kmFinal = parseFloat(document.getElementById('flAppFinKmFinal').value);
        const combustivel = document.getElementById('flAppFinCombustivel').value;
        const obs = document.getElementById('flAppFinObs').value.trim();

        if (!horaFimVal) return toast('Informe o Horário Fim.', 'error');
        const dtFim = new Date(horaFimVal);
        if (dataSaidaVal && dtFim < new Date(dataSaidaVal)) {
            return toast('O Horário Fim não pode ser anterior ao horário de início.', 'error');
        }
        if (isNaN(kmFinal) || kmFinal < kmSaida) {
            return toast('O KM Final deve ser maior ou igual ao KM Inicial.', 'error');
        }

        const kmRodado = Number((kmFinal - kmSaida).toFixed(1));
        const veic = veiculosCache.find(v => v.doc_id === String(docId));
        const statusPos = (veic && veic.regime_uso === 'FIXO') ? 'EM_USO_FIXO' : 'DISPONIVEL';

        const registro = {
            local_id: `fim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            tipo: 'FINALIZAR_USO',
            mov_id: movId,
            mov_update: {
                km_retorno: kmFinal,
                km_rodado: kmRodado,
                combustivel_retorno: combustivel,
                data_retorno: dtFim.toISOString(),
                porteiro_retorno: getUsuarioNome(),
                obs_retorno: obs || null,
                status: 'CONCLUIDO'
            },
            cfg_payload: {
                frota_documento_id: docId,
                filial_id: filialRaw ? parseInt(filialRaw, 10) : getFilialId(),
                placa,
                regime_uso: veic ? veic.regime_uso : 'COMPARTILHADO',
                motorista_fixo: veic ? (veic.motorista_fixo || null) : null,
                setor_responsavel: veic ? (veic.setor_responsavel || null) : null,
                km_atual: kmFinal,
                status: statusPos,
                atualizado_em: new Date().toISOString()
            }
        };

        const btn = document.getElementById('flAppBtnConfirmarFim');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Salvando...';

        try {
            if (navigator.onLine) {
                try {
                    await processarItemOffline(registro);
                    fecharModalFinalizarFLApp();
                    toast(`Utilização finalizada! Rodado: ${kmRodado} km.`);
                    await window.initFrotaLevesApp();
                    return;
                } catch (eOnline) {
                    console.warn('[FL App] Falha online ao finalizar, salvando offline:', eOnline);
                }
            }

            await salvarFilaOffline(registro);
            movimentacoesAbertas = movimentacoesAbertas.filter(m => String(m.id) !== String(movId));
            fecharModalFinalizarFLApp();
            renderizarEmUsoApp();
            const fila = await listarFilaOffline();
            atualizarBannerOffline(fila.length);
            toast('Sem internet: Parada salva offline! Será enviada ao conectar.', 'info');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check mr-1"></i> Confirmar Parada';
        }
    };

    // ==================== FORMULÁRIO DE CHECKLIST (41 ITENS) ====================
    window.abrirFormChecklistFLApp = function () {
        if (veiculosCache.length === 0) {
            return toast('Nenhum veículo leve carregado. Conecte-se uma vez para baixar a lista.', 'error');
        }

        const formDiv = document.getElementById('flAppTelaForm');
        formDiv.innerHTML = `
        <div class="space-y-4">
            <div class="flex items-center justify-between bg-slate-800/90 border border-slate-700 rounded-2xl p-3.5">
                <button type="button" onclick="voltarHomeFLApp()" class="px-3.5 py-2 rounded-xl bg-slate-700 text-white text-sm font-bold flex items-center gap-2 cursor-pointer">
                    <i class="fas fa-arrow-left"></i> Voltar
                </button>
                <span class="text-sm font-extrabold text-white">Checklist de Veículo</span>
                <span class="w-10"></span>
            </div>

            <div class="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3">
                <div>
                    <label class="block text-xs font-bold uppercase text-slate-400 mb-1">Veículo *</label>
                    <select id="flAppChkVeic" onchange="aoTrocarVeicFLApp()" class="w-full px-3 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-base font-bold"></select>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-bold uppercase text-slate-400 mb-1">Horário Início *</label>
                        <input type="datetime-local" id="flAppChkInicio" class="w-full px-2.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-semibold">
                    </div>
                    <div>
                        <label class="block text-xs font-bold uppercase text-slate-400 mb-1">KM Inicial *</label>
                        <input type="number" inputmode="decimal" step="0.1" id="flAppChkKm" placeholder="0" class="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-base font-bold">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-bold uppercase text-slate-400 mb-1">Destino *</label>
                        <input type="text" id="flAppChkDestino" placeholder="Ex: Fazenda, Base..." class="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm">
                    </div>
                    <div>
                        <label class="block text-xs font-bold uppercase text-slate-400 mb-1">Combustível</label>
                        <select id="flAppChkComb" class="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm">
                            <option value="Cheio">Cheio (4/4)</option>
                            <option value="3/4">3/4</option>
                            <option value="Meio Tanque">Meio Tanque</option>
                            <option value="1/4">1/4</option>
                            <option value="Reserva">Reserva</option>
                        </select>
                    </div>
                </div>
            </div>

            <div class="flex justify-between bg-slate-800/60 px-4 py-2.5 rounded-xl border border-slate-700 text-xs font-bold">
                <span class="text-emerald-400">CONFORME: <strong id="flAppCntOk">41</strong></span>
                <span class="text-rose-400">N/C: <strong id="flAppCntNok">0</strong></span>
                <span class="text-slate-400">N/A: <strong id="flAppCntNa">0</strong></span>
            </div>

            <div id="flAppChkGrupos" class="space-y-3"></div>

            <div class="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-2">
                <label class="block text-xs font-bold uppercase text-slate-400">Observações</label>
                <textarea id="flAppChkObs" rows="3" placeholder="Descreva avarias ou pendências..." class="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm"></textarea>
            </div>

            <div class="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-2.5">
                <label class="block text-xs font-bold uppercase text-slate-400"><i class="fas fa-camera text-sky-400 mr-1"></i> Evidências (Fotos)</label>
                <div class="grid grid-cols-3 gap-2">
                    ${[1, 2, 3].map(n => `
                        <label class="relative flex flex-col items-center justify-center h-28 rounded-xl bg-slate-900 border border-dashed border-slate-600 cursor-pointer overflow-hidden">
                            <img id="flAppPrev0${n}" class="hidden w-full h-full object-cover" />
                            <div id="flAppPh0${n}" class="text-center p-1">
                                <i class="fas fa-camera text-xl text-slate-400"></i>
                                <span class="block text-[11px] text-slate-400 mt-1">Foto 0${n}</span>
                            </div>
                            <input type="file" id="flAppEv0${n}" accept="image/*" capture="environment" onchange="previewFotoFLApp(${n})" class="hidden">
                        </label>
                    `).join('')}
                </div>
            </div>

            <div class="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-2 relative">
                <label class="block text-xs font-bold uppercase text-slate-400">Motorista (Lista do RH) *</label>
                <input type="text" id="flAppChkMot" autocomplete="off" onfocus="filtrarMotFLApp()" oninput="filtrarMotFLApp()" placeholder="Pesquisar seu nome..." class="w-full px-3.5 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm font-semibold">
                <div id="flAppDdMot" class="hidden max-h-48 overflow-y-auto bg-slate-950 border border-slate-700 rounded-xl divide-y divide-slate-800"></div>
            </div>

            <div class="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-2">
                <div class="flex items-center justify-between">
                    <label class="block text-xs font-bold uppercase text-slate-400"><i class="fas fa-map-marker-alt text-emerald-400 mr-1"></i> Localização Atual</label>
                    <button type="button" onclick="capturarGpsFLApp(false)" class="px-2.5 py-1 rounded-lg bg-emerald-600/20 text-emerald-300 text-xs font-bold cursor-pointer">Atualizar GPS</button>
                </div>
                <input type="text" id="flAppChkLoc" placeholder="Capturando GPS..." class="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm">
            </div>

            <div class="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-2">
                <div class="flex items-center justify-between">
                    <label class="text-xs font-bold uppercase text-slate-400"><i class="fas fa-signature text-emerald-400 mr-1"></i> Assinatura *</label>
                    <button type="button" onclick="limparAssFLApp()" class="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-400 text-xs font-bold cursor-pointer">Limpar</button>
                </div>
                <canvas id="flAppCanvasAss" width="760" height="180" class="w-full h-36 bg-white rounded-xl touch-none"></canvas>
            </div>

            <button type="button" id="flAppBtnSalvarChk" onclick="salvarChecklistFLApp()" class="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-base font-extrabold shadow-lg cursor-pointer">
                <i class="fas fa-save mr-1.5"></i> Salvar Checklist e Iniciar Uso
            </button>
        </div>`;

        const sel = document.getElementById('flAppChkVeic');
        sel.innerHTML = `<option value="">Selecione o veículo...</option>` + veiculosCache.map(v =>
            `<option value="${v.doc_id}">${esc(v.placa)} — ${esc(v.modelo)}</option>`
        ).join('');

        document.getElementById('flAppChkInicio').value = agoraLocalInput();

        estadoItens = {};
        GRUPOS_CHECKLIST.forEach(g => g.itens.forEach(i => { estadoItens[i] = 'CONFORME'; }));
        renderizarGruposApp();
        initCanvasApp();
        capturarGpsFLApp(true);

        document.getElementById('flAppTelaHome').classList.add('hidden');
        formDiv.classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.voltarHomeFLApp = function () {
        document.getElementById('flAppTelaForm')?.classList.add('hidden');
        document.getElementById('flAppTelaHome')?.classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.aoTrocarVeicFLApp = function () {
        const docId = document.getElementById('flAppChkVeic').value;
        const v = veiculosCache.find(x => x.doc_id === String(docId));
        if (!v) return;
        document.getElementById('flAppChkKm').value = v.km_atual || 0;
        if (v.motorista_fixo && !document.getElementById('flAppChkMot').value) {
            document.getElementById('flAppChkMot').value = v.motorista_fixo;
        }
    };

    function renderizarGruposApp() {
        const cont = document.getElementById('flAppChkGrupos');
        if (!cont) return;
        cont.innerHTML = GRUPOS_CHECKLIST.map(g => `
            <div class="bg-slate-800/80 border border-slate-700 rounded-2xl overflow-hidden">
                <div class="px-4 py-2.5 bg-slate-800 border-b border-slate-700 text-xs font-bold uppercase text-emerald-400">
                    <i class="${g.icone} mr-1.5"></i>${g.titulo}
                </div>
                <div class="divide-y divide-slate-700/50">
                    ${g.itens.map(item => {
                        const val = estadoItens[item] || 'CONFORME';
                        const itemEsc = item.replace(/'/g, "\\'");
                        return `
                        <div class="p-3.5 space-y-2">
                            <div class="text-sm text-slate-100">${item}</div>
                            <div class="grid grid-cols-3 gap-1.5">
                                <button type="button" onclick="setItemFLApp('${itemEsc}', 'CONFORME')" class="py-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${val === 'CONFORME' ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-slate-400 border border-slate-700'}">CONFORME</button>
                                <button type="button" onclick="setItemFLApp('${itemEsc}', 'NÃO CONFORME')" class="py-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${val === 'NÃO CONFORME' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-slate-400 border border-slate-700'}">NÃO CONFORME</button>
                                <button type="button" onclick="setItemFLApp('${itemEsc}', 'N/A')" class="py-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${val === 'N/A' ? 'bg-slate-600 text-white' : 'bg-slate-900 text-slate-400 border border-slate-700'}">N/A</button>
                            </div>
                        </div>`;
                    }).join('')}
                </div>
            </div>
        `).join('');

        const vals = Object.values(estadoItens);
        document.getElementById('flAppCntOk').textContent = vals.filter(v => v === 'CONFORME').length;
        document.getElementById('flAppCntNok').textContent = vals.filter(v => v === 'NÃO CONFORME').length;
        document.getElementById('flAppCntNa').textContent = vals.filter(v => v === 'N/A').length;
    }

    window.setItemFLApp = function (item, status) {
        estadoItens[item] = status;
        renderizarGruposApp();
    };

    window.previewFotoFLApp = function (n) {
        const inp = document.getElementById(`flAppEv0${n}`);
        const img = document.getElementById(`flAppPrev0${n}`);
        const ph = document.getElementById(`flAppPh0${n}`);
        if (!inp?.files?.[0] || !img || !ph) return;
        img.src = URL.createObjectURL(inp.files[0]);
        img.classList.remove('hidden');
        ph.classList.add('hidden');
    };

    window.filtrarMotFLApp = function () {
        const dd = document.getElementById('flAppDdMot');
        const q = (document.getElementById('flAppChkMot')?.value || '').toLowerCase().trim();
        if (!dd) return;
        const lista = colaboradoresCache.filter(c => !q || c.nome.toLowerCase().includes(q)).slice(0, 30);
        dd.innerHTML = lista.length
            ? lista.map(c => `<button type="button" onclick="selecionarMotFLApp('${esc(c.nome).replace(/'/g, "\\'")}')" class="w-full text-left px-3.5 py-2.5 hover:bg-slate-800 text-sm text-white block cursor-pointer">${esc(c.nome)}</button>`).join('')
            : `<div class="p-3 text-xs text-slate-400">Nenhum colaborador encontrado.</div>`;
        dd.classList.remove('hidden');
    };

    window.selecionarMotFLApp = function (nome) {
        document.getElementById('flAppChkMot').value = nome;
        document.getElementById('flAppDdMot')?.classList.add('hidden');
        const sel = document.getElementById('flAppChkVeic');
        if (sel && !sel.value) {
            const fixo = veiculosCache.find(v => v.regime_uso === 'FIXO' && (v.motorista_fixo || '').toLowerCase() === nome.toLowerCase());
            if (fixo) { sel.value = fixo.doc_id; aoTrocarVeicFLApp(); }
        }
    };

    window.capturarGpsFLApp = function (silencioso = false) {
        const inp = document.getElementById('flAppChkLoc');
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition(
            pos => {
                if (inp) inp.value = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
                if (!silencioso) toast('GPS atualizado!');
            },
            () => {
                if (inp) inp.placeholder = 'Digite a localização';
                if (!silencioso) toast('Não foi possível obter o GPS.', 'error');
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    function initCanvasApp() {
        const canvas = document.getElementById('flAppCanvasAss');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        assinaturaTemTraco = false;

        const pos = (e) => {
            const r = canvas.getBoundingClientRect();
            const t = e.touches ? e.touches[0] : e;
            return { x: (t.clientX - r.left) * (canvas.width / r.width), y: (t.clientY - r.top) * (canvas.height / r.height) };
        };
        const start = (e) => { e.preventDefault(); assinando = true; assinaturaTemTraco = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
        const move = (e) => { if (!assinando) return; e.preventDefault(); const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
        const stop = () => { assinando = false; };

        canvas.addEventListener('mousedown', start);
        canvas.addEventListener('mousemove', move);
        window.addEventListener('mouseup', stop);
        canvas.addEventListener('touchstart', start, { passive: false });
        canvas.addEventListener('touchmove', move, { passive: false });
        canvas.addEventListener('touchend', stop);
    }

    window.limparAssFLApp = function () {
        const c = document.getElementById('flAppCanvasAss');
        if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height);
        assinaturaTemTraco = false;
    };

    window.salvarChecklistFLApp = async function () {
        const docId = document.getElementById('flAppChkVeic').value;
        const veic = veiculosCache.find(v => v.doc_id === String(docId));
        const inicioVal = document.getElementById('flAppChkInicio').value;
        const km = parseFloat(document.getElementById('flAppChkKm').value);
        const destino = document.getElementById('flAppChkDestino').value.trim();
        const comb = document.getElementById('flAppChkComb').value;
        const obs = document.getElementById('flAppChkObs').value.trim();
        const motorista = document.getElementById('flAppChkMot').value.trim();
        const loc = document.getElementById('flAppChkLoc').value.trim();

        if (!veic || !inicioVal || isNaN(km) || !destino || !motorista) {
            return toast('Preencha Veículo, Horário Início, KM, Destino e Motorista.', 'error');
        }
        if (!assinaturaTemTraco) return toast('A assinatura é obrigatória.', 'error');

        const btn = document.getElementById('flAppBtnSalvarChk');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1.5"></i> Salvando...';

        try {
            const evBlobs = [null, null, null];
            for (let i = 1; i <= 3; i++) {
                const f = document.getElementById(`flAppEv0${i}`)?.files?.[0];
                if (f) evBlobs[i - 1] = await comprimirImagem(f);
            }
            const canvas = document.getElementById('flAppCanvasAss');
            const assBlob = await new Promise(res => canvas.toBlob(res, 'image/png'));

            const vals = Object.values(estadoItens);
            const filialId = veic.filial_id || getFilialId();
            const dtSaidaIso = new Date(inicioVal).toISOString();

            let tipoUso = 'COMPARTILHADO';
            if (veic.regime_uso === 'FIXO') {
                tipoUso = (motorista.toLowerCase() === (veic.motorista_fixo || '').trim().toLowerCase()) ? 'TITULAR' : 'EMPRESTIMO_FIXO';
            }

            const registro = {
                local_id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                tipo: 'CHECKLIST_SAIDA',
                evidencias_blobs: evBlobs,
                assinatura_blob: assBlob,
                checklist_payload: {
                    filial_id: filialId,
                    frota_documento_id: veic.doc_id,
                    placa: veic.placa,
                    veiculo_modelo: veic.modelo,
                    data_hora: new Date().toISOString(),
                    localizacao: loc || null,
                    km_inicial: km,
                    itens_checklist: estadoItens,
                    total_ok: vals.filter(v => v === 'CONFORME').length,
                    total_nok: vals.filter(v => v === 'NÃO CONFORME').length,
                    total_na: vals.filter(v => v === 'N/A').length,
                    observacoes: obs || null,
                    motorista,
                    criado_por: getUsuarioNome()
                },
                mov_payload: {
                    filial_id: filialId,
                    frota_documento_id: veic.doc_id,
                    placa: veic.placa,
                    modelo: veic.modelo,
                    regime_veiculo: veic.regime_uso,
                    motorista_fixo: veic.motorista_fixo || null,
                    condutor_atual: motorista,
                    tipo_utilizacao: tipoUso,
                    destino,
                    km_saida: km,
                    combustivel_saida: comb,
                    data_saida: dtSaidaIso,
                    porteiro_saida: getUsuarioNome(),
                    obs_saida: obs ? `[App Checklist] ${obs}` : 'Iniciado via App',
                    status: 'EM_ABERTO'
                },
                cfg_payload: {
                    frota_documento_id: veic.doc_id,
                    filial_id: filialId,
                    placa: veic.placa,
                    regime_uso: veic.regime_uso,
                    motorista_fixo: veic.motorista_fixo || null,
                    setor_responsavel: veic.setor_responsavel || null,
                    km_atual: km,
                    status: 'EM_USO',
                    atualizado_em: new Date().toISOString()
                }
            };

            if (navigator.onLine) {
                try {
                    await processarItemOffline(registro);
                    voltarHomeFLApp();
                    toast(`Checklist de ${veic.placa} salvo e uso iniciado!`);
                    await window.initFrotaLevesApp();
                    return;
                } catch (eOnline) {
                    console.warn('[FL App] Falha online, salvando offline:', eOnline);
                }
            }

            await salvarFilaOffline(registro);
            voltarHomeFLApp();
            const fila = await listarFilaOffline();
            atualizarBannerOffline(fila.length);
            toast(`Sem internet: Checklist de ${veic.placa} salvo no aparelho!`, 'info');
        } catch (e) {
            toast('Erro ao salvar: ' + e.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-save mr-1.5"></i> Salvar Checklist e Iniciar Uso';
        }
    };
})();