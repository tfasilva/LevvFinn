(() => {
  "use strict";

  const STORAGE_KEYS = {
    pageScale: "levfin-page-scale",
    highContrast: "levfin-high-contrast",
    navGroups: "levfin-nav-groups"
  };

  const SCALE_MIN = 100;
  const SCALE_MAX = 160;
  const SCALE_STEP = 10;

  function safeStorageGet(storage, key) {
    try {
      return storage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(storage, key, value) {
    try {
      storage.setItem(key, value);
      return true;
    } catch (_) {
      return false;
    }
  }

  function announce(message) {
    const statusEl = document.querySelector("[data-accessibility-status]");
    if (statusEl) {
      statusEl.textContent = message;
    }
  }

  function normalizeScale(rawValue) {
    const num = Number(rawValue);
    if (!Number.isFinite(num) || num < SCALE_MIN || num > SCALE_MAX || num % SCALE_STEP !== 0) {
      return SCALE_MIN;
    }
    return num;
  }

  function initAccessibility() {
    let pageScale = normalizeScale(safeStorageGet(sessionStorage, STORAGE_KEYS.pageScale));
    document.documentElement.style.zoom = `${pageScale}%`;

    const accessibilityToggle = document.querySelector("[data-accessibility-toggle]");
    const accessibilityPanel = document.getElementById("accessibility-panel");

    if (accessibilityToggle && accessibilityPanel) {
      accessibilityToggle.addEventListener("click", () => {
        const isOpen = accessibilityToggle.getAttribute("aria-expanded") === "true";
        accessibilityToggle.setAttribute("aria-expanded", String(!isOpen));
        accessibilityPanel.hidden = isOpen;
      });

      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !accessibilityPanel.hidden) {
          accessibilityPanel.hidden = true;
          accessibilityToggle.setAttribute("aria-expanded", "false");
          accessibilityToggle.focus();
        }
      });
    }

    const contrastButton = document.querySelector("[data-accessibility-contrast]");
    if (contrastButton) {
      let highContrast = safeStorageGet(sessionStorage, STORAGE_KEYS.highContrast) === "true";
      document.body.classList.toggle("high-contrast", highContrast);
      contrastButton.setAttribute("aria-pressed", String(highContrast));

      contrastButton.addEventListener("click", () => {
        highContrast = !highContrast;
        document.body.classList.toggle("high-contrast", highContrast);
        contrastButton.setAttribute("aria-pressed", String(highContrast));
        safeStorageSet(sessionStorage, STORAGE_KEYS.highContrast, String(highContrast));
        announce(highContrast ? "Alto contraste ativado." : "Alto contraste desativado.");
      });
    }

    document.querySelectorAll("[data-accessibility-zoom]").forEach((button) => {
      button.addEventListener("click", () => {
        const direction = button.getAttribute("data-accessibility-zoom");
        pageScale += direction === "increase" ? SCALE_STEP : -SCALE_STEP;
        pageScale = Math.max(SCALE_MIN, Math.min(SCALE_MAX, pageScale));
        document.documentElement.style.zoom = `${pageScale}%`;
        safeStorageSet(sessionStorage, STORAGE_KEYS.pageScale, String(pageScale));
        announce(`Ampliação da página: ${pageScale}%.`);
      });
    });

    initVlibras();
  }

  function initVlibras() {
    const vlibrasButton = document.querySelector("[data-vlibras]");
    if (!vlibrasButton) return;

    let vlibrasState = "idle";

    vlibrasButton.addEventListener("click", () => {
      if (vlibrasState === "loading") return;
      if (vlibrasState === "loaded") {
        announce("O VLibras já está ativo. Use o botão do avatar na página.");
        return;
      }

      vlibrasState = "loading";
      vlibrasButton.disabled = true;
      announce("Carregando o VLibras...");

      const script = document.createElement("script");
      script.src = "https://vlibras.gov.br/app/vlibras-plugin.js";
      script.async = true;
      script.onload = () => {
        vlibrasState = "loaded";
        vlibrasButton.disabled = false;
        vlibrasButton.textContent = "VLibras ativo";
        announce("VLibras carregado. Use o botão do avatar na página.");
      };
      script.onerror = () => {
        vlibrasState = "idle";
        vlibrasButton.disabled = false;
        announce("Não foi possível carregar o VLibras. Verifique a conexão e tente novamente.");
      };
      document.head.appendChild(script);
    });
  }

  function initPasswordToggles() {
    document.querySelectorAll("[data-password-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        let input = document.getElementById(button.getAttribute("aria-controls") || "");
        if (!(input instanceof HTMLInputElement)) {
          input = button.parentElement ? button.parentElement.querySelector("input") : null;
        }
        if (!(input instanceof HTMLInputElement)) return;

        const isVisible = input.type === "password";
        const label = isVisible ? "Ocultar senha" : "Mostrar senha";
        input.type = isVisible ? "text" : "password";
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", String(isVisible));
        button.title = label;

        const openEye = button.querySelector("[data-eye-open], .eye-open");
        const closedEye = button.querySelector("[data-eye-closed], .eye-closed");
        if (openEye && closedEye) {
          openEye.style.display = isVisible ? "none" : "";
          closedEye.style.display = isVisible ? "" : "none";
        }
      });
    });
  }

  function initPermissionPresets() {
    document.querySelectorAll("[data-preset-select]").forEach((select) => {
      select.addEventListener("change", () => {
        const opt = select.options[select.selectedIndex];
        const presetJson = opt ? opt.getAttribute("data-preset-map") : "";
        if (!presetJson) return;

        try {
          const map = JSON.parse(presetJson);
          const form = select.closest("form");
          if (!form) return;

          form.querySelectorAll('input[type="checkbox"][name^="permission["]').forEach((cb) => {
            const match = cb.name.match(/^permission\[([^\]]+)\]/);
            const mod = match ? match[1] : "";
            const allowed = Array.isArray(map[mod]) ? map[mod] : [];
            cb.checked = allowed.includes(cb.value);
          });
        } catch (err) {
          console.warn("Falha ao aplicar preset de permissões:", err);
        }
      });
    });
  }

  function initNavGroups() {
    let navGroupsState = {};
    try {
      navGroupsState = JSON.parse(safeStorageGet(localStorage, STORAGE_KEYS.navGroups) || "{}");
    } catch (_) {
      navGroupsState = {};
    }

    document.querySelectorAll(".nav-group").forEach((group) => {
      const summary = group.querySelector("summary");
      const groupId = summary ? summary.textContent.trim().split("\n")[0] : null;

      if (groupId && navGroupsState[groupId] !== undefined) {
        group.open = Boolean(navGroupsState[groupId]);
      }

      group.addEventListener("toggle", () => {
        if (!groupId) return;
        navGroupsState[groupId] = group.open;
        safeStorageSet(localStorage, STORAGE_KEYS.navGroups, JSON.stringify(navGroupsState));
      });
    });
  }

  function validateCPF(cpf) {
    const digits = String(cpf || "").replace(/\D/g, "");
    if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) return false;

    let sum = 0;
    for (let i = 0; i < 9; i += 1) {
      sum += parseInt(digits.charAt(i), 10) * (10 - i);
    }
    let remainder = (sum * 10) % 11;
    if (remainder === 10 || remainder === 11) remainder = 0;
    if (remainder !== parseInt(digits.charAt(9), 10)) return false;

    sum = 0;
    for (let i = 0; i < 10; i += 1) {
      sum += parseInt(digits.charAt(i), 10) * (11 - i);
    }
    remainder = (sum * 10) % 11;
    if (remainder === 10 || remainder === 11) remainder = 0;
    return remainder === parseInt(digits.charAt(10), 10);
  }

  // ===== Toast: notificações elegantes (substitui alert em fluxos de sucesso/erro) =====
  function notify(message, type = 'info', duration = 4000) {
    let container = document.getElementById('levfinToasts');
    if (!container) {
      container = document.createElement('div');
      container.id = 'levfinToasts';
      container.style.cssText = 'position:fixed;top:18px;right:18px;z-index:10000;display:flex;flex-direction:column;gap:10px;max-width:360px;';
      document.body.appendChild(container);
    }
    const icons = { success: '✅', error: '⛔', warning: '⚠️', info: 'ℹ️' };
    const colors = {
      success: '#059669', error: '#dc2626', warning: '#d97706', info: '#0284c7'
    };
    const toast = document.createElement('div');
    toast.style.cssText = `background:${colors[type] || colors.info};color:#fff;padding:12px 16px;border-radius:12px;box-shadow:0 8px 24px rgba(15,23,42,0.25);font-size:13.5px;font-weight:500;display:flex;align-items:center;gap:8px;opacity:0;transform:translateX(20px);transition:opacity .25s ease, transform .25s ease;`;
    toast.innerHTML = `<span style="font-size:16px;">${icons[type] || icons.info}</span><span>${String(message).replace(/</g, '&lt;')}</span>`;
    container.appendChild(toast);
    requestAnimationFrame(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateX(0)';
    });
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  // ===== Tema escuro/claro (persistido) =====
  const THEME_KEY = 'levfin-theme';
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    safeStorageSet(localStorage, THEME_KEY, theme);
  }
  function initThemeToggle() {
    applyTheme(safeStorageGet(localStorage, THEME_KEY) || 'light');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-toggle';
    btn.title = 'Alternar tema claro/escuro';
    btn.setAttribute('aria-label', 'Alternar tema');
    const updateIcon = () => {
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      btn.textContent = dark ? '☀️' : '🌙';
    };
    updateIcon();
    btn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      updateIcon();
      announce(next === 'dark' ? 'Tema escuro ativado.' : 'Tema claro ativado.');
    });
    const utilityHost = document.querySelector('.header-right');
    (utilityHost || document.body).appendChild(btn);
  }

  function initMobileDrawer() {
    const sidebar = document.querySelector('.sidebar');
    if (!sidebar || document.querySelector('[data-mobile-nav-toggle]')) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mobile-nav-toggle';
    button.dataset.mobileNavToggle = 'true';
    button.setAttribute('aria-controls', 'main-navigation');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', 'Abrir navegação');
    button.innerHTML = '<span aria-hidden="true">☰</span><span>Menu</span>';

    const nav = sidebar.querySelector('.sidebar-nav');
    if (nav && !nav.id) nav.id = 'main-navigation';
    const backdrop = document.createElement('button');
    backdrop.type = 'button';
    backdrop.className = 'mobile-nav-backdrop';
    backdrop.setAttribute('aria-label', 'Fechar navegação');
    backdrop.tabIndex = -1;

    const mobile = window.matchMedia('(max-width: 900px)');
    const setOpen = (open) => {
      const next = mobile.matches && open;
      const isInert = mobile.matches && !next;
      document.body.classList.toggle('mobile-nav-open', next);
      sidebar.toggleAttribute('inert', isInert);
      sidebar.setAttribute('aria-hidden', String(isInert));
      button.setAttribute('aria-expanded', String(next));
      button.setAttribute('aria-label', next ? 'Fechar navegação' : 'Abrir navegação');
      button.innerHTML = next ? '<span aria-hidden="true">×</span><span>Fechar</span>' : '<span aria-hidden="true">☰</span><span>Menu</span>';
    };

    button.addEventListener('click', () => setOpen(!document.body.classList.contains('mobile-nav-open')));
    backdrop.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && document.body.classList.contains('mobile-nav-open')) {
        setOpen(false);
        button.focus();
      }
    });
    sidebar.querySelectorAll('a.nav-item').forEach(link => link.addEventListener('click', () => setOpen(false)));
    const handleViewportChange = () => setOpen(false);
    if (typeof mobile.addEventListener === 'function') mobile.addEventListener('change', handleViewportChange);
    else if (typeof mobile.addListener === 'function') mobile.addListener(handleViewportChange);
    const appContainer = document.querySelector('.app-container');
    if (appContainer) document.body.insertBefore(button, appContainer);
    else document.body.appendChild(button);
    document.body.appendChild(backdrop);
    setOpen(false);
  }

  window.LevFinApp = Object.freeze({
    announce,
    notify,
    validateCPF
  });

  const NAV_ICONS = {
    "dashboard.html": '<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>',
    "contas-pagar.html": '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    "contas-receber.html": '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    "fluxo-caixa.html": '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
    "relatorios.html": '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    "documentos.html": '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    "gestao.html": '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
    "contas.html": '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
    "usuarios.html": '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    "root.html": '<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>',
    "auditoria.html": '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    "configuracao.html": '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/'
  };

  // ===== Sidebar em grupos colapsáveis + pesquisa (estilo sistema de referência) =====
  const NAV_GROUPS_DEF = [
    { id: 'favoritos', label: '⭐ Favoritos', hrefs: [] },
    { id: 'financeiro', label: '💰 Financeiro', hrefs: ['contas-pagar.html', 'contas-receber.html', 'fluxo-caixa.html'] },
    { id: 'movimentacao', label: '🏦 Movimentação Bancária', hrefs: ['contas.html'] },
    { id: 'relatorios-g', label: '📊 Relatórios', hrefs: ['relatorios.html', 'documentos.html'] },
    { id: 'gestao-g', label: '🗂️ Gestão', hrefs: ['gestao.html'] },
    { id: 'sistema', label: '⚙️ Sistema', hrefs: ['usuarios.html', 'root.html', 'auditoria.html', 'configuracao.html'] }
  ];

  function initNavGroupsReorg() {
    const ul = document.querySelector('.sidebar-nav ul');
    if (!ul || ul.dataset.reorg === '1') return;
    const items = [...ul.querySelectorAll('li a.nav-item')];
    if (!items.length) return;
    ul.dataset.reorg = '1';

    // campo de pesquisa
    const searchBox = document.createElement('div');
    searchBox.style.cssText = 'margin:4px 2px 10px;position:relative;';
    searchBox.innerHTML = '<input id="navSearch" type="text" placeholder="🔍 Pesquisar" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);background:rgba(255,255,255,0.08);color:#fff;font-size:12.5px;outline:none;">';
    ul.before(searchBox);

    // agrupa
    const grupos = NAV_GROUPS_DEF.map(g => ({ ...g, items: [] }));
    items.forEach(link => {
      const href = (link.getAttribute('href') || '').toLowerCase();
      const grupo = grupos.find(g => g.hrefs.includes(href));
      const li = link.closest('li') || document.createElement('li');
      if (grupo) {
        grupo.items.push(li);
      } else {
        // sem grupo definido → vai para Favoritos
        grupos[0].items.push(li);
      }
    });

    ul.innerHTML = '';
    grupos.forEach(g => {
      if (!g.items.length) return;
      const open = g.items.some(li => li.querySelector('a.nav-item.active'));
      const det = document.createElement('details');
      det.className = 'nav-group';
      det.open = open;
      const sum = document.createElement('summary');
      sum.textContent = g.label;
      det.appendChild(sum);
      g.items.forEach(li => det.appendChild(li));
      ul.appendChild(det);
    });

    // pesquisa filtra itens
    const input = document.getElementById('navSearch');
    input?.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      ul.querySelectorAll('details.nav-group').forEach(det => {
        let any = false;
        det.querySelectorAll('a.nav-item').forEach(a => {
          const match = !q || a.textContent.toLowerCase().includes(q);
          a.closest('li').style.display = match ? '' : 'none';
          if (match) any = true;
        });
        det.style.display = any ? '' : 'none';
        if (q && any) det.open = true;
      });
    });
  }

  function initNavIcons() {
    const currentPage = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    document.querySelectorAll(".sidebar-nav a.nav-item").forEach((link) => {
      const href = (link.getAttribute("href") || "").toLowerCase();

      // Estado ativo correto: apenas a página atual
      const isActive = href === currentPage;
      link.classList.toggle("active", isActive);

      // Injeta ícone se ainda não tiver um
      if (!link.querySelector("svg") && NAV_ICONS[href]) {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "2");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.innerHTML = NAV_ICONS[href];
        link.insertBefore(svg, link.firstChild);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initThemeToggle();
    initNavGroupsReorg();
    initNavIcons();
    initMobileDrawer();
    initAccessibility();
    initPasswordToggles();
    initPermissionPresets();
    initNavGroups();
  });
})();
