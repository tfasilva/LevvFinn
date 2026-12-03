// LevvFinn - Painel do Root v2 (empresas, armazenamento e auditoria)
import { auth, db, isRootUser, syncUserSessionContext } from './auth.js';
import { fetchCollectionScoped } from './firestore-helper.js';
import {
  formatDate,
  maskCNPJ,
  validateEmail,
  validateCNPJ,
  escapeHtml,
  registrarAuditoria
} from './utils.js';

const DEFAULT_LIMIT_MB = 1024;
const BYTES_PER_MB = 1024 * 1024;

let cacheEmpresas = [];
let cacheDocs = [];
let usageByEmpresa = new Map();
let isSaving = false;

document.addEventListener('DOMContentLoaded', () => {
  initRootPanel();
});

async function initRootPanel() {
  const uid = localStorage.getItem('userUid');
  if (!uid) {
    window.location.href = 'index.html';
    return;
  }

  try {
    if (auth?.currentUser) {
      await syncUserSessionContext(auth.currentUser);
    }
  } catch (err) {
    console.warn('Falha ao sincronizar contexto da sessão root:', err);
  }

  if (!isRootUser()) {
    alert('Acesso restrito ao root.');
    window.location.href = 'dashboard.html';
    return;
  }

  bindEvents();
  await loadEmpresas();
}

function bindEvents() {
  const btnNova = document.getElementById('btnNovaEmpresa');
  const btnClose = document.getElementById('modalClose');
  const btnCancelar = document.getElementById('btnCancelar');
  const formEmpresa = document.getElementById('formEmpresa');
  const cnpjInput = document.getElementById('eCnpj');
  const modal = document.getElementById('modalEmpresa');

  btnNova?.addEventListener('click', () => abrirModal());
  btnClose?.addEventListener('click', fecharModal);
  btnCancelar?.addEventListener('click', fecharModal);
  formEmpresa?.addEventListener('submit', salvarEmpresa);

  cnpjInput?.addEventListener('input', () => {
    cnpjInput.value = maskCNPJ(cnpjInput.value);
  });

  modal?.addEventListener('click', (event) => {
    if (event.target === modal) fecharModal();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modal?.style.display === 'flex') {
      fecharModal();
    }
  });
}

function fmtSize(bytes) {
  const safeBytes = Math.max(0, Number(bytes) || 0);
  if (safeBytes < 1024) return `${safeBytes} B`;
  if (safeBytes < BYTES_PER_MB) return `${(safeBytes / 1024).toFixed(0)} KB`;
  if (safeBytes < BYTES_PER_MB * 1024) return `${(safeBytes / BYTES_PER_MB).toFixed(1)} MB`;
  return `${(safeBytes / (BYTES_PER_MB * 1024)).toFixed(2)} GB`;
}

function computeStorageMap(docs) {
  const map = new Map();
  for (const doc of docs) {
    const empresaId = doc?.empresaId;
    if (!empresaId) continue;
    const size = Number(doc?.tamanho ?? doc?.size ?? doc?.tamanhoBytes ?? 0) || 0;
    map.set(empresaId, (map.get(empresaId) || 0) + size);
  }
  return map;
}

async function loadEmpresas() {
  const body = document.getElementById('empresasBody');
  if (body) {
    body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-medium);">Carregando empresas...</td></tr>';
  }

  try {
    const [empresas, docs] = await Promise.all([
      fetchCollectionScoped('empresas', {
        sortFn: (a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR')
      }),
      fetchCollectionScoped('documentos')
    ]);

    cacheEmpresas = empresas;
    cacheDocs = docs;
    usageByEmpresa = computeStorageMap(cacheDocs);
    render();
  } catch (err) {
    console.error('Erro ao carregar empresas no painel root:', err);
    if (body) {
      body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar empresas.</td></tr>';
    }
  }
}

function render() {
  const body = document.getElementById('empresasBody');
  const qtdEl = document.getElementById('qtdEmpresas');
  const totalStorageEl = document.getElementById('storageTotal');

  if (qtdEl) {
    qtdEl.textContent = String(cacheEmpresas.length);
  }

  let totalBytes = 0;

  const rowsHtml = cacheEmpresas.map((empresa) => {
    const usedBytes = usageByEmpresa.get(empresa.id) || 0;
    totalBytes += usedBytes;

    const limitMb = Math.max(1, Number(empresa.limiteArmazenamentoMB) || DEFAULT_LIMIT_MB);
    const limitBytes = limitMb * BYTES_PER_MB;
    const pct = Math.min(100, limitBytes > 0 ? (usedBytes / limitBytes) * 100 : 0);

    const barColor =
      pct > 90
        ? 'var(--error-color)'
        : pct > 70
          ? 'var(--warning-color)'
          : 'var(--secondary-color)';

    const nomeSeguro = escapeHtml(empresa.nome || '—');
    const adminSeguro = escapeHtml(empresa.adminEmail || '—');
    const cnpjFormatado = empresa.cnpj ? escapeHtml(maskCNPJ(empresa.cnpj)) : '';
    const criadoEmFmt = empresa.criadoEm ? escapeHtml(formatDate(empresa.criadoEm)) : '—';
    const idSeguro = escapeHtml(empresa.id);

    return `
      <tr>
        <td>
          <div><strong>${nomeSeguro}</strong></div>
          ${cnpjFormatado ? `<div style="font-size:0.82rem;color:var(--text-medium);">${cnpjFormatado}</div>` : ''}
        </td>
        <td>${adminSeguro}</td>
        <td>${criadoEmFmt}</td>
        <td>
          <div>${fmtSize(usedBytes)} / ${fmtSize(limitBytes)} (${pct.toFixed(1)}%)</div>
          <div class="password-strength" style="margin-top:6px;">
            <div class="password-strength-bar" style="width:${pct.toFixed(1)}%;background:${barColor};"></div>
          </div>
        </td>
        <td>
          <button type="button" class="action-btn editar" data-action="edit" data-id="${idSeguro}" title="Editar empresa">✎</button>
          <button type="button" class="action-btn excluir" data-action="del" data-id="${idSeguro}" title="Excluir empresa">✕</button>
        </td>
      </tr>
    `;
  }).join('');

  if (totalStorageEl) {
    totalStorageEl.textContent = fmtSize(totalBytes);
  }

  if (!body) return;

  body.innerHTML =
    rowsHtml ||
    '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhuma empresa cadastrada.</td></tr>';

  body.querySelectorAll('.action-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { action, id } = btn.dataset;
      if (!id) return;
      if (action === 'edit') abrirModal(id);
      if (action === 'del') excluirEmpresa(id);
    });
  });
}

