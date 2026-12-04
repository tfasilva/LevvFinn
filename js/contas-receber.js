// LevvFinn - Contas a Receber v2
import { auth, db, isRootUser } from './auth.js';
import { fetchCollectionScoped, isReceitaTipo } from './firestore-helper.js';
import {
  escapeHtml, uid, parseCurrencyBR, formatCurrency, formatDate,
  toISODate, getStatusClass, attachFieldValidators, registrarAuditoria, exportarWord
} from './utils.js';
import { injectSidebar } from './sidebar.js';
import { initPage, notify } from './common.js';

const SITUACOES_RECEBER = ['A Receber', 'Recebido', 'Previsão', 'Vencido', 'Baixado'];

let cacheReceber = [];
let cacheBoletos = [];
let anexosTempReceber = [];

document.addEventListener('DOMContentLoaded', async () => {
  const ok = await initPage();
  if (!ok) return;
  injectSidebar();

  attachFieldValidators(document);
  popularSituacoesReceber();
  initListenersReceber();
  initColunasPopoverReceber();
  loadReceberData();
  handleAcaoReceber();
});

function handleAcaoReceber() {
  const acao = new URLSearchParams(location.search).get('acao');
  if (!acao) return;
  if (acao === 'novo') abrirModalReceber();
  else if (acao === 'baixa') abrirModalBaixaLoteReceber();
  else if (acao === 'gerar') abrirModalGerarLoteReceber();
  else if (acao === 'boleto') abrirModalBoleto();
  else if (acao === 'recibo') abrirModalReciboReceber();
}

function popularSituacoesReceber() {
  const sel = document.getElementById('recSituacao');
  if (sel) {
    sel.innerHTML = SITUACOES_RECEBER.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  }

  const filter = document.getElementById('recSituacaoFilter');
  if (filter) {
    filter.innerHTML = '<option value="all">Todas as situações</option>' +
      SITUACOES_RECEBER.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  }

  const baixaFilter = document.getElementById('recBaixaSituacaoFilter');
  if (baixaFilter) {
    baixaFilter.innerHTML = '<option value="all">Todas pendentes</option>' +
      SITUACOES_RECEBER.filter(s => !['Recebido', 'Baixado'].includes(s))
        .map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  }
}

function initListenersReceber() {
  document.querySelectorAll('.rec-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.rec-tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.rec-tab-panel').forEach(p => { p.style.display = 'none'; });
      const target = document.getElementById('rec-tab-' + btn.dataset.tab);
      if (target) target.style.display = 'block';
    });
  });

  document.getElementById('btnNovoReceber')?.addEventListener('click', () => abrirModalReceber());
  document.getElementById('modalReceberClose')?.addEventListener('click', fecharModalReceber);
  document.getElementById('btnCancelarReceber')?.addEventListener('click', fecharModalReceber);
  document.getElementById('formReceber')?.addEventListener('submit', salvarRecebimento);

  document.getElementById('recSituacao')?.addEventListener('change', toggleCaixaRecebimento);
  ['recValor', 'recMulta', 'recJuros', 'recAtualizacao', 'recDesconto'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', calcularValorRecebidoAutomatico);
  });

  [
    'recSearchFilter', 'recSituacaoFilter', 'recClienteFilter', 'recVencFilter',
    'recEmissaoFilter', 'recPagtoFilter', 'recValorFilter', 'recPlanoFilter',
    'recCentroFilter', 'recContaFilter', 'recDocFilter'
  ].forEach(id => {
    document.getElementById(id)?.addEventListener('input', renderTabelaReceber);
    document.getElementById(id)?.addEventListener('change', renderTabelaReceber);
  });

  document.getElementById('btnBaixaLoteReceber')?.addEventListener('click', abrirModalBaixaLoteReceber);
  document.getElementById('modalBaixaReceberClose')?.addEventListener('click', fecharModalBaixaLoteReceber);
  document.getElementById('recBaixaCancelar')?.addEventListener('click', fecharModalBaixaLoteReceber);
  document.getElementById('recBaixaConfirmar')?.addEventListener('click', confirmarBaixaLoteReceber);
  document.getElementById('recBaixaSelectAll')?.addEventListener('change', e => {
    document.querySelectorAll('.rec-baixa-cb').forEach(cb => { cb.checked = e.target.checked; });
  });

  ['recBaixaBusca', 'recBaixaSituacaoFilter', 'recBaixaClienteFilter'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', renderListaBaixaReceber);
    document.getElementById(id)?.addEventListener('change', renderListaBaixaReceber);
  });

  document.getElementById('btnGerarLoteReceber')?.addEventListener('click', abrirModalGerarLoteReceber);
  document.getElementById('modalGerarReceberClose')?.addEventListener('click', fecharModalGerarLoteReceber);
  document.getElementById('recGlCancelar')?.addEventListener('click', fecharModalGerarLoteReceber);
  document.getElementById('recGlPreviewBtn')?.addEventListener('click', previewParcelasReceber);
  document.getElementById('recGlGerar')?.addEventListener('click', gerarParcelasLoteReceber);

  document.getElementById('btnExcluirLoteReceber')?.addEventListener('click', excluirLoteReceber);
  document.getElementById('recSelectAllLote')?.addEventListener('change', e => {
    document.querySelectorAll('.rec-lote-cb').forEach(cb => { cb.checked = e.target.checked; });
  });

  document.getElementById('btnBoleto')?.addEventListener('click', () => abrirModalBoleto());
  document.getElementById('modalBoletoClose')?.addEventListener('click', fecharModalBoleto);
  document.getElementById('fecharBoleto')?.addEventListener('click', fecharModalBoleto);
  document.getElementById('imprimirBoleto')?.addEventListener('click', () => window.print());

  document.getElementById('btnReciboReceber')?.addEventListener('click', () => abrirModalReciboReceber());
  document.getElementById('modalReciboReceberClose')?.addEventListener('click', fecharModalReciboReceber);
  document.getElementById('fecharReciboReceber')?.addEventListener('click', fecharModalReciboReceber);
  document.getElementById('imprimirReciboReceber')?.addEventListener('click', () => window.print());
  document.getElementById('wordReciboReceber')?.addEventListener('click', () => exportarWord(document.getElementById('reciboReceberConteudo')?.querySelector('div'), 'recibo-recebimento'));

  document.getElementById('recAnexosInput')?.addEventListener('change', handleAnexosReceber);
}

