// LevvFinn - Relatórios (geração + exportação Excel/CSV/PDF)
import { auth, db } from './auth.js';
import { fetchCollectionScoped, isReceitaTipo } from './firestore-helper.js';
import { formatCurrency, formatDate, escapeHtml, toCSVCell } from './utils.js';
import { initPage } from './common.js';

let dadosAtuais = [];
let tipoAtual = '';
let cacheContasRel = [];

document.addEventListener('DOMContentLoaded', async () => {
    if (!await initPage()) return;
    initEventListeners();
    handleTipo();
});

function handleTipo() {
    const tipo = new URLSearchParams(location.search).get('tipo');
    if (!tipo) return;
    const sel = document.getElementById('reportType');
    if (sel) { sel.value = tipo; updateDescription(); generateReport(); }
}

function initEventListeners() {
    document.getElementById('reportType')?.addEventListener('change', updateDescription);
    document.getElementById('reportPeriod')?.addEventListener('change', updateDescription);
    document.querySelector('.reports-filter .btn-primary')?.addEventListener('click', generateReport);
    document.querySelectorAll('.export-btn').forEach(btn => {
        const txt = btn.textContent.toLowerCase();
        btn.addEventListener('click', () => {
            if (txt.includes('excel')) exportExcel();
            else if (txt.includes('pdf')) exportPDF();
            else exportCSV();
        });
    });
}

function updateDescription() {
    const type = document.getElementById('reportType')?.value || 'extrato-mensal';
    const period = document.getElementById('reportPeriod')?.value || '30';
    const desc = {
        'extrato-mensal': `Extrato mensal - ${period}d`,
        'extrato-periodo': `Extrato período ${period}d`,
        'fluxo-caixa': `Fluxo caixa ${period}d`,
        'diario-de-caixa': 'Diário caixa',
        'posicao-bancaria': 'Posição bancária',
        'dre': 'DRE',
        'movimentacao-bancaria': 'Mov. bancária',
        'listagem-cliente': 'Lista clientes',
        'listagem-fornecedor': 'Lista fornecedores'
    };
    const el = document.querySelector('.reports-results h2');
    if (el) el.textContent = desc[type] || 'Relatório';
}

async function generateReport() {
  const type = document.getElementById('reportType')?.value || 'extrato-mensal';
  const period = parseInt(document.getElementById('reportPeriod')?.value || '30', 10);
  const loader = document.getElementById('reportsLoader');
  const content = document.getElementById('reportsContent');
  if (loader) loader.style.display = 'block';
  if (content) content.style.display = 'none';

  tipoAtual = type;

  try {
    const [lancs, contas] = await Promise.all([
      fetchCollectionScoped('lancamentos'),
      fetchCollectionScoped('contas')
    ]);

    cacheContasRel = contas;
    const inicio = new Date();
    inicio.setDate(inicio.getDate() - period);

    const rows = lancs.filter(x => {
      const dt = x.dtVencimento || x.dtLancamento || x.criadoEm;
      return !dt || new Date(dt) >= inicio;
    });

    dadosAtuais = rows;
    let html = '';

    switch (type) {
      case 'extrato-mensal':
      case 'extrato-periodo':
      case 'fluxo-caixa':
      case 'diario-de-caixa': {
        let r = 0, p = 0;
        rows.forEach(x => {
          const v = Number(x.valor) || 0;
          if (isReceitaTipo(x.tipo)) r += v;
          else p += v;
        });
        html = `
          <h2>${escapeHtml(type)}</h2>
          <p>Entradas / Receitas: <strong>${formatCurrency(r)}</strong></p>
          <p>Saídas / Despesas: <strong>${formatCurrency(p)}</strong></p>
          <p>Saldo: <strong>${formatCurrency(r - p)}</strong></p>
          ${tableFromRows(rows)}
        `;
        break;
      }
      case 'posicao-bancaria': {
        html = generatePosicaoBancaria(rows);
        break;
      }
      case 'dre': {
        html = generateDRE(rows);
        break;
      }
      case 'movimentacao-bancaria': {
        html = generateBankMovement(rows);
        break;
      }
      default: {
        html = `<h2>${escapeHtml(type)}</h2>${tableFromRows(rows)}`;
        break;
      }
    }

    if (content) {
      content.innerHTML = html;
      content.style.display = 'block';
    }
  } catch (err) {
    console.error('Erro ao gerar relatório:', err);
    if (content) {
      content.innerHTML = '<p style="color:var(--error-color);">Erro ao gerar relatório.</p>';
      content.style.display = 'block';
    }
  } finally {
    if (loader) loader.style.display = 'none';
  }
}

function generatePosicaoBancaria(rows) {
  let saldo = 0;
  rows.forEach(x => {
    const v = Number(x.valor) || 0;
    saldo += isReceitaTipo(x.tipo) ? v : -v;
  });
  return `<h2>Posição Bancária</h2><p style="font-size:24px;color:var(--primary-color);">${formatCurrency(saldo)}</p>`;
}

function tableFromRows(rows) {
    if (!rows.length) return '<p>Nenhum dado no período.</p>';
    return `<table class="data-table" style="min-width:600px;"><thead><tr>
        <th>Data</th><th>Tipo</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>
        ${rows.map(x => `<tr><td>${formatDate(x.dtVencimento || x.dtLancamento)}</td><td>${escapeHtml(x.tipo || '—')}</td><td>${escapeHtml(x.detalhes || x.descricao || '—')}</td><td>${formatCurrency(x.valor)}</td></tr>`).join('')}
        </tbody></table>`;
}

