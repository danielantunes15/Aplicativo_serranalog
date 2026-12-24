// ==================== core/js/pull_to_refresh.js (PUXAR PARA ATUALIZAR NATIVO) ====================
(function () {
    const LIMIAR_DISPARO_PX = 72;
    const MAX_DIST_PX = 105;

    let startY = 0;
    let puxando = false;
    let distanciaAtual = 0;
    let atualizando = false;

    function obterIndicador() {
        let el = document.getElementById('appPullToRefreshPill');
        if (!el) {
            el = document.createElement('div');
            el.id = 'appPullToRefreshPill';
            el.className = 'ptr-pill';
            el.innerHTML = '<i class="fas fa-arrow-down"></i><span>Puxe para atualizar</span>';
            document.body.appendChild(el);
        }
        return el;
    }

    function modalOuCanvasAtivo() {
        // Não interfere quando há algum bottom sheet, modal, SweetAlert ou canvas de desenho aberto
        if (window.Swal && typeof window.Swal.isVisible === 'function' && window.Swal.isVisible()) return true;
        const sheets = document.querySelectorAll('.native-sheet-backdrop');
        for (const s of sheets) {
            if (s.style.display === 'flex') return true;
        }
        return false;
    }

    document.addEventListener('DOMContentLoaded', () => {
        const container = document.getElementById('conteudo-principal');
        if (!container) return;

        container.addEventListener('touchstart', (e) => {
            if (atualizando || modalOuCanvasAtivo()) return;
            if (container.scrollTop > 2) return;
            if (!e.touches || e.touches.length !== 1) return;
            if (e.target && e.target.closest('canvas, input, textarea, select, .leaflet-container')) return;

            startY = e.touches[0].clientY;
            puxando = true;
            distanciaAtual = 0;
        }, { passive: true });

        container.addEventListener('touchmove', (e) => {
            if (!puxando || atualizando) return;
            if (container.scrollTop > 2) {
                puxando = false;
                return;
            }
            const dy = e.touches[0].clientY - startY;
            if (dy <= 6) {
                const pill = document.getElementById('appPullToRefreshPill');
                if (pill) pill.classList.remove('visible');
                distanciaAtual = 0;
                return;
            }

            distanciaAtual = Math.min(MAX_DIST_PX, Math.round(dy * 0.55));
            const pill = obterIndicador();
            pill.classList.add('visible');
            pill.style.transform = `translate(-50%, ${Math.min(54, distanciaAtual - 10)}px)`;

            if (distanciaAtual >= LIMIAR_DISPARO_PX) {
                pill.classList.add('ready');
                pill.innerHTML = '<i class="fas fa-sync-alt"></i><span>Solte para atualizar</span>';
            } else {
                pill.classList.remove('ready');
                pill.innerHTML = '<i class="fas fa-arrow-down"></i><span>Puxe para atualizar</span>';
            }
        }, { passive: true });

        container.addEventListener('touchend', async () => {
            if (!puxando) return;
            puxando = false;

            const pill = document.getElementById('appPullToRefreshPill');
            if (!pill) return;

            if (distanciaAtual >= LIMIAR_DISPARO_PX && !atualizando) {
                atualizando = true;
                if (typeof window.appVibrate === 'function') window.appVibrate(18);
                pill.classList.add('loading');
                pill.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>Atualizando...</span>';
                pill.style.transform = 'translate(-50%, 16px)';

                try {
                    if (typeof window.recarregarTelaAtualApp === 'function') {
                        await window.recarregarTelaAtualApp();
                    }
                    if (typeof window.atualizarBadgeSyncGlobal === 'function') {
                        await window.atualizarBadgeSyncGlobal();
                    }
                    if (typeof window.atualizarBadgePendenciasAssinaturaApp === 'function') {
                        await window.atualizarBadgePendenciasAssinaturaApp();
                    }
                } catch (e) {
                    console.warn('[PullToRefresh] Aviso:', e);
                } finally {
                    setTimeout(() => {
                        pill.classList.remove('visible', 'ready', 'loading');
                        pill.style.transform = 'translate(-50%, -60px)';
                        atualizando = false;
                    }, 350);
                }
            } else {
                pill.classList.remove('visible', 'ready');
                pill.style.transform = 'translate(-50%, -60px)';
            }
            distanciaAtual = 0;
        }, { passive: true });
    });
})();