function toggleCaixaRecebimento() {
  const sit = document.getElementById('recSituacao')?.value || '';
  const box = document.getElementById('recCaixaRecebimentoBox');
  if (box) box.style.display = ['Recebido', 'Baixado'].includes(sit) ? 'block' : 'none';
  if (['Recebido', 'Baixado'].includes(sit)) {
    const dtRec = document.getElementById('recDtRecebimento');
    if (dtRec && !dtRec.value) dtRec.value = toISODate(new Date());
    calcularValorRecebidoAutomatico();
  }
}

function calcularValorRecebidoAutomatico() {
  const valor = parseCurrencyBR(document.getElementById('recValor')?.value);
  const multa = parseCurrencyBR(document.getElementById('recMulta')?.value);
  const juros = parseCurrencyBR(document.getElementById('recJuros')?.value);
  const atual = parseCurrencyBR(document.getElementById('recAtualizacao')?.value);
  const desc = parseCurrencyBR(document.getElementById('recDesconto')?.value);
  const total = Math.max(0, valor + multa + juros + atual - desc);
  const campoRec = document.getElementById('recVlrRecebido');
  if (campoRec) campoRec.value = total.toFixed(2);
}

function handleAnexosReceber(e) {
  const files = Array.from(e.target.files || []);
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = () => {
      anexosTempReceber.push({
        id: uid('anx_'),
        nome: file.name,
        tipo: file.type || 'application/octet-stream',
        tamanho: file.size,
        dataUrl: reader.result
      });
      renderAnexosReceber();
    };
    reader.readAsDataURL(file);
  });
}

function renderAnexosReceber() {
  const hist = document.getElementById('recAnexosHistorico');
  if (!hist) return;
  if (!anexosTempReceber.length) {
    hist.innerHTML = '<small style="color:var(--text-medium);">Nenhum anexo adicionado.</small>';
    return;
  }
  hist.innerHTML = anexosTempReceber.map(a =>
    `<div>📎 ${escapeHtml(a.nome)} (${Math.max(1, Math.round((a.tamanho || 0) / 1024))} KB)</div>`
  ).join('');
}

