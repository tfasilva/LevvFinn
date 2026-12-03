<?php
/**
 * LevvFinn - Criação de usuários (Firebase Admin via REST, sem bibliotecas)
 * Requer um service account JSON em firebase/service-account.json (NUNCA versionar).
 *
 * Fluxo:
 *  - Autorização: header "Authorization: Bearer <idToken>" do usuário logado.
 *  - Permissão: root cria admin; admin cria funcionario.
 *  - Cria o usuário no Firebase Auth e grava o papel em usuarios/{uid}.
 */

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Método não permitido']);
    exit;
}

$config = require __DIR__ . '/../firebase/config.php';
$projectId = $config['projectId'];

$serviceAccountPath = __DIR__ . '/../firebase/service-account.json';
if (!file_exists($serviceAccountPath)) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Service account não configurado no servidor.']);
    exit;
}
$sa = json_decode(file_get_contents($serviceAccountPath), true);

// 1) Verifica o token do chamador
$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
if (!preg_match('/Bearer\s+(.+)/', $authHeader, $m)) {
    http_response_code(401);
    echo json_encode(['success' => false, 'error' => 'Token não informado']);
    exit;
}
$idToken = $m[1];
$tokenInfo = json_decode(file_get_contents("https://oauth2.googleapis.com/tokeninfo?idToken=" . urlencode($idToken)), true);
if (!isset($tokenInfo['sub'])) {
    http_response_code(401);
    echo json_encode(['success' => false, 'error' => 'Token inválido']);
    exit;
}
$callerUid = $tokenInfo['sub'];
$callerEmail = $tokenInfo['email'] ?? '';

// 2) Access token do service account
$accessToken = getAccessToken($sa);
if (!$accessToken) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Falha ao obter access token']);
    exit;
}

// 3) Papel do chamador
$callerRole = getFirestoreField($projectId, $accessToken, 'usuarios', $callerUid, 'role');
if ($callerRole === 'root') {
    $allowed = ['admin', 'funcionario'];
} elseif ($callerRole === 'admin') {
    $allowed = ['funcionario'];
} else {
    http_response_code(403);
    echo json_encode(['success' => false, 'error' => 'Sem permissão para criar usuários']);
    exit;
}

// 4) Entrada
$in = json_decode(file_get_contents('php://input'), true);
$nome = trim($in['nome'] ?? '');
$email = trim($in['email'] ?? '');
$senha = $in['senha'] ?? '';
$role = $in['role'] ?? 'funcionario';

if (!$nome || !$email || strlen($senha) < 6) {
    http_response_code(422);
    echo json_encode(['success' => false, 'error' => 'Dados inválidos (senha mínima 6)']);
    exit;
}
if (!in_array($role, $allowed, true)) {
    http_response_code(403);
    echo json_encode(['success' => false, 'error' => 'Papel não permitido para o chamador']);
    exit;
}

// 5) Cria no Firebase Auth
$createUrl = "https://identitytoolkit.googleapis.com/v1/projects/{$projectId}/accounts";
$payload = json_encode(['email' => $email, 'password' => $senha, 'displayName' => $nome]);
$ch = curl_init($createUrl);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'Authorization: Bearer ' . $accessToken
    ],
    CURLOPT_POSTFIELDS => $payload
]);
$resp = json_decode(curl_exec($ch), true);
$http = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($http !== 200 || !isset($resp['localId'])) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => $resp['error']['message'] ?? 'Erro ao criar usuário']);
    exit;
}
$newUid = $resp['localId'];

// 6) Grava papel no Firestore
$empresaId = $callerRole === 'admin' ? getFirestoreField($projectId, $accessToken, 'usuarios', $callerUid, 'empresaId') : ($in['empresaId'] ?? null);
setFirestoreDoc($projectId, $accessToken, 'usuarios', $newUid, [
    'uid' => $newUid,
    'nome' => $nome,
    'email' => $email,
    'role' => $role,
    'empresaId' => $empresaId,
    'ativo' => true,
    'criadoEm' => date('c')
]);

echo json_encode(['success' => true, 'uid' => $newUid, 'role' => $role]);

// ===================== Helpers =====================
function getAccessToken(array $sa) {
    $now = time();
    $header = base64url(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
    $claim = base64url(json_encode([
        'iss' => $sa['client_email'],
        'scope' => 'https://www.googleapis.com/auth/firebase https://www.googleapis.com/auth/datastore',
        'aud' => 'https://oauth2.googleapis.com/token',
        'iat' => $now,
        'exp' => $now + 3600
    ]));
    $signingInput = $header . '.' . $claim;
    openssl_sign($signingInput, $sig, $sa['private_key'], 'SHA256');
    $jwt = $signingInput . '.' . base64url($sig);

    $ch = curl_init('https://oauth2.googleapis.com/token');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query([
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            'assertion' => $jwt
        ])
    ]);
    $r = json_decode(curl_exec($ch), true);
    curl_close($ch);
    return $r['access_token'] ?? null;
}

function base64url($data) {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function fsUrl($projectId, $docId) {
    return "https://firestore.googleapis.com/v1/projects/{$projectId}/databases/(default)/documents/{$docId}";
}

function getFirestoreField($projectId, $token, $col, $docId, $field) {
    $url = fsUrl($projectId, "$col/$docId") . '?alt=json';
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $token]]);
    $r = json_decode(curl_exec($ch), true);
    curl_close($ch);
    return $r['fields'][$field]['stringValue'] ?? null;
}

function setFirestoreDoc($projectId, $token, $col, $docId, array $data) {
    $fields = [];
    foreach ($data as $k => $v) {
        if (is_bool($v)) $fields[$k] = ['booleanValue' => $v];
        else $fields[$k] = ['stringValue' => (string)$v];
    }
    $url = fsUrl($projectId, "$col/$docId") . '?documentId=' . urlencode($docId);
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => 'PATCH',
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $token],
        CURLOPT_POSTFIELDS => json_encode(['fields' => $fields])
    ]);
    curl_exec($ch);
    curl_close($ch);
}