function generateDRE(rows) {
    let receitas = 0, despesas = 0;
    rows.forEach(x => { const v = Number(x.valor) || 0; if (x.tipo === 'receita' || x.tipo === 'entrada') receitas += v; else despesas += v; });
    const lucro = receitas - despesas;
    return `<h2>DRE - Demonstração de Resultados</h2>
        <table style="width:100%;border-collapse:collapse;margin-top:16px;">
        <tr style="background:var(--primary-color);color:#fff;"><th style="padding:8px;text-align:left;">Descrição</th><th style="padding:8px;text-align:right;">Valor</th></tr>
        <tr><td style="padding:8px;">Receitas</td><td style="padding:8px;text-align:right;">${formatCurrency(receitas)}</td></tr>
        <tr><td style="padding:8px;">Despesas</td><td style="padding:8px;text-align:right;">${formatCurrency(despesas)}</td></tr>
        <tr style="background:var(--primary-light);font-weight:bold;"><td style="padding:8px;">Líquido</td><td style="padding:8px;text-align:right;">${formatCurrency(lucro)}</td></tr>
        </table>`;
}

function generateBankMovement(rows) {
    return `<h2>Movimentação Bancária</h2>${tableFromRows(rows)}`;
}
function generateClientList(rows) {
    const nomes = [...new Set(rows.map(x => x.fornecedorCliente).filter(Boolean))];
    return `<h2>Listagem de Clientes</h2><ul>${nomes.map(n => `<li>${escapeHtml(n)}</li>`).join('') || '<li>Nenhum</li>'}</ul>`;
}
function generateSupplierList(rows) {
    const nomes = [...new Set(rows.map(x => x.fornecedorCliente).filter(Boolean))];
    return `<h2>Listagem de Fornecedores</h2><ul>${nomes.map(n => `<li>${escapeHtml(n)}</li>`).join('') || '<li>Nenhum</li>'}</ul>`;
}

// ===== Exportação =====
function exportCSV() {
    if (!dadosAtuais.length) { window.LevFinApp?.notify('Gere um relatório antes de exportar.', 'warning'); return; }
    const header = ['Data', 'Tipo', 'Descrição', 'Fornecedor/Cliente', 'Valor'];
    const lines = [header.join(';')];
    dadosAtuais.forEach(x => {
        lines.push([
            toCSVCell(formatDate(x.dtVencimento || x.dtLancamento)),
            toCSVCell(x.tipo),
            toCSVCell(x.detalhes || x.descricao),
            toCSVCell(x.fornecedorCliente),
            String(x.valor || 0).replace('.', ',')
        ].join(';'));
    });
    downloadFile('\uFEFF' + lines.join('\n'), 'relatorio.csv', 'text/csv');
}

function exportExcel() {
    if (!dadosAtuais.length) { window.LevFinApp?.notify('Gere um relatório antes de exportar.', 'warning'); return; }
    let t = '<table border="1"><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th>Fornecedor/Cliente</th><th>Valor</th></tr>';
    dadosAtuais.forEach(x => {
        t += `<tr><td>${formatDate(x.dtVencimento || x.dtLancamento)}</td><td>${escapeHtml(x.tipo || '')}</td><td>${escapeHtml(x.detalhes || x.descricao || '')}</td><td>${escapeHtml(x.fornecedorCliente || '')}</td><td>${x.valor || 0}</td></tr>`;
    });
    t += '</table>';
    const html = `<html><head><meta charset="UTF-8"></head><body>${t}</body></html>`;
    downloadFile(html, 'relatorio.xls', 'application/vnd.ms-excel');
}

function exportPDF() {
    if (!dadosAtuais.length) { window.LevFinApp?.notify('Gere um relatório antes de exportar.', 'warning'); return; }
    const win = window.open('', '_blank');
    win.document.write(`<html><head><title>Relatório LevvFinn</title></head><body>
        <h2>Relatório - ${escapeHtml(tipoAtual)}</h2>
        <table border="1" style="border-collapse:collapse;width:100%;font-size:12px;">
        <tr><th>Data</th><th>Tipo</th><th>Descrição</th><th>Fornecedor/Cliente</th><th>Valor</th></tr>
        ${dadosAtuais.map(x => `<tr><td>${formatDate(x.dtVencimento || x.dtLancamento)}</td><td>${escapeHtml(x.tipo || '')}</td><td>${escapeHtml(x.detalhes || x.descricao || '')}</td><td>${escapeHtml(x.fornecedorCliente || '')}</td><td>${formatCurrency(x.valor)}</td></tr>`).join('')}
        </table></body></html>`);
    win.document.close();
    setTimeout(() => win.print(), 400);
}

function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
}

function showMsg(msg, type) {
    const c = { info: 'var(--text-medium)', success: 'var(--secondary-color)', warning: 'var(--warning-color)', error: 'var(--error-color)' };
    const el = document.createElement('div');
    el.style = `padding:12px;background:var(--bg-white);border-radius:8px;color:${c[type] || c.info};margin-top:16px;`;
    el.textContent = msg;
    const main = document.querySelector('.main-content');
    if (main) main.insertAdjacentElement('afterbegin', el);
    setTimeout(() => el.remove(), 5000);
}