async function loadReceberData() {
  const tbody = document.getElementById('receivesTableBody');
  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--text-medium);">Carregando...</td></tr>';
  }
  try {
    const all = await Promise.race([
      fetchCollectionScoped('lancamentos'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Tempo esgotado ao carregar. Recarregue a página.')), 25000))
    ]);
    let boletos = [];
    try { boletos = await fetchCollectionScoped('boletos'); } catch (e) { console.warn('Boletos indisponíveis:', e); }
    cacheReceber = all
      .filter(l => isReceitaTipo(l.tipo))
      .sort((a, b) => new Date(a.dtVencimento || 0) - new Date(b.dtVencimento || 0));
    cacheBoletos = boletos;
    popularFiltroClientes();
    renderTabelaReceber();
  } catch (err) {
    console.error('Erro ao carregar contas a receber:', err);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar recebimentos: ${escapeHtml(err.message || 'desconhecido')}<br><button class="btn-secondary" style="margin-top:8px;" onclick="location.reload()">🔄 Recarregar</button></td></tr>`;
    }
  }
}

function popularFiltroClientes() {
  const sel = document.getElementById('recClienteFilter');
  if (!sel) return;
  const atual = sel.value;
  const nomes = Array.from(new Set(cacheReceber.map(l => l.cliente || l.fornecedor).filter(Boolean))).sort();
  sel.innerHTML = '<option value="all">Todos os clientes</option>' +
    nomes.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
  if (atual && nomes.includes(atual)) sel.value = atual;
}

function getFiltradosReceber() {
  const q = (document.getElementById('recSearchFilter')?.value || '').trim().toLowerCase();
  const sit = document.getElementById('recSituacaoFilter')?.value || 'all';
  const cli = document.getElementById('recClienteFilter')?.value || 'all';
  const venc = document.getElementById('recVencFilter')?.value || '';
  const emissao = document.getElementById('recEmissaoFilter')?.value || '';
  const pagto = document.getElementById('recPagtoFilter')?.value || '';
  const valorMin = parseCurrencyBR(document.getElementById('recValorFilter')?.value);
  const plano = (document.getElementById('recPlanoFilter')?.value || '').trim().toLowerCase();
  const centro = (document.getElementById('recCentroFilter')?.value || '').trim().toLowerCase();
  const conta = (document.getElementById('recContaFilter')?.value || '').trim().toLowerCase();
  const doc = (document.getElementById('recDocFilter')?.value || '').trim().toLowerCase();

  return cacheReceber.filter(l => {
    const clienteNome = l.cliente || l.fornecedor || '';
    if (sit !== 'all' && l.situacao !== sit) return false;
    if (cli !== 'all' && clienteNome !== cli) return false;
    if (venc && String(l.dtVencimento || '').slice(0, 10) !== venc) return false;
    if (emissao && String(l.dtEmissao || '').slice(0, 10) !== emissao) return false;
    if (pagto && String(l.dtRecebimento || l.dtPagamento || '').slice(0, 10) !== pagto) return false;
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

function renderTabelaReceber() {
  const tbody = document.getElementById('receivesTableBody');
  if (!tbody) return;
  const lista = getFiltradosReceber();
  atualizarRodapeChipsReceber(lista);
  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum recebimento encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map(l => {
    const clienteNome = l.cliente || l.fornecedor || '—';
    const dtRec = l.dtRecebimento || l.dtPagamento;
    const vlrRec = l.vlrRecebido || l.vlrPago;
    return `
      <tr>
        <td><input type="checkbox" class="rec-lote-cb" value="${escapeHtml(l.id)}"></td>
        <td><span class="status-badge ${getStatusClass(l.situacao)}">${escapeHtml(l.situacao || 'A Receber')}</span></td>
        <td><input type="date" class="inline-edit rec-dt-venc" data-id="${escapeHtml(l.id)}" value="${escapeHtml(String(l.dtVencimento || '').slice(0, 10))}" title="Editar vencimento"></td>
        <td>${escapeHtml(clienteNome)}</td>
        <td>${escapeHtml(l.detalhes || '—')}</td>
        <td><input type="number" class="inline-edit rec-vl-valor" data-id="${escapeHtml(l.id)}" value="${Number(l.valor) || 0}" step="0.01" min="0" style="width:110px;" title="Editar valor"></td>
        <td>${escapeHtml(l.correntista || '—')}</td>
        <td>${escapeHtml(l.conta || '—')}</td>
        <td>${escapeHtml(l.planoConta || '—')}</td>
        <td>${escapeHtml(l.centroCusto || '—')}</td>
        <td>${(l.anexos && l.anexos.length) ? `📎 ${l.anexos.length}` : '—'}</td>
        <td>${escapeHtml(l.numDocumento || '—')}</td>
        <td>${formatDate(dtRec)}</td>
        <td>${vlrRec ? formatCurrency(vlrRec) : '—'}</td>
        <td>${escapeHtml(l.criadoPorNome || l.criadoPor || '—')}</td>
        <td>${formatDate(l.dtEmissao)}</td>
        <td>${formatDate(l.criadoEm)}</td>
        <td>
          <button type="button" class="action-btn editar" data-edit-rec="${escapeHtml(l.id)}" title="Editar">✏️</button>
          <button type="button" class="action-btn excluir" data-del-rec="${escapeHtml(l.id)}" title="Excluir">🗑️</button>
          <button type="button" class="action-btn" data-bol-rec="${escapeHtml(l.id)}" title="Boleto">🧾</button>
          <button type="button" class="action-btn" data-rec-rec="${escapeHtml(l.id)}" title="Recibo">📄</button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('[data-edit-rec]').forEach(btn => {
    btn.addEventListener('click', () => abrirModalReceber(btn.getAttribute('data-edit-rec')));
  });
  tbody.querySelectorAll('[data-del-rec]').forEach(btn => {
    btn.addEventListener('click', () => excluirRecebimento(btn.getAttribute('data-del-rec')));
  });
  tbody.querySelectorAll('[data-bol-rec]').forEach(btn => {
    btn.addEventListener('click', () => abrirModalBoleto(btn.getAttribute('data-bol-rec')));
  });
  tbody.querySelectorAll('[data-rec-rec]').forEach(btn => {
    btn.addEventListener('click', () => abrirModalReciboReceber(btn.getAttribute('data-rec-rec')));
  });
  aplicarEdicaoInlineReceber();
}

// ===== Rodapé: total + contagem + chips (espelho do contas a pagar) =====
function atualizarRodapeChipsReceber(lista) {
  const total = lista.reduce((a, l) => a + (Number(l.valor) || 0), 0);
  const totalEl = document.getElementById('receberTotal');
  if (totalEl) totalEl.textContent = formatCurrency(total);
  const countEl = document.getElementById('receberCount');
  if (countEl) countEl.textContent = `Mostrando ${lista.length} de ${cacheReceber.length} registros`;

  const bar = document.getElementById('chipsBarReceber');
  if (!bar) return;
  const chips = [];
  const add = (label, valor) => { if (valor && valor !== 'all' && valor !== '') chips.push({ label, valor }); };
  add('Situação', document.getElementById('recSituacaoFilter')?.value);
  add('Cliente', document.getElementById('recClienteFilter')?.value);
  add('Vencimento', document.getElementById('recVencFilter')?.value);
  add('Emissão', document.getElementById('recEmissaoFilter')?.value);
  add('Recebimento', document.getElementById('recPagtoFilter')?.value);
  add('Valor ≥', document.getElementById('recValorFilter')?.value);
  add('Plano', document.getElementById('recPlanoFilter')?.value);
  add('Centro', document.getElementById('recCentroFilter')?.value);
  add('Conta', document.getElementById('recContaFilter')?.value);
  add('Nº Doc', document.getElementById('recDocFilter')?.value);
  add('Busca', document.getElementById('recSearchFilter')?.value);

  bar.querySelectorAll('.chip').forEach(c => c.remove());
  bar.style.display = chips.length ? 'flex' : 'none';
  chips.forEach(c => {
    const el = document.createElement('span');
    el.className = 'chip';
    el.innerHTML = `${escapeHtml(c.label)}: ${escapeHtml(String(c.valor).slice(0, 24))} <button type="button" title="Remover filtro">×</button>`;
    el.querySelector('button').addEventListener('click', () => {
      const map = {
        'Situação': 'recSituacaoFilter', 'Cliente': 'recClienteFilter', 'Vencimento': 'recVencFilter',
        'Emissão': 'recEmissaoFilter', 'Recebimento': 'recPagtoFilter', 'Valor ≥': 'recValorFilter',
        'Plano': 'recPlanoFilter', 'Centro': 'recCentroFilter', 'Conta': 'recContaFilter',
        'Nº Doc': 'recDocFilter', 'Busca': 'recSearchFilter'
      };
      const el2 = document.getElementById(map[c.label]);
      if (el2) el2.value = el2.tagName === 'SELECT' ? 'all' : '';
      renderTabelaReceber();
    });
    bar.appendChild(el);
  });
}

// ===== Popover de colunas configuráveis =====
function initColunasPopoverReceber() {
  const btn = document.getElementById('btnColunasReceber');
  const pop = document.getElementById('colunasPopoverReceber');
  const table = document.getElementById('receivesTable');
  if (!btn || !pop || !table) return;
  const labels = { 0: 'Selecionar', 1: 'Situação', 2: 'Vencimento', 3: 'Cliente', 4: 'Detalhes', 5: 'Valor', 6: 'Correntista', 7: 'Conta', 8: 'Plano de Conta', 9: 'Centro de Custo', 10: 'Anexos', 11: 'Nº Documento', 12: 'Dt Recebimento', 13: 'Vlr Recebido', 14: 'Criado por', 15: 'Emissão', 16: 'Criado em', 17: 'Ações' };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (pop.style.display === 'block') { pop.style.display = 'none'; return; }
    const ths = [...table.querySelectorAll('thead th')];
    pop.innerHTML = ths.map((th, i) => `<label><input type="checkbox" data-col="${i}" checked> ${escapeHtml(labels[i] || `Col ${i}`)}</label>`).join('');
    pop.style.display = 'block';
    pop.querySelectorAll('input[data-col]').forEach(cb => {
      cb.addEventListener('change', () => {
        const idx = parseInt(cb.getAttribute('data-col'), 10);
        table.querySelectorAll(`thead th:nth-child(${idx + 1}), tbody td:nth-child(${idx + 1})`)
          .forEach(cell => { cell.style.display = cb.checked ? '' : 'none'; });
      });
    });
  });
  document.addEventListener('click', (e) => {
    if (!pop.contains(e.target) && e.target !== btn) pop.style.display = 'none';
  });
  document.getElementById('chipsLimparReceber')?.addEventListener('click', () => {
    ['recSituacaoFilter', 'recClienteFilter', 'recVencFilter', 'recEmissaoFilter', 'recPagtoFilter',
     'recValorFilter', 'recPlanoFilter', 'recCentroFilter', 'recContaFilter', 'recDocFilter', 'recSearchFilter']
      .forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = el.tagName === 'SELECT' ? 'all' : '';
      });
    renderTabelaReceber();
  });
}

