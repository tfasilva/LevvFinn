// LevvFinn - Contas a Receber (manutenção, lote, parcelamento, boleto, recibo)
import { auth, db } from './auth.js';
import {
    SITUACOES_RECEBER, getStatusClass, formatCurrency, formatDate, toISODate,
    gerarParcelas, registrarAuditoria, escapeHtml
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
    else if (acao === 'baixa') flash('btnBaixaLote');
    else if (acao === 'gerar') flash('btnGerarLote');
    else if (acao === 'boleto') alert('Use o botão 🧾 em cada lançamento para gerar o boleto.');
    else if (acao === 'recibo') alert('Use o botão 📄 em cada lançamento para gerar o recibo.');
}

function popularSituacoes() {
    const sel = document.getElementById('situacao');
    if (sel) sel.innerHTML = SITUACOES_RECEBER.map(s => `<option value="${s}">${s}</option>`).join('');
    const filter = document.getElementById('situacaoFilter');
    if (filter) filter.innerHTML = '<option value="all">Todas as situações</option>' + SITUACOES_RECEBER.map(s => `<option value="${s}">${s}</option>`).join('');
}

function initEventListeners() {
    document.querySelectorAll('.tab-btn').forEach(b => {
        b.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(x => x.classList.remove('active'));
            b.classList.add('active');
            document.querySelectorAll('.tab-panel').forEach(p => p.style.display = 'none');
            document.getElementById('tab-' + b.dataset.tab).style.display = 'block';
        });
    });
    document.getElementById('modalClose')?.addEventListener('click', fecharModal);
    document.getElementById('btnCancelar')?.addEventListener('click', fecharModal);
    document.getElementById('formLancamento')?.addEventListener('submit', salvarLancamento);
    document.getElementById('btnGerarLote')?.addEventListener('click', () => { document.getElementById('modalGerarLote').style.display = 'flex'; });
    document.getElementById('modalGerarLoteClose')?.addEventListener('click', () => { document.getElementById('modalGerarLote').style.display = 'none'; });
    document.getElementById('glCancelar')?.addEventListener('click', () => { document.getElementById('modalGerarLote').style.display = 'none'; });
    document.getElementById('glPreviewBtn')?.addEventListener('click', previewParcelas);
    document.getElementById('glGerar')?.addEventListener('click', gerarParcelasLote);
    document.getElementById('modalBaixaLoteClose')?.addEventListener('click', () => { document.getElementById('modalBaixaLote').style.display = 'none'; });
    document.getElementById('baixaCancelar')?.addEventListener('click', () => { document.getElementById('modalBaixaLote').style.display = 'none'; });
    document.getElementById('baixaConfirmar')?.addEventListener('click', confirmarBaixaLote);
    document.getElementById('baixaSelectAll')?.addEventListener('change', (e) => { document.querySelectorAll('.baixa-cb').forEach(c => c.checked = e.target.checked); });

    document.getElementById('situacaoFilter')?.addEventListener('change', renderTabela);
    document.getElementById('clienteFilter')?.addEventListener('change', renderTabela);
    document.getElementById('periodFilter')?.addEventListener('change', renderTabela);
    document.getElementById('searchFilter')?.addEventListener('input', renderTabela);

    document.getElementById('selectAllLote')?.addEventListener('change', (e) => {
        document.querySelectorAll('.lote-checkbox').forEach(cb => cb.checked = e.target.checked);
    });

    document.getElementById('btnBaixaLote')?.addEventListener('click', baixaLote);
    document.getElementById('btnExcluirLote')?.addEventListener('click', excluirLote);
    document.getElementById('btnGerarLote')?.addEventListener('click', gerarEmLote);
}

