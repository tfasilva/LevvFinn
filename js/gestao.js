// LevvFinn - Gestão (cadastros base) config-driven
import { auth, db } from './auth.js';
import {
    validateCPF, validateCNPJ, validateEmail, validatePhone, validateNomeCompleto,
    maskCPF, maskCNPJ, maskPhone, buscarCEP, registrarAuditoria, escapeHtml
} from './utils.js';

// Definição de entidades e campos
const ENTIDADES = {
    'fornecedores': {
        titulo: 'Fornecedor', colunas: ['nome', 'documento', 'email', 'telefone'],
        campos: [
            { k: 'nome', label: 'Nome / Razão Social *', req: true, mascara: null },
            { k: 'documento', label: 'CPF / CNPJ', mascara: 'doc' },
            { k: 'email', label: 'E-mail', type: 'email' },
            { k: 'telefone', label: 'Telefone', mascara: 'tel' },
            { k: 'cep', label: 'CEP', mascara: 'cep' },
            { k: 'endereco', label: 'Endereço' }
        ]
    },
    'clientes': {
        titulo: 'Cliente', colunas: ['nome', 'documento', 'email', 'telefone'],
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
        titulo: 'Centro de Custo', colunas: ['codigo', 'nome', 'status'],
        campos: [
            { k: 'codigo', label: 'Código *', req: true },
            { k: 'nome', label: 'Descrição *', req: true },
            { k: 'status', label: 'Status', select: ['Ativo', 'Inativo'] }
        ]
    },
    'plano-contas': {
        titulo: 'Plano de Conta', colunas: ['codigo', 'ordem', 'nome', 'vinculacao', 'contaContabil', 'status'],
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
        titulo: 'Correntista', colunas: ['nome', 'documento', 'telefone'],
        campos: [
            { k: 'nome', label: 'Nome *', req: true },
            { k: 'documento', label: 'CPF / CNPJ', mascara: 'doc' },
            { k: 'telefone', label: 'Telefone', mascara: 'tel' }
        ]
    },
    'tipos-documento': {
        titulo: 'Tipo de Documento', colunas: ['nome'],
        campos: [{ k: 'nome', label: 'Nome *', req: true }]
    },
    'agrupamentos': {
        titulo: 'Agrupamento', colunas: ['nome'],
        campos: [{ k: 'nome', label: 'Nome *', req: true }]
    },
    'rateio': {
        titulo: 'Rateio', colunas: ['nome', 'descricao', 'valor'],
        campos: [
            { k: 'nome', label: 'Nome *', req: true },
            { k: 'descricao', label: 'Descrição' },
            { k: 'valor', label: 'Valor (R$)', type: 'number' }
        ]
    }
};

let entidadeAtual = 'fornecedores';
let cache = [];

document.addEventListener('DOMContentLoaded', () => {
    if (!localStorage.getItem('userUid')) { window.location.href = 'index.html'; return; }
    document.getElementById('entidadeSelect')?.addEventListener('change', (e) => {
        entidadeAtual = e.target.value;
        montarForm();
        load();
    });
    document.getElementById('btnNovo')?.addEventListener('click', () => abrirModal());
    document.getElementById('modalClose')?.addEventListener('click', fecharModal);
    document.getElementById('btnCancelar')?.addEventListener('click', fecharModal);
    document.getElementById('formGestao')?.addEventListener('submit', salvar);
    handleEntidade();
    montarForm();
    load();
});

function handleEntidade() {
    const ent = new URLSearchParams(location.search).get('entidade');
    const sel = document.getElementById('entidadeSelect');
    if (ent && sel && ENTIDADES[ent]) { sel.value = ent; entidadeAtual = ent; }
}

function cfg() { return ENTIDADES[entidadeAtual]; }

