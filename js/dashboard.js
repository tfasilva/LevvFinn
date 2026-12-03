// LevvFinn - Dashboard v2 Unificado
import { auth, db, isRootUser } from './auth.js';
import { fetchCollectionScoped, isReceitaTipo } from './firestore-helper.js';
import { formatCurrency, formatDate, escapeHtml } from './utils.js';

let chartFluxo = null;
let chartCategorias = null;

document.addEventListener('DOMContentLoaded', () => {
  if (!localStorage.getItem('userUid')) {
    window.location.href = 'index.html';
    return;
  }
  initDashboard();
});

async function initDashboard() {
  const periodoSel = document.getElementById('dashboardPeriodo');
  periodoSel?.addEventListener('change', () => carregarDashboard());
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

    const saldoContas = contas.reduce((acc, c) => {
      let s = Number(c.saldoInicial || 0);
      lancamentos.forEach(l => {
        if (l.conta === c.nome) {
          s += (isReceitaTipo(l.tipo) ? 1 : -1) * (Number(l.valor) || 0);
        }
      });
      return acc + s;
    }, 0);

    const saldoLiquido = (contas.length ? saldoContas : 0) + (receitas - despesas);

    setText('kpiReceitas', formatCurrency(receitas));
    setText('kpiDespesas', formatCurrency(despesas));
    setText('kpiSaldo', formatCurrency(saldoLiquido));
    setText('kpiContas', String(contas.length));

    renderTabelaRecentes(recentes.slice(0, 10));
    renderGraficos(recentes, receitas, despesas);
  } catch (err) {
    console.error('Erro ao carregar dashboard:', err);
  }
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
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