async function loadLaunches() {
    const tbody = document.getElementById('receivesTableBody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--text-medium);">Carregando...</td></tr>';

    try {
        const snapshot = await db.collection('lancamentos')
            .where('uid', '==', localStorage.getItem('userUid'))
            .where('tipo', '==', 'receita')
            .orderBy('dtVencimento', 'asc')
            .get();

        cacheLancamentos = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        renderTabela();
    } catch (error) {
        console.error('Erro:', error);
        tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar</td></tr>';
    }
}

function abrirBaixaLote() {
    const body = document.getElementById('baixaBody');
    const abertos = cacheLancamentos.filter(l => ['A Receber', 'Vencido', 'Previsão'].includes(l.situacao || 'A Receber'));
    body.innerHTML = abertos.map(l => `<tr>
        <td><input type="checkbox" class="baixa-cb" data-id="${escapeHtml(l.id)}"></td>
        <td>${formatDate(l.dtVencimento)}</td>
        <td>${escapeHtml(l.fornecedorCliente) || '—'}</td>
        <td>${escapeHtml(l.detalhes) || '—'}</td>
        <td>${formatCurrency(l.valor)}</td>
        <td>${escapeHtml(l.situacao || 'A Receber')}</td>
    </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum em aberto</td></tr>';
    document.getElementById('modalBaixaLote').style.display = 'flex';
}

async function confirmarBaixaLote() {
    const ids = Array.from(document.querySelectorAll('.baixa-cb:checked')).map(c => c.dataset.id);
    if (!ids.length) { alert('Selecione ao menos um.'); return; }
    const conta = document.getElementById('baixaConta').value;
    const dt = document.getElementById('baixaDt').value;
    const vlr = Number(document.getElementById('baixaVlr').value) || 0;
    try {
        for (const id of ids) {
            await db.collection('lancamentos').doc(id).update({ situacao: 'Recebido', conta, dtPagamento: dt, vlrPago: vlr });
        }
        await loadLancamentos();
        renderTabela();
        document.getElementById('modalBaixaLote').style.display = 'none';
        alert('Baixa realizada.');
    } catch (e) { alert('Erro: ' + e.message); }
}

function previewParcelas() {
    const qtd = parseInt(document.getElementById('glQtd').value) || 1;
    const valorTotal = Number(document.getElementById('glValor').value) || 0;
    const vlrParc = Number(document.getElementById('glVlrParc').value) || (valorTotal / qtd);
    const venc0 = new Date(document.getElementById('glVenc').value || Date.now());
    const desc = document.getElementById('glDesc').value || '';
    const ident = document.getElementById('glIdent').checked;
    const body = document.getElementById('glPreviewBody');
    body.innerHTML = '';
    for (let i = 0; i < qtd; i++) {
        const d = new Date(venc0); d.setMonth(d.getMonth() + i);
        const parcLabel = ident ? `${i + 1}/${qtd}` : '';
        const tr = document.createElement('tr');
        tr.innerHTML = `<td><input type="date" value="${d.toISOString().slice(0, 10)}" class="gl-venc"></td>
            <td><input value="${escapeHtml(desc)}" class="gl-desc"></td>
            <td><input value="${parcLabel}" class="gl-parc"></td>
            <td><input type="number" step="0.01" value="${vlrParc.toFixed(2)}" class="gl-valor"></td>`;
        body.appendChild(tr);
    }
}

async function gerarParcelasLote() {
    const rows = document.querySelectorAll('#glPreviewBody tr');
    if (!rows.length) { alert('Gere a pré-visualização primeiro.'); return; }
    const plano = document.getElementById('glPlano').value;
    const centro = document.getElementById('glCentro').value;
    const forn = document.getElementById('glForn').value;
    const corr = document.getElementById('glCorr').value;
    const emissao = document.getElementById('glEmissao').value;
    try {
        const batch = db.batch();
        rows.forEach(tr => {
            const venc = tr.querySelector('.gl-venc').value;
            const desc = tr.querySelector('.gl-desc').value;
            const parc = tr.querySelector('.gl-parc').value;
            const valor = Number(tr.querySelector('.gl-valor').value) || 0;
            const ref = db.collection('lancamentos').doc();
            batch.set(ref, {
                tipo: 'receita', situacao: 'A Receber', dtVencimento: venc, dtEmissao: emissao,
                fornecedorCliente: forn, detalhes: desc, valor, planoConta: plano, centroCusto: centro,
                correntista: corr, parcela: parc, criadoEm: new Date().toISOString()
            });
        });
        await batch.commit();
        await loadLancamentos();
        renderTabela();
        document.getElementById('modalGerarLote').style.display = 'none';
        alert('Parcelas geradas.');
    } catch (e) { alert('Erro: ' + e.message); }
}

function renderTabela() {
    const tbody = document.getElementById('receivesTableBody');
    if (!tbody) return;

    const situacao = document.getElementById('situacaoFilter')?.value || 'all';
    const cliente = document.getElementById('clienteFilter')?.value || 'all';
    const periodo = document.getElementById('periodFilter')?.value || '';
    const busca = (document.getElementById('searchFilter')?.value || '').toLowerCase().trim();

    let lista = cacheLancamentos.slice();
    if (situacao !== 'all') lista = lista.filter(l => (l.situacao || 'A Receber') === situacao);
    if (cliente !== 'all') lista = lista.filter(l => l.fornecedorCliente === cliente);
    if (periodo) lista = lista.filter(l => (l.dtVencimento || '').slice(0, 10) === periodo);
    if (busca) {
        lista = lista.filter(l => {
            const blob = [l.dtVencimento, l.dtEmissao, l.dtPagamento, l.fornecedorCliente, l.detalhes, l.valor, l.planoConta, l.centroCusto, l.conta, l.situacao, l.nrDocumento]
                .map(v => v == null ? '' : String(v)).toLowerCase().join(' ');
            return blob.includes(busca);
        });
    }

    if (!lista.length) {
        tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum lançamento encontrado</td></tr>';
        return;
    }

    tbody.innerHTML = lista.map(l => {
        const s = l.situacao || 'A Receber';
        const esc = escapeHtml;
        return `<tr>
            <td><input type="checkbox" class="lote-checkbox" data-id="${esc(l.id)}"></td>
            <td><span class="status-badge ${getStatusClass(s)}">${esc(s)}</span></td>
            <td>${formatDate(l.dtVencimento)}</td>
            <td>${esc(l.fornecedorCliente) || '—'}</td>
            <td>${esc(l.detalhes) || '—'}${l.parcela ? ` <small>(${esc(l.parcela)}/${esc(l.parcelaTotal)})</small>` : ''}</td>
            <td>${formatCurrency(l.valor)}</td>
            <td>${esc(l.correntista) || '—'}</td>
            <td>${esc(l.conta) || '—'}</td>
            <td>${esc(l.planoConta) || '—'}</td>
            <td>${esc(l.centroCusto) || '—'}</td>
            <td>${l.anexos === 'sim' ? '📎 Sim' : 'Não'}</td>
            <td>${esc(l.nrDocumento) || '—'}</td>
            <td>${l.dtPagamento ? formatDate(l.dtPagamento) : '—'}</td>
            <td>${l.vlrPago ? formatCurrency(l.vlrPago) : '—'}</td>
            <td>${esc(l.criadoPor) || '—'}</td>
            <td>${formatDate(l.dtEmissao)}</td>
            <td>${formatDate(l.criadoEm)}</td>
            <td>
                <button class="action-btn editar" title="Editar" data-action="edit" data-id="${esc(l.id)}">✎</button>
                <button class="action-btn editar" title="Boleto" data-action="boleto" data-id="${esc(l.id)}">🧾</button>
                <button class="action-btn editar" title="Recibo" data-action="recibo" data-id="${esc(l.id)}">📄</button>
                <button class="action-btn excluir" title="Excluir" data-action="del" data-id="${esc(l.id)}">✕</button>
            </td>
        </tr>`;
    }).join('');

    tbody.querySelectorAll('.action-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            switch (btn.dataset.action) {
                case 'edit': abrirModal(id); break;
                case 'del': excluirUm(id); break;
                case 'boleto': gerarBoleto(id); break;
                case 'recibo': gerarRecibo(id); break;
            }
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
            if (l.parcelaTotal) document.getElementById('nParcelas').value = 1;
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
        tipo: 'receita',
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
        await registrarAuditoria(id ? 'update' : 'create', 'contas-receber', id || 'novo', base.detalhes);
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
        await loadLaunches();
    } catch (e) { alert('Erro: ' + e.message); }
}

function selecionados() {
    return Array.from(document.querySelectorAll('.lote-checkbox:checked')).map(cb => cb.dataset.id);
}

async function baixaLote() {
    const ids = selecionados();
    if (!ids.length) { alert('Selecione ao menos um lançamento.'); return; }
    const dt = prompt('Data de recebimento (dd/mm/aaaa):', formatDate(new Date()));
    if (!dt) return;
    const [dia, mes, ano] = dt.split('/');
    const iso = `${ano}-${mes}-${dia}`;
    try {
        const batch = db.batch();
        ids.forEach(id => {
            const l = cacheLancamentos.find(x => x.id === id);
            batch.set(db.collection('lancamentos').doc(id),
                { situacao: 'Recebido', dtPagamento: iso, vlrPago: l?.valor || 0 }, { merge: true });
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

// ===== Boleto (linha digitável simulada) =====
function gerarBoleto(id) {
    const l = cacheLancamentos.find(x => x.id === id);
    if (!l) return;
    const linha = '34191.' + Math.floor(Math.random() * 90000 + 10000) + ' ' +
        Math.floor(Math.random() * 90000 + 10000) + ' ' +
        Math.floor(Math.random() * 90000 + 10000) + ' ' +
        Math.floor(Math.random() * 90000 + 10000) + ' ' +
        Math.floor(Math.random() * 90000 + 10000) + ' ' +
        Math.floor(Math.random() * 90000 + 10000);
    const win = window.open('', '_blank');
    const cli = escapeHtml(l.fornecedorCliente || '—');
const doc = escapeHtml(l.nrDocumento || l.id);
const venc = escapeHtml(formatDate(l.dtVencimento));
win.document.write(`<html><head><title>Boleto - ${cli}</title></head>
<body style="font-family:Arial;padding:30px;">
<h2>Boleto (Banco do Brasil)</h2>
<p><strong>Cliente:</strong> ${cli}</p>
<p><strong>Documento:</strong> ${doc}</p>
<p><strong>Vencimento:</strong> ${venc}</p>
<p><strong>Valor:</strong> ${formatCurrency(l.valor)}</p>
<p style="letter-spacing:2px;font-size:16px;border:1px dashed #000;padding:12px;display:inline-block;">${linha}</p>
<p><small>Documento gerado para teste — integração com boleto real pendente.</small></p>
</body></html>`);
    win.document.close();
}

// ===== Recibo =====
function gerarRecibo(id) {
    const l = cacheLancamentos.find(x => x.id === id);
    if (!l) return;
    const win = window.open('', '_blank');
    const forn = escapeHtml(l.fornecedorCliente || '—');
const det = escapeHtml(l.detalhes || '—');
const doc = escapeHtml(l.nrDocumento || l.id);
const venc = escapeHtml(formatDate(l.dtVencimento));
win.document.write(`<html><head><title>Recibo - ${forn}</title></head>
<body style="font-family:Arial;padding:40px;max-width:600px;margin:auto;">
<h2 style="text-align:center;">RECIBO</h2>
<p>Recebemos de <strong>${forn}</strong> a importância de
<strong style="font-size:18px;">${formatCurrency(l.vlrPago || l.valor)}</strong>
referente a <strong>${det}</strong>.</p>
<p>Documento nº ${doc} — Vencimento ${venc}.</p>
<p style="margin-top:60px;text-align:center;">______________________________<br>LevvFinn</p>
<p style="margin-top:30px;font-size:12px;color:#666;">Emitido em ${formatDate(new Date())}.</p>
</body></html>`);
    win.document.close();
}

window.editReceive = (id) => abrirModal(id);
window.deleteReceive = (id) => excluirUm(id);