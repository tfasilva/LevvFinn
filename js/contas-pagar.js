// LevvFinn - Contas a Pagar v2 Unificado
import { auth, db, isRootUser } from './auth.js';
import { fetchCollectionScoped } from './firestore-helper.js';
import {
  escapeHtml, uid, parseCurrencyBR, formatCurrency, formatDate,
  toISODate, getStatusClass, parseBarcode, attachFieldValidators,
  registrarAuditoria
} from './utils.js';

const SITUACOES_PAGAR = ['A Pagar', 'Pago', 'Previsão', 'Débito Automático', 'Vencido', 'Baixado'];

let cachePagar = [];
let cacheFaturas = [];
let anexosTempPagar = [];

document.addEventListener('DOMContentLoaded', () => {
  if (!localStorage.getItem('userUid')) {
    window.location.href = 'index.html';
    return;
  }

  attachFieldValidators(document);
  popularSituacoesPagar();
  initListenersPagar();
  loadLancamentosPagar();
  loadFaturasCartao();
  handleAcaoPagar();
});

function handleAcaoPagar() {
  const acao = new URLSearchParams(location.search).get('acao');
  if (!acao) return;
  if (acao === 'novo') abrirModalLancamento();
  else if (acao === 'cartao') abrirModalCartao();
  else if (acao === 'baixa') abrirModalBaixaLote();
  else if (acao === 'gerar') abrirModalGerarLote();
  else if (acao === 'recibo') abrirModalRecibo();
}

function popularSituacoesPagar() {
  const sel = document.getElementById('situacao');
  if (sel) {
    sel.innerHTML = SITUACOES_PAGAR.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  }

  const filter = document.getElementById('situacaoFilter');
  if (filter) {
    filter.innerHTML = '<option value="all">Todas as situações</option>' +
      SITUACOES_PAGAR.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  }

  const baixaFilter = document.getElementById('baixaSituacaoFilter');
  if (baixaFilter) {
    baixaFilter.innerHTML = '<option value="all">Todas pendentes</option>' +
      SITUACOES_PAGAR.filter(s => !['Pago', 'Baixado'].includes(s))
        .map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  }
}

