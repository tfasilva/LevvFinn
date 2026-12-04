// LevvFinn - Utilitários (formatação, máscaras, validações, etc.)
import { auth, db } from './auth.js';

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Preserva texto em CSV e impede que planilhas executem fórmulas fornecidas por usuários.
export function toCSVCell(value) {
  const text = String(value ?? '').replace(/[\r\n]+/g, ' ');
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[;"\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function uid(prefix = '') {
  return prefix + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

export function parseCurrencyBR(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (!val) return 0;
  const str = String(val).replace(/[^\d,-]/g, '').replace(/\./g, '').replace(',', '.');
  const num = parseFloat(str);
  return Number.isFinite(num) ? num : 0;
}

export function formatCurrency(val) {
  const num = typeof val === 'number' ? val : parseCurrencyBR(val);
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function toISODate(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDate(val) {
  if (!val) return '—';
  const str = String(val).slice(0, 10);
  const parts = str.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('pt-BR');
}

export function getStatusClass(status) {
  const s = String(status || '').toLowerCase().trim();
  if (['pago', 'recebido', 'baixado', 'conciliado', 'ativo'].includes(s)) return 'status-pago';
  if (['vencido', 'atrasado', 'inativo', 'cancelado'].includes(s)) return 'status-vencido';
  if (['previsão', 'previsao', 'pendente', 'a pagar', 'a receber'].includes(s)) return 'status-pendente';
  return 'status-pendente';
}

export function maskCPF(v) {
  return String(v || '')
    .replace(/\D/g, '')
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

export function maskCNPJ(v) {
  return String(v || '')
    .replace(/\D/g, '')
    .slice(0, 14)
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}

export function maskPhone(v) {
  const d = String(v || '').replace(/\D/g, '').slice(0, 11);
  if (d.length <= 10) {
    return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
  }
  return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}

export function validateCPF(cpf) {
  const s = String(cpf || '').replace(/\D/g, '');
  if (s.length !== 11 || /^(\d)\1{10}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(s[i], 10) * (10 - i);
  let d1 = (sum * 10) % 11;
  if (d1 === 10) d1 = 0;
  if (d1 !== parseInt(s[9], 10)) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(s[i], 10) * (11 - i);
  let d2 = (sum * 10) % 11;
  if (d2 === 10) d2 = 0;
  return d2 === parseInt(s[10], 10);
}

export function validateCNPJ(cnpj) {
  const s = String(cnpj || '').replace(/\D/g, '');
  if (s.length !== 14 || /^(\d)\1{13}$/.test(s)) return false;
  const calc = (base, weights) => {
    const sum = weights.reduce((acc, w, idx) => acc + parseInt(base[idx], 10) * w, 0);
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const d1 = calc(s, w1);
  if (d1 !== parseInt(s[12], 10)) return false;
  const d2 = calc(s, w2);
  return d2 === parseInt(s[13], 10);
}

export function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

export function validatePhone(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length === 10 || d.length === 11;
}

export function validateNomeCompleto(nome) {
  const parts = String(nome || '').trim().split(/\s+/).filter(Boolean);
  return parts.length >= 2 && parts.every(p => p.length >= 2);
}

export const validateNameWithSurname = validateNomeCompleto;

export function passwordStrength(password) {
  const p = String(password || '');
  let score = 0;
  if (p.length >= 6) score++;
  if (p.length >= 8) score++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score++;
  if (/\d/.test(p)) score++;
  if (/[^A-Za-z0-9]/.test(p)) score++;

  const levels = [
    { score: 0, label: 'Muito fraca', color: '#dc2626' },
    { score: 1, label: 'Fraca', color: '#dc2626' },
    { score: 2, label: 'Razoável', color: '#d97706' },
    { score: 3, label: 'Boa', color: '#2563eb' },
    { score: 4, label: 'Forte', color: '#16a34a' },
    { score: 5, label: 'Muito forte', color: '#15803d' }
  ];
  return levels[Math.min(score, 5)];
}

export async function buscarCEP(cep) {
  const clean = String(cep || '').replace(/\D/g, '');
  if (clean.length !== 8) return null;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.erro ? null : data;
  } catch (_) {
    return null;
  }
}

export function parseBarcode(raw) {
  const str = String(raw || '').trim();
  const digits = str.replace(/\D/g, '');
  if (!digits) return null;
  let valor = null;
  if (digits.length >= 44) {
    const valSlice = digits.length >= 47 ? digits.slice(37, 47) : digits.slice(9, 19);
    const num = parseInt(valSlice, 10);
    if (Number.isFinite(num) && num > 0) valor = num / 100;
  }
  return { codigoBarras: str, valor, vencimento: '' };
}

export function attachFieldValidators(root = document) {
  if (!root) return;
  root.querySelectorAll('input[data-mask="cpf"]').forEach(el => {
    el.addEventListener('input', () => { el.value = maskCPF(el.value); });
  });
  root.querySelectorAll('input[data-mask="cnpj"]').forEach(el => {
    el.addEventListener('input', () => { el.value = maskCNPJ(el.value); });
  });
  root.querySelectorAll('input[data-mask="phone"]').forEach(el => {
    el.addEventListener('input', () => { el.value = maskPhone(el.value); });
  });
}

export async function registrarAuditoria(acao, detalhes = {}) {
  try {
    const uidAtual = auth?.currentUser?.uid || localStorage.getItem('userUid') || 'anonimo';
    const emailAtual = auth?.currentUser?.email || localStorage.getItem('userEmail') || '';
    const empresaId = localStorage.getItem('empresaId') || null;
    await db.collection('auditoria').add({
      uid: uidAtual,
      email: emailAtual,
      empresaId,
      acao,
      detalhes,
      dataHora: new Date().toISOString(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : ''
    });
  } catch (err) {
    console.warn('Auditoria não registrada:', err);
  }
}

// Exporta um elemento HTML como arquivo .doc (Word) via blob
export function exportarWord(elementoHtml, nomeArquivo = 'documento') {
  if (!elementoHtml) return;
  const html = elementoHtml.outerHTML || elementoHtml.innerHTML;
  const conteudo = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="utf-8"><title>${nomeArquivo}</title>
    <style>
      body { font-family: Arial, sans-serif; font-size: 12pt; }
      table { border-collapse: collapse; }
      td, th { border: 1px solid #333; padding: 6px 10px; }
    </style>
    </head><body>${html}</body></html>`;
  const blob = new Blob(['\ufeff', conteudo], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nomeArquivo}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
