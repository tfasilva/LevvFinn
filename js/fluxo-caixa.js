// LevvFinn - Fluxo de Caixa (entradas e saídas, manutenção)
import { auth, db } from './auth.js';
import { formatCurrency, formatDate, toISODate, escapeHtml } from './utils.js';

let cacheMovimentos = [];

document.addEventListener('DOMContentLoaded', () => {
    const userUid = localStorage.getItem('userUid');
    if (!userUid) { window.location.href = 'index.html'; return; }

    initEventListeners();
    loadMovements();
    handleAcao();
});

function handleAcao() {
    const acao = new URLSearchParams(location.search).get('acao');
    if (!acao) return;
    const flash = (id) => { const el = document.getElementById(id); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200); } };
    if (acao === 'novo') abrirModal();
    else if (acao === 'entradas') flash('flowTypeFilter');
    else if (acao === 'saidas') flash('flowTypeFilter');
}

function initEventListeners() {
    document.getElementById('btnNovo')?.addEventListener('click', () => abrirModal());
    document.getElementById('modalClose')?.addEventListener('click', fecharModal);
    document.getElementById('btnCancelar')?.addEventListener('click', fecharModal);
    document.getElementById('caixaForm')?.addEventListener('submit', salvarMovimento);

    document.getElementById('flowTypeFilter')?.addEventListener('change', renderTabela);
    document.getElementById('flowPeriodFilter')?.addEventListener('change', renderTabela);
    document.getElementById('resumoPeriodo')?.addEventListener('change', renderResumo);
}

async function loadMovements() {
    const tbody = document.getElementById('caixaTableBody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:20px;color:var(--text-medium);">Carregando...</td></tr>';

    try {
        const snapshot = await db.collection('lancamentos')
            .where('uid', '==', localStorage.getItem('userUid'))
            .where('tipo', 'in', ['entrada', 'saida'])
            .orderBy('dtLancamento', 'desc')
            .get();

        cacheMovimentos = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        renderTabela();
        renderResumo();
    } catch (error) {
        console.error('Erro:', error);
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar</td></tr>';
    }
}

function renderTabela() {
    const tbody = document.getElementById('caixaTableBody');
    if (!tbody) return;

    const tipo = document.getElementById('flowTypeFilter')?.value || 'all';
    const periodo = document.getElementById('flowPeriodFilter')?.value || '';

    let lista = cacheMovimentos.slice();
    if (tipo !== 'all') lista = lista.filter(m => (m.tipo || 'entrada') === tipo);
    if (periodo) lista = lista.filter(m => (m.dtLancamento || '').slice(0, 10) === periodo);

    // Resumo
    let entradas = 0, saidas = 0;
    lista.forEach(m => {
        const v = Number(m.valor) || 0;
        if (m.tipo === 'entrada') entradas += v; else saidas += v;
    });
    const elEnt = document.getElementById('totalEntradas');
    const elSai = document.getElementById('totalSaidas');
    const elSaldo = document.getElementById('saldoTotal');
    if (elEnt) elEnt.textContent = formatCurrency(entradas);
    if (elSai) elSai.textContent = formatCurrency(saidas);
    if (elSaldo) {
        const saldo = entradas - saidas;
        elSaldo.textContent = formatCurrency(saldo);
        elSaldo.style.color = saldo >= 0 ? 'var(--secondary-color)' : 'var(--error-color)';
    }

    if (!lista.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum lançamento encontrado</td></tr>';
        return;
    }

    tbody.innerHTML = lista.map(m => {
        const t = m.tipo || 'entrada';
        const cls = t === 'entrada' ? 'status-pago' : 'status-vencido';
        const esc = escapeHtml;
        return `<tr>
            <td>${formatDate(m.dtLancamento)}</td>
            <td><span class="status-badge ${cls}">${t === 'entrada' ? 'Entrada' : 'Saída'}</span></td>
            <td>${esc(m.categoria) || '—'}</td>
            <td>${esc(m.descricao) || '—'}</td>
            <td>${formatCurrency(m.valor)}</td>
            <td>${esc(m.formaPagamento) || '—'}</td>
            <td>${esc(m.correntista) || '—'}</td>
            <td>
                <button class="action-btn editar" data-action="edit" data-id="${esc(m.id)}" title="Editar">✎</button>
                <button class="action-btn excluir" data-action="del" data-id="${esc(m.id)}" title="Excluir">✕</button>
            </td>
        </tr>`;
    }).join('');

    tbody.querySelectorAll('.action-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            if (btn.dataset.action === 'edit') abrirModal(id);
            else excluirUm(id);
        });
    });
}

