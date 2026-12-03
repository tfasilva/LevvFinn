// LevvFinn - Contas a Pagar (manutenção completa, lote, parcelamento, cartão)
import { auth, db } from './auth.js';
import {
    SITUACOES, getStatusClass, formatCurrency, formatDate, toISODate,
    gerarParcelas, uid, registrarAuditoria
} from './utils.js';

let cacheLancamentos = [];

document.addEventListener('DOMContentLoaded', () => {
    const userUid = localStorage.getItem('userUid');
    if (!userUid) { window.location.href = 'index.html'; return; }

    popularSituacoes();
    initEventListeners();
    loadLaunches();
    handleAcao();
});

function handleAcao() {
    const acao = new URLSearchParams(location.search).get('acao');
    if (!acao) return;
    const flash = (id) => {
        const el = document.getElementById(id);
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200); }
    };
    if (acao === 'novo') abrirModal();
    else if (acao === 'cartao') { abrirModal(); document.getElementById('tipo').value = 'cartao'; }
    else if (acao === 'baixa') flash('btnBaixaLote');
    else if (acao === 'gerar') flash('btnGerarLote');
    else if (acao === 'solicitar') flash('btnSolicitar');
    else if (acao === 'recibo') alert('Use o botão 📄 em cada lançamento para gerar o recibo.');
}

function popularSituacoes() {
    const sel = document.getElementById('situacao');
    if (!sel) return;
    sel.innerHTML = SITUACOES.map(s => `<option value="${s}">${s}</option>`).join('');
    const filter = document.getElementById('situacaoFilter');
    if (filter) filter.innerHTML = '<option value="all">Todas as situações</option>' + SITUACOES.map(s => `<option value="${s}">${s}</option>`).join('');
}

function initEventListeners() {
    document.getElementById('btnNovo')?.addEventListener('click', () => abrirModal());
    document.getElementById('modalClose')?.addEventListener('click', fecharModal);
    document.getElementById('btnCancelar')?.addEventListener('click', fecharModal);
    document.getElementById('formLancamento')?.addEventListener('submit', salvarLancamento);

    document.getElementById('situacaoFilter')?.addEventListener('change', renderTabela);
    document.getElementById('fornecedorFilter')?.addEventListener('change', renderTabela);
    document.getElementById('periodFilter')?.addEventListener('change', renderTabela);

    document.getElementById('selectAllLote')?.addEventListener('change', (e) => {
        document.querySelectorAll('.lote-checkbox').forEach(cb => cb.checked = e.target.checked);
    });

    document.getElementById('btnBaixaLote')?.addEventListener('click', baixaLote);
    document.getElementById('btnExcluirLote')?.addEventListener('click', excluirLote);
    document.getElementById('btnGerarLote')?.addEventListener('click', gerarEmLote);
    document.getElementById('btnSolicitar')?.addEventListener('click', solicitarPagamento);
}

async function loadLaunches() {
    const tbody = document.getElementById('launchesTableBody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--text-medium);">Carregando...</td></tr>';

    try {
        const snapshot = await db.collection('lancamentos')
            .where('uid', '==', localStorage.getItem('userUid'))
            .where('tipo', 'in', ['pagamento', 'cartao'])
            .orderBy('dtVencimento', 'asc')
            .get();

        cacheLancamentos = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        renderTabela();
    } catch (error) {
        console.error('Erro:', error);
        tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar</td></tr>';
    }
}

function renderTabela() {
    const tbody = document.getElementById('launchesTableBody');
    if (!tbody) return;

    const situacao = document.getElementById('situacaoFilter')?.value || 'all';
    const fornecedor = document.getElementById('fornecedorFilter')?.value || 'all';
    const periodo = document.getElementById('periodFilter')?.value || '';

    let lista = cacheLancamentos.slice();
    if (situacao !== 'all') lista = lista.filter(l => (l.situacao || 'A Pagar') === situacao);
    if (fornecedor !== 'all') lista = lista.filter(l => l.fornecedorCliente === fornecedor);
    if (periodo) lista = lista.filter(l => (l.dtVencimento || '').slice(0, 10) === periodo);

    if (!lista.length) {
        tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum lançamento encontrado</td></tr>';
        return;
    }

    tbody.innerHTML = lista.map(l => {
        const situacao = l.situacao || 'A Pagar';
        return `<tr>
            <td><input type="checkbox" class="lote-checkbox" data-id="${l.id}"></td>
            <td><span class="status-badge ${getStatusClass(situacao)}">${situacao}</span></td>
            <td>${formatDate(l.dtVencimento)}</td>
            <td>${l.fornecedorCliente || '—'}</td>
            <td>${l.detalhes || '—'}${l.parcela ? ` <small>(${l.parcela}/${l.parcelaTotal})</small>` : ''}</td>
            <td>${formatCurrency(l.valor)}</td>
            <td>${l.correntista || '—'}</td>
            <td>${l.conta || '—'}</td>
            <td>${l.planoConta || '—'}</td>
            <td>${l.centroCusto || '—'}</td>
            <td>${l.anexos === 'sim' ? '📎 Sim' : 'Não'}</td>
            <td>${l.nrDocumento || '—'}</td>
            <td>${l.dtPagamento ? formatDate(l.dtPagamento) : '—'}</td>
            <td>${l.vlrPago ? formatCurrency(l.vlrPago) : '—'}</td>
            <td>${l.criadoPor || '—'}</td>
            <td>${formatDate(l.dtEmissao)}</td>
            <td>${formatDate(l.criadoEm)}</td>
            <td>
                <button class="action-btn editar" title="Editar" data-action="edit" data-id="${l.id}">✎</button>
                <button class="action-btn editar" title="Recibo" data-action="recibo" data-id="${l.id}">📄</button>
                <button class="action-btn excluir" title="Excluir" data-action="del" data-id="${l.id}">✕</button>
            </td>
        </tr>`;
    }).join('');

    tbody.querySelectorAll('.action-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            if (btn.dataset.action === 'edit') abrirModal(id);
            else if (btn.dataset.action === 'recibo') gerarRecibo(id);
            else excluirUm(id);
        });
    });
}