function initListenersPagar() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.tab-panel').forEach(p => { p.style.display = 'none'; });
      const target = document.getElementById('tab-' + btn.dataset.tab);
      if (target) target.style.display = 'block';
    });
  });

  document.getElementById('btnNovo')?.addEventListener('click', () => abrirModalLancamento());
  document.getElementById('modalClose')?.addEventListener('click', fecharModalLancamento);
  document.getElementById('btnCancelar')?.addEventListener('click', fecharModalLancamento);
  document.getElementById('formLancamento')?.addEventListener('submit', salvarLancamentoPagar);

  document.getElementById('situacao')?.addEventListener('change', toggleCaixaPagamento);
  ['valor', 'multa', 'juros', 'atualizacaoMonetaria', 'desconto'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', calcularValorPagoAutomatico);
  });

  [
    'searchFilter', 'situacaoFilter', 'fornecedorFilter', 'periodFilter',
    'emissaoFilter', 'pagamentoFilter', 'valorFilter', 'planoFilter',
    'centroFilter', 'contaFilter', 'docFilter'
  ].forEach(id => {
    document.getElementById(id)?.addEventListener('input', renderTabela);
    document.getElementById(id)?.addEventListener('change', renderTabela);
  });

  document.getElementById('selectAllLote')?.addEventListener('change', e => {
    document.querySelectorAll('.lote-checkbox').forEach(cb => { cb.checked = e.target.checked; });
  });

  document.getElementById('btnExcluirLote')?.addEventListener('click', excluirLote);
  document.getElementById('btnBaixaLote')?.addEventListener('click', abrirModalBaixaLote);
  document.getElementById('modalBaixaLoteClose')?.addEventListener('click', fecharModalBaixaLote);
  document.getElementById('baixaCancelar')?.addEventListener('click', fecharModalBaixaLote);
  document.getElementById('baixaConfirmar')?.addEventListener('click', confirmarBaixaLote);
  document.getElementById('baixaSelectAll')?.addEventListener('change', e => {
    document.querySelectorAll('.baixa-cb').forEach(c => { c.checked = e.target.checked; });
  });

  ['baixaBusca', 'baixaSituacaoFilter', 'baixaFornecedorFilter'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', renderListaBaixaLote);
    document.getElementById(id)?.addEventListener('change', renderListaBaixaLote);
  });

  document.getElementById('btnGerarLote')?.addEventListener('click', abrirModalGerarLote);
  document.getElementById('modalGerarLoteClose')?.addEventListener('click', fecharModalGerarLote);
  document.getElementById('glCancelar')?.addEventListener('click', fecharModalGerarLote);
  document.getElementById('glPreviewBtn')?.addEventListener('click', previewParcelasPagar);
  document.getElementById('glGerar')?.addEventListener('click', gerarParcelasLotePagar);

  document.getElementById('btnCartao')?.addEventListener('click', abrirModalCartao);
  document.getElementById('modalCartaoClose')?.addEventListener('click', fecharModalCartao);
  document.getElementById('cartaoCancelar')?.addEventListener('click', fecharModalCartao);
  document.getElementById('formCartao')?.addEventListener('submit', salvarFaturaCartao);

  document.getElementById('btnVerFaturas')?.addEventListener('click', abrirModalVerFaturas);
  document.getElementById('modalVerFaturasClose')?.addEventListener('click', fecharModalVerFaturas);
  document.getElementById('fecharVerFaturas')?.addEventListener('click', fecharModalVerFaturas);

  document.getElementById('modalReciboClose')?.addEventListener('click', fecharModalRecibo);
  document.getElementById('fecharRecibo')?.addEventListener('click', fecharModalRecibo);
  document.getElementById('imprimirRecibo')?.addEventListener('click', () => window.print());

  document.getElementById('codigoBarras')?.addEventListener('change', aplicarCodigoBarras);
  document.getElementById('anexosInput')?.addEventListener('change', handleArquivosAnexos);
}

function toggleCaixaPagamento() {
  const sit = document.getElementById('situacao')?.value || '';
  const box = document.getElementById('caixaPagamentoBox');
  if (box) box.style.display = ['Pago', 'Baixado'].includes(sit) ? 'block' : 'none';
  if (['Pago', 'Baixado'].includes(sit)) {
    const dtPag = document.getElementById('dtPagamento');
    if (dtPag && !dtPag.value) dtPag.value = toISODate(new Date());
    calcularValorPagoAutomatico();
  }
}

function calcularValorPagoAutomatico() {
  const valor = parseCurrencyBR(document.getElementById('valor')?.value);
  const multa = parseCurrencyBR(document.getElementById('multa')?.value);
  const juros = parseCurrencyBR(document.getElementById('juros')?.value);
  const atual = parseCurrencyBR(document.getElementById('atualizacaoMonetaria')?.value);
  const desc = parseCurrencyBR(document.getElementById('desconto')?.value);
  const total = Math.max(0, valor + multa + juros + atual - desc);
  const campoPago = document.getElementById('vlrPago');
  if (campoPago) campoPago.value = total.toFixed(2);
}

async function loadLancamentosPagar() {
  const tbody = document.getElementById('launchesTableBody');
  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--text-medium);">Carregando...</td></tr>';
  }
  try {
    const all = await fetchCollectionScoped('lancamentos');
    cachePagar = all
      .filter(l => !['receita', 'receber', 'entrada', 'credito'].includes(String(l.tipo || '').toLowerCase()))
      .sort((a, b) => new Date(a.dtVencimento || 0) - new Date(b.dtVencimento || 0));
    popularFiltroFornecedores();
    renderTabela();
  } catch (err) {
    console.error('Erro ao carregar contas a pagar:', err);
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar lançamentos.</td></tr>';
    }
  }
}

