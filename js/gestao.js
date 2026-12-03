// LevvFinn - Gestão v2 Unificado
import { auth, db, isRootUser } from './auth.js';
import { fetchCollectionScoped } from './firestore-helper.js';
import {
  validateCPF, validateCNPJ, validateEmail, validatePhone, validateNomeCompleto,
  maskCPF, maskCNPJ, maskPhone, buscarCEP, registrarAuditoria, escapeHtml,
  attachFieldValidators, parseCurrencyBR
} from './utils.js';

const ENTIDADES = {
  'fornecedores': {
    titulo: 'Fornecedor',
    colunas: ['nome', 'documento', 'email', 'telefone'],
    campos: [
      { k: 'nome', label: 'Nome / Razão Social *', req: true },
      { k: 'documento', label: 'CPF / CNPJ', mascara: 'doc' },
      { k: 'email', label: 'E-mail', type: 'email' },
      { k: 'telefone', label: 'Telefone', mascara: 'tel' },
      { k: 'cep', label: 'CEP', mascara: 'cep' },
      { k: 'endereco', label: 'Endereço' }
    ]
  },
  'clientes': {
    titulo: 'Cliente',
    colunas: ['nome', 'documento', 'email', 'telefone'],
    campos: [
      { k: 'nome', label: 'Nome / Razão Social *', req: true },
      { k: 'documento', label: 'CPF / CNPJ', mascara: 'doc' },
      { k: 'email', label: 'E-mail', type: 'email' },
      { k: 'telefone', label: 'Telefone', mascara: 'tel' },
      { k: 'cep', label: 'CEP', mascara: 'cep' },
      { k: 'endereco', label: 'Endereço' }
    ]
  },
  'centros-custo': {
    titulo: 'Centro de Custo',
    colunas: ['codigo', 'nome', 'status'],
    campos: [
      { k: 'codigo', label: 'Código *', req: true },
      { k: 'nome', label: 'Descrição *', req: true },
      { k: 'status', label: 'Status', select: ['Ativo', 'Inativo'] }
    ]
  },
  'plano-contas': {
    titulo: 'Plano de Conta',
    colunas: ['codigo', 'ordem', 'nome', 'vinculacao', 'contaContabil', 'status'],
    campos: [
      { k: 'codigo', label: 'Código *', req: true },
      { k: 'ordem', label: 'Ordem' },
      { k: 'nome', label: 'Nome *', req: true },
      { k: 'vinculacao', label: 'Vinculação', select: ['A Receber', 'A Pagar', 'Ambos'] },
      { k: 'contaContabil', label: 'Conta Contábil' },
      { k: 'status', label: 'Status', select: ['Ativo', 'Inativo'] }
    ]
  },
  'correntistas': {
    titulo: 'Correntista',
    colunas: ['nome', 'documento', 'telefone'],
    campos: [
      { k: 'nome', label: 'Nome *', req: true },
      { k: 'documento', label: 'CPF / CNPJ', mascara: 'doc' },
      { k: 'telefone', label: 'Telefone', mascara: 'tel' }
    ]
  },
  'tipos-documento': {
    titulo: 'Tipo de Documento',
    colunas: ['nome'],
    campos: [{ k: 'nome', label: 'Nome *', req: true }]
  },
  'agrupamentos': {
    titulo: 'Agrupamento',
    colunas: ['nome'],
    campos: [{ k: 'nome', label: 'Nome *', req: true }]
  },
  'rateio': {
    titulo: 'Rateio',
    colunas: ['nome', 'descricao', 'valor'],
    campos: [
      { k: 'nome', label: 'Nome *', req: true },
      { k: 'descricao', label: 'Descrição' },
      { k: 'valor', label: 'Valor (R$)', type: 'number' }
    ]
  },
  'contas': {
    titulo: 'Conta Bancária',
    colunas: ['nome', 'banco', 'tipo', 'saldoInicial'],
    campos: [
      { k: 'nome', label: 'Nome da Conta *', req: true },
      { k: 'banco', label: 'Banco' },
      { k: 'tipo', label: 'Tipo', select: ['Corrente', 'Poupança', 'Investimento'] },
      { k: 'saldoInicial', label: 'Saldo Inicial (R$)', type: 'number' }
    ]
  },
  'poupanca': {
    titulo: 'Poupança',
    colunas: ['nome', 'banco', 'valor', 'status'],
    campos: [
      { k: 'nome', label: 'Nome / Aplicação *', req: true },
      { k: 'banco', label: 'Banco' },
      { k: 'valor', label: 'Saldo (R$)', type: 'number' },
      { k: 'status', label: 'Status', select: ['Ativo', 'Resgatado'] }
    ]
  },
  'investimentos': {
    titulo: 'Investimento',
    colunas: ['nome', 'modalidade', 'valor', 'status'],
    campos: [
      { k: 'nome', label: 'Ativo / Título *', req: true },
      { k: 'modalidade', label: 'Modalidade' },
      { k: 'valor', label: 'Valor Aplicado (R$)', type: 'number' },
      { k: 'status', label: 'Status', select: ['Ativo', 'Encerrado'] }
    ]
  },
  'situacoes-pagamento': {
    titulo: 'Situação de Pagamento',
    colunas: ['nome', 'cor', 'descricao'],
    campos: [
      { k: 'nome', label: 'Nome *', req: true },
      { k: 'cor', label: 'Cor / Badge' },
      { k: 'descricao', label: 'Descrição' }
    ]
  }
};

