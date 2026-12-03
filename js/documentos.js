// LevvFinn - Gestão de Documentos v2 (upload, código de barras, Pix EMV e vinculação)
import { auth, db, syncUserSessionContext } from './auth.js';
import { fetchCollectionScoped } from './firestore-helper.js';
import {
  parseBarcode,
  formatCurrency,
  formatDate,
  uid,
  escapeHtml,
  registrarAuditoria
} from './utils.js';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.docx'];
const DEFAULT_DOC_TYPES = ['Fatura', 'Recibo', 'Contrato', 'Nota Fiscal', 'Boleto', 'Outros'];

let isUploadingDoc = false;

document.addEventListener('DOMContentLoaded', () => {
  initDocumentosV2();
});

async function initDocumentosV2() {
  const userUid = localStorage.getItem('userUid');
  if (!userUid) {
    window.location.href = 'index.html';
    return;
  }

  try {
    if (auth?.currentUser) {
      await syncUserSessionContext(auth.currentUser);
    }
  } catch (err) {
    console.warn('Falha ao sincronizar sessão em documentos_v2:', err);
  }

  bindEvents();
  await Promise.all([loadDocumentTypes(), loadLinkedDocuments()]);

  setTimeout(() => {
    document.getElementById('dropZone')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 200);
}

function bindEvents() {
  initDragDrop();
  initPaste();

  document.getElementById('btnAnalisarPix')?.addEventListener('click', analisarPix);
  document.getElementById('btnAddTipoDoc')?.addEventListener('click', addTipoDoc);

  document.getElementById('novoTipoDoc')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addTipoDoc();
    }
  });
}

function initPaste() {
  const zone = document.getElementById('dropZone');
  if (!zone) return;

  zone.setAttribute('tabindex', '0');
  zone.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items || [];
    const files = [];

    for (const item of items) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }

    if (files.length > 0) {
      e.preventDefault();
      handleFileSelect(files);
    }
  });
}

function initDragDrop() {
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');
  if (!dropZone || !fileInput) return;

  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach((ev) => {
    dropZone.addEventListener(ev, preventDefault, false);
  });

  dropZone.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (files?.length) handleFileSelect(files);
  }, false);

  dropZone.addEventListener('click', () => fileInput.click(), false);

  fileInput.addEventListener('change', (e) => {
    if (e.target.files?.length) {
      handleFileSelect(e.target.files);
      fileInput.value = '';
    }
  });
}

function preventDefault(e) {
  e.preventDefault();
  e.stopPropagation();
}

function getFileExtension(filename = '') {
  const dotIndex = filename.lastIndexOf('.');
  return dotIndex >= 0 ? filename.slice(dotIndex).toLowerCase() : '';
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

async function detectBarcodeFromImage(file) {
  if (!file?.type?.startsWith('image/') || !('BarcodeDetector' in window)) {
    return null;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const detector = new window.BarcodeDetector();
    const codes = await detector.detect(bitmap);
    bitmap.close?.();

    if (codes?.length) {
      return parseBarcode(codes[0].rawValue || '');
    }
  } catch (err) {
    console.warn('Falha ao detectar código de barras na imagem:', err);
  }

  return null;
}

async function handleFileSelect(files) {
  if (isUploadingDoc) return;
  isUploadingDoc = true;

  try {
    for (const file of Array.from(files)) {
      const ext = getFileExtension(file.name);
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        alert(`Tipo de arquivo não permitido: ${ext || 'desconhecido'}`);
        continue;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        alert(`Arquivo muito grande (${(file.size / 1024 / 1024).toFixed(2)} MB). Limite: 10 MB.`);
        continue;
      }

      const barcode = await detectBarcodeFromImage(file);
      await salvarDocumento(file, barcode);
    }
  } finally {
    isUploadingDoc = false;
  }
}

