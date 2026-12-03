// LevvFinn - Contas v2 Unificado
import { auth, db, isRootUser } from './auth.js';
import { fetchCollectionScoped, isReceitaTipo } from './firestore-helper.js';
import { formatCurrency, formatDate, toISODate, registrarAuditoria, escapeHtml, attachFieldValidators } from './utils.js';

let cacheContas = [];
let cacheLanc = [];
let contaSelecionada = null;

document.addEventListener('DOMContentLoaded', () => {
  if (!localStorage.getItem('userUid')) {
    window.location.href = 'index.html';
    return;
  }
  attachFieldValidators(document);
  initEventListeners();
  loadContas();
  handleAcao();
});

function handleAcao() {
  const acao = new URLSearchParams(location.search).get('acao');
  if (!acao) return;
  if (acao === 'nova') abrirConta();
  else if (acao === 'transferir' || acao === 'aplicacao' || acao === 'aplicar') {
    setTimeout(() => abrirMov(acao === 'aplicar' ? 'aplicacao' : acao), 200);
  } else if (acao === 'encontro') {
    setTimeout(abrirEncontro, 200);
  } else if (acao === 'conciliar') {
    setTimeout(() => alert('Use o botão ✓ na linha da conta para conciliar.'), 200);
  }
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

  document.getElementById('mConta')?.addEventListener('change', (e) => {
    contaSelecionada = e.target.value;
    renderLancamentos();
  });
}

function fechar(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = 'none';
}

function saldoConta(nome) {
  let s = Number(cacheContas.find(c => c.nome === nome)?.saldoInicial || 0);
  cacheLanc.forEach(l => {
    if (l.conta === nome) {
      const sinal = isReceitaTipo(l.tipo) ? 1 : -1;
      s += sinal * (Number(l.valor) || 0);
    }
  });
  return s;
}

async function loadContas() {
  try {
    const [cs, ls] = await Promise.all([
      fetchCollectionScoped('contas'),
      fetchCollectionScoped('lancamentos', {
        sortFn: (a, b) => new Date(b.dtVencimento || b.dtLancamento || b.criadoEm || 0) - new Date(a.dtVencimento || a.dtLancamento || a.criadoEm || 0)
      })
    ]);

    cacheContas = cs;
    cacheLanc = ls;
    renderContas();
    preencherContaSelects();
    renderLancamentos();
  } catch (e) {
    console.error(e);
    const body = document.getElementById('contasBody');
    if (body) {
      body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar contas</td></tr>';
    }
  }
}

function renderContas() {
  const body = document.getElementById('contasBody');
  const total = cacheContas.reduce((s, c) => s + saldoConta(c.nome), 0);
  const saldoEl = document.getElementById('saldoTotal');
  const qtdEl = document.getElementById('qtdContas');
  if (saldoEl) saldoEl.textContent = formatCurrency(total);
  if (qtdEl) qtdEl.textContent = cacheContas.length;

  if (!body) return;
  if (!cacheContas.length) {
    body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhuma conta cadastrada</td></tr>';
    return;
  }

  body.innerHTML = cacheContas.map(c => {
    const s = saldoConta(c.nome);
    const conc = c.conciliado ? '<span class="status-badge status-pago">Conciliada</span>' : '<span class="status-badge status-pendente">Pendente</span>';
    return `
      <tr>
        <td>${escapeHtml(c.nome)}</td>
        <td>${escapeHtml(c.tipo || '—')}</td>
        <td>${conc}</td>
        <td><strong>${formatCurrency(s)}</strong></td>
        <td>
          <button type="button" class="action-btn" data-extrato="${escapeHtml(c.nome)}" title="Extrato">📄</button>
          <button type="button" class="action-btn" data-conciliar="${escapeHtml(c.id)}" title="Conciliar">✓</button>
        </td>
      </tr>
    `;
  }).join('');

  body.querySelectorAll('[data-extrato]').forEach(btn => {
    btn.addEventListener('click', () => abrirExtrato(btn.getAttribute('data-extrato')));
  });
  body.querySelectorAll('[data-conciliar]').forEach(btn => {
    btn.addEventListener('click', () => conciliarConta(btn.getAttribute('data-conciliar')));
  });
}

function preencherContaSelects() {
  const nomes = Array.from(new Set(cacheContas.map(c => c.nome).filter(Boolean))).sort();
  ['mConta', 'movContaOrigem', 'movContaDestino'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const atual = sel.value;
    sel.innerHTML = (id === 'mConta' ? '<option value="">Todas as contas</option>' : '') +
      nomes.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    if (atual && nomes.includes(atual)) sel.value = atual;
  });
}

