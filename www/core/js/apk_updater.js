// ==================== core/js/apk_updater.js (AUTO-UPDATE OTA VIA GITHUB RELEASES) ====================
(function () {
  const GITHUB_REPO = 'danielantunes15/Aplicativo_serranalog';
  const INTERVALO_VERIFICACAO_MS = 5 * 60 * 1000; // 5 minutos

  let atualizandoAgora = false;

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

  async function verificarEAtualizarAutomaticamente(silencioso = true) {
    if (atualizandoAgora || !navigator.onLine) return;

    const updater = obterPluginUpdater();
    if (!updater) {
      // Rodando no navegador do PC (fora do APK), apenas ignora
      return;
    }

    try {
      const versaoLocal = await obterVersaoLocal();

      const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: { 'Accept': 'application/vnd.github+json' },
        cache: 'no-store'
      });

      if (!resp.ok) return;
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
      if (!assetZip || !assetZip.browser_download_url) return;

      atualizandoAgora = true;

      if (window.Swal) {
        window.Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'info',
          title: `Baixando atualização v${versaoRemota}...`,
          showConfirmButton: false,
          timer: 3500
        });
      }

      const bundle = await updater.download({
        url: assetZip.browser_download_url,
        version: versaoRemota
      });

      // Aplica a nova versão imediatamente (mantendo 100% offline no aparelho)
      await updater.set(bundle);
    } catch (err) {
      console.warn('[OTA Updater] Erro ao verificar/aplicar atualização:', err);
    } finally {
      atualizandoAgora = false;
    }
  }

  window.verificarAtualizacaoApp = verificarEAtualizarAutomaticamente;

  document.addEventListener('DOMContentLoaded', async () => {
    const updater = obterPluginUpdater();

    // Obrigatório no Capgo: avisa que o app abriu bem para não desfazer a atualização
    if (updater && typeof updater.notifyAppReady === 'function') {
      try {
        await updater.notifyAppReady();
      } catch (e) {
        console.warn('[OTA Updater] Erro no notifyAppReady:', e);
      }
    }

    setTimeout(() => verificarEAtualizarAutomaticamente(true), 2500);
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