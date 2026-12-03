// LevvFinn - Fluxo de Caixa
// Lógica para controle de entradas e saídas

import { auth, db } from './auth.js';

document.addEventListener('DOMContentLoaded', () => {
    const userUid = localStorage.getItem('userUid');
    if (!userUid) { window.location.href = 'index.html'; return; }
    
    initTable();
    initForm();
    initEventListeners();
});

function initEventListeners() {
    const flowTypeFilter = document.getElementById('flowTypeFilter');
    const flowPeriodFilter = document.getElementById('flowPeriodFilter');
    
    if (flowTypeFilter) flowTypeFilter.addEventListener('change', filterTable);
    if (flowPeriodFilter) flowPeriodFilter.addEventListener('change', filterTable);
}

function initTable() {
    loadMovements();
}

async function loadMovements() {
    const tbody = document.getElementById('caixaTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '<td colspan="7" style="text-align: center; padding: 20px; color: var(--text-medium);">Carregando...</td>';
    
    try {
        const snapshot = await db.collection('lancamentos')
            .where('uid', '==', localStorage.getItem('userUid'))
            .orderBy('dtLancamento', 'desc')
            .limit(20)
            .get();
        
        if (snapshot.empty) {
            tbody.innerHTML = '<td colspan="7" style="text-align: center; padding: 20px; color: var(--text-medium);">Nenhum lançamento encontrado</td>';
            return;
        }
        
        let html = '';
        snapshot.forEach(doc => {
            const data = doc.data();
            const tipo = data.tipo || 'entrada';
            const statusClass = tipo === 'entrada' ? 'entrada' : 'saida';
            
            const dtLancamento = data.dtLancamento ? formatDate(data.dtLancamento) : '—';
            
            html += `<tr>
                <td>${dtLancamento}</td>
                <td><span class="status-badge ${statusClass}">${tipo}</span></td>
                <td>${data.categoria || '—'}</td>
                <td>${data.descricao || '—'}</td>
                <td>R$ ${(data.valor || 0).toFixed(2)}</td>
                <td>${data.formaPagamento || '—'}</td>
                <td>${data.correntista || '—'}</td>
            </tr>`;
        });
        
        tbody.innerHTML = html;
    } catch (error) {
        console.error('Erro:', error);
        tbody.innerHTML = '<td colspan="7" style="text-align: center; padding: 20px; color: var(--error-color);">Erro</td>';
    }
}

function filterTable() {
    const tipo = document.getElementById('flowTypeFilter')?.value || 'all';
    const periodo = document.getElementById('flowPeriodFilter')?.value || 'all';
    console.log('Filtrar fluxo de caixa:', { tipo, periodo });
}

function formatDate(dateStr) {
    if (!dateStr) return '—';
    const date = dateStr instanceof Date ? dateStr : new Date(dateStr);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
}

function initSummaryCalculations() {
    // Resumo já é calculado no loadMovements
}

function initTooltips() {
    const tooltips = document.querySelectorAll('.action-btn');
    tooltips.forEach(btn => {
        btn.setAttribute('title', btn.getAttribute('title') || 'Ação');
    });
}

window.addMovement = function() {
    const form = document.getElementById('caixaForm');
    if (!form) return;
    
    const fd = new FormData(form);
    const movimento = {
        tipo: fd.get('tipo') || 'entrada',
        dtLancamento: fd.get('dtLancamento') || new Date().toISOString(),
        valor: parseFloat(fd.get('valor') || '0') || 0,
        categoria: fd.get('categoria') || 'outros',
        descricao: fd.get('descricao') || 'Movimentação',
        uid: localStorage.getItem('userUid'),
        formaPagamento: fd.get('formaPagamento') || 'dinheiro',
        correntista: fd.get('correntista') || '',
        criadoEm: new Date().toISOString()
    };
    
    // db.collection('lancamentos').add(movimento);
    // alert('Movimentação salva!');
    // loadMovements();
    // form.reset();
    console.log('Salvar movimento:', movimento);
};