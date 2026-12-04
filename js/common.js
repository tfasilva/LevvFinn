// LevvFinn - Common.js (funções compartilhadas por todas as páginas)
import {
  auth, db, isRootUser, requireAuthGuard, clearSessionAndSignOut,
  ensureFirebaseReady, syncUserSessionContext
} from './auth.js';
import {
  escapeHtml, uid, parseCurrencyBR, formatCurrency, formatDate,
  toISODate, getStatusClass, registrarAuditoria, attachFieldValidators
} from './utils.js';

export {
  auth, db, isRootUser, requireAuthGuard, clearSessionAndSignOut,
  escapeHtml, uid, parseCurrencyBR, formatCurrency, formatDate,
  toISODate, getStatusClass, registrarAuditoria, attachFieldValidators
};

export function notify(message, type = 'info', duration = 4000) {
  if (window.LevFinApp?.notify) {
    window.LevFinApp.notify(message, type, duration);
    return;
  }
  alert(message);
}

export function renderTable({ tbody, data, columns, rowRenderer, emptyMsg = 'Nenhum registro encontrado.' }) {
  if (!tbody) return;
  if (!data || !data.length) {
    tbody.innerHTML = `<tr><td colspan="${columns ? columns.length : 1}" style="text-align:center;padding:20px;color:var(--text-muted);">${emptyMsg}</td></tr>`;
    return;
  }
  if (typeof rowRenderer === 'function') {
    tbody.innerHTML = data.map(rowRenderer).join('');
  } else if (columns) {
    tbody.innerHTML = data.map(item => {
      const cells = columns.map(col => {
        let value = item[col.key || col];
        if (typeof col.format === 'function') value = col.format(value, item);
        return `<td>${escapeHtml(String(value ?? '—'))}</td>`;
      }).join('');
      return `<tr>${cells}</tr>`;
    }).join('');
  }
}

export function setCurrency(elId, value) {
  const el = document.getElementById(elId);
  if (el) el.textContent = formatCurrency(value);
}

export function setDate(elId, value) {
  const el = document.getElementById(elId);
  if (el) el.textContent = formatDate(value);
}

export function hasPermission(modulo, acao = 'ler') {
  if (isRootUser()) return true;
  const role = String(localStorage.getItem('userRole') || '').toLowerCase();
  if (role === 'admin' || role === 'administrador') return true;
  try {
    const perms = JSON.parse(localStorage.getItem('userPermissoes') || '{}');
    return Boolean(perms?.[modulo]?.[acao]);
  } catch (_) { return false; }
}

export async function updateUserProfile() {
  const uid = localStorage.getItem('userUid');
  const nome = localStorage.getItem('userNome') || 'Usuário';
  const role = localStorage.getItem('userRole') || 'colaborador';
  const roleLabels = { root: 'Root', admin: 'Administrador', funcionario: 'Colaborador', colaborador: 'Colaborador' };

  document.querySelectorAll('[data-user-profile="nome"]').forEach(el => el.textContent = nome);
  document.querySelectorAll('[data-user-profile="role"]').forEach(el => {
    el.textContent = roleLabels[role] || role;
  });
}

export async function logout() {
  await clearSessionAndSignOut();
  window.location.href = 'index.html';
}

export async function initPage(options = {}) {
  const { requireLogin = true, loginPage = 'index.html' } = options;
  if (requireLogin) {
    const ready = await ensureFirebaseReady();
    if (!ready || !auth?.currentUser) {
      await clearSessionAndSignOut();
      if (!window.location.pathname.endsWith(loginPage)) {
        window.location.href = loginPage;
      }
      return false;
    }
    try {
      await syncUserSessionContext(auth.currentUser);
    } catch (err) {
      console.warn('Sessão inválida:', err);
      if (!window.location.pathname.endsWith(loginPage)) window.location.href = loginPage;
      return false;
    }
  }
  await updateUserProfile();
  if (!/(^|\/)index\.html$/i.test(location.pathname.split('/').pop() || 'index.html')) {
    if (!document.getElementById('btnLogoutCommon')) {
      const btn = document.createElement('button');
      btn.id = 'btnLogoutCommon';
      btn.textContent = 'Sair';
      btn.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:9999;padding:9px 16px;border-radius:10px;border:none;background:#dc2626;color:#fff;cursor:pointer;font-weight:600;box-shadow:0 4px 12px rgba(220,38,38,0.35);';
      btn.addEventListener('click', logout);
      document.body.appendChild(btn);
    }
  }
  return true;
}
