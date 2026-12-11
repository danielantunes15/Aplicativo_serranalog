// ==================== core/js/app.js (APP MOBILE MANUTENÇÃO) ====================

window.atualizarStats = function() {
    // Mantido vazio para compatibilidade caso algum script chame atualizarStats()
};

window.initDashboard = async function() {
    const containerApp = document.getElementById('conteudo-principal');
    if (containerApp) {
        containerApp.innerHTML = `
            <div id="loadingSincronizacao" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; min-height: 55vh; text-align: center; padding: 20px;">
                <i class="fas fa-circle-notch fa-spin fa-3x" style="color: #3b82f6; margin-bottom: 18px;"></i>
                <h3 style="color: #f8fafc; font-size: 1.15rem; font-weight: 700; margin: 0 0 6px 0;">Carregando Aplicativo...</h3>
                <p style="color: #94a3b8; font-size: 0.9rem; margin: 0;">Sincronizando dados de manutenção.</p>
            </div>
        `;
    }

    try {
        if (typeof window.renderizarMenu === 'function') {
            await window.renderizarMenu();
        }
    } catch (e) {
        console.error("Erro ao inicializar menu do aplicativo:", e);
    }
};