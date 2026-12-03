<?php
/**
 * LevvFinn - Endpoint de Autenticação PHP
 * Comunica com Firebase Authentication usando chaves públicas
 * 
 * Este arquivo recebe o login e valida contra o Firebase.
 * Nunca armazene secrets no frontend - use apenas chaves públicas.
 */

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-cache, no-store, must-revalidate');
header('Pragma: no-cache');
header('Expires: 0');

// Evitar execução direta do script
if (php_sapi_name() !== 'cli') {

    // Requerir configuração Firebase
    require_once __DIR__ . '/../firebase/config.php';
    
    // Processar requisição de login
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        processLogin();
    } else {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Método não permitido']);
        exit;
    }
}

/**
 * Processa o login do usuário
 */
function processLogin() {
    // Validar dados de entrada
    $email = isset($_POST['email']) && !empty($_POST['email']) 
        ? trim($_POST['email']) 
        : null;
    
    $senha = isset($_POST['senha']) && !empty($_POST['senha'])
        ? trim($_POST['senha'])
        : null;
    
    // Validar campos obrigatórios
    if (!$email || !$senha) {
        echo json_encode([
            'success' => false,
            'error' => 'E-mail e senha são obrigatórios'
        ]);
        exit;
    }
    
    // Validar formato do e-mail
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        echo json_encode([
            'success' => false,
            'error' => 'Formato de e-mail inválido'
        ]);
        exit;
    }
    
    // Validar senha (mínimo 6 caracteres para Firebase Auth)
    if (strlen($senha) < 6) {
        echo json_encode([
            'success' => false,
            'error' => 'A senha deve ter pelo menos 6 caracteres'
        ]);
        exit;
    }
    
    try {
        // Firebase Authentication usando a SDK do PHP ou cURL
        // Como estamos usando apenas chaves públicas, utilizamos a API REST
        
        $url = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" . $config['apiKey'];
        
        $data = [
            'email' => $email,
            'password' => $senha,
            'returnSecureToken' => true
        ];
        
        $options = [
            'http' => [
                'header' => "Content-Type: application/json\r\n",
                'method' => 'POST',
                'content' => json_encode($data)
            ]
        ];
        
        $context = stream_context_create($options);
        $result = file_get_contents($url, false, $context);
        
        if ($result === FALSE) {
            throw new Exception('Erro ao conectar com Firebase');
        }
        
        $response = json_decode($result, true);
        
        if (isset($response['error'])) {
            $errorCode = $response['error']['code'] ?? '';
            $errorMessage = $response['error']['message'] ?? 'Erro desconhecido';
            
            // Traduzir códigos de erro do Firebase
            $mensagensErro = [
                'EMAIL_NOT_FOUND' => 'Usuário não encontrado',
                'WRONG_PASSWORD' => 'Senha incorreta',
                'INVALID_EMAIL' => 'E-mail inválido',
                'TOO_MANY_REQUESTS' => 'Muitas tentativas. Tente novamente mais tarde',
                'USER_DISABLED' => 'Usuário desativado'
            ];
            
            $mensagemFinal = $mensagensErro[$errorCode] ?? $errorMessage;
            
            echo json_encode([
                'success' => false,
                'error' => $mensagemFinal
            ]);
            exit;
        }
        
        // Login bem-sucedido
        $user = $response['users'][0] ?? [];
        
        echo json_encode([
            'success' => true,
            'user' => [
                'uid' => $user['uid'] ?? '',
                'email' => $user['email'] ?? '',
                'displayName' => $user['displayName'] ?? ''
            ],
            'idToken' => $response['idToken'] ?? '',
            'refreshToken' => $response['refreshToken'] ?? '',
            'expiresIn' => $response['expiresIn'] ?? 3600
        ]);
        
    } catch (Exception $e) {
        error_log('Erro no login LevvFinn: ' . $e->getMessage());
        
        echo json_encode([
            'success' => false,
            'error' => 'Erro interno do servidor. Tente novamente mais tarde.'
        ]);
    }
}