async function salvarDocumento(file, barcode) {
  const tipo = document.getElementById('tipoDoc')?.value || 'Outros';
  const parcela = document.getElementById('parcelaVinculo')?.value.trim() || '';
  const empresaId = localStorage.getItem('empresaId') || null;
  const userUid = localStorage.getItem('userUid') || auth?.currentUser?.uid || '';
  const nowIso = new Date().toISOString();

  const novoDoc = {
    id: uid('doc_'),
    nome: file.name,
    tamanho: file.size,
    tipoMime: file.type || 'application/octet-stream',
    tipoDocumento: tipo,
    parcelaVinculo: parcela,
    empresaId,
    codigoBarras: barcode?.codigoBarras || '',
    valorBoleto: barcode?.valor ?? null,
    vencimentoBoleto: barcode?.vencimento || '',
    uid: userUid,
    criadoEm: nowIso
  };

  try {
    await db.collection('documentos').doc(novoDoc.id).set(novoDoc);

    await registrarAuditoria('upload_documento', { documentoId: novoDoc.id, nome: novoDoc.nome, tamanho: novoDoc.tamanho, tipoDocumento: novoDoc.tipoDocumento, empresaId });

    if (barcode) {
      showBarcodeResult(barcode);
    } else {
      showToast(`📎 ${file.name} anexado com sucesso`);
    }

    await loadLinkedDocuments();
  } catch (err) {
    console.error('Erro ao salvar documento:', err);
    alert(`Erro ao salvar documento: ${err.message || err}`);
  }
}

function showBarcodeResult(data) {
  const el = document.getElementById('barcodeResult');
  if (!el) return;

  const valorNum = data?.valor != null ? Number(data.valor) : (data?.pix?.valor != null ? Number(data.pix.valor) : null);
  const valorHtml = Number.isFinite(valorNum) ? formatCurrency(valorNum) : '—';
  const vencHtml = data?.vencimento ? escapeHtml(data.vencimento) : '—';
  const pixNome = data?.pix?.nome ? escapeHtml(data.pix.nome) : '';
  const pixChave = data?.pix?.chave ? escapeHtml(data.pix.chave) : '';
  const pixCidade = data?.pix?.cidade ? escapeHtml(data.pix.cidade) : '';
  const codBarras = data?.codigoBarras ? escapeHtml(data.codigoBarras) : '';

  el.innerHTML = `
    <div style="background:var(--bg-white);border:2px solid var(--primary-color);border-radius:8px;padding:16px;margin-top:16px;max-width:520px;">
      <h4>📄 Informações Identificadas</h4>
      ${codBarras ? `<div style="font-size:16px;letter-spacing:2px;margin:10px 0;word-break:break-all;">${codBarras}</div>` : ''}
      ${pixNome ? `<div>Recebedor Pix: <strong>${pixNome}</strong></div>` : ''}
      ${pixChave ? `<div>Chave Pix: <strong>${pixChave}</strong></div>` : ''}
      ${pixCidade ? `<div>Cidade: <strong>${pixCidade}</strong></div>` : ''}
      <div>Valor: <strong>${valorHtml}</strong></div>
      <div>Vencimento: <strong>${vencHtml}</strong></div>
    </div>
  `;
}

// ===== Pix EMV (BR Code / Copia e Cola) =====
function parseTlvFields(payload) {
  const fields = new Map();
  let index = 0;

  while (index + 4 <= payload.length) {
    const id = payload.slice(index, index + 2);
    const len = parseInt(payload.slice(index + 2, index + 4), 10);
    if (!Number.isFinite(len) || len < 0 || index + 4 + len > payload.length) {
      break;
    }
    const value = payload.slice(index + 4, index + 4 + len);
    fields.set(id, value);
    index += 4 + len;
  }

  return fields;
}

function parsePix(payload) {
  const clean = String(payload || '').replace(/\s+/g, '');
  if (!clean.startsWith('000201')) return null;

  const rootFields = parseTlvFields(clean);
  if (!rootFields.has('00') || !rootFields.has('63')) return null;

  const merchantInfoRaw = rootFields.get('26') || '';
  const merchantSubFields = merchantInfoRaw ? parseTlvFields(merchantInfoRaw) : new Map();

  const rawValor = rootFields.get('54');
  const parsedValor = rawValor ? parseFloat(rawValor) : null;

  return {
    chave: merchantSubFields.get('01') || '',
    nome: rootFields.get('59') || '',
    cidade: rootFields.get('60') || '',
    valor: Number.isFinite(parsedValor) ? parsedValor : null
  };
}

function analisarPix() {
  const raw = document.getElementById('pixInput')?.value || '';
  const pix = parsePix(raw);

  if (pix) {
    showBarcodeResult({ codigoBarras: '', pix, valor: pix.valor });
    return;
  }

  const digits = raw.replace(/\D/g, '');
  const parsedBoleto = parseBarcode(digits.length >= 44 ? digits : '');
  if (parsedBoleto) {
    showBarcodeResult(parsedBoleto);
  } else {
    alert('Não foi possível identificar um Pix válido ou código de barras no texto.');
  }
}

