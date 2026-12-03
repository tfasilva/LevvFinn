// LevvFinn - Dashboard Executivo
// Lógica do dashboard e comunicação com Firebase

import { auth, db } from './auth.js';
import { formatCurrency } from './utils.js';

// Elementos do DOM - serão definidos quando o DOM carregar
let periodSelect = null;
let movementsList = null;
let upcomingList = null;

/**
 * Inicializa o dashboard quando o DOM carregar
 */
document.addEventListener('DOMContentLoaded', () => {
    const userUid = localStorage.getItem('userUid');
    
    if (!userUid) {
        window.location.href = 'index.html';
        return;
    }
    
    initEventListeners();
    loadDashboardData();
});

/**
 * Inicializa os event listeners
 */
function initEventListeners() {
    // Event listeners serão configurados após o DOM estar pronto
}

/**
 * Carrega todos os dados do dashboard
 */
async function loadDashboardData() {
    const period = periodSelect ? periodSelect.value : '30';
    
    try {
        await loadKPIs(period);
        await loadRecentMovements(period);
        await loadUpcomingPayments(period);
    } catch (error) {
        console.error('Erro ao carregar dashboard:', error);
    }
}

/**
 * Carrega KPIs - Será implementado com busca no Firestore
 * @param {string} period 
 */
async function loadKPIs(period) {
    const grid = document.querySelector('.kpi-grid');
    if (!grid) return;

    try {
        const uid = localStorage.getItem('userUid');
        const snapshot = await db.collection('lancamentos').where('uid', '==', uid).get();

        let recebimentos = 0, pagamentos = 0, recebido = 0, pago = 0;
        snapshot.forEach(doc => {
            const d = doc.data();
            const v = Number(d.valor) || 0;
            if (d.tipo === 'receita' || d.tipo === 'receber') {
                recebimentos += v;
                if (d.situacao === 'Recebido' || d.situacao === 'Pago') recebido += v;
            } else {
                pagamentos += v;
                if (d.situacao === 'Pago' || d.situacao === 'Baixado') pago += v;
            }
        });

        const saldo = recebido - pago;
        const fluxo = recebimentos - pagamentos;

        const cards = [
            { label: 'Recebimentos', value: recebimentos, color: 'var(--secondary-color)' },
            { label: 'Pagamentos', value: pagamentos, color: 'var(--error-color)' },
            { label: 'Posição Bancária', value: saldo, color: 'var(--primary-color)' },
            { label: 'Receitas Previstas', value: recebimentos, color: 'var(--info-color)' },
            { label: 'Fluxo de Caixa', value: fluxo, color: fluxo >= 0 ? 'var(--secondary-color)' : 'var(--error-color)' }
        ];

        grid.innerHTML = cards.map(c => `
            <div class="kpi-card">
                <div class="kpi-header"><span>${c.label}</span></div>
                <div class="kpi-setup" style="color:${c.color};">${formatCurrency(c.value)}</div>
            </div>
        `).join('');
    } catch (error) {
        console.error('Erro ao carregar KPIs:', error);
        grid.innerHTML = '<p style="color:var(--text-medium);">Não foi possível carregar os indicadores.</p>';
    }
}

/**
 * Carrega movimentações recentes
 * @param {string} period 
 */
async function loadRecentMovements(period) {
    if (!movementsList) return;
    
    movementsList.innerHTML = '<p style="color:var(--text-medium); text-align: center; padding: 20px">Carregando...</p>';
    
    try {
        const snapshot = await db.collection('lancamentos')
            .where('uid', '==', localStorage.getItem('userUid'))
            .orderBy('dtCriacao', 'desc')
            .limit(10)
            .get();
        
        if (snapshot.empty) {
            movementsList.innerHTML = '<p style="color:var(--text-medium); text-align: center; padding: 20px">Nenhum lançamento encontrado</p>';
            return;
        }
        
        let html = '';
        snapshot.forEach(doc => {
            const data = doc.data();
            const situacao = data.situacao || 'A Pagar';
            
            const dtFormatado = data.dtVencimento 
                ? formatDate(data.dtVencimento) 
                : 'Data não informada';
            
            html += `
                <div class="movement-item">
                    <div class="movement-info">
                        <strong>${data.descricao || 'Lançamento'}</strong>
                        <br>
                        <small>${dtFormatado} | ${data.fornecedorCliente || '—'}</small>
                    </div>
                    <span class="movement-status">${situacao}</span>
                </div>
            `;
        });
        
        movementsList.innerHTML = html;
        
    } catch (error) {
        console.error('Erro ao carregar movimentações:', error);
        movementsList.innerHTML = '<p style="color:var(--error-color)">Erro ao carregar</p>';
    }
}

