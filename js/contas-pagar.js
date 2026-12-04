// LevvFinn - Contas a Pagar v2 Unificado
import { auth, db, isRootUser } from './auth.js';
import { fetchCollectionScoped } from './firestore-helper.js';
import {
  escapeHtml, uid, parseCurrencyBR, formatCurrency, formatDate,
  toISODate, getStatusClass, parseBarcode, attachFieldValidators,
  registrarAuditoria, exportarWord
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
  initColunasPopover();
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
  document.getElementById('ccAddItem')?.addEventListener('click', () => { ccItensTemp.push(itemCartaoVazio()); renderItensCartao(); });
  document.getElementById('ccAddParcelado')?.addEventListener('click', () => {
    const it = itemCartaoVazio();
    it.parcelamento = '1/10';
    it.qtdParcelas = 10;
    ccItensTemp.push(it);
    renderItensCartao();
  });

  document.getElementById('btnVerFaturas')?.addEventListener('click', abrirModalVerFaturas);
  document.getElementById('modalVerFaturasClose')?.addEventListener('click', fecharModalVerFaturas);
  document.getElementById('fecharVerFaturas')?.addEventListener('click', fecharModalVerFaturas);

  document.getElementById('modalReciboClose')?.addEventListener('click', fecharModalRecibo);
  document.getElementById('fecharRecibo')?.addEventListener('click', fecharModalRecibo);
  document.getElementById('imprimirRecibo')?.addEventListener('click', () => window.print());
  document.getElementById('wordRecibo')?.addEventListener('click', () => exportarWord(document.getElementById('reciboConteudo')?.querySelector('div'), 'recibo-pagamento'));

  document.getElementById('codigoBarras')?.addEventListener('change', aplicarCodigoBarras);
  document.getElementById('anexosInput')?.addEventListener('change', handleArquivosAnexos);

  document.getElementById('modalAnexosClose')?.addEventListener('click', () => {
    const m = document.getElementById('modalAnexosSalvos');
    if (m) m.style.display = 'none';
  });
  document.getElementById('anexosSalvarFechar')?.addEventListener('click', () => {
    const m = document.getElementById('modalAnexosSalvos');
    if (m) m.style.display = 'none';
  });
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
    const all = await Promise.race([
      fetchCollectionScoped('lancamentos'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Tempo esgotado ao carregar. Recarregue a página.')), 25000))
    ]);
    cachePagar = all
      .filter(l => !['receita', 'receber', 'entrada', 'credito'].includes(String(l.tipo || '').toLowerCase()))
      .sort((a, b) => new Date(a.dtVencimento || 0) - new Date(b.dtVencimento || 0));
    popularFiltroFornecedores();
    renderTabela();
  } catch (err) {
    console.error('Erro ao carregar contas a pagar:', err);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar lançamentos: ${escapeHtml(err.message || 'desconhecido')}<br><button class="btn-secondary" style="margin-top:8px;" onclick="location.reload()">🔄 Recarregar</button></td></tr>`;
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
  atualizarRodapeChips(lista);
  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum lançamento encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map(l => `
    <tr>
      <td><input type="checkbox" class="lote-checkbox" value="${escapeHtml(l.id)}"></td>
      <td><span class="status-badge ${getStatusClass(l.situacao)}">${escapeHtml(l.situacao || 'A Pagar')}</span></td>
      <td><input type="date" class="inline-edit dt-venc" data-id="${escapeHtml(l.id)}" value="${escapeHtml(String(l.dtVencimento || '').slice(0, 10))}" title="Editar vencimento"></td>
      <td>${escapeHtml(l.fornecedor || '—')}</td>
      <td>${escapeHtml(l.detalhes || '—')}</td>
      <td><input type="number" class="inline-edit vl-valor" data-id="${escapeHtml(l.id)}" value="${Number(l.valor) || 0}" step="0.01" min="0" style="width:110px;" title="Editar valor"></td>
      <td>${escapeHtml(l.correntista || '—')}</td>
      <td>${escapeHtml(l.conta || '—')}</td>
      <td>${escapeHtml(l.planoConta || '—')}</td>
      <td>${escapeHtml(l.centroCusto || '—')}</td>
      <td>${(l.anexos && l.anexos.length)
        ? `<button type="button" class="action-btn" data-anexos-id="${escapeHtml(l.id)}" title="Ver anexos">📎 ${l.anexos.length}</button>`
        : '—'}</td>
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
  tbody.querySelectorAll('[data-anexos-id]').forEach(btn => {
    btn.addEventListener('click', () => abrirAnexosSalvos(btn.getAttribute('data-anexos-id')));
  });
  aplicarEdicaoInline();
}

// Lista anexos já salvos no lançamento, com visualizar/baixar/renomear — em modal dedicado
function abrirAnexosSalvos(lancamentoId) {
  const item = cachePagar.find(x => x.id === lancamentoId);
  if (!item || !Array.isArray(item.anexos) || !item.anexos.length) {
    alert('Nenhum anexo neste lançamento.');
    return;
  }
  const container = document.getElementById('anexosSalvosLista');
  if (!container) return;

  container.innerHTML = item.anexos.map((a, i) => `
    <div style="display:flex;align-items:center;gap:8px;padding:10px 8px;border-bottom:1px solid var(--border);">
      <span style="flex:1;">📎 <strong>${escapeHtml(a.nome)}</strong> <small style="color:var(--text-muted);">(${Math.max(1, Math.round((a.tamanho || 0) / 1024))} KB)</small></span>
      <button type="button" class="action-btn" data-sv-view="${i}" title="Visualizar">👁️</button>
      <button type="button" class="action-btn" data-sv-down="${i}" title="Baixar">⬇️</button>
      <button type="button" class="action-btn editar" data-sv-ren="${i}" title="Renomear">✏️</button>
    </div>
  `).join('');

  container.querySelectorAll('[data-sv-view]').forEach(btn => {
    btn.addEventListener('click', () => visualizarAnexo(item.anexos[parseInt(btn.getAttribute('data-sv-view'), 10)]));
  });
  container.querySelectorAll('[data-sv-down]').forEach(btn => {
    btn.addEventListener('click', () => baixarAnexo(item.anexos[parseInt(btn.getAttribute('data-sv-down'), 10)]));
  });
  container.querySelectorAll('[data-sv-ren]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const idx = parseInt(btn.getAttribute('data-sv-ren'), 10);
      const a = item.anexos[idx];
      if (!a) return;
      const novo = prompt('Novo nome do arquivo:', a.nome);
      if (novo && novo.trim()) {
        const anexos = item.anexos.map(x => x.id === a.id ? { ...x, nome: novo.trim() } : x);
        try {
          await db.collection('lancamentos').doc(lancamentoId).set({ anexos }, { merge: true });
          await registrarAuditoria('anexo_renomear', { lancamentoId, nome: novo.trim() });
          item.anexos = anexos;
          abrirAnexosSalvos(lancamentoId); // re-render
          renderTabela();
        } catch (err) {
          alert('Erro ao renomear: ' + err.message);
        }
      }
    });
  });

  const modal = document.getElementById('modalAnexosSalvos');
  if (modal) modal.style.display = 'flex';
}

