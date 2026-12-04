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

  // Conciliação
  document.getElementById('modalConciliarClose')?.addEventListener('click', () => fechar('modalConciliar'));
  document.getElementById('concCancelar')?.addEventListener('click', () => fechar('modalConciliar'));
  document.getElementById('concFiltrar')?.addEventListener('click', renderConcLista);
  document.getElementById('concVincular')?.addEventListener('click', confirmarConciliacao);
  ['concVencIni', 'concVencFim', 'concNumero', 'concFornecedor'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', renderConcLista);
  });

  // Extrato
  document.getElementById('extGerar')?.addEventListener('click', gerarExtrato);
  document.getElementById('extTicado')?.addEventListener('change', gerarExtrato);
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
  // Abre o modal de vinculação (estilo sistema de conciliação)
  const conta = cacheContas.find(c => c.id === id);
  if (!conta) return;

  cacheConcConta = conta;
  const modal = document.getElementById('modalConciliar');
  if (!modal) return;

  const title = document.getElementById('conciliarTitle');
  if (title) title.textContent = `Vincular Lançamento — ${conta.nome}`;
  renderConcLista();
  modal.style.display = 'flex';
}

// ===== Conciliação: vincula transação a lançamentos pendentes =====
let cacheConcConta = null;
let cacheConcSelecionados = new Set();

function pendentesConciliacao() {
  return cacheLanc.filter(l => {
    if (['Pago', 'Recebido', 'Baixado'].includes(l.situacao)) return false;
    if (l.faturaId && l.parcelaInfo) return false; // parcelas futuras não conciliam
    return true;
  });
}

function renderConcLista() {
  const body = document.getElementById('concBody');
  if (!body) return;

  const vencIni = document.getElementById('concVencIni')?.value || '';
  const vencFim = document.getElementById('concVencFim')?.value || '';
  const numero = (document.getElementById('concNumero')?.value || '').trim().toLowerCase();
  const fornecedor = (document.getElementById('concFornecedor')?.value || '').trim().toLowerCase();

  const lista = pendentesConciliacao().filter(l => {
    const venc = String(l.dtVencimento || '').slice(0, 10);
    if (vencIni && venc < vencIni) return false;
    if (vencFim && venc > vencFim) return false;
    if (numero && !String(l.numDocumento || '').toLowerCase().includes(numero)) return false;
    if (fornecedor) {
      const nome = String(l.fornecedor || l.cliente || '').toLowerCase();
      if (!nome.includes(fornecedor)) return false;
    }
    return true;
  }).sort((a, b) => String(a.dtVencimento || '').localeCompare(String(b.dtVencimento || '')));

  if (!lista.length) {
    body.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:18px;color:var(--text-medium);">Nenhum lançamento pendente encontrado.</td></tr>';
  } else {
    body.innerHTML = lista.map(l => {
      const valor = Number(l.valor) || 0;
      const juros = Number(l.juros) || 0;
      const multa = Number(l.multa) || 0;
      const desc = Number(l.desconto) || 0;
      const aBaixar = valor + juros + multa - desc;
      return `
        <tr>
          <td><input type="checkbox" class="conc-cb" data-id="${escapeHtml(l.id)}" data-abater="${aBaixar}" ${cacheConcSelecionados.has(l.id) ? 'checked' : ''}></td>
          <td>${escapeHtml(l.numDocumento || '—')}</td>
          <td>${formatDate(l.dtVencimento)}</td>
          <td>${escapeHtml(l.detalhes || '—')}</td>
          <td>${escapeHtml(l.fornecedor || l.cliente || '—')}</td>
          <td>${formatCurrency(valor)}</td>
          <td>${juros ? formatCurrency(juros) : '—'}</td>
          <td>${multa ? formatCurrency(multa) : '—'}</td>
          <td>${desc ? formatCurrency(desc) : '—'}</td>
          <td><strong>${formatCurrency(aBaixar)}</strong></td>
        </tr>
      `;
    }).join('');
  }

  // total da seleção
  const total = lista
    .filter(l => cacheConcSelecionados.has(l.id))
    .reduce((a, l) => {
      const valor = Number(l.valor) || 0;
      return a + valor + (Number(l.juros) || 0) + (Number(l.multa) || 0) - (Number(l.desconto) || 0);
    }, 0);
  const totalEl = document.getElementById('concTotal');
  if (totalEl) totalEl.textContent = formatCurrency(total);
  const countEl = document.getElementById('concCount');
  if (countEl) countEl.textContent = `Mostrando ${lista.length} registro(s)`;

  body.querySelectorAll('.conc-cb').forEach(cb => {
    cb.addEventListener('change', () => {
      const id = cb.getAttribute('data-id');
      if (cb.checked) cacheConcSelecionados.add(id);
      else cacheConcSelecionados.delete(id);
      renderConcLista();
    });
  });
}

