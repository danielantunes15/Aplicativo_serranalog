(function () {
  // Altere este número sempre que subir uma atualização nova no GitHub
  const APP_VERSAO_ATUAL = '1.0.2';
  const INTERVALO_VERIFICACAO_MS = 5 * 60 * 1000; // 5 minutos

  let versaoDisponivel = null;
  let notasVersao = '';

  function obterClienteSupabase() {
    if (window.supabaseClient) return window.supabaseClient;
    if (window.sb) return window.sb;
    if (window.supabase && typeof window.supabase.from === 'function') return window.supabase;
    return null;
  }

  function atualizarBotaoMenu(temAtualizacao, versaoNova) {
    const btnMenu = document.getElementById('btn-atualizacao-disponivel');
    const badgeVersao = document.getElementById('badge-nova-versao');

    if (btnMenu) {
      if (temAtualizacao) {
        btnMenu.classList.remove('hidden');
        btnMenu.style.display = 'flex';
        if (badgeVersao) {
          badgeVersao.textContent = `v${versaoNova}`;
        }
      } else {
        btnMenu.classList.add('hidden');
        btnMenu.style.display = 'none';
      }
    }
  }

  async function verificarAtualizacao(silencioso = true) {
    const client = obterClienteSupabase();
    if (!client) {
      return;
    }

    try {
      const { data, error } = await client
        .from('app_versoes')
        .select('versao, notas')
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data || !data.versao) {
        return;
      }

      const versaoRemota = String(data.versao).trim();

      if (versaoRemota !== APP_VERSAO_ATUAL) {
        versaoDisponivel = versaoRemota;
        notasVersao = data.notas || 'Melhorias e correções no sistema.';
        atualizarBotaoMenu(true, versaoRemota);
      } else {
        versaoDisponivel = null;
        atualizarBotaoMenu(false, '');

        if (!silencioso && window.Swal) {
          window.Swal.fire({
            icon: 'success',
            title: 'Aplicativo atualizado',
            text: `Você já está usando a versão mais recente (v${APP_VERSAO_ATUAL}).`,
            confirmButtonColor: '#16a34a',
            background: '#0f172a',
            color: '#f8fafc'
          });
        }
      }
    } catch (err) {
      console.warn('[Updater] Erro ao verificar versão:', err);
    }
  }

  async function aplicarAtualizacao() {
    const novaVersao = versaoDisponivel || 'nova';

    if (window.Swal) {
      const resultado = await window.Swal.fire({
        icon: 'info',
        title: `Atualização disponível (v${novaVersao})`,
        html: `<p style="font-size:14px;color:#cbd5e1;margin-top:6px;">${notasVersao}</p>`,
        showCancelButton: true,
        confirmButtonText: 'Atualizar agora',
        cancelButtonText: 'Depois',
        confirmButtonColor: '#16a34a',
        cancelButtonColor: '#475569',
        background: '#0f172a',
        color: '#f8fafc'
      });

      if (!resultado.isConfirmed) return;

      window.Swal.fire({
        title: 'Atualizando...',
        text: 'Baixando a nova versão do sistema.',
        allowOutsideClick: false,
        didOpen: () => window.Swal.showLoading(),
        background: '#0f172a',
        color: '#f8fafc'
      });
    }

    try {
      // Limpa caches de Service Worker / Cache API se existirem
      if ('caches' in window) {
        const chaves = await caches.keys();
        await Promise.all(chaves.map((chave) => caches.delete(chave)));
      }

      if ('serviceWorker' in navigator) {
        const registros = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registros.map((reg) => reg.unregister()));
      }
    } catch (err) {
      console.warn('[Updater] Aviso ao limpar cache:', err);
    }

    // Recarrega forçando busca nova no servidor (sem cache)
    const url = new URL(window.location.href);
    url.searchParams.set('v', novaVersao);
    url.searchParams.set('t', Date.now().toString());
    window.location.replace(url.toString());
  }

  // Expõe funções globais para o botão do menu
  window.verificarAtualizacaoApp = verificarAtualizacao;
  window.aplicarAtualizacaoApp = aplicarAtualizacao;
  window.APP_VERSAO_ATUAL = APP_VERSAO_ATUAL;

  document.addEventListener('DOMContentLoaded', () => {
    const btnMenu = document.getElementById('btn-atualizacao-disponivel');
    if (btnMenu) {
      btnMenu.addEventListener('click', (e) => {
        e.preventDefault();
        aplicarAtualizacao();
      });
    }

    // Aguarda 2s para garantir que o cliente Supabase já foi inicializado
    setTimeout(() => verificarAtualizacao(true), 2000);
    setInterval(() => verificarAtualizacao(true), INTERVALO_VERIFICACAO_MS);
  });

  // Verifica novamente quando o usuário volta para o app
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      verificarAtualizacao(true);
    }
  });
})();