// LevvFinn - Dashboard Executivo (KPIs, gráficos, tabelas)
import { auth, db } from './auth.js';
import { formatCurrency, formatDate, getStatusClass, escapeHtml } from './utils.js';

let charts = {};
let cacheLanc = [];

document.addEventListener('DOMContentLoaded', () => {
    if (!localStorage.getItem('userUid')) { window.location.href = 'index.html'; return; }
    document.getElementById('periodSelect')?.addEventListener('change', loadDashboardData);
    document.getElementById('btnRefresh')?.addEventListener('click', loadDashboardData);
    loadDashboardData();
});

async function loadDashboardData() {
    await loadLancamentos();
    renderKPIs();
    renderCharts();
    renderMovements();
    renderUpcoming();
}

async function loadLancamentos() {
    try {
        const snap = await db.collection('lancamentos')
            .where('uid', '==', localStorage.getItem('userUid')).get();
        cacheLanc = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (e) {
        console.error(e);
        cacheLanc = [];
    }
}

function tipoReceita(t) { return t === 'receita' || t === 'entrada'; }

function renderKPIs() {
    const grid = document.getElementById('kpiGrid');
    if (!grid) return;
    let receb = 0, pag = 0, recebido = 0, pago = 0;
    cacheLanc.forEach(l => {
        const v = Number(l.valor) || 0;
        if (tipoReceita(l.tipo)) { receb += v; if (['Recebido', 'Pago'].includes(l.situacao)) recebido += v; }
        else { pag += v; if (['Pago', 'Baixado'].includes(l.situacao)) pago += v; }
    });
    const saldo = recebido - pago;
    const fluxo = receb - pag;
    const empresa = localStorage.getItem('empresaNome') || 'Empresa';
    const cards = [
        { label: 'Recebimentos', value: receb, color: 'var(--secondary-color)', icon: '📈', sub: receb },
        { label: 'Receitas Previstas', value: receb, color: 'var(--info-color)', icon: '📊', sub: receb },
        { label: 'Fluxo de Caixa', value: fluxo, color: fluxo >= 0 ? 'var(--secondary-color)' : 'var(--error-color)', icon: '💹', sub: fluxo },
        { label: 'Pagamentos', value: pag, color: 'var(--error-color)', icon: '📉', sub: pag },
        { label: 'Posição Bancária', value: saldo, color: 'var(--primary-color)', icon: '🏦', sub: saldo },
        { label: 'Nº de Lançamentos', value: cacheLanc.length, color: 'var(--text-dark)', icon: '🗂️', raw: true, sub: cacheLanc.length }
    ];
    grid.innerHTML = cards.map(c => `
        <div class="kpi-card" style="text-align:center;">
            <div class="kpi-header" style="justify-content:center;"><span>${c.icon} ${c.label}</span></div>
            <div class="kpi-setup" style="color:${c.color};text-align:center;">${c.raw ? c.value : formatCurrency(c.value)}</div>
            <div style="margin-top:8px;font-size:11px;color:var(--text-medium);">${escapeHtml(empresa)}</div>
            <div style="font-size:12px;font-weight:600;color:var(--text-dark);">${c.raw ? c.sub : formatCurrency(c.sub)}</div>
        </div>`).join('');
}

function renderCharts() {
    if (typeof Chart === 'undefined') return;
    Object.values(charts).forEach(c => { try { c.destroy(); } catch (_) {} });
    charts = {};

    const period = parseInt(document.getElementById('periodSelect')?.value || '30');
    const hoje = new Date();
    const inicio = new Date(); inicio.setDate(hoje.getDate() - period);
    const inRange = cacheLanc.filter(l => {
        const dt = l.dtVencimento || l.dtLancamento || l.criadoEm;
        return dt && new Date(dt) >= inicio;
    });

    let r = 0, p = 0;
    const porSituacao = {};
    inRange.forEach(l => {
        const v = Number(l.valor) || 0;
        if (tipoReceita(l.tipo)) r += v; else p += v;
        const s = l.situacao || 'A Pagar';
        porSituacao[s] = (porSituacao[s] || 0) + 1;
    });

    const css = getComputedStyle(document.documentElement);
    const cor = (n) => css.getPropertyValue(n).trim();

    const el1 = document.getElementById('chartReceitaPago');
    if (el1) charts.rp = new Chart(el1, {
        type: 'bar',
        data: { labels: ['Receitas', 'Pagamentos'], datasets: [{ data: [r, p], backgroundColor: [cor('--secondary-color'), cor('--error-color')], borderRadius: 6 }] },
        options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });

    const el2 = document.getElementById('chartFluxo');
    if (el2) charts.fx = new Chart(el2, {
        type: 'line',
        data: { labels: ['Início', 'Fim'], datasets: [{ data: [0, r - p], borderColor: cor('--primary-color'), backgroundColor: 'rgba(47,79,111,0.15)', fill: true, tension: 0.35 }] },
        options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });

    const el3 = document.getElementById('chartSituacao');
    if (el3) {
        const labels = Object.keys(porSituacao);
        const cores = labels.map(s => cor('--' + (getStatusClass(s).replace('status-', 'situation-'))));
        charts.st = new Chart(el3, {
            type: 'doughnut',
            data: { labels, datasets: [{ data: labels.map(k => porSituacao[k]), backgroundColor: cores }] },
            options: { plugins: { legend: { position: 'bottom' } } }
        });
    }
}

function renderMovements() {
    const body = document.getElementById('movementsBody');
    if (!body) return;
    const lista = cacheLanc.slice().sort((a, b) => {
        const da = new Date(a.dtVencimento || a.dtLancamento || a.criadoEm);
        const db = new Date(b.dtVencimento || b.dtLancamento || b.criadoEm);
        return db - da;
    }).slice(0, 10);
    if (!lista.length) { body.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum lançamento</td></tr>'; return; }
    body.innerHTML = lista.map(l => {
        const s = l.situacao || 'A Pagar';
        const esc = escapeHtml;
        return `<tr>
            <td>${formatDate(l.dtVencimento || l.dtLancamento)}</td>
            <td>${tipoReceita(l.tipo) ? 'Receita' : 'Pagamento'}</td>
            <td>${esc(l.detalhes || l.descricao) || '—'}${l.parcela ? ` <small>(${esc(l.parcela)})</small>` : ''}</td>
            <td>${esc(l.fornecedorCliente) || '—'}</td>
            <td>${escapeHtml(localStorage.getItem('empresaNome') || '—')}</td>
            <td>${formatCurrency(l.valor)}</td>
            <td><span class="status-badge ${getStatusClass(s)}">${esc(s)}</span></td>
        </tr>`;
    }).join('');
}

function renderUpcoming() {
    const body = document.getElementById('upcomingBody');
    if (!body) return;
    const lista = cacheLanc
        .filter(l => ['A Pagar', 'A Receber', 'Previsão', 'Vencido'].includes(l.situacao))
        .sort((a, b) => new Date(a.dtVencimento || a.criadoEm) - new Date(b.dtVencimento || b.criadoEm))
        .slice(0, 8);
    if (!lista.length) { body.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum vencimento próximo</td></tr>'; return; }
    body.innerHTML = lista.map(l => {
        const s = l.situacao || 'A Pagar';
        const esc = escapeHtml;
        return `<tr>
            <td>${formatDate(l.dtVencimento)}</td>
            <td>${esc(l.detalhes || l.descricao) || '—'}</td>
            <td>${esc(l.fornecedorCliente) || '—'}</td>
            <td>${escapeHtml(localStorage.getItem('empresaNome') || '—')}</td>
            <td>${formatCurrency(l.valor)}</td>
            <td><span class="status-badge ${getStatusClass(s)}">${esc(s)}</span></td>
        </tr>`;
    }).join('');
}