async function confirmarConciliacao() {
  if (!cacheConcConta || !cacheConcSelecionados.size) {
    alert('Selecione ao menos um lançamento para vincular.');
    return;
  }
  try {
    await Promise.all([...cacheConcSelecionados].map(id => {
      const l = cacheLanc.find(x => x.id === id);
      const update = {
        situacao: isReceitaTipo(l?.tipo) ? 'Recebido' : 'Pago',
        conta: cacheConcConta.nome,
        dtPagamento: toISODate(new Date()),
        vlrPago: Number(l?.valor) || 0,
        conciliadoEm: new Date().toISOString(),
        atualizadoEm: new Date().toISOString()
      };
      return db.collection('lancamentos').doc(id).set(update, { merge: true });
    }));
    await db.collection('contas').doc(cacheConcConta.id).set({
      conciliado: true,
      conciliadoEm: new Date().toISOString()
    }, { merge: true });
    await registrarAuditoria('conta_conciliar', { conta: cacheConcConta.nome, vinculados: cacheConcSelecionados.size });
    window.LevFinApp?.notify(`${cacheConcSelecionados.size} lançamento(s) vinculado(s) e conciliado(s).`, 'success');
    cacheConcSelecionados = new Set();
    const modal = document.getElementById('modalConciliar');
    if (modal) modal.style.display = 'none';
    await loadContas();
  } catch (err) {
    alert('Erro ao conciliar: ' + err.message);
  }
}

function abrirExtrato(nomeConta) {
  const modal = document.getElementById('modalExtrato');
  if (!modal) return;
  // chips de seleção multi-contas
  const chipsBox = document.getElementById('extratoContasChips');
  if (chipsBox) {
    chipsBox.innerHTML = cacheContas.map(c => `
      <button type="button" class="chip" data-conta-chip="${escapeHtml(c.nome)}" style="cursor:pointer;border:none;">${escapeHtml(c.nome)}${nomeConta === c.nome ? ' ✓' : ''}</button>
    `).join('');
    chipsBox.querySelectorAll('[data-conta-chip]').forEach(b => {
      b.addEventListener('click', () => {
        extContasSel = extContasSel.includes(b.getAttribute('data-conta-chip'))
          ? extContasSel.filter(x => x !== b.getAttribute('data-conta-chip'))
          : [...extContasSel, b.getAttribute('data-conta-chip')];
        abrirExtrato(nomeConta);
      });
    });
  }
  if (nomeConta && !extContasSel.includes(nomeConta)) extContasSel = [nomeConta];
  const de = document.getElementById('extDe');
  const ate = document.getElementById('extAte');
  if (de && !de.value) {
    const d = new Date(); d.setDate(d.getDate() - 30);
    de.value = toISODate(d);
  }
  if (ate && !ate.value) ate.value = toISODate(new Date());
  gerarExtrato();
  modal.style.display = 'flex';
}

let extContasSel = [];

