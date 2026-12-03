<?php
declare(strict_types=1);

/**
 * LevFin V2 - Roteador Principal + API Gateway
 */

define('LEVFIN_ROOT', __DIR__);

foreach ([
    LEVFIN_ROOT . '/config/config.php',
    LEVFIN_ROOT . '/config/security.php',
    LEVFIN_ROOT . '/src/response.php',
    LEVFIN_ROOT . '/src/db.php',
    LEVFIN_ROOT . '/src/auth.php',
    LEVFIN_ROOT . '/src/auditoria.php',
] as $file) {
    if (is_file($file)) {
        require_once $file;
    }
}

if (!function_exists('jsonResponse')) {
    function jsonResponse(array $payload, int $statusCode = 200): never
    {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }
}

if (!headers_sent()) {
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header("Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://vlibras.gov.br; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self';");
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
    }
}

if (session_status() !== PHP_SESSION_ACTIVE) {
    $isHttps = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'domain' => '',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();
}

if (empty($_SESSION['csrf_token'])) {
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}

$requestUri = $_SERVER['REQUEST_URI'] ?? '/';
$path = parse_url($requestUri, PHP_URL_PATH) ?: '/';
$scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '')), '/');

if ($scriptDir !== '' && $scriptDir !== '/' && str_starts_with($path, $scriptDir)) {
    $path = substr($path, strlen($scriptDir));
}
$path = '/' . ltrim($path, '/');

if ($path === '/index.php' && !empty($_GET['route'])) {
    $path = '/' . ltrim((string) $_GET['route'], '/');
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

const ALLOWED_API_MODULES = [
    'auth' => 'auth',
    'dashboard' => 'dashboard',
    'contas-pagar' => 'contas_pagar',
    'contas_pagar' => 'contas_pagar',
    'contas-receber' => 'contas_receber',
    'contas_receber' => 'contas_receber',
    'fluxo-caixa' => 'fluxo_caixa',
    'fluxo_caixa' => 'fluxo_caixa',
    'conta-corrente' => 'conta_corrente',
    'conta_corrente' => 'conta_corrente',
    'gestao' => 'gestao',
    'relatorios' => 'relatorios',
    'documentos' => 'documentos',
    'usuarios' => 'usuarios',
    'empresas' => 'empresas',
    'auditoria' => 'auditoria',
];

const PUBLIC_API_ROUTES = [
    'auth/login',
    'auth/csrf',
];

function verifyCsrfToken(): bool
{
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $bodyToken = $_POST['csrf_token'] ?? '';

    if ($headerToken === '' && $bodyToken === '') {
        $rawInput = file_get_contents('php://input');
        if ($rawInput !== false && $rawInput !== '') {
            $decoded = json_decode($rawInput, true);
            if (is_array($decoded) && !empty($decoded['csrf_token'])) {
                $bodyToken = (string)$decoded['csrf_token'];
            }
        }
    }

    $provided = $headerToken !== '' ? $headerToken : $bodyToken;
    $expected = (string) ($_SESSION['csrf_token'] ?? '');

    return $provided !== '' && $expected !== '' && hash_equals($expected, $provided);
}

function currentAuthContext(): ?array
{
    if (empty($_SESSION['usuario_id']) || empty($_SESSION['nivel'])) {
        return null;
    }

    return [
        'usuario_id' => (int) $_SESSION['usuario_id'],
        'empresa_id' => isset($_SESSION['empresa_id']) && $_SESSION['empresa_id'] !== null
            ? (int) $_SESSION['empresa_id']
            : null,
        'nivel' => (string) $_SESSION['nivel'],
        'nome' => (string) ($_SESSION['nome'] ?? ''),
        'email' => (string) ($_SESSION['email'] ?? ''),
    ];
}

if ($path === '/api' || str_starts_with($path, '/api/')) {
    if ($method === 'OPTIONS') {
        http_response_code(204);
        exit;
    }

    $trimmed = trim(substr($path, 4), '/');
    $segments = $trimmed === '' ? [] : explode('/', $trimmed);
    $rawModule = strtolower($segments[0] ?? '');
    $action = $segments[1] ?? ($_GET['action'] ?? 'index');
    $resourceId = $segments[2] ?? ($_GET['id'] ?? null);

    if ($rawModule === 'csrf' || ($rawModule === 'auth' && $action === 'csrf')) {
        jsonResponse([
            'ok' => true,
            'csrf_token' => $_SESSION['csrf_token'],
        ]);
    }

    if (!isset(ALLOWED_API_MODULES[$rawModule])) {
        jsonResponse([
            'ok' => false,
            'error' => 'Endpoint de API não encontrado.',
        ], 404);
    }

    $moduleSlug = ALLOWED_API_MODULES[$rawModule];
    $routeKey = $moduleSlug . '/' . $action;
    $authCtx = currentAuthContext();

    if (!in_array($routeKey, PUBLIC_API_ROUTES, true) && $authCtx === null) {
        jsonResponse([
            'ok' => false,
            'error' => 'Não autenticado.',
        ], 401);
    }

    if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true) && $routeKey !== 'auth/login') {
        if (!verifyCsrfToken()) {
            jsonResponse([
                'ok' => false,
                'error' => 'Token CSRF inválido ou ausente.',
            ], 419);
        }
    }

    if ($authCtx !== null && $authCtx['nivel'] !== 'root' && empty($authCtx['empresa_id'])) {
        jsonResponse([
            'ok' => false,
            'error' => 'Usuário sem empresa vinculada.',
        ], 403);
    }

    // despacho para controllers (placeholder)
    jsonResponse(['ok' => true, 'module' => $moduleSlug, 'action' => $action, 'id' => $resourceId]);
}

// Views estáticas: apenas index.php básico
if ($path === '/' || $path === '/index.php') {
    if (is_file(__DIR__ . '/index.html')) {
        readfile(__DIR__ . '/index.html');
        exit;
    }
}

http_response_code(404);
echo 'Not Found';