// Edição inline de Vencimento e Valor direto na tabela de manutenção
function aplicarEdicaoInlineReceber() {
  const tbody = document.getElementById('receivesTableBody');
  if (!tbody) return;

  tbody.querySelectorAll('.inline-edit').forEach(input => {
    input.addEventListener('change', async () => {
      const id = input.getAttribute('data-id');
      const item = cacheReceber.find(x => x.id === id);
      if (!item) return;

      const novoValor = input.classList.contains('rec-vl-valor')
        ? Number(input.value) || 0
        : Number(item.valor) || 0;
      const novoVenc = input.classList.contains('rec-dt-venc')
        ? input.value
        : String(item.dtVencimento || '').slice(0, 10);

      if (novoValor <= 0) {
        alert('O valor deve ser maior que zero.');
        renderTabelaReceber();
        return;
      }
      if (!novoVenc) {
        alert('Informe uma data de vencimento válida.');
        renderTabelaReceber();
        return;
      }
      if (novoValor === (Number(item.valor) || 0) && novoVenc === String(item.dtVencimento || '').slice(0, 10)) return;

      try {
        await db.collection('lancamentos').doc(id).set({
          valor: novoValor,
          dtVencimento: novoVenc,
          atualizadoEm: new Date().toISOString()
        }, { merge: true });
        await registrarAuditoria('receber_editar_inline', { id, valor: novoValor, dtVencimento: novoVenc });
        item.valor = novoValor;
        item.dtVencimento = novoVenc;
      } catch (err) {
        alert('Erro ao salvar alteração: ' + err.message);
      }
      renderTabelaReceber();
    });
  });
}

