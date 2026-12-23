# Cuentas para alquiler de maquinaria

Programa gratis para negocios de alquiler de maquinaria, transporte y materiales. Tiene dos partes:

- **Página pública**: tus máquinas con precio y un formulario para que el cliente arme su proforma.
- **Cuentas**: la parte privada, con clave. Ahí caen las proformas y llevás trabajos, clientes, pagos, diésel, proveedores y reportes.

Está en español y funciona en computadora y celular. Se instala en casi cualquier hosting con PHP: no hay que crear base de datos ni editar código.

![Resumen del mes](pantallas/resumen.png)

| | |
|---|---|
| ![Página pública](pantallas/pagina.png) | ![Trabajos por estado](pantallas/trabajos.png) |
| ![Detalle de un trabajo](pantallas/trabajo.png) | ![Banco de clientes](pantallas/clientes.png) |
| ![Comparador de proveedores](pantallas/proveedores.png) | ![Reporte del mes](pantallas/reportes.png) |

Los nombres y números de las imágenes son inventados.

## Qué hace

- **Proformas**: entran solas desde la página. No cuentan como dinero hasta que las aprobás.
- **Trabajos**: horómetro inicial y final, mínimo de horas, precio al cliente, costo del proveedor y ganancia.
- **Pagos y gastos**: abonos, saldo pendiente, banco, referencia y viáticos.
- **Documentos en PDF**: proforma, cuenta por cobrar, recibo con abonos y detalle para tu factura.
- **Clientes**: se guardan solos con su historial, lo que te han comprado y lo que deben.
- **Proveedores**: qué tienen, cuánto cobran, dónde están y cuál te conviene para cada obra.
- **Diésel**: consumo por kilómetro o por hora, y cuánto se lleva de cada trabajo.
- **Reportes**: utilidad, horas y gastos del mes, en pantalla, PDF y Excel.
- **Dos monedas**: la de tu país y el dólar. El impuesto y su porcentaje se configuran.

## Qué necesitás

- Un hosting con **PHP 8.0 o más nuevo** y la extensión **pdo_sqlite**, que casi siempre viene activa.
- **HTTPS**. Sin él, tu clave viaja sin protección.

## Instalarlo

1. En GitHub tocá **Code > Download ZIP** y descomprimilo.
2. Subí todo el contenido a la carpeta de tu página, normalmente `public_html`. También sirve una subcarpeta.
3. Revisá que la carpeta `datos` tenga permiso de escritura.
4. Abrí `https://tu-dominio.com/cuentas/` y **creá tu clave en ese momento**. La primera persona que entra es la que la crea.
5. Llená los **Ajustes**: nombre, WhatsApp, país, máquinas y precios. Los que vienen son de ejemplo.

Tu página pública queda en `https://tu-dominio.com/`.

### Probarlo en tu computadora

Con PHP instalado, abrí una terminal en la carpeta y escribí:

```
php -S localhost:8000
```

Después entrá a `http://localhost:8000/cuentas/`.

### Si tu servidor usa nginx

Nginx no lee los archivos `.htaccess`. Agregá esto a la configuración de tu sitio:

```nginx
location ~ /(datos|pruebas)/ { deny all; }
```

También podés guardar los datos fuera de la carpeta pública con la variable de entorno `CUENTAS_DATOS=/ruta/privada`.

## Fotos

Subí las fotos a la carpeta `fotos` y en Ajustes escribí su nombre, por ejemplo `fotos/retro.jpg`.

## Respaldos

- Cada día que usás Cuentas se guarda una copia en la carpeta `datos`. Quedan las últimas 14.
- Esas copias están en el mismo servidor. **Bajá una seguido** desde Ajustes > Descargar respaldo y guardala en otro lugar.
- Para mudarte de servidor, instalá de nuevo y usá Ajustes > Restaurar un respaldo.

## Si olvidás la clave

Subí un archivo vacío llamado `nueva-clave.txt` a la carpeta `datos` y abrí Cuentas enseguida. Te va a pedir una clave nueva y tus datos siguen ahí.

## Actualizar

Bajá un respaldo. Después reemplazá todos los archivos **menos las carpetas `datos` y `fotos`**.

## Límites

- Es para una sola empresa y una sola clave. No tiene usuarios con permisos distintos.
- No emite factura electrónica ni sustituye a tu contador.
- El texto usa el «vos» de Nicaragua.
- La distancia a los proveedores es aproximada.

## Para programadores

Sin dependencias que instalar ni pasos de compilación.

| Archivo | Qué es |
|---|---|
| `nucleo.php` | Base de datos SQLite, ajustes, sesión y seguridad |
| `api.php` | Todas las acciones del servidor, en JSON |
| `index.php`, `publico.js`, `publico.css` | Página pública |
| `cuentas/` | Parte privada. La guía del código está al inicio de `app.js` |
| `pruebas/prueba.py` | Prueba completa en un navegador, con Playwright |

Los errores y mejoras se reportan en **Issues**. No pongás ahí respaldos ni datos reales de clientes.

## Licencia

[MIT](LICENSE): podés usarlo, cambiarlo y venderlo, dejando el aviso de licencia. Se entrega sin garantía. Las librerías incluidas están en [TERCEROS.md](TERCEROS.md).