let entidadeAtual = 'fornecedores';
let cache = [];

document.addEventListener('DOMContentLoaded', () => {
  if (!localStorage.getItem('userUid')) {
    window.location.href = 'index.html';
    return;
  }
  attachFieldValidators(document);
  const sel = document.getElementById('entidadeSelect');
  if (sel) {
    sel.innerHTML = Object.keys(ENTIDADES).map(k => `<option value="${k}">${escapeHtml(ENTIDADES[k].titulo)}</option>`).join('');
    sel.addEventListener('change', (e) => {
      entidadeAtual = e.target.value;
      montarForm();
      load();
    });
  }
  document.getElementById('btnNovo')?.addEventListener('click', () => abrirModal());
  document.getElementById('modalClose')?.addEventListener('click', fecharModal);
  document.getElementById('btnCancelar')?.addEventListener('click', fecharModal);
  document.getElementById('formEntidade')?.addEventListener('submit', salvar);
  document.getElementById('buscaEntidade')?.addEventListener('input', render);

  montarForm();
  load();
});

function montarForm() {
  const cfg = ENTIDADES[entidadeAtual];
  const container = document.getElementById('camposDinamicos');
  if (!cfg || !container) return;

  container.innerHTML = cfg.campos.map(c => {
    const id = 'campo_' + c.k;
    if (c.select) {
      return `
        <div class="form-group">
          <label for="${id}">${escapeHtml(c.label)}</label>
          <select id="${id}" class="form-control">
            ${c.select.map(opt => `<option value="${escapeHtml(opt)}">${escapeHtml(opt)}</option>`).join('')}
          </select>
        </div>
      `;
    }
    return `
      <div class="form-group">
        <label for="${id}">${escapeHtml(c.label)}</label>
        <input type="${c.type || 'text'}" id="${id}" class="form-control" ${c.req ? 'required' : ''} ${c.mascara ? `data-mascara="${c.mascara}"` : ''}>
      </div>
    `;
  }).join('');

  container.querySelectorAll('[data-mascara="doc"]').forEach(inp => {
    inp.addEventListener('input', () => {
      const digits = inp.value.replace(/\D/g, '');
      inp.value = digits.length > 11 ? maskCNPJ(inp.value) : maskCPF(inp.value);
    });
  });
  container.querySelectorAll('[data-mascara="tel"]').forEach(inp => {
    inp.addEventListener('input', () => { inp.value = maskPhone(inp.value); });
  });
  container.querySelectorAll('[data-mascara="cep"]').forEach(inp => {
    inp.addEventListener('input', async () => {
      const clean = inp.value.replace(/\D/g, '');
      inp.value = clean.replace(/(\d{5})(\d)/, '$1-$2').slice(0, 9);
      if (clean.length === 8) {
        const cepData = await buscarCEP(clean);
        const endInp = document.getElementById('campo_endereco');
        if (cepData && endInp && !endInp.value) {
          endInp.value = `${cepData.logradouro || ''}, ${cepData.bairro || ''} - ${cepData.localidade || ''}/${cepData.uf || ''}`.trim();
        }
      }
    });
  });
}

async function load() {
  try {
    cache = await fetchCollectionScoped(entidadeAtual);
    render();
  } catch (err) {
    console.error('Erro ao carregar entidade:', err);
  }
}

