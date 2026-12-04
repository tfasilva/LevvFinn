// LevvFinn - Dashboard v2 Unificado
import { auth, db, isRootUser } from './auth.js';
import { fetchCollectionScoped, isReceitaTipo } from './firestore-helper.js';
import { formatCurrency, formatDate, escapeHtml, toCSVCell } from './utils.js';
import { injectSidebar } from './sidebar.js';
import { initPage, notify } from './common.js';

let chartFluxo = null;
let chartCategorias = null;

document.addEventListener('DOMContentLoaded', async () => {
  const ok = await initPage();
  if (!ok) return;
  injectSidebar();
  initDashboard();
});

async function initDashboard() {
  const periodoSel = document.getElementById('dashboardPeriodo');
  periodoSel?.addEventListener('change', () => carregarDashboard());
  document.getElementById('btnExportarDashboard')?.addEventListener('click', exportarDashboardCSV);
  await carregarDashboard();
}

async function carregarDashboard() {
  const dias = parseInt(document.getElementById('dashboardPeriodo')?.value || '30', 10);
  const corte = new Date();
  corte.setDate(corte.getDate() - dias);

  try {
    const [lancamentos, contas] = await Promise.all([
      fetchCollectionScoped('lancamentos', {
        sortFn: (a, b) => new Date(b.dtVencimento || b.dtLancamento || b.criadoEm || 0) - new Date(a.dtVencimento || a.dtLancamento || a.criadoEm || 0)
      }),
      fetchCollectionScoped('contas')
    ]);

    const recentes = lancamentos.filter(l => {
      const dt = l.dtVencimento || l.dtLancamento || l.criadoEm;
      return !dt || new Date(dt) >= corte;
    });

    let receitas = 0;
    let despesas = 0;
    recentes.forEach(l => {
      const v = Number(l.valor) || 0;
      if (isReceitaTipo(l.tipo)) receitas += v;
      else despesas += v;
    });

    const isPago = (l) => ['Pago', 'Recebido', 'Baixado'].includes(l.situacao);
    const isReceita = (l) => isReceitaTipo(l.tipo);

    // ===== Saldos: realizado (só lançamentos quitados) e previsto (tudo) =====
    const saldoPorConta = contas.map(c => {
      const lancsConta = lancamentos.filter(l => l.conta === c.nome);
      const saldoInicial = Number(c.saldoInicial || 0);
      const realizado = lancsConta.reduce((acc, l) => {
        if (!isPago(l)) return acc;
        return acc + (isReceita(l) ? 1 : -1) * (Number(l.valor) || 0);
      }, saldoInicial);
      const previsto = lancsConta.reduce((acc, l) =>
        acc + (isReceita(l) ? 1 : -1) * (Number(l.valor) || 0), realizado);
      return { nome: c.nome, tipo: c.tipo || 'corrente', saldoInicial, realizado, previsto };
    });

    const totalSaldoInicial = saldoPorConta.reduce((a, c) => a + c.saldoInicial, 0);
    const totalRealizado = saldoPorConta.reduce((a, c) => a + c.realizado, 0);
    const totalPrevisto = saldoPorConta.reduce((a, c) => a + c.previsto, 0);

    // Saldos por tipo de conta (corrente, poupança, investimento)
    const somarTipo = (tipos) => saldoPorConta
      .filter(c => tipos.some(t => String(c.tipo || '').toLowerCase().includes(t)))
      .reduce((a, c) => a + c.realizado, 0);
    const saldoCorrente = somarTipo(['corrente']);
    const saldoPoupanca = somarTipo(['poupança', 'poupanca']);
    const saldoInvestimento = somarTipo(['invest']);
    const saldoOutros = saldoPorConta
      .filter(c => !['corrente', 'poupança', 'poupanca', 'invest'].some(t => String(c.tipo || '').toLowerCase().includes(t)))
      .reduce((a, c) => a + c.realizado, 0);

    // Receitas previstas = receitas em aberto (A Receber/Previsão) ainda não recebidas
    const receitasPrevistas = lancamentos
      .filter(l => isReceita(l) && !isPago(l))
      .reduce((acc, l) => acc + (Number(l.valor) || 0), 0);

    const fluxoCaixa = totalRealizado - totalPrevisto === 0
      ? receitas - despesas
      : totalRealizado;
    const nomeEmpresa = localStorage.getItem('empresaNome') || '';

    setText('kpiReceitas', formatCurrency(receitas));
    setText('kpiReceitasPrevistas', formatCurrency(receitasPrevistas));
    setText('kpiFluxo', formatCurrency(receitas - despesas));
    setText('kpiDespesas', formatCurrency(despesas));
    setText('kpiSaldo', formatCurrency(totalRealizado));
    setText('kpiContas', String(lancamentos.length));
    setText('kpiSaldoInicial', formatCurrency(totalSaldoInicial));
    setText('kpiSaldoFinalRealizado', formatCurrency(totalRealizado));
    setText('kpiSaldoFinalPrevisto', formatCurrency(totalPrevisto));
    setText('kpiSaldoCorrente', formatCurrency(saldoCorrente));
    setText('kpiSaldoPoupanca', formatCurrency(saldoPoupanca));
    setText('kpiSaldoInvestimento', formatCurrency(saldoInvestimento));
    setText('kpiSaldoOutros', formatCurrency(saldoOutros));
    ['kpiReceitas', 'kpiReceitasPrevistas', 'kpiFluxo', 'kpiDespesas', 'kpiSaldo', 'kpiContas']
      .forEach(id => setEmpresaLabel(id, nomeEmpresa));

    renderTabelaRecentes(recentes.slice(0, 10));
    renderProximosVencimentos(lancamentos);
    renderSaldoPorConta(saldoPorConta);
    renderGraficos(recentes, receitas, despesas);
  } catch (err) {
    console.error('Erro ao carregar dashboard:', err);
    window.LevFinApp?.notify('Erro ao carregar dashboard: ' + err.message, 'error');
  }
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function setEmpresaLabel(id, empresa) {
  const el = document.getElementById(id + 'Empresa');
  if (el) el.textContent = empresa ? `Empresa: ${empresa}` : '';
}

// Tabela de posição bancária por conta: inicial, realizado e previsto
function renderSaldoPorConta(saldoPorConta) {
  const tbody = document.getElementById('dashboardSaldoContasBody');
  if (!tbody) return;
  if (!saldoPorConta.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:18px;color:var(--text-medium);">Nenhuma conta cadastrada.</td></tr>';
    return;
  }
  tbody.innerHTML = saldoPorConta.map(c => `
    <tr>
      <td><strong>${escapeHtml(c.nome)}</strong><br><small style="color:var(--text-muted);">${escapeHtml(c.tipo)}</small></td>
      <td>${formatCurrency(c.saldoInicial)}</td>
      <td style="color:${c.realizado >= 0 ? 'var(--success-text)' : 'var(--danger-text)'};font-weight:600;">${formatCurrency(c.realizado)}</td>
      <td style="color:${c.previsto >= 0 ? 'var(--info-text)' : 'var(--danger-text)'};font-weight:600;">${formatCurrency(c.previsto)}</td>
      <td>${formatCurrency(c.previsto - c.realizado)}</td>
    </tr>
  `).join('');
}

// Próximos vencimentos: pendências com vencimento futuro (ou vencidas hoje)
function renderProximosVencimentos(lancamentos) {
  const tbody = document.getElementById('dashboardVencimentosBody');
  if (!tbody) return;
  const hoje = new Date().toISOString().slice(0, 10);
  const proximos = lancamentos
    .filter(l => {
      const venc = String(l.dtVencimento || '').slice(0, 10);
      const pago = ['Pago', 'Recebido', 'Baixado'].includes(l.situacao);
      return venc && !pago && venc >= hoje;
    })
    .sort((a, b) => String(a.dtVencimento).localeCompare(String(b.dtVencimento)))
    .slice(0, 10);

  if (!proximos.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:18px;color:var(--text-medium);">Nenhum vencimento futuro pendente.</td></tr>';
    return;
  }
  tbody.innerHTML = proximos.map(l => `
    <tr>
      <td>${formatDate(l.dtVencimento)}</td>
      <td>${escapeHtml(l.situacao || '—')}</td>
      <td>${escapeHtml(l.detalhes || l.descricao || '—')}</td>
      <td>${escapeHtml(l.fornecedor || l.cliente || '—')}</td>
      <td>${formatCurrency(l.valor)}</td>
    </tr>
  `).join('');
}

function renderTabelaRecentes(lista) {
  const tbody = document.getElementById('dashboardRecentesBody');
  if (!tbody) return;
  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:18px;color:var(--text-medium);">Nenhum lançamento no período.</td></tr>';
    return;
  }
  tbody.innerHTML = lista.map(l => `
    <tr>
      <td>${formatDate(l.dtVencimento || l.dtLancamento || l.criadoEm)}</td>
      <td>${escapeHtml(l.tipo || '—')}</td>
      <td>${escapeHtml(l.detalhes || l.descricao || '—')}</td>
      <td>${escapeHtml(l.conta || '—')}</td>
      <td>${formatCurrency(l.valor)}</td>
    </tr>
  `).join('');
}

