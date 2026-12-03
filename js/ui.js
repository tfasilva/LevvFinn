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
        btn.setAttribute('aria-label', 'Recolher ou expandir menu');
        btn.setAttribute('aria-expanded', 'true');
        btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>';
        document.body.insertBefore(btn, document.body.firstChild);

        btn.addEventListener('click', function () {
            const collapsed = document.body.classList.toggle('sidebar-collapsed');
            this.setAttribute('aria-expanded', String(!collapsed));
        });
    }

    function injectProfile() {
        if (document.querySelector('.profile-chip')) return;
        const email = localStorage.getItem('userEmail') || '';
        if (!email) return;
        const name = email.split('@')[0].replace(/[._-]/g, ' ');
        const initial = (name[0] || '?').toUpperCase();
        const chip = document.createElement('div');
        chip.className = 'profile-chip';
        chip.innerHTML = '<span class="profile-avatar">' + initial + '</span>' +
            '<span class="profile-meta"><strong class="profile-name"></strong><small class="profile-role"></small></span>';
        chip.querySelector('.profile-name').textContent = name;
        chip.querySelector('.profile-role').textContent = 'carregando...';

        const target = document.querySelector('.header-right') || document.querySelector('.header');
        if (target) target.appendChild(chip);

        // busca o papel no Firestore
        try {
            const uid = localStorage.getItem('userUid');
            if (uid && firebase && firebase.firestore) {
                firebase.firestore().collection('usuarios').doc(uid).get().then(function (s) {
                    const role = s.data() && s.data().role;
                    const labels = { root: 'Root', admin: 'Administrador', funcionario: 'Funcionário' };
                    chip.querySelector('.profile-role').textContent = labels[role] || 'Usuário';
                }).catch(function () {
                    chip.querySelector('.profile-role').textContent = 'Usuário';
                });
            }
        } catch (_) {}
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

    var SUBMENUS = {
        'dashboard.html': [
            ['Indicadores de recebimentos', 'dashboard.html'],
            ['Pagamentos', 'dashboard.html'],
            ['Posição bancária', 'dashboard.html'],
            ['Receitas', 'dashboard.html'],
            ['Fluxo de caixa', 'dashboard.html'],
            ['Movimentações passadas', 'dashboard.html'],
            ['Movimentações futuras', 'dashboard.html']
        ],
        'contas-pagar.html': [
            ['Manutenção', 'contas-pagar.html'],
            ['Novo lançamento', 'contas-pagar.html?acao=novo'],
            ['Baixa em lote', 'contas-pagar.html?acao=baixa'],
            ['Geração em lote', 'contas-pagar.html?acao=gerar'],
            ['Solicitar pagamento', 'contas-pagar.html?acao=solicitar'],
            ['Listagem a pagar', 'contas-pagar.html'],
            ['Cartão de crédito', 'contas-pagar.html?acao=cartao'],
            ['Modelo de recibo', 'contas-pagar.html?acao=recibo']
        ],
        'contas-receber.html': [
            ['Manutenção', 'contas-receber.html'],
            ['Novo lançamento', 'contas-receber.html?acao=novo'],
            ['Baixa em lote', 'contas-receber.html?acao=baixa'],
            ['Geração em lote', 'contas-receber.html?acao=gerar'],
            ['Boleto (gerar/manter/baixar)', 'contas-receber.html?acao=boleto'],
            ['Listagem a receber', 'contas-receber.html'],
            ['Listagem de receitas', 'contas-receber.html'],
            ['Modelo de recibo', 'contas-receber.html?acao=recibo']
        ],
        'fluxo-caixa.html': [
            ['Manutenção (entradas/saídas)', 'fluxo-caixa.html'],
            ['Nova movimentação', 'fluxo-caixa.html?acao=novo'],
            ['Entradas', 'fluxo-caixa.html?acao=entradas'],
            ['Saídas', 'fluxo-caixa.html?acao=saidas']
        ],
        'documentos.html': [
            ['Upload / analisar fatura', 'documentos.html'],
            ['Tipo de documentos', 'documentos.html'],
            ['Vinculação a parcela', 'documentos.html']
        ],
        'contas.html': [
            ['Conta Corrente', 'contas.html'],
            ['Cadastro/edição/exclusão', 'contas.html?acao=nova'],
            ['Conciliação bancária', 'contas.html?acao=conciliar'],
            ['Lançamentos e manutenção', 'contas.html'],
            ['Transferências', 'contas.html?acao=transferir'],
            ['Encontro de contas', 'contas.html?acao=encontro'],
            ['Poupança/Investimentos', 'contas.html'],
            ['Aplicação/Resgate', 'contas.html?acao=aplicar']
        ],
        'relatorios.html': [
            ['Extrato mensal', 'relatorios.html?tipo=extrato-mensal'],
            ['Extrato por período', 'relatorios.html?tipo=extrato-periodo'],
            ['Fluxo de caixa detalhado', 'relatorios.html?tipo=fluxo-caixa'],
            ['Diário de caixa', 'relatorios.html?tipo=diario-de-caixa'],
            ['Posição bancária', 'relatorios.html?tipo=posicao-bancaria'],
            ['DRE', 'relatorios.html?tipo=dre'],
            ['Movimentação bancária', 'relatorios.html?tipo=movimentacao-bancaria'],
            ['Listagem de cliente', 'relatorios.html?tipo=listagem-cliente'],
            ['Listagem de fornecedor', 'relatorios.html?tipo=listagem-fornecedor']
        ],
        'gestao.html': [
            ['Fornecedores', 'gestao.html?entidade=fornecedores'],
            ['Clientes', 'gestao.html?entidade=clientes'],
            ['Conta Corrente', 'gestao.html?entidade=correntistas'],
            ['Investimentos', 'gestao.html?entidade=plano-contas'],
            ['Poupança', 'gestao.html?entidade=plano-contas'],
            ['Rateio', 'gestao.html?entidade=rateio'],
            ['Correntista', 'gestao.html?entidade=correntistas'],
            ['Centro de custo', 'gestao.html?entidade=centros-custo'],
            ['Plano de contas', 'gestao.html?entidade=plano-contas'],
            ['Tipos de documentos', 'gestao.html?entidade=tipos-documento'],
            ['Agrupamentos', 'gestao.html?entidade=agrupamentos']
        ]
    };

    function injectSubmenus() {
        var path = location.pathname.split('/').pop();
        Object.keys(SUBMENUS).forEach(function (page) {
            var link = document.querySelector('.nav-item[href="' + page + '"]');
            if (!link || link.parentNode.querySelector('.submenu')) return;
            link.classList.add('has-submenu');

            var ul = document.createElement('ul');
            ul.className = 'submenu';
            var hasCurrent = false;
            SUBMENUS[page].forEach(function (item) {
                var li = document.createElement('li');
                var a = document.createElement('a');
                a.href = item[1];
                a.textContent = item[0];
                if (item[1].split('?')[0] === path && (item[1].indexOf('?') === -1 || item[1].indexOf('acao=') === -1)) {
                    a.classList.add('active');
                    hasCurrent = true;
                }
                li.appendChild(a);
                ul.appendChild(li);
            });
            link.parentNode.appendChild(ul);

            // chevron
            var chev = document.createElement('span');
            chev.className = 'chev';
            chev.setAttribute('aria-hidden', 'true');
            link.appendChild(chev);

            // abre automaticamente se for a página atual
            var mainPath = link.getAttribute('href').split('?')[0];
            if (link.classList.contains('active') || hasCurrent || mainPath === path) {
                link.parentNode.classList.add('open');
            }

            // toggle ao clicar no chevron (não navega)
            chev.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                link.parentNode.classList.toggle('open');
            });
            // toggle também ao clicar no item principal (sem navegar)
            link.addEventListener('click', function (e) {
                if (link.parentNode.querySelector('.submenu')) {
                    e.preventDefault();
                    link.parentNode.classList.toggle('open');
                }
            });
        });
    }

    function injectThemeToggle() {
        if (document.querySelector('.theme-toggle')) return;
        const saved = localStorage.getItem('theme');
        if (saved === 'dark') document.body.classList.add('dark');
        const btn = document.createElement('button');
        btn.className = 'theme-toggle';
        btn.setAttribute('aria-label', 'Alternar tema claro/escuro');
        const isDark = document.body.classList.contains('dark');
        btn.innerHTML = isDark
            ? '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>'
            : '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
        document.body.insertBefore(btn, document.body.firstChild);
        btn.addEventListener('click', function () {
            const dark = document.body.classList.toggle('dark');
            localStorage.setItem('theme', dark ? 'dark' : 'light');
            this.innerHTML = dark
                ? '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>'
                : '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
        });
    }

    var GROUPS = [
        { title: 'Visão Geral', hrefs: ['dashboard.html'] },
        { title: 'Financeiro', hrefs: ['contas-pagar.html', 'contas-receber.html', 'fluxo-caixa.html', 'contas.html'] },
        { title: 'Documentos', hrefs: ['documentos.html'] },
        { title: 'Relatórios', hrefs: ['relatorios.html'] },
        { title: 'Cadastros', hrefs: ['gestao.html'] },
        { title: 'Administração', hrefs: ['usuarios.html', 'root.html', 'auditoria.html', 'configuracao.html'] }
    ];

    function groupNav() {
        var ul = document.querySelector('.sidebar-nav ul');
        if (!ul || ul.querySelector('.nav-section-title')) return;
        var items = {};
        Array.prototype.slice.call(ul.querySelectorAll(':scope > li')).forEach(function (li) {
            var a = li.querySelector('.nav-item');
            var href = a ? a.getAttribute('href').split('?')[0] : '';
            if (href) items[href] = li;
        });
        ul.innerHTML = '';
        GROUPS.forEach(function (g) {
            var t = document.createElement('li');
            t.className = 'nav-section-title';
            t.textContent = g.title;
            ul.appendChild(t);
            g.hrefs.forEach(function (h) { if (items[h]) { ul.appendChild(items[h]); delete items[h]; } });
        });
        Object.keys(items).forEach(function (h) { ul.appendChild(items[h]); });
    }

    function init() {
        injectSkipLink();
        injectThemeToggle();
        injectMenuToggle();
        injectSubmenus();
        groupNav();
        injectProfile();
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