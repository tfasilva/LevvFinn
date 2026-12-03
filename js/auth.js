// LevvFinn - Autenticação Firebase
// O Firebase SDK (compat) já está carregado no HTML (index.html)
// Este módulo usa o firebase global já disponível

// === INICIALIZAÇÃO DO FIREBASE ===
// Chaves públicas (seguras para exposição no navegador).
// Substitua pelos valores reais do seu projeto Firebase.
const firebaseConfig = {
    apiKey: "AIzaSyCl9W5kt1t3avtpGwgCswpv2WahLF_MoZo",
    authDomain: "levfin-gf.firebaseapp.com",
    projectId: "levfin-gf",
    storageBucket: "levfin-gf.firebasestorage.app",
    messagingSenderId: "1000010661232",
    appId: "1:1000010661232:web:d4e16fa096d4883a0863b5",
    measurementId: "G-4ZH2SZSJPN"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

export const auth = firebase.auth();
export const db = firebase.firestore();

import { passwordStrength, validateEmail } from './utils.js';

// === FUNÇÕES DE AUTENTICAÇÃO ===

// Função de login - usa firebase global
async function handleLogin(e) {
    e.preventDefault();
    
    const email = document.getElementById('email').value.trim();
    const senha = document.getElementById('senha').value;
    
    if (!email || !senha) {
        showError('Por favor, preencha todos os campos');
        return;
    }
    
    try {
        // Usa firebase.global que já está disponível
        const userCredential = await firebase.auth().signInWithEmailAndPassword(email, senha);
        const user = userCredential.user;
        
        // Armazenar informações do usuário
        localStorage.setItem('userUid', user.uid);
        localStorage.setItem('userEmail', user.email);
        
        // Verificar primeiro acesso e redirecionar
        verificarPrimeiroAcesso();
        
    } catch (error) {
        let errorMessage = 'Erro ao fazer login';
        
        switch (error.code) {
            case 'auth/wrong-password':
                errorMessage = 'Senha incorreta';
                break;
            case 'auth/user-not-found':
                errorMessage = 'Usuário não encontrado';
                break;
            case 'auth/invalid-email':
                errorMessage = 'E-mail inválido';
                break;
            case 'auth/too-many-requests':
                errorMessage = 'Muitas tentativas. Tente novamente mais tarde';
                break;
            default:
                errorMessage = error.message;
        }
        
        showError(errorMessage);
    }
}

/** Mostra mensagem de erro no formulário */
function showError(message) {
    // Remover erro anterior
    clearError();
    
    // Criar elemento de erro
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.innerHTML = `<span>⚠️</span>${message}`;
    
    const form = document.getElementById('loginForm');
    if (form) {
        form.insertBefore(errorDiv, form.firstChild);
    }
}

/** Limpa mensagem de erro */
function clearError() {
    const existingError = document.querySelector('.error-message');
    if (existingError) {
        existingError.remove();
    }
}

/** Exibe erro global */
export function displayError(message) {
    alert('LevvFinn: ' + message);
}

// === SISTEMA DE PRIMEIRO ACESSO DO ROOT ===

const emailRoot = 'tfasilva92@gmail.com';

function isRoot() {
    return localStorage.getItem('userEmail') === emailRoot;
}

async function verificarPrimeiroAcesso() {
    const user = firebase.auth().currentUser;

    if (!isRoot()) {
        esconderTelaPrimeiroAcesso();
        window.location.href = 'dashboard.html';
        return;
    }

    // Garante que o registro do root exista na coleção "usuarios"
    const db = firebase.firestore();
    const rootDoc = await db.collection('usuarios').doc(user.uid).get();

    if (!rootDoc.exists) {
        await db.collection('usuarios').doc(user.uid).set({
            uid: user.uid,
            nome: 'Root',
            email: user.email,
            role: 'root',
            empresaId: null,
            ativo: true,
            criadoEm: new Date().toISOString()
        });
    }

    // Verificar Firestore se já existe cadastro (setup inicial)
    const snapshot = await db.collection('controle').limit(1).get();

    if (snapshot.empty) {
        // Ninguém cadastrado ainda - mostrar tela de primeiro acesso
        mostrarTelaPrimeiroAcesso();
    } else {
        // Já tem cadastro - ir ao dashboard
        esconderTelaPrimeiroAcesso();
        window.location.href = 'dashboard.html';
    }
}

function mostrarTelaPrimeiroAcesso() {
    document.getElementById('telaPrimeiroAcesso').style.display = 'block';
}

function esconderTelaPrimeiroAcesso() {
    document.getElementById('telaPrimeiroAcesso').style.display = 'none';
}

document.getElementById('formPrimeiroAcesso')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const nomeEmpresa = document.getElementById('nomeEmpresa').value.trim();
    const emailAdmin = document.getElementById('emailAdmin').value.trim();
    const senhaAdmin = document.getElementById('senhaAdmin').value;
    const user = firebase.auth().currentUser;

    if (!user) {
        showToast('Sessão expirada. Faça login novamente.', 'error');
        return;
    }

    if (!validateEmail(emailAdmin)) {
        showToast('E-mail do administrador inválido.', 'error');
        return;
    }

    if (senhaAdmin.length < 6) {
        showToast('A senha deve ter pelo menos 6 caracteres.', 'error');
        return;
    }

    const db = firebase.firestore();

    try {
        // Cria a empresa
        const empresaRef = await db.collection('empresas').add({
            nome: nomeEmpresa,
            adminEmail: emailAdmin,
            criadoPor: user.uid,
            criadoEm: new Date().toISOString()
        });

        // Atualiza o registro do root com o id da empresa
        await db.collection('usuarios').doc(user.uid).set({
            empresaId: empresaRef.id
        }, { merge: true });

        // Marca o setup como concluído
        await db.collection('controle').doc('setup').set({
            tipo: 'setup_root',
            nomeEmpresa: nomeEmpresa,
            adminEmail: emailAdmin,
            empresaId: empresaRef.id,
            data: new Date().toISOString()
        });

        // Dados locais
        localStorage.setItem('empresaNome', nomeEmpresa);
        localStorage.setItem('adminEmail', emailAdmin);
        localStorage.setItem('empresaId', empresaRef.id);

        esconderTelaPrimeiroAcesso();
        showToast('✅ Empresa cadastrada! O administrador precisa ser criado pelo backend.', 'success');
        setTimeout(() => window.location.href = 'dashboard.html', 2500);
    } catch (err) {
        console.error(err);
        showToast('Erro ao cadastrar empresa: ' + err.message, 'error');
    }
});

