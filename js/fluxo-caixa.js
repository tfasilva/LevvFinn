// LevvFinn - Fluxo de Caixa v2 Unificado
import { auth, db, isRootUser } from './auth.js';
import { fetchCollectionScoped, isReceitaTipo } from './firestore-helper.js';
import { formatCurrency, formatDate, toISODate, escapeHtml, toCSVCell } from './utils.js';
import { injectSidebar } from './sidebar.js';
import { initPage, notify } from './common.js';

let cacheFluxo = [];
let cacheContasFluxo = [];

document.addEventListener('DOMContentLoaded', async () => {
  const ok = await initPage();
  if (!ok) return;
  injectSidebar();
  initFluxoListeners();
  carregarFluxoCaixa();
});

function initFluxoListeners() {
  const hoje = new Date();
  const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const fimMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0);

  const dtIni = document.getElementById('fluxoDataInicio');
  const dtFim = document.getElementById('fluxoDataFim');
  if (dtIni && !dtIni.value) dtIni.value = toISODate(inicioMes);
  if (dtFim && !dtFim.value) dtFim.value = toISODate(fimMes);

  ['fluxoDataInicio', 'fluxoDataFim', 'fluxoContaFilter', 'fluxoTipoFilter', 'fluxoSearchFilter'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', renderFluxoCaixa);
    document.getElementById(id)?.addEventListener('input', renderFluxoCaixa);
  });

  document.getElementById('btnExportarFluxoCSV')?.addEventListener('click', exportarFluxoCSV);
}

async function carregarFluxoCaixa() {
  try {
    const [lancs, contas] = await Promise.all([
      fetchCollectionScoped('lancamentos', {
        sortFn: (a, b) => new Date(a.dtVencimento || a.dtLancamento || a.criadoEm || 0) - new Date(b.dtVencimento || b.dtLancamento || b.criadoEm || 0)
      }),
      fetchCollectionScoped('contas')
    ]);

    cacheFluxo = lancs;
    cacheContasFluxo = contas;

    const selConta = document.getElementById('fluxoContaFilter');
    if (selConta) {
      const atual = selConta.value;
      const nomes = Array.from(new Set(contas.map(c => c.nome).filter(Boolean))).sort();
      selConta.innerHTML = '<option value="all">Todas as contas</option>' +
        nomes.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
      if (atual && nomes.includes(atual)) selConta.value = atual;
    }

    renderFluxoCaixa();
  } catch (err) {
    console.error('Erro ao carregar fluxo de caixa:', err);
    window.LevFinApp?.notify('Erro ao carregar fluxo de caixa: ' + err.message, 'error');
  }
}

function getFiltradosFluxo() {
  const ini = document.getElementById('fluxoDataInicio')?.value || '';
  const fim = document.getElementById('fluxoDataFim')?.value || '';
  const conta = document.getElementById('fluxoContaFilter')?.value || 'all';
  const tipo = document.getElementById('fluxoTipoFilter')?.value || 'all';
  const q = (document.getElementById('fluxoSearchFilter')?.value || '').trim().toLowerCase();

  return cacheFluxo.filter(l => {
    const dt = (l.dtVencimento || l.dtLancamento || l.criadoEm || '').slice(0, 10);
    if (ini && dt && dt < ini) return false;
    if (fim && dt && dt > fim) return false;
    if (conta !== 'all' && l.conta !== conta) return false;

    const ehReceita = isReceitaTipo(l.tipo);
    if (tipo === 'receita' && !ehReceita) return false;
    if (tipo === 'despesa' && ehReceita) return false;

    if (q) {
      const hay = [l.detalhes, l.descricao, l.fornecedor, l.cliente, l.conta, l.planoConta, l.centroCusto]
        .map(x => String(x || '').toLowerCase()).join(' ');
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderFluxoCaixa() {
  const tbody = document.getElementById('fluxoCaixaBody');
  const lista = getFiltradosFluxo();

  let entradas = 0;
  let saidas = 0;
  lista.forEach(l => {
    const v = Number(l.valor) || 0;
    if (isReceitaTipo(l.tipo)) entradas += v;
    else saidas += v;
  });

  const saldoInicial = cacheContasFluxo.reduce((s, c) => s + (Number(c.saldoInicial) || 0), 0);
  const saldoAcumulado = saldoInicial + entradas - saidas;

  setTextFluxo('fluxoEntradasTotal', formatCurrency(entradas));
  setTextFluxo('fluxoSaidasTotal', formatCurrency(saidas));
  setTextFluxo('fluxoSaldoPeriodo', formatCurrency(entradas - saidas));
  setTextFluxo('fluxoSaldoAcumulado', formatCurrency(saldoAcumulado));

  if (!tbody) return;
  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhuma movimentação no período selecionado.</td></tr>';
    return;
  }

  let running = saldoInicial;
  tbody.innerHTML = lista.map(l => {
    const ehReceita = isReceitaTipo(l.tipo);
    const val = Number(l.valor) || 0;
    running += ehReceita ? val : -val;
    return `
      <tr>
        <td>${formatDate(l.dtVencimento || l.dtLancamento || l.criadoEm)}</td>
        <td>${ehReceita ? 'Entrada' : 'Saída'}</td>
        <td>${escapeHtml(l.detalhes || l.descricao || '—')}</td>
        <td>${escapeHtml(l.conta || '—')}</td>
        <td style="color:${ehReceita ? 'var(--success-color)' : 'var(--error-color)'};">${ehReceita ? '+' : '-'}${formatCurrency(val)}</td>
        <td>${escapeHtml(l.situacao || '—')}</td>
        <td><strong>${formatCurrency(running)}</strong></td>
      </tr>
    `;
  }).join('');
}

function setTextFluxo(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function exportarFluxoCSV() {
  const lista = getFiltradosFluxo();
  if (!lista.length) {
    alert('Não há dados no filtro atual para exportar.');
    return;
  }
  const headers = ['Data', 'Movimento', 'Descrição', 'Conta', 'Valor', 'Situação'];
  const linhas = [headers.join(';')];
  lista.forEach(l => {
    const ehReceita = isReceitaTipo(l.tipo);
    const val = Number(l.valor) || 0;
    linhas.push([
      toCSVCell(formatDate(l.dtVencimento || l.dtLancamento || l.criadoEm)),
      toCSVCell(ehReceita ? 'Entrada' : 'Saída'),
      toCSVCell(l.detalhes || l.descricao),
      toCSVCell(l.conta),
      String(ehReceita ? val : -val).replace('.', ','),
      toCSVCell(l.situacao)
    ].join(';'));
  });
  const blob = new Blob(['\ufeff' + linhas.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `fluxo-caixa-${toISODate(new Date())}.csv`;
  a.click();
}