function abrirModal(id) {
    const form = document.getElementById('formLancamento');
    form.reset();
    document.getElementById('docId').value = id || '';
    document.getElementById('nParcelas').value = 1;
    document.getElementById('dtEmissao').value = toISODate(new Date());
    document.getElementById('dtVencimento').value = toISODate(new Date());

    if (id) {
        const l = cacheLancamentos.find(x => x.id === id);
        if (l) {
            document.getElementById('modalTitle').textContent = 'Editar Lançamento';
            Object.keys(l).forEach(k => {
                const el = document.getElementById(k);
                if (el && el.type !== 'checkbox') el.value = l[k] ?? '';
            });
        }
    } else {
        document.getElementById('modalTitle').textContent = 'Novo Lançamento';
    }
    document.getElementById('modalLancamento').style.display = 'flex';
}

function fecharModal() {
    document.getElementById('modalLancamento').style.display = 'none';
}

async function salvarLancamento(e) {
    e.preventDefault();
    const userUid = localStorage.getItem('userUid');
    const id = document.getElementById('docId').value;
    const nParcelas = parseInt(document.getElementById('nParcelas').value) || 1;

    const base = {
        uid: userUid,
        tipo: document.getElementById('tipo').value,
        situacao: document.getElementById('situacao').value,
        dtEmissao: document.getElementById('dtEmissao').value,
        dtVencimento: document.getElementById('dtVencimento').value,
        fornecedorCliente: document.getElementById('fornecedorCliente').value.trim(),
        detalhes: document.getElementById('detalhes').value.trim(),
        valor: parseFloat(document.getElementById('valor').value) || 0,
        correntista: document.getElementById('correntista').value.trim(),
        conta: document.getElementById('conta').value.trim(),
        planoConta: document.getElementById('planoConta').value.trim(),
        centroCusto: document.getElementById('centroCusto').value.trim(),
        nrDocumento: document.getElementById('nrDocumento').value.trim(),
        anexos: document.getElementById('anexos').value,
        dtPagamento: document.getElementById('dtPagamento').value,
        vlrPago: parseFloat(document.getElementById('vlrPago').value) || 0,
        criadoPor: localStorage.getItem('userEmail') || '—',
        atualizadoEm: new Date().toISOString()
    };

    try {
        if (id && nParcelas === 1) {
            await db.collection('lancamentos').doc(id).set(base, { merge: true });
        } else {
            const dataBase = base.dtVencimento ? new Date(base.dtVencimento) : new Date();
            const parcelas = gerarParcelas(base.valor, dataBase, nParcelas);
            const batch = db.batch();
            parcelas.forEach(p => {
                const ref = db.collection('lancamentos').doc();
                batch.set(ref, {
                    ...base,
                    valor: p.valor,
                    dtVencimento: p.vencimento,
                    parcela: `${p.numero}/${p.total}`,
                    parcelaTotal: p.total,
                    criadoEm: new Date().toISOString()
                });
            });
            await batch.commit();
        }
        fecharModal();
        await registrarAuditoria(id ? 'update' : 'create', 'contas-pagar', id || 'novo', base.detalhes);
        await loadLaunches();
    } catch (err) {
        console.error(err);
        alert('Erro ao salvar: ' + err.message);
    }
}

