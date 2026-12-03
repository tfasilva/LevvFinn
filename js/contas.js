// LevvFinn - Contas (corrente, poupança, investimentos, transferências, aplicação/resgate)
import { auth, db } from './auth.js';
import { formatCurrency, formatDate, toISODate, registrarAuditoria, escapeHtml } from './utils.js';

let cacheContas = [];
let cacheLanc = [];
let contaSelecionada = null;

document.addEventListener('DOMContentLoaded', () => {
    if (!localStorage.getItem('userUid')) { window.location.href = 'index.html'; return; }
    initEventListeners();
    loadContas();
    handleAcao();
});

function handleAcao() {
    const acao = new URLSearchParams(location.search).get('acao');
    if (!acao) return;
    if (acao === 'nova') abrirConta();
    else if (acao === 'transferir' || acao === 'aplicacao' || acao === 'aplicar') abrirMov(acao === 'aplicar' ? 'aplicacao' : acao);
    else if (acao === 'encontro') setTimeout(abrirEncontro, 300);
    else if (acao === 'conciliar') setTimeout(() => alert('Use o botão ✓ na linha da conta para conciliar.'), 300);
}

function initEventListeners() {
    document.getElementById('btnNovaConta')?.addEventListener('click', () => abrirConta());
    document.getElementById('modalContaClose')?.addEventListener('click', () => fechar('modalConta'));
    document.getElementById('btnContaCancelar')?.addEventListener('click', () => fechar('modalConta'));
    document.getElementById('formConta')?.addEventListener('submit', salvarConta);

    document.getElementById('btnTransferir')?.addEventListener('click', () => abrirMov('transferencia'));
    document.getElementById('btnAplicar')?.addEventListener('click', () => abrirMov('aplicacao'));
    document.getElementById('btnEncontro')?.addEventListener('click', abrirEncontro);
    document.getElementById('modalMovClose')?.addEventListener('click', () => fechar('modalMov'));
    document.getElementById('btnMovCancelar')?.addEventListener('click', () => fechar('modalMov'));
    document.getElementById('modalExtratoClose')?.addEventListener('click', () => fechar('modalExtrato'));
    document.getElementById('formMov')?.addEventListener('submit', salvarMov);
    document.getElementById('mConta')?.addEventListener('change', (e) => { contaSelecionada = e.target.value; renderLancamentos(); });
}

function fechar(id) { document.getElementById(id).style.display = 'none'; }

function saldoConta(nome) {
    let s = Number(cacheContas.find(c => c.nome === nome)?.saldoInicial || 0);
    cacheLanc.forEach(l => {
        if (l.conta === nome) s += (l.tipo === 'credito' ? 1 : -1) * (Number(l.valor) || 0);
    });
    return s;
}

async function loadContas() {
    try {
        const uid = localStorage.getItem('userUid');
        const [cs, ls] = await Promise.all([
            db.collection('contas').where('uid', '==', uid).get(),
            db.collection('lancamentos').where('uid', '==', uid).get()
        ]);
        cacheContas = cs.docs.map(d => ({ id: d.id, ...d.data() }));
        cacheLanc = ls.docs.map(d => ({ id: d.id, ...d.data() }));
        renderContas();
        preencherContaSelects();
        if (contaSelecionada) renderLancamentos();
    } catch (e) {
        console.error(e);
        document.getElementById('contasBody').innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar</td></tr>';
    }
}

function renderContas() {
    const body = document.getElementById('contasBody');
    const total = cacheContas.reduce((s, c) => s + saldoConta(c.nome), 0);
    document.getElementById('saldoTotal').textContent = formatCurrency(total);
    document.getElementById('qtdContas').textContent = cacheContas.length;

    if (!cacheContas.length) {
        body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhuma conta cadastrada</td></tr>';
        return;
    }
    body.innerHTML = cacheContas.map(c => `<tr>
        <td>${escapeHtml(c.nome)}</td>
        <td>${escapeHtml(c.tipo) || '—'}</td>
        <td>${escapeHtml(c.banco) || '—'}</td>
        <td>${formatCurrency(saldoConta(c.nome))}</td>
        <td>
            <button class="action-btn editar" data-a="extrato" data-id="${escapeHtml(c.id)}" data-nome="${escapeHtml(c.nome)}" title="Extrato">📄</button>
            <button class="action-btn editar" data-a="concil" data-id="${escapeHtml(c.id)}" title="Conciliar">✓</button>
            <button class="action-btn editar" data-a="edit" data-id="${escapeHtml(c.id)}" title="Editar">✎</button>
            <button class="action-btn excluir" data-a="del" data-id="${escapeHtml(c.id)}" title="Excluir">✕</button>
        </td></tr>`).join('');
    body.querySelectorAll('.action-btn').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.a === 'edit') abrirConta(b.dataset.id);
        else if (b.dataset.a === 'concil') conciliarConta(b.dataset.id);
        else if (b.dataset.a === 'extrato') abrirExtrato(b.dataset.id, b.dataset.nome);
        else excluirConta(b.dataset.id);
    }));
}