// Edição inline de Vencimento e Valor direto na tabela de manutenção
function aplicarEdicaoInline() {
  const tbody = document.getElementById('launchesTableBody');
  if (!tbody) return;

  tbody.querySelectorAll('.inline-edit').forEach(input => {
    input.addEventListener('change', async () => {
      const id = input.getAttribute('data-id');
      const item = cachePagar.find(x => x.id === id);
      if (!item) return;

      const novoValor = input.classList.contains('vl-valor')
        ? Number(input.value) || 0
        : Number(item.valor) || 0;
      const novoVenc = input.classList.contains('dt-venc')
        ? input.value
        : String(item.dtVencimento || '').slice(0, 10);

      if (novoValor <= 0) {
        alert('O valor deve ser maior que zero.');
        renderTabela();
        return;
      }
      if (!novoVenc) {
        alert('Informe uma data de vencimento válida.');
        renderTabela();
        return;
      }
      if (novoValor === (Number(item.valor) || 0) && novoVenc === String(item.dtVencimento || '').slice(0, 10)) return;

      try {
        await db.collection('lancamentos').doc(id).set({
          valor: novoValor,
          dtVencimento: novoVenc,
          atualizadoEm: new Date().toISOString()
        }, { merge: true });
        await registrarAuditoria('pagar_editar_inline', { id, valor: novoValor, dtVencimento: novoVenc });
        item.valor = novoValor;
        item.dtVencimento = novoVenc;
      } catch (err) {
        alert('Erro ao salvar alteração: ' + err.message);
      }
      renderTabela();
    });
  });
}

