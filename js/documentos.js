// LevvFinn - Gestão de Documentos
import { auth, db } from './auth.js';

document.addEventListener('DOMContentLoaded', () => {
    const userUid = localStorage.getItem('userUid');
    if (!userUid) { window.location.href = 'index.html'; return; }
    init();
});

function init() {
    initDragDrop();
    loadDocumentTypes();
}

function initDragDrop() {
    const dropZone = document.querySelector('.attach-field');
    const fileInput = dropZone?.querySelector('input[type="file"]');
    
    if (!dropZone || !fileInput) return;
    
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefault, false)
    });
    
    dropZone.addEventListener('drop', handleDrop, false);
    dropZone.addEventListener('click', () => fileInput.click(), false);
    
    fileInput.addEventListener('change', (e) => handleFileSelect(e.target.files), false);
}

function preventDefault(e) {
    e.preventDefault();
    e.stopPropagation();
}

function handleDrop(e) {
    const dt = e.dataTransfer;
    handleFileSelect(dt.files);
}

function handleFileSelect(files) {
    const maxSize = 10 * 1024 * 1024; // 10MB
    const allowedTypes = ['.pdf', '.jpg', '.png', '.docx'];
    
    Array.from(files).forEach(file => {
        const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
        if (!allowedTypes.includes(ext)) {
            alert('Tipo de arquivo não permitido: ' + ext);
            return;
        }
        if (file.size > maxSize) {
            alert('Arquivo muito grande: ' + (file.size / 1024 / 1024).toFixed(2) + 'MB');
            return;
        }
        
        // Aqui seria feita a leitura do arquivo e extração do Código de Barras
        // Por enquanto, simulamos o processamento
        const reader = new FileReader();
        reader.onload = (e) => {
            const fileData = e.target.result;
            // Em implementação real, aqui would usar um biblioteca de leitura de código de barras
            // para extrair o código, valor e vencimento
            console.log('Arquivo carregado:', file.name, 'Tamanho:', file.size);
            
            // Simular extração de dados do código de barras
            const simulatedData = {
                codigoBarras: '12345678901231',
                valor: 'R$ 150,00',
                vencimento: '15/12/2024'
            };
            
            showBarcodeResult(simulatedData);
        };
        reader.readAsDataURL(file);
    });
}

function showBarcodeResult(data) {
    // Criar um modal ou área de resultado
    const resultDiv = document.createElement('div');
    resultDiv.style = `
        background: var(--bg-white);
        border: 2px solid var(--primary-color);
        border-radius: 8px;
        padding: 16px;
        margin-top: 16px;
        max-width: 400px;
    `;
    resultDiv.innerHTML = `
        <h4>Código de Barras Lido</h4>
        <div style="font-size: 24px; letter-spacing: 5px; margin: 10px 0;">${data.codigoBarras}</div>
        <div>Valor: ${data.valor}</div>
        <div>Vencimento: ${data.vencimento}</div>
        <button style="margin-top: 10px; padding: 6px 12px; background: var(--primary-color); color: white; border: none; border-radius: 4px; cursor: pointer;">Fechar</button>
    `;
    
    const main = document.querySelector('.main-content');
    if (main) main.insertAdjacentElement('afterbegin', resultDiv);
}

function loadDocumentTypes() {
    // Tipos de documentos já definidos no HTML
    const types = ['Fatura', 'Recibo', 'Contrato', 'Nota Fiscal', 'Outros'];
    const container = document.querySelector('.document-types');
    if (!container) return;
    
    container.innerHTML = '';
    types.forEach(type => {
        const tag = document.createElement('div');
        tag.className = 'type-tag';
        tag.textContent = type;
        container.appendChild(tag);
    });
}