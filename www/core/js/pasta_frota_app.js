// ==================== core/js/pasta_frota_app.js (PASTA DIGITAL DA FROTA — CRLV & AET OFFLINE) ====================
(function () {
    const KEY_CACHE_PASTA = 'serranalog_pasta_frota_cache_v1';
    const DOCS_CACHE_STORAGE = 'serranalog-docs-frota-v1';

    let cachePastaFrota = {
        atualizado_em: null,
        frotas: [],
        aets: [],
        combinacoes: [],
        engates: []
    };
    let filtroPastaTipo = 'TODOS';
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
            let qFrotas = window.supabaseClient.from('frotas_documentos').select('*').order('placa', { ascending: true });
            let qAets = window.supabaseClient.from('aet_licencas').select('*');
            let qComb = window.supabaseClient.from('frotas_combinacoes_aet').select('*');
            let qEng = window.supabaseClient
                .from('frota_engates')
                .select('id, cavalo_placa, numero_go, compartimento_1, compartimento_2, compartimento_3, status, filial_id')
                .eq('status', 'ENGATADO');

            if (typeof window.aplicarFiltroFilial === 'function') {
                qFrotas = window.aplicarFiltroFilial(qFrotas);
                qAets = window.aplicarFiltroFilial(qAets);
                qComb = window.aplicarFiltroFilial(qComb);
                qEng = window.aplicarFiltroFilial(qEng);
            }

            const [rF, rA, rC, rE] = await Promise.all([
                qFrotas,
                qAets.then(r => r, () => ({ data: [] })),
                qComb.then(r => r, () => ({ data: [] })),
                qEng.then(r => r, () => ({ data: [] }))
            ]);

            if (!rF.error && Array.isArray(rF.data)) {
                cachePastaFrota = {
                    atualizado_em: new Date().toISOString(),
                    frotas: rF.data || [],
                    aets: (rA && Array.isArray(rA.data)) ? rA.data : [],
                    combinacoes: (rC && Array.isArray(rC.data)) ? rC.data : [],
                    engates: (rE && Array.isArray(rE.data)) ? rE.data : []
                };
                salvarCacheLocalPasta(cachePastaFrota);
                return true;
            }
        } catch (e) {
            console.warn('[PastaFrota] Falha ao buscar online, usando cache local:', e.message || e);
        }
        return false;
    }

    function encontrarEngateDaPlaca(placaNorm) {
        return (cachePastaFrota.engates || []).find(e =>
            normPlaca(e.cavalo_placa) === placaNorm ||
            normPlaca(e.compartimento_1) === placaNorm ||
            normPlaca(e.compartimento_2) === placaNorm ||
            normPlaca(e.compartimento_3) === placaNorm
        ) || null;
    }

    function encontrarAetsDaPlaca(placaNorm) {
        const res = [];
        const vistos = new Set();

        (cachePastaFrota.aets || []).forEach(a => {
            const hay = normPlaca(`${a.placa || ''} ${a.cavalo_placa || ''} ${a.placas || ''} ${a.veiculos || ''} ${a.numero_aet || ''}`);
            if (placaNorm && hay.includes(placaNorm)) {
                const k = `AET-${a.id || a.numero_aet}`;
                if (!vistos.has(k)) {
                    vistos.add(k);
                    res.push({
                        tipo: a.tipo || 'AET',
                        numero: a.numero_aet || 'Licença AET',
                        validade: a.data_validade || a.validade || null,
                        pdf_url: a.pdf_url || a.arquivo_url || null
                    });
                }
            }
        });

        (cachePastaFrota.combinacoes || []).forEach(c => {
            const hay = normPlaca(`${c.cavalo_placa || ''} ${c.carreta_1 || ''} ${c.carreta_2 || ''} ${c.carreta_3 || ''} ${c.placas_complementares || ''}`);
            if (placaNorm && hay.includes(placaNorm)) {
                if (c.aet_federal_url || c.numero_aet_federal) {
                    const k = `FED-${c.id}`;
                    if (!vistos.has(k)) {
                        vistos.add(k);
                        res.push({
                            tipo: 'FEDERAL',
                            numero: c.numero_aet_federal || 'AET Federal',
                            validade: c.validade_aet_federal || null,
                            pdf_url: c.aet_federal_url || null
                        });
                    }
                }
                if (c.aet_estadual_url || c.numero_aet_estadual) {
                    const k = `EST-${c.id}`;
                    if (!vistos.has(k)) {
                        vistos.add(k);
                        res.push({
                            tipo: 'ESTADUAL',
                            numero: c.numero_aet_estadual || 'AET Estadual',
                            validade: c.validade_aet_estadual || null,
                            pdf_url: c.aet_estadual_url || null
                        });
                    }
                }
            }
        });

        return res;
    }

    window.abrirDocumentoPdfOfflineApp = async function (url, titulo = 'Documento') {
        if (!url) {
            notificar('Este veículo ainda não possui PDF anexado.', 'warning');
            return;
        }
        if (typeof window.appVibrate === 'function') window.appVibrate(14);

        // Se estiver salvo no Cache Storage offline, abre via Blob URL (funciona 100% sem sinal!)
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
            notificar('Sem internet e este PDF ainda não foi baixado para offline. Use "Baixar p/ Offline" quando tiver sinal.', 'warning');
            return;
        }

        window.open(url, '_blank', 'noopener,noreferrer');
    };

    window.baixarPastaFrotaOfflineApp = async function () {
        if (!navigator.onLine) {
            notificar('Conecte-se à internet para baixar os documentos da filial para uso offline.', 'warning');
            return;
        }
        if (!('caches' in window)) {
            notificar('Cache offline de arquivos não suportado neste navegador.', 'warning');
            return;
        }

        const btn = document.getElementById('btnBaixarDocsOfflineApp');
        const progWrap = document.getElementById('pastaOfflineProgWrap');
        const progBar = document.getElementById('pastaOfflineProgBar');
        const progTxt = document.getElementById('pastaOfflineProgTxt');

        if (btn) btn.disabled = true;
        if (progWrap) progWrap.style.display = 'block';
        if (progTxt) progTxt.textContent = 'Sincronizando lista de frotas e AETs...';

        await sincronizarDadosPastaServidor();

        const urlsUnicas = new Set();
        (cachePastaFrota.frotas || []).forEach(f => { if (f.pdf_url) urlsUnicas.add(f.pdf_url); });
        (cachePastaFrota.aets || []).forEach(a => { if (a.pdf_url) urlsUnicas.add(a.pdf_url); });
        (cachePastaFrota.combinacoes || []).forEach(c => {
            if (c.aet_federal_url) urlsUnicas.add(c.aet_federal_url);
            if (c.aet_estadual_url) urlsUnicas.add(c.aet_estadual_url);
        });

        const lista = Array.from(urlsUnicas);
        if (lista.length === 0) {
            if (progWrap) progWrap.style.display = 'none';
            if (btn) btn.disabled = false;
            notificar('Dados da frota salvos offline (nenhum PDF anexado encontrado nesta filial).', 'info');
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
                if (progTxt) progTxt.textContent = `Baixando PDF ${i + 1} de ${lista.length} (${pct}%)...`;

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
            setTimeout(() => { if (progWrap) progWrap.style.display = 'none'; }, 1000);
            renderizarListaPastaFrota();
        }

        if (typeof window.appVibrate === 'function') window.appVibrate([20, 40, 20]);
        notificar(
            erros === 0
                ? `${baixados} PDF(s) de CRLV/AET salvos para consulta offline na estrada!`
                : `${baixados} PDF(s) salvos offline (${erros} indisponível(is)).`,
            erros === 0 ? 'success' : 'warning'
        );
    };

    window.filtrarPastaFrotaApp = function (tipo = null) {
        if (tipo !== null) filtroPastaTipo = tipo;
        renderizarListaPastaFrota();
    };

    function renderizarListaPastaFrota() {
        const cont = document.getElementById('listaCardsPastaFrota');
        if (!cont) return;

        document.querySelectorAll('.aprov-chip[data-pasta-filter]').forEach(c => {
            c.classList.toggle('active', c.getAttribute('data-pasta-filter') === filtroPastaTipo);
        });

        const termo = (document.getElementById('inputBuscaPastaFrota')?.value || '').trim().toLowerCase();
        const termoNorm = normPlaca(termo);

        const ativos = (cachePastaFrota.frotas || []).filter(f => {
            const st = String(f.status || 'ATIVO').toUpperCase();
            return !['INATIVO', 'VENDIDO', 'BAIXADO', 'DESATIVADO'].includes(st) && f.ativo !== false;
        });

        const filtrados = ativos.filter(f => {
            const pNorm = normPlaca(f.placa);
            const eng = encontrarEngateDaPlaca(pNorm);
            const aets = encontrarAetsDaPlaca(pNorm);

            if (filtroPastaTipo === 'CRLV' && !f.pdf_url) return false;
            if (filtroPastaTipo === 'AET' && aets.length === 0) return false;
            if (filtroPastaTipo === 'ENGATADO' && !eng) return false;

            if (termo) {
                const hay = `${f.placa || ''} ${f.apelido || ''} ${f.marca_modelo || ''} ${f.tipo_veiculo || ''} ${f.numero_go || ''} ${f.renavam || ''}`.toLowerCase();
                if (!hay.includes(termo) && (!termoNorm || !pNorm.includes(termoNorm))) return false;
            }
            return true;
        });

        const elCount = document.getElementById('pastaFrotaResumoCount');
        if (elCount) {
            elCount.textContent = `${filtrados.length} equipamento(s) • ${urlsEmCacheOffline.size} PDF(s) offline`;
        }

        if (filtrados.length === 0) {
            cont.innerHTML = `
                <div class="aprov-empty-box">
                    <i class="fas fa-folder-open" style="font-size:2rem; color:#64748b;"></i>
                    <strong style="color:#f8fafc;">Nenhum equipamento encontrado</strong>
                    <span style="color:#94a3b8; font-size:0.78rem;">Tente outra placa, número GO ou limpe os filtros.</span>
                </div>`;
            return;
        }

        cont.innerHTML = filtrados.slice(0, 60).map(f => {
            const pNorm = normPlaca(f.placa);
            const eng = encontrarEngateDaPlaca(pNorm);
            const aets = encontrarAetsDaPlaca(pNorm);
            const crlvOffline = Boolean(f.pdf_url && urlsEmCacheOffline.has(f.pdf_url));

            const engHtml = eng
                ? `<div class="pasta-eng-line"><i class="fas fa-link" style="color:#38bdf8;"></i> Engate: <strong>${esc(eng.cavalo_placa)}</strong> ${[eng.compartimento_1, eng.compartimento_2, eng.compartimento_3].filter(Boolean).map(x => '• ' + esc(x)).join(' ')}</div>`
                : '';

            const botoesAet = aets.filter(a => a.pdf_url).map(a => {
                const off = urlsEmCacheOffline.has(a.pdf_url);
                return `<button type="button" class="pasta-doc-btn aet" onclick="abrirDocumentoPdfOfflineApp('${esc(a.pdf_url)}', '${esc(a.numero)}')">
                    <i class="fas fa-file-contract"></i> AET ${esc(a.tipo)}${off ? ' ✓' : ''}
                </button>`;
            }).join('');

            return `
                <div class="pasta-doc-card">
                    <div class="pasta-doc-head">
                        <div>
                            <div class="pasta-doc-placa">${esc(f.placa || '—')} ${f.apelido ? `<span class="pasta-apelido">(${esc(f.apelido)})</span>` : ''}</div>
                            <div class="pasta-doc-sub">${esc(f.marca_modelo || f.tipo_veiculo || 'Veículo')}${f.numero_go ? ` • GO ${esc(f.numero_go)}` : ''}${f.exercicio ? ` • Exerc. ${esc(f.exercicio)}` : ''}</div>
                        </div>
                        <button type="button" class="aprov-btn-sec" style="padding:6px 9px; font-size:0.72rem;" onclick="abrirCartao360Placa('${esc(f.placa)}')" title="Abrir Cartão 360º">
                            <i class="fas fa-qrcode"></i> 360º
                        </button>
                    </div>
                    ${engHtml}
                    <div class="pasta-doc-actions">
                        ${f.pdf_url ? `
                            <button type="button" class="pasta-doc-btn crlv" onclick="abrirDocumentoPdfOfflineApp('${esc(f.pdf_url)}', 'CRLV ${esc(f.placa)}')">
                                <i class="fas fa-file-pdf"></i> CRLV PDF ${crlvOffline ? '<span class="pasta-off-tag">Offline</span>' : ''}
                            </button>` : '<span style="font-size:0.72rem; color:#64748b;">CRLV não anexado</span>'}
                        ${botoesAet}
                    </div>
                </div>`;
        }).join('');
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
                                <i class="fas fa-folder-open" style="color:#38bdf8; margin-right:6px;"></i> Pasta Digital (CRLV &amp; AET)
                            </div>
                            <div id="pastaFrotaResumoCount" style="font-size:0.74rem; color:#94a3b8; margin-top:2px;">Carregando frota...</div>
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

                <div class="side-drawer-search" style="padding:0;">
                    <i class="fas fa-search" style="left:12px;"></i>
                    <input type="text" id="inputBuscaPastaFrota" class="scan-input" placeholder="Buscar placa, modelo, apelido ou GO..." oninput="filtrarPastaFrotaApp()" autocomplete="off">
                </div>

                <div class="aprov-chips-scroll">
                    <button type="button" class="aprov-chip active" data-pasta-filter="TODOS" onclick="filtrarPastaFrotaApp('TODOS')">Todos</button>
                    <button type="button" class="aprov-chip" data-pasta-filter="CRLV" onclick="filtrarPastaFrotaApp('CRLV')"><i class="fas fa-file-pdf"></i> Com CRLV</button>
                    <button type="button" class="aprov-chip" data-pasta-filter="AET" onclick="filtrarPastaFrotaApp('AET')"><i class="fas fa-file-contract"></i> Com AET</button>
                    <button type="button" class="aprov-chip" data-pasta-filter="ENGATADO" onclick="filtrarPastaFrotaApp('ENGATADO')"><i class="fas fa-link"></i> Engatados</button>
                </div>

                <div id="listaCardsPastaFrota"></div>
            </div>
        `;

        if (cachePastaFrota.frotas.length > 0) renderizarListaPastaFrota();
        if (navigator.onLine) {
            await sincronizarDadosPastaServidor();
            urlsEmCacheOffline = await listarUrlsPdfEmCache();
        }
        renderizarListaPastaFrota();
    };
})();