// ===== Rodapé: total + contagem + chips de filtros ativos =====
function atualizarRodapeChips(lista) {
  const total = lista.reduce((a, l) => a + (Number(l.valor) || 0), 0);
  const totalEl = document.getElementById('pagarTotal');
  if (totalEl) totalEl.textContent = formatCurrency(total);
  const countEl = document.getElementById('pagarCount');
  if (countEl) countEl.textContent = `Mostrando ${lista.length} de ${cachePagar.length} registros`;

  // chips dos filtros ativos
  const bar = document.getElementById('chipsBar');
  if (!bar) return;
  const chips = [];
  const add = (label, valor) => { if (valor && valor !== 'all' && valor !== '') chips.push({ label, valor }); };
  add('Situação', document.getElementById('situacaoFilter')?.value);
  add('Fornecedor', document.getElementById('fornecedorFilter')?.value);
  add('Vencimento', document.getElementById('periodFilter')?.value);
  add('Emissão', document.getElementById('emissaoFilter')?.value);
  add('Pagamento', document.getElementById('pagamentoFilter')?.value);
  add('Valor ≥', document.getElementById('valorFilter')?.value);
  add('Plano', document.getElementById('planoFilter')?.value);
  add('Centro', document.getElementById('centroFilter')?.value);
  add('Conta', document.getElementById('contaFilter')?.value);
  add('Nº Doc', document.getElementById('docFilter')?.value);
  const q = document.getElementById('searchFilter')?.value;
  add('Busca', q);

  // remove chips antigos
  bar.querySelectorAll('.chip').forEach(c => c.remove());
  bar.style.display = chips.length ? 'flex' : 'none';
  chips.forEach(c => {
    const el = document.createElement('span');
    el.className = 'chip';
    el.innerHTML = `${escapeHtml(c.label)}: ${escapeHtml(String(c.valor).slice(0, 24))} <button type="button" title="Remover filtro">×</button>`;
    el.querySelector('button').addEventListener('click', () => {
      limparFiltroChip(c.label);
    });
    bar.appendChild(el);
  });
}

function limparFiltroChip(label) {
  const map = {
    'Situação': 'situacaoFilter', 'Fornecedor': 'fornecedorFilter', 'Vencimento': 'periodFilter',
    'Emissão': 'emissaoFilter', 'Pagamento': 'pagamentoFilter', 'Valor ≥': 'valorFilter',
    'Plano': 'planoFilter', 'Centro': 'centroFilter', 'Conta': 'contaFilter',
    'Nº Doc': 'docFilter', 'Busca': 'searchFilter'
  };
  const id = map[label];
  if (id) {
    const el = document.getElementById(id);
    if (el) { el.value = el.tagName === 'SELECT' ? 'all' : ''; }
  }
  renderTabela();
}

// ===== Popover de colunas configuráveis =====
const COLUNAS_LABELS = {
  0: 'Selecionar', 1: 'Situação', 2: 'Vencimento', 3: 'Fornecedor', 4: 'Detalhes',
  5: 'Valor', 6: 'Correntista', 7: 'Conta', 8: 'Plano de Conta', 9: 'Centro de Custo',
  10: 'Anexos', 11: 'Nº Documento', 12: 'Dt Pagamento', 13: 'Vlr Pago',
  14: 'Criado por', 15: 'Emissão', 16: 'Criado em', 17: 'Ações'
};

