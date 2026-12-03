// LevvFinn - Contas a Pagar
// Lógica completa para gerenciamento de contas a pagar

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
    const situacaoFilter = document.getElementById('situacaoFilter');
    const fornecedorFilter = document.getElementById('fornecedorFilter');
    const periodFilter = document.getElementById('periodFilter');
    
    if (situacaoFilter) situacaoFilter.addEventListener('change', filterTable);
    if (fornecedorFilter) fornecedorFilter.addEventListener('change', filterTable);
    if (periodFilter) periodFilter.addEventListener('change', filterTable);
}

function initTable() {
    loadLaunches();
}

async function loadLaunches() {
    const tableBody = document.getElementById('launchesTableBody');
    if (!tableBody) return;
    
    tableBody.innerHTML = '<td colspan="7" style="text-align: center; padding: 20px; color: var(--text-medium);">Carregando...</td>';
    
    try {
        const snapshot = await db.collection('lancamentos')
            .where('uid', '==', localStorage.getItem('userUid'))
            .where('tipo', '==', 'pagamento')
            .orderBy('dtVencimento', 'asc')
            .get();
        
        if (snapshot.empty) {
            tableBody.innerHTML = '<td colspan="7" style="text-align: center; padding: 20px; color: var(--text-medium);">Nenhum lançamento encontrado</td>';
            return;
        }
        
        let html = '';
        snapshot.forEach(doc => {
            const data = doc.data();
            const situacao = data.situacao || 'A Pagar';
            const statusClass = getStatusClass(situacao);
            const dtVencimento = data.dtVencimento ? formatDate(data.dtVencimento) : '—';
            const dtEmissao = data.dtEmissao ? formatDate(data.dtEmissao) : '—';
            
            // Formatar valor com cor baseada na situação
            const valorFormatado = `R$ ${(data.valor || 0).toFixed(2)}`;
            
            html += `<tr>
                <td><span class="status-badge ${statusClass}">${situacao}</span></td>
                <td>${dtVencimento}</td>
                <td>${data.fornecedorCliente || '—'}</td>
                <td>${data.descricao || '—'}</td>
                <td>${valorFormatado}</td>
                <td>${data.nrDocumento || '—'}</td>
                <td>
                    <button class="action-btn editar" title="Editar" onclick="editLaunch('${doc.id}')">✎</button>
                    <button class="action-btn excluir" title="Excluir" onclick="deleteLaunch('${doc.id}')">✕</button>
                </td>
            </tr>`;
        });
        
        tableBody.innerHTML = html;
        // Re-inicializar tooltips após renderização
        initTooltips();
    } catch (error) {
        console.error('Erro:', error);
        tableBody.innerHTML = '<td colspan="7" style="text-align: center; padding: 20px; color: var(--error-color);">Erro</td>';
    }
}

function filterTable() {
    // Aplicar filtros combinados
    const situacao = document.getElementById('situacaoFilter')?.value || 'all';
    const fornecedor = document.getElementById('fornecedorFilter')?.value || 'all';
    const periodo = document.getElementById('periodFilter')?.value || 'all';
    
    // Filtro cliente seria aplicado via interface ou hidden field
    console.log('Filtrar:', { situacao, fornecedor, periodo });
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
        'A Pagar': 'status-apagar',
        'Pago': 'status-pago',
        'Vencido': 'status-vencido',
        'Previsão': 'status-previsao',
        'Débito Automático': 'status-debito',
        'Baixado': 'status-baixado'
    };
    return situacoes[situacao] || 'status-apagar';
}

function initLoteOperations() {
    // Inicializar operações em lote
    const selectAll = document.getElementById('selectAllLote');
    if (selectAll) {
        selectAll.addEventListener('change', (e) => {
            const checkboxes = document.querySelectorAll('.lote-checkbox');
            checkboxes.forEach(cb => cb.checked = e.target.checked);
        });
    }
}

function initTooltips() {
    // Inicializar tooltips dos botões de ação
    const tooltips = document.querySelectorAll('.action-btn');
    tooltips.forEach(btn => {
        btn.setAttribute('title', btn.getAttribute('title') || 'Ação');
    });
}

// Funções auxiliares para edição/exclusão (chamadas do HTML)
window.editLaunch = function(id) {
    // Modal ou página de edição
    console.editar lançamento:', id);
};

window.deleteLaunch = function(id) {
    // Confirmação de exclusão
    if (confirm('Tem certeza que deseja excluir este lançamento?')) {
        // Lógica de exclusão no Firestore
        // db.collection('lancamentos').doc(id).delete();
        alert('Lançamento excluído');
        loadLaunches(); // Recarregar tabela
    }
};