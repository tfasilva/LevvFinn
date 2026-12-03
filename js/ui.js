// LevvFinn - UI global: acessibilidade, menu colapsável, VLibras
import { auth, db } from './auth.js';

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
        var sidebar = document.querySelector('.sidebar');
        if (!sidebar) return;
        var btn = document.createElement('button');
        btn.className = 'menu-toggle';
        btn.setAttribute('aria-label', 'Recolher ou expandir menu');
        btn.setAttribute('aria-expanded', 'true');
        btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg><span class="menu-toggle-label">Menu</span>';
        var nav = sidebar.querySelector('.sidebar-nav');
        if (nav) sidebar.insertBefore(btn, nav);
        else sidebar.insertBefore(btn, sidebar.firstChild);

        btn.addEventListener('click', function () {
            var collapsed = document.body.classList.toggle('sidebar-collapsed');
            this.setAttribute('aria-expanded', String(!collapsed));
        });
    }

    function injectProfile() {
        if (document.querySelector('.sidebar-profile')) return;
        var sidebar = document.querySelector('.sidebar');
        if (!sidebar) return;
        var email = localStorage.getItem('userEmail') || '';
        var name = email ? email.split('@')[0].replace(/[._-]/g, ' ') : 'Usuário';
        var initial = (name[0] || '?').toUpperCase();
        var box = document.createElement('div');
        box.className = 'sidebar-profile';
        box.innerHTML = '<span class="sidebar-profile-avatar">' + initial + '</span>' +
            '<span class="sidebar-profile-meta"><strong class="sidebar-profile-name"></strong>' +
            '<small class="sidebar-profile-role">carregando...</small></span>';
        box.querySelector('.sidebar-profile-name').textContent = name;

        var logo = sidebar.querySelector('.sidebar-logo');
        if (logo) sidebar.insertBefore(box, logo.nextSibling);
        else sidebar.insertBefore(box, sidebar.firstChild);

        try {
            var uid = localStorage.getItem('userUid');
            if (uid && typeof firebase !== 'undefined' && firebase.firestore) {
                firebase.firestore().collection('usuarios').doc(uid).get().then(function (s) {
                    var role = s.data() && s.data().role;
                    var labels = { root: 'Root', admin: 'Administrador', funcionario: 'Colaborador' };
                    box.querySelector('.sidebar-profile-role').textContent = labels[role] || 'Usuário';
                }).catch(function () {
                    box.querySelector('.sidebar-profile-role').textContent = 'Usuário';
                });
            } else {
                box.querySelector('.sidebar-profile-role').textContent = 'Usuário';
            }
        } catch (_) {
            box.querySelector('.sidebar-profile-role').textContent = 'Usuário';
        }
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

    function svgIcon(paths) {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
            'stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';
    }

    var ICONS = {
        'dashboard.html': svgIcon('<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>'),
        'contas-pagar.html': svgIcon('<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><path d="M8 7h8M8 11h8M8 15h5"/>'),
        'contas-receber.html': svgIcon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>'),
        'fluxo-caixa.html': svgIcon('<path d="M3 7h18M3 7l4-4M3 7l4 4M21 17H3M21 17l-4-4M21 17l-4 4"/>'),
        'relatorios.html': svgIcon('<path d="M3 3v18h18"/><rect x="7" y="10" width="3" height="7"/><rect x="12" y="6" width="3" height="11"/><rect x="17" y="13" width="3" height="4"/>'),
        'documentos.html': svgIcon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>'),
        'gestao.html': svgIcon('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'),
        'contas.html': svgIcon('<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2L3 7h18L12 2z"/>'),
        'usuarios.html': svgIcon('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
        'root.html': svgIcon('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
        'auditoria.html': svgIcon('<path d="M9 2h6a1 1 0 0 1 1 1v2H8V3a1 1 0 0 1 1-1z"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 14l2 2 4-4"/>'),
        'configuracao.html': svgIcon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>')
    };

    var SECTION_ICONS = {
        'Visão Geral': svgIcon('<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>'),
        'Financeiro': svgIcon('<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'),
        'Documentos': svgIcon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>'),
        'Relatórios': svgIcon('<path d="M3 3v18h18"/><rect x="7" y="10" width="3" height="7"/><rect x="12" y="6" width="3" height="11"/><rect x="17" y="13" width="3" height="4"/>'),
        'Cadastros': svgIcon('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'),
        'Administração': svgIcon('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>')
    };

    function injectIcons() {
        document.querySelectorAll('.nav-item').forEach(function (a) {
            if (a.querySelector('.nav-icon')) return;
            var href = (a.getAttribute('href') || '').split('?')[0];
            var p = ICONS[href];
            if (!p) return;
            var s = document.createElement('span');
            s.className = 'nav-icon';
            s.setAttribute('aria-hidden', 'true');
            s.innerHTML = p;
            a.insertBefore(s, a.firstChild);
        });
        document.querySelectorAll('.nav-section-title').forEach(function (t) {
            if (t.querySelector('.nav-icon')) return;
            var p = SECTION_ICONS[t.textContent.trim()];
            if (!p) return;
            var s = document.createElement('span');
            s.className = 'nav-icon section-icon';
            s.setAttribute('aria-hidden', 'true');
            s.innerHTML = p;
            t.insertBefore(s, t.firstChild);
        });
    }

    function injectSubmenus() {
        var path = location.pathname.split('/').pop();
        Object.keys(SUBMENUS).forEach(function (page) {
            var link = document.querySelector('.nav-item[href="' + page + '"]');
            if (!link || link.parentNode.querySelector('.submenu')) return;
            link.classList.add('has-submenu');

            var ul = document.createElement('ul');
            ul.className = 'submenu';
            SUBMENUS[page].forEach(function (item) {
                var li = document.createElement('li');
                var a = document.createElement('a');
                a.href = item[1];
                a.textContent = item[0];
                if (item[1].split('?')[0] === path && (item[1].indexOf('?') === -1 || item[1].indexOf('acao=') === -1)) {
                    a.classList.add('active');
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

            // acessibilidade: subitens iniciam recolhidos
            link.setAttribute('aria-expanded', 'false');

            function toggleSub(e) {
                e.preventDefault();
                e.stopPropagation();
                var li = link.parentNode;
                var willOpen = !li.classList.contains('open');
                if (willOpen) {
                    document.querySelectorAll('.sidebar-nav li.open').forEach(function (o) {
                        if (o === li) return;
                        o.classList.remove('open');
                        var oa = o.querySelector('.nav-item');
                        if (oa) oa.setAttribute('aria-expanded', 'false');
                    });
                }
                li.classList.toggle('open');
                link.setAttribute('aria-expanded', String(willOpen));
            }
            // clicar no chevron ou no item principal alterna (não navega)
            chev.addEventListener('click', toggleSub);
            link.addEventListener('click', function (e) {
                if (link.parentNode.querySelector('.submenu')) toggleSub(e);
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

    function enhanceTablesColumns() {
        document.querySelectorAll('.data-table').forEach(function (table, idx) {
            if (table.dataset.colEnhanced) return;
            table.dataset.colEnhanced = '1';
            var ths = Array.prototype.slice.call(table.querySelectorAll('thead th'));
            if (!ths.length) return;
            var key = 'cols:' + location.pathname.split('/').pop() + ':' + idx;

            ths.forEach(function (th, i) {
                if (!th.dataset.colId) th.dataset.colId = 'c' + i;
                if (getComputedStyle(th).position === 'static') th.style.position = 'relative';
                th.style.cursor = 'grab';
            });

            var bar = document.createElement('div');
            bar.className = 'col-manager';
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'col-manager-btn';
            btn.textContent = '⚙ Colunas';
            bar.appendChild(btn);
            var anchor = table.closest('.table-wrapper') || table;
            anchor.parentNode.insertBefore(bar, anchor);

            var modal = document.createElement('div');
            modal.className = 'col-modal';
            modal.style.display = 'none';
            modal.innerHTML = '<div class="col-modal-box">' +
                '<div class="col-modal-header"><h3>Exibir / ocultar colunas</h3>' +
                '<button type="button" class="col-modal-close">×</button></div>' +
                '<div class="col-modal-body"></div></div>';
            document.body.appendChild(modal);
            var body = modal.querySelector('.col-modal-body');

            function getState() {
                try { return JSON.parse(localStorage.getItem(key)) || {}; }
                catch (_) { return {}; }
            }
            function saveState(st) {
                try { localStorage.setItem(key, JSON.stringify(st)); } catch (_) {}
            }
            function persist() {
                var st = { hidden: [], order: [], widths: {} };
                ths.forEach(function (th) {
                    if (th.classList.contains('col-hidden')) st.hidden.push(th.dataset.colId);
                    st.order.push(th.dataset.colId);
                    if (th.style.width) st.widths[th.dataset.colId] = th.style.width;
                });
                saveState(st);
            }
            function setColVisible(th, visible) {
                var i = ths.indexOf(th);
                th.classList.toggle('col-hidden', !visible);
                table.querySelectorAll('tbody tr').forEach(function (r) {
                    var cell = r.children[i];
                    if (cell && !cell.hasAttribute('colspan')) cell.classList.toggle('col-hidden', !visible);
                });
            }
            function buildModal() {
                body.innerHTML = '';
                ths.forEach(function (th, i) {
                    var row = document.createElement('label');
                    row.className = 'col-modal-row';
                    var cb = document.createElement('input');
                    cb.type = 'checkbox';
                    cb.checked = !th.classList.contains('col-hidden');
                    cb.addEventListener('change', function () {
                        setColVisible(th, cb.checked);
                        persist();
                    });
                    var lbl = document.createElement('span');
                    lbl.textContent = th.textContent.trim() || ('Coluna ' + (i + 1));
                    row.appendChild(cb); row.appendChild(lbl);
                    body.appendChild(row);
                });
            }
            function move(from, to, silent) {
                if (to < 0 || to >= ths.length || from === to) return;
                var th = ths[from];
                var thParent = th.parentNode;
                if (from < to) thParent.insertBefore(th, ths[to].nextSibling);
                else thParent.insertBefore(th, ths[to]);
                table.querySelectorAll('tbody tr').forEach(function (r) {
                    var tds = Array.prototype.slice.call(r.children);
                    var td = tds[from];
                    if (!td || td.hasAttribute('colspan')) return;
                    if (from < to) r.insertBefore(td, tds[to].nextSibling);
                    else r.insertBefore(td, tds[to]);
                });
                ths = Array.prototype.slice.call(table.querySelectorAll('thead th'));
                if (!silent) { buildModal(); persist(); }
            }
            function applyState() {
                var st = getState();
                if (st.widths) {
                    table.style.tableLayout = 'fixed';
                    ths.forEach(function (th) {
                        if (st.widths[th.dataset.colId]) th.style.width = st.widths[th.dataset.colId];
                    });
                }
                if (st.order && st.order.length === ths.length) {
                    st.order.forEach(function (id, target) {
                        var from = -1;
                        for (var k = 0; k < ths.length; k++) { if (ths[k].dataset.colId === id) { from = k; break; } }
                        if (from >= 0 && from !== target) move(from, target, true);
                    });
                }
                if (st.hidden) {
                    st.hidden.forEach(function (id) {
                        for (var i = 0; i < ths.length; i++) {
                            if (ths[i].dataset.colId === id) { setColVisible(ths[i], false); break; }
                        }
                    });
                }
            }

            // arrastar o cabeçalho para mover a coluna
            ths.forEach(function (th) {
                th.addEventListener('mousedown', function (e) {
                    if (e.button !== 0) return;
                    if (e.target.classList && e.target.classList.contains('col-resizer')) return;
                    var startX = e.pageX;
                    var from = ths.indexOf(th);
                    var dragging = false;
                    function mm(ev) {
                        if (!dragging && Math.abs(ev.pageX - startX) > 5) {
                            dragging = true;
                            th.classList.add('col-dragging');
                            document.body.classList.add('col-drag-active');
                        }
                    }
                    function mu(ev) {
                        document.removeEventListener('mousemove', mm);
                        document.removeEventListener('mouseup', mu);
                        th.classList.remove('col-dragging');
                        document.body.classList.remove('col-drag-active');
                        if (!dragging) return;
                        var el = document.elementFromPoint(ev.clientX, ev.clientY);
                        var targetTh = el && el.closest ? el.closest('th') : null;
                        if (targetTh && table.contains(targetTh)) {
                            var to = ths.indexOf(targetTh);
                            move(from, to);
                        }
                    }
                    document.addEventListener('mousemove', mm);
                    document.addEventListener('mouseup', mu);
                });
            });

            // redimensionar a largura
            ths.forEach(function (th) {
                var h = document.createElement('span');
                h.className = 'col-resizer';
                th.appendChild(h);
                h.addEventListener('mousedown', function (e) {
                    e.preventDefault(); e.stopPropagation();
                    if (table.style.tableLayout !== 'fixed') {
                        ths.forEach(function (t) { t.style.width = t.offsetWidth + 'px'; });
                        table.style.tableLayout = 'fixed';
                    }
                    var startX = e.pageX;
                    var startW = th.offsetWidth;
                    function mm(ev) {
                        var w = Math.max(40, startW + (ev.pageX - startX));
                        th.style.width = w + 'px';
                    }
                    function mu() {
                        document.removeEventListener('mousemove', mm);
                        document.removeEventListener('mouseup', mu);
                        persist();
                    }
                    document.addEventListener('mousemove', mm);
                    document.addEventListener('mouseup', mu);
                });
            });

            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                buildModal();
                modal.style.display = 'flex';
            });
            modal.querySelector('.col-modal-close').addEventListener('click', function () {
                modal.style.display = 'none';
            });
            modal.addEventListener('click', function (e) {
                if (e.target === modal) modal.style.display = 'none';
            });

            buildModal();
            applyState();
        });
    }

    function init() {
        injectSkipLink();
        injectThemeToggle();
        injectMenuToggle();
        injectSubmenus();
        groupNav();
        injectIcons();
        injectProfile();
        markActiveNav();
        enhanceTables();
        enhanceTablesColumns();
        loadLibras();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();