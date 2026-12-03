// LevvFinn - Utilitários compartilhados (validações, formatação, código de barras, senha)
// Módulo ES — importar com: import { ... } from './utils.js';

// ===================== SITUAÇÕES DE PAGAMENTO =====================
export const SITUACOES = ['A Pagar', 'Pago', 'Previsão', 'Débito Automático', 'Vencido', 'Baixado'];
export const SITUACOES_RECEBER = ['A Receber', 'Recebido', 'Previsão', 'Débito Automático', 'Vencido', 'Baixado'];

export function getStatusClass(situacao) {
    const map = {
        'A Pagar': 'status-apagar', 'A Receber': 'status-apagar',
        'Pago': 'status-pago', 'Recebido': 'status-pago',
        'Previsão': 'status-previsao',
        'Débito Automático': 'status-debito',
        'Vencido': 'status-vencido',
        'Baixado': 'status-baixado'
    };
    return map[situacao] || 'status-apagar';
}

// ===================== FORMATAÇÃO =====================
export function formatCurrency(v) {
    return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatDate(d) {
    if (!d) return '—';
    const date = d instanceof Date ? d : new Date(d);
    if (isNaN(date)) return '—';
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

export function toISODate(d) {
    const date = d instanceof Date ? d : new Date(d);
    if (isNaN(date)) return '';
    return date.toISOString().slice(0, 10);
}

// ===================== VALIDAÇÕES =====================
export function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function validateNomeCompleto(nome) {
    const parts = String(nome || '').trim().split(/\s+/);
    return parts.length >= 2 && parts.every(p => p.length >= 2);
}

export function validateCPF(cpf) {
    const s = String(cpf || '').replace(/\D/g, '');
    if (s.length !== 11 || /^(\d)\1{10}$/.test(s)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += parseInt(s[i]) * (10 - i);
    let rev = (sum * 10) % 11; if (rev === 10) rev = 0;
    if (rev !== parseInt(s[9])) return false;
    sum = 0;
    for (let i = 0; i < 10; i++) sum += parseInt(s[i]) * (11 - i);
    rev = (sum * 10) % 11; if (rev === 10) rev = 0;
    return rev === parseInt(s[10]);
}

export function validateCNPJ(cnpj) {
    const s = String(cnpj || '').replace(/\D/g, '');
    if (s.length !== 14 || /^(\d)\1{13}$/.test(s)) return false;
    const calc = (len) => {
        let pos = len - 7, sum = 0;
        for (let i = len; i >= 1; i--) {
            sum += parseInt(s[len - i]) * pos--;
            if (pos < 2) pos = 9;
        }
        const r = sum % 11; return r < 2 ? 0 : 11 - r;
    };
    return calc(12) === parseInt(s[12]) && calc(13) === parseInt(s[13]);
}

export function validatePhone(tel) {
    const s = String(tel || '').replace(/\D/g, '');
    return s.length === 10 || s.length === 11;
}

export function maskCPF(v) {
    const s = String(v || '').replace(/\D/g, '').slice(0, 11);
    return s.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}
export function maskCNPJ(v) {
    const s = String(v || '').replace(/\D/g, '').slice(0, 14);
    return s.replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}
export function maskPhone(v) {
    const s = String(v || '').replace(/\D/g, '').slice(0, 11);
    if (s.length <= 10) return s.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
    return s.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}

// Busca CEP (ViaCEP) — retorna {logradouro, bairro, cidade, uf}
export async function buscarCEP(cep) {
    const s = String(cep || '').replace(/\D/g, '');
    if (s.length !== 8) throw new Error('CEP deve ter 8 dígitos');
    const r = await fetch(`https://viacep.com.br/ws/${s}/json/`);
    const data = await r.json();
    if (data.erro) throw new Error('CEP não encontrado');
    return { logradouro: data.logradouro, bairro: data.bairro, cidade: data.localidade, uf: data.uf };
}

// ===================== FORÇA DE SENHA =====================
export function passwordStrength(pw) {
    const s = String(pw || '');
    let score = 0;
    if (s.length >= 6) score++;
    if (s.length >= 10) score++;
    if (/[A-Z]/.test(s) && /[a-z]/.test(s)) score++;
    if (/\d/.test(s)) score++;
    if (/[^A-Za-z0-9]/.test(s)) score++;
    const levels = [
        { label: 'Muito fraca', color: '#ea4335' },
        { label: 'Fraca', color: '#fbbc05' },
        { label: 'Média', color: '#fbbc05' },
        { label: 'Boa', color: '#34a853' },
        { label: 'Forte', color: '#34a853' },
        { label: 'Muito forte', color: '#0b8043' }
    ];
    const idx = Math.min(score, levels.length - 1);
    return { score, ...levels[idx] };
}

// ===================== CÓDIGO DE BARRAS (FEBRABAN 47 dígitos) =====================
export function parseBarcode(codigo) {
    const s = String(codigo || '').replace(/\D/g, '');
    if (s.length !== 47) return null;
    const fator = parseInt(s.slice(5, 9));
    const valorDigits = s.slice(9, 19);
    const valor = parseInt(valorDigits) / 100;
    // Base: 07/10/1997
    const base = new Date(1997, 9, 7);
    const venc = new Date(base.getTime() + fator * 86400000);
    return {
        banco: s.slice(0, 3),
        codigoBarras: s,
        fatorVencimento: fator,
        valor: valor,
        vencimento: formatDate(venc)
    };
}

// ===================== PARCELAMENTO =====================
// Gera N parcelas a partir de um valor total e data base (1/mês).
// Retorna array { numero, total, valor, vencimento }
export function gerarParcelas(valorTotal, dataBase, n) {
    const n_ = Math.max(1, parseInt(n) || 1);
    const total = Number(valorTotal) || 0;
    const base = dataBase instanceof Date ? dataBase : new Date(dataBase);
    const valorParcela = Math.floor((total / n_) * 100) / 100;
    const parcelas = [];
    for (let i = 0; i < n_; i++) {
        const d = new Date(base.getFullYear(), base.getMonth() + i, base.getDate());
        let v = valorParcela;
        if (i === n_ - 1) {
            const pago = Math.round(valorParcela * (n_ - 1) * 100) / 100;
            v = Math.round((total - pago) * 100) / 100;
        }
        parcelas.push({ numero: i + 1, total: n_, valor: v, vencimento: toISODate(d) });
    }
    return parcelas;
}

// ===================== GERA ID SIMPLES =====================
export function uid(prefix = '') {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ===================== AUDITORIA (LGPD) =====================
// Registra alterações em "auditoria" para o relatório geral.
// Importação dinâmica para evitar dependência circular com auth.js.
export async function registrarAuditoria(acao, entidade, id, detalhes) {
    try {
        const { db } = await import('./auth.js');
        if (!db) return;
        await db.collection('auditoria').add({
            uid: localStorage.getItem('userUid') || '',
            email: localStorage.getItem('userEmail') || '',
            acao: acao,
            entidade: entidade,
            documentoId: id || '',
            detalhes: detalhes || '',
            criadoEm: new Date().toISOString()
        });
    } catch (e) {
        console.warn('Falha ao registrar auditoria:', e);
    }
}

// ===================== SANITIZAÇÃO (XSS) =====================
export function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}