// LevvFinn - Configurações
import { auth, db } from './auth.js';
import { escapeHtml } from './utils.js';

document.addEventListener('DOMContentLoaded', () => {
    const userUid = localStorage.getItem('userUid');
    if (!userUid) { window.location.href = 'index.html'; return; }
    init(userUid);
});

async function init(userUid) {
    const empresaId = localStorage.getItem('empresaId');
    if (empresaId) {
        try {
            const snap = await db.collection('empresas').doc(empresaId).get();
            if (snap.exists) {
                const d = snap.data();
                document.getElementById('empNome').value = d.nome || '';
                document.getElementById('empCnpj').value = d.cnpj || '';
                document.getElementById('empLogo').value = d.logo || '';
            }
        } catch (e) { console.error(e); }
    }
    document.getElementById('formEmpresa')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = {
            nome: document.getElementById('empNome').value.trim(),
            cnpj: document.getElementById('empCnpj').value.trim(),
            logo: document.getElementById('empLogo').value.trim(),
            atualizadoEm: new Date().toISOString()
        };
        try {
            if (empresaId) {
                await db.collection('empresas').doc(empresaId).set(data, { merge: true });
            } else {
                const ref = await db.collection('empresas').add({ ...data, criadoEm: new Date().toISOString() });
                localStorage.setItem('empresaId', ref.id);
                localStorage.setItem('empresaNome', data.nome);
            }
            alert('Configurações salvas.');
        } catch (e) { alert('Erro: ' + e.message); }
    });

    try {
        const snap = await db.collection('usuarios').get();
        const body = document.getElementById('usuariosBody');
        if (body) {
            body.innerHTML = snap.docs.map(d => {
                const x = d.data();
                return `<tr><td>${escapeHtml(x.nome || '—')}</td><td>${escapeHtml(x.email || '—')}</td><td>${escapeHtml(x.role || '—')}</td></tr>`;
            }).join('') || '<tr><td colspan="3" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum usuário</td></tr>';
        }
    } catch (e) { console.error(e); }
}