function render() {
  const cfg = ENTIDADES[entidadeAtual];
  const thead = document.getElementById('tabelaCabecalho');
  const tbody = document.getElementById('tabelaCorpo');
  if (!cfg || !thead || !tbody) return;

  thead.innerHTML = '<tr>' + cfg.colunas.map(col => `<th>${escapeHtml(col)}</th>`).join('') + '<th>Ações</th></tr>';

  const q = (document.getElementById('buscaEntidade')?.value || '').trim().toLowerCase();
  const rows = cache.filter(item => {
    if (!q) return true;
    return cfg.colunas.some(c => String(item[c] || '').toLowerCase().includes(q));
  });

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="${cfg.colunas.length + 1}" style="text-align:center;padding:18px;color:var(--text-medium);">Nenhum registro encontrado.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(item => `
    <tr>
      ${cfg.colunas.map(col => `<td>${escapeHtml(item[col] ?? '—')}</td>`).join('')}
      <td>
        <button type="button" class="action-btn editar" data-id="${escapeHtml(item.id)}">✏️</button>
        <button type="button" class="action-btn excluir" data-del="${escapeHtml(item.id)}">🗑️</button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-id]').forEach(btn => {
    btn.addEventListener('click', () => abrirModal(btn.getAttribute('data-id')));
  });
  tbody.querySelectorAll('[data-del]').forEach(btn => {
    btn.addEventListener('click', () => excluir(btn.getAttribute('data-del')));
  });
}

function abrirModal(id = null) {
  const cfg = ENTIDADES[entidadeAtual];
  document.getElementById('formEntidade')?.reset();
  const editIdEl = document.getElementById('editId');
  if (editIdEl) editIdEl.value = '';
  const modalTitulo = document.getElementById('modalTitulo');
  if (modalTitulo) modalTitulo.textContent = id ? `Editar ${cfg.titulo}` : `Novo ${cfg.titulo}`;

  if (id) {
    const item = cache.find(x => x.id === id);
    if (item) {
      if (editIdEl) editIdEl.value = item.id;
      cfg.campos.forEach(c => {
        const el = document.getElementById('campo_' + c.k);
        if (el) el.value = item[c.k] ?? '';
      });
    }
  }
  const modal = document.getElementById('modalEntidade');
  if (modal) modal.style.display = 'flex';
}

function fecharModal() {
  const modal = document.getElementById('modalEntidade');
  if (modal) modal.style.display = 'none';
}

async function salvar(e) {
  e.preventDefault();
  const cfg = ENTIDADES[entidadeAtual];
  const id = document.getElementById('editId')?.value || '';
  const data = {};

  for (const c of cfg.campos) {
    const el = document.getElementById('campo_' + c.k);
    let val = el ? el.value.trim() : '';
    if (c.req && !val) {
      alert(`Preencha o campo obrigatório: ${c.label}`);
      return;
    }
    if (c.k === 'nome' && (entidadeAtual === 'clientes' || entidadeAtual === 'fornecedores' || entidadeAtual === 'correntistas')) {
      if (!validateNomeCompleto(val)) {
        alert('Informe nome completo (nome e sobrenome).');
        return;
      }
    }
    if (c.k === 'documento' && val) {
      const digits = val.replace(/\D/g, '');
      if (digits.length === 11 && !validateCPF(val)) {
        alert('CPF inválido.');
        return;
      }
      if (digits.length === 14 && !validateCNPJ(val)) {
        alert('CNPJ inválido.');
        return;
      }
    }
    if (c.k === 'email' && val && !validateEmail(val)) {
      alert('E-mail inválido.');
      return;
    }
    if (c.k === 'telefone' && val && !validatePhone(val)) {
      alert('Telefone inválido.');
      return;
    }
    if (c.type === 'number') {
      val = parseCurrencyBR(val);
    }
    data[c.k] = val;
  }

  data.uid = auth.currentUser?.uid || localStorage.getItem('userUid');
  data.empresaId = localStorage.getItem('empresaId') || null;

  try {
    if (id) {
      await db.collection(entidadeAtual).doc(id).set({ ...data, atualizadoEm: new Date().toISOString() }, { merge: true });
      await registrarAuditoria('gestao_editar', { entidade: entidadeAtual, id });
    } else {
      const ref = await db.collection(entidadeAtual).add({ ...data, criadoEm: new Date().toISOString() });
      await registrarAuditoria('gestao_criar', { entidade: entidadeAtual, id: ref.id });
    }
    fecharModal();
    await load();
  } catch (err) {
    alert('Erro ao salvar: ' + err.message);
  }
}

async function excluir(id) {
  if (!confirm('Deseja excluir este registro?')) return;
  try {
    await db.collection(entidadeAtual).doc(id).delete();
    await registrarAuditoria('gestao_excluir', { entidade: entidadeAtual, id });
    await load();
  } catch (err) {
    alert('Erro ao excluir: ' + err.message);
  }
}