function abrirModalReceber(id = null) {
  const form = document.getElementById('formReceber');
  form?.reset();
  anexosTempReceber = [];
  const editIdEl = document.getElementById('recEditId');
  if (editIdEl) editIdEl.value = '';
  const modalTitle = document.getElementById('modalReceberTitle');
  if (modalTitle) modalTitle.textContent = id ? 'Editar Conta a Receber' : 'Nova Conta a Receber';

  if (id) {
    const item = cacheReceber.find(x => x.id === id);
    if (item) {
      if (editIdEl) editIdEl.value = item.id;
      const setVal = (fieldId, val) => {
        const el = document.getElementById(fieldId);
        if (el) el.value = val ?? '';
      };
      setVal('recSituacao', item.situacao || 'A Receber');
      setVal('recDtVencimento', toISODate(item.dtVencimento));
      setVal('recCliente', item.cliente || item.fornecedor);
      setVal('recDetalhes', item.detalhes);
      setVal('recValor', item.valor);
      setVal('recCorrentista', item.correntista);
      setVal('recConta', item.conta);
      setVal('recPlanoConta', item.planoConta);
      setVal('recCentroCusto', item.centroCusto);
      setVal('recNumDocumento', item.numDocumento);
      setVal('recDtEmissao', toISODate(item.dtEmissao));
      setVal('recDtRecebimento', toISODate(item.dtRecebimento || item.dtPagamento));
      setVal('recVlrRecebido', item.vlrRecebido || item.vlrPago);
      setVal('recMulta', item.multa);
      setVal('recJuros', item.juros);
      setVal('recAtualizacao', item.atualizacaoMonetaria);
      setVal('recDesconto', item.desconto);
      anexosTempReceber = Array.isArray(item.anexos) ? [...item.anexos] : [];
    }
  } else {
    const dtVenc = document.getElementById('recDtVencimento');
    const dtEm = document.getElementById('recDtEmissao');
    if (dtVenc && !dtVenc.value) dtVenc.value = toISODate(new Date());
    if (dtEm && !dtEm.value) dtEm.value = toISODate(new Date());
  }

  renderAnexosReceber();
  toggleCaixaRecebimento();
  const modal = document.getElementById('modalReceber');
  if (modal) modal.style.display = 'flex';
}

