<?php
/**
 * Núcleo: base de datos, configuración del negocio, sesión y utilidades.
 * No hay que editar este archivo para usar el programa: todo se configura en Cuentas > Ajustes.
 */
declare(strict_types=1);

const VERSION = '1.0.0';
const COLECCIONES = ['trabajos', 'movs', 'provs', 'clis'];
const DIAS_SESION = 30;

error_reporting(E_ALL);
ini_set('display_errors', '0');

/** Carpeta de datos. Se puede sacar de la carpeta pública con la variable de entorno CUENTAS_DATOS. */
function carpeta(): string
{
    $c = getenv('CUENTAS_DATOS') ?: __DIR__ . '/datos';
    if (!is_dir($c) && !@mkdir($c, 0700, true)) {
        http_response_code(500);
        exit('No se pudo crear la carpeta de datos. Revisá los permisos.');
    }
    return $c;
}

/** Nombre secreto de la base: aunque el servidor ignore .htaccess, nadie puede adivinar el archivo. */
function secreto(): string
{
    static $s = null;
    if ($s !== null) {
        return $s;
    }
    $f = carpeta() . '/llave.php';
    if (!is_file($f)) {
        $h = @fopen($f, 'x');
        if ($h) {
            fwrite($h, "<?php\nreturn '" . bin2hex(random_bytes(16)) . "';\n");
            fclose($h);
            @chmod($f, 0600);
        }
    }
    $s = is_file($f) ? include $f : null;
    if (!is_string($s) || !preg_match('/^[a-f0-9]{32}$/', $s)) {
        http_response_code(500);
        exit('No se pudo escribir en la carpeta "datos". Dale permiso de escritura y recargá la página.');
    }
    return $s;
}

