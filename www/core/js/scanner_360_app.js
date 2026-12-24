// ==================== core/js/scanner_360_app.js (SCANNER UNIVERSAL + CARTÃO 360º DO EQUIPAMENTO) ====================
(function () {
    let qrScanner360 = null;
    let cameraAtiva360 = false;
    let ultimaPlaca360 = '';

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

    function fmtDataHora(iso) {
        if (!iso) return '—';
        try {
            return new Date(iso).toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: '2-digit',
                hour: '2-digit', minute: '2-digit'
            });
        } catch (_) {
            return String(iso);
        }
    }

    function notificar(msg, tipo = 'info') {
        if (typeof window.mostrarToast === 'function') window.mostrarToast(msg, tipo);
        else alert(msg);
    }

    window.pararCameraScanner360App = async function () {
        if (qrScanner360 && cameraAtiva360) {
            try {
                await qrScanner360.stop();
                await qrScanner360.clear();
            } catch (_) {}
        }
        cameraAtiva360 = false;
        qrScanner360 = null;
        const box = document.getElementById('scanner360CameraBox');
        if (box) box.style.display = 'none';
    };

    window.iniciarCameraScanner360App = async function () {
        if (typeof window.Html5Qrcode === 'undefined') {
            notificar('Leitor de QR Code indisponível neste momento. Digite a placa ou código na busca.', 'warning');
            return;
        }
        if (cameraAtiva360) {
            await window.pararCameraScanner360App();
            return;
        }

        const box = document.getElementById('scanner360CameraBox');
        if (box) box.style.display = 'block';

        try {
            qrScanner360 = new window.Html5Qrcode('scanner360Reader');
            cameraAtiva360 = true;
            await qrScanner360.start(
                { facingMode: 'environment' },
                { fps: 10, qrbox: { width: 230, height: 230 } },
                async (decodedText) => {
                    if (typeof window.appVibrate === 'function') window.appVibrate([25, 40, 25]);
                    await window.pararCameraScanner360App();
                    processarCodigoLido360(decodedText);
                },
                () => {}
            );
        } catch (err) {
            cameraAtiva360 = false;
            if (box) box.style.display = 'none';
            notificar('Não foi possível abrir a câmera: verifique a permissão do aplicativo.', 'warning');
        }
    };

    function processarCodigoLido360(textoBruto) {
        const limpo = String(textoBruto || '').trim();
        if (!limpo) return;

        // Extrai placa Mercosul ou antiga caso o QR contenha URL ou JSON
        const matchPlaca = limpo.toUpperCase().match(/[A-Z]{3}-?[0-9][A-Z0-9][0-9]{2}/);
        const termo = matchPlaca ? matchPlaca[0].replace('-', '') : limpo;

        const inp = document.getElementById('inputBuscaScanner360');
        if (inp) inp.value = termo;
        window.consultarEquipamento360App(termo);
    }

    window.abrirCartao360Placa = async function (placa) {
        ultimaPlaca360 = String(placa || '').trim();
        await window.navegarPara('scanner_360', null);
        const inp = document.getElementById('inputBuscaScanner360');
        if (inp) inp.value = ultimaPlaca360;
        if (ultimaPlaca360) {
            await window.consultarEquipamento360App(ultimaPlaca360);
        }
    };

    window.renderizarTelaScanner360App = async function () {
        await window.pararCameraScanner360App();
        const mainContent = document.getElementById('conteudo-principal');
        if (!mainContent) return;

        mainContent.innerHTML = `
            <div class="aprov-page-wrap">
                <div class="hub-hero-card" style="padding:14px;">
                    <div style="font-size:0.95rem; font-weight:800; color:#f8fafc;">
                        <i class="fas fa-qrcode" style="color:#38bdf8; margin-right:6px;"></i> Scanner Universal &amp; Cartão 360º
                    </div>
                    <div style="font-size:0.75rem; color:#94a3b8;">
                        Leia o QR Code ou busque pela placa, apelido ou GO para ver O.S., engate, CRLV, abastecimento e baterias em 1 lugar.
                    </div>
                    <div style="display:flex; gap:8px; margin-top:4px;">
                        <input type="text" id="inputBuscaScanner360" class="scan-input" style="flex:1; padding-left:12px;" placeholder="Placa, Frota ou GO (Ex: RQV2A64)" value="${esc(ultimaPlaca360)}" onkeydown="if(event.key==='Enter') consultarEquipamento360App()">
                        <button type="button" class="aprov-btn-pri sup" style="padding:0 14px;" onclick="consultarEquipamento360App()">
                            <i class="fas fa-search"></i>
                        </button>
                        <button type="button" class="aprov-btn-pri aprovar" style="padding:0 14px;" onclick="iniciarCameraScanner360App()" title="Abrir Câmera QR">
                            <i class="fas fa-camera"></i>
                        </button>
                    </div>
                </div>

                <div id="scanner360CameraBox" style="display:none;" class="card360-sec">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                        <strong style="font-size:0.8rem; color:#38bdf8;"><i class="fas fa-video"></i> Aponte a câmera para o QR Code</strong>
                        <button type="button" class="aprov-btn-sec" style="padding:5px 10px; font-size:0.72rem;" onclick="pararCameraScanner360App()">Fechar Câmera</button>
                    </div>
                    <div id="scanner360Reader" style="width:100%; border-radius:10px; overflow:hidden;"></div>
                </div>

                <div id="resultadoCartao360">
                    <div class="aprov-empty-box">
                        <i class="fas fa-truck" style="font-size:2rem; color:#38bdf8;"></i>
                        <strong style="color:#f8fafc;">Consulte um equipamento</strong>
                        <span style="color:#94a3b8; font-size:0.78rem; max-width:270px; line-height:1.45;">
                            Digite a placa acima ou toque no ícone da câmera para abrir o raio-X completo do equipamento.
                        </span>
                    </div>
                </div>
            </div>
        `;

        if (ultimaPlaca360) {
            await window.consultarEquipamento360App(ultimaPlaca360);
        }
    };

    window.consultarEquipamento360App = async function (termoParam = null) {
        const inp = document.getElementById('inputBuscaScanner360');
        const termo = String(termoParam !== null ? termoParam : (inp ? inp.value : '')).trim();
        const resEl = document.getElementById('resultadoCartao360');
        if (!resEl) return;

        if (!termo) {
            notificar('Digite uma placa, apelido ou GO para consultar.', 'warning');
            return;
        }

        ultimaPlaca360 = termo.toUpperCase();
        const termoNorm = normPlaca(termo);
        resEl.innerHTML = '<div class="mobile-skeleton-wrap"><div class="mobile-skeleton-card lg"></div><div class="mobile-skeleton-card"></div></div>';

        // 1. Tenta localizar veículo (online ou cache local da Pasta Digital)
        let veiculo = null;
        let engate = null;
        let osAbertas = [];
        let ultAbast = null;
        let baterias = [];

        const cacheLocal = typeof window.obterCachePastaFrotaApp === 'function' ? window.obterCachePastaFrotaApp() : null;

        if (navigator.onLine && window.supabaseClient) {
            try {
                let qV = window.supabaseClient
                    .from('frotas_documentos')
                    .select('*')
                    .or(`placa.ilike.%${termoNorm}%,apelido.ilike.%${termo}%,numero_go.ilike.%${termo}%`)
                    .limit(5);
                if (typeof window.aplicarFiltroFilial === 'function') qV = window.aplicarFiltroFilial(qV);
                const { data: vList } = await qV;
                if (Array.isArray(vList) && vList.length > 0) {
                    veiculo = vList.find(v => normPlaca(v.placa) === termoNorm) || vList[0];
                }

                const placaAlvo = veiculo ? normPlaca(veiculo.placa) : termoNorm;
                const apelidoAlvo = veiculo && veiculo.apelido ? veiculo.apelido : termo;

                const [rEng, rOs, rCmb, rBat] = await Promise.all([
                    window.supabaseClient
                        .from('frota_engates')
                        .select('id, cavalo_placa, numero_go, compartimento_1, compartimento_2, compartimento_3, status')
                        .eq('status', 'ENGATADO')
                        .or(`cavalo_placa.ilike.%${placaAlvo}%,compartimento_1.ilike.%${placaAlvo}%,compartimento_2.ilike.%${placaAlvo}%,compartimento_3.ilike.%${placaAlvo}%`)
                        .limit(1)
                        .then(r => r, () => ({ data: [] })),
                    window.supabaseClient
                        .from('ordens_servico')
                        .select('id, numero_os, status, prioridade, tipo_servico, problema, data_abertura, placa')
                        .neq('status', 'Concluída')
                        .or(`placa.ilike.%${placaAlvo}%${apelidoAlvo ? `,placa.ilike.%${apelidoAlvo}%` : ''}`)
                        .order('data_abertura', { ascending: false })
                        .limit(5)
                        .then(r => r, () => ({ data: [] })),
                    window.supabaseClient
                        .from('logistica_abastecimentos_comboio')
                        .select('data_hora, litros, horimetro_km, operador, comboista, equipamento')
                        .or(`equipamento.ilike.%${placaAlvo}%${apelidoAlvo ? `,equipamento.ilike.%${apelidoAlvo}%` : ''}`)
                        .order('data_hora', { ascending: false })
                        .limit(1)
                        .then(r => r, () => ({ data: [] })),
                    window.supabaseClient
                        .from('campo_baterias')
                        .select('codigo, status, grua_atual, ultima_troca_em')
                        .or(`grua_atual.ilike.%${placaAlvo}%${apelidoAlvo ? `,grua_atual.ilike.%${apelidoAlvo}%` : ''}`)
                        .limit(4)
                        .then(r => r, () => ({ data: [] }))
                ]);

                engate = (rEng.data && rEng.data[0]) || null;
                osAbertas = rOs.data || [];
                ultAbast = (rCmb.data && rCmb.data[0]) || null;
                baterias = rBat.data || [];
            } catch (e) {
                console.warn('[Scanner360] Erro na consulta online:', e.message || e);
            }
        }

        // Fallback offline via cache da Pasta Digital
        if (!veiculo && cacheLocal && Array.isArray(cacheLocal.frotas)) {
            veiculo = cacheLocal.frotas.find(v =>
                normPlaca(v.placa) === termoNorm ||
                normPlaca(v.placa).includes(termoNorm) ||
                String(v.apelido || '').toLowerCase().includes(termo.toLowerCase()) ||
                String(v.numero_go || '').toLowerCase().includes(termo.toLowerCase())
            ) || null;
            if (veiculo && Array.isArray(cacheLocal.engates)) {
                const pN = normPlaca(veiculo.placa);
                engate = cacheLocal.engates.find(e =>
                    normPlaca(e.cavalo_placa) === pN ||
                    normPlaca(e.compartimento_1) === pN ||
                    normPlaca(e.compartimento_2) === pN ||
                    normPlaca(e.compartimento_3) === pN
                ) || null;
            }
        }

        if (!veiculo && !engate && osAbertas.length === 0 && !ultAbast) {
            resEl.innerHTML = `
                <div class="aprov-empty-box">
                    <i class="fas fa-search" style="font-size:1.8rem; color:#f59e0b;"></i>
                    <strong style="color:#f8fafc;">Nenhum equipamento encontrado para "${esc(termo)}"</strong>
                    <span style="color:#94a3b8; font-size:0.78rem;">Verifique a placa ou sincronize a Pasta Digital da Frota.</span>
                </div>`;
            return;
        }

        const placaExib = (veiculo && veiculo.placa) || ultimaPlaca360;
        const tituloVeic = veiculo
            ? `${veiculo.placa}${veiculo.apelido ? ' — ' + veiculo.apelido : ''}`
            : ultimaPlaca360;

        resEl.innerHTML = `
            <div class="card360-sec">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:10px;">
                    <div>
                        <div class="card360-title">${esc(tituloVeic)}</div>
                        <div style="font-size:0.76rem; color:#94a3b8; margin-top:2px;">
                            ${veiculo ? esc([veiculo.marca_modelo, veiculo.tipo_veiculo, veiculo.ano_modelo].filter(Boolean).join(' • ')) : 'Consulta por código'}
                        </div>
                    </div>
                    <span style="padding:3px 9px; border-radius:999px; font-size:0.68rem; font-weight:800; background:rgba(16,185,129,0.16); color:#34d399; border:1px solid rgba(16,185,129,0.35);">
                        ${esc((veiculo && veiculo.status) || 'ATIVO')}
                    </span>
                </div>

                <div class="ficha-mob-kv">
                    <div><span>GO / Frota</span><strong>${esc((veiculo && veiculo.numero_go) || '—')}</strong></div>
                    <div><span>Renavam</span><strong>${esc((veiculo && veiculo.renavam) || '—')}</strong></div>
                    <div><span>Exercício CRLV</span><strong>${esc((veiculo && veiculo.exercicio) || '—')}</strong></div>
                    <div><span>UF / Local</span><strong>${esc((veiculo && [veiculo.local_registro, veiculo.uf].filter(Boolean).join('/')) || '—')}</strong></div>
                </div>

                <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:12px;">
                    ${(veiculo && veiculo.pdf_url) ? `
                        <button type="button" class="pasta-doc-btn crlv" onclick="abrirDocumentoPdfOfflineApp('${esc(veiculo.pdf_url)}', 'CRLV ${esc(placaExib)}')">
                            <i class="fas fa-file-pdf"></i> Abrir CRLV PDF
                        </button>` : ''}
                    <button type="button" class="pasta-doc-btn aet" onclick="navegarPara('pasta_frota', null)">
                        <i class="fas fa-folder-open"></i> Pasta da Frota
                    </button>
                </div>
            </div>

            ${engate ? `
                <div class="card360-sec">
                    <h4><i class="fas fa-link" style="color:#38bdf8;"></i> Conjunto Engatado Atual</h4>
                    <div style="font-size:0.82rem; color:#e2e8f0; line-height:1.5;">
                        <strong>Cavalo:</strong> ${esc(engate.cavalo_placa)} ${engate.numero_go ? `(GO ${esc(engate.numero_go)})` : ''}<br>
                        <strong>Carretas:</strong> ${[engate.compartimento_1, engate.compartimento_2, engate.compartimento_3].filter(Boolean).map(esc).join(' • ') || '—'}
                    </div>
                </div>` : ''}

            <div class="card360-sec">
                <h4><i class="fas fa-wrench" style="color:#fbbf24;"></i> O.S. em Aberto (${osAbertas.length})</h4>
                ${osAbertas.length === 0
                    ? '<div style="font-size:0.78rem; color:#34d399;"><i class="fas fa-check-circle"></i> Nenhuma O.S. em aberto para este equipamento.</div>'
                    : osAbertas.map(os => `
                        <div style="padding:7px 0; border-bottom:1px solid rgba(148,163,184,0.12); font-size:0.78rem;">
                            <div style="display:flex; justify-content:space-between; gap:6px;">
                                <strong style="color:#f8fafc;">O.S. #${esc(os.numero_os || os.id)} — ${esc(os.tipo_servico || 'Manutenção')}</strong>
                                <span style="color:#fbbf24; font-weight:700;">${esc(os.status)}</span>
                            </div>
                            <div style="color:#94a3b8; margin-top:2px;">${esc(os.problema || '—')}</div>
                        </div>`).join('')}
            </div>

            <div class="card360-sec">
                <h4><i class="fas fa-gas-pump" style="color:#34d399;"></i> Último Abastecimento (Comboio)</h4>
                ${ultAbast
                    ? `<div class="ficha-mob-kv">
                            <div><span>Data / Hora</span><strong>${fmtDataHora(ultAbast.data_hora)}</strong></div>
                            <div><span>Litros</span><strong style="color:#34d399;">${Number(ultAbast.litros || 0).toLocaleString('pt-BR')} L</strong></div>
                            <div><span>Horímetro / KM</span><strong>${esc(ultAbast.horimetro_km || '—')}</strong></div>
                            <div><span>Comboísta</span><strong>${esc(ultAbast.comboista || ultAbast.operador || '—')}</strong></div>
                       </div>`
                    : '<div style="font-size:0.78rem; color:#94a3b8;">Sem registro recente de abastecimento no comboio.</div>'}
            </div>

            ${baterias.length > 0 ? `
                <div class="card360-sec">
                    <h4><i class="fas fa-car-battery" style="color:#fb7185;"></i> Baterias Vinculadas (${baterias.length})</h4>
                    ${baterias.map(b => `
                        <div style="display:flex; justify-content:space-between; font-size:0.8rem; padding:5px 0;">
                            <strong>${esc(b.codigo)}</strong>
                            <span style="color:#38bdf8;">${esc(b.status)} • ${fmtDataHora(b.ultima_troca_em)}</span>
                        </div>`).join('')}
                </div>` : ''}

            <div class="card360-sec">
                <h4><i class="fas fa-bolt" style="color:#fbbf24;"></i> Ações Rápidas para ${esc(placaExib)}</h4>
                <div class="quick-sheet-grid">
                    <button type="button" class="quick-sheet-tile" onclick="abrirAcaoRapidaApp('comboio_abastecimento', 'abrirModalComboio')">
                        <div class="quick-sheet-ic" style="background:rgba(251,191,36,0.16); color:#fbbf24;"><i class="fas fa-gas-pump"></i></div>
                        <strong>Abastecer</strong>
                        <span>Lançar Comboio</span>
                    </button>
                    <button type="button" class="quick-sheet-tile" onclick="abrirAcaoRapidaApp('frota_leves', 'abrirFormChecklistFLApp')">
                        <div class="quick-sheet-ic" style="background:rgba(52,211,153,0.16); color:#34d399;"><i class="fas fa-clipboard-check"></i></div>
                        <strong>Checklist</strong>
                        <span>Frota Leve</span>
                    </button>
                    <button type="button" class="quick-sheet-tile" onclick="abrirAcaoRapidaApp('campo_controle_baterias', 'abrirModalTrocaBateriaApp')">
                        <div class="quick-sheet-ic" style="background:rgba(251,113,133,0.16); color:#fb7185;"><i class="fas fa-car-battery"></i></div>
                        <strong>Trocar Bateria</strong>
                        <span>Gruas / Campo</span>
                    </button>
                    <button type="button" class="quick-sheet-tile" onclick="navegarPara('servicos', null)">
                        <div class="quick-sheet-ic" style="background:rgba(56,189,248,0.16); color:#38bdf8;"><i class="fas fa-tools"></i></div>
                        <strong>Oficina / O.S.</strong>
                        <span>Ver apontamentos</span>
                    </button>
                </div>
            </div>
        `;
    };
})();