function gerarExtrato() {
  const body = document.getElementById('extratoBody');
  if (!body) return;
  const de = document.getElementById('extDe')?.value || '';
  const ate = document.getElementById('extAte')?.value || '';
  const ticado = document.getElementById('extTicado')?.value || 'todos';

  const contasFiltro = extContasSel.length ? extContasSel : null;
  const movs = cacheLanc.filter(l => {
    if (contasFiltro && !contasFiltro.includes(l.conta)) return false;
    const dt = String(l.dtVencimento || l.dtLancamento || l.criadoEm || '').slice(0, 10);
    if (de && dt < de) return false;
    if (ate && dt > ate) return false;
    if (ticado === 'sim' && !l.conciliadoEm) return false;
    if (ticado === 'nao' && l.conciliadoEm) return false;
    return true;
  }).sort((a, b) => String(a.dtVencimento || '').localeCompare(String(b.dtVencimento || '')));

  let saldo = 0;
  body.innerHTML = movs.map(m => {
    const rec = isReceitaTipo(m.tipo);
    saldo += (rec ? 1 : -1) * (Number(m.valor) || 0);
    return `
      <tr>
        <td>${formatDate(m.dtVencimento || m.dtLancamento || m.criadoEm)}</td>
        <td>${escapeHtml(m.detalhes || m.descricao || '—')}</td>
        <td>${escapeHtml(m.conta || '—')}</td>
        <td>${rec ? 'Entrada' : 'Saída'}</td>
        <td style="color:${rec ? 'var(--success-text)' : 'var(--danger-text)'};font-weight:600;">${rec ? '+' : '-'}${formatCurrency(m.valor)}</td>
        <td>${m.conciliadoEm ? '<span class="status-badge status-pago">Ticado</span>' : '<span class="status-badge status-pendente">—</span>'}</td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="6" style="text-align:center;padding:18px;color:var(--text-medium);">Nenhum lançamento no período.</td></tr>';

  const totalEl = document.getElementById('extratoTotal');
  if (totalEl) totalEl.textContent = formatCurrency(saldo);
  const countEl = document.getElementById('extratoCount');
  if (countEl) countEl.textContent = `${movs.length} lançamento(s)`;
}
// ===================== Conciliação Automática (OFX/CSV) =====================
// Importa o extrato do banco (.ofx ou .csv), faz match automático por valor e
// data com lançamentos em aberto e permite vincular com 1 clique.

let ofxTransacoes = [];
let ofxContaNome = '';

function abrirConcAuto() {
  const modal = document.getElementById('modalConcAuto');
  if (!modal) return;
  const sel = document.getElementById('ofxConta');
  if (sel) {
    sel.innerHTML = cacheContas.map(c => `<option value="${escapeHtml(c.nome)}">${escapeHtml(c.nome)}</option>`).join('');
  }
  document.getElementById('ofxBody').innerHTML = '<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--text-medium);">Importe um arquivo para ver as transações.</td></tr>';
  modal.style.display = 'flex';
}

// Parser OFX simples (SGML): extrai DTPOSTED, TRNAMT, NAME/MEMO
function parseOFX(texto) {
  const txs = [];
  const re = /<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi;
  let m;
  while ((m = re.exec(texto)) !== null) {
    const bloco = m[1];
    const pega = (tag) => {
      const r = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i');
      const v = bloco.match(r);
      return v ? v[1].trim() : '';
    };
    const dtRaw = pega('DTPOSTED');
    const valorRaw = pega('TRNAMT');
    const desc = pega('NAME') || pega('MEMO') || 'Sem descrição';
    const dt = dtRaw.length >= 8 ? `${dtRaw.slice(0, 4)}-${dtRaw.slice(4, 6)}-${dtRaw.slice(6, 8)}` : '';
    const valor = parseFloat(valorRaw.replace(',', '.')) || 0;
    if (dt && valor) txs.push({ dt, valor, desc });
  }
  return txs;
}

// Parser CSV: data;valor;descrição (aceita , ou ; e datas dd/mm/aaaa ou aaaa-mm-dd)
function parseCSV(texto) {
  const linhas = texto.split(/\r?\n/).filter(l => l.trim());
  const txs = [];
  for (const linha of linhas) {
    const cols = linha.split(/[;,\t]/).map(c => c.replace(/^"|"$/g, '').trim());
    if (cols.length < 2) continue;
    let dt = '';
    let valor = NaN;
    let desc = cols[2] || cols[1] || '';
    for (const c of cols) {
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(c)) {
        const [d, mth, y] = c.split('/');
        dt = `${y}-${mth}-${d}`;
      } else if (/^\d{4}-\d{2}-\d{2}/.test(c)) {
        dt = c.slice(0, 10);
      }
      const num = parseFloat(c.replace(/\s|R\$|\./g, '').replace(',', '.'));
      if (Number.isFinite(num) && Math.abs(num) > 0.001 && valor === undefined) valor = num;
      if (Number.isFinite(num)) valor = num;
    }
    if (dt && Number.isFinite(valor)) txs.push({ dt, valor, desc });
  }
  return txs;
}

// Match: mesmo valor (±0.02) e data dentro de ±5 dias
function matchAutomatico(tx) {
  let melhor = null;
  let melhorScore = -1;
  for (const l of pendentesConciliacao()) {
    const valorLanc = Number(l.valor) || 0;
    if (Math.abs(Math.abs(tx.valor) - valorLanc) > 0.02) continue;
    const dtLanc = String(l.dtVencimento || '').slice(0, 10);
    if (!dtLanc) continue;
    const dias = Math.abs(new Date(tx.dt) - new Date(dtLanc)) / 86400000;
    if (dias > 5) continue;
    const score = 100 - dias * 10;
    if (score > melhorScore) { melhorScore = score; melhor = l; }
  }
  return melhor;
}

async function handleOfxFile(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const texto = await file.text();
  ofxContaNome = document.getElementById('ofxConta')?.value || '';
  const isOfx = /\.ofx$/i.test(file.name) || /<STMTTRN>/i.test(texto);
  ofxTransacoes = isOfx ? parseOFX(texto) : parseCSV(texto);
  renderOfx();
}

function renderOfx() {
  const body = document.getElementById('ofxBody');
  if (!body) return;
  if (!ofxTransacoes.length) {
    body.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--text-medium);">Nenhuma transação reconhecida no arquivo. Verifique o formato (.ofx ou CSV data;valor;descrição).</td></tr>';
    return;
  }
  body.innerHTML = ofxTransacoes.map((tx, i) => {
    const match = matchAutomatico(tx);
    const status = match
      ? '<span class="status-badge status-pago">Encontrado</span>'
      : '<span class="status-badge status-vencido">Não encontrado</span>';
    const acao = match
      ? `<label style="font-size:12px;display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" class="ofx-cb" data-idx="${i}" checked> Vincular</label>`
      : `<button type="button" class="action-btn" title="Vincular manualmente" data-ofx-manual="${i}">✎</button>`;
    return `
      <tr>
        <td>${status}</td>
        <td>${formatDate(tx.dt)}</td>
        <td style="color:${tx.valor >= 0 ? 'var(--success-text)' : 'var(--danger-text)'};font-weight:600;">${formatCurrency(tx.valor)}</td>
        <td>${escapeHtml(tx.desc)}</td>
        <td>${match ? `${escapeHtml(match.detalhes || '')} <small>(${formatDate(match.dtVencimento)})</small>` : '—'}</td>
        <td>${acao}</td>
      </tr>
    `;
  }).join('');
  const count = document.getElementById('ofxCount');
  if (count) count.textContent = `${ofxTransacoes.length} transação(ões) importada(s)`;
}

async function confirmarOfx() {
  const selecionadas = [...document.querySelectorAll('.ofx-cb:checked')].map(cb => parseInt(cb.getAttribute('data-idx'), 10));
  if (!selecionadas.length) {
    alert('Selecione transações para conciliar.');
    return;
  }
  try {
    let n = 0;
    for (const idx of selecionadas) {
      const tx = ofxTransacoes[idx];
      const match = matchAutomatico(tx);
      if (!match) continue;
      await db.collection('lancamentos').doc(match.id).set({
        situacao: isReceitaTipo(match.tipo) ? 'Recebido' : 'Pago',
        conta: ofxContaNome,
        dtPagamento: tx.dt,
        vlrPago: Math.abs(tx.valor),
        conciliadoEm: new Date().toISOString(),
        atualizadoEm: new Date().toISOString()
      }, { merge: true });
      n++;
    }
    await registrarAuditoria('conciliacao_automatica', { conta: ofxContaNome, conciliadas: n });
    window.LevFinApp?.notify(`${n} transação(ões) conciliada(s) automaticamente.`, 'success');
    fechar('modalConcAuto');
    await loadContas();
  } catch (err) {
    alert('Erro na conciliação automática: ' + err.message);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('btnConcAuto')?.addEventListener('click', abrirConcAuto);
  document.getElementById('modalConcAutoClose')?.addEventListener('click', () => fechar('modalConcAuto'));
  document.getElementById('ofxCancelar')?.addEventListener('click', () => fechar('modalConcAuto'));
  document.getElementById('ofxFile')?.addEventListener('change', handleOfxFile);
  document.getElementById('ofxConfirmar')?.addEventListener('click', confirmarOfx);
});
