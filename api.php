<?php
/** Servidor del programa. Todo entra por api.php?a=ACCION y sale en JSON. */
declare(strict_types=1);
require __DIR__ . '/nucleo.php';

$a = is_string($_GET['a'] ?? null) ? $_GET['a'] : '';
cabeceras(true);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    lee($a);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    falla(405, 'metodo');
}

// Solo se aceptan envíos hechos desde esta misma página.
$origen = parse_url($_SERVER['HTTP_ORIGIN'] ?? '', PHP_URL_HOST);
$mio = parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST);
if (!$origen || $origen !== $mio || stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
    falla(403, 'origen');
}
$tope = ['restaura' => 20_000_000, 'proforma' => 12_000][$a] ?? 300_000;
$crudo = file_get_contents('php://input', false, null, 0, $tope + 1);
if (strlen($crudo) > $tope) {
    falla(413, 'grande');
}
$o = json_decode($crudo, true);
if (!is_array($o)) {
    falla(400, 'datos');
}
escribe($a, $o, 'ip:' . ($_SERVER['REMOTE_ADDR'] ?? ''));

function lee(string $a): void
{
    if ($a === 'negocio.js') {
        header('Content-Type: text/javascript; charset=utf-8');
        echo 'window.NEGOCIO=' . json_encode(dentro() ? negocio() : negocioPublico(), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) . ';';
        exit;
    }
    if ($a === 'estado') {
        // Clave olvidada: quien puede subir archivos al servidor crea datos/nueva-clave.txt y vuelve a crearla.
        if (is_file(carpeta() . '/nueva-clave.txt') && @unlink(carpeta() . '/nueva-clave.txt')) {
            db()->exec("DELETE FROM conf WHERE k = 'clave'; DELETE FROM ses;");
        }
        responde(['activa' => conf('clave') !== '', 'dentro' => dentro()]);
    }
    if (!in_array($a, ['todo', 'respaldo'], true)) {
        falla(404, 'no existe');
    }
    if (!dentro()) {
        falla(401, 'entrar');
    }
    $r = array_fill_keys(COLECCIONES, []);
    foreach (consulta('SELECT c, id, d FROM doc ORDER BY t, id') as $f) {
        $r[$f['c']][] = ['id' => $f['id']] + json_decode($f['d'], true);
    }
    if ($a === 'respaldo') {
        responde(['programa' => 'cuentas-maquinaria', 'version' => VERSION, 'negocio' => negocio()] + $r);
    }
    respaldaHoy();
    responde($r);
}

function escribe(string $a, array $o, string $ip): void
{
    if ($a === 'proforma') {
        proforma($o, $ip);
    }
    if (in_array($a, ['crear', 'entrar', 'clave'], true)) {
        acceso($a, $o, $ip);
    }
    if (!dentro()) {
        falla(401, 'entrar');
    }
    switch ($a) {
        case 'salir':
            consulta('DELETE FROM ses WHERE h = ?', [hash('sha256', galleta())]);
            ponGalleta('', 1);
            responde(['ok' => 1]);
        case 'ajustes':
            conf('negocio', json_encode(limpiaNegocio(is_array($o['negocio'] ?? null) ? $o['negocio'] : []), JSON_UNESCAPED_UNICODE));
            responde(['ok' => 1]);
        case 'guarda':
        case 'borra':
            $c = $o['c'] ?? '';
            $id = $o['id'] ?? '';
            if (!in_array($c, COLECCIONES, true) || !idBueno($id)) {
                falla(400, 'datos');
            }
            if ($a === 'borra') {
                consulta('DELETE FROM doc WHERE c = ? AND id = ?', [$c, $id]);
            } elseif (is_array($o['d'] ?? null)) {
                guardaDoc($c, $id, $o['d']);
            } else {
                falla(400, 'datos');
            }
            responde(['ok' => 1]);
        case 'restaura':
            restaura($o);
    }
    falla(404, 'no existe');
}

function idBueno($id): bool
{
    return is_string($id) && (bool) preg_match('/^[\w-]{1,60}$/D', $id);
}

function guardaDoc(string $c, string $id, array $d): void
{
    unset($d['id']);
    consulta('INSERT INTO doc VALUES(?, ?, ?, ?) ON CONFLICT(c, id) DO UPDATE SET d = excluded.d', [$c, $id, json_encode((object) $d, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), time()]);
}

function acceso(string $a, array $o, string $ip): void
{
    $k = 'clave:' . $ip;
    if (usos($k, 900) >= 6) {
        falla(429, 'espera');
    }
    if ($a === 'clave' && !dentro()) {
        falla(401, 'entrar');
    }
    $p = is_string($o['clave'] ?? null) ? $o['clave'] : '';
    $n = is_string($o['nueva'] ?? null) ? $o['nueva'] : '';
    if ($a !== 'entrar' && (mb_strlen($n) < 10 || strlen($n) > 300)) {
        falla(400, 'corta');
    }
    if ($a === 'crear') {
        db()->exec('BEGIN IMMEDIATE');
        if (conf('clave') !== '') {
            db()->exec('ROLLBACK');
            falla(403, 'ya hay clave');
        }
        guardaClave($n);
        db()->exec('COMMIT');
    } else {
        if (!claveBuena($p)) {
            anotaUso($k);
            falla(403, 'clave');
        }
        if ($a === 'clave') {
            guardaClave($n);
        }
    }
    consulta('DELETE FROM uso WHERE k = ?', [$k]);
    abreSesion();
    responde(['ok' => 1]);
}