function renderLancamentos() {
  const body = document.getElementById('lancamentosContaBody');
  if (!body) return;
  const lista = contaSelecionada ? cacheLanc.filter(l => l.conta === contaSelecionada) : cacheLanc.slice(0, 30);
  if (!lista.length) {
    body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:16px;color:var(--text-medium);">Sem lançamentos</td></tr>';
    return;
  }
  body.innerHTML = lista.map(l => {
    const rec = isReceitaTipo(l.tipo);
    return `
      <tr>
        <td>${formatDate(l.dtVencimento || l.dtLancamento || l.criadoEm)}</td>
        <td>${escapeHtml(l.conta || '—')}</td>
        <td>${escapeHtml(l.detalhes || l.descricao || '—')}</td>
        <td style="color:${rec ? 'var(--success-color)' : 'var(--error-color)'};">${rec ? '+' : '-'}${formatCurrency(l.valor)}</td>
        <td>${escapeHtml(l.situacao || '—')}</td>
      </tr>
    `;
  }).join('');
}

function abrirConta() {
  document.getElementById('formConta')?.reset();
  const el = document.getElementById('modalConta');
  if (el) el.style.display = 'flex';
}

async function salvarConta(e) {
  e.preventDefault();
  const nome = (document.getElementById('cNome')?.value || '').trim();
  const tipo = document.getElementById('cTipo')?.value || 'Corrente';
  const saldoInicial = Number(document.getElementById('cSaldoInicial')?.value || 0) || 0;
  if (!nome) return;

  try {
    const ref = await db.collection('contas').add({
      nome,
      tipo,
      saldoInicial,
      conciliado: false,
      uid: auth.currentUser?.uid || localStorage.getItem('userUid'),
      empresaId: localStorage.getItem('empresaId') || null,
      criadoEm: new Date().toISOString()
    });
    await registrarAuditoria('conta_criar', { id: ref.id, nome, tipo, saldoInicial });
    fechar('modalConta');
    await loadContas();
  } catch (err) {
    alert('Erro ao salvar conta: ' + err.message);
  }
}

function abrirMov(tipo) {
  document.getElementById('formMov')?.reset();
  const tEl = document.getElementById('movTipo');
  if (tEl) tEl.value = tipo;
  const dtEl = document.getElementById('movData');
  if (dtEl && !dtEl.value) dtEl.value = toISODate(new Date());
  const el = document.getElementById('modalMov');
  if (el) el.style.display = 'flex';
}

async function salvarMov(e) {
  e.preventDefault();
  const tipo = document.getElementById('movTipo')?.value || 'transferencia';
  const origem = document.getElementById('movContaOrigem')?.value || '';
  const destino = document.getElementById('movContaDestino')?.value || '';
  const valor = Number(document.getElementById('movValor')?.value || 0);
  const dt = document.getElementById('movData')?.value || toISODate(new Date());
  const obs = (document.getElementById('movObs')?.value || tipo).trim();

  if (!origem || valor <= 0) {
    alert('Informe a conta e um valor maior que zero.');
    return;
  }

  const base = {
    dtVencimento: dt,
    dtLancamento: dt,
    situacao: 'Pago',
    detalhes: obs,
    uid: auth.currentUser?.uid || localStorage.getItem('userUid'),
    empresaId: localStorage.getItem('empresaId') || null,
    criadoPor: localStorage.getItem('userEmail') || '',
    criadoEm: new Date().toISOString()
  };

  try {
    const writes = [db.collection('lancamentos').add({ ...base, tipo: 'despesa', conta: origem, valor })];
    if (destino && destino !== origem) {
      writes.push(db.collection('lancamentos').add({ ...base, tipo: 'receita', conta: destino, valor }));
    }
    await Promise.all(writes);
    await registrarAuditoria('conta_movimentacao', { tipo, origem, destino, valor, dt });
    fechar('modalMov');
    await loadContas();
  } catch (err) {
    alert('Erro ao registrar movimentação: ' + err.message);
  }
}

async function abrirEncontro() {
  if (!confirm('Registrar encontro de contas entre lançamentos pendentes?')) return;
  await registrarAuditoria('conta_encontro', { contas: cacheContas.length });
  alert('Encontro de contas registrado na auditoria.');
}

async function conciliarConta(id) {
  if (!id) return;
  try {
    await db.collection('contas').doc(id).set({
      conciliado: true,
      conciliadoEm: new Date().toISOString()
    }, { merge: true });
    await registrarAuditoria('conta_conciliar', { id });
    await loadContas();
  } catch (err) {
    alert('Erro ao conciliar conta: ' + err.message);
  }
}

function abrirExtrato(nomeConta) {
  const area = document.getElementById('extratoConteudo');
  const movs = cacheLanc.filter(l => l.conta === nomeConta);
  if (area) {
    area.innerHTML = `
      <h3 style="margin-bottom:10px;">Extrato — ${escapeHtml(nomeConta)}</h3>
      <p style="margin-bottom:12px;">Saldo atual: <strong>${formatCurrency(saldoConta(nomeConta))}</strong></p>
      ${movs.length ? movs.map(m => `
        <div style="padding:6px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;">
          <span>${formatDate(m.dtVencimento || m.criadoEm)} — ${escapeHtml(m.detalhes || '—')}</span>
          <strong>${isReceitaTipo(m.tipo) ? '+' : '-'}${formatCurrency(m.valor)}</strong>
        </div>
      `).join('') : '<p>Sem movimentações.</p>'}
    `;
  }
  const modal = document.getElementById('modalExtrato');
  if (modal) modal.style.display = 'flex';
}