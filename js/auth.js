window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCl9W5kt1t3avtpGwgCswpv2WahLF_MoZo",
  authDomain: "levfin-gf.firebaseapp.com",
  projectId: "levfin-gf",
  storageBucket: "levfin-gf.firebasestorage.app",
  messagingSenderId: "1000010661232",
  appId: "1:1000010661232:web:d4e16fa096d4883a0863b5",
  measurementId: "G-4ZH2SZSJPN"
};

// LevvFinn - Autenticação e Controle de Acesso v2 Unificado

const ROOT_EMAILS = ['ppileco@gmail.com', 'tfasilva92@gmail.com'];

export const DEFAULT_PERMISSIONS = {
  dashboard: { ler: true },
  pagar: { ler: true, criar: true, editar: true, excluir: true, baixar: true },
  receber: { ler: true, criar: true, editar: true, excluir: true, baixar: true },
  fluxo: { ler: true, exportar: true },
  contas: { ler: true, criar: true, editar: true, conciliar: true },
  documentos: { ler: true, criar: true, editar: true, excluir: true },
  gestao: { ler: true, criar: true, editar: true, excluir: true },
  relatorios: { ler: true, exportar: true },
  usuarios: { ler: false, criar: false, editar: false, excluir: false },
  configuracao: { ler: true, editar: false }
};

const FULL_PERMISSIONS = {
  dashboard: { ler: true },
  pagar: { ler: true, criar: true, editar: true, excluir: true, baixar: true },
  receber: { ler: true, criar: true, editar: true, excluir: true, baixar: true },
  fluxo: { ler: true, exportar: true },
  contas: { ler: true, criar: true, editar: true, conciliar: true },
  documentos: { ler: true, criar: true, editar: true, excluir: true },
  gestao: { ler: true, criar: true, editar: true, excluir: true },
  relatorios: { ler: true, exportar: true },
  usuarios: { ler: true, criar: true, editar: true, excluir: true },
  configuracao: { ler: true, editar: true }
};

export function normalizePermissions(rawPerms, role = 'colaborador') {
  const r = String(role || 'colaborador').toLowerCase().trim();
  if (r === 'root' || r === 'admin' || r === 'administrador') {
    return JSON.parse(JSON.stringify(FULL_PERMISSIONS));
  }
  const base = JSON.parse(JSON.stringify(DEFAULT_PERMISSIONS));
  if (!rawPerms || typeof rawPerms !== 'object') return base;

  Object.keys(base).forEach(mod => {
    if (rawPerms[mod] && typeof rawPerms[mod] === 'object') {
      Object.keys(base[mod]).forEach(act => {
        if (typeof rawPerms[mod][act] === 'boolean') {
          base[mod][act] = rawPerms[mod][act];
        }
      });
    }
  });
  return base;
}

export function getFirebaseAuthAndDb() {
  if (typeof firebase === 'undefined') {
    throw new Error('SDK do Firebase não carregado na página.');
  }
  if (!firebase.apps.length) {
    if (typeof window.FIREBASE_CONFIG === 'object' && window.FIREBASE_CONFIG) {
      firebase.initializeApp(window.FIREBASE_CONFIG);
    } else {
      throw new Error('Configuração do Firebase ausente. Defina window.FIREBASE_CONFIG antes dos scripts.');
    }
  }
  return { auth: firebase.auth(), db: firebase.firestore() };
}

let _instances = null;
try {
  _instances = getFirebaseAuthAndDb();
} catch (_) {
  _instances = { auth: null, db: null };
}

export const auth = _instances.auth;
export const db = _instances.db;

export function isRootUser(email = null) {
  const target = String(
    email ||
    auth?.currentUser?.email ||
    localStorage.getItem('userEmail') ||
    ''
  ).trim().toLowerCase();
  return ROOT_EMAILS.includes(target);
}

export async function syncUserSessionContext(firebaseUser) {
  if (!firebaseUser || !db) return null;

  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').trim().toLowerCase();
  localStorage.setItem('userUid', uid);
  if (email) localStorage.setItem('userEmail', email);

  let userDoc = null;
  try {
    const snap = await db.collection('usuarios').doc(uid).get();
    if (snap.exists) {
      userDoc = { id: snap.id, ...snap.data() };
    } else if (email) {
      const q = await db.collection('usuarios').where('email', '==', email).limit(1).get();
      if (!q.empty) {
        const d = q.docs[0];
        userDoc = { id: d.id, ...d.data() };
      }
    }
  } catch (err) {
    console.warn('Falha ao consultar perfil do usuário no Firestore:', err);
  }

  if (userDoc && userDoc.ativo === false) {
    await clearSessionAndSignOut();
    throw new Error('Usuário inativo. Contate o administrador.');
  }

  const root = isRootUser(email);
  const role = root
    ? 'root'
    : String(userDoc?.role || userDoc?.perfil || 'admin').toLowerCase().trim();

  let empresaId = userDoc?.empresaId || localStorage.getItem('empresaId') || '';
  let empresaNome = userDoc?.empresaNome || localStorage.getItem('empresaNome') || '';

  if (empresaId && !empresaNome) {
    try {
      const empSnap = await db.collection('empresas').doc(empresaId).get();
      if (empSnap.exists) {
        const empData = empSnap.data();
        empresaNome = empData.nome || empData.razaoSocial || empresaId;
      }
    } catch (_) {}
  }

  const nome = userDoc?.nome || firebaseUser.displayName || email.split('@')[0] || 'Usuário';
  const permissoes = normalizePermissions(userDoc?.permissoes, role);

  localStorage.setItem('userNome', nome);
  localStorage.setItem('userRole', role);
  localStorage.setItem('empresaId', empresaId);
  localStorage.setItem('empresaNome', empresaNome);
  localStorage.setItem('userPermissoes', JSON.stringify(permissoes));

  return { uid, email, nome, role, empresaId, empresaNome, permissoes };
}

export async function clearSessionAndSignOut() {
  ['userUid', 'userEmail', 'userNome', 'userRole', 'empresaId', 'empresaNome', 'userPermissoes'].forEach(k => {
    localStorage.removeItem(k);
  });
  try {
    if (auth?.currentUser) {
      await auth.signOut();
    }
  } catch (_) {}
}

export function requireAuthGuard(loginPage = 'index.html') {
  const uid = localStorage.getItem('userUid');
  if (!uid) {
    if (!window.location.pathname.endsWith(loginPage)) {
      window.location.href = loginPage;
    }
    return false;
  }
  return true;
}

export function hasModulePermission(modulo, acao = 'ler') {
  if (isRootUser()) return true;
  const role = String(localStorage.getItem('userRole') || '').toLowerCase();
  if (role === 'admin' || role === 'administrador') return true;
  try {
    const perms = JSON.parse(localStorage.getItem('userPermissoes') || '{}');
    return Boolean(perms?.[modulo]?.[acao]);
  } catch (_) {
    return false;
  }
}