// LevvFinn - Usuários v2 (adaptado)
import { auth, db, isRootUser, syncUserSessionContext, DEFAULT_PERMISSIONS, normalizePermissions } from './auth.js';
import {
  escapeHtml, validateEmail, validateNameWithSurname,
  passwordStrength, attachFieldValidators, registrarAuditoria
} from './utils.js';

document.addEventListener('DOMContentLoaded', () => {
  if (!localStorage.getItem('userUid')) {
    window.location.href = 'index.html';
    return;
  }
  attachFieldValidators(document);
  initUsuariosModule();
});

async function initUsuariosModule() {
  const currentUser = auth.currentUser;
  if (currentUser) {
    await syncUserSessionContext(currentUser);
  }

  const root = isRootUser();
  const role = (localStorage.getItem('userRole') || '').toLowerCase();
  const isAdmin = root || role === 'admin' || role === 'administrador';
  const empresaId = localStorage.getItem('empresaId') || '';

  if (!isAdmin) {
    alert('Acesso restrito a administradores.');
    window.location.href = 'dashboard.html';
    return;
  }

  renderPermissionMatrixUI(root, isAdmin);
  await loadEmpresasSelect(root, empresaId);
  await loadUsuariosList(root, isAdmin, empresaId);

  const form = document.getElementById('formUsuario') || document.getElementById('formNovoUsuario');
  form?.addEventListener('submit', handleCreateOrUpdateUsuario);

  document.getElementById('senhaUsuario')?.addEventListener('input', function () {
    const res = passwordStrength(this.value);
    const bar = document.getElementById('userStrengthBar');
    const lbl = document.getElementById('userStrengthLabel');
    if (bar) {
      bar.style.width = (res.score * 20) + '%';
      bar.style.background = res.color;
    }
    if (lbl) {
      lbl.textContent = this.value ? res.label : '';
      lbl.style.color = res.color;
    }
  });
}

function renderPermissionMatrixUI(isRoot, isAdmin) {
  const roleSelect = document.getElementById('roleUsuario') || document.getElementById('perfilUsuario');
  if (roleSelect) {
    if (isRoot) {
      roleSelect.innerHTML = `
        <option value="admin">Administrador da Empresa</option>
        <option value="colaborador">Colaborador (Acesso Configurável)</option>
      `;
    } else if (isAdmin) {
      roleSelect.innerHTML = `<option value="colaborador">Colaborador (Acesso Configurável)</option>`;
    } else {
      roleSelect.disabled = true;
    }
  }

  const container = document.getElementById('permissoesMatrix');
  if (!container) return;

  const modulosLabels = {
    dashboard: 'Dashboard',
    pagar: 'Contas a Pagar',
    receber: 'Contas a Receber',
    fluxo: 'Fluxo de Caixa',
    contas: 'Contas',
    documentos: 'Documentos',
    gestao: 'Gestão',
    relatorios: 'Relatórios',
    usuarios: 'Usuários',
    configuracao: 'Configurações'
  };

  container.innerHTML = Object.keys(DEFAULT_PERMISSIONS).map(mod => {
    const actions = Object.keys(DEFAULT_PERMISSIONS[mod]);
    const checks = actions.map(act => `
      <label style="display:inline-flex;align-items:center;gap:4px;margin-right:10px;font-size:12px;">
        <input type="checkbox" data-perm-mod="${mod}" data-perm-act="${act}" ${act === 'ler' ? 'checked' : ''} />
        ${act}
      </label>
    `).join('');

    return `
      <div style="padding:8px 10px;border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
        <strong style="font-size:13px;">${escapeHtml(modulosLabels[mod] || mod)}</strong>
        <div>${checks}</div>
      </div>
    `;
  }).join('');
}

function collectPermissionsFromMatrix(role) {
  if (role === 'root' || role === 'admin') {
    return normalizePermissions({}, role);
  }
  const perms = normalizePermissions({}, 'colaborador');
  document.querySelectorAll('[data-perm-mod]').forEach(chk => {
    const mod = chk.getAttribute('data-perm-mod');
    const act = chk.getAttribute('data-perm-act');
    if (perms[mod] && act in perms[mod]) {
      perms[mod][act] = Boolean(chk.checked);
    }
  });
  return perms;
}