function initColunasPopover() {
  const btn = document.getElementById('btnColunas');
  const pop = document.getElementById('colunasPopover');
  if (!btn || !pop) return;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (pop.style.display === 'block') { pop.style.display = 'none'; return; }
    const table = document.getElementById('launchesTable');
    const ths = table ? [...table.querySelectorAll('thead th')] : [];
    pop.innerHTML = ths.map((th, i) => `
      <label><input type="checkbox" data-col="${i}" checked> ${escapeHtml(COLUNAS_LABELS[i] || `Col ${i}`)}</label>
    `).join('');
    pop.style.display = 'block';
    pop.querySelectorAll('input[data-col]').forEach(cb => {
      cb.addEventListener('change', () => {
        const idx = parseInt(cb.getAttribute('data-col'), 10);
        table?.querySelectorAll(`thead th:nth-child(${idx + 1}), tbody td:nth-child(${idx + 1})`)
          .forEach(cell => { cell.style.display = cb.checked ? '' : 'none'; });
      });
    });
  });
  document.addEventListener('click', (e) => {
    if (!pop.contains(e.target) && e.target !== btn) pop.style.display = 'none';
  });
  document.getElementById('chipsLimpar')?.addEventListener('click', () => {
    ['situacaoFilter', 'fornecedorFilter', 'periodFilter', 'emissaoFilter', 'pagamentoFilter',
     'valorFilter', 'planoFilter', 'centroFilter', 'contaFilter', 'docFilter', 'searchFilter']
      .forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = el.tagName === 'SELECT' ? 'all' : '';
      });
    renderTabela();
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

// ===== Fatura de Cartão de Crédito =====
// Cada fatura tem lançamentos discriminados: compras à vista, parceladas (1/10)
// e taxas (IOF/juros/anuidade) — o total é a soma, e as parcelas futuras geram
// lançamentos nos meses subsequentes até terminar o parcelamento.

let ccItensTemp = [];

function abrirModalCartao() {
  const dt = document.getElementById('cartaoVencimento');
  if (dt && !dt.value) dt.value = toISODate(new Date());
  ccItensTemp = [];
  renderItensCartao();
  const modal = document.getElementById('modalCartao');
  if (modal) modal.style.display = 'flex';
}

function fecharModalCartao() {
  const modal = document.getElementById('modalCartao');
  if (modal) modal.style.display = 'none';
}

function itemCartaoVazio() {
  return {
    id: uid('cc_'),
    parcelamento: '',      // ex "1/10" ou "2/10"
    qtdParcelas: 1,
    parcelaAtual: 1,
    dtCompra: toISODate(new Date()),
    fornecedor: '',
    descricao: '',
    planoConta: '',
    centroCusto: '',
    valor: 0,
    taxas: 0
  };
}

function renderItensCartao() {
  const body = document.getElementById('ccParcelasBody');
  if (!body) return;

  if (!ccItensTemp.length) {
    body.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:14px;color:var(--text-medium);">Nenhum lançamento. Use os botões abaixo para adicionar.</td></tr>';
  } else {
    body.innerHTML = ccItensTemp.map((it, idx) => `
      <tr>
        <td><input type="text" class="cc-item" data-idx="${idx}" data-field="parcelamento" value="${escapeHtml(it.parcelamento)}" placeholder="1/10" style="width:70px;"></td>
        <td><input type="date" class="cc-item" data-idx="${idx}" data-field="dtCompra" value="${escapeHtml(it.dtCompra)}" style="width:130px;"></td>
        <td><input type="text" class="cc-item" data-idx="${idx}" data-field="fornecedor" value="${escapeHtml(it.fornecedor)}" placeholder="Fornecedor" style="width:130px;"></td>
        <td><input type="text" class="cc-item" data-idx="${idx}" data-field="descricao" value="${escapeHtml(it.descricao)}" placeholder="Descrição" style="width:150px;"></td>
        <td><input type="text" class="cc-item" data-idx="${idx}" data-field="planoConta" value="${escapeHtml(it.planoConta)}" style="width:110px;"></td>
        <td><input type="text" class="cc-item" data-idx="${idx}" data-field="centroCusto" value="${escapeHtml(it.centroCusto)}" style="width:110px;"></td>
        <td><input type="number" class="cc-item" data-idx="${idx}" data-field="valor" value="${it.valor}" step="0.01" min="0" style="width:100px;"></td>
        <td><input type="number" class="cc-item" data-idx="${idx}" data-field="taxas" value="${it.taxas}" step="0.01" min="0" style="width:90px;"></td>
        <td><strong>${formatCurrency((Number(it.valor) || 0) + (Number(it.taxas) || 0))}</strong></td>
        <td><button type="button" class="action-btn excluir" data-cc-del="${idx}" title="Remover">🗑️</button></td>
      </tr>
    `).join('');
  }

  body.querySelectorAll('.cc-item').forEach(input => {
    input.addEventListener('change', () => {
      const idx = parseInt(input.getAttribute('data-idx'), 10);
      const field = input.getAttribute('data-field');
      if (!ccItensTemp[idx]) return;
      ccItensTemp[idx][field] = input.type === 'number' ? Number(input.value) || 0 : input.value;
      // parseia "2/10" -> parcela 2 de 10
      const m = String(ccItensTemp[idx].parcelamento || '').match(/^(\d+)\/(\d+)$/);
      if (m) {
        ccItensTemp[idx].parcelaAtual = parseInt(m[1], 10);
        ccItensTemp[idx].qtdParcelas = parseInt(m[2], 10);
      }
      renderItensCartao();
    });
  });
  body.querySelectorAll('[data-cc-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      ccItensTemp.splice(parseInt(btn.getAttribute('data-cc-del'), 10), 1);
      renderItensCartao();
    });
  });

  const total = ccItensTemp.reduce((a, it) => a + (Number(it.valor) || 0) + (Number(it.taxas) || 0), 0);
  setTextCC('ccTotalResumo', formatCurrency(total));
}

