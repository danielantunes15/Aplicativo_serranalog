// ==================== core/js/apk_updater.js (OTA DIRETO VIA GITHUB PAGES + PROGRESSO) ====================
(function () {
  const PAGES_BASE_URL = 'https://danielantunes15.github.io/Aplicativo_serranalog';
  const INTERVALO_VERIFICACAO_MS = 5 * 60 * 1000; // 5 minutos

  let atualizandoAgora = false;
  let listenerDownloadRegistrado = false;

  function obterPluginUpdater() {
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorUpdater) {
      return window.Capacitor.Plugins.CapacitorUpdater;
    }
    return null;
  }

  async function obterVersaoLocal() {
    try {
      const resp = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!resp.ok) return '0.0.0';
      const data = await resp.json();
      return String(data.version || '0.0.0').trim();
    } catch (e) {
      return '0.0.0';
    }
  }

  // ==================== OVERLAY DE PROGRESSO NATIVO ====================
  function criarOuObterOverlayProgresso() {
    let overlay = document.getElementById('ota-progress-overlay');
    if (overlay) return overlay;

    overlay = document.createElement('div');
    overlay.id = 'ota-progress-overlay';
    overlay.style.cssText = `
      display: none;
      position: fixed;
      inset: 0;
      z-index: 999999;
      background: rgba(2, 6, 23, 0.88);
      backdrop-filter: blur(6px);
      align-items: center;
      justify-content: center;
      padding: 20px;
      font-family: 'Inter', system-ui, sans-serif;
    `;

    overlay.innerHTML = `
      <div style="background:#1e293b; border:1px solid #334155; border-radius:20px; width:100%; max-width:340px; padding:22px; text-align:center; box-shadow:0 20px 40px rgba(0,0,0,0.5);">
        <div style="width:52px; height:52px; border-radius:16px; background:rgba(16,185,129,0.16); color:#10b981; display:flex; align-items:center; justify-content:center; font-size:1.5rem; margin:0 auto 14px auto;">
          <i id="ota-icon" class="fas fa-cloud-download-alt"></i>
        </div>
        <h3 id="ota-title" style="margin:0 0 6px 0; color:#f8fafc; font-size:1.05rem; font-weight:800;">Atualizando Aplicativo</h3>
        <p id="ota-subtitle" style="margin:0 0 16px 0; color:#94a3b8; font-size:0.82rem;">Preparando download...</p>

        <div style="width:100%; height:10px; background:#0f172a; border-radius:999px; overflow:hidden; border:1px solid #334155; margin-bottom:8px;">
          <div id="ota-bar" style="width:0%; height:100%; background:linear-gradient(90deg, #10b981, #34d399); border-radius:999px; transition:width 0.2s ease;"></div>
        </div>
        <div id="ota-percent" style="color:#34d399; font-size:0.85rem; font-weight:800;">0%</div>
      </div>
    `;

    document.body.appendChild(overlay);
    return overlay;
  }

  function mostrarProgresso(titulo, subtitulo, percentual) {
    const overlay = criarOuObterOverlayProgresso();
    overlay.style.display = 'flex';

    const elTitle = document.getElementById('ota-title');
    const elSub = document.getElementById('ota-subtitle');
    const elBar = document.getElementById('ota-bar');
    const elPct = document.getElementById('ota-percent');

    if (elTitle && titulo) elTitle.textContent = titulo;
    if (elSub && subtitulo) elSub.textContent = subtitulo;
    if (typeof percentual === 'number') {
      const pct = Math.max(0, Math.min(100, Math.round(percentual)));
      if (elBar) elBar.style.width = pct + '%';
      if (elPct) elPct.textContent = pct + '%';
    }
  }

  function esconderProgresso() {
    const overlay = document.getElementById('ota-progress-overlay');
    if (overlay) overlay.style.display = 'none';
  }

  function registrarListenerProgresso(updater) {
    if (listenerDownloadRegistrado || !updater || typeof updater.addListener !== 'function') return;
    listenerDownloadRegistrado = true;

    try {
      updater.addListener('download', (info) => {
        if (info && typeof info.percent === 'number') {
          mostrarProgresso(null, 'Baixando arquivos da nova versão...', info.percent);
        }
      });
    } catch (e) {
      console.warn('[OTA Updater] Listener de progresso indisponível:', e);
    }
  }

  async function baixarBundleComFallback(updater, versaoRemota) {
    const zipLimpo = `${PAGES_BASE_URL}/dist.zip`;
    const zipComQuery = `${zipLimpo}?v=${encodeURIComponent(versaoRemota)}&t=${Date.now()}`;

    try {
      return await updater.download({
        url: zipLimpo,
        version: versaoRemota
      });
    } catch (errLimpo) {
      console.warn('[OTA Updater] Download sem query falhou, tentando com query:', errLimpo);
      return await updater.download({
        url: zipComQuery,
        version: versaoRemota
      });
    }
  }

  // ==================== VERIFICAÇÃO E DOWNLOAD DIRETO DO PAGES ====================
  async function verificarEAtualizarAutomaticamente(silencioso = true) {
    if (atualizandoAgora || !navigator.onLine) return;

    const updater = obterPluginUpdater();
    if (!updater) return;

    registrarListenerProgresso(updater);

    try {
      const versaoLocal = await obterVersaoLocal();

      const resp = await fetch(`${PAGES_BASE_URL}/version.json?t=${Date.now()}`, {
        cache: 'no-store'
      });

      if (!resp.ok) {
        if (!silencioso && window.Swal) {
          window.Swal.fire({
            icon: 'warning',
            title: 'Versão remota indisponível',
            text: `Não foi possível ler version.json no GitHub Pages (status ${resp.status}).`,
            background: '#0f172a',
            color: '#f8fafc'
          });
        }
        return;
      }

      const remotoData = await resp.json();
      const versaoRemota = String(remotoData.version || '').trim();

      if (!versaoRemota || versaoRemota === versaoLocal) {
        if (!silencioso && window.Swal) {
          window.Swal.fire({
            icon: 'success',
            title: 'Aplicativo atualizado',
            text: `Você já está na versão mais recente (v${versaoLocal}).`,
            confirmButtonColor: '#10b981',
            background: '#0f172a',
            color: '#f8fafc'
          });
        }
        return;
      }

      atualizandoAgora = true;
      mostrarProgresso(`Atualizando para v${versaoRemota}`, 'Baixando pacote direto do servidor...', 8);

      const bundle = await baixarBundleComFallback(updater, versaoRemota);

      mostrarProgresso(`Atualizando para v${versaoRemota}`, 'Aplicando melhorias e reiniciando...', 100);
      await new Promise(resolve => setTimeout(resolve, 600));
      await updater.set(bundle);
    } catch (err) {
      esconderProgresso();
      console.error('[OTA Updater] Erro:', err);
      const zipUrl = `${PAGES_BASE_URL}/dist.zip`;
      if (window.Swal) {
        window.Swal.fire({
          icon: 'error',
          title: 'Falha na atualização',
          html: `<p style="margin:0 0 8px 0;">${String(err && err.message ? err.message : err)}</p><p style="margin:0;font-size:0.82rem;color:#94a3b8;">Se o download interno continuar falhando, baixe o APK mais recente no GitHub Actions ou teste o pacote no navegador.</p>`,
          showCancelButton: true,
          confirmButtonText: 'Abrir dist.zip no navegador',
          cancelButtonText: 'OK',
          confirmButtonColor: '#10b981',
          cancelButtonColor: '#ef4444',
          background: '#0f172a',
          color: '#f8fafc'
        }).then((res) => {
          if (res.isConfirmed) {
            window.open(zipUrl, '_blank');
          }
        });
      }
    } finally {
      atualizandoAgora = false;
    }
  }

  window.verificarAtualizacaoApp = verificarEAtualizarAutomaticamente;

  document.addEventListener('DOMContentLoaded', async () => {
    const updater = obterPluginUpdater();

    if (updater && typeof updater.notifyAppReady === 'function') {
      try {
        await updater.notifyAppReady();
      } catch (e) {
        console.warn('[OTA Updater] Erro no notifyAppReady:', e);
      }
    }

    const btnMenu = document.getElementById('btn-atualizacao-disponivel');
    if (btnMenu) {
      btnMenu.addEventListener('click', (e) => {
        e.preventDefault();
        verificarEAtualizarAutomaticamente(false);
      });
    }

    setTimeout(() => verificarEAtualizarAutomaticamente(true), 2000);
    setInterval(() => verificarEAtualizarAutomaticamente(true), INTERVALO_VERIFICACAO_MS);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      verificarEAtualizarAutomaticamente(true);
    }
  });

  window.addEventListener('online', () => {
    verificarEAtualizarAutomaticamente(true);
  });
})();