function renderGraficos(lancamentos, receitas, despesas) {
  if (typeof Chart === 'undefined') return;

  const ctxFluxo = document.getElementById('graficoFluxo')?.getContext('2d');
  if (ctxFluxo) {
    if (chartFluxo) chartFluxo.destroy();
    chartFluxo = new Chart(ctxFluxo, {
      type: 'bar',
      data: {
        labels: ['Receitas / Entradas', 'Despesas / Saídas'],
        datasets: [{
          label: 'R$',
          data: [receitas, despesas],
          backgroundColor: ['#16a34a', '#dc2626']
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
  }

  const ctxCat = document.getElementById('graficoCategorias')?.getContext('2d');
  if (ctxCat) {
    const porPlano = {};
    lancamentos.forEach(l => {
      const chave = l.planoConta || l.categoria || 'Sem Plano de Contas';
      porPlano[chave] = (porPlano[chave] || 0) + (Number(l.valor) || 0);
    });
    const labels = Object.keys(porPlano).slice(0, 6);
    const values = labels.map(k => porPlano[k]);
    if (chartCategorias) chartCategorias.destroy();
    chartCategorias = new Chart(ctxCat, {
      type: 'doughnut',
      data: {
        labels: labels.length ? labels : ['Sem dados'],
        datasets: [{
          data: values.length ? values : [1],
          backgroundColor: ['#2563eb', '#16a34a', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4']
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
  }
}

async function exportarDashboardCSV() {
  const dias = parseInt(document.getElementById('dashboardPeriodo')?.value || '30', 10);
  const corte = new Date(); corte.setDate(corte.getDate() - dias);
  const linhas = ['Data;Tipo;Descrição;Conta;Valor'];
  try {
    const lancs = await fetchCollectionScoped('lancamentos');
    lancs.filter(l => {
      const dt = l.dtVencimento || l.dtLancamento || l.criadoEm;
      return dt && new Date(dt) >= corte;
    }).forEach(l => {
      linhas.push([
        toCSVCell(formatDate(l.dtVencimento || l.dtLancamento)),
        toCSVCell(l.tipo),
        toCSVCell(l.detalhes || l.descricao),
        toCSVCell(l.conta),
        String(Number(l.valor) || 0).replace('.', ',')
      ].join(';'));
    });
    const url = URL.createObjectURL(new Blob(['\ufeff' + linhas.join('\n')], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `dashboard-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  } catch (err) {
    notify('Erro ao exportar: ' + err.message, 'error');
  }
}