function abrirModal(id = '') {
  const form = document.getElementById('formEmpresa');
  const modal = document.getElementById('modalEmpresa');
  if (!form || !modal) return;

  form.reset();
  document.getElementById('empresaId').value = id || '';
  document.getElementById('eLimite').value = String(DEFAULT_LIMIT_MB);

  if (id) {
    const empresa = cacheEmpresas.find((item) => item.id === id);
    if (empresa) {
      document.getElementById('eNome').value = empresa.nome || '';
      document.getElementById('eCnpj').value = empresa.cnpj ? maskCNPJ(empresa.cnpj) : '';
      document.getElementById('eAdmin').value = empresa.adminEmail || '';
      document.getElementById('eLimite').value = String(empresa.limiteArmazenamentoMB || DEFAULT_LIMIT_MB);
    }
  }

  modal.style.display = 'flex';
  document.getElementById('eNome')?.focus();
}

function fecharModal() {
  const modal = document.getElementById('modalEmpresa');
  if (modal) modal.style.display = 'none';
}

async function salvarEmpresa(event) {
  event.preventDefault();
  if (isSaving || !isRootUser()) return;

  const id = document.getElementById('empresaId')?.value.trim() || '';
  const nome = document.getElementById('eNome')?.value.trim() || '';
  const adminEmail = document.getElementById('eAdmin')?.value.trim().toLowerCase() || '';
  const cnpjLimpo = (document.getElementById('eCnpj')?.value || '').replace(/\D/g, '');
  const limiteRaw = parseInt(document.getElementById('eLimite')?.value, 10);
  const limiteArmazenamentoMB = Number.isFinite(limiteRaw) && limiteRaw > 0 ? limiteRaw : DEFAULT_LIMIT_MB;

  if (!nome || nome.length < 2) {
    alert('Informe o nome da empresa (mínimo de 2 caracteres).');
    return;
  }

  if (!validateEmail(adminEmail)) {
    alert('E-mail do administrador inválido.');
    return;
  }

  if (cnpjLimpo && !validateCNPJ(cnpjLimpo)) {
    alert('CNPJ inválido.');
    return;
  }

  const nowIso = new Date().toISOString();
  const rootUid = localStorage.getItem('userUid') || auth?.currentUser?.uid || '';
  const existente = id ? cacheEmpresas.find((item) => item.id === id) : null;

  const payload = {
    nome,
    cnpj: cnpjLimpo,
    adminEmail,
    limiteArmazenamentoMB,
    criadoPorRoot: existente?.criadoPorRoot || rootUid,
    atualizadoEm: nowIso
  };

  isSaving = true;
  try {
    let targetId = id;
    if (id) {
      await db.collection('empresas').doc(id).set(payload, { merge: true });
    } else {
      const ref = await db.collection('empresas').add({
        ...payload,
        criadoEm: nowIso
      });
      targetId = ref.id;
    }

    await registrarAuditoria('root_salvar_empresa', { empresaId: targetId, nome, adminEmail, limiteArmazenamentoMB });

    fecharModal();
    await loadEmpresas();
  } catch (err) {
    console.error('Erro ao salvar empresa:', err);
    alert(`Erro ao salvar empresa: ${err.message || err}`);
  } finally {
    isSaving = false;
  }
}

async function excluirEmpresa(id) {
  if (!isRootUser()) return;

  const empresa = cacheEmpresas.find((item) => item.id === id);
  const nomeEmpresa = empresa?.nome || id;
  const qtdDocsVinculados = cacheDocs.filter((d) => d.empresaId === id).length;

  const avisoExtra =
    qtdDocsVinculados > 0
      ? `\nAtenção: existem ${qtdDocsVinculados} documento(s) associados a esta empresa.`
      : '';

  if (!confirm(`Deseja realmente excluir a empresa "${nomeEmpresa}"?${avisoExtra}`)) {
    return;
  }

  try {
    await db.collection('empresas').doc(id).delete();

    await registrarAuditoria('root_excluir_empresa', { empresaId: id, nome: nomeEmpresa });

    await loadEmpresas();
  } catch (err) {
    console.error('Erro ao excluir empresa:', err);
    alert(`Erro ao excluir empresa: ${err.message || err}`);
  }
}