function db(): PDO
{
    static $db = null;
    if ($db) {
        return $db;
    }
    $f = carpeta() . '/cuentas-' . secreto() . '.db';
    $db = new PDO('sqlite:' . $f, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    @chmod($f, 0600);
    $db->exec('PRAGMA busy_timeout=5000');
    $db->exec('CREATE TABLE IF NOT EXISTS doc(c TEXT, id TEXT, d TEXT, t INTEGER, PRIMARY KEY(c, id));
        CREATE TABLE IF NOT EXISTS conf(k TEXT PRIMARY KEY, v TEXT);
        CREATE TABLE IF NOT EXISTS ses(h TEXT PRIMARY KEY, t INTEGER);
        CREATE TABLE IF NOT EXISTS uso(k TEXT, t INTEGER);
        CREATE INDEX IF NOT EXISTS uso_k ON uso(k, t);');
    return $db;
}

function consulta(string $sql, array $p = []): PDOStatement
{
    $q = db()->prepare($sql);
    $q->execute($p);
    return $q;
}

function conf(string $k, ?string $v = null): string
{
    if ($v !== null) {
        consulta('INSERT OR REPLACE INTO conf VALUES(?, ?)', [$k, $v]);
        return $v;
    }
    $r = consulta('SELECT v FROM conf WHERE k = ?', [$k])->fetchColumn();
    return $r === false ? '' : (string) $r;
}

/** Ajustes de ejemplo. Son inventados: cada quien pone los suyos desde la pantalla de Ajustes. */
function ejemplo(): array
{
    $m = fn($n, $p, $g1, $g2, $low, $cam, $d) => ['n' => $n, 'p' => $p, 'm' => 'U', 'min' => '4', 'tra' => '', 'g1' => $g1, 'g2' => $g2, 'camion' => $cam, 'lowboy' => $low, 'd' => $d, 'f' => ''];
    return [
        'listo' => false, 'nombre' => 'Mi empresa de maquinaria', 'lema' => 'Alquiler de maquinaria con operador', 'tel' => '', 'correo' => '',
        'firma' => '', 'ruc' => '', 'web' => '', 'zona' => '', 'moneda' => 'C$', 'cambio' => '36.65', 'impuestoNombre' => 'IVA', 'impuesto' => '15',
        'prefijo' => '505', 'digitos' => '8', 'combustible' => '44', 'minimo' => '4', 'serie' => 'PRO', 'horario' => '',
        'maquinas' => [
            $m('Minicargador', '40', '1.2', '1.8', false, '0', 'Limpieza, carga y nivelación en espacios pequeños'),
            $m('Retroexcavadora', '50', '2', '3', false, '0', 'Zanjas, fosas, excavación y carga'),
            $m('Motoniveladora', '80', '2.1', '3.5', true, '0', 'Caminos, terrazas y nivelación'),
            $m('Excavadora', '80', '2.4', '4.9', true, '0', 'Excavación profunda y movimiento de tierra'),
            $m('Compactadora', '60', '2.5', '4', true, '0', 'Compactación de bases y terrazas'),
        ],
        'materiales' => [['n' => 'Arena, viaje de 8 m³', 'p' => '150', 'm' => 'U'], ['n' => 'Desalojo de tierra, por viaje', 'p' => '80', 'm' => 'U']],
        'camiones' => [['n' => 'Camión plataforma']],
        'cuentas' => [['n' => 'Banco en moneda local', 'm' => 'C'], ['n' => 'Banco en dólares', 'm' => 'U']],
        'bancos' => [], 'zonas' => [],
    ];
}

function negocio(): array
{
    static $n = null;
    if ($n === null) {
        $g = json_decode(conf('negocio'), true);
        $n = is_array($g) ? array_merge(ejemplo(), $g) : ejemplo();
        if ($n['horario'] && in_array($n['horario'], timezone_identifiers_list(DateTimeZone::ALL_WITH_BC), true)) {
            date_default_timezone_set($n['horario']);
        }
    }
    return $n;
}

/** Lo único que ve quien no ha entrado: nada de bancos, camiones, consumo ni costos. */
function negocioPublico(): array
{
    $n = negocio();
    $n['cuentas'] = $n['bancos'] = $n['camiones'] = $n['zonas'] = [];
    $n['combustible'] = $n['firma'] = '';
    foreach ($n['maquinas'] as &$m) {
        $m = array_merge($m, ['g1' => '', 'g2' => '', 'camion' => '0', 'lowboy' => false]);
    }
    return $n;
}

/** Revisa los ajustes que manda el navegador y deja solo los campos conocidos. */
function limpiaNegocio(array $x): array
{
    $t = fn($v, int $l = 200) => is_scalar($v) ? mb_substr(trim((string) $v), 0, $l) : '';
    $e = ejemplo();
    $n = ['listo' => true];
    foreach (['nombre', 'lema', 'tel', 'correo', 'firma', 'ruc', 'web', 'zona', 'moneda', 'cambio', 'impuestoNombre', 'impuesto', 'prefijo', 'digitos', 'combustible', 'minimo', 'serie', 'horario'] as $k) {
        $n[$k] = $t($x[$k] ?? '');
    }
    if ($n['nombre'] === '' || (float) $n['cambio'] <= 0) {
        falla(400, 'datos');
    }
    $n['serie'] = preg_replace('/[^A-Z0-9]/', '', strtoupper($n['serie'])) ?: 'PRO';
    $n['moneda'] = $n['moneda'] ?: '$';
    $campos = ['maquinas' => array_keys($e['maquinas'][0]), 'materiales' => ['n', 'p', 'm'], 'camiones' => ['n'], 'cuentas' => ['n', 'm'], 'zonas' => ['n', 'lat', 'lon']];
    foreach ($campos as $g => $ks) {
        $n[$g] = [];
        foreach (array_slice(is_array($x[$g] ?? null) ? array_values($x[$g]) : [], 0, 200) as $f) {
            if (!is_array($f) || $t($f['n'] ?? '') === '') {
                continue;
            }
            $o = [];
            foreach ($ks as $k) {
                $o[$k] = $k === 'lowboy' ? !empty($f[$k]) : $t($f[$k] ?? '');
            }
            if (isset($o['m'])) {
                $o['m'] = $o['m'] === 'U' ? 'U' : 'C';
            }
            if (isset($o['f']) && !preg_match('#^fotos/[\w.-]+$#', $o['f'])) {
                $o['f'] = '';
            }
            $n[$g][] = $o;
        }
    }
    $n['bancos'] = array_values(array_filter(array_map(fn($b) => $t($b, 80), array_slice(is_array($x['bancos'] ?? null) ? $x['bancos'] : [], 0, 60))));
    return $n;
}

/* ---------- Sesión ---------- */

function galleta(): string
{
    $k = $_COOKIE['cuentas'] ?? '';
    return is_string($k) && preg_match('/^[a-f0-9]{64}$/', $k) ? $k : '';
}

function dentro(): bool
{
    $k = galleta();
    return $k !== '' && (bool) consulta('SELECT 1 FROM ses WHERE h = ? AND t > ?', [hash('sha256', $k), time()])->fetchColumn();
}

function ponGalleta(string $v, int $hasta): void
{
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    setcookie('cuentas', $v, ['expires' => $hasta, 'path' => rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
}

function abreSesion(): void
{
    $k = bin2hex(random_bytes(32));
    $fin = time() + DIAS_SESION * 86400;
    consulta('DELETE FROM ses WHERE t < ?', [time()]);
    consulta('INSERT INTO ses VALUES(?, ?)', [hash('sha256', $k), $fin]);
    ponGalleta($k, $fin);
}

function guardaClave(string $p): void
{
    conf('clave', password_hash(base64_encode(hash('sha256', $p, true)), PASSWORD_DEFAULT));
    db()->exec('DELETE FROM ses');
}

function claveBuena(string $p): bool
{
    $g = conf('clave');
    return $g !== '' && password_verify(base64_encode(hash('sha256', $p, true)), $g);
}

/** Cuenta usos recientes de una llave (por IP). Sirve para frenar intentos de clave y abusos del formulario. */
function usos(string $k, int $seg): int
{
    consulta('DELETE FROM uso WHERE t < ?', [time() - 86400]);
    return (int) consulta('SELECT COUNT(*) FROM uso WHERE k = ? AND t > ?', [$k, time() - $seg])->fetchColumn();
}

function anotaUso(string $k): void
{
    consulta('INSERT INTO uso VALUES(?, ?)', [$k, time()]);
}

/* ---------- Respuestas ---------- */

function cabeceras(bool $privada = false): void
{
    header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    if ($privada) {
        header('Cache-Control: no-store');
        header('X-Robots-Tag: noindex');
    }
}

function responde(array $o, int $c = 200): void
{
    http_response_code($c);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($o, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function falla(int $c, string $e): void
{
    responde(['error' => $e], $c);
}

function e($s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
}

function numero($v): float
{
    return is_scalar($v) ? (float) str_replace(',', '', (string) $v) : 0.0;
}

/** Número de WhatsApp completo, con el código del país si hace falta. */
function whatsapp(string $t): string
{
    $n = negocio();
    $d = preg_replace('/\D/', '', $t);
    return strlen($d) < 7 ? '' : (strlen($d) <= ((int) $n['digitos'] ?: 8) ? preg_replace('/\D/', '', $n['prefijo']) . $d : $d);
}