function montarForm() {
    const head = document.getElementById('gestaoHead');
    const fields = document.getElementById('formFields');
    if (!head || !fields) return;
    head.innerHTML = cfg().colunas.map(c => `<th>${c}</th>`).join('') + '<th>Ações</th>';
    fields.innerHTML = cfg().campos.map(c => {
        if (c.select) {
            return `<div class="form-group"><label>${c.label}</label><select id="f_${c.k}">${c.select.map(s => `<option>${s}</option>`).join('')}</select></div>`;
        }
        return `<div class="form-group"><label>${c.label}</label><input id="f_${c.k}" type="${c.type || 'text'}" ${c.req ? 'required' : ''}></div>`;
    }).join('');
    // máscaras
    cfg().campos.forEach(c => {
        const el = document.getElementById('f_' + c.k);
        if (!el || !c.mascara) return;
        el.addEventListener('input', () => {
            if (c.mascara === 'doc') {
                const v = el.value.replace(/\D/g, '');
                el.value = v.length > 11 ? maskCNPJ(el.value) : maskCPF(el.value);
            } else if (c.mascara === 'tel') el.value = maskPhone(el.value);
            else if (c.mascara === 'cep') el.value = el.value.replace(/\D/g, '').slice(0, 8);
        });
        if (c.mascara === 'cep') {
            el.addEventListener('blur', async () => {
                try {
                    const r = await buscarCEP(el.value);
                    const end = document.getElementById('f_endereco');
                    if (end && r.logradouro) end.value = `${r.logradouro}, ${r.bairro} - ${r.cidade}/${r.uf}`;
                } catch (_) {}
            });
        }
    });
}

async function load() {
    const body = document.getElementById('gestaoBody');
    if (!body) return;
    body.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:20px;color:var(--text-medium);">Carregando...</td></tr>';
    try {
        const snap = await db.collection(entidadeAtual)
            .where('uid', '==', localStorage.getItem('userUid')).get();
        cache = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        render();
    } catch (e) {
        body.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:20px;color:var(--error-color);">Erro</td></tr>';
    }
}

function render() {
    const body = document.getElementById('gestaoBody');
    if (!body) return;
    if (!cache.length) { body.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum registro</td></tr>'; return; }
    body.innerHTML = cache.map(r => `<tr>
        ${cfg().colunas.map(c => `<td>${escapeHtml(r[c]) || '—'}</td>`).join('')}
        <td>
            <button class="action-btn editar" data-a="edit" data-id="${r.id}">✎</button>
            <button class="action-btn excluir" data-a="del" data-id="${r.id}">✕</button>
        </td></tr>`).join('');
    body.querySelectorAll('.action-btn').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.a === 'edit') abrirModal(b.dataset.id); else excluir(b.dataset.id);
    }));
}

function abrirModal(id) {
    document.getElementById('formGestao').reset();
    document.getElementById('docId').value = id || '';
    document.getElementById('modalTitle').textContent = id ? 'Editar ' + cfg().titulo : 'Novo ' + cfg().titulo;
    if (id) {
        const r = cache.find(x => x.id === id);
        if (r) cfg().campos.forEach(c => { const el = document.getElementById('f_' + c.k); if (el) el.value = r[c.k] ?? ''; });
    }
    document.getElementById('modalGestao').style.display = 'flex';
}
function fecharModal() { document.getElementById('modalGestao').style.display = 'none'; }

async function salvar(e) {
    e.preventDefault();
    const id = document.getElementById('docId').value;
    const data = { uid: localStorage.getItem('userUid'), criadoEm: new Date().toISOString() };
    cfg().campos.forEach(c => data[c.k] = document.getElementById('f_' + c.k).value.trim());

    // validações
    if (data.nome && !validateNomeCompleto(data.nome) && cfg().campos.find(c => c.k === 'nome')?.label.includes('Razão')) {
        alert('Informe nome e sobrenome.'); return;
    }
    if (data.documento) {
        const d = data.documento.replace(/\D/g, '');
        if (d.length <= 11 && !validateCPF(d)) { alert('CPF inválido'); return; }
        if (d.length > 11 && !validateCNPJ(d)) { alert('CNPJ inválido'); return; }
    }
    if (data.email && !validateEmail(data.email)) { alert('E-mail inválido'); return; }
    if (data.telefone && !validatePhone(data.telefone)) { alert('Telefone inválido'); return; }

    try {
        if (id) await db.collection(entidadeAtual).doc(id).set(data, { merge: true });
        else await db.collection(entidadeAtual).add(data);
        await registrarAuditoria(id ? 'update' : 'create', entidadeAtual, id || 'novo', data.nome || data.codigo || '');
        fecharModal();
        await load();
    } catch (err) { alert('Erro: ' + err.message); }
}

async function excluir(id) {
    if (!confirm('Excluir este registro?')) return;
    try { await db.collection(entidadeAtual).doc(id).delete(); await load(); }
    catch (e) { alert('Erro: ' + e.message); }
}