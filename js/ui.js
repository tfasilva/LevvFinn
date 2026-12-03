// LevvFinn - UI global: acessibilidade, menu colapsável, VLibras
(function () {
    'use strict';

    function injectSkipLink() {
        if (document.querySelector('.skip-link')) return;
        const a = document.createElement('a');
        a.href = '#mainContent';
        a.className = 'skip-link';
        a.textContent = 'Pular para o conteúdo';
        document.body.insertBefore(a, document.body.firstChild);
        const main = document.querySelector('.main-content');
        if (main && !main.id) main.id = 'mainContent';
    }

    function injectMenuToggle() {
        if (document.querySelector('.menu-toggle')) return;
        const btn = document.createElement('button');
        btn.className = 'menu-toggle';
        btn.setAttribute('aria-label', 'Abrir ou fechar menu');
        btn.setAttribute('aria-expanded', 'true');
        btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>';
        document.body.insertBefore(btn, document.body.firstChild);

        btn.addEventListener('click', function () {
            const collapsed = document.body.classList.toggle('sidebar-collapsed');
            this.setAttribute('aria-expanded', String(!collapsed));
        });
    }

    function markActiveNav() {
        const path = location.pathname.split('/').pop();
        document.querySelectorAll('.nav-item').forEach(function (a) {
            const href = a.getAttribute('href');
            if (href === path) {
                a.classList.add('active');
                a.setAttribute('aria-current', 'page');
            }
        });
    }

    function loadLibras() {
        if (document.querySelector('script[data-vlibras]')) return;
        const s = document.createElement('script');
        s.src = 'https://vlibras.gov.br/app/vlibras-plugin.js';
        s.setAttribute('data-vlibras', 'true');
        s.onload = function () {
            if (window.VLibras) window.VLibras.Widget('https://vlibras.gov.br/app/vlibras-plugin.js');
        };
        document.body.appendChild(s);
    }

    function enhanceTables() {
        document.querySelectorAll('.data-table').forEach(function (t) {
            if (!t.querySelector('th')) return;
            t.setAttribute('role', 'table');
        });
    }

    function init() {
        injectSkipLink();
        injectMenuToggle();
        markActiveNav();
        enhanceTables();
        loadLibras();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();