function popularFiltroFornecedores() {
  const sel = document.getElementById('fornecedorFilter');
  if (!sel) return;
  const atual = sel.value;
  const nomes = Array.from(new Set(cachePagar.map(l => l.fornecedor).filter(Boolean))).sort();
  sel.innerHTML = '<option value="all">Todos os fornecedores</option>' +
    nomes.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
  if (atual && nomes.includes(atual)) sel.value = atual;
}

function getFiltradosPagar() {
  const q = (document.getElementById('searchFilter')?.value || '').trim().toLowerCase();
  const sit = document.getElementById('situacaoFilter')?.value || 'all';
  const forn = document.getElementById('fornecedorFilter')?.value || 'all';
  const venc = document.getElementById('periodFilter')?.value || '';
  const emissao = document.getElementById('emissaoFilter')?.value || '';
  const pagto = document.getElementById('pagamentoFilter')?.value || '';
  const valorMin = parseCurrencyBR(document.getElementById('valorFilter')?.value);
  const plano = (document.getElementById('planoFilter')?.value || '').trim().toLowerCase();
  const centro = (document.getElementById('centroFilter')?.value || '').trim().toLowerCase();
  const conta = (document.getElementById('contaFilter')?.value || '').trim().toLowerCase();
  const doc = (document.getElementById('docFilter')?.value || '').trim().toLowerCase();

  return cachePagar.filter(l => {
    if (sit !== 'all' && l.situacao !== sit) return false;
    if (forn !== 'all' && l.fornecedor !== forn) return false;
    if (venc && String(l.dtVencimento || '').slice(0, 10) !== venc) return false;
    if (emissao && String(l.dtEmissao || '').slice(0, 10) !== emissao) return false;
    if (pagto && String(l.dtPagamento || '').slice(0, 10) !== pagto) return false;
    if (valorMin > 0 && (Number(l.valor) || 0) < valorMin) return false;
    if (plano && !String(l.planoConta || '').toLowerCase().includes(plano)) return false;
    if (centro && !String(l.centroCusto || '').toLowerCase().includes(centro)) return false;
    if (conta && !String(l.conta || '').toLowerCase().includes(conta)) return false;
    if (doc && !String(l.numDocumento || '').toLowerCase().includes(doc)) return false;
    if (q) {
      const texto = Object.values(l).map(v => typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')).join(' ').toLowerCase();
      if (!texto.includes(q)) return false;
    }
    return true;
  });
}

function renderTabela() {
  const tbody = document.getElementById('launchesTableBody');
  if (!tbody) return;
  const lista = getFiltradosPagar();
  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum lançamento encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map(l => `
    <tr>
      <td><input type="checkbox" class="lote-checkbox" value="${escapeHtml(l.id)}"></td>
      <td><span class="status-badge ${getStatusClass(l.situacao)}">${escapeHtml(l.situacao || 'A Pagar')}</span></td>
      <td>${formatDate(l.dtVencimento)}</td>
      <td>${escapeHtml(l.fornecedor || '—')}</td>
      <td>${escapeHtml(l.detalhes || '—')}</td>
      <td>${formatCurrency(l.valor)}</td>
      <td>${escapeHtml(l.correntista || '—')}</td>
      <td>${escapeHtml(l.conta || '—')}</td>
      <td>${escapeHtml(l.planoConta || '—')}</td>
      <td>${escapeHtml(l.centroCusto || '—')}</td>
      <td>${(l.anexos && l.anexos.length) ? `📎 ${l.anexos.length}` : '—'}</td>
      <td>${escapeHtml(l.numDocumento || '—')}</td>
      <td>${formatDate(l.dtPagamento)}</td>
      <td>${l.vlrPago ? formatCurrency(l.vlrPago) : '—'}</td>
      <td>${escapeHtml(l.criadoPorNome || l.criadoPor || '—')}</td>
      <td>${formatDate(l.dtEmissao)}</td>
      <td>${formatDate(l.criadoEm)}</td>
      <td>
        <button type="button" class="action-btn editar" data-edit-id="${escapeHtml(l.id)}" title="Editar">✏️</button>
        <button type="button" class="action-btn excluir" data-del-id="${escapeHtml(l.id)}" title="Excluir">🗑️</button>
        <button type="button" class="action-btn" data-recibo-id="${escapeHtml(l.id)}" title="Recibo">📄</button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-edit-id]').forEach(btn => {
    btn.addEventListener('click', () => abrirModalLancamento(btn.getAttribute('data-edit-id')));
  });
  tbody.querySelectorAll('[data-del-id]').forEach(btn => {
    btn.addEventListener('click', () => excluirLancamentoPagar(btn.getAttribute('data-del-id')));
  });
  tbody.querySelectorAll('[data-recibo-id]').forEach(btn => {
    btn.addEventListener('click', () => abrirModalRecibo(btn.getAttribute('data-recibo-id')));
  });
}

function abrirModalLancamento(id = null) {
  const form = document.getElementById('formLancamento');
  form?.reset();
  anexosTempPagar = [];
  const editIdEl = document.getElementById('editId');
  if (editIdEl) editIdEl.value = '';
  const modalTitle = document.getElementById('modalTitle');
  if (modalTitle) modalTitle.textContent = id ? 'Editar Lançamento a Pagar' : 'Novo Lançamento a Pagar';

  if (id) {
    const item = cachePagar.find(x => x.id === id);
    if (item) {
      if (editIdEl) editIdEl.value = item.id;
      const setVal = (fieldId, val) => {
        const el = document.getElementById(fieldId);
        if (el) el.value = val ?? '';
      };
      setVal('situacao', item.situacao || 'A Pagar');
      setVal('dtVencimento', toISODate(item.dtVencimento));
      setVal('fornecedor', item.fornecedor);
      setVal('detalhes', item.detalhes);
      setVal('valor', item.valor);
      setVal('correntista', item.correntista);
      setVal('conta', item.conta);
      setVal('planoConta', item.planoConta);
      setVal('centroCusto', item.centroCusto);
      setVal('numDocumento', item.numDocumento);
      setVal('dtEmissao', toISODate(item.dtEmissao));
      setVal('dtPagamento', toISODate(item.dtPagamento));
      setVal('vlrPago', item.vlrPago);
      setVal('multa', item.multa);
      setVal('juros', item.juros);
      setVal('atualizacaoMonetaria', item.atualizacaoMonetaria);
      setVal('desconto', item.desconto);
      anexosTempPagar = Array.isArray(item.anexos) ? [...item.anexos] : [];
    }
  } else {
    const dtVenc = document.getElementById('dtVencimento');
    const dtEm = document.getElementById('dtEmissao');
    if (dtVenc && !dtVenc.value) dtVenc.value = toISODate(new Date());
    if (dtEm && !dtEm.value) dtEm.value = toISODate(new Date());
  }

  renderAnexosPagar();
  toggleCaixaPagamento();
  const modal = document.getElementById('modalLancamento');
  if (modal) modal.style.display = 'flex';
}

function fecharModalLancamento() {
  const modal = document.getElementById('modalLancamento');
  if (modal) modal.style.display = 'none';
}

async function salvarLancamentoPagar(e) {
  e.preventDefault();
  const editIdEl = document.getElementById('editId');
  const editId = editIdEl?.value || '';
  const valor = parseCurrencyBR(document.getElementById('valor')?.value);
  if (valor <= 0) {
    alert('Informe um valor maior que zero.');
    return;
  }

  const situacao = document.getElementById('situacao')?.value || 'A Pagar';
  const payload = {
    tipo: 'despesa',
    situacao,
    dtVencimento: document.getElementById('dtVencimento')?.value || toISODate(new Date()),
    fornecedor: (document.getElementById('fornecedor')?.value || '').trim(),
    detalhes: (document.getElementById('detalhes')?.value || '').trim(),
    valor,
    correntista: (document.getElementById('correntista')?.value || '').trim(),
    conta: (document.getElementById('conta')?.value || '').trim(),
    planoConta: (document.getElementById('planoConta')?.value || '').trim(),
    centroCusto: (document.getElementById('centroCusto')?.value || '').trim(),
    numDocumento: (document.getElementById('numDocumento')?.value || '').trim(),
    dtEmissao: document.getElementById('dtEmissao')?.value || toISODate(new Date()),
    dtPagamento: ['Pago', 'Baixado'].includes(situacao)
      ? (document.getElementById('dtPagamento')?.value || toISODate(new Date()))
      : '',
    vlrPago: ['Pago', 'Baixado'].includes(situacao)
      ? (parseCurrencyBR(document.getElementById('vlrPago')?.value) || valor)
      : 0,
    multa: parseCurrencyBR(document.getElementById('multa')?.value),
    juros: parseCurrencyBR(document.getElementById('juros')?.value),
    atualizacaoMonetaria: parseCurrencyBR(document.getElementById('atualizacaoMonetaria')?.value),
    desconto: parseCurrencyBR(document.getElementById('desconto')?.value),
    anexos: anexosTempPagar,
    uid: auth?.currentUser?.uid || localStorage.getItem('userUid'),
    empresaId: localStorage.getItem('empresaId') || null,
    criadoPor: localStorage.getItem('userEmail') || '',
    criadoPorNome: localStorage.getItem('userNome') || localStorage.getItem('userEmail') || ''
  };

  try {
    if (editId) {
      await db.collection('lancamentos').doc(editId).set({
        ...payload,
        atualizadoEm: new Date().toISOString()
      }, { merge: true });
      await registrarAuditoria('pagar_editar', { id: editId, fornecedor: payload.fornecedor, valor: payload.valor });
    } else {
      const ref = await db.collection('lancamentos').add({
        ...payload,
        criadoEm: new Date().toISOString()
      });
      await registrarAuditoria('pagar_criar', { id: ref.id, fornecedor: payload.fornecedor, valor: payload.valor });
    }
    fecharModalLancamento();
    await loadLancamentosPagar();
  } catch (err) {
    console.error('Erro ao salvar lançamento:', err);
    alert('Erro ao salvar: ' + err.message);
  }
}

async function excluirLancamentoPagar(id) {
  if (!confirm('Deseja realmente excluir este lançamento?')) return;
  try {
    await db.collection('lancamentos').doc(id).delete();
    await registrarAuditoria('pagar_excluir', { id });
    await loadLancamentosPagar();
  } catch (err) {
    alert('Erro ao excluir: ' + err.message);
  }
}

async function excluirLote() {
  const ids = Array.from(document.querySelectorAll('.lote-checkbox:checked')).map(cb => cb.value);
  if (!ids.length) {
    alert('Selecione ao menos um lançamento.');
    return;
  }
  if (!confirm(`Excluir ${ids.length} lançamento(s) selecionado(s)?`)) return;
  try {
    await Promise.all(ids.map(id => db.collection('lancamentos').doc(id).delete()));
    await registrarAuditoria('pagar_excluir_lote', { quantidade: ids.length, ids });
    await loadLancamentosPagar();
  } catch (err) {
    alert('Erro na exclusão em lote: ' + err.message);
  }
}

function abrirModalBaixaLote() {
  const dtBaixa = document.getElementById('baixaDataPagamento');
  if (dtBaixa && !dtBaixa.value) dtBaixa.value = toISODate(new Date());
  renderListaBaixaLote();
  const modal = document.getElementById('modalBaixaLote');
  if (modal) modal.style.display = 'flex';
}

function fecharModalBaixaLote() {
  const modal = document.getElementById('modalBaixaLote');
  if (modal) modal.style.display = 'none';
}

function renderListaBaixaLote() {
  const container = document.getElementById('baixaListaContainer');
  if (!container) return;
  const q = (document.getElementById('baixaBusca')?.value || '').trim().toLowerCase();
  const sit = document.getElementById('baixaSituacaoFilter')?.value || 'all';
  const marcadasTabela = new Set(Array.from(document.querySelectorAll('.lote-checkbox:checked')).map(cb => cb.value));

  const pendentes = cachePagar.filter(l => {
    if (['Pago', 'Baixado'].includes(l.situacao)) return false;
    if (sit !== 'all' && l.situacao !== sit) return false;
    if (q) {
      const hay = `${l.fornecedor || ''} ${l.detalhes || ''} ${l.numDocumento || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!pendentes.length) {
    container.innerHTML = '<div style="padding:14px;text-align:center;color:var(--text-medium);">Nenhuma conta pendente encontrada.</div>';
    return;
  }

  container.innerHTML = pendentes.map(l => `
    <label style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-bottom:1px solid var(--border);gap:10px;">
      <span style="display:flex;align-items:center;gap:8px;">
        <input type="checkbox" class="baixa-cb" value="${escapeHtml(l.id)}" ${marcadasTabela.has(l.id) ? 'checked' : ''}>
        <span>${formatDate(l.dtVencimento)} — <strong>${escapeHtml(l.fornecedor || 'Sem fornecedor')}</strong> (${escapeHtml(l.detalhes || '—')})</span>
      </span>
      <strong>${formatCurrency(l.valor)}</strong>
    </label>
  `).join('');
}

async function confirmarBaixaLote() {
  const ids = Array.from(document.querySelectorAll('.baixa-cb:checked')).map(cb => cb.value);
  if (!ids.length) {
    alert('Selecione ao menos uma conta para dar baixa.');
    return;
  }
  const dtPag = document.getElementById('baixaDataPagamento')?.value || toISODate(new Date());
  const conta = document.getElementById('baixaConta')?.value || '';

  try {
    await Promise.all(ids.map(id => {
      const item = cachePagar.find(x => x.id === id);
      const updateData = {
        situacao: 'Pago',
        dtPagamento: dtPag,
        vlrPago: Number(item?.valor || 0),
        atualizadoEm: new Date().toISOString()
      };
      if (conta) updateData.conta = conta;
      return db.collection('lancamentos').doc(id).set(updateData, { merge: true });
    }));
    await registrarAuditoria('pagar_baixa_lote', { quantidade: ids.length, ids, dtPagamento: dtPag });
    fecharModalBaixaLote();
    await loadLancamentosPagar();
  } catch (err) {
    alert('Erro na baixa em lote: ' + err.message);
  }
}

function abrirModalGerarLote() {
  const dtIni = document.getElementById('glPrimeiroVencimento');
  if (dtIni && !dtIni.value) dtIni.value = toISODate(new Date());
  const modal = document.getElementById('modalGerarLote');
  if (modal) modal.style.display = 'flex';
}

function fecharModalGerarLote() {
  const modal = document.getElementById('modalGerarLote');
  if (modal) modal.style.display = 'none';
}

function calcularParcelasLista() {
  const qtd = Math.max(1, parseInt(document.getElementById('glQtdParcelas')?.value || '1', 10));
  const valorTotal = parseCurrencyBR(document.getElementById('glValorTotal')?.value);
  const primeiroVenc = document.getElementById('glPrimeiroVencimento')?.value || toISODate(new Date());
  const baseDate = new Date(primeiroVenc + 'T12:00:00');
  const valorParcela = Number((valorTotal / qtd).toFixed(2));

  const lista = [];
  for (let i = 0; i < qtd; i++) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + i, baseDate.getDate());
    const vlr = i === qtd - 1 ? Number((valorTotal - valorParcela * (qtd - 1)).toFixed(2)) : valorParcela;
    lista.push({
      parcela: `${i + 1}/${qtd}`,
      dtVencimento: toISODate(d),
      valor: vlr
    });
  }
  return lista;
}