function setTextCC(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

async function salvarFaturaCartao(e) {
  e.preventDefault();
  const cartao = (document.getElementById('cartaoNome')?.value || '').trim();
  const correntista = (document.getElementById('cartaoCorrentista')?.value || '').trim();
  const dtVencimento = document.getElementById('cartaoVencimento')?.value || toISODate(new Date());
  const detalhes = (document.getElementById('cartaoDetalhes')?.value || `Fatura ${cartao}`).trim();

  if (!cartao) {
    alert('Informe o cartão / banco vinculado.');
    return;
  }
  if (!ccItensTemp.length) {
    alert('Adicione ao menos um lançamento à fatura.');
    return;
  }

  const valorTotal = ccItensTemp.reduce((a, it) => a + (Number(it.valor) || 0) + (Number(it.taxas) || 0), 0);
  if (valorTotal <= 0) {
    alert('O valor total da fatura deve ser maior que zero.');
    return;
  }

  try {
    // ===== 1) Documento da fatura (resumo + itens discriminados) =====
    const faturaRef = await db.collection('faturas_cartao').add({
      tipo: 'despesa',
      origem: 'cartao_credito',
      cartao,
      correntista,
      fornecedor: cartao,
      detalhes,
      valor: valorTotal,
      dtVencimento,
      situacao: 'A Pagar',
      itens: ccItensTemp,
      dtEmissao: toISODate(new Date()),
      uid: auth?.currentUser?.uid || localStorage.getItem('userUid'),
      empresaId: localStorage.getItem('empresaId') || null,
      criadoPor: localStorage.getItem('userEmail') || '',
      criadoEm: new Date().toISOString()
    });

    // ===== 2) Lançamento da parcela atual da fatura =====
    const baseDoc = {
      tipo: 'despesa',
      origem: 'cartao_credito',
      cartao,
      correntista,
      fornecedor: cartao,
      detalhes: `${detalhes} (fatura)`,
      valor: valorTotal,
      dtVencimento,
      situacao: 'A Pagar',
      faturaId: faturaRef.id,
      dtEmissao: toISODate(new Date()),
      uid: auth?.currentUser?.uid || localStorage.getItem('userUid'),
      empresaId: localStorage.getItem('empresaId') || null,
      criadoPor: localStorage.getItem('userEmail') || '',
      criadoEm: new Date().toISOString()
    };
    const lancRef = await db.collection('lancamentos').add(baseDoc);

    // ===== 3) Parcelamentos futuros: geram lançamentos nos meses subsequentes =====
    const parcelados = ccItensTemp.filter(it => it.qtdParcelas > 1);
    const futuros = [];
    parcelados.forEach(it => {
      const base = new Date(String(dtVencimento) + 'T12:00:00');
      for (let p = it.parcelaAtual + 1; p <= it.qtdParcelas; p++) {
        const dtFutura = new Date(base.getFullYear(), base.getMonth() + (p - it.parcelaAtual), base.getDate());
        futuros.push({
          ...baseDoc,
          detalhes: `${it.descricao || it.fornecedor || 'Compra'} (${p}/${it.qtdParcelas})`,
          fornecedor: it.fornecedor || cartao,
          planoConta: it.planoConta || '',
          centroCusto: it.centroCusto || '',
          valor: Number(it.valor) || 0,
          taxas: Number(it.taxas) || 0,
          dtVencimento: toISODate(dtFutura),
          parcelaInfo: `${p}/${it.qtdParcelas}`,
          faturaId: faturaRef.id
        });
      }
    });
    if (futuros.length) {
      await Promise.all(futuros.map(f => db.collection('lancamentos').add(f)));
    }

    await registrarAuditoria('pagar_fatura_cartao', {
      faturaId: faturaRef.id, lancamentoId: lancRef.id, cartao, valor: valorTotal,
      itens: ccItensTemp.length, parcelasFuturas: futuros.length
    });
    fecharModalCartao();
    await Promise.all([loadLancamentosPagar(), loadFaturasCartao()]);
    window.LevFinApp?.notify(`Fatura salva! ${futuros.length} parcela(s) futura(s) gerada(s).`, 'success');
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
      body.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--text-medium);">Nenhuma fatura registrada.</td></tr>';
    } else {
      body.innerHTML = cacheFaturas.map(f => {
        const itens = Array.isArray(f.itens) ? f.itens : [];
        const qtdFuturas = lancamentosDaFutura(f.id);
        return `
          <tr>
            <td>${formatDate(f.dtVencimento)}</td>
            <td>${escapeHtml(f.cartao || '—')}</td>
            <td>${escapeHtml(f.correntista || '—')}</td>
            <td>${itens.length} lançamento(s)${qtdFuturas ? ` + ${qtdFuturas} parcela(s) futura(s)` : ''}</td>
            <td>${formatCurrency(f.valor)}</td>
            <td>
              <button type="button" class="action-btn" data-fatura-view="${escapeHtml(f.id)}" title="Visualizar fatura">👁️</button>
              <button type="button" class="action-btn excluir" data-fatura-del="${escapeHtml(f.id)}" title="Excluir fatura e parcelas futuras">🗑️</button>
            </td>
          </tr>
        `;
      }).join('');
    }
  }
  body?.querySelectorAll('[data-fatura-view]').forEach(btn => {
    btn.addEventListener('click', () => visualizarFatura(btn.getAttribute('data-fatura-view')));
  });
  body?.querySelectorAll('[data-fatura-del]').forEach(btn => {
    btn.addEventListener('click', () => excluirFatura(btn.getAttribute('data-fatura-del')));
  });
  const modal = document.getElementById('modalVerFaturas');
  if (modal) modal.style.display = 'flex';
}