/**
 * Carrega pagamentos próximos
 * @param {string} period 
 */
async function loadUpcomingPayments(period) {
    if (!upcomingList) return;
    
    upcomingList.innerHTML = '<p style="color:var(--text-medium); text-align: center; padding: 10px">Carregando...</p>';
    
    try {
        const snapshot = await db.collection('lancamentos')
            .where('uid', '==', localStorage.getItem('userUid'))
            .where('situacao', 'in', ['A Pagar', 'Previsão', 'Vencido'])
            .orderBy('dtVencimento', 'asc')
            .limit(8)
            .get();
        
        if (snapshot.empty) {
            upcomingList.innerHTML = '<p style="color:var(--text-medium); text-align: center; padding: 10px">Nenhum pagamento próximo</p>';
            return;
        }
        
        let html = '';
        snapshot.forEach(doc => {
            const data = doc.data();
            const situacao = data.situacao || 'A Pagar';
            
            const dtFormatado = data.dtVencimento 
                ? formatDate(data.dtVencimento) 
                : 'Data não informada';
            
            html += `
                <div class="upcoming-item">
                    <div class="upcoming-info">
                        <div class="upcoming-desc">
                            ${data.descricao || 'Lançamento'}
                            <br>
                            <small>${data.fornecedorCliente || '—'} | Vence: ${dtFormatado}</small>
                        </div>
                        <div class="upcoming-val">R$ ${(data.valor || 0).toFixed(2)}</div>
                    </div>
                    <span class="movement-status">${situacao}</span>
                </div>
            `;
        });
        
        upcomingList.innerHTML = html;
        
    } catch (error) {
        console.error('Erro ao carregar pagamentos próximos:', error);
        upcomingList.innerHTML = '<p style="color:var(--error-color)">Erro ao carregar</p>';
    }
}

/**
 * Formata data para dd/mm/yyyy
 * @param {string|Date} dateStr 
 * @returns {string} 
 */
function formatDate(dateStr) {
    if (!dateStr) return '—';
    
    const date = dateStr instanceof Date ? dateStr : new Date(dateStr);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    
    return `${day}/${month}/${year}`;
}

/**
 * Retorna classe CSS para situação de pagamento
 * @param {string} situacao 
 * @returns {string} 
 */
function getStatusClass(situacao) {
    const situacoes = {
        'A Pagar': 'status-apagar',
        'Pago': 'status-pago',
        'Previsão': 'status-previsao',
        'Débito Automático': 'status-debito',
        'Vencido': 'status-vencido',
        'Baixado': 'status-baixado'
    };
    return situacoes[situacao] || 'status-apagar';
}

/**
 * Renderiza gráficos do dashboard
 * @param {string} period - Período em dias
 */
function renderCharts(period) {
    // Estrutura placeholder para gráficos Chart.js
    // Em implementação futura, conectar com dados do Firestore
    const chartsContainer = document.querySelector('.charts-grid');
    if (!chartsContainer) return;
    
    chartsContainer.innerHTML = `
        <div class="chart-card">
            <h3>Receitas por Período</h3>
            <canvas id="receitaChart" width="400" height="200"></canvas>
            <p style="color:var(--text-medium); font-size:12px; text-align:center; margin-top:10px">Gráfico: Receitas - dados carregando...</p>
        </div>
        <div class="chart-card">
            <h3>Pagamentos por Período</h3>
            <canvas id="pagamentoChart" width="400" height="200"></canvas>
            <p style="color:var(--text-medium); font-size:12px; text-align:center; margin-top:10px">Gráfico: Pagamentos - dados carregando...</p>
        </div>
        <div class="chart-card">
            <h3>Fluxo de Caixa</h3>
            <canvas id="fluxoChart" width="400" height="200"></canvas>
            <p style="color:var(--text-medium); font-size:12px; text-align:center; margin-top:10px">Gráfico: Fluxo de Caixa - dados carregando...</p>
        </div>
    `;
}