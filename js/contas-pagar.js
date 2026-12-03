// LevvFinn - Contas a Pagar (manutenção completa, lote, parcelamento, cartão)
import { auth, db } from './auth.js';
import {
    SITUACOES, getStatusClass, formatCurrency, formatDate, toISODate,
    gerarParcelas, uid, registrarAuditoria, escapeHtml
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

    document.getElementById('situacaoFilter')?.addEventListener('change', renderTabela);
    document.getElementById('fornecedorFilter')?.addEventListener('change', renderTabela);
    document.getElementById('periodFilter')?.addEventListener('change', renderTabela);
    document.getElementById('searchFilter')?.addEventListener('input', renderTabela);

    document.getElementById('selectAllLote')?.addEventListener('change', (e) => {
        document.querySelectorAll('.lote-checkbox').forEach(cb => cb.checked = e.target.checked);
    });

    document.getElementById('btnBaixaLote')?.addEventListener('click', abrirBaixaLote);
    document.getElementById('modalBaixaLoteClose')?.addEventListener('click', () => { document.getElementById('modalBaixaLote').style.display = 'none'; });
    document.getElementById('baixaCancelar')?.addEventListener('click', () => { document.getElementById('modalBaixaLote').style.display = 'none'; });
    document.getElementById('baixaConfirmar')?.addEventListener('click', confirmarBaixaLote);
    document.getElementById('baixaSelectAll')?.addEventListener('change', (e) => {
        document.querySelectorAll('.baixa-cb').forEach(c => c.checked = e.target.checked);
    });
    document.getElementById('btnExcluirLote')?.addEventListener('click', excluirLote);
    const anexosBox = document.querySelector('#tab-anexos > div');
    if (anexosBox) {
        anexosBox.addEventListener('dragover', (e) => { e.preventDefault(); anexosBox.style.borderColor = 'var(--primary-color)'; });
        anexosBox.addEventListener('dragleave', () => { anexosBox.style.borderColor = 'var(--border)'; });
        anexosBox.addEventListener('drop', (e) => {
            e.preventDefault(); anexosBox.style.borderColor = 'var(--border)';
            const files = Array.from(e.dataTransfer.files || []);
            if (files.length) {
                const hist = document.getElementById('anexosHistorico');
                hist.innerHTML = files.map(f => `<div>📎 ${escapeHtml(f.name)} (${(f.size/1024).toFixed(0)} KB)</div>`).join('');
            }
        });
    }
    document.addEventListener('paste', (e) => {
        const items = Array.from(e.clipboardData?.items || []);
        const files = items.filter(i => i.kind === 'file').map(i => i.getAsFile()).filter(Boolean);
        if (files.length && document.getElementById('modalLancamento').style.display === 'flex') {
            const hist = document.getElementById('anexosHistorico');
            hist.innerHTML = files.map(f => `<div>📎 ${escapeHtml(f.name || 'colado')} (${(f.size/1024).toFixed(0)} KB)</div>`).join('');
        }
    }); 
    document.getElementById('anexoInput')?.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        const hist = document.getElementById('anexosHistorico');
        if (!files.length) return;
        const lines = [];
        for (const f of files) {
            let extra = '';
            if (f.type.startsWith('image/') && window.jsQR) {
                try {
                    const bmp = await createImageBitmap(f);
                    const canvas = document.createElement('canvas');
                    canvas.width = bmp.width; canvas.height = bmp.height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(bmp, 0, 0);
                    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const code = window.jsQR(img.data, img.width, img.height);
                    if (code?.data) extra = ` — CB: ${escapeHtml(code.data)}`;
                } catch (_) {}
            }
            lines.push(`<div>📎 ${escapeHtml(f.name)} (${(f.size/1024).toFixed(0)} KB)${extra}</div>`);
        }
        hist.innerHTML = lines.join('');
    });
    document.getElementById('btnVerFaturas')?.addEventListener('click', abrirVerFaturas);
    document.getElementById('modalVerFaturasClose')?.addEventListener('click', () => { document.getElementById('modalVerFaturas').style.display = 'none'; });
    document.getElementById('btnGerarLote')?.addEventListener('click', () => { document.getElementById('modalGerarLote').style.display = 'flex'; });
    document.getElementById('modalGerarLoteClose')?.addEventListener('click', () => { document.getElementById('modalGerarLote').style.display = 'none'; });
    document.getElementById('glCancelar')?.addEventListener('click', () => { document.getElementById('modalGerarLote').style.display = 'none'; });
    document.getElementById('glPreviewBtn')?.addEventListener('click', previewParcelas);
    document.getElementById('glGerar')?.addEventListener('click', gerarParcelasLote);
    document.getElementById('modalCartaoClose')?.addEventListener('click', () => { document.getElementById('modalCartao').style.display = 'none'; });
    document.getElementById('ccCancelar')?.addEventListener('click', () => { document.getElementById('modalCartao').style.display = 'none'; });
    document.getElementById('ccAddParcela')?.addEventListener('click', () => {
        const row = document.createElement('tr');
        row.innerHTML = `<td><input placeholder="1/10"></td><td><input type="date"></td><td><input></td><td><input></td><td><input></td><td><input></td><td><input type="number" step="0.01"></td>`;
        document.getElementById('ccParcelasBody').appendChild(row);
    });
    document.getElementById('ccSalvar')?.addEventListener('click', async () => {
        try {
            const data = {
                tipo: 'cartao', dtVencimento: document.getElementById('ccVenc').value,
                dtLancamento: document.getElementById('ccLanc').value,
                valor: Number(document.getElementById('ccValor').value) || 0,
                conta: document.getElementById('ccBanco').value,
                correntista: document.getElementById('ccCorr').value,
                situacao: 'A Pagar', criadoEm: new Date().toISOString()
            };
            await db.collection('lancamentos').add(data);
            await loadLancamentos();
            renderTabela();
            document.getElementById('modalCartao').style.display = 'none';
            alert('Fatura salva.');
        } catch (e) { alert('Erro: ' + e.message); }
    });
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

