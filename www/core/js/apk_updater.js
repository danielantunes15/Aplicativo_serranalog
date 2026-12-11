// ==================== core/js/apk_updater.js ====================
// Verificador de Atualização de APK fora da Play Store (via Supabase)

window.VERSAO_ATUAL_APK = '1.0.0';

function compararVersoesSemver(versaoAtual, versaoNova) {
    const a = String(versaoAtual || '0.0.0').split('.').map(n => parseInt(n, 10) || 0);
    const b = String(versaoNova || '0.0.0').split('.').map(n => parseInt(n, 10) || 0);
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) {
        const numA = a[i] || 0;
        const numB = b[i] || 0;
        if (numB > numA) return 1;  // Existe versão mais nova
        if (numB < numA) return -1; // Versão atual é maior
    }
    return 0; // Iguais
}

window.verificarAtualizacaoAPK = async function(verificacaoManual = false) {
    try {
        if (!window.supabaseClient) return;

        const { data, error } = await window.supabaseClient
            .from('app_versoes')
            .select('versao, url_apk, notas, obrigatoria')
            .eq('plataforma', 'android')
            .order('id', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (error || !data || !data.versao || !data.url_apk) {
            if (verificacaoManual && typeof Swal !== 'undefined') {
                Swal.fire({
                    icon: 'info',
                    title: 'Sem atualizações',
                    text: `Você já está na versão mais recente (v${window.VERSAO_ATUAL_APK}).`,
                    background: '#1e293b',
                    color: '#fff',
                    confirmButtonColor: '#3b82f6'
                });
            }
            return;
        }

        const temAtualizacao = compararVersoesSemver(window.VERSAO_ATUAL_APK, data.versao) > 0;

        if (!temAtualizacao) {
            if (verificacaoManual && typeof Swal !== 'undefined') {
                Swal.fire({
                    icon: 'success',
                    title: 'Aplicativo Atualizado',
                    text: `Você já está usando a última versão (v${window.VERSAO_ATUAL_APK}).`,
                    background: '#1e293b',
                    color: '#fff',
                    confirmButtonColor: '#10b981'
                });
            }
            return;
        }

        // Evita incomodar o usuário repetidamente na mesma sessão se for opcional
        const chaveIgnorada = `apk_update_ignorado_${data.versao}`;
        if (!verificacaoManual && !data.obrigatoria && sessionStorage.getItem(chaveIgnorada) === '1') {
            return;
        }

        if (typeof Swal !== 'undefined') {
            const notasHtml = data.notas
                ? `<div style="text-align:left; background:#0f172a; border:1px solid #334155; border-radius:8px; padding:12px; margin-top:12px; font-size:0.88rem; color:#cbd5e1; white-space:pre-line;">${data.notas}</div>`
                : '';

            const res = await Swal.fire({
                title: `Nova Versão Disponível (v${data.versao})`,
                html: `
                    <p style="color:#e2e8f0; margin:0;">
                        Sua versão atual é <b>v${window.VERSAO_ATUAL_APK}</b>.<br>
                        Baixe a atualização para continuar com todas as melhorias.
                    </p>
                    ${notasHtml}
                `,
                icon: 'info',
                background: '#1e293b',
                color: '#fff',
                showCancelButton: !data.obrigatoria,
                allowOutsideClick: !data.obrigatoria,
                allowEscapeKey: !data.obrigatoria,
                confirmButtonColor: '#10b981',
                cancelButtonColor: '#475569',
                confirmButtonText: '<i class="fas fa-download"></i> Baixar e Atualizar',
                cancelButtonText: 'Mais tarde'
            });

            if (res.isConfirmed) {
                window.open(data.url_apk, '_system');
                // Se for obrigatória, reabre o aviso caso o usuário volte sem instalar
                if (data.obrigatoria) {
                    setTimeout(() => window.verificarAtualizacaoAPK(false), 4000);
                }
            } else if (!data.obrigatoria) {
                sessionStorage.setItem(chaveIgnorada, '1');
            }
        }
    } catch (e) {
        console.warn('Falha ao verificar atualização do APK:', e);
    }
};

// Verifica automaticamente 2,5 segundos após abrir o app
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        window.verificarAtualizacaoAPK(false);
    }, 2500);
});