function preencherContaSelects() {
    const opts = cacheContas.map(c => `<option value="${escapeHtml(c.nome)}">${escapeHtml(c.nome)}</option>`).join('');
    const mConta = document.getElementById('mConta');
    const mDest = document.getElementById('mContaDestino');
    const prev = mConta.value;
    mConta.innerHTML = opts;
    mDest.innerHTML = opts;
    if (prev) mConta.value = prev;
}

function abrirConta(id) {
    document.getElementById('formConta').reset();
    document.getElementById('contaId').value = id || '';
    document.getElementById('modalContaTitle').textContent = id ? 'Editar Conta' : 'Nova Conta';
    if (id) {
        const c = cacheContas.find(x => x.id === id);
        if (c) {
            document.getElementById('cNome').value = c.nome || '';
            document.getElementById('cTipo').value = c.tipo || 'Corrente';
            document.getElementById('cBanco').value = c.banco || '';
            document.getElementById('cSaldo').value = c.saldoInicial || 0;
        }
    }
    document.getElementById('modalConta').style.display = 'flex';
}

async function salvarConta(e) {
    e.preventDefault();
    const id = document.getElementById('contaId').value;
    const data = {
        uid: localStorage.getItem('userUid'),
        nome: document.getElementById('cNome').value.trim(),
        tipo: document.getElementById('cTipo').value,
        banco: document.getElementById('cBanco').value.trim(),
        saldoInicial: parseFloat(document.getElementById('cSaldo').value) || 0
    };
    try {
        if (id) await db.collection('contas').doc(id).set(data, { merge: true });
        else await db.collection('contas').add({ ...data, criadoEm: new Date().toISOString() });
        fechar('modalConta');
        await registrarAuditoria(id ? 'update' : 'create', 'contas', id || data.nome, data.nome);
        await loadContas();
    } catch (err) { alert('Erro: ' + err.message); }
}

async function excluirConta(id) {
    if (!confirm('Excluir esta conta?')) return;
    try { await db.collection('contas').doc(id).delete(); await loadContas(); }
    catch (e) { alert('Erro: ' + e.message); }
}

