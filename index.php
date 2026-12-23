<?php
/** Página pública: máquinas, precios y formulario de proforma. Sale de lo que se pone en Cuentas > Ajustes. */
declare(strict_types=1);
require __DIR__ . '/nucleo.php';
cabeceras();
$n = negocio();
$wa = whatsapp($n['tel']);
$tc = numero($n['cambio']) ?: 1;
$plata = function (array $x) use ($n, $tc): array {
    $p = numero($x['p']);
    $l = $x['m'] === 'U' ? $p * $tc : $p;
    $f = fn($v) => number_format($v, fmod(round($v, 2), 1.0) ? 2 : 0);
    return $x['m'] === 'U' && $tc != 1.0 ? ['$' . $f($p), $n['moneda'] . $f($l)] : [$n['moneda'] . $f($l), ''];
};
?>
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title><?= e($n['nombre'] . ($n['lema'] ? ' · ' . $n['lema'] : '')) ?></title>
<meta name="description" content="<?= e(implode('. ', array_filter([$n['lema'], $n['zona'], 'Precios por hora y proforma en línea']))) ?>">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="publico.css?v=<?= VERSION ?>">
</head>
<body>
<header class="cab"><div class="an"><b class="marca"><?= e($n['nombre']) ?></b><nav aria-label="Secciones"><a href="#maquinas">Máquinas</a><?php if ($n['materiales']): ?><a href="#materiales">Materiales</a><?php endif ?><a href="#proforma">Proforma</a></nav><?php if ($wa): ?><a class="bo" href="https://wa.me/<?= e($wa) ?>" target="_blank" rel="noopener">WhatsApp</a><?php endif ?></div></header>
<main>
<section class="he"><div class="an"><h1><?= e($n['lema'] ?: $n['nombre']) ?></h1><p><?= $n['zona'] ? 'Trabajamos en ' . e($n['zona']) . '. ' : '' ?>Escogé lo que necesitás, mirá el precio y mandanos tu proforma.</p><a class="bo" href="#proforma">Pedir proforma</a></div></section>
<section class="an" id="maquinas"><h2>Máquinas</h2><div class="gr">
<?php foreach ($n['maquinas'] as $m): [$p, $l] = $plata($m); ?>
<article class="ta"><?php if ($m['f']): ?><img src="<?= e($m['f']) ?>" alt="<?= e($m['n']) ?>" loading="lazy"><?php endif ?><div><h3><?= e($m['n']) ?></h3><p class="s"><?= e($m['d']) ?></p><p class="pr"><?= $m['p'] !== '' ? '<b>' . e($p) . '</b> por hora' . ($l ? '<small>' . e($l) . '</small>' : '') : '<b>A cotizar</b>' ?></p><p class="s">Mínimo <?= e($m['min'] ?: 1) ?> horas. <?= numero($m['tra']) > 0 ? 'Traslado: ' . e($plata(['p' => $m['tra'], 'm' => $m['m']])[0]) . '.' : 'El traslado se cotiza según el lugar.' ?></p><button type="button" data-mas="maq" data-n="<?= e($m['n']) ?>">Agregar</button></div></article>
<?php endforeach ?>
</div></section>
<?php if ($n['materiales']): ?>
<section class="an" id="materiales"><h2>Materiales y viajes</h2><ul class="li">
<?php foreach ($n['materiales'] as $m): [$p, $l] = $plata($m); ?>
<li><span><b><?= e($m['n']) ?></b></span><span class="pr"><?= $m['p'] !== '' ? '<b>' . e($p) . '</b>' . ($l ? '<small>' . e($l) . '</small>' : '') : '<b>A cotizar</b>' ?></span><button type="button" data-mas="mat" data-n="<?= e($m['n']) ?>">Agregar</button></li>
<?php endforeach ?>
</ul></section>
<?php endif ?>
<section class="an" id="proforma"><h2>Tu proforma</h2><div class="do">
<div class="re" id="re" aria-live="polite"></div>
<form id="fo" novalidate>
<label>Nombre<input name="cli" autocomplete="name" maxlength="80" required></label>
<label>WhatsApp o teléfono<input name="tel" type="tel" autocomplete="tel" maxlength="30" required></label>
<label>Fecha del trabajo<input name="fecha" type="date" required></label>
<label>Hora<input name="hora" type="time"></label>
<label class="w">Qué trabajo es<input name="trab" maxlength="200" placeholder="Zanja de 50 metros, limpieza de terreno"></label>
<label class="w">Lugar<input name="lugar" maxlength="200" placeholder="Barrio, ciudad y una referencia"></label>
<label class="w">Enlace de Google Maps (opcional)<span class="fi"><input name="mapa" maxlength="400" inputmode="url"><button type="button" id="ub">Usar mi ubicación</button></span></label>
<label class="w">Algo más<textarea name="nota" rows="3" maxlength="1000"></textarea></label>
<label class="w ch"><input type="checkbox" name="iva"> Necesito factura (se suma <?= e($n['impuestoNombre']) ?> del <?= e($n['impuesto']) ?>%)</label>
<label class="no" aria-hidden="true">No llenar<input name="apellido2" tabindex="-1" autocomplete="off"></label>
<p id="er" class="w er" role="alert"></p>
<button class="bo w" id="en">Enviar proforma</button>
</form></div></section>
</main>
<footer><div class="an"><b><?= e($n['nombre']) ?></b><span><?= e(implode(' · ', array_filter([$n['tel'], $n['correo'], $n['zona']]))) ?></span></div></footer>
<script src="api.php?a=negocio.js&amp;v=<?= time() ?>"></script>
<script src="publico.js?v=<?= VERSION ?>"></script>
</body>
</html>
