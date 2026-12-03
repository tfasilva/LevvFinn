// LevvFinn - Gestão de Documentos (upload, código de barras, vinculação)
import { auth, db } from './auth.js';
import { parseBarcode, formatCurrency, uid } from './utils.js';

document.addEventListener('DOMContentLoaded', () => {
    const userUid = localStorage.getItem('userUid');
    if (!userUid) { window.location.href = 'index.html'; return; }
    init();
});

function init() {
    initDragDrop();
    initPaste();
    loadDocumentTypes();
    loadLinkedDocuments();
    document.getElementById('btnAnalisarPix')?.addEventListener('click', analisarPix);
    setTimeout(() => document.getElementById('dropZone')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
}

// Colar (Ctrl+V) imagem/arquivo direto na caixa
function initPaste() {
    const zone = document.getElementById('dropZone');
    if (!zone) return;
    zone.setAttribute('tabindex', '0');
    zone.addEventListener('paste', (e) => {
        const items = e.clipboardData?.items || [];
        const files = [];
        for (const it of items) {
            if (it.kind === 'file') files.push(it.getAsFile());
        }
        if (files.length) { e.preventDefault(); handleFileSelect(files); }
    });
}

function initDragDrop() {
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
    if (!dropZone || !fileInput) return;

    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(ev =>
        dropZone.addEventListener(ev, preventDefault, false));
    dropZone.addEventListener('drop', handleDrop, false);
    dropZone.addEventListener('click', () => fileInput.click(), false);
    fileInput.addEventListener('change', (e) => handleFileSelect(e.target.files));
}

function preventDefault(e) { e.preventDefault(); e.stopPropagation(); }
function handleDrop(e) { handleFileSelect(e.dataTransfer.files); }

async function handleFileSelect(files) {
    const maxSize = 10 * 1024 * 1024;
    const allowed = ['.pdf', '.jpg', '.png', '.docx'];

    for (const file of Array.from(files)) {
        const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
        if (!allowed.includes(ext)) { alert('Tipo não permitido: ' + ext); continue; }
        if (file.size > maxSize) { alert('Arquivo muito grande: ' + (file.size / 1024 / 1024).toFixed(2) + 'MB'); continue; }

        // Lê código de barras se for imagem e o navegador suportar BarcodeDetector
        let barcode = null;
        if (file.type.startsWith('image/') && 'BarcodeDetector' in window) {
            try {
                const bitmap = await createImageBitmap(file);
                const detector = new window.BarcodeDetector();
                const codes = await detector.detect(bitmap);
                if (codes.length) {
                    barcode = parseBarcode(codes[0].rawValue || '');
                }
            } catch (err) {
                console.warn('Falha ao ler código de barras:', err);
            }
        }

        await salvarDocumento(file, barcode);
    }
}

async function salvarDocumento(file, barcode) {
    const tipo = document.getElementById('tipoDoc')?.value || 'Outros';
    const parcela = document.getElementById('parcelaVinculo')?.value.trim() || '';
    const doc = {
        id: uid('doc_'),
        nome: file.name,
        tamanho: file.size,
        tipoMime: file.type,
        tipoDocumento: tipo,
        parcelaVinculo: parcela,
        empresaId: localStorage.getItem('empresaId') || null,
        codigoBarras: barcode?.codigoBarras || '',
        valorBoleto: barcode?.valor || null,
        vencimentoBoleto: barcode?.vencimento || '',
        uid: localStorage.getItem('userUid'),
        criadoEm: new Date().toISOString()
    };

    try {
        await db.collection('documentos').doc(doc.id).set(doc);
    } catch (e) {
        console.error('Erro ao salvar documento:', e);
    }

    if (barcode) showBarcodeResult(barcode);
    else showToast(`📎 ${file.name} anexado`);
    loadLinkedDocuments();
}

function showBarcodeResult(data) {
    const el = document.getElementById('barcodeResult');
    if (!el) return;
    const pixHtml = data.pix ? `<div>Pix: <strong>${data.pix.nome || '—'}</strong></div>` : '';
    const valorHtml = data.valor != null ? formatCurrency(data.valor) : (data.pix?.valor != null ? formatCurrency(data.pix.valor) : '—');
    const vencHtml = data.vencimento || '—';
    el.innerHTML = `
        <div style="background:var(--bg-white);border:2px solid var(--primary-color);border-radius:8px;padding:16px;margin-top:16px;max-width:460px;">
            <h4>📄 Informações da Fatura</h4>
            ${data.codigoBarras ? `<div style="font-size:18px;letter-spacing:3px;margin:10px 0;">${data.codigoBarras}</div>` : ''}
            ${pixHtml}
            <div>Valor: <strong>${valorHtml}</strong></div>
            <div>Vencimento: <strong>${vencHtml}</strong></div>
        </div>`;
}

// ===== Pix (EMV copia e cola) =====
function parsePix(payload) {
    const s = String(payload || '').replace(/\s/g, '');
    if (!s.startsWith('00016')) return null;
    const get = (id) => {
        const i = s.indexOf(id);
        if (i < 0) return null;
        const len = parseInt(s.substr(i + 2, 2));
        return s.substr(i + 4, len);
    };
    let valor = null;
    const v54 = get('54');
    if (v54) valor = parseFloat(v54);
    return {
        nome: get('59') || get('02') || '',
        cidade: get('60') || '',
        valor: valor
    };
}

function analisarPix() {
    const raw = document.getElementById('pixInput')?.value || '';
    const pix = parsePix(raw);
    if (pix) {
        showBarcodeResult({ codigoBarras: '', pix: pix, valor: pix.valor });
    } else {
        // tenta extrair código de barras de um boleto no texto
        const cb = raw.replace(/\D/g, '');
        const parsed = parseBarcode(cb.length >= 47 ? cb.slice(0, 47) : '');
        if (parsed) showBarcodeResult(parsed);
        else alert('Não foi possível identificar Pix ou código de barras no texto.');
    }
}

function showToast(msg) {
    const div = document.createElement('div');
    div.style = 'position:fixed;top:20px;right:20px;background:var(--secondary-color);color:#fff;padding:12px 16px;border-radius:8px;z-index:9999;box-shadow:0 4px 12px rgba(0,0,0,.3);';
    div.textContent = msg;
    document.body.appendChild(div);
    setTimeout(() => div.remove(), 4000);
}

function loadDocumentTypes() {
    const types = ['Fatura', 'Recibo', 'Contrato', 'Nota Fiscal', 'Boleto', 'Outros'];
    const container = document.getElementById('documentTypes');
    if (!container) return;
    container.innerHTML = types.map(t => `<div class="type-tag">${t}</div>`).join('');
}

async function loadLinkedDocuments() {
    const container = document.getElementById('linkedDocuments');
    if (!container) return;
    try {
        const snap = await db.collection('documentos')
            .where('uid', '==', localStorage.getItem('userUid'))
            .orderBy('criadoEm', 'desc').get();
        if (snap.empty) {
            container.innerHTML = '<p style="color:var(--text-medium);padding:20px;">Nenhum documento vinculado</p>';
            return;
        }
        container.innerHTML = snap.docs.map(d => {
            const x = d.data();
            return `<div class="movement-item">
                <div class="movement-info">
                    <strong>${x.nome}</strong>
                    <small>${x.tipoDocumento}${x.parcelaVinculo ? ' • Parcela ' + x.parcelaVinculo : ''}${x.codigoBarras ? ' • CB ' + x.codigoBarras : ''}</small>
                </div>
                <span class="movement-status status-pago">${(x.tamanho/1024).toFixed(0)} KB</span>
            </div>`;
        }).join('');
    } catch (e) {
        container.innerHTML = '<p style="color:var(--error-color);padding:20px;">Erro ao carregar documentos</p>';
    }
}