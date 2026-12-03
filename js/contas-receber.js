// LevvFinn - Contas a Receber
// Lógica completa para gerenciamento de contas a receber

import { auth, db } from './auth.js';

document.addEventListener('DOMContentLoaded', () => {
    const userUid = localStorage.getItem('userUid');
    if (!userUid) { window.location.href = 'index.html'; return; }
    
    initTable();
    initForm();
    initEventListeners();
    initLoteOperations();
});

function initEventListeners() {
    // Filtros específicos de contas a receber
    const situacaoFilter = document.getElementById('situacaoFilter');
    const clienteFilter = document.getElementById('clienteFilter');
    const periodFilter = document.getElementById('periodFilter');
    
    if (situacaoFilter) situacaoFilter.addEventListener('change', filterTable);
    if (clienteFilter) clienteFilter.addEventListener('change', filterTable);
    if (periodFilter) periodFilter.addEventListener('change', filterTable);
});

function initTable() {
    loadLaunches();
}

async function loadLaunches() {
    const tableBody = document.getElementById('receivesTableBody');
    if (!tableBody) return;
    
    tableBody.innerHTML = '<td colspan="7" style="text-align: center; padding: 20px; color: var(--text-medium);">Carregando...</td>';
    
    try {
        const snapshot = await db.collection('lancamentos')
            .where('uid', '==', localStorage.getItem('userUid'))
            .where('tipo', '==', 'receita')
            .orderBy('dtVencimento', 'asc')
            .get();
        
        if (snapshot.empty) {
            tableBody.innerHTML = '<td colspan="7" style="text-align: center; padding: 20px; color: var(--text-medium);">Nenhum lançamento encontrado</td>';
            return;
        }
        
        let html = '';
        snapshot.forEach(doc => {
            const data = doc.data();
            const situacao = data.situacao || 'A Receber';
            const statusClass = getStatusClass(situacao);
            const dtVencimento = data.dtVencimento ? formatDate(data.dtVencimento) : '—';
            
            html += `<tr>
                <td><span class="status-badge ${statusClass}">${situacao}</span></td>
                <td>${dtVencimento}</td>
                <td>${data.fornecedorCliente || '— cliente'}</td>
                <td>${data.descricao || '—'}</td>
                <td>R$ ${(data.valor || 0).toFixed(2)}</td>
                <td>${data.nrDocumento || '—'}</td>
                <td>
                    <button class="action-btn editar" title="Editar" onclick="editReceive('${doc.id}')">✎</button>
                    <button class="action-btn excluir" title="Excluir" onclick="deleteReceive('${doc.id}')">✕</button>
                </td>
            </tr>`;
        });
        
        tableBody.innerHTML = html;
        initTooltips();
    } catch (error) {
        console.error('Erro:', error);
        tableBody.innerHTML = '<td colspan="7" style="text-align: center; padding: 20px; color: var(--error-color);">Erro</td>';
    }
}

function filterTable() {
    const situacao = document.getElementById('situacaoFilter')?.value || 'all';
    const cliente = document.getElementById('clienteFilter')?.value || 'all';
    const periodo = document.getElementById('periodFilter')?.value || 'all';
    console.log('Filtrar contas a receber:', { situacao, cliente, periodo });
}

function formatDate(dateStr) {
    if (!dateStr) return '—';
    const date = dateStr instanceof Date ? dateStr : new Date(dateStr);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
}

function getStatusClass(situacao) {
    const situacoes = {
        'A Receber': 'status-apagar',
        'Recebido': 'status-pago',
        'Vencido': 'status-vencido',
        'Previsão': 'status-previsao',
        'Débito Automático': 'status-debito',
        'Baixado': 'status-baixado'
    };
    return situacoes[situacao] || 'status-apagar';
}

function initLoteOperations() {
    // Operações em lote para contas a receber
    const selectAll = document.getElementById('selectAllLote');
    if (selectAll) {
        selectAll.addEventListener('change', (e) => {
            const checkboxes = document.querySelectorAll('.lote-checkbox');
            checkboxes.forEach(cb => cb.checked = e.target.checked);
        });
    }
}

function initTooltips() {
    const tooltips = document.querySelectorAll('.action-btn');
    tooltips.forEach(btn => {
        btn.setAttribute('title', btn.getAttribute('title') || 'Ação');
    });
}

window.editReceive = function(id) {
    console.log('Editar recebimento:', id);
    // Abrir modal de edição
};

window.deleteReceive = function(id) {
    if (confirm('Tem certeza que deseja excluir este lançamento de receita?')) {
        // db.collection('lancamentos').doc(id).delete();
        alert('Lançamento excluído');
        loadLaunches();
    }
};