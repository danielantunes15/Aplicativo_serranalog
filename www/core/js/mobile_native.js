// ==================== core/js/mobile_native.js ====================
// Recursos Nativos Android (Botão Voltar, StatusBar e Status de Rede)

(function () {
    // 1. Monitoramento de Conexão (Online / Offline)
    function atualizarStatusConexao() {
        const banner = document.getElementById('offlineBanner');
        if (!banner) return;
        if (navigator.onLine) {
            banner.classList.remove('visivel');
        } else {
            banner.classList.add('visivel');
        }
    }

    window.addEventListener('online', atualizarStatusConexao);
    window.addEventListener('offline', atualizarStatusConexao);
    document.addEventListener('DOMContentLoaded', atualizarStatusConexao);

    // 2. Integração com Plugins Nativos do Capacitor (quando rodando como APK)
    document.addEventListener('DOMContentLoaded', async () => {
        const Cap = window.Capacitor;
        if (!Cap || !Cap.Plugins) return;

        // Configura a barra de status do Android para combinar com o tema escuro
        try {
            if (Cap.Plugins.StatusBar) {
                await Cap.Plugins.StatusBar.setBackgroundColor({ color: '#0f172a' });
                await Cap.Plugins.StatusBar.setStyle({ style: 'DARK' });
            }
        } catch (e) {
            console.warn('StatusBar plugin indisponível:', e);
        }

        // Intercepta o botão Voltar físico/gesto do Android
        try {
            if (Cap.Plugins.App && typeof Cap.Plugins.App.addListener === 'function') {
                Cap.Plugins.App.addListener('backButton', async () => {
                    // 1º: Se houver algum alerta Swal aberto, fecha ele
                    if (typeof Swal !== 'undefined' && Swal.isVisible()) {
                        Swal.close();
                        return;
                    }

                    // 2º: Fecha modais específicos do módulo de Serviços na ordem de prioridade
                    const modalKit = document.getElementById('modalRevisaoKit');
                    if (modalKit && modalKit.style.display !== 'none' && modalKit.style.display !== '') {
                        if (typeof window.fecharModalRevisaoKit === 'function') window.fecharModalRevisaoKit();
                        else modalKit.style.display = 'none';
                        return;
                    }

                    const modalApont = document.getElementById('modalApontamentoOS');
                    if (modalApont && modalApont.style.display !== 'none' && modalApont.style.display !== '') {
                        if (typeof window.mecanicoFecharModal === 'function') window.mecanicoFecharModal();
                        else modalApont.style.display = 'none';
                        return;
                    }

                    const modalAssumir = document.getElementById('modalAssumirOS');
                    if (modalAssumir && modalAssumir.style.display !== 'none' && modalAssumir.style.display !== '') {
                        if (typeof window.fecharModalAssumirOS === 'function') window.fecharModalAssumirOS();
                        else modalAssumir.style.display = 'none';
                        return;
                    }

                    const modalFin = document.getElementById('modalFinalizarOS');
                    if (modalFin && modalFin.style.display !== 'none' && modalFin.style.display !== '') {
                        if (typeof window.fecharModalFinalizarOS === 'function') window.fecharModalFinalizarOS();
                        else modalFin.style.display = 'none';
                        return;
                    }

                    // 3º: Fecha qualquer outro modal genérico visível (ex: modais da tela de O.S.)
                    const modaisAbertos = Array.from(document.querySelectorAll('.modal-overlay, .modal-overlay-fullscreen'))
                        .filter(m => window.getComputedStyle(m).display !== 'none');

                    if (modaisAbertos.length > 0) {
                        const ultimoModal = modaisAbertos[modaisAbertos.length - 1];
                        ultimoModal.style.display = 'none';
                        ultimoModal.classList.remove('active', 'show');
                        return;
                    }

                    // 4º: Nenhum modal aberto -> pergunta se deseja sair do aplicativo
                    if (typeof Swal !== 'undefined') {
                        const res = await Swal.fire({
                            title: 'Sair do aplicativo?',
                            text: 'Deseja fechar o app Serranalog Manutenção?',
                            icon: 'question',
                            showCancelButton: true,
                            background: '#1e293b',
                            color: '#fff',
                            confirmButtonColor: '#ef4444',
                            cancelButtonColor: '#475569',
                            confirmButtonText: 'Sair',
                            cancelButtonText: 'Continuar'
                        });
                        if (res.isConfirmed) {
                            Cap.Plugins.App.exitApp();
                        }
                    } else {
                        Cap.Plugins.App.exitApp();
                    }
                });
            }
        } catch (e) {
            console.warn('App backButton plugin indisponível:', e);
        }
    });
})();