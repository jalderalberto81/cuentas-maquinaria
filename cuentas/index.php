<?php
require __DIR__ . '/../nucleo.php';
cabeceras(true);
$n = negocio();
?>
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Cuentas · <?= e($n["nombre"]) ?></title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<link rel="stylesheet" href="estilo.css?v=<?= VERSION ?>">
</head>
<body>
<header><h1><?= e($n["nombre"]) ?></h1><nav aria-label="Secciones"><a href="#resumen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13h7V4H4zM13 20h7v-9h-7zM4 20h7v-4H4zM13 8h7V4h-7z"/></svg>Resumen</a><a href="#trabajos"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v12H4zM9 7V4h6v3M4 12h16"/></svg>Trabajos</a><a href="#clientes"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M16 4.5a4 4 0 0 1 0 7M18.5 14.5c2.3.8 3.5 2.7 3.5 5.5"/></svg>Clientes</a><a href="#movimientos"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v14M3 8l4-4 4 4M17 20V6M13 16l4 4 4-4"/></svg>Pagos</a><a href="#diesel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V5h9v15M3 20h13M8 9h3M14 11h3v6a1.5 1.5 0 0 0 3 0V9l-3-3"/></svg>Diésel</a><a href="#proveedores"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17V7h11v10M14 10h4l3 3v4M3 17h2m4 0h6"/><circle cx="7" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/></svg>Proveedores</a><a href="#reportes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/></svg>Reportes</a></nav></header>
<main id="m" aria-live="off"><p>Abriendo tus cuentas…</p></main>
<p id="msg" role="status" hidden></p>
<dialog id="hoja"></dialog>
<datalist id="dl-prov"></datalist><datalist id="dl-of"></datalist><datalist id="dl-cli"></datalist><datalist id="dl-desc"></datalist>
<footer class="pie"><button data-a="aj">Ajustes</button><button id="cam">Cambiar clave</button><button id="sal">Salir</button></footer>
<dialog id="pu"><form id="pf"><h2 id="pt1">Entrar</h2><p class="s" id="pi"></p><input type="text" name="username" value="cuentas" autocomplete="username" hidden><label id="pv">Clave<input id="p1" type="password" autocomplete="current-password"></label><div id="pn" hidden><label>Clave nueva, de 10 letras o más<input id="p2" type="password" autocomplete="new-password"></label><label>Repetí la clave nueva<input id="p3" type="password" autocomplete="new-password"></label></div><p id="pe" class="bad" role="alert"></p><div class="bar" style="margin:0"><button class="p" id="pb">Entrar</button><button type="button" id="pca" hidden>Volver</button></div></form></dialog>
<script src="../api.php?a=negocio.js&amp;v=<?= time() ?>"></script>
<script src="app.js?v=<?= VERSION ?>"></script>
</body>
</html>
