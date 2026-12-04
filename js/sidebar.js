// LevvFinn - Sidebar compartilhado (injetado em todas as páginas)
// Elimina a necessidade de repetir o sidebar em cada HTML

const NAV_ITEMS = [
  { href: 'dashboard.html', label: 'Dashboard', icon: '<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>' },
  { href: 'contas-pagar.html', label: 'Contas a Pagar', icon: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>' },
  { href: 'contas-receber.html', label: 'Contas a Receber', icon: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>' },
  { href: 'fluxo-caixa.html', label: 'Fluxo de Caixa', icon: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>' },
  { href: 'relatorios.html', label: 'Relatórios', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>' },
  { href: 'documentos.html', label: 'Documentos', icon: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>' },
  { href: 'gestao.html', label: 'Gestão', icon: '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>' },
  { href: 'contas.html', label: 'Contas', icon: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>' },
  { href: 'usuarios.html', label: 'Usuários', icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
  { href: 'root.html', label: 'Painel Root', icon: '<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>' },
  { href: 'auditoria.html', label: 'Auditoria', icon: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>' },
  { href: 'configuracao.html', label: 'Configurações', icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>' }
];

function injectSidebar() {
  // As páginas legadas já trazem sua própria barra lateral. Não a duplique.
  if (document.querySelector('.app-container > .sidebar')) return;

  const sidebarContainer = document.createElement('aside');
  sidebarContainer.className = 'sidebar';
  sidebarContainer.innerHTML = `
    <div class="sidebar-logo">
      <img src="assets/Logo_LevFin.png" alt="LevvFinn" style="max-width:136px;height:auto;border-radius:6px;">
    </div>
    <div class="sidebar-profile" style="margin-top:auto;">
      <div class="sidebar-profile-avatar" data-user-profile="avatar">U</div>
      <div class="sidebar-profile-meta">
        <div class="sidebar-profile-name" data-user-profile="nome">Usuário</div>
        <div class="sidebar-profile-role" data-user-profile="role">Colaborador</div>
      </div>
    </div>
    <nav class="sidebar-nav">
      <ul>
        ${NAV_ITEMS.map(item => `
          <li><a href="${item.href}" class="nav-item" data-nav-item="${item.href}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px;flex-shrink:0;">${item.icon}</svg>
            <span>${item.label}</span>
          </a></li>
        `).join('')}
      </ul>
    </nav>
  `;

  const appContainer = document.querySelector('.app-container');
  if (appContainer) {
    appContainer.insertBefore(sidebarContainer, appContainer.firstChild);
  }

  // Marca item ativo baseado na URL atual
  const currentPage = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  document.querySelectorAll('[data-nav-item]').forEach(link => {
    const href = link.getAttribute('data-nav-item').toLowerCase();
    if (href === currentPage) {
      link.classList.add('active');
    }
  });
}

export { injectSidebar };
