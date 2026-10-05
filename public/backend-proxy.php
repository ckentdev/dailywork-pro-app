<?php

/**
 * Forwards /auth, /sanctum, and /storage from the public site to the Laravel API.
 * The Hostinger site already proxies /api. These paths must use the same host so
 * the session cookie set during Google sign-in is sent on later /api requests.
 */

declare(strict_types=1);

const BACKEND_ORIGIN = 'https://api.dailywork.pro';

$path = $_GET['__path'] ?? '';
if (!is_string($path) || !preg_match('#^/(auth|sanctum|storage)(/|$)#', $path)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=UTF-8');
    echo 'Not found';
    exit;
}

if (str_contains($path, '..') || str_contains($path, '\\') || str_contains($path, "\0")) {
    http_response_code(400);
    header('Content-Type: text/plain; charset=UTF-8');
    echo 'Bad request';
    exit;
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if (!in_array($method, ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], true)) {
    http_response_code(405);
    header('Allow: GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
    exit;
}

$query = $_SERVER['QUERY_STRING'] ?? '';
$query = preg_replace('/(?:^|&)__path=[^&]*/', '', $query) ?? '';
$query = trim($query, '&');
$url = BACKEND_ORIGIN.$path.($query !== '' ? '?'.$query : '');

$skip = [
    'host' => true,
    'connection' => true,
    'content-length' => true,
    'transfer-encoding' => true,
    'keep-alive' => true,
    'upgrade' => true,
    'proxy-connection' => true,
    'te' => true,
    'trailer' => true,
];

$headers = [];
$incoming = function_exists('getallheaders') ? getallheaders() : [];
if (!is_array($incoming)) {
    $incoming = [];
}
foreach ($incoming as $name => $value) {
    if (!is_string($name) || !is_string($value)) {
        continue;
    }
    if (isset($skip[strtolower($name)])) {
        continue;
    }
    $headers[] = $name.': '.$value;
}
$headers[] = 'X-Forwarded-Host: '.($_SERVER['HTTP_HOST'] ?? 'dailywork.pro');
$headers[] = 'X-Forwarded-Proto: https';

$ch = curl_init($url);
if ($ch === false) {
    http_response_code(502);
    header('Content-Type: application/json');
    echo '{"message":"Could not reach the Dailywork API."}';
    exit;
}

curl_setopt_array($ch, [
    CURLOPT_CUSTOMREQUEST => $method,
    CURLOPT_HTTPHEADER => $headers,
    CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_ENCODING => '',
    CURLOPT_HEADER => false,
    CURLOPT_RETURNTRANSFER => false,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_TIMEOUT => 30,
]);

if (!in_array($method, ['GET', 'HEAD'], true)) {
    curl_setopt($ch, CURLOPT_POSTFIELDS, file_get_contents('php://input') ?: '');
}

$drop = [
    'transfer-encoding' => true,
    'content-encoding' => true,
    'content-length' => true,
    'connection' => true,
];

curl_setopt($ch, CURLOPT_HEADERFUNCTION, static function ($curl, string $header) use ($drop): int {
    $length = strlen($header);
    $line = trim($header);
    if ($line === '') {
        return $length;
    }
    if (preg_match('#^HTTP/\d(?:\.\d)?\s+(\d+)#i', $line, $match) === 1) {
        http_response_code((int) $match[1]);
        return $length;
    }

    [$name, $value] = array_pad(explode(':', $line, 2), 2, '');
    $name = trim($name);
    $value = trim($value);
    $lower = strtolower($name);
    if ($name === '' || isset($drop[$lower])) {
        return $length;
    }
    if ($lower === 'set-cookie') {
        $value = preg_replace('/;\s*domain=[^;]*/i', '', $value) ?? $value;
        header('Set-Cookie: '.$value, false);
        return $length;
    }
    header($name.': '.$value, true);
    return $length;
});

curl_setopt($ch, CURLOPT_WRITEFUNCTION, static function ($curl, string $body): int {
    echo $body;
    return strlen($body);
});

if (curl_exec($ch) === false) {
    if (!headers_sent()) {
        http_response_code(502);
        header('Content-Type: application/json');
    }
    echo '{"message":"Could not reach the Dailywork API."}';
}

curl_close($ch);
