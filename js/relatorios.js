// LevvFinn - Relatórios
import { auth, db } from './auth.js';

document.addEventListener('DOMContentLoaded', () => {
    const userUid = localStorage.getItem('userUid');
    if (!userUid) { window.location.href = 'index.html'; return; }
    initEventListeners();
});

function initEventListeners() {
    const reportType = document.getElementById('reportType');
    const reportPeriod = document.getElementById('reportPeriod');
    const generateBtn = document.querySelector('.btn-primary');
    if (generateBtn) generateBtn.addEventListener('click', generateReport);
    if (reportType) reportType.addEventListener('change', updateDescription);
    if (reportPeriod) reportPeriod.addEventListener('change', updateDescription);
}

function updateDescription() {
    const type = document.getElementById('reportType')?.value || 'extrato-mensal';
    const period = document.getElementById('reportPeriod')?.value || '30';
    const desc = { 'extrato-mensal': `Extrato mensal - ${period}d`, 'extrato-periodo': `Extrato período ${period}d`, 'fluxo-caixa': `Fluxo caixa ${period}d`, 'diario-de-caixa': 'Diário caixa', 'posicao-bancaria': 'Posição bancária', 'dre': 'DRE', 'movimentacao-bancaria': 'Mov. bancária', 'listagem-cliente': 'Lista clientes', 'listagem-fornecedor': 'Lista fornecedores' };
    const el = document.querySelector('.reports-results h2');
    if (el) el.textContent = desc[type] || 'Relatório';
}

async function generateReport() {
    const type = document.getElementById('reportType')?.value || 'extrato-mensal';
    const period = document.getElementById('reportPeriod')?.value || '30';
    const loader = document.getElementById('reportsLoader');
    const content = document.getElementById('reportsContent');
    if (loader) loader.style.display = 'block';
    if (content) content.style.display = 'none';
    
    try {
        const start = new Date(); start.setDate(start.getDate() - parseInt(period));
        let snap = await db.collection('lancamentos').where('uid', '===', userUid).get();
        
        if (snapshot.empty) { showMsg('Nenhum dado', 'warning'); return; }
        
        let html = '';
        switch (type) {
            case 'extrato-mensal':
                let r = 0, p = 0;
                snap.forEach(d => { const v = d.data().valor || 0; v > 0 ? r += v : p += v; });
                html = `<h2>Extrato Mensal</div><div>Receitas: R$ ${r.toFixed(2)}<div>Pagamentos: R$ ${p.toFixed(2)}</div>`;
                break;
            case 'posicao-bancaria':
                let balance = 0;
                snap.forEach(d => { const v = d.data().valor || 0; balance += d.data().tipo === 'receita' ? v : -v; });
                html = `<h2>Posição Bancária</div><div style="font-size:24px;color:var(--primary-color);">R$ ${balance.toFixed(2)}</div>`;
                break;
            default: html = '<p>Tipo de relatório em desenvolvimento</p>';
        }
        
        if (loader) loader.style.display = 'none';
        if (content) { content.innerHTML = html; content.style.display = 'block'; }
    } catch (e) {
        if (loader) loader.style.display = 'none';
        showMsg('Erro ao gerar', 'error');
    }
}

function showMsg(msg, type) {
    const c = { info: 'var(--text-medium)', success: 'var(--secondary-color)', warning: 'var(--warning-color)', error: 'var(--error-color)' };
    const el = `<div style="padding:12px;background:var(--bg-white);border-radius:8px;color:${c[type]};margin-top:16px;">${msg}</div>`;
    const main = document.querySelector('.main-content');
    if (main) main.insertAdjacentHTML('afterbegin', el);
    setTimeout(() => el?.remove(), 5000);
}

