// LevvFinn - Auditoria (relatório de alterações)
import { auth, db } from './auth.js';
import { formatDate } from './utils.js';

let registros = [];

document.addEventListener('DOMContentLoaded', () => {
    if (!localStorage.getItem('userUid')) { window.location.href = 'index.html'; return; }
    document.getElementById('btnExport')?.addEventListener('click', exportar);
    load();
});

async function load() {
    const body = document.getElementById('auditoriaBody');
    try {
        const snap = await db.collection('auditoria').orderBy('criadoEm', 'desc').limit(200).get();
        registros = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        render();
    } catch (e) {
        body.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar (ou sem permissão)</td></tr>';
    }
}

function render() {
    const body = document.getElementById('auditoriaBody');
    if (!registros.length) { body.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum registro</td></tr>'; return; }
    const cores = { create: 'status-pago', update: 'status-previsao', delete: 'status-vencido', baixa: 'status-baixado' };
    body.innerHTML = registros.map(r => `<tr>
        <td>${formatDate(r.criadoEm)} ${new Date(r.criadoEm).toLocaleTimeString('pt-BR')}</td>
        <td>${r.email || r.uid || '—'}</td>
        <td><span class="status-badge ${cores[r.acao] || 'status-baixado'}">${r.acao || '—'}</span></td>
        <td>${r.entidade || '—'}</td>
        <td>${r.documentoId || '—'}</td>
        <td>${r.detalhes || '—'}</td>
    </tr>`).join('');
}

function exportar() {
    if (!registros.length) { alert('Nada para exportar.'); return; }
    const header = ['Data', 'Usuário', 'Ação', 'Entidade', 'Documento', 'Detalhes'];
    const lines = [header.join(';')];
    registros.forEach(r => lines.push([
        formatDate(r.criadoEm), r.email || r.uid || '', r.acao || '', r.entidade || '', r.documentoId || '',
        (r.detalhes || '').replace(/;/g, ',')
    ].join(';')));
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'auditoria.csv'; a.click();
    URL.revokeObjectURL(a.href);
}