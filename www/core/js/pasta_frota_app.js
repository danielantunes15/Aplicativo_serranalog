// ==================== core/js/pasta_frota_app.js (PASTA DE CRLV POR CATEGORIA — OFFLINE) ====================
(function () {
    const KEY_CACHE_PASTA = 'serranalog_pasta_frota_cache_v1';
    const DOCS_CACHE_STORAGE = 'serranalog-docs-frota-v1';

    let cachePastaFrota = {
        atualizado_em: null,
        frotas: [],
        engates: []
    };
    let categoriaAtiva = 'TODAS';
    let apenasComCrlv = false;
    let categoriasRecolhidas = new Set();
    let urlsEmCacheOffline = new Set();

    function esc(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normPlaca(p) {
        return String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    }

    function notificar(msg, tipo = 'info') {
        if (typeof window.mostrarToast === 'function') window.mostrarToast(msg, tipo);
        else alert(msg);
    }

    function normalizarCategoria(f) {
        const raw = String((f && (f.tipo_veiculo || f.categoria || f.especie_tipo)) || '').trim();
        if (!raw) return 'OUTROS';
        return raw.toUpperCase();
    }

    function iconeCategoria(cat) {
        const c = String(cat || '').toUpperCase();
        if (c.includes('CAVALO') || c.includes('TRITREM') || c.includes('BITREM') || c.includes('CAMINH')) return 'fa-truck';
        if (c.includes('CARRETA') || c.includes('SEMI') || c.includes('REBOQUE')) return 'fa-trailer';
        if (c.includes('GRUA') || c.includes('CARREGAD') || c.includes('MAQ')) return 'fa-tractor';
        if (c.includes('COMBOIO')) return 'fa-gas-pump';
        if (c.includes('PRANCHA')) return 'fa-truck-moving';
        if (c.includes('LEVE') || c.includes('PICK') || c.includes('CARRO') || c.includes('UTILIT')) return 'fa-car-side';
        return 'fa-truck-front';
    }

    function lerCacheLocalPasta() {
        try {
            const raw = JSON.parse(localStorage.getItem(KEY_CACHE_PASTA) || 'null');
            if (raw && Array.isArray(raw.frotas)) return raw;
        } catch (_) {}
        return null;
    }

    function salvarCacheLocalPasta(dados) {
        try {
            localStorage.setItem(KEY_CACHE_PASTA, JSON.stringify(dados));
        } catch (_) {}
    }

    async function listarUrlsPdfEmCache() {
        const set = new Set();
        if (!('caches' in window)) return set;
        try {
            const cache = await caches.open(DOCS_CACHE_STORAGE);
            const keys = await cache.keys();
            keys.forEach(req => set.add(req.url));
        } catch (_) {}
        return set;
    }

    window.obterCachePastaFrotaApp = function () {
        if (cachePastaFrota.frotas.length > 0) return cachePastaFrota;
        const local = lerCacheLocalPasta();
        if (local) cachePastaFrota = local;
        return cachePastaFrota;
    };

    async function sincronizarDadosPastaServidor() {
        if (!navigator.onLine || !window.supabaseClient) return false;
        try {
            let qFrotas = window.supabaseClient
                .from('frotas_documentos')
                .select('id, placa, apelido, tipo_veiculo, marca_modelo, especie_tipo, ano_modelo, exercicio, renavam, numero_go, uf, local_registro, pdf_url, status, ativo, filial_id')
                .order('placa', { ascending: true });

            if (typeof window.aplicarFiltroFilial === 'function') {
                qFrotas = window.aplicarFiltroFilial(qFrotas);
            }

            const { data, error } = await qFrotas;
            if (!error && Array.isArray(data)) {
                cachePastaFrota = {
                    atualizado_em: new Date().toISOString(),
                    frotas: data,
                    engates: cachePastaFrota.engates || []
                };
                salvarCacheLocalPasta(cachePastaFrota);
                return true;
            }
        } catch (e) {
            console.warn('[PastaCRLV] Falha ao buscar online, usando cache local:', e.message || e);
        }
        return false;
    }

    function obterFrotasAtivas() {
        return (cachePastaFrota.frotas || []).filter(f => {
            const st = String(f.status || 'ATIVO').toUpperCase();
            return !['INATIVO', 'VENDIDO', 'BAIXADO', 'DESATIVADO'].includes(st) && f.ativo !== false;
        });
    }

    window.abrirDocumentoPdfOfflineApp = async function (url, titulo = 'CRLV') {
        if (!url) {
            notificar('Este veículo ainda não possui CRLV em PDF anexado.', 'warning');
            return;
        }
        if (typeof window.appVibrate === 'function') window.appVibrate(14);

        if ('caches' in window) {
            try {
                const cache = await caches.open(DOCS_CACHE_STORAGE);
                const cached = await cache.match(url);
                if (cached) {
                    const blob = await cached.blob();
                    const blobUrl = URL.createObjectURL(blob);
                    window.open(blobUrl, '_blank');
                    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
                    return;
                }
            } catch (_) {}
        }

        if (!navigator.onLine) {
            notificar('Sem internet e este CRLV ainda não foi baixado. Toque em "Baixar Offline" quando tiver sinal.', 'warning');
            return;
        }

        window.open(url, '_blank', 'noopener,noreferrer');
    };

    window.baixarPastaFrotaOfflineApp = async function () {
        if (!navigator.onLine) {
            notificar('Conecte-se à internet para baixar os CRLVs da filial para uso offline.', 'warning');
            return;
        }
        if (!('caches' in window)) {
            notificar('Cache offline de arquivos não suportado neste aparelho.', 'warning');
            return;
        }

        const btn = document.getElementById('btnBaixarDocsOfflineApp');
        const progWrap = document.getElementById('pastaOfflineProgWrap');
        const progBar = document.getElementById('pastaOfflineProgBar');
        const progTxt = document.getElementById('pastaOfflineProgTxt');

        if (btn) btn.disabled = true;
        if (progWrap) progWrap.style.display = 'block';
        if (progTxt) progTxt.textContent = 'Atualizando lista de frotas...';

        await sincronizarDadosPastaServidor();

        const urlsUnicas = new Set();
        obterFrotasAtivas().forEach(f => {
            if (f.pdf_url) urlsUnicas.add(f.pdf_url);
        });

        const lista = Array.from(urlsUnicas);
        if (lista.length === 0) {
            if (progWrap) progWrap.style.display = 'none';
            if (btn) btn.disabled = false;
            notificar('Lista salva offline (nenhum CRLV em PDF anexado nesta filial).', 'info');
            return;
        }

        let baixados = 0;
        let erros = 0;
        try {
            const cache = await caches.open(DOCS_CACHE_STORAGE);
            for (let i = 0; i < lista.length; i++) {
                const url = lista[i];
                const pct = Math.round(((i + 1) / lista.length) * 100);
                if (progBar) progBar.style.width = `${pct}%`;
                if (progTxt) progTxt.textContent = `Baixando CRLV ${i + 1} de ${lista.length} (${pct}%)...`;

                try {
                    const jaExiste = await cache.match(url);
                    if (!jaExiste) {
                        const resp = await fetch(url, { mode: 'cors' });
                        if (resp.ok) {
                            await cache.put(url, resp.clone());
                            baixados++;
                        } else {
                            erros++;
                        }
                    } else {
                        baixados++;
                    }
                } catch (_) {
                    erros++;
                }
            }
        } finally {
            urlsEmCacheOffline = await listarUrlsPdfEmCache();
            if (btn) btn.disabled = false;
            setTimeout(() => { if (progWrap) progWrap.style.display = 'none'; }, 900);
            renderizarPastaCrlvCompleta();
        }

        if (typeof window.appVibrate === 'function') window.appVibrate([20, 40, 20]);
        notificar(
            erros === 0
                ? `${baixados} CRLV(s) salvos para consulta offline!`
                : `${baixados} CRLV(s) salvos offline (${erros} indisponível(is)).`,
            erros === 0 ? 'success' : 'warning'
        );
    };

    window.selecionarCategoriaCrlvApp = function (cat) {
        if (typeof window.appVibrate === 'function') window.appVibrate(12);
        categoriaAtiva = cat || 'TODAS';
        renderizarPastaCrlvCompleta();
    };

    window.alternarApenasComCrlvApp = function () {
        if (typeof window.appVibrate === 'function') window.appVibrate(12);
        apenasComCrlv = !apenasComCrlv;
        renderizarPastaCrlvCompleta();
    };

    window.limparBuscaPastaCrlvApp = function () {
        const inp = document.getElementById('inputBuscaPastaFrota');
        if (inp) {
            inp.value = '';
            inp.focus();
        }
        renderizarListaPastaCrlv();
    };

    window.toggleGrupoCategoriaCrlvApp = function (catKey) {
        if (categoriasRecolhidas.has(catKey)) categoriasRecolhidas.delete(catKey);
        else categoriasRecolhidas.add(catKey);
        renderizarListaPastaCrlv();
    };

    window.filtrarPastaFrotaApp = function () {
        renderizarListaPastaCrlv();
    };

    function renderizarChipsCategorias(frotasAtivas) {
        const wrap = document.getElementById('pastaCrlvChipsCategorias');
        if (!wrap) return;

        const contagem = {};
        frotasAtivas.forEach(f => {
            const cat = normalizarCategoria(f);
            contagem[cat] = (contagem[cat] || 0) + 1;
        });

        const categoriasOrdenadas = Object.keys(contagem).sort((a, b) => {
            if (a === 'OUTROS') return 1;
            if (b === 'OUTROS') return -1;
            return a.localeCompare(b, 'pt-BR');
        });

        if (categoriaAtiva !== 'TODAS' && !contagem[categoriaAtiva]) {
            categoriaAtiva = 'TODAS';
        }

        const chipTodas = `
            <button type="button" class="aprov-chip ${categoriaAtiva === 'TODAS' ? 'active' : ''}" onclick="selecionarCategoriaCrlvApp('TODAS')">
                Todas (${frotasAtivas.length})
            </button>`;

        const chipsCats = categoriasOrdenadas.map(cat => `
            <button type="button" class="aprov-chip ${categoriaAtiva === cat ? 'active' : ''}" onclick="selecionarCategoriaCrlvApp('${esc(cat)}')">
                <i class="fas ${iconeCategoria(cat)}"></i> ${esc(cat)} (${contagem[cat]})
            </button>
        `).join('');

        wrap.innerHTML = chipTodas + chipsCats;
    }

    function montarCardVeiculoCrlv(f) {
        const temPdf = Boolean(f.pdf_url);
        const crlvOffline = Boolean(temPdf && urlsEmCacheOffline.has(f.pdf_url));
        const subLinha = [f.marca_modelo, f.numero_go ? `GO ${f.numero_go}` : null, f.exercicio ? `Exerc. ${f.exercicio}` : null]
            .filter(Boolean)
            .join(' • ');

        return `
            <div class="pasta-doc-card">
                <div class="pasta-doc-head">
                    <div style="min-width:0;">
                        <div class="pasta-doc-placa">
                            ${esc(f.placa || '—')}
                            ${f.apelido ? `<span class="pasta-apelido">(${esc(f.apelido)})</span>` : ''}
                        </div>
                        <div class="pasta-doc-sub">${esc(subLinha || normalizarCategoria(f))}</div>
                    </div>
                    <button type="button" class="aprov-btn-sec" style="padding:6px 9px; font-size:0.72rem; flex-shrink:0;" onclick="abrirCartao360Placa('${esc(f.placa)}')" title="Ver Cartão 360º">
                        <i class="fas fa-qrcode"></i> 360º
                    </button>
                </div>
                <div class="pasta-doc-actions">
                    ${temPdf ? `
                        <button type="button" class="pasta-doc-btn crlv" style="flex:1; justify-content:center;" onclick="abrirDocumentoPdfOfflineApp('${esc(f.pdf_url)}', 'CRLV ${esc(f.placa)}')">
                            <i class="fas fa-file-pdf"></i> Abrir CRLV (PDF)
                            ${crlvOffline ? '<span class="pasta-off-tag">Offline ✓</span>' : ''}
                        </button>` : `
                        <span style="font-size:0.74rem; color:#94a3b8; display:inline-flex; align-items:center; gap:5px; padding:4px 0;">
                            <i class="fas fa-clock" style="color:#64748b;"></i> CRLV ainda não anexado
                        </span>`}
                </div>
            </div>`;
    }

    function renderizarListaPastaCrlv() {
        const cont = document.getElementById('listaCardsPastaFrota');
        if (!cont) return;

        const inp = document.getElementById('inputBuscaPastaFrota');
        const btnClear = document.getElementById('btnLimparBuscaPastaCrlv');
        const termo = (inp ? inp.value : '').trim().toLowerCase();
        const termoNorm = normPlaca(termo);
        if (btnClear) btnClear.style.display = termo ? 'flex' : 'none';

        const btnSoCrlv = document.getElementById('btnToggleApenasCrlv');
        if (btnSoCrlv) btnSoCrlv.classList.toggle('active', apenasComCrlv);

        const ativas = obterFrotasAtivas();
        const filtradas = ativas.filter(f => {
            const cat = normalizarCategoria(f);
            if (categoriaAtiva !== 'TODAS' && cat !== categoriaAtiva) return false;
            if (apenasComCrlv && !f.pdf_url) return false;

            if (termo) {
                const pNorm = normPlaca(f.placa);
                const hay = `${f.placa || ''} ${f.apelido || ''} ${f.marca_modelo || ''} ${cat} ${f.numero_go || ''} ${f.renavam || ''}`.toLowerCase();
                if (!hay.includes(termo) && (!termoNorm || !pNorm.includes(termoNorm))) return false;
            }
            return true;
        });

        const totalComPdf = ativas.filter(f => Boolean(f.pdf_url)).length;
        const elCount = document.getElementById('pastaFrotaResumoCount');
        if (elCount) {
            elCount.textContent = `${ativas.length} frota(s) • ${totalComPdf} com CRLV • ${urlsEmCacheOffline.size} offline`;
        }

        if (filtradas.length === 0) {
            cont.innerHTML = `
                <div class="aprov-empty-box">
                    <i class="fas fa-folder-open" style="font-size:2rem; color:#64748b;"></i>
                    <strong style="color:#f8fafc;">Nenhuma frota encontrada</strong>
                    <span style="color:#94a3b8; font-size:0.78rem;">Tente outra placa, apelido, GO ou categoria.</span>
                </div>`;
            return;
        }

        // Quando está filtrando por uma categoria específica ou pesquisando, mostra lista direta limpa
        if (categoriaAtiva !== 'TODAS' || termo) {
            cont.innerHTML = `<div style="display:flex; flex-direction:column; gap:10px;">${filtradas.map(montarCardVeiculoCrlv).join('')}</div>`;
            return;
        }

        // Quando está em "Todas" sem busca: agrupa por Categoria com cabeçalhos recolhíveis
        const grupos = {};
        filtradas.forEach(f => {
            const cat = normalizarCategoria(f);
            if (!grupos[cat]) grupos[cat] = [];
            grupos[cat].push(f);
        });

        const catsOrdenadas = Object.keys(grupos).sort((a, b) => {
            if (a === 'OUTROS') return 1;
            if (b === 'OUTROS') return -1;
            return a.localeCompare(b, 'pt-BR');
        });

        cont.innerHTML = catsOrdenadas.map(cat => {
            const itens = grupos[cat];
            const qtdPdf = itens.filter(x => Boolean(x.pdf_url)).length;
            const recolhido = categoriasRecolhidas.has(cat);

            return `
                <div style="margin-bottom:12px;">
                    <button type="button" onclick="toggleGrupoCategoriaCrlvApp('${esc(cat)}')"
                        style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px 12px; border-radius:12px; background:rgba(30,41,59,0.85); border:1px solid rgba(56,189,248,0.28); color:#f8fafc; font-size:0.8rem; font-weight:800; cursor:pointer; margin-bottom:${recolhido ? '0' : '8px'};">
                        <span style="display:flex; align-items:center; gap:8px;">
                            <i class="fas ${iconeCategoria(cat)}" style="color:#38bdf8; width:16px; text-align:center;"></i>
                            <span>${esc(cat)}</span>
                            <span style="font-size:0.7rem; color:#94a3b8; font-weight:700;">(${itens.length} • ${qtdPdf} CRLV)</span>
                        </span>
                        <i class="fas ${recolhido ? 'fa-chevron-right' : 'fa-chevron-down'}" style="color:#94a3b8; font-size:0.72rem;"></i>
                    </button>
                    ${recolhido ? '' : `<div style="display:flex; flex-direction:column; gap:8px;">${itens.map(montarCardVeiculoCrlv).join('')}</div>`}
                </div>`;
        }).join('');
    }

    function renderizarPastaCrlvCompleta() {
        renderizarChipsCategorias(obterFrotasAtivas());
        renderizarListaPastaCrlv();
    }

    window.renderizarTelaPastaFrotaApp = async function () {
        const mainContent = document.getElementById('conteudo-principal');
        if (!mainContent) return;

        const local = lerCacheLocalPasta();
        if (local) cachePastaFrota = local;
        urlsEmCacheOffline = await listarUrlsPdfEmCache();

        mainContent.innerHTML = `
            <div class="aprov-page-wrap">
                <div class="hub-hero-card" style="padding:14px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
                        <div>
                            <div style="font-size:0.95rem; font-weight:800; color:#f8fafc;">
                                <i class="fas fa-file-pdf" style="color:#f87171; margin-right:6px;"></i> Pasta de CRLV da Frota
                            </div>
                            <div id="pastaFrotaResumoCount" style="font-size:0.74rem; color:#94a3b8; margin-top:2px;">Carregando frotas...</div>
                        </div>
                        <button type="button" id="btnBaixarDocsOfflineApp" class="hub-alert-btn" style="background:#0284c7; padding:8px 11px;" onclick="baixarPastaFrotaOfflineApp()">
                            <i class="fas fa-cloud-download-alt"></i> Baixar Offline
                        </button>
                    </div>
                    <div id="pastaOfflineProgWrap" style="display:none;">
                        <div style="height:7px; background:#0f172a; border-radius:999px; overflow:hidden; margin-top:6px;">
                            <div id="pastaOfflineProgBar" style="height:100%; width:0%; background:#34d399; transition:width 0.2s;"></div>
                        </div>
                        <div id="pastaOfflineProgTxt" style="font-size:0.7rem; color:#34d399; margin-top:4px; font-weight:700;">Preparando...</div>
                    </div>
                </div>

                <!-- Busca + Filtro Rápido "Só com CRLV" -->
                <div style="display:flex; gap:8px; align-items:center;">
                    <div class="side-drawer-search" style="padding:0; flex:1; position:relative;">
                        <i class="fas fa-search" style="left:12px;"></i>
                        <input type="text" id="inputBuscaPastaFrota" class="scan-input" style="padding-right:34px;" placeholder="Pesquisar placa, apelido, modelo ou GO..." oninput="filtrarPastaFrotaApp()" autocomplete="off">
                        <button type="button" id="btnLimparBuscaPastaCrlv" onclick="limparBuscaPastaCrlvApp()" style="display:none; position:absolute; right:8px; top:50%; transform:translateY(-50%); width:24px; height:24px; border-radius:50%; border:none; background:#334155; color:#e2e8f0; align-items:center; justify-content:center; font-size:0.75rem; cursor:pointer;">&times;</button>
                    </div>
                    <button type="button" id="btnToggleApenasCrlv" class="aprov-chip" style="height:40px; border-radius:11px; flex-shrink:0;" onclick="alternarApenasComCrlvApp()" title="Mostrar apenas veículos com CRLV anexado">
                        <i class="fas fa-file-pdf"></i> Só CRLV
                    </button>
                </div>

                <!-- Chips Dinâmicos por Categoria -->
                <div id="pastaCrlvChipsCategorias" class="aprov-chips-scroll"></div>

                <!-- Lista Agrupada por Categoria -->
                <div id="listaCardsPastaFrota"></div>
            </div>
        `;

        if (cachePastaFrota.frotas.length > 0) renderizarPastaCrlvCompleta();
        if (navigator.onLine) {
            await sincronizarDadosPastaServidor();
            urlsEmCacheOffline = await listarUrlsPdfEmCache();
        }
        renderizarPastaCrlvCompleta();
    };
})();
