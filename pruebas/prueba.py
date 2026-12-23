"""Prueba completa en un navegador, con datos inventados y una carpeta de datos temporal.

    pip install playwright && playwright install chromium
    python3 pruebas/prueba.py
"""
import json, os, re, subprocess, sys, tempfile, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
U = 'http://localhost:8099/'
DATOS = tempfile.mkdtemp()
FOTOS = os.environ.get('CAPTURAS')
srv = subprocess.Popen(['php', '-S', 'localhost:8099', '-t', RAIZ], env={**os.environ, 'CUENTAS_DATOS': DATOS, 'PHP_CLI_SERVER_WORKERS': '4'}, stdout=subprocess.DEVNULL, stderr=open(DATOS + '/php.log', 'w'))
time.sleep(1.5)
bien = mal = 0

def T(n, c, x=''):
    global bien, mal
    bien, mal = bien + bool(c), mal + (not c)
    print('BIEN ' if c else 'MAL  ', n, '' if c else '-> ' + str(x)[:400])

def pide(a, o=None, h=None, met=None):
    r = urllib.request.Request(U + 'api.php?a=' + a, None if o is None else json.dumps(o).encode(), {'Origin': 'http://localhost:8099', 'Content-Type': 'application/json', **(h or {})}, method=met)
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r) as q:
            return q.status, q.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()