function renderResumo() {
    const el = document.getElementById('resumoContabil');
    if (!el) return;
    const dias = parseInt(document.getElementById('resumoPeriodo')?.value || '30');
    const inicio = new Date(); inicio.setDate(inicio.getDate() - dias);
    const lista = cacheMovimentos.filter(m => {
        const dt = m.dtLancamento || m.criadoEm;
        return dt && new Date(dt) >= inicio;
    });
    let entradas = 0, saidas = 0;
    const porCat = {};
    lista.forEach(m => {
        const v = Number(m.valor) || 0;
        if (m.tipo === 'entrada') entradas += v; else saidas += v;
        const c = m.categoria || 'Outros';
        porCat[c] = (porCat[c] || 0) + v;
    });
    const saldo = entradas - saidas;
    el.innerHTML = `
        <div class="kpi-card"><div class="kpi-header"><span>Entradas</span></div><div class="kpi-setup" style="color:var(--secondary-color);">${formatCurrency(entradas)}</div></div>
        <div class="kpi-card"><div class="kpi-header"><span>Saídas</span></div><div class="kpi-setup" style="color:var(--error-color);">${formatCurrency(saidas)}</div></div>
        <div class="kpi-card"><div class="kpi-header"><span>Saldo</span></div><div class="kpi-setup" style="color:${saldo>=0?'var(--secondary-color)':'var(--error-color)'};">${formatCurrency(saldo)}</div></div>
    ` + Object.entries(porCat).map(([k, v]) => `<div class="kpi-card"><div class="kpi-header"><span>${escapeHtml(k)}</span></div><div class="kpi-setup">${formatCurrency(v)}</div></div>`).join('');
}

function abrirModal(id) {
    const form = document.getElementById('caixaForm');
    form.reset();
    document.getElementById('docId').value = id || '';
    document.getElementById('dtLancamento').value = toISODate(new Date());

    if (id) {
        const m = cacheMovimentos.find(x => x.id === id);
        if (m) {
            document.getElementById('modalTitle').textContent = 'Editar Movimentação';
            Object.keys(m).forEach(k => {
                const el = document.getElementById(k);
                if (el && el.type !== 'checkbox') el.value = m[k] ?? '';
            });
        }
    } else {
        document.getElementById('modalTitle').textContent = 'Nova Movimentação';
    }
    document.getElementById('modalLancamento').style.display = 'flex';
}

function fecharModal() {
    document.getElementById('modalLancamento').style.display = 'none';
}

async function salvarMovimento(e) {
    e.preventDefault();
    const id = document.getElementById('docId').value;
    const data = {
        uid: localStorage.getItem('userUid'),
        tipo: document.getElementById('tipo').value,
        dtLancamento: document.getElementById('dtLancamento').value,
        valor: parseFloat(document.getElementById('valor').value) || 0,
        categoria: document.getElementById('categoria').value.trim(),
        descricao: document.getElementById('descricao').value.trim(),
        formaPagamento: document.getElementById('formaPagamento').value,
        correntista: document.getElementById('correntista').value.trim(),
        criadoPor: localStorage.getItem('userEmail') || '—',
        criadoEm: id ? undefined : new Date().toISOString(),
        atualizadoEm: new Date().toISOString()
    };

    try {
        if (id) await db.collection('lancamentos').doc(id).set(data, { merge: true });
        else await db.collection('lancamentos').add(data);
        fecharModal();
        await loadMovements();
    } catch (err) {
        console.error(err);
        alert('Erro ao salvar: ' + err.message);
    }
}

async function excluirUm(id) {
    if (!confirm('Excluir esta movimentação?')) return;
    try {
        await db.collection('lancamentos').doc(id).delete();
        await loadMovements();
    } catch (e) { alert('Erro: ' + e.message); }
}