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

export let auth = _instances.auth;
export let db = _instances.db;

// Reexporta as instâncias após carregamento tardio do SDK
export function refreshFirebaseInstances() {
  try {
    const inst = getFirebaseAuthAndDb();
    _instances = inst;
    auth = inst.auth;
    db = inst.db;
    return true;
  } catch (_) {
    return false;
  }
}

// Garante SDK e autenticação antes de qualquer consulta (usado pelos módulos)
export async function ensureFirebaseReady() {
  // Timeout geral: nunca deixa a chamada pendente para sempre
  return Promise.race([
    (async () => {
      if (!auth || !db) {
        const sdkOk = await ensureFirebaseSDK();
        if (sdkOk) refreshFirebaseInstances();
      }
      if (!auth || !db) return false;

      // Se já está autenticado, ok
      if (auth.currentUser) return true;

      // Tenta restaurar a sessão do Firebase (persistência padrão)
      const restaurado = await new Promise((resolve) => {
        const unsub = auth.onAuthStateChanged((u) => { unsub(); resolve(u); });
        setTimeout(() => { unsub(); resolve(null); }, 6000);
      });
      if (restaurado) return true;

      // Fallback: reautentica silenciosamente com credenciais da sessionStorage
      try {
        const cred = sessionStorage.getItem('levfin_cred');
        if (cred) {
          const { email, senha } = JSON.parse(atob(cred));
          await auth.signInWithEmailAndPassword(email, senha);
          return true;
        }
      } catch (_) {
        sessionStorage.removeItem('levfin_cred');
      }
      return false;
    })(),
    new Promise((resolve) => setTimeout(() => resolve(false), 15000))
  ]);
}

// Salva credenciais (base64) para restauração de sessão entre páginas
export function salvarCredenciaisSessao(email, senha) {
  try {
    sessionStorage.setItem('levfin_cred', btoa(JSON.stringify({ email, senha })));
  } catch (_) {}
}

export function limparCredenciaisSessao() {
  try { sessionStorage.removeItem('levfin_cred'); } catch (_) {}
}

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
  limparCredenciaisSessao();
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

/* ============================================================
   Fluxo de Login e Primeiro Acesso (client-side)
   ============================================================ */

function showError(msg) {
  const box = document.getElementById('loginError');
  if (box) {
    box.textContent = msg;
    box.style.display = 'block';
  } else {
    alert(msg);
  }
}

function clearError() {
  const box = document.getElementById('loginError');
  if (box) {
    box.style.display = 'none';
    box.textContent = '';
  }
}

function translateAuthError(code) {
  const map = {
    'auth/invalid-email': 'E-mail inválido.',
    'auth/user-disabled': 'Usuário desativado. Contate o administrador.',
    'auth/user-not-found': 'Usuário não encontrado. Verifique o e-mail.',
    'auth/wrong-password': 'Senha incorreta.',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
    'auth/email-already-in-use': 'Este e-mail já está cadastrado.',
    'auth/weak-password': 'A senha deve ter ao menos 6 caracteres.',
    'auth/network-request-failed': 'Falha de conexão. Verifique sua internet.'
  };
  return map[code] || 'Erro ao autenticar. Tente novamente.';
}

// Verifica se o sistema ainda não foi configurado (primeiro acesso)
async function checkFirstAccess() {
  if (!db) return;
  try {
    const snap = await db.collection('controle').doc('setup').get();
    const semEmpresa = !snap.exists || snap.data().configurado !== true;
    const tela = document.getElementById('telaPrimeiroAcesso');
    if (tela && semEmpresa && !auth?.currentUser) {
      tela.style.display = 'block';
    }
  } catch (_) {
    // Sem permissão de leitura (ex.: rules restritas) — mantém tela oculta
  }
}

// Marca o setup como concluído
async function markSetupDone(empresaId) {
  try {
    await db.collection('controle').doc('setup').set({
      configurado: true,
      empresaId: empresaId || null,
      dataSetup: new Date().toISOString()
    }, { merge: true });
  } catch (err) {
    console.warn('Não foi possível marcar o setup como concluído:', err);
  }
}