function formatDateSimple(dateStr) {
    if (!dateStr) return '—';
    const date = dateStr instanceof Date ? dateStr : new Date(dateStr);
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

function addExportButtons() {
    const existing = document.querySelector('.export-options');
    if (existing) existing.remove();
    
    const exportContainer = document.createElement('div');
    exportContainer.className = 'export-options';
    exportContainer.innerHTML = `
        <h3>Exportar</h3>
        <div class="export-buttons">
            <button class="export-btn" onclick="exportToExcel()">Excel</button>
            <button class="export-btn" onclick="exportToPDF()">PDF</button>
            <button class="export-btn" onclick="exportToCSV()">CSV</button>
        </div>
    `;
    
    const main = document.querySelector('.main-content');
    if (main && document.querySelector('.reports-results')) {
        main.insertAdjacentHTML('beforeend', exportContainer.innerHTML);
    }
}

function exportToExcel() {
    alert('Exportação Excel em desenvolvimento');
}

function exportToPDF() {
    alert('Exportação PDF em desenvolvimento');
}

function exportToCSV() {
    alert('Exportação CSV em desenvolvimento');
}

function generateDRE(snapshot) {
    let receitas = 0, despesas = 0;
    
    snapshot.forEach(doc => {
        const data = doc.data();
        const valor = data.valor || 0;
        if (data.tipo === 'receita') receitas += valor;
        else if (data.tipo === 'pagamento') despesas += valor;
    });
    
    const lucro = receitas - despesas;
    
    return `
        <h2>DRE - Demonstração de Resultados</h2>
        <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
            <thead>
                <tr style="background: var(--primary-color); color: white;">
                    <th style="padding: 8px; text-align: left;">Descrição</th>
                    <th style="padding: 8px; text-align: right;">Valor</th>
                </tr>
            </thead>
            <tbody>
                <tr style="background: var(--bg-white);"><td style="padding: 8px;">Receitas Totais</td><td style="padding: 8px; text-align: right;">R$ ${receitas.toFixed(2)}</td></tr>
                <tr style="background: var(--bg-white);"><td style="padding: 8px;">Despesas Totais</td><td style="padding: 8px; text-align: right;">R$ ${despesas.toFixed(2)}</td></tr>
                <tr style="background: var(--primary-color); color: white;"><td style="padding: 8px; font-weight: bold;">Líquido</td><td style="padding: 8px; font-weight: bold; text-align: right;">R$ ${lucro.toFixed(2)}</td></tr>
            </tbody>
        </table>
    `;
}

function generateBankMovement(snapshot) {
    let html = '<h2>Movimentação Bancária</h2><table style="width: 100%; border-collapse: collapse; margin-top: 20px;"><thead><tr>';
    html += '<th style="padding: 8px; border: 1px solid var(--border);">Data</th>';
    html += '<th style="padding: 8px; border: 1px solid var(--border);">Tipo</th>';
    html += '<th style="padding: 8px; border: 1px solid var(--border);">Descrição</th>';
    html += '<th style="padding: 8px; border: 1px solid var(--border);">Valor</th>';
    html += '</tr></tbody>';
    
    snapshot.forEach(doc => {
        const data = doc.data();
        const dt = data.dtCriacao ? formatDateSimple(data.dtCriacao) : '—';
        html += `<tr>
            <td style="padding: 8px; border: 1px solid var(--border);">${dt}</td>
            <td style="padding: 8px; border: 1px solid var(--border);">${data.tipo || '—'}</td>
            <td style="padding: 8px; border: 1px solid var(--border);">${data.descricao || '—'}</td>
            <td style="padding: 8px; border: 1px solid var(--border);">R$ ${(data.valor || 0).toFixed(2)}</td>
        </tr>`;
    });
    
    html += '</tbody></table>';
    return html;
}

function generateClientList(snapshot) {
    let html = '<h2>Listagem de Clientes/Fornecedores</h2><ul style="list-style: none; padding: 0; margin-top: 20px;">';
    
    snapshot.forEach(doc => {
        const data = doc.data();
        const nome = data.fornecedorCliente || data.descricao || '—';
        html += `<li style="padding: 8px 0; border-bottom: 1px solid var(--border);">${nome}</li>`;
    });
    
    html += '</ul>';
    return html;
}

function generateSupplierList(snapshot) {
    let html = '<h2>Listagem de Fornecedores</h2><ul style="list-style: none; padding: 0; margin-top: 20px;">';
    
    snapshot.forEach(doc => {
        const data = doc.data();
        const nome = data.fornecedorCliente || data.descricao || '—';
        html += `<li style="padding: 8px 0; border-bottom: 1px solid var(--border);">${nome}</li>`;
    });
    
    html += '</ul>';
    return html;
}