function previewParcelasPagar() {
  const preview = document.getElementById('glPreview');
  if (!preview) return;
  const parcelas = calcularParcelasLista();
  preview.innerHTML = parcelas.map(p =>
    `<div>Parcela ${p.parcela} — Venc.: ${formatDate(p.dtVencimento)} — <strong>${formatCurrency(p.valor)}</strong></div>`
  ).join('');
}

async function gerarParcelasLotePagar() {
  const parcelas = calcularParcelasLista();
  const fornecedor = (document.getElementById('glFornecedor')?.value || '').trim();
  const detalhes = (document.getElementById('glDetalhes')?.value || 'Lançamento parcelado').trim();
  const conta = (document.getElementById('glConta')?.value || '').trim();
  const planoConta = (document.getElementById('glPlanoConta')?.value || '').trim();
  const centroCusto = (document.getElementById('glCentroCusto')?.value || '').trim();

  if (!parcelas.length || parcelas.every(p => p.valor <= 0)) {
    alert('Informe um valor total válido.');
    return;
  }

  try {
    const baseDoc = {
      tipo: 'despesa',
      situacao: 'A Pagar',
      fornecedor,
      conta,
      planoConta,
      centroCusto,
      dtEmissao: toISODate(new Date()),
      uid: auth?.currentUser?.uid || localStorage.getItem('userUid'),
      empresaId: localStorage.getItem('empresaId') || null,
      criadoPor: localStorage.getItem('userEmail') || '',
      criadoEm: new Date().toISOString()
    };

    await Promise.all(parcelas.map(p => db.collection('lancamentos').add({
      ...baseDoc,
      detalhes: `${detalhes} (${p.parcela})`,
      dtVencimento: p.dtVencimento,
      valor: p.valor
    })));

    await registrarAuditoria('pagar_gerar_lote', { fornecedor, parcelas: parcelas.length });
    fecharModalGerarLote();
    await loadLancamentosPagar();
  } catch (err) {
    alert('Erro ao gerar parcelas: ' + err.message);
  }
}

