// LevvFinn - Autenticação Firebase
// O Firebase SDK (compat) já está carregado no HTML (index.html)
// Este módulo usa o firebase global já disponível

// === INICIALIZAÇÃO DO FIREBASE ===
// Chaves públicas (seguras para exposição no navegador).
// Substitua pelos valores reais do seu projeto Firebase.
const firebaseConfig = {
    apiKey: "SUA_API_KEY_PUBLICA_AQUI",
    authDomain: "seu-projeto-id.firebaseapp.com",
    projectId: "seu-projeto-id",
    storageBucket: "seu-projeto-id.appspot.com",
    messagingSenderId: "SEU_SENDER_ID_AQUI",
    appId: "SEU_APP_ID_AQUI"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

export const auth = firebase.auth();
export const db = firebase.firestore();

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
        const firstInput = form.querySelector('input');
        if (firstInput) {
            form.insertBefore(errorDiv, firstInput);
        }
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
    if (!isRoot()) {
        esconderTelaPrimeiroAcesso();
        window.location.href = 'dashboard.html';
        return;
    }
    
    // Verificar Firestore se já existe cadastro
    const db = firebase.firestore();
    const snapshot = await db.collection('controle').limit(1).get();
    
    if (snapshot.empty) {
        // Ninguém cadastrado ainda - mostrar tela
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
    
    const nomeEmpresa = document.getElementById('nomeEmpresa').value;
    const emailAdmin = document.getElementById('emailAdmin').value;
    const senhaAdmin = document.getElementById('senhaAdmin').value;
    
    // Salvar no Firestore para marcar que setup foi feito
    const db = firebase.firestore();
    await db.collection('controle').add({
        tipo: 'setup_root',
        nomeEmpresa: nomeEmpresa,
        emailAdmin: emailAdmin,
        data: new Date().toISOString()
    });
    
    // Armazenar dados do admin localStorage
    localStorage.setItem('empresaNome', nomeEmpresa);
    localStorage.setItem('adminEmail', emailAdmin);
    
    esconderTelaPrimeiroAcesso();
    showToast('✅ Empresa cadastrada! Faça o login para continuar.', 'success');
    setTimeout(() => window.location.href = 'index.html', 2000);
});

function cancelarPrimeiroAcesso() {
    if (confirm('Tem certeza que deseja pular o cadastro inicial? O sistema pode não funcionar corretamente sem o setup inicial.')) {
        esconderTelaPrimeiroAcesso();
        window.location.href = 'dashboard.html';
    }
}

// === EVENTOS ===
document.getElementById('loginForm')?.addEventListener('submit', handleLogin);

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