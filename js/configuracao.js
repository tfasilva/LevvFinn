// LevvFinn - Configurações
import { auth, db } from './auth.js';

document.addEventListener('DOMContentLoaded', () => {
    const userUid = localStorage.getItem('userUid');
    if (!userUid) { window.location.href = 'index.html'; return; }
    init();
});

function init() {
    // Inicializar configurações
    console.log('Configurações carregadas para usuário:', userUid);
}