(() => {
  "use strict";

  const STORAGE_KEYS = {
    sidebarCollapsed: "levfin-sidebar-collapsed",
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

  function initSidebar() {
    const sidebarToggle = document.querySelector("[data-sidebar-toggle]");
    if (!sidebarToggle) return;

    const desktopLayout = window.matchMedia("(min-width: 761px)");
    let sidebarCollapsed = safeStorageGet(localStorage, STORAGE_KEYS.sidebarCollapsed) === "true";

    const updateSidebarState = () => {
      const isCollapsed = desktopLayout.matches && sidebarCollapsed;
      document.body.classList.toggle("nav-collapsed", isCollapsed);
      sidebarToggle.setAttribute("aria-expanded", String(!isCollapsed));
      sidebarToggle.setAttribute("aria-label", isCollapsed ? "Expandir navegação" : "Recolher navegação");
      sidebarToggle.title = isCollapsed ? "Expandir navegação" : "Recolher navegação";
    };

    sidebarToggle.addEventListener("click", () => {
      sidebarCollapsed = !sidebarCollapsed;
      updateSidebarState();
      const saved = safeStorageSet(localStorage, STORAGE_KEYS.sidebarCollapsed, String(sidebarCollapsed));
      if (!saved) {
        announce("Não foi possível salvar a preferência do menu. A navegação continua funcionando nesta sessão.");
      }
    });

    if (typeof desktopLayout.addEventListener === "function") {
      desktopLayout.addEventListener("change", updateSidebarState);
    } else if (typeof desktopLayout.addListener === "function") {
      desktopLayout.addListener(updateSidebarState);
    }

    updateSidebarState();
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

  window.LevFinApp = Object.freeze({
    announce,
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
    initNavIcons();
    initSidebar();
    initAccessibility();
    initPasswordToggles();
    initPermissionPresets();
    initNavGroups();
    const isLoginPage = /(^|\/)index\.html$/i.test(location.pathname.split("/").pop() || "index.html");
    if (isLoginPage) return; // não mostrar "Sair" na tela de login
    const btn = document.createElement('button');
    btn.textContent = 'Sair';
    btn.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:9999;padding:9px 16px;border-radius:10px;border:none;background:#dc2626;color:#fff;cursor:pointer;font-weight:600;box-shadow:0 4px 12px rgba(220,38,38,0.35);';
    btn.addEventListener('click', async () => {
      try { await (window.firebase?.auth?.().signOut?.() || Promise.resolve()); } catch(_) {}
      localStorage.clear();
      window.location.href = 'index.html';
    });
    document.body.appendChild(btn);
  });
})();