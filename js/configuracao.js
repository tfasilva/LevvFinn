// LevvFinn - Configurações v2
import { auth, db, isRootUser } from './auth.js';
import { fetchCollectionScoped } from './firestore-helper.js';
import { escapeHtml, registrarAuditoria, attachFieldValidators } from './utils.js';

document.addEventListener('DOMContentLoaded', () => {
  const userUid = localStorage.getItem('userUid');
  if (!userUid) {
    window.location.href = 'index.html';
    return;
  }
  attachFieldValidators(document);
  initConfig(userUid);
});

async function initConfig(userUid) {
  const empresaId = localStorage.getItem('empresaId');
  if (empresaId) {
    try {
      const snap = await db.collection('empresas').doc(empresaId).get();
      if (snap.exists) {
        const d = snap.data();
        const nomeEl = document.getElementById('empNome');
        const cnpjEl = document.getElementById('empCnpj');
        const logoEl = document.getElementById('empLogo');
        if (nomeEl) nomeEl.value = d.nome || d.razaoSocial || '';
        if (cnpjEl) cnpjEl.value = d.cnpj || '';
        if (logoEl) logoEl.value = d.logo || '';
      }
    } catch (e) {
      console.error('Erro ao carregar dados da empresa:', e);
    }
  }

  document.getElementById('formEmpresa')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = document.getElementById('empNome')?.value.trim() || '';
    const cnpj = document.getElementById('empCnpj')?.value.trim() || '';
    const logo = document.getElementById('empLogo')?.value.trim() || '';

    const data = {
      nome,
      razaoSocial: nome,
      cnpj,
      logo,
      atualizadoEm: new Date().toISOString()
    };

    try {
      const currentEmpresaId = localStorage.getItem('empresaId');
      if (currentEmpresaId) {
        await db.collection('empresas').doc(currentEmpresaId).set(data, { merge: true });
        await registrarAuditoria('config_empresa_editar', { empresaId: currentEmpresaId, nome });
      } else {
        const ref = await db.collection('empresas').add({ ...data, criadoEm: new Date().toISOString(), uid: userUid });
        localStorage.setItem('empresaId', ref.id);
        await registrarAuditoria('config_empresa_criar', { empresaId: ref.id, nome });
      }
      if (nome) localStorage.setItem('empresaNome', nome);
      window.LevFinApp?.notify('Configurações salvas com sucesso.', 'success');
    } catch (err) {
      alert('Erro ao salvar configurações: ' + err.message);
    }
  });

  try {
    const rows = await fetchCollectionScoped('usuarios');
    const body = document.getElementById('usuariosBody');
    if (body) {
      body.innerHTML = rows.length
        ? rows.map(x => `
            <tr>
              <td>${escapeHtml(x.nome || '—')}</td>
              <td>${escapeHtml(x.email || '—')}</td>
              <td>${escapeHtml(x.role || x.perfil || '—')}</td>
            </tr>
          `).join('')
        : '<tr><td colspan="3" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum usuário encontrado</td></tr>';
    }
  } catch (err) {
    console.error('Erro ao carregar usuários:', err);
  }
}