// Barra de força da senha
function updateStrength(value) {
  const bar = document.getElementById('strengthBar');
  const label = document.getElementById('strengthLabel');
  if (!bar) return;
  let score = 0;
  if (value.length >= 6) score++;
  if (value.length >= 10) score++;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score++;
  if (/\d/.test(value)) score++;
  if (/[^A-Za-z0-9]/.test(value)) score++;
  const colors = ['#dc2626', '#f97316', '#d97706', '#059669', '#047857'];
  const labels = ['Muito fraca', 'Fraca', 'Razoável', 'Forte', 'Muito forte'];
  bar.style.width = (score * 20) + '%';
  bar.style.background = colors[Math.max(0, score - 1)];
  if (label) label.textContent = value ? labels[Math.max(0, score - 1)] : '';
}

// Carrega o SDK compat sob demanda (torna o login resiliente a bloqueios de script-tag)
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Falha ao carregar ' + src));
    document.head.appendChild(s);
  });
}

async function ensureFirebaseSDK() {
  if (typeof firebase !== 'undefined' && firebase.auth && firebase.firestore) return true;
  const base = 'https://www.gstatic.com/firebasejs/9.6.0/';
  // Estratégia 1: fetch + eval (mais confiável — contorna bloqueios de script-tag)
  try {
    for (const name of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) {
      const t = await (await fetch(base + name)).text();
      (0, eval)(t);
    }
    if (typeof firebase !== 'undefined') return true;
  } catch (err) {
    console.warn('fetch+eval do SDK falhou:', err);
  }
  // Estratégia 2: script tags tradicionais
  try {
    await loadScript(base + 'firebase-app-compat.js');
    await loadScript(base + 'firebase-auth-compat.js');
    await loadScript(base + 'firebase-firestore-compat.js');
    return typeof firebase !== 'undefined';
  } catch (err) {
    console.error('Não foi possível carregar o SDK do Firebase:', err);
    return false;
  }
}