function abrirModalCartao() {
  const dt = document.getElementById('cartaoVencimento');
  if (dt && !dt.value) dt.value = toISODate(new Date());
  const modal = document.getElementById('modalCartao');
  if (modal) modal.style.display = 'flex';
}

function fecharModalCartao() {
  const modal = document.getElementById('modalCartao');
  if (modal) modal.style.display = 'none';
}

async function salvarFaturaCartao(e) {
  e.preventDefault();
  const cartao = (document.getElementById('cartaoNome')?.value || '').trim();
  const valor = parseCurrencyBR(document.getElementById('cartaoValor')?.value);
  const dtVencimento = document.getElementById('cartaoVencimento')?.value || toISODate(new Date());
  const detalhes = (document.getElementById('cartaoDetalhes')?.value || `Fatura ${cartao}`).trim();

  if (!cartao || valor <= 0) {
    alert('Preencha o cartão e o valor da fatura.');
    return;
  }

  try {
    const docData = {
      tipo: 'despesa',
      origem: 'cartao_credito',
      cartao,
      fornecedor: cartao,
      detalhes,
      valor,
      dtVencimento,
      situacao: 'A Pagar',
      dtEmissao: toISODate(new Date()),
      uid: auth?.currentUser?.uid || localStorage.getItem('userUid'),
      empresaId: localStorage.getItem('empresaId') || null,
      criadoPor: localStorage.getItem('userEmail') || '',
      criadoEm: new Date().toISOString()
    };

    await Promise.all([
      db.collection('faturas_cartao').add(docData),
      db.collection('lancamentos').add(docData)
    ]);

    await registrarAuditoria('pagar_fatura_cartao', { cartao, valor, dtVencimento });
    fecharModalCartao();
    await Promise.all([loadLancamentosPagar(), loadFaturasCartao()]);
  } catch (err) {
    alert('Erro ao salvar fatura: ' + err.message);
  }
}

