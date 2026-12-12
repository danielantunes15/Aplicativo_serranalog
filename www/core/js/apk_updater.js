// ==================== core/js/apk_updater.js (OTA COM BARRA DE PROGRESSO REAL) ====================
(function () {
  const GITHUB_REPO = 'danielantunes15/Aplicativo_serranalog';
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

  // ==================== VERIFICAÇÃO E DOWNLOAD ====================
  async function verificarEAtualizarAutomaticamente(silencioso = true) {
    if (atualizandoAgora || !navigator.onLine) return;

    const updater = obterPluginUpdater();
    if (!updater) return;

    registrarListenerProgresso(updater);

    try {
      const versaoLocal = await obterVersaoLocal();

      const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: { 'Accept': 'application/vnd.github+json' },
        cache: 'no-store'
      });

      if (!resp.ok) {
        if (!silencioso && window.Swal) {
          window.Swal.fire({
            icon: 'warning',
            title: 'Não foi possível verificar',
            text: `GitHub retornou erro ${resp.status}. Verifique se o repositório é público e possui uma Release publicada.`,
            background: '#0f172a',
            color: '#f8fafc'
          });
        }
        return;
      }

      const release = await resp.json();
      const tag = String(release.tag_name || '').trim();
      const versaoRemota = tag.replace(/^v/i, '');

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

      const assets = Array.isArray(release.assets) ? release.assets : [];
      const assetZip = assets.find(a => a.name === 'dist.zip');
      if (!assetZip || !assetZip.browser_download_url) {
        if (!silencioso && window.Swal) {
          window.Swal.fire({
            icon: 'warning',
            title: 'Pacote não encontrado',
            text: `A versão v${versaoRemota} foi encontrada, mas o arquivo dist.zip não está anexado na Release.`,
            background: '#0f172a',
            color: '#f8fafc'
          });
        }
        return;
      }

      atualizandoAgora = true;
      mostrarProgresso(`Atualizando para v${versaoRemota}`, 'Conectando ao servidor...', 5);

      const bundle = await updater.download({
        url: assetZip.browser_download_url,
        version: versaoRemota
      });

      mostrarProgresso(`Atualizando para v${versaoRemota}`, 'Aplicando melhorias e reiniciando...', 100);

      // Pequena pausa para o usuário ver 100% antes de recarregar
      await new Promise(resolve => setTimeout(resolve, 600));
      await updater.set(bundle);
    } catch (err) {
      esconderProgresso();
      console.error('[OTA Updater] Erro:', err);
      if (window.Swal) {
        window.Swal.fire({
          icon: 'error',
          title: 'Falha na atualização',
          text: String(err && err.message ? err.message : err),
          confirmButtonColor: '#ef4444',
          background: '#0f172a',
          color: '#f8fafc'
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