// conta parcelas futuras geradas da fatura
function lancamentosDaFutura(faturaId) {
  return cachePagar.filter(l => l.faturaId === faturaId && l.parcelaInfo).length;
}

// Expande a fatura mostrando os lançamentos discriminados
function visualizarFatura(faturaId) {
  const fatura = cacheFaturas.find(f => f.id === faturaId);
  const alvo = document.getElementById('faturaDetalheExpandido');
  if (!fatura || !alvo) return;

  const itens = Array.isArray(fatura.itens) ? fatura.itens : [];
  const futuras = cachePagar.filter(l => l.faturaId === faturaId && l.parcelaInfo)
    .sort((a, b) => String(a.dtVencimento).localeCompare(String(b.dtVencimento)));

  alvo.innerHTML = `
    <div style="border:2px solid var(--accent);border-radius:12px;padding:14px;background:var(--bg-subtle);">
      <h3 style="margin:0 0 10px;">🧾 ${escapeHtml(fatura.detalhes || 'Fatura')} — ${escapeHtml(fatura.cartao || '')} (${formatDate(fatura.dtVencimento)})</h3>
      <h4 style="margin:10px 0 6px;">Lançamentos da fatura</h4>
      <table class="data-table" style="min-width:600px;">
        <thead><tr><th>Parcelamento</th><th>Data Compra</th><th>Fornecedor</th><th>Descrição</th><th>Plano</th><th>Centro</th><th>Valor</th><th>Taxas</th><th>Total</th></tr></thead>
        <tbody>
          ${itens.map(it => `
            <tr>
              <td>${escapeHtml(it.parcelamento || 'à vista')}</td>
              <td>${formatDate(it.dtCompra)}</td>
              <td>${escapeHtml(it.fornecedor || '—')}</td>
              <td>${escapeHtml(it.descricao || '—')}</td>
              <td>${escapeHtml(it.planoConta || '—')}</td>
              <td>${escapeHtml(it.centroCusto || '—')}</td>
              <td>${formatCurrency(it.valor)}</td>
              <td>${it.taxas ? formatCurrency(it.taxas) : '—'}</td>
              <td><strong>${formatCurrency((Number(it.valor) || 0) + (Number(it.taxas) || 0))}</strong></td>
            </tr>
          `).join('') || '<tr><td colspan="9">Sem itens discriminados.</td></tr>'}
        </tbody>
      </table>
      ${futuras.length ? `
        <h4 style="margin:12px 0 6px;">Parcelas futuras (geradas automaticamente)</h4>
        <table class="data-table" style="min-width:500px;">
          <thead><tr><th>Parcela</th><th>Vencimento</th><th>Descrição</th><th>Valor</th></tr></thead>
          <tbody>
            ${futuras.map(l => `
              <tr>
                <td>${escapeHtml(l.parcelaInfo || '')}</td>
                <td>${formatDate(l.dtVencimento)}</td>
                <td>${escapeHtml(l.detalhes || '—')}</td>
                <td>${formatCurrency(l.valor)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : ''}
      <div style="text-align:right;margin-top:10px;font-weight:700;font-size:15px;">Total: ${formatCurrency(fatura.valor)}</div>
    </div>
  `;
  alvo.style.display = 'block';
  alvo.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Exclui a fatura + lançamentos e parcelas futuras vinculadas
async function excluirFatura(faturaId) {
  const fatura = cacheFaturas.find(f => f.id === faturaId);
  const vinculados = cachePagar.filter(l => l.faturaId === faturaId);
  if (!confirm(`Excluir a fatura ${fatura?.detalhes || ''} e ${vinculados.length} lançamento(s)/parcela(s) vinculados?`)) return;
  try {
    await db.collection('faturas_cartao').doc(faturaId).delete();
    await Promise.all(vinculados.map(l => db.collection('lancamentos').doc(l.id).delete()));
    await registrarAuditoria('pagar_fatura_excluir', { faturaId, vinculados: vinculados.length });
    await Promise.all([loadLancamentosPagar(), loadFaturasCartao()]);
    abrirModalVerFaturas();
  } catch (err) {
    alert('Erro ao excluir fatura: ' + err.message);
  }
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
    reader.onload = async () => {
      anexosTempPagar.push({
        id: uid('anx_'),
        nome: file.name,
        tipo: file.type || 'application/octet-stream',
        tamanho: file.size,
        dataUrl: reader.result
      });
      renderAnexosPagar();
      // Tenta detectar código de barras no anexo (imagem) e preenche os campos
      const parsed = await detectarCodigoBarrasNoAnexo(file);
      if (parsed) {
        aplicarCodigoBarras(parsed);
      }
    };
    reader.readAsDataURL(file);
  });
}

// Detecta código de barras em imagem anexada usando BarcodeDetector (Chrome/Edge)
async function detectarCodigoBarrasNoAnexo(file) {
  if (!file?.type?.startsWith('image/') || !('BarcodeDetector' in window)) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const detector = new window.BarcodeDetector();
    const codes = await detector.detect(bitmap);
    if (!codes?.length) return null;
    return parseBarcode(codes[0].rawValue || '');
  } catch (_) {
    return null;
  }
}