function fecharModalReceber() {
  const modal = document.getElementById('modalReceber');
  if (modal) modal.style.display = 'none';
}

async function salvarRecebimento(e) {
  e.preventDefault();
  const editId = document.getElementById('recEditId')?.value || '';
  const valor = parseCurrencyBR(document.getElementById('recValor')?.value);
  if (valor <= 0) {
    alert('Informe um valor maior que zero.');
    return;
  }

  const situacao = document.getElementById('recSituacao')?.value || 'A Receber';
  const cliente = (document.getElementById('recCliente')?.value || '').trim();
  const recebido = ['Recebido', 'Baixado'].includes(situacao);

  const payload = {
    tipo: 'receita',
    situacao,
    dtVencimento: document.getElementById('recDtVencimento')?.value || toISODate(new Date()),
    cliente,
    fornecedor: cliente,
    detalhes: (document.getElementById('recDetalhes')?.value || '').trim(),
    valor,
    correntista: (document.getElementById('recCorrentista')?.value || '').trim(),
    conta: (document.getElementById('recConta')?.value || '').trim(),
    planoConta: (document.getElementById('recPlanoConta')?.value || '').trim(),
    centroCusto: (document.getElementById('recCentroCusto')?.value || '').trim(),
    numDocumento: (document.getElementById('recNumDocumento')?.value || '').trim(),
    dtEmissao: document.getElementById('recDtEmissao')?.value || toISODate(new Date()),
    dtRecebimento: recebido
      ? (document.getElementById('recDtRecebimento')?.value || toISODate(new Date()))
      : '',
    vlrRecebido: recebido
      ? (parseCurrencyBR(document.getElementById('recVlrRecebido')?.value) || valor)
      : 0,
    multa: parseCurrencyBR(document.getElementById('recMulta')?.value),
    juros: parseCurrencyBR(document.getElementById('recJuros')?.value),
    atualizacaoMonetaria: parseCurrencyBR(document.getElementById('recAtualizacao')?.value),
    desconto: parseCurrencyBR(document.getElementById('recDesconto')?.value),
    anexos: anexosTempReceber,
    uid: auth.currentUser?.uid || localStorage.getItem('userUid'),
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
      await registrarAuditoria('receber_editar', { id: editId, cliente, valor });
    } else {
      const ref = await db.collection('lancamentos').add({
        ...payload,
        criadoEm: new Date().toISOString()
      });
      await registrarAuditoria('receber_criar', { id: ref.id, cliente, valor });
    }
    fecharModalReceber();
    await loadReceberData();
  } catch (err) {
    alert('Erro ao salvar recebimento: ' + err.message);
  }
}

async function excluirRecebimento(id) {
  if (!confirm('Deseja realmente excluir este recebimento?')) return;
  try {
    await db.collection('lancamentos').doc(id).delete();
    await registrarAuditoria('receber_excluir', { id });
    await loadReceberData();
  } catch (err) {
    alert('Erro ao excluir: ' + err.message);
  }
}

async function excluirLoteReceber() {
  const ids = Array.from(document.querySelectorAll('.rec-lote-cb:checked')).map(cb => cb.value);
  if (!ids.length) {
    alert('Selecione ao menos um recebimento.');
    return;
  }
  if (!confirm(`Excluir ${ids.length} recebimento(s) selecionado(s)?`)) return;
  try {
    await Promise.all(ids.map(id => db.collection('lancamentos').doc(id).delete()));
    await registrarAuditoria('receber_excluir_lote', { quantidade: ids.length, ids });
    await loadReceberData();
  } catch (err) {
    alert('Erro na exclusão em lote: ' + err.message);
  }
}

function abrirModalBaixaLoteReceber() {
  const dt = document.getElementById('recBaixaDataRecebimento');
  if (dt && !dt.value) dt.value = toISODate(new Date());
  renderListaBaixaReceber();
  const modal = document.getElementById('modalBaixaReceber');
  if (modal) modal.style.display = 'flex';
}

function fecharModalBaixaLoteReceber() {
  const modal = document.getElementById('modalBaixaReceber');
  if (modal) modal.style.display = 'none';
}