function abrirBaixaLote() {
    const body = document.getElementById('baixaBody');
    const abertos = cacheLancamentos.filter(l => ['A Pagar', 'Vencido', 'A Receber'].includes(l.situacao || 'A Pagar'));
    body.innerHTML = abertos.map(l => `<tr>
        <td><input type="checkbox" class="baixa-cb" data-id="${escapeHtml(l.id)}"></td>
        <td>${formatDate(l.dtVencimento)}</td>
        <td>${escapeHtml(l.fornecedorCliente) || '—'}</td>
        <td>${escapeHtml(l.detalhes) || '—'}</td>
        <td>${formatCurrency(l.valor)}</td>
        <td>${escapeHtml(l.situacao || 'A Pagar')}</td>
    </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhuma parcela em aberto</td></tr>';
    document.getElementById('modalBaixaLote').style.display = 'flex';
}

async function confirmarBaixaLote() {
    const ids = Array.from(document.querySelectorAll('.baixa-cb:checked')).map(c => c.dataset.id);
    if (!ids.length) { alert('Selecione ao menos uma parcela.'); return; }
    const conta = document.getElementById('baixaConta').value;
    const dt = document.getElementById('baixaDt').value;
    const vlr = Number(document.getElementById('baixaVlr').value) || 0;
    const multa = Number(document.getElementById('baixaMulta').value) || 0;
    const juros = Number(document.getElementById('baixaJuros').value) || 0;
    const desc = Number(document.getElementById('baixaDesc').value) || 0;
    try {
        for (const id of ids) {
            await db.collection('lancamentos').doc(id).update({
                situacao: 'Pago', conta, dtPagamento: dt, vlrPago: vlr, multa, juros, desconto: desc
            });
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
                tipo: 'pagamento', situacao: 'A Pagar', dtVencimento: venc, dtEmissao: emissao,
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

function abrirVerFaturas() {
    const body = document.getElementById('faturasBody');
    const cartoes = cacheLancamentos.filter(l => l.tipo === 'cartao' || l.tipo === 'Fatura Cartão' || (l.detalhes || '').toLowerCase().includes('fatura'));
    body.innerHTML = cartoes.map(l => `<tr>
        <td>${formatDate(l.dtVencimento)}</td>
        <td>${escapeHtml(l.conta) || '—'}</td>
        <td>${escapeHtml(l.correntista) || '—'}</td>
        <td>${formatCurrency(l.valor)}</td>
        <td>
            <button class="action-btn excluir" data-id="${escapeHtml(l.id)}" onclick="excluirUm('${escapeHtml(l.id)}')">✕</button>
        </td>
    </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhuma fatura</td></tr>';
    document.getElementById('modalVerFaturas').style.display = 'flex';
}

function renderTabela() {
    const tbody = document.getElementById('launchesTableBody');
    if (!tbody) return;

    const situacao = document.getElementById('situacaoFilter')?.value || 'all';
    const fornecedor = document.getElementById('fornecedorFilter')?.value || 'all';
    const periodo = document.getElementById('periodFilter')?.value || '';
    const busca = (document.getElementById('searchFilter')?.value || '').toLowerCase().trim();

    let lista = cacheLancamentos.slice();
    if (situacao !== 'all') lista = lista.filter(l => (l.situacao || 'A Pagar') === situacao);
    if (fornecedor !== 'all') lista = lista.filter(l => l.fornecedorCliente === fornecedor);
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
        const situacao = l.situacao || 'A Pagar';
        const esc = escapeHtml;
        return `<tr>
            <td><input type="checkbox" class="lote-checkbox" data-id="${esc(l.id)}"></td>
            <td><span class="status-badge ${getStatusClass(situacao)}">${esc(situacao)}</span></td>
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
                <button class="action-btn editar" title="Recibo" data-action="recibo" data-id="${esc(l.id)}">📄</button>
                <button class="action-btn excluir" title="Excluir" data-action="del" data-id="${esc(l.id)}">✕</button>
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
        rateio: document.getElementById('rateioInfo').value.trim(),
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
    const forn = escapeHtml(l.fornecedorCliente || '—');
    const det = escapeHtml(l.detalhes || '—');
    const doc = escapeHtml(l.nrDocumento || l.id);
    const venc = escapeHtml(formatDate(l.dtVencimento));
    const valor = formatCurrency(l.vlrPago || l.valor);
    const win = window.open('', '_blank');
    win.document.write(`<!DOCTYPE html><html><head><title>Recibo - ${forn}</title>
<style>body{font-family:Arial;padding:40px;max-width:640px;margin:auto;} h2{text-align:center;}
.btn{margin:8px;padding:8px 14px;cursor:pointer;}</style></head>
<body>
<h2>RECIBO DE PAGAMENTO</h2>
<p><strong>Prestador:</strong> <input id="prestador" value="LevvFinn" style="border:none;border-bottom:1px solid #999;width:60%;"></p>
<p><strong>Recebedor:</strong> ${forn}</p>
<p>Recebemos a importância de <strong style="font-size:18px;">${valor}</strong> referente a <strong>${det}</strong>.</p>
<p>Documento nº ${doc} — Vencimento ${venc}.</p>
<p>Data de pagamento: <input type="date" id="dtPag" value="${new Date().toISOString().slice(0,10)}"></p>
<p style="margin-top:60px;text-align:center;">______________________________<br>Assinatura</p>
<p style="margin-top:30px;font-size:12px;color:#666;">Emitido em ${formatDate(new Date())}.</p>
<div style="text-align:center;margin-top:20px;">
<button class="btn" onclick="window.print()">Imprimir / PDF</button>
<button class="btn" onclick="baixarWord()">Baixar Word</button>
</div>
<script>
function baixarWord(){
  const html = document.documentElement.outerHTML;
  const blob = new Blob(['\\ufeff', html], {type:'application/msword'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'recibo.doc';
  a.click();
}
</script>
</body></html>`);
    win.document.close();
}

// Expor para uso no HTML (inline handlers)
window.editLaunch = (id) => abrirModal(id);
window.deleteLaunch = (id) => excluirUm(id);