// Preenche valor/vencimento a partir do código de barras detectado
function aplicarCodigoBarras(parsed) {
  if (!parsed) return;
  const detalhes = document.getElementById('detalhes');
  if (detalhes && !detalhes.value && parsed.vencimento) {
    detalhes.value = `Boleto venc. ${formatDate(parsed.vencimento)}`;
  }
  if (parsed.valor && document.getElementById('valor')) {
    document.getElementById('valor').value = parsed.valor.toFixed(2);
    calcularValorPagoAutomatico();
  }
  if (parsed.vencimento) {
    const dtVenc = document.getElementById('dtVencimento');
    if (dtVenc) dtVenc.value = parsed.vencimento;
  }
}

function renderAnexosPagar() {
  const hist = document.getElementById('anexosHistorico');
  if (!hist) return;
  if (!anexosTempPagar.length) {
    hist.innerHTML = '<small style="color:var(--text-medium);">Nenhum anexo adicionado.</small>';
    return;
  }
  hist.innerHTML = anexosTempPagar.map((a, idx) => `
    <div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid var(--border);">
      <span>📎 <strong>${escapeHtml(a.nome)}</strong> <small style="color:var(--text-muted);">(${Math.max(1, Math.round((a.tamanho || 0) / 1024))} KB)</small></span>
      <button type="button" class="action-btn" data-anx-view="${idx}" title="Visualizar">👁️</button>
      <button type="button" class="action-btn" data-anx-down="${idx}" title="Baixar">⬇️</button>
      <button type="button" class="action-btn editar" data-anx-ren="${idx}" title="Renomear">✏️</button>
      <button type="button" class="action-btn excluir" data-anx-del="${idx}" title="Remover">🗑️</button>
    </div>
  `).join('');

  hist.querySelectorAll('[data-anx-view]').forEach(btn => {
    btn.addEventListener('click', () => visualizarAnexo(anexosTempPagar[parseInt(btn.getAttribute('data-anx-view'), 10)]));
  });
  hist.querySelectorAll('[data-anx-down]').forEach(btn => {
    btn.addEventListener('click', () => baixarAnexo(anexosTempPagar[parseInt(btn.getAttribute('data-anx-down'), 10)]));
  });
  hist.querySelectorAll('[data-anx-ren]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const idx = parseInt(btn.getAttribute('data-anx-ren'), 10);
      const a = anexosTempPagar[idx];
      if (!a) return;
      const novo = prompt('Novo nome do arquivo:', a.nome);
      if (novo && novo.trim()) {
        a.nome = novo.trim();
        await registrarAuditoria('anexo_renomear', { nome: a.nome });
        renderAnexosPagar();
      }
    });
  });
  hist.querySelectorAll('[data-anx-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      anexosTempPagar.splice(parseInt(btn.getAttribute('data-anx-del'), 10), 1);
      renderAnexosPagar();
    });
  });
}