async function excluirUm(id) {
    if (!confirm('Excluir este lançamento?')) return;
    try {
        await db.collection('lancamentos').doc(id).delete();
        await registrarAuditoria('delete', 'contas-pagar', id, '');
        await loadLaunches();
    } catch (e) { alert('Erro: ' + e.message); }
}

function selecionados() {
    return Array.from(document.querySelectorAll('.lote-checkbox:checked')).map(cb => cb.dataset.id);
}

async function baixaLote() {
    const ids = selecionados();
    if (!ids.length) { alert('Selecione ao menos um lançamento.'); return; }
    const dtPagamento = prompt('Data de pagamento (dd/mm/aaaa):', formatDate(new Date()));
    if (!dtPagamento) return;
    const [dia, mes, ano] = dtPagamento.split('/');
    const iso = `${ano}-${mes}-${dia}`;
    try {
        const batch = db.batch();
        ids.forEach(id => {
            const ref = db.collection('lancamentos').doc(id);
            const l = cacheLancamentos.find(x => x.id === id);
            batch.set(ref, { situacao: 'Pago', dtPagamento: iso, vlrPago: l?.valor || 0 }, { merge: true });
        });
        await batch.commit();
        await loadLaunches();
    } catch (e) { alert('Erro: ' + e.message); }
}

async function excluirLote() {
    const ids = selecionados();
    if (!ids.length) { alert('Selecione ao menos um lançamento.'); return; }
    if (!confirm(`Excluir ${ids.length} lançamento(s)?`)) return;
    try {
        const batch = db.batch();
        ids.forEach(id => batch.delete(db.collection('lancamentos').doc(id)));
        await batch.commit();
        await loadLaunches();
    } catch (e) { alert('Erro: ' + e.message); }
}

async function gerarEmLote() {
    const ids = selecionados();
    if (!ids.length) { alert('Selecione ao menos um lançamento.'); return; }
    const n = parseInt(prompt('Número de parcelas para cada selecionado:', '2'));
    if (!n || n < 1) return;
    try {
        const batch = db.batch();
        ids.forEach(id => {
            const l = cacheLancamentos.find(x => x.id === id);
            if (!l) return;
            const parcelas = gerarParcelas(l.valor, new Date(l.dtVencimento || Date.now()), n);
            parcelas.forEach(p => {
                const ref = db.collection('lancamentos').doc();
                batch.set(ref, {
                    ...l,
                    valor: p.valor,
                    dtVencimento: p.vencimento,
                    parcela: `${p.numero}/${p.total}`,
                    parcelaTotal: p.total,
                    criadoEm: new Date().toISOString()
                });
            });
            batch.delete(db.collection('lancamentos').doc(id));
        });
        await batch.commit();
        await loadLaunches();
    } catch (e) { alert('Erro: ' + e.message); }
}

// ===== Solicitação de pagamento =====
async function solicitarPagamento() {
    const ids = selecionados();
    if (!ids.length) { alert('Selecione ao menos um lançamento.'); return; }
    const obs = prompt('Observação da solicitação (opcional):', '') || '';
    try {
        const batch = db.batch();
        ids.forEach(id => {
            const l = cacheLancamentos.find(x => x.id === id);
            batch.set(db.collection('lancamentos').doc(id), {
                situacao: 'A Pagar',
                solicitado: true,
                solicitadoEm: new Date().toISOString(),
                solicitacaoObs: obs
            }, { merge: true });
        });
        await batch.commit();
        await registrarAuditoria('update', 'contas-pagar', ids.join(','), 'solicitação de pagamento');
        await loadLaunches();
        alert('Solicitação registrada.');
    } catch (e) { alert('Erro: ' + e.message); }
}

// ===== Recibo (contas a pagar) =====
function gerarRecibo(id) {
    const l = cacheLancamentos.find(x => x.id === id);
    if (!l) return;
    const win = window.open('', '_blank');
    win.document.write(`<html><head><title>Recibo - ${l.fornecedorCliente || ''}</title></head>
<body style="font-family:Arial;padding:40px;max-width:600px;margin:auto;">
<h2 style="text-align:center;">RECIBO</h2>
<p>Recebemos de <strong>${l.fornecedorCliente || '—'}</strong> a importância de
<strong style="font-size:18px;">${formatCurrency(l.vlrPago || l.valor)}</strong>
referente a <strong>${l.detalhes || '—'}</strong>.</p>
<p>Documento nº ${l.nrDocumento || l.id} — Vencimento ${formatDate(l.dtVencimento)}.</p>
<p style="margin-top:60px;text-align:center;">______________________________<br>LevvFinn</p>
<p style="margin-top:30px;font-size:12px;color:#666;">Emitido em ${formatDate(new Date())}.</p>
</body></html>`);
    win.document.close();
}

// Expor para uso no HTML (inline handlers)
window.editLaunch = (id) => abrirModal(id);
window.deleteLaunch = (id) => excluirUm(id);