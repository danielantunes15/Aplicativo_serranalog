// ==================== core/js/apk_updater.js ====================
(function () {
  // Atualize este número sempre que compilar um novo APK
  const APP_VERSAO_ATUAL = '1.0.2';
  const INTERVALO_VERIFICACAO_MS = 5 * 60 * 1000; // 5 minutos

  let versaoDisponivel = null;
  let notasVersao = '';
  let urlApkDisponivel = '';

  function obterClienteSupabase() {
    if (window.supabaseClient) return window.supabaseClient;
    if (window.sb) return window.sb;
    if (window.supabase && typeof window.supabase.from === 'function') return window.supabase;
    return null;
  }

  function atualizarBotaoMenu(temAtualizacao, versaoNova) {
    const btnMenu = document.getElementById('btn-atualizacao-disponivel');
    const badgeVersao = document.getElementById('badge-nova-versao');

    if (!btnMenu) return;

    if (temAtualizacao) {
      btnMenu.classList.remove('hidden');
      btnMenu.style.display = 'inline-flex';
      if (badgeVersao) {
        badgeVersao.textContent = `v${versaoNova}`;
      }
    } else {
      btnMenu.classList.add('hidden');
      btnMenu.style.display = 'none';
    }
  }

  async function verificarAtualizacao(silencioso = true) {
    if (!navigator.onLine) return;

    const client = obterClienteSupabase();
    if (!client) return;

    try {
      const { data, error } = await client
        .from('app_versoes')
        .select('versao, notas, url_apk')
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data || !data.versao) {
        return;
      }

      const versaoRemota = String(data.versao).trim();
      const linkApk = data.url_apk ? String(data.url_apk).trim() : '';

      if (versaoRemota !== APP_VERSAO_ATUAL && linkApk) {
        versaoDisponivel = versaoRemota;
        notasVersao = data.notas || 'Melhorias e correções no aplicativo.';
        urlApkDisponivel = linkApk;
        atualizarBotaoMenu(true, versaoRemota);
      } else {
        versaoDisponivel = null;
        urlApkDisponivel = '';
        atualizarBotaoMenu(false, '');

        if (!silencioso && window.Swal) {
          window.Swal.fire({
            icon: 'success',
            title: 'Aplicativo atualizado',
            text: `Você já está na versão mais recente (v${APP_VERSAO_ATUAL}).`,
            confirmButtonColor: '#10b981',
            background: '#0f172a',
            color: '#f8fafc'
          });
        }
      }
    } catch (err) {
      console.warn('[Updater] Erro ao verificar versão:', err);
    }
  }

  async function baixarNovoApk() {
    if (!urlApkDisponivel) {
      if (window.Swal) {
        window.Swal.fire({
          icon: 'warning',
          title: 'Link não configurado',
          text: 'A coluna url_apk não está preenchida na tabela app_versoes.',
          background: '#0f172a',
          color: '#f8fafc'
        });
      }
      return;
    }

    if (window.Swal) {
      const res = await window.Swal.fire({
        icon: 'info',
        title: `Nova versão disponível (v${versaoDisponivel})`,
        html: `
          <p style="font-size:14px;color:#cbd5e1;margin-bottom:10px;">${notasVersao}</p>
          <p style="font-size:12px;color:#94a3b8;">Ao confirmar, o celular vai baixar o novo instalador (.apk). Abra o arquivo baixado para atualizar por cima.</p>
        `,
        showCancelButton: true,
        confirmButtonText: 'Baixar e Atualizar',
        cancelButtonText: 'Depois',
        confirmButtonColor: '#10b981',
        cancelButtonColor: '#475569',
        background: '#0f172a',
        color: '#f8fafc'
      });

      if (!res.isConfirmed) return;
    }

    // Abre o link direto do APK no navegador do Android para iniciar o download
    const novaAba = window.open(urlApkDisponivel, '_system');
    if (!novaAba) {
      const link = document.createElement('a');
      link.href = urlApkDisponivel;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }

  window.verificarAtualizacaoApp = verificarAtualizacao;
  window.aplicarAtualizacaoApp = baixarNovoApk;
  window.APP_VERSAO_ATUAL = APP_VERSAO_ATUAL;

  document.addEventListener('DOMContentLoaded', () => {
    const btnMenu = document.getElementById('btn-atualizacao-disponivel');
    if (btnMenu) {
      btnMenu.addEventListener('click', (e) => {
        e.preventDefault();
        baixarNovoApk();
      });
    }

    setTimeout(() => verificarAtualizacao(true), 2000);
    setInterval(() => verificarAtualizacao(true), INTERVALO_VERIFICACAO_MS);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      verificarAtualizacao(true);
    }
  });
})();