// Visualiza o anexo em nova aba (imagens e PDFs) ou baixa
function visualizarAnexo(anexo) {
  if (!anexo?.dataUrl) return alert('Anexo sem conteúdo.');
  if (anexo.tipo?.startsWith('image/') || anexo.tipo === 'application/pdf') {
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(`<title>${escapeHtml(anexo.nome)}</title><body style="margin:0;display:flex;justify-content:center;background:#333;"><img src="${anexo.dataUrl}" style="max-width:100%;max-height:100%;object-fit:contain;" alt="${escapeHtml(anexo.nome)}"></body>`);
    }
  } else {
    baixarAnexo(anexo);
  }
}

// Baixa o anexo
function baixarAnexo(anexo) {
  if (!anexo?.dataUrl) return alert('Anexo sem conteúdo.');
  const a = document.createElement('a');
  a.href = anexo.dataUrl;
  a.download = anexo.nome || 'anexo';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// Renomeia anexo já salvo no lançamento
async function renomearAnexoSalvo(lancamentoId, anexoId, nomeAtual) {
  const novo = prompt('Novo nome do arquivo:', nomeAtual);
  if (!novo || !novo.trim()) return;
  const item = cachePagar.find(x => x.id === lancamentoId);
  if (!item || !Array.isArray(item.anexos)) return;
  const anexos = item.anexos.map(a => a.id === anexoId ? { ...a, nome: novo.trim() } : a);
  try {
    await db.collection('lancamentos').doc(lancamentoId).set({ anexos }, { merge: true });
    await registrarAuditoria('anexo_renomear', { lancamentoId, nome: novo.trim() });
    item.anexos = anexos;
    renderTabela();
  } catch (err) {
    alert('Erro ao renomear: ' + err.message);
  }
}