/** Proforma que pide un cliente. Los precios los pone el servidor, no el navegador del cliente. */
function proforma(array $o, string $ip): void
{
    $n = negocio();
    $t = fn($k, $l) => is_string($o[$k] ?? null) ? mb_substr(trim(preg_replace('/[\x00-\x08\x0B-\x1F]/', ' ', $o[$k])), 0, $l) : '';
    if ($t('apellido2', 9) !== '') {
        responde(['num' => 'OK']); // trampa para robots: una persona no ve ese campo
    }
    if (usos('pro:' . $ip, 3600) >= 15 || (int) consulta("SELECT COUNT(*) FROM doc WHERE c = 'trabajos' AND t > ?", [time() - 86400])->fetchColumn() > 500) {
        falla(429, 'espera');
    }
    $cli = $t('cli', 80);
    $tel = $t('tel', 30);
    $fecha = preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D', $t('fecha', 10), $f) && checkdate((int) $f[2], (int) $f[3], (int) $f[1]) ? $f[0] : date('Y-m-d');
    $pide = is_array($o['pide'] ?? null) ? array_slice($o['pide'], 0, 12) : [];
    if ($cli === '' || strlen(preg_replace('/\D/', '', $tel)) < 7 || !$pide) {
        falla(400, 'datos');
    }
    $linea = fn($tipo, $d, $q, $pv, $m, $min = '') => ['tipo' => $tipo, 'd' => $d, 'prov' => '', 'hi' => '', 'hf' => '', 'min' => $min, 'q' => $q, 'qc' => $q, 'pv' => $pv, 'pc' => '', 'mon' => $m, 'monc' => $m];
    $lin = [];
    foreach ($pide as $x) {
        $g = ($x['g'] ?? '') === 'maq' ? 'maquinas' : 'materiales';
        $q = min(500, max(1, round(numero($x['q'] ?? 1), 1)));
        foreach ($n[$g] as $y) {
            if ($y['n'] !== ($x['n'] ?? null)) {
                continue;
            }
            if ($g === 'maquinas') {
                $min = numero($y['min']) ?: 1;
                $lin[] = $linea('maq', $y['n'], max($q, $min), numero($y['p']), $y['m'], $min);
                if (numero($y['tra']) > 0) {
                    $lin[] = $linea('otro', 'Traslado de ' . mb_strtolower($y['n']), 1, numero($y['tra']), $y['m']);
                }
            } else {
                $lin[] = $linea('viaje', $y['n'], $q, numero($y['p']), $y['m']);
            }
            break;
        }
    }
    if (!$lin) {
        falla(400, 'datos');
    }
    $mapa = $t('mapa', 400);
    if (!preg_match('#^https://(maps\.google\.com|www\.google\.com/maps|maps\.app\.goo\.gl|goo\.gl/maps)[/?]#', $mapa)) {
        $mapa = '';
    }
    $nota = implode("\n", array_filter([$t('hora', 20) ? 'Hora: ' . $t('hora', 20) : '', $t('correo', 100) ? 'Correo: ' . $t('correo', 100) : '', $t('nota', 1000)]));
    db()->exec('BEGIN IMMEDIATE');
    $hoy = date('ymd');
    $u = (int) conf('serie-' . $hoy) + 1;
    db()->exec("DELETE FROM conf WHERE k LIKE 'serie-%'");
    conf('serie-' . $hoy, (string) $u);
    $num = $n['serie'] . '-' . $hoy . '-' . str_pad((string) $u, 3, '0', STR_PAD_LEFT);
    guardaDoc('trabajos', 'w' . bin2hex(random_bytes(8)), [
        'cli' => $cli, 'tel' => $tel, 'fecha' => $fecha, 'est' => 'Proforma', 'num' => $num, 'tc' => numero($n['cambio']) ?: 1, 'trab' => $t('trab', 200),
        'lugar' => $t('lugar', 200), 'mapa' => $mapa, 'iva' => !empty($o['iva']), 'ip' => numero($n['impuesto']), 'fac' => '', 'rec' => '', 'nota' => $nota,
        'ori' => 'Página web', 'web' => 1, 'lin' => $lin,
    ]);
    db()->exec('COMMIT');
    anotaUso('pro:' . $ip);
    responde(['num' => $num]);
}

/** Copia diaria dentro de la carpeta de datos. Se guardan las últimas 14. */
function respaldaHoy(): void
{
    $b = carpeta() . '/respaldo-' . secreto() . '-';
    $f = $b . date('Y-m-d') . '.db';
    if (is_file($f)) {
        return;
    }
    try {
        db()->exec('VACUUM INTO ' . db()->quote($f));
        @chmod($f, 0600);
        foreach (array_slice(array_reverse(glob($b . '*.db') ?: []), 14) as $v) {
            @unlink($v);
        }
    } catch (Throwable $e) {
        error_log('respaldo: ' . $e->getMessage());
    }
}

function restaura(array $o): void
{
    if (($o['programa'] ?? '') !== 'cuentas-maquinaria' || !is_array($o['negocio'] ?? null)) {
        falla(400, 'datos');
    }
    $n = limpiaNegocio($o['negocio']);
    foreach (COLECCIONES as $c) {
        foreach (is_array($o[$c] ?? null) ? $o[$c] : falla(400, 'datos') as $d) {
            if (!is_array($d) || !idBueno($d['id'] ?? null)) {
                falla(400, 'datos');
            }
        }
    }
    db()->exec('BEGIN IMMEDIATE');
    db()->exec('DELETE FROM doc');
    foreach (COLECCIONES as $c) {
        foreach ($o[$c] as $d) {
            guardaDoc($c, $d['id'], $d);
        }
    }
    conf('negocio', json_encode($n, JSON_UNESCAPED_UNICODE));
    db()->exec('COMMIT');
    responde(['ok' => 1]);
}