function showToast(msg) {
  const div = document.createElement('div');
  div.style.cssText = 'position:fixed;top:20px;right:20px;background:var(--secondary-color);color:#fff;padding:12px 16px;border-radius:8px;z-index:9999;box-shadow:0 4px 12px rgba(0,0,0,.3);';
  div.textContent = msg;
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 4000);
}

async function loadDocumentTypes() {
  const container = document.getElementById('documentTypes');
  if (!container) return;

  try {
    const customTypes = await fetchCollectionScoped('tiposDocumento', {
      sortFn: (a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR')
    });

    const items = customTypes.length > 0
      ? customTypes.map((t) => ({ id: t.id, nome: t.nome || 'Outros', deletable: true }))
      : DEFAULT_DOC_TYPES.map((nome) => ({ id: '', nome, deletable: false }));

    container.innerHTML = items.map((item) => `
      <div class="type-tag" style="display:inline-flex;align-items:center;gap:6px;margin:4px;">
        <span>${escapeHtml(item.nome)}</span>
        ${item.deletable && item.id
          ? `<button type="button" data-action="delete-type" data-id="${escapeHtml(item.id)}" style="border:none;background:none;cursor:pointer;color:var(--error-color);" title="Excluir tipo">✕</button>`
          : ''}
      </div>
    `).join('');

    container.querySelectorAll('[data-action="delete-type"]').forEach((btn) => {
      btn.addEventListener('click', () => excluirTipoDoc(btn.dataset.id));
    });
  } catch (err) {
    console.error('Erro ao carregar tipos de documento:', err);
  }
}

async function addTipoDoc() {
  const input = document.getElementById('novoTipoDoc');
  const nome = input?.value.trim() || '';
  if (!nome) return;

  const empresaId = localStorage.getItem('empresaId') || null;
  const userUid = localStorage.getItem('userUid') || auth?.currentUser?.uid || '';

  try {
    await db.collection('tiposDocumento').add({
      uid: userUid,
      empresaId,
      nome,
      criadoEm: new Date().toISOString()
    });

    if (input) input.value = '';
    await loadDocumentTypes();
  } catch (err) {
    alert(`Erro ao adicionar tipo: ${err.message || err}`);
  }
}

async function excluirTipoDoc(id) {
  if (!id || !confirm('Excluir este tipo de documento?')) return;

  try {
    await db.collection('tiposDocumento').doc(id).delete();
    await loadDocumentTypes();
  } catch (err) {
    alert(`Erro ao excluir tipo: ${err.message || err}`);
  }
}

async function loadLinkedDocuments() {
  const container = document.getElementById('linkedDocuments');
  const resumo = document.getElementById('docResumo');
  if (!container) return;

  try {
    const docs = await fetchCollectionScoped('documentos', {
      sortFn: (a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || ''))
    });

    if (!docs.length) {
      container.innerHTML = '<p style="color:var(--text-medium);padding:20px;">Nenhum documento vinculado</p>';
      if (resumo) resumo.innerHTML = '';
      return;
    }

    const counts = new Map();
    for (const d of docs) {
      const t = d.tipoDocumento || 'Outros';
      counts.set(t, (counts.get(t) || 0) + 1);
    }

    if (resumo) {
      const cardsHtml = Array.from(counts.entries()).map(([tipo, qtd]) => `
        <div class="kpi-card">
          <div class="kpi-header"><span>${escapeHtml(tipo)}</span></div>
          <div class="kpi-setup">${qtd}</div>
        </div>
      `).join('');

      resumo.innerHTML = `${cardsHtml}
        <div class="kpi-card">
          <div class="kpi-header"><span>Total</span></div>
          <div class="kpi-setup">${docs.length}</div>
        </div>
      `;
    }

    container.innerHTML = docs.map((x) => {
      const detalhes = [
        x.tipoDocumento || 'Outros',
        x.parcelaVinculo ? `Parcela ${escapeHtml(x.parcelaVinculo)}` : '',
        x.codigoBarras ? `CB ${escapeHtml(x.codigoBarras)}` : '',
        x.criadoEm ? escapeHtml(formatDate(x.criadoEm)) : ''
      ].filter(Boolean).join(' • ');

      return `
        <div class="movement-item">
          <div class="movement-info">
            <strong>${escapeHtml(x.nome || 'Documento')}</strong>
            <small>${detalhes}</small>
          </div>
          <span class="movement-status status-pago">${escapeHtml(formatBytes(x.tamanho))}</span>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('Erro ao carregar documentos:', err);
    container.innerHTML = '<p style="color:var(--error-color);padding:20px;">Erro ao carregar documentos</p>';
  }
}