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
                li.appendChild(a);
                ul.appendChild(li);
            });
            link.parentNode.appendChild(ul);
        });
    }

    function init() {
        injectSkipLink();
        injectMenuToggle();
        injectSubmenus();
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