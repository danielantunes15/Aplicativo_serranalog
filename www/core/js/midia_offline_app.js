// ==================== core/js/midia_offline_app.js (COMPRESSÃO AUTOMÁTICA DE FOTOS) ====================
(function () {
    /**
     * Comprime uma imagem (File ou Blob) diretamente no aparelho antes de salvar no IndexedDB ou enviar ao Supabase.
     * Reduz fotos de 4–8 MB da câmera Android para ~120–250 KB mantendo nitidez legível para evidências.
     */
    window.comprimirImagemMobile = function (file, opcoes = {}) {
        const maxW = Number(opcoes.maxW || 1280);
        const maxH = Number(opcoes.maxH || 1280);
        const qualidade = Number(opcoes.qualidade || 0.72);
        const formato = opcoes.formato || 'image/jpeg';

        return new Promise((resolve, reject) => {
            if (!file) return reject(new Error('Arquivo de imagem não informado.'));

            const img = new Image();
            const objUrl = URL.createObjectURL(file);

            img.onload = () => {
                URL.revokeObjectURL(objUrl);
                let w = img.naturalWidth || img.width || 1024;
                let h = img.naturalHeight || img.height || 768;

                if (w > maxW || h > maxH) {
                    const ratio = Math.min(maxW / w, maxH / h);
                    w = Math.max(1, Math.round(w * ratio));
                    h = Math.max(1, Math.round(h * ratio));
                }

                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);

                canvas.toBlob((blob) => {
                    if (!blob) return reject(new Error('Falha ao comprimir imagem no aparelho.'));
                    try {
                        const origKb = Math.round((file.size || 0) / 1024);
                        const compKb = Math.round((blob.size || 0) / 1024);
                        if (origKb > 0) {
                            console.log(`[MidiaOffline] Foto comprimida: ${origKb} KB -> ${compKb} KB (${w}x${h})`);
                        }
                    } catch (_) {}
                    resolve(blob);
                }, formato, qualidade);
            };

            img.onerror = () => {
                URL.revokeObjectURL(objUrl);
                reject(new Error('Não foi possível ler a imagem selecionada.'));
            };

            img.src = objUrl;
        });
    };

    window.comprimirImagemParaDataURL = async function (file, opcoes = {}) {
        const blob = await window.comprimirImagemMobile(file, opcoes);
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Falha ao converter imagem comprimida.'));
            reader.readAsDataURL(blob);
        });
    };
})();
