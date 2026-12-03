<?php
/**
 * LevvFinn - Configuração Firebase
 * Apenas chaves públicas - visíveis no navegador (seguro para GitHub Pages)
 * 
 * As permissões de segurança devem ser configuradas no painel do Firebase,
 * não no código. Exemplo de regra:
 * "apenas usuários logados podem gravar dados"
 */

// Firebase Public Keys - Estas são seguras para exposição no navegador
// Substitua pelos valores do seu projeto Firebase
return [
    'apiKey' => "SUA_API_KEY_PUBLICA_AQUI",
    'authDomain' => "seu-projeto-id.firebaseapp.com",
    'projectId' => "seu-projeto-id",
    'storageBucket' => "seu-projeto-id.appspot.com",
    'messagingSenderId' => "SEU_SENDER_ID_AQUI",
    'appId' => "SEU_APP_ID_AQUI"
];