async function loadFaturasCartao() {
  try {
    cacheFaturas = await fetchCollectionScoped('faturas_cartao', {
      sortFn: (a, b) => new Date(b.dtVencimento || b.criadoEm || 0) - new Date(a.dtVencimento || a.criadoEm || 0)
    });
  } catch (_) {
    cacheFaturas = [];
  }
}

function abrirModalVerFaturas() {
  const body = document.getElementById('listaFaturasBody');
  if (body) {
    if (!cacheFaturas.length) {
      body.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:16px;color:var(--text-medium);">Nenhuma fatura registrada.</td></tr>';
    } else {
      body.innerHTML = cacheFaturas.map(f => `
        <tr>
          <td>${formatDate(f.dtVencimento)}</td>
          <td>${escapeHtml(f.cartao || '—')}</td>
          <td>${escapeHtml(f.detalhes || '—')}</td>
          <td>${formatCurrency(f.valor)}</td>
        </tr>
      `).join('');
    }
  }
  const modal = document.getElementById('modalVerFaturas');
  if (modal) modal.style.display = 'flex';
}

function fecharModalVerFaturas() {
  const modal = document.getElementById('modalVerFaturas');
  if (modal) modal.style.display = 'none';
}

function abrirModalRecibo(id = null) {
  const item = id ? cachePagar.find(x => x.id === id) : cachePagar[0];
  const area = document.getElementById('reciboConteudo');
  if (area) {
    if (!item) {
      area.innerHTML = '<p>Nenhum lançamento disponível para recibo.</p>';
    } else {
      area.innerHTML = `
        <div style="padding:16px;border:1px solid var(--border);border-radius:8px;">
          <h3 style="margin-bottom:10px;">Recibo de Pagamento</h3>
          <p><strong>Beneficiário / Fornecedor:</strong> ${escapeHtml(item.fornecedor || '—')}</p>
          <p><strong>Descrição:</strong> ${escapeHtml(item.detalhes || '—')}</p>
          <p><strong>Vencimento:</strong> ${formatDate(item.dtVencimento)}</p>
          <p><strong>Data Pagamento:</strong> ${formatDate(item.dtPagamento || item.dtVencimento)}</p>
          <p><strong>Valor:</strong> ${formatCurrency(item.vlrPago || item.valor)}</p>
          <p><strong>Documento:</strong> ${escapeHtml(item.numDocumento || '—')}</p>
        </div>
      `;
    }
  }
  const modal = document.getElementById('modalRecibo');
  if (modal) modal.style.display = 'flex';
}