// ===== Conciliação bancária =====
async function abrirExtrato(id, nome) {
    const body = document.getElementById('extratoBody');
    const lancs = cacheLancamentos.filter(l => l.conta === nome || l.correntista === nome);
    body.innerHTML = lancs.map(l => `<tr>
        <td>${formatDate(l.dtLancamento)}</td>
        <td>${escapeHtml(l.descricao || l.detalhes || '—')}</td>
        <td>${l.tipo === 'entrada' || l.tipo === 'receita' ? 'Entrada' : 'Saída'}</td>
        <td>${formatCurrency(l.valor)}</td>
    </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--text-medium);">Sem lançamentos</td></tr>';
    document.getElementById('extratoTitle').textContent = 'Extrato - ' + nome;
    document.getElementById('modalExtrato').style.display = 'flex';
}
async function conciliarConta(id) {
    const c = cacheContas.find(x => x.id === id);
    if (!c) return;
    const lista = cacheLanc.filter(l => l.conta === c.nome);
    if (!lista.length) { alert('Sem lançamentos para conciliar.'); return; }
    if (!confirm(`Conciliar ${lista.length} lançamento(s) de "${c.nome}"?`)) return;
    try {
        const batch = db.batch();
        lista.forEach(l => batch.set(db.collection('lancamentos').doc(l.id), { conciliado: true }, { merge: true }));
        await batch.commit();
        await registrarAuditoria('update', 'contas', c.nome, 'conciliação de ' + lista.length + ' lançamentos');
        await loadContas();
        alert('Conta conciliada.');
    } catch (e) { alert('Erro: ' + e.message); }
}

// ===== Encontro de contas =====
function abrirEncontro() {
    if (cacheContas.length < 2) { alert('Cadastre ao menos duas contas.'); return; }
    const nomes = cacheContas.map(c => c.nome);
    const a = prompt('Conta A:\n' + nomes.join('\n'));
    if (!a || !nomes.includes(a)) return;
    const b = prompt('Conta B:\n' + nomes.join('\n'));
    if (!b || !nomes.includes(b)) return;
    const sa = saldoConta(a), sb = saldoConta(b);
    alert(`Encontro de contas\n\n${a}: ${formatCurrency(sa)}\n${b}: ${formatCurrency(sb)}\n\nDiferença: ${formatCurrency(sa - sb)}`);
}

function abrirMov(modo) {
    if (!cacheContas.length) { alert('Cadastre uma conta primeiro.'); return; }
    document.getElementById('formMov').reset();
    document.getElementById('movModo').value = modo;
    document.getElementById('movId').value = '';
    document.getElementById('mData').value = toISODate(new Date());
    preencherContaSelects();

    const tipoGroup = document.getElementById('mTipoGroup');
    const destGroup = document.getElementById('mContaDestinoGroup');
    const title = document.getElementById('modalMovTitle');

    if (modo === 'transferencia' || modo === 'aplicacao' || modo === 'resgate') {
        tipoGroup.style.display = 'none';
        destGroup.style.display = 'block';
        title.textContent = modo === 'transferencia' ? 'Transferência entre Contas' : (modo === 'aplicacao' ? 'Aplicação' : 'Resgate');
    } else {
        tipoGroup.style.display = 'block';
        destGroup.style.display = 'none';
        title.textContent = 'Novo Lançamento';
    }
    if (contaSelecionada) document.getElementById('mConta').value = contaSelecionada;
    document.getElementById('modalMov').style.display = 'flex';
}

async function salvarMov(e) {
    e.preventDefault();
    const modo = document.getElementById('movModo').value;
    const valor = parseFloat(document.getElementById('mValor').value) || 0;
    const data = document.getElementById('mData').value;
    const descricao = document.getElementById('mDescricao').value.trim() || (modo === 'transferencia' ? 'Transferência' : modo);
    const uid = localStorage.getItem('userUid');
    const batch = db.batch();
    const novo = (extra) => ({ uid, valor, dtLancamento: data, descricao, criadoEm: new Date().toISOString(), ...extra });

    try {
        if (modo === 'transferencia' || modo === 'aplicacao' || modo === 'resgate') {
            const origem = document.getElementById('mConta').value;
            const destino = document.getElementById('mContaDestino').value;
            if (origem === destino) { alert('Origem e destino devem ser diferentes.'); return; }
            if (modo === 'transferencia') {
                batch.set(db.collection('lancamentos').doc(), novo({ conta: origem, tipo: 'debito', categoria: 'transferencia' }));
                batch.set(db.collection('lancamentos').doc(), novo({ conta: destino, tipo: 'credito', categoria: 'transferencia' }));
            } else if (modo === 'aplicacao') {
                batch.set(db.collection('lancamentos').doc(), novo({ conta: origem, tipo: 'debito', categoria: 'aplicacao' }));
                batch.set(db.collection('lancamentos').doc(), novo({ conta: destino, tipo: 'credito', categoria: 'aplicacao' }));
            } else {
                batch.set(db.collection('lancamentos').doc(), novo({ conta: destino, tipo: 'debito', categoria: 'resgate' }));
                batch.set(db.collection('lancamentos').doc(), novo({ conta: origem, tipo: 'credito', categoria: 'resgate' }));
            }
        } else {
            const tipo = document.getElementById('mTipo').value;
            const conta = document.getElementById('mConta').value;
            const ref = document.getElementById('movId').value;
            const dataObj = novo({ conta, tipo, categoria: 'movimento' });
            if (ref) batch.set(db.collection('lancamentos').doc(ref), dataObj, { merge: true });
            else batch.set(db.collection('lancamentos').doc(), dataObj);
            contaSelecionada = conta;
        }
        await batch.commit();
        fechar('modalMov');
        await loadContas();
        renderLancamentos();
    } catch (err) { alert('Erro: ' + err.message); }
}

function renderLancamentos() {
    const body = document.getElementById('lancamentosBody');
    if (!body) return;
    const lista = cacheLanc.filter(l => l.conta === contaSelecionada);
    document.getElementById('tituloLancamentos').textContent = contaSelecionada ? `Lançamentos - ${contaSelecionada}` : 'Lançamentos';
    if (!contaSelecionada) { body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-medium);">Selecione uma conta</td></tr>'; return; }
    if (!lista.length) { body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum lançamento</td></tr>'; return; }
    const cls = t => t === 'credito' ? 'status-pago' : 'status-vencido';
    body.innerHTML = lista.map(l => `<tr>
        <td>${formatDate(l.dtLancamento)}</td>
        <td><span class="status-badge ${cls(l.tipo)}">${l.tipo === 'credito' ? 'Crédito' : 'Débito'}</span></td>
        <td>${escapeHtml(l.descricao) || '—'}${l.categoria && l.categoria !== 'movimento' ? ` <small>(${escapeHtml(l.categoria)})</small>` : ''}${l.conciliado ? ' <small style="color:var(--secondary-color);">✓ conciliado</small>' : ''}</td>
        <td>${formatCurrency(l.valor)}</td>
        <td><button class="action-btn excluir" data-id="${escapeHtml(l.id)}" title="Excluir">✕</button></td>
    </tr>`).join('');
    body.querySelectorAll('.action-btn').forEach(b => b.addEventListener('click', async () => {
        if (!confirm('Excluir lançamento?')) return;
        try { await db.collection('lancamentos').doc(b.dataset.id).delete(); await loadContas(); renderLancamentos(); }
        catch (e) { alert('Erro: ' + e.message); }
    }));
}