try:
    T('sin clave no entrega datos', pide('todo')[0] == 401 and pide('respaldo')[0] == 401)
    T('sin clave no guarda', pide('guarda', {'c': 'movs', 'id': 'a', 'd': {}})[0] == 401 and pide('ajustes', {'negocio': {}})[0] == 401 and pide('restaura', {})[0] == 401)
    T('rechaza otros sitios', pide('crear', {'nueva': 'x' * 12}, {'Origin': 'https://otro.com'})[0] == 403)
    with sync_playwright() as p:
        b = p.chromium.launch()
        c = b.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark', accept_downloads=True, locale='es-NI', timezone_id='America/Managua')
        g = c.new_page(); g.set_default_timeout(6000)
        er = []; g.on('pageerror', lambda e: er.append(str(e))); g.on('console', lambda m: m.type == 'error' and '40' not in m.text and er.append(m.text))
        W = lambda n=350: g.wait_for_timeout(n)
        tx = lambda s: re.sub(r'\s+', ' ', g.inner_text(s))
        nav = lambda h: (g.click(f'nav a[href="#{h}"]'), W())
        foto = lambda n: FOTOS and g.screenshot(path=f'{FOTOS}/{n}.png')

        def baja(s):
            with g.expect_download() as d:
                g.click(s)
            W(); return d.value

        # Instalación
        g.goto(U + 'cuentas/'); W(700)
        T('primera vez pide crear clave', 'Creá tu clave' in tx('#pu'), tx('#pu'))
        g.fill('#p2', 'corta'); g.fill('#p3', 'corta'); g.click('#pb'); T('clave corta no', '10' in tx('#pe'))
        g.fill('#p2', 'clave-de-prueba'); g.fill('#p3', 'clave-de-prueba'); g.click('#pb'); W(1500)
        T('luego abre los ajustes', 'Tu negocio' in tx('#m'), tx('#m')[:200])
        T('nadie más puede crear clave', pide('crear', {'nueva': 'otra-clave-larga'})[0] == 403)
        g.fill('#j-nombre', 'Maquinaria El Cerro'); g.fill('#j-tel', '8000 0000'); g.fill('#j-firma', 'Ana'); g.fill('#j-zona', 'Matagalpa y alrededores')
        g.select_option('#j-pais', 'Honduras'); W(); T('el país llena la moneda', g.input_value('#j-moneda') == 'L' and g.input_value('#j-impuestoNombre') == 'ISV' and g.input_value('#j-nombre') == 'Maquinaria El Cerro')
        g.select_option('#j-pais', 'Nicaragua'); W(); g.click('[data-a=jg]'); T('pide el cambio', 'dólar' in tx('#msg')); g.fill('#j-cambio', '36.65')
        g.fill('#j-maquinas-1-tra', '100'); g.click('[data-a=jm][data-t=zonas]'); g.fill('#j-zonas-0-n', 'Matagalpa'); g.fill('#j-zonas-0-lat', '12.925'); g.fill('#j-zonas-0-lon', '-85.917')
        foto('ajustes'); g.click('[data-a=jg]'); W(1500)
        T('guarda y abre el resumen', 'Ganancia del mes' in tx('#m') and 'El Cerro' in tx('header'), tx('body')[:200])

        # Página pública
        pc = b.new_context(viewport={'width': 1280, 'height': 860}, locale='es-NI'); q = pc.new_page(); q.on('pageerror', lambda e: er.append(str(e)))
        q.goto(U); T('página pública con precios', '$50' in q.inner_text('#maquinas') and 'C$1,832.50' in q.inner_text('#maquinas'), q.inner_text('#maquinas')[:300])
        js = q.evaluate('JSON.stringify(NEGOCIO)'); T('no enseña datos privados', '"cuentas":[]' in js and '"combustible":""' in js and '"g1":"2"' not in js and 'Ana' not in js, js[:300])
        if FOTOS: q.screenshot(path=FOTOS + '/publica.png')
        q.click('[data-mas=maq][data-n=Retroexcavadora]'); q.click('[data-mas=mat] >> nth=0'); q.click('[data-q="1"][data-i="0"]')
        T('total del cliente', 'C$18,325' in q.inner_text('#re'), q.inner_text('#re'))  # 5 h x 50 + 100 + 150 = 500 dólares
        q.click('#en'); T('pide nombre', 'nombre' in q.inner_text('#er'))
        q.fill('[name=cli]', '<b>Carlos</b> Ruiz'); q.fill('[name=tel]', '8111 2222'); q.fill('[name=fecha]', time.strftime('%Y-%m-%d', time.localtime(time.time() + 86400))); q.fill('[name=trab]', 'Zanja de 50 metros'); q.fill('[name=lugar]', 'Matagalpa'); q.fill('[name=mapa]', 'https://maps.google.com/?q=12.93,-85.92')
        if FOTOS: q.locator('#proforma').screenshot(path=FOTOS + '/proforma.png')
        q.click('#en'); q.wait_for_timeout(700); T('recibe número', re.search(r'PRO-\d{6}-001', q.inner_text('.ls')), q.inner_text('body')[-300:])
        T('WhatsApp al negocio', 'wa.me/50580000000' in (q.get_attribute('.ls a', 'href') or ''))
        q.set_viewport_size({'width': 390, 'height': 844}); q.goto(U); T('pública cabe en celular', q.evaluate('document.documentElement.scrollWidth') == 390)
        T('el cliente no puede cambiar precios', pide('proforma', {'cli': 'X', 'tel': '88880000', 'pide': [{'g': 'maq', 'n': 'Retroexcavadora', 'q': 1, 'p': 0, 'pv': 0}]})[0] == 200)
        T('máquina inventada no', pide('proforma', {'cli': 'X', 'tel': '88880000', 'pide': [{'g': 'maq', 'n': 'Cohete', 'q': 1}]})[0] == 400)

        # Trabajo
        g.reload(); W(1400); T('entran solas y sin contar', 'Ganancia del mes C$0' in tx('#m') and '<b>Carlos</b> Ruiz' in tx('#m'), tx('#m')[:400])
        nav('trabajos'); T('mínimo de horas y precio del servidor', 'C$11,' in tx('.tw:has-text("8888")') if g.locator('.tw:has-text("8888")').count() else 'C$10,995' in tx('.tb'), tx('.tb'))
        g.click('.tw:has-text("X") >> nth=-1 >> [data-a=borra]'); g.click('.tw:has-text("X") >> nth=-1 >> [data-a=borra]'); W(); T('borra una proforma', g.locator('.tw').count() == 1, g.locator('.tw').count())
        g.click('.tj'); W()
        for i, (a, v) in enumerate((('Pedro', '35'), ('Propia', ''), ('Luis', '4000'))):
            g.click(f'.li[data-i="{i}"]'); W(100); g.fill(f'#l{i}-prov', a); g.fill(f'#l{i}-pc', v)
            if i == 2: g.select_option('#l2-monc', 'C')
            g.click('[data-a=hx]'); W()
        g.check('#t-iva'); W(); T('impuesto', 'Incluye IVA C$2,749' in tx('#res'), tx('#res'))
        g.click('#sig button'); W(); T('aprobar', 'Aprobado' in tx('.pa [aria-current]'), tx('#msg'))
        foto('trabajo')
        g.click('.li[data-i="0"]'); W(); g.fill('#l0-hi', '100'); g.fill('#l0-hf', '106'); g.click('[data-a=hx]'); W(); T('horómetro', '6 horas' in tx('.li[data-i="0"]'))
        g.click('.ed [data-a=nm][data-t=ingreso]'); W(); g.select_option('#m-ban', 'Banco en dólares'); W(); T('la cuenta en dólares cambia la moneda', g.input_value('#m-mon') == 'U'); g.fill('#m-monto', '300'); g.click('[data-a=gm]'); W(); T('abono', 'Abonado C$10,995' in tx('#res'), tx('#res'))
        d = baja('[data-a=pdf]'); T('PDF', os.path.getsize(d.path()) > 3000, d.suggested_filename)
        nav('diesel'); g.click('[data-a=cb] >> nth=0'); W(); g.fill('#m-lec', '1000'); g.click('[data-a=gm]'); W(); g.click('.di [data-a=cb]'); W(); g.fill('#m-lec', '1100'); g.fill('#m-can', '37.8541'); g.click('[data-a=gm]'); W(); T('consumo del camión', '10 km por galón' in tx('#m'), tx('#m')[:300])
        nav('proveedores'); g.click('[data-a=pn][data-t=Pedro]'); W(); g.select_option('#p-lu', 'Matagalpa'); g.click('[data-a=pg]'); W(); g.select_option('#q-d', 'Retroexcavadora'); W(); T('comparador', 'Pedro' in tx('#cmp'), tx('#cmp')); foto('proveedores')
        nav('clientes'); T('banco de clientes', g.locator('.li.cl').count() == 1 and 'Retroexcavadora' in tx('.li.cl'), tx('#m')); foto('clientes')
        nav('trabajos')
        if g.locator('.vo').count(): g.click('.vo'); W()
        foto('tablero'); nav('resumen'); foto('resumen')
        nav('reportes'); T('Excel', baja('[data-a=xls] >> nth=0').suggested_filename.endswith('.xlsx')); T('reporte en PDF', baja('[data-a=pm]').suggested_filename.endswith('.pdf')); foto('reportes')
        g.set_viewport_size({'width': 390, 'height': 844})
        for h in ('resumen', 'trabajos', 'clientes', 'movimientos', 'diesel', 'proveedores', 'reportes'):
            nav(h); z = g.evaluate('document.documentElement.scrollWidth'); T('celular ' + h, z == 390, z)
        g.click('[data-a=aj]'); W(); z = g.evaluate('document.documentElement.scrollWidth'); T('celular ajustes', z == 390, z); g.set_viewport_size({'width': 1440, 'height': 900})

        # Respaldo
        r = baja('[data-a=jr]'); o = json.load(open(r.path())); T('respaldo completo', len(o['trabajos']) == 1 and len(o['movs']) == 3 and o['negocio']['nombre'] == 'Maquinaria El Cerro', list(o))
        T('sin la clave adentro', 'clave' not in o and '$2y$' not in json.dumps(o))
        nav('clientes'); g.click('.li.cl'); W(); g.fill('#k-nom', 'Cambiado'); g.click('[data-a=kg]'); W(); g.click('[data-a=aj]'); W(); g.on('dialog', lambda x: x.accept()); g.set_input_files('#j-res', r.path()); W(1500); nav('clientes'); T('restaura', 'Cambiado' not in tx('#m') and 'Carlos' in tx('#m'), tx('#m'))
        T('copia diaria', any(x.startswith('respaldo-') for x in os.listdir(DATOS)), os.listdir(DATOS))

        # Clave
        g.click('#sal'); W(1200); T('salir pide clave', g.locator('#pu[open]').count() == 1)
        g.fill('#p1', 'mala-mala-mala'); g.click('#pb'); W(); T('clave mala', 'incorrecta' in tx('#pe'), tx('#pe')); g.fill('#p1', 'clave-de-prueba'); g.click('#pb'); W(1400); T('clave buena entra', g.locator('#pu[open]').count() == 0 and 'Ganancia' in tx('#m') or 'Clientes' in tx('#m'))
        for _ in range(6): pide('entrar', {'clave': 'no'})
        T('frena los intentos', pide('entrar', {'clave': 'clave-de-prueba'})[0] == 429)
        open(DATOS + '/nueva-clave.txt', 'w').close(); T('recuperar la clave con acceso al servidor', '"activa":false' in pide('estado')[1])
        T('sin errores de programa', not er, er); b.close()
finally:
    srv.kill()
    e = [l for l in open(DATOS + '/php.log') if re.search('Warning|Fatal|Notice|Deprecated', l)]
    T('sin avisos de PHP', not e, e[:3])
    print('RESULTADO bien', bien, 'mal', mal)
sys.exit(bool(mal))