function fecharModalRecibo() {
  const modal = document.getElementById('modalRecibo');
  if (modal) modal.style.display = 'none';
}

function aplicarCodigoBarras() {
  const parsed = parseBarcode(document.getElementById('codigoBarras')?.value || '');
  if (!parsed) return;
  if (parsed.valor && document.getElementById('valor')) {
    document.getElementById('valor').value = parsed.valor.toFixed(2);
    calcularValorPagoAutomatico();
  }
}

function handleArquivosAnexos(e) {
  const files = Array.from(e.target.files || []);
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = () => {
      anexosTempPagar.push({
        id: uid('anx_'),
        nome: file.name,
        tipo: file.type || 'application/octet-stream',
        tamanho: file.size,
        dataUrl: reader.result
      });
      renderAnexosPagar();
    };
    reader.readAsDataURL(file);
  });
}

function renderAnexosPagar() {
  const hist = document.getElementById('anexosHistorico');
  if (!hist) return;
  if (!anexosTempPagar.length) {
    hist.innerHTML = '<small style="color:var(--text-medium);">Nenhum anexo adicionado.</small>';
    return;
  }
  hist.innerHTML = anexosTempPagar.map(a =>
    `<div>📎 ${escapeHtml(a.nome)} (${Math.max(1, Math.round((a.tamanho || 0) / 1024))} KB)</div>`
  ).join('');
}