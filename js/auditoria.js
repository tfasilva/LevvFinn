// LevvFinn - Auditoria v2
import { auth, db, isRootUser } from './auth.js';
import { fetchCollectionScoped } from './firestore-helper.js';
import { formatDate, toISODate, escapeHtml, toCSVCell } from './utils.js';
import { initPage } from './common.js';

let registros = [];

document.addEventListener('DOMContentLoaded', async () => {
  if (!await initPage()) return;
  document.getElementById('btnExport')?.addEventListener('click', exportar);
  loadAuditoria();
});

async function loadAuditoria() {
  const body = document.getElementById('auditoriaBody');
  try {
    registros = await fetchCollectionScoped('auditoria', {
      sortFn: (a, b) => new Date(b.dataHora || b.criadoEm || 0) - new Date(a.dataHora || a.criadoEm || 0)
    });
    renderAuditoria();
  } catch (e) {
    console.error('Erro ao carregar auditoria:', e);
    if (body) {
      body.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar (ou sem permissão)</td></tr>';
    }
  }
}

function renderAuditoria() {
  const body = document.getElementById('auditoriaBody');
  if (!body) return;
  if (!registros.length) {
    body.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum registro</td></tr>';
    return;
  }
  const cores = {
    create: 'status-pago',
    update: 'status-pendente',
    delete: 'status-vencido',
    baixa: 'status-pago'
  };

  body.innerHTML = registros.map(r => {
    const dtRaw = r.dataHora || r.criadoEm || '';
    const dObj = dtRaw ? new Date(dtRaw) : null;
    const horaStr = dObj && !Number.isNaN(dObj.getTime()) ? dObj.toLocaleTimeString('pt-BR') : '';
    const detStr = typeof r.detalhes === 'object' && r.detalhes !== null
      ? JSON.stringify(r.detalhes)
      : String(r.detalhes || '—');
    const acaoLower = String(r.acao || '').toLowerCase();
    const badgeClass = Object.keys(cores).find(k => acaoLower.includes(k));

    return `
      <tr>
        <td>${formatDate(dtRaw)} ${escapeHtml(horaStr)}</td>
        <td>${escapeHtml(r.email || r.uid || '—')}</td>
        <td><span class="status-badge ${badgeClass ? cores[badgeClass] : 'status-pendente'}">${escapeHtml(r.acao || '—')}</span></td>
        <td>${escapeHtml(r.entidade || r.empresaId || '—')}</td>
        <td>${escapeHtml(r.documentoId || r.id || '—')}</td>
        <td>${escapeHtml(detStr)}</td>
      </tr>
    `;
  }).join('');
}

function exportar() {
  if (!registros.length) {
    alert('Nada para exportar.');
    return;
  }
  const header = ['Data', 'Usuário', 'Ação', 'Entidade', 'Documento', 'Detalhes'];
  const lines = [header.join(';')];
  registros.forEach(r => {
    const detStr = typeof r.detalhes === 'object' && r.detalhes !== null
      ? JSON.stringify(r.detalhes)
      : String(r.detalhes || '');
    lines.push([
      toCSVCell(formatDate(r.dataHora || r.criadoEm)),
      toCSVCell(r.email || r.uid),
      toCSVCell(r.acao),
      toCSVCell(r.entidade || r.empresaId),
      toCSVCell(r.documentoId || r.id),
      toCSVCell(detStr)
    ].join(';'));
  });
  const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `auditoria-${toISODate(new Date())}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