export async function initAuthPage() {
  // Sempre anexa os handlers, mesmo se o SDK demorar
  let sdkOk = auth && db;
  if (!sdkOk) {
    sdkOk = await ensureFirebaseSDK();
    if (sdkOk) {
      sdkOk = refreshFirebaseInstances();
    }
  }
  if (!sdkOk) {
    showError('Falha ao inicializar o Firebase. Verifique sua conexão e recarregue a página.');
    // Ainda assim anexa handlers para não perder o evento
  }

  if (sdkOk && auth) {
    // Se já está logado, vai direto para o dashboard
    auth.onAuthStateChanged(async (user) => {
    if (user && !document.getElementById('telaPrimeiroAcesso')?.offsetParent) {
      await syncUserSessionContext(user);
      window.location.href = 'dashboard.html';
    }
    });
  }

  await checkFirstAccess();

  // ===== Login =====
  document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();
    const email = (document.getElementById('email')?.value || '').trim().toLowerCase();
    const senha = document.getElementById('senha')?.value || '';

    if (!email || !senha) {
      showError('Informe e-mail e senha.');
      return;
    }

    const btn = e.target.querySelector('button[type="submit"]');
    const btnOriginal = btn?.textContent;
    if (btn) { btn.disabled = true; btn.textContent = 'Entrando...'; }

    if (!sdkOk || !auth) {
      // Última tentativa: carrega o SDK agora
      sdkOk = await ensureFirebaseSDK() && refreshFirebaseInstances();
    }
    if (!sdkOk || !auth) {
      showError('Firebase indisponível. Verifique sua conexão e recarregue a página.');
      if (btn) { btn.disabled = false; btn.textContent = btnOriginal; }
      return;
    }
    try {
      const cred = await auth.signInWithEmailAndPassword(email, senha);
      salvarCredenciaisSessao(email, senha);
      await syncUserSessionContext(cred.user);
      window.location.href = 'dashboard.html';
    } catch (err) {
      console.error('Erro no login:', err);
      showError(translateAuthError(err.code || ''));
      if (btn) { btn.disabled = false; btn.textContent = btnOriginal; }
    }
  });

  // ===== Primeiro acesso (root) =====
  document.getElementById('formPrimeiroAcesso')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const nomeEmpresa = (document.getElementById('nomeEmpresa')?.value || '').trim();
    const emailAdmin = (document.getElementById('emailAdmin')?.value || '').trim().toLowerCase();
    const senhaAdmin = document.getElementById('senhaAdmin')?.value || '';
    const btn = e.target.querySelector('button[type="submit"]');
    const btnOriginal = btn?.textContent;

    if (!nomeEmpresa || nomeEmpresa.length < 2) {
      showError('Informe o nome da empresa.');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailAdmin)) {
      showError('Informe um e-mail válido.');
      return;
    }
    if (senhaAdmin.length < 6) {
      showError('A senha deve ter ao menos 6 caracteres.');
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = 'Criando conta...'; }

    if (!sdkOk || !db) {
      sdkOk = await ensureFirebaseSDK() && refreshFirebaseInstances();
    }
    if (!sdkOk || !db) {
      showError('Firebase indisponível. Verifique sua conexão e recarregue a página.');
      if (btn) { btn.disabled = false; btn.textContent = btnOriginal; }
      return;
    }

    try {
      // 1) Cria o usuário no Firebase Auth
      const cred = await auth.createUserWithEmailAndPassword(emailAdmin, senhaAdmin);
      const uid = cred.user.uid;

      // 2) Atualiza o nome no perfil
      try { await cred.user.updateProfile({ displayName: nomeEmpresa + ' - Admin' }); } catch (_) {}

      // 3) Cria a empresa no Firestore
      let empresaRef;
      try {
        empresaRef = await db.collection('empresas').add({
          nome: nomeEmpresa,
          razaoSocial: nomeEmpresa,
          adminEmail: emailAdmin,
          criadoEm: new Date().toISOString()
        });
      } catch (empresaErr) {
        console.error('Falha ao criar empresa:', empresaErr);
        showError('Conta criada, mas não foi possível registrar a empresa. Verifique as regras do Firestore no Console do Firebase (arquivo firebase/firestore.rules).\n\nDetalhe técnico: ' + (empresaErr.code || empresaErr.message));
        if (btn) { btn.disabled = false; btn.textContent = btnOriginal; }
        return;
      }

      // 4) Grava o documento do usuário com role admin/root
      const isRoot = isRootUser(emailAdmin);
      await db.collection('usuarios').doc(uid).set({
        uid,
        nome: nomeEmpresa + ' - Admin',
        email: emailAdmin,
        role: isRoot ? 'root' : 'admin',
        empresaId: empresaRef.id,
        empresaNome: nomeEmpresa,
        ativo: true,
        criadoEm: new Date().toISOString()
      });

      // 5) Marca setup como concluído
      await markSetupDone(empresaRef.id);

      salvarCredenciaisSessao(emailAdmin, senhaAdmin);
      await syncUserSessionContext(cred.user);
      window.location.href = 'dashboard.html';
    } catch (err) {
      console.error('Erro no primeiro acesso:', err);
      showError(translateAuthError(err.code || ''));
      if (btn) { btn.disabled = false; btn.textContent = btnOriginal; }
    }
  });

  // Botão "Pular" do primeiro acesso
  window.cancelarPrimeiroAcesso = function () {
    if (!confirm('Tem certeza? Sem cadastrar a empresa, o sistema fica sem configuração. Deseja pular mesmo assim?')) return;
    const tela = document.getElementById('telaPrimeiroAcesso');
    if (tela) tela.style.display = 'none';
  };

  // Força da senha no primeiro acesso
  document.getElementById('senhaAdmin')?.addEventListener('input', function () {
    updateStrength(this.value);
  });
}

// Auto-inicializa na página de login
if (typeof document !== 'undefined' && document.getElementById('loginForm')) {
  document.addEventListener('DOMContentLoaded', initAuthPage);
}