async function loadEmpresasSelect(isRoot, activeEmpresaId) {
  const select = document.getElementById('empresaUsuario');
  if (!select) return;

  try {
    if (isRoot) {
      const snap = await db.collection('empresas').get();
      select.innerHTML = '<option value="">Selecione a empresa...</option>' + snap.docs.map(d => {
        const emp = d.data();
        return `<option value="${escapeHtml(d.id)}">${escapeHtml(emp.nome || d.id)}</option>`;
      }).join('');
      if (activeEmpresaId) select.value = activeEmpresaId;
    } else {
      const empNome = localStorage.getItem('empresaNome') || 'Minha Empresa';
      select.innerHTML = `<option value="${escapeHtml(activeEmpresaId)}">${escapeHtml(empNome)}</option>`;
      select.disabled = true;
    }
  } catch (err) {
    console.error('Erro ao carregar empresas:', err);
  }
}

async function handleCreateOrUpdateUsuario(e) {
  e.preventDefault();
  const nome = (document.getElementById('nomeUsuario')?.value || '').trim();
  const email = (document.getElementById('emailUsuario')?.value || '').trim().toLowerCase();
  const senha = document.getElementById('senhaUsuario')?.value || '';
  const roleSel = document.getElementById('roleUsuario') || document.getElementById('perfilUsuario');
  const role = (roleSel?.value || 'colaborador').toLowerCase();
  const empresaId = document.getElementById('empresaUsuario')?.value || localStorage.getItem('empresaId') || '';

  if (!validateNameWithSurname(nome)) {
    alert('Informe o nome completo do usuário.');
    return;
  }
  if (!validateEmail(email)) {
    alert('Informe um e-mail válido.');
    return;
  }
  if (senha.length < 6) {
    alert('A senha deve ter ao menos 6 caracteres.');
    return;
  }

  try {
    const secondaryName = 'SecondaryAuth_' + Date.now();
    const secondaryApp = firebase.initializeApp(auth.app.options, secondaryName);
    let createdUid = null;
    try {
      const cred = await secondaryApp.auth().createUserWithEmailAndPassword(email, senha);
      createdUid = cred.user.uid;
      await secondaryApp.auth().signOut();
    } finally {
      await secondaryApp.delete();
    }

    const permissoes = collectPermissionsFromMatrix(role);
    await db.collection('usuarios').doc(createdUid).set({
      uid: createdUid,
      nome,
      email,
      role,
      empresaId: empresaId || null,
      ativo: true,
      permissoes,
      criadoPor: localStorage.getItem('userEmail') || '',
      criadoEm: new Date().toISOString()
    }, { merge: true });

    await registrarAuditoria('usuario_criar', { uid: createdUid, email, role, empresaId });
    window.LevFinApp?.notify('Usuário criado com sucesso: ' + email, 'success');
    e.target.reset();
    await loadUsuariosList(isRootUser(), true, localStorage.getItem('empresaId') || '');
  } catch (err) {
    console.error('Erro ao salvar usuário:', err);
    alert('Erro ao salvar usuário: ' + err.message);
  }
}

async function loadUsuariosList(isRoot, isAdmin, empresaId) {
  const tbody = document.getElementById('usuariosBody') || document.querySelector('#tabelaUsuarios tbody');
  if (!tbody) return;

  try {
    let snap;
    if (isRoot) {
      snap = await db.collection('usuarios').get();
    } else if (isAdmin && empresaId) {
      snap = await db.collection('usuarios').where('empresaId', '==', empresaId).get();
    } else {
      snap = await db.collection('usuarios').doc(localStorage.getItem('userUid')).get();
    }

    const docs = snap.docs ? snap.docs : (snap.exists ? [snap] : []);
    if (!docs.length) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum usuário encontrado.</td></tr>';
      return;
    }

    tbody.innerHTML = docs.map(d => {
      const u = d.data() || {};
      return `
        <tr>
          <td>${escapeHtml(u.nome || '—')}</td>
          <td>${escapeHtml(u.email || '—')}</td>
          <td>${escapeHtml(u.role || '—')}</td>
          <td>${u.ativo === false ? 'Inativo' : 'Ativo'}</td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.error('Erro ao listar usuários:', err);
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar usuários.</td></tr>';
  }
}