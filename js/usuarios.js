// LevvFinn - Usuários (admin/root cria acessos via backend PHP)
import { auth, db } from './auth.js';
import { passwordStrength, escapeHtml } from './utils.js';

let meuRole = null;

document.addEventListener('DOMContentLoaded', async () => {
    const userUid = localStorage.getItem('userUid');
    if (!userUid) { window.location.href = 'index.html'; return; }

    try {
        const snap = await db.collection('usuarios').doc(userUid).get();
        meuRole = snap.data()?.role || null;
    } catch (e) { meuRole = null; }

    if (!['root', 'admin'].includes(meuRole)) {
        alert('Acesso restrito a administradores.');
        window.location.href = 'dashboard.html';
        return;
    }

    // Ajusta cargos permitidos
    const roleSel = document.getElementById('uRole');
    if (meuRole === 'root') {
        roleSel.innerHTML = '<option value="funcionario">Funcionário</option><option value="admin">Administrador</option>';
    }

    initEventListeners();
    loadUsuarios();
});

function initEventListeners() {
    document.getElementById('btnNovo')?.addEventListener('click', abrirModal);
    document.getElementById('modalClose')?.addEventListener('click', fecharModal);
    document.getElementById('btnCancelar')?.addEventListener('click', fecharModal);
    document.getElementById('formUsuario')?.addEventListener('submit', salvarUsuario);

    document.getElementById('toggleSenha')?.addEventListener('click', function () {
        const input = document.getElementById('uSenha');
        const open = this.querySelector('.eye-open');
        const closed = this.querySelector('.eye-closed');
        const mostrar = input.type === 'password';
        input.type = mostrar ? 'text' : 'password';
        open.style.display = mostrar ? 'none' : '';
        closed.style.display = mostrar ? '' : 'none';
    });

    document.getElementById('uSenha')?.addEventListener('input', function () {
        const { score, label, color } = passwordStrength(this.value);
        const bar = document.getElementById('strengthBar');
        const lbl = document.getElementById('strengthLabel');
        if (bar) { bar.style.width = (score * 20) + '%'; bar.style.background = color; }
        if (lbl) { lbl.textContent = this.value ? label : ''; lbl.style.color = color; }
    });
}

async function loadUsuarios() {
    const body = document.getElementById('usuariosBody');
    try {
        const snap = await db.collection('usuarios').get();
        if (snap.empty) { body.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--text-medium);">Nenhum usuário</td></tr>'; return; }
        const cores = { root: 'status-debito', admin: 'status-previsao', funcionario: 'status-pago' };
        body.innerHTML = snap.docs.map(d => {
            const u = d.data();
            return `<tr>
                <td>${escapeHtml(u.nome) || '—'}</td>
                <td>${escapeHtml(u.email) || '—'}</td>
                <td><span class="status-badge ${cores[u.role] || 'status-baixado'}">${escapeHtml(u.role) || '—'}</span></td>
                <td>${u.ativo === false ? 'Inativo' : 'Ativo'}</td>
            </tr>`;
        }).join('');
    } catch (e) {
        body.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--error-color);">Erro ao carregar</td></tr>';
    }
}

function abrirModal() {
    document.getElementById('formUsuario').reset();
    document.getElementById('modalUsuario').style.display = 'flex';
}
function fecharModal() { document.getElementById('modalUsuario').style.display = 'none'; }

async function salvarUsuario(e) {
    e.preventDefault();
    const nome = document.getElementById('uNome').value.trim();
    const email = document.getElementById('uEmail').value.trim();
    const senha = document.getElementById('uSenha').value;
    const role = document.getElementById('uRole').value;

    if (senha.length < 6) { alert('Senha deve ter ao menos 6 caracteres.'); return; }

    try {
        const idToken = await firebase.auth().currentUser.getIdToken();
        const resp = await fetch('php/criar-usuario.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + idToken },
            body: JSON.stringify({ nome, email, senha, role })
        });
        const data = await resp.json();
        if (!data.success) { alert('Erro: ' + (data.error || 'Falha ao criar')); return; }
        fecharModal();
        await loadUsuarios();
        alert('Usuário criado: ' + email);
    } catch (err) {
        alert('Erro: ' + err.message + ' (verifique se o backend PHP e o service account estão configurados)');
    }
}