function cancelarPrimeiroAcesso() {
    if (confirm('Tem certeza que deseja pular o cadastro inicial? O sistema pode não funcionar corretamente sem o setup inicial.')) {
        esconderTelaPrimeiroAcesso();
        window.location.href = 'dashboard.html';
    }
}

// === EVENTOS ===
document.getElementById('loginForm')?.addEventListener('submit', handleLogin);

// Mostrar/ocultar senha
document.getElementById('toggleSenha')?.addEventListener('click', function () {
    const senhaInput = document.getElementById('senha');
    const eyeOpen = this.querySelector('.eye-open');
    const eyeClosed = this.querySelector('.eye-closed');
    const mostrar = senhaInput.type === 'password';

    senhaInput.type = mostrar ? 'text' : 'password';
    eyeOpen.style.display = mostrar ? 'none' : '';
    eyeClosed.style.display = mostrar ? '' : 'none';
    this.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
});

// Toggle senha do admin (primeiro acesso)
document.getElementById('toggleSenhaAdmin')?.addEventListener('click', function () {
    const input = document.getElementById('senhaAdmin');
    const eyeOpen = this.querySelector('.eye-open');
    const eyeClosed = this.querySelector('.eye-closed');
    const mostrar = input.type === 'password';
    input.type = mostrar ? 'text' : 'password';
    eyeOpen.style.display = mostrar ? 'none' : '';
    eyeClosed.style.display = mostrar ? '' : 'none';
});

// Medidor de força de senha
document.getElementById('senhaAdmin')?.addEventListener('input', function () {
    const { score, label, color } = passwordStrength(this.value);
    const bar = document.getElementById('strengthBar');
    const lbl = document.getElementById('strengthLabel');
    if (bar) {
        bar.style.width = (score * 20) + '%';
        bar.style.background = color;
    }
    if (lbl) {
        lbl.textContent = this.value ? label : '';
        lbl.style.color = color;
    }
});

function showToast(message, type = 'error') {
    const msgDiv = document.createElement('div');
    msgDiv.style = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${type === 'success' ? 'var(--secondary-color)' : 'var(--error-color)'};
        color: white;
        padding: 15px;
        border-radius: 8px;
        z-index: 9999;
        box-shadow: 0 4px 10px rgba(0,0,0,0.3);
    `;
    msgDiv.textContent = message;
    document.body.insertBefore(msgDiv, document.body.firstChild);
    setTimeout(() => msgDiv.remove(), 5000);
}