function renderListaBaixaReceber() {
  const container = document.getElementById('recBaixaListaContainer');
  if (!container) return;
  const q = (document.getElementById('recBaixaBusca')?.value || '').trim().toLowerCase();
  const sit = document.getElementById('recBaixaSituacaoFilter')?.value || 'all';
  const marcadas = new Set(Array.from(document.querySelectorAll('.rec-lote-cb:checked')).map(cb => cb.value));

  const pendentes = cacheReceber.filter(l => {
    if (['Recebido', 'Baixado'].includes(l.situacao)) return false;
    if (sit !== 'all' && l.situacao !== sit) return false;
    if (q) {
      const hay = `${l.cliente || l.fornecedor || ''} ${l.detalhes || ''} ${l.numDocumento || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!pendentes.length) {
    container.innerHTML = '<div style="padding:14px;text-align:center;color:var(--text-medium);">Nenhum recebimento pendente.</div>';
    return;
  }

  container.innerHTML = pendentes.map(l => `
    <label style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-bottom:1px solid var(--border);gap:10px;">
      <span style="display:flex;align-items:center;gap:8px;">
        <input type="checkbox" class="rec-baixa-cb" value="${escapeHtml(l.id)}" ${marcadas.has(l.id) ? 'checked' : ''}>
        <span>${formatDate(l.dtVencimento)} — <strong>${escapeHtml(l.cliente || l.fornecedor || 'Sem cliente')}</strong> (${escapeHtml(l.detalhes || '—')})</span>
      </span>
      <strong>${formatCurrency(l.valor)}</strong>
    </label>
  `).join('');
}

async function confirmarBaixaLoteReceber() {
  const ids = Array.from(document.querySelectorAll('.rec-baixa-cb:checked')).map(cb => cb.value);
  if (!ids.length) {
    alert('Selecione ao menos um recebimento para baixar.');
    return;
  }
  const dtRec = document.getElementById('recBaixaDataRecebimento')?.value || toISODate(new Date());
  const conta = document.getElementById('recBaixaConta')?.value || '';

  try {
    await Promise.all(ids.map(id => {
      const item = cacheReceber.find(x => x.id === id);
      const updateData = {
        situacao: 'Recebido',
        dtRecebimento: dtRec,
        vlrRecebido: Number(item?.valor || 0),
        atualizadoEm: new Date().toISOString()
      };
      if (conta) updateData.conta = conta;
      return db.collection('lancamentos').doc(id).set(updateData, { merge: true });
    }));
    await registrarAuditoria('receber_baixa_lote', { quantidade: ids.length, ids, dtRecebimento: dtRec });
    fecharModalBaixaLoteReceber();
    await loadReceberData();
  } catch (err) {
    alert('Erro na baixa em lote: ' + err.message);
  }
}

function abrirModalGerarLoteReceber() {
  const dt = document.getElementById('recGlPrimeiroVencimento');
  if (dt && !dt.value) dt.value = toISODate(new Date());
  const modal = document.getElementById('modalGerarReceber');
  if (modal) modal.style.display = 'flex';
}

function fecharModalGerarLoteReceber() {
  const modal = document.getElementById('modalGerarReceber');
  if (modal) modal.style.display = 'none';
}

function calcularParcelasReceberLista() {
  const qtd = Math.max(1, parseInt(document.getElementById('recGlQtdParcelas')?.value || '1', 10));
  const total = parseCurrencyBR(document.getElementById('recGlValorTotal')?.value);
  const primeiro = document.getElementById('recGlPrimeiroVencimento')?.value || toISODate(new Date());
  const baseDate = new Date(primeiro + 'T12:00:00');
  const vlrParcela = Number((total / qtd).toFixed(2));

  const parcelas = [];
  for (let i = 0; i < qtd; i++) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + i, baseDate.getDate());
    const vlr = i === qtd - 1 ? Number((total - vlrParcela * (qtd - 1)).toFixed(2)) : vlrParcela;
    parcelas.push({ parcela: `${i + 1}/${qtd}`, dtVencimento: toISODate(d), valor: vlr });
  }
  return parcelas;
}

function previewParcelasReceber() {
  const preview = document.getElementById('recGlPreview');
  if (!preview) return;
  const parcelas = calcularParcelasReceberLista();
  preview.innerHTML = parcelas.map(p =>
    `<div>Parcela ${p.parcela} — Venc.: ${formatDate(p.dtVencimento)} — <strong>${formatCurrency(p.valor)}</strong></div>`
  ).join('');
}

async function gerarParcelasLoteReceber() {
  const parcelas = calcularParcelasReceberLista();
  const cliente = (document.getElementById('recGlCliente')?.value || '').trim();
  const detalhes = (document.getElementById('recGlDetalhes')?.value || 'Cobrança parcelada').trim();
  const conta = (document.getElementById('recGlConta')?.value || '').trim();
  const planoConta = (document.getElementById('recGlPlanoConta')?.value || '').trim();
  const centroCusto = (document.getElementById('recGlCentroCusto')?.value || '').trim();

  if (!parcelas.length || parcelas.every(p => p.valor <= 0)) {
    alert('Informe um valor total válido.');
    return;
  }

  try {
    const baseDoc = {
      tipo: 'receita',
      situacao: 'A Receber',
      cliente,
      fornecedor: cliente,
      conta,
      planoConta,
      centroCusto,
      dtEmissao: toISODate(new Date()),
      uid: auth.currentUser?.uid || localStorage.getItem('userUid'),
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

    await registrarAuditoria('receber_gerar_lote', { cliente, parcelas: parcelas.length });
    fecharModalGerarReceber();
    await loadReceberData();
  } catch (err) {
    alert('Erro ao gerar parcelas: ' + err.message);
  }
}

async function abrirModalBoleto(id = null) {
  const item = id ? cacheReceber.find(x => x.id === id) : cacheReceber[0];
  const area = document.getElementById('boletoConteudo');
  if (area) {
    if (!item) {
      area.innerHTML = '<p>Nenhum lançamento disponível para emitir boleto.</p>';
    } else {
      const linha = `23793.38128 60000.000003 00000.000405 1 ${String(Math.round((Number(item.valor) || 0) * 100)).padStart(10, '0')}`;
      try {
        await db.collection('boletos').add({
          lancamentoId: item.id,
          cliente: item.cliente || item.fornecedor || '',
          valor: Number(item.valor) || 0,
          dtVencimento: item.dtVencimento || '',
          linhaDigitavel: linha,
          uid: auth.currentUser?.uid || localStorage.getItem('userUid'),
          empresaId: localStorage.getItem('empresaId') || null,
          criadoEm: new Date().toISOString()
        });
      } catch (_) {}

      area.innerHTML = `
        <div style="padding:16px;border:1px solid var(--border);border-radius:8px;">
          <h3 style="margin-bottom:10px;">Demonstrativo de Boleto</h3>
          <p><strong>Pagador / Cliente:</strong> ${escapeHtml(item.cliente || item.fornecedor || '—')}</p>
          <p><strong>Descrição:</strong> ${escapeHtml(item.detalhes || '—')}</p>
          <p><strong>Vencimento:</strong> ${formatDate(item.dtVencimento)}</p>
          <p><strong>Valor:</strong> ${formatCurrency(item.valor)}</p>
          <p><strong>Linha Digitável:</strong> <code>${escapeHtml(linha)}</code></p>
        </div>
      `;
    }
  }
  const modal = document.getElementById('modalBoleto');
  if (modal) modal.style.display = 'flex';
}

function fecharModalBoleto() {
  const modal = document.getElementById('modalBoleto');
  if (modal) modal.style.display = 'none';
}

function abrirModalReciboReceber(id = null) {
  const item = id ? cacheReceber.find(x => x.id === id) : cacheReceber[0];
  const area = document.getElementById('reciboReceberConteudo');
  if (area) {
    if (!item) {
      area.innerHTML = '<p>Nenhum recebimento disponível para recibo.</p>';
    } else {
      area.innerHTML = `
        <div style="padding:16px;border:1px solid var(--border);border-radius:8px;">
          <h3 style="margin-bottom:10px;">Recibo de Recebimento</h3>
          <p><strong>Cliente:</strong> ${escapeHtml(item.cliente || item.fornecedor || '—')}</p>
          <p><strong>Descrição:</strong> ${escapeHtml(item.detalhes || '—')}</p>
          <p><strong>Vencimento:</strong> ${formatDate(item.dtVencimento)}</p>
          <p><strong>Data Recebimento:</strong> ${formatDate(item.dtRecebimento || item.dtPagamento || item.dtVencimento)}</p>
          <p><strong>Valor Recebido:</strong> ${formatCurrency(item.vlrRecebido || item.vlrPago || item.valor)}</p>
          <p><strong>Documento:</strong> ${escapeHtml(item.numDocumento || '—')}</p>
        </div>
      `;
    }
  }
  const modal = document.getElementById('modalReciboReceber');
  if (modal) modal.style.display = 'flex';
}

function fecharModalReciboReceber() {
  const modal = document.getElementById('modalReciboReceber');
  if (modal) modal.style.display = 'none';
}