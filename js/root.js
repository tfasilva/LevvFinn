// LevvFinn - Painel do Root (empresas, armazenamento)
import { auth, db } from './auth.js';
import { formatDate, maskCNPJ, validateEmail, validateCNPJ, escapeHtml } from './utils.js';

const ROOT_EMAIL = 'tfasilva92@gmail.com';
const DEFAULT_LIMIT_MB = 1024;

let cacheEmpresas = [];
let cacheDocs = [];

document.addEventListener('DOMContentLoaded', () => {
    const email = localStorage.getItem('userEmail');
    if (email !== ROOT_EMAIL) { alert('Acesso restrito ao root.'); window.location.href = 'dashboard.html'; return; }
    if (!localStorage.getItem('userUid')) { window.location.href = 'index.html'; return; }
    initEventListeners();
    loadEmpresas();
});

function initEventListeners() {
    document.getElementById('btnNovaEmpresa')?.addEventListener('click', () => abrirModal());
    document.getElementById('modalClose')?.addEventListener('click', fecharModal);
    document.getElementById('btnCancelar')?.addEventListener('click', fecharModal);
    document.getElementById('formEmpresa')?.addEventListener('submit', salvarEmpresa);

    const cnpj = document.getElementById('eCnpj');
    cnpj?.addEventListener('input', () => cnpj.value = maskCNPJ(cnpj.value));
}

function fmtSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
    return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

async function loadEmpresas() {
    try {
        const uid = localStorage.getItem('userUid');
        const [es, ds] = await Promise.all([
            db.collection('empresas').where('criadoPorRoot', '==', uid).get(),
            db.collection('documentos').limit(500).get()
        ]);
        cacheEmpresas = es.docs.map(d => ({ id: d.id, ...d.data() }));
        cacheDocs = ds.docs.map(d => ({ id: d.id, ...d.data() }));
        render();
    } catch (e) {
        console.error(e);
        document.getElementById('empresasBody').innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar</td></tr>';
    }
}

function render() {
    const body = document.getElementById('empresasBody');
    document.getElementById('qtdEmpresas').textContent = cacheEmpresas.length;

    let totalBytes = 0;
    const rows = cacheEmpresas.map(e => {
        const used = cacheDocs.filter(d => d.empresaId === e.id).reduce((s, d) => s + (Number(d.tamanho) || 0), 0);
        totalBytes += used;
        const limitBytes = (Number(e.limiteArmazenamentoMB) || DEFAULT_LIMIT_MB) * 1024 * 1024;
        const pct = Math.min(100, limitBytes ? (used / limitBytes) * 100 : 0);
        const cor = pct > 90 ? 'var(--error-color)' : pct > 70 ? 'var(--warning-color)' : 'var(--secondary-color)';
        return `<tr>
            <td>${escapeHtml(e.nome) || '—'}</td>
            <td>${escapeHtml(e.adminEmail) || '—'}</td>
            <td>${formatDate(e.criadoEm)}</td>
            <td>
                <div>${fmtSize(used)} / ${fmtSize(limitBytes)}</div>
                <div class="password-strength" style="margin-top:6px;"><div class="password-strength-bar" style="width:${pct}%;background:${cor};"></div></div>
            </td>
            <td>
                <button class="action-btn editar" data-a="edit" data-id="${e.id}" title="Editar">✎</button>
                <button class="action-btn excluir" data-a="del" data-id="${e.id}" title="Excluir">✕</button>
            </td>
        </tr>`;
    }).join('');
    document.getElementById('storageTotal').textContent = fmtSize(totalBytes);
    body.innerHTML = rows || '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhuma empresa cadastrada</td></tr>';

    body.querySelectorAll('.action-btn').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.a === 'edit') abrirModal(b.dataset.id); else excluir(b.dataset.id);
    }));
}

function abrirModal(id) {
    document.getElementById('formEmpresa').reset();
    document.getElementById('empresaId').value = id || '';
    document.getElementById('eLimite').value = DEFAULT_LIMIT_MB;
    if (id) {
        const e = cacheEmpresas.find(x => x.id === id);
        if (e) {
            document.getElementById('eNome').value = e.nome || '';
            document.getElementById('eCnpj').value = e.cnpj || '';
            document.getElementById('eAdmin').value = e.adminEmail || '';
            document.getElementById('eLimite').value = e.limiteArmazenamentoMB || DEFAULT_LIMIT_MB;
        }
    }
    document.getElementById('modalEmpresa').style.display = 'flex';
}
function fecharModal() { document.getElementById('modalEmpresa').style.display = 'none'; }

async function salvarEmpresa(e) {
    e.preventDefault();
    const id = document.getElementById('empresaId').value;
    const adminEmail = document.getElementById('eAdmin').value.trim();
    const cnpj = document.getElementById('eCnpj').value.replace(/\D/g, '');
    if (!validateEmail(adminEmail)) { alert('E-mail do administrador inválido.'); return; }
    if (cnpj && !validateCNPJ(cnpj)) { alert('CNPJ inválido.'); return; }

    const data = {
        nome: document.getElementById('eNome').value.trim(),
        cnpj: cnpj,
        adminEmail: adminEmail,
        limiteArmazenamentoMB: parseInt(document.getElementById('eLimite').value) || DEFAULT_LIMIT_MB,
        criadoPorRoot: localStorage.getItem('userUid'),
        atualizadoEm: new Date().toISOString()
    };
    try {
        if (id) await db.collection('empresas').doc(id).set(data, { merge: true });
        else await db.collection('empresas').add({ ...data, criadoEm: new Date().toISOString() });
        fecharModal();
        await loadEmpresas();
    } catch (err) { alert('Erro: ' + err.message); }
}

async function excluir(id) {
    if (!confirm('Excluir esta empresa?')) return;
    try { await db.collection('empresas').doc(id).delete(); await loadEmpresas(); }
    catch (e) { alert('Erro: ' + e.message); }
}