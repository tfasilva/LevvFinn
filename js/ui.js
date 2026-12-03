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
        const input = document.getElementById(button.getAttribute("aria-controls") || "");
        if (!(input instanceof HTMLInputElement)) return;

        const isVisible = input.type === "password";
        const label = isVisible ? "Ocultar senha" : "Mostrar senha";
        input.type = isVisible ? "text" : "password";
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", String(isVisible));
        button.title = label;

        const openEye = button.querySelector("[data-eye-open]");
        const closedEye = button.querySelector("[data-eye-closed]");
        if (openEye && closedEye) {
          if (isVisible) {
            openEye.setAttribute("hidden", "");
            closedEye.removeAttribute("hidden");
          } else {
            openEye.removeAttribute("hidden");
            closedEye.setAttribute("hidden", "");
          }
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

  document.addEventListener("DOMContentLoaded", () => {
    initSidebar();
    initAccessibility();
    initPasswordToggles();
    initPermissionPresets();
    initNavGroups();
    const btn = document.createElement('button');
    btn.textContent = 'Sair';
    btn.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:9999;padding:8px 14px;border-radius:8px;border:none;background:#dc2626;color:#fff;cursor:pointer;';
    btn.addEventListener('click', async () => {
      try { await (window.firebase?.auth?.().signOut?.() || Promise.resolve()); } catch(_) {}
      localStorage.clear();
      window.location.href = 'index.html';
    });
    document.body.appendChild(btn);
  });
})();