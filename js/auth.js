// LevvFinn - Autenticação Firebase
// Configuração usando apenas chaves públicas (visíveis no navegador)

// Firebase Configuration - Chaves públicas apenas (fornecido pelo usuário)
const firebaseConfig = {
    apiKey: "AIzaSyCl9W5kt1t3avtpGwgCswpv2WahLF_MoZo",
    authDomain: "levfin-gf.firebaseapp.com",
    projectId: "levfin-gf",
    storageBucket: "levfin-gf.firebasestorage.app",
    messagingSenderId: "1000010661232",
    appId: "1:1000010661232:web:d4e16fa096d4883a0863b5",
    measurementId: "G-4ZH2SZSJPN"
};

// Inicializar Firebase
let app;
let auth;
let db;

document.addEventListener('DOMContentLoaded', () => {
    // Verificar se as chaves Firebase são válidas
    if (firebaseConfig.apiKey === "SUA_API_KEY_PUBLICA_AQUI") {
        showError('Por favor, configure suas chaves Firebase no arquivo js/auth.js');
        return;
    }
    
    // Inicializar Firebase
    try {
        app = firebase.initializeApp(firebaseConfig);
        auth = firebase.auth();
        db = firebase.firestore();
        
        initAuthEvents();
    } catch (error) {
        console.error('Erro ao inicializar Firebase:', error);
        showError('Erro ao conectar com o Firebase. Verifique as chaves públicas.');
    }
});

/**
 * Inicializa eventos de autenticação
 */
function initAuthEvents() {
    const loginForm = document.getElementById('loginForm');
    
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
    
    // Limpar mensagens de erro ao digitar
    const inputs = loginForm ? loginForm.querySelectorAll('input') : [];
    inputs.forEach(input => {
        input.addEventListener('input', clearError);
    });
}

/**
 * Manipula o login do usuário
 * @param {Event} e - Evento de submit
 */
async function handleLogin(e) {
    e.preventDefault();
    
    const email = document.getElementById('email').value.trim();
    const senha = document.getElementById('senha').value;
    
    if (!email || !senha) {
        showError('Por favor, preencha todos os campos');
        return;
    }
    
    try {
        const userCredential = await auth.signInWithEmailAndPassword(email, senha);
        const user = userCredential.user;
        
        // Armazenar informações do usuário
        localStorage.setItem('userUid', user.uid);
        localStorage.setItem('userEmail', user.email);
        
        // Redirecionar para o dashboard
        window.location.href = 'dashboard.html';
        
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

/**
 * Mostra mensagem de erro no formulário
 * @param {string} message - Mensagem de erro
 */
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

/**
 * Limpa mensagem de erro
 */
function clearError() {
    const existingError = document.querySelector('.error-message');
    if (existingError) {
        existingError.remove();
    }
}

/**
 * Exibe erro global (para uso fora do formulário de login)
 * @param {string} message - Mensagem de erro
 */
export function displayError(message) {
    alert('LevvFinn: ' + message);
}