'use strict';
/**
 * Cuentas: la parte privada del programa. No usa librerías de interfaz ni necesita compilarse.
 *
 * Estado (todo llega del servidor en trae()):
 *   T  trabajos y proformas     M  pagos y gastos (movimientos)
 *   PV proveedores              CL clientes guardados a mano
 *   NE ajustes del negocio      (window.NEGOCIO, sale de api.php?a=negocio.js)
 *
 * Cómo se arma la pantalla: ver() llama a la función de la sección actual (objeto V) y pone su HTML.
 * Los botones llevan data-a="accion" y se atienden en el objeto A.
 * Los campos llevan data-o (objeto) y data-k (dato); val() dice qué objeto se está editando.
 * Todo texto que escribe una persona pasa por E() antes de ir al HTML.
 *
 * Monedas: 'C' es la moneda local y 'U' el dólar. cal(t) saca totales, saldo y ganancia de un trabajo.
 */
const $ = (i) => document.getElementById(i),
  E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'),
  num = (v) => {
    const n = parseFloat(String(v ?? '').replace(/,/g, ''));
    return isFinite(n) ? n : 0;
  };
const NE = window.NEGOCIO,
  MO = NE.moneda,
  TC = num(NE.cambio) || 1,
  DOS = TC !== 1,
  IP = num(NE.impuesto),
  IMP = NE.impuestoNombre || 'Impuesto',
  p2 = (n) => String(n).padStart(2, '0'),
  hoy = () => {
    const d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  },
  fe = (s) => (s ? s.split('-').reverse().join('/') : '');
const C = (n) =>
    (n < 0 ? '-' : '') + MO + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  C2 = (n) => MO + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  U = (n) => (DOS ? (n < 0 ? '-' : '') + '$' + Math.round(Math.abs(n) / TC).toLocaleString('en-US') : '');
const waN = (x) => {
  const d = String(x || '').replace(/\D/g, '');
  return d.length < 7 ? '' : d.length <= (num(NE.digitos) || 8) ? String(NE.prefijo || '').replace(/\D/g, '') + d : d;
};
const MES = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ],
  uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const EST = ['Proforma', 'Aprobado', 'En curso', 'Terminado', 'Cerrado', 'Cancelado'],
  ING = ['Pago de cliente', 'Anticipo', 'Otro ingreso'],
  EGR = [
    'Pago a proveedor',
    'Combustible',
    'Conductor',
    'Operador',
    'Lowboy o plataforma',
    'Viáticos',
    'Repuestos y taller',
    'Botadero',
    'Publicidad',
    'Impuestos',
    'Otro gasto',
  ],
  MET = ['Transferencia', 'Depósito', 'Efectivo', 'Tarjeta', 'Cheque'],
  BAN = ['', ...NE.cuentas.map((c) => c.n), 'Otra cuenta'],
  BDE = ['', ...NE.bancos, 'Otro banco'];
const TIP = { maq: 'Máquina por hora', viaje: 'Viaje o material', otro: 'Traslado u otro' };
let T = [],
  M = [],
  PV = [],
  CL = [],
  kl = null,
  kJ = [],
  fk = '',
  pr = null,
  cq = { d: '', h: 4, tid: '', lu: '', xy: '' },
  db = null,
  cur = null,
  mv = null,
  mes = hoy().slice(0, 7),
  q = '',
  fil = '',
  fm = '',
  antM = '',
  listo = 0,
  timer;
const vale = (t, e) => {
    if (!t || t.est === e) return '';
    if (t.est === 'Proforma' && !['Aprobado', 'Cancelado'].includes(e)) return 'Primero aprobá la proforma.';
    if (e === 'Proforma' && M.some((m) => m.tid === t.id)) return 'Ya tiene pagos o gastos anotados. No puede volver a proforma.';
    return '';
  },
  act = (t) => !['Proforma', 'Cancelado'].includes(t.est),
  r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100,
  fx = (v, mon, tc) => r2(mon === 'U' ? v * (tc || TC) : v);
const suelto = (m) => {
  const t = m.tid && T.find((x) => x.id === m.tid);
  return !t || !act(t);
};
const lv = (l, tc) => fx(num(l.q) * num(l.pv), l.mon, tc),
  lc = (l, tc) => fx(num(l.qc) * num(l.pc), l.monc || l.mon, tc),
  mc = (m) => fx(num(m.monto), m.mon, num(m.tc) || TC);
function cal(t) {
  const tc = num(t.tc) || TC,
    v = t.lin.reduce((a, l) => a + lv(l, tc), 0),
    co = t.lin.reduce((a, l) => a + lc(l, tc), 0),
    iva = t.iva ? r2((v * (t.ip === undefined ? IP : num(t.ip))) / 100) : 0,
    ms = M.filter((m) => m.tid === t.id),
    s = (f) => ms.filter(f).reduce((a, m) => a + mc(m), 0),
    cob = s((m) => m.tipo === 'ingreso'),
    pp = s((m) => m.tipo === 'egreso' && m.cat === EGR[0]),
    g = s((m) => m.tipo === 'egreso' && m.cat !== EGR[0]),
    cr = Math.max(co, pp);
  return { v, co, iva, tot: v + iva, cob, pp, g, deben: v + iva - cob, debo: co - pp, gan: v - cr - g, ms };
}
const aviso = (t) => {
  const e = $('msg');
  e.textContent = t;
  e.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (e.hidden = true), t.length > 70 ? 9000 : 4500);
};
const opt = (L, v, f) =>
  L.map((o) => `<option value="${E(o)}"${o === v ? ' selected' : ''}>${E(f ? f(o) : o || 'Elegí el banco')}</option>`).join('');
const inp = (o, k, l, t = 'text', x = '') =>
    `<label>${l}<input data-o="${o}" data-k="${k}" id="${o}-${k}" type="${t}" value="${E(val(o)[k])}" ${x}></label>`,
  nm = 'text" inputmode="decimal';
const val = (o) =>
  o === 't'
    ? cur
    : o === 'm'
      ? mv
      : o === 'p'
        ? pr
        : o === 'k'
          ? kl
          : o === 'q'
            ? cq
            : o === 'j'
              ? ajus()
              : o[0] === 'o'
                ? pr.of[+o.slice(1)]
                : cur.lin[+o.slice(1)];
const mesTxt = (m) => MES[+m.slice(5) - 1] + ' de ' + m.slice(0, 4),
  mesIn = () => `<label class="c">Mes <input type="month" id="mes" value="${mes}"></label>`;
const tabla = (H, R, v) =>
  R.length
    ? `<table class="stack"><thead><tr>${H.map((h) => `<th${h[1] ? ' class="n"' : ''}>${h[0]}</th>`).join('')}</tr></thead><tbody>${R.map((r) => '<tr>' + r.map((c, i) => `<td data-l="${H[i][0]}"${H[i][1] ? ' class="n"' : ''}>${c}</td>`).join('') + '</tr>').join('')}</tbody></table>`
    : `<p class="s">${v}</p>`;
const lk = (t) => `<button data-a="abre" data-id="${E(t.id)}">${E(t.cli || 'Sin nombre')}</button>`;
function resumen() {
  const A = T.filter(act),
    J = A.filter((t) => (t.fecha || '').startsWith(mes)).map((t) => [t, cal(t)]),
    S = (k) => J.reduce((a, [, c]) => a + c[k], 0),
    mm = M.filter((m) => (m.fecha || '').startsWith(mes)),
    sm = (f) => mm.filter(f).reduce((a, m) => a + mc(m), 0);
  const gg = sm((m) => m.tipo === 'egreso' && suelto(m)),
    oi = sm((m) => m.tipo === 'ingreso' && suelto(m)),
    ent = sm((m) => m.tipo === 'ingreso'),
    sal = sm((m) => m.tipo === 'egreso'),
    gan = S('gan') - gg + oi;
  const deb = A.map((t) => [t, cal(t)])
      .filter(([, c]) => c.deben > 1)
      .sort((a, b) => b[1].deben - a[1].deben),
    P = {};
  A.forEach((t) =>
    t.lin.forEach((l) => {
      const c = lc(l, num(t.tc));
      if (c) {
        const k = l.prov || 'Sin nombre';
        P[k] = (P[k] || 0) + c;
      }
    }),
  );
  M.filter((m) => m.tipo === 'egreso' && m.cat === EGR[0]).forEach((m) => {
    const k = m.prov || 'Sin nombre';
    P[k] = (P[k] || 0) - mc(m);
  });
  const pr = Object.entries(P)
      .filter((e) => Math.abs(e[1]) > 1)
      .sort((a, b) => b[1] - a[1]),
    G = {};
  mm.filter((m) => m.tipo === 'egreso').forEach((m) => (G[m.cat] = (G[m.cat] || 0) + mc(m)));
  const A0 = datos(mesAnt(mes)),
    AH = datos(mes),
    pf = T.filter((t) => t.est === 'Proforma').sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '')),
    tc = deb.reduce((a, x) => a + x[1].deben, 0),
    td = pr.reduce((a, x) => a + Math.max(0, x[1]), 0);
  const kp = (t, v, s, x = '', a = null) =>
    `<div class="kp ${x}"><span>${t}</span><strong>${C(v)}</strong><small>${a !== null && a !== 0 ? `<b class="${v >= a ? 'ok' : 'bad'}">${v >= a ? '▲' : '▼'} ${C(Math.abs(v - a))}</b> que el mes anterior` : s}</small></div>`;
  const MS = [];
  for (let k = mes, n = 0; n < 6; n++, k = mesAnt(k)) MS.unshift(k);
  const gr = MS.map((k) => {
      const L = M.filter((m) => (m.fecha || '').startsWith(k)),
        z = (f) => L.filter(f).reduce((a, m) => a + mc(m), 0);
      return [k, z((m) => m.tipo === 'ingreso'), z((m) => m.tipo === 'egreso')];
    }),
    mx = Math.max(1, ...gr.flatMap((x) => [x[1], x[2]]));
  return `<div class="bar"><div class="ti"><h2>Resumen</h2><p class="s">${mesTxt(mes)}</p></div><div>${mesIn()}<button data-a="nm">Anotar pago o gasto</button><button class="p" data-a="nt">Trabajo nuevo</button></div></div>
<div class="kps">${kp('Ganancia del mes', gan, U(gan) + ' · ' + J.length + ' trabajo' + (J.length === 1 ? '' : 's'), 'pri', A0.J.length ? A0.ut : null)}${kp('Entró', ent, 'Dinero recibido', '', A0.en || null)}${kp('Salió', sal, 'Pagos y gastos')}${kp('Te deben', tc, deb.length ? deb.length + ' por cobrar' : 'Nadie te debe por ahora', tc > 1 ? 'av2' : '')}</div>
<div class="gd"><section class="k"><h3>Proformas por aprobar</h3>${tabla(
    [['Cliente'], ['Fecha'], ['Total', 1]],
    pf.map((t) => [lk(t) + (t.trab ? `<br><small>${E(t.trab)}</small>` : ''), fe(t.fecha), C(cal(t).tot)]),
    'Ninguna esperando. Cuando un cliente mande una desde la página, aparece aquí.',
  )}</section>
<section class="k"><h3>Entró y salió, 6 meses</h3><div class="gb" role="img" aria-label="${gr.map((x) => MES[+x[0].slice(5) - 1] + ': entró ' + C(x[1]) + ', salió ' + C(x[2])).join('; ')}">${gr.map((x) => `<div title="Entró ${C(x[1])}, salió ${C(x[2])}"><span><i style="height:${(x[1] / mx) * 100}%"></i><i class="e" style="height:${(x[2] / mx) * 100}%"></i></span>${MES[+x[0].slice(5) - 1].slice(0, 3)}</div>`).join('')}</div><p class="s le"><i></i>Entró <i class="e"></i>Salió</p></section>
<section class="k"><h3>Te deben</h3>${tabla(
    [['Cliente'], ['Fecha'], ['Falta', 1]],
    deb.map(([t, c]) => [lk(t), fe(t.fecha), `<b class="bad">${C(c.deben)}</b>`]),
    'Nadie te debe por ahora.',
  )}</section>
<section class="k"><h3>Debés a proveedores</h3>${tabla(
    [['Proveedor'], ['Saldo', 1]],
    pr.map(([k, v]) => [E(k), v > 0 ? `<b class="bad">${C(v)}</b>` : `<span class="ok">A tu favor ${C(-v)}</span>`]),
    'No debés nada.',
  )}</section>
<section class="k"><h3>En qué se fue el dinero</h3>${AH.G.length ? barras(AH.G.slice(0, 6), AH.G[0][1]) : '<p class="s">Sin gastos anotados este mes.</p>'}</section>
<section class="k"><h3>Trabajos del mes</h3>${tabla(
    [['Cliente'], ['Cómo va'], ['Ganancia', 1]],
    J.map(([t, c]) => [
      lk(t),
      `<span class="et" data-e="${E(t.est)}">${E(t.est)}</span>`,
      sinp(t).length ? '<span class="s">Falta costo</span>' : `<b class="${c.gan < 0 ? 'bad' : 'ok'}">${C(c.gan)}</b>`,
    ]),
    'Sin trabajos aprobados este mes.',
  )}</section></div>`;
}
function trabajos() {
  if (cur) return editor();
  const L = T.filter(
    (t) =>
      (!fil || t.est === fil) &&
      (!q ||
        [t.cli, t.num, t.tel, t.trab, t.lugar, t.rec, t.fac, ...t.lin.map((l) => l.d + ' ' + l.prov)]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase())),
  ).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  const N = (e) => T.filter((t) => t.est === e).length;
  return `<div class="bar"><h2>Trabajos</h2><div><button class="p" data-a="nt">Trabajo nuevo</button></div></div>
<div class="ch" role="group" aria-label="Estado">${['', ...EST].map((e) => `<button data-a="fe" data-t="${e}" aria-pressed="${fil === e}">${e ? { Proforma: 'Proformas', Aprobado: 'Aprobados', Terminado: 'Terminados', Cerrado: 'Cerrados', Cancelado: 'Cancelados' }[e] || e : 'Todos'} <b>${e ? N(e) : T.length}</b></button>`).join('')}</div>
<input id="q" class="bu" type="search" placeholder="Buscar cliente, número, proveedor" aria-label="Buscar trabajo" value="${E(q)}">
${
  !fil && !q
    ? `<div class="tb">${EST.slice(0, 4)
        .map((e) => {
          const X = T.filter((t) => t.est === e).sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
          return `<section data-e="${e}"><h3>${{ Proforma: 'Por aprobar', Aprobado: 'Aprobados', Terminado: 'Terminados' }[e] || e}<span>${X.length}</span></h3>${
            X.map((t) => {
              const c = cal(t);
              return `<div class="tw"><button class="tj" data-a="abre" data-id="${E(t.id)}"><b>${E(t.cli || 'Sin nombre')}</b><small>${E(t.trab || t.lugar || 'Sin descripción')}</small><span class="tf"><span>${fe(t.fecha)}</span><b>${C(c.tot)}</b></span>${act(t) ? `<span class="tf"><span class="pr"><i style="width:${c.tot > 0 ? Math.min(100, (c.cob / c.tot) * 100) : 0}%"></i></span><span class="${c.deben > 1 ? 'bad' : 'ok'}">${c.deben > 1 ? 'Falta ' + C(c.deben) : 'Pagado'}</span></span>` : ''}</button>${e === 'Proforma' ? `<div class="tq"><button data-a="noh" data-id="${E(t.id)}">No se hizo</button><button class="bad" data-a="borra" data-id="${E(t.id)}">Borrar</button></div>` : ''}</div>`;
            }).join('') || '<p class="s">Vacío</p>'
          }</section>`;
        })
        .join('')}</div>`
    : ''
}<section class="k">${!fil && !q ? '<h3>Cerrados y cancelados</h3>' : ''}${tabla(
    [['Cliente'], ['Fecha'], ['Cómo va'], ['Total', 1], ['Abonado', 1], ['Falta', 1], ['Ganancia', 1]],
    (fil || q ? L : L.filter((t) => ['Cerrado', 'Cancelado'].includes(t.est))).map((t) => {
      const c = cal(t);
      return [
        lk(t) + `<br><small>${E([t.num, t.trab].filter(Boolean).join(' · '))}</small>`,
        fe(t.fecha),
        `<select class="es" data-e="${E(t.est)}" data-est="${E(t.id)}" aria-label="Estado de ${E(t.cli)}">${opt(EST, t.est)}</select>`,
        C(c.tot),
        act(t) || c.cob ? `<span class="${c.cob ? 'ok' : ''}">${C(c.cob)}</span>` : '',
        act(t)
          ? `<b class="${c.deben > 1 ? 'bad' : 'ok'}">${C(Math.max(0, c.deben))}</b>`
          : `<span class="s">${t.est === 'Proforma' ? 'Sin aprobar' : 'No cuenta'}</span>`,
        t.est === 'Cancelado'
          ? ''
          : sinp(t).length
            ? '<span class="s">Falta costo</span>'
            : `<b class="${c.gan < 0 ? 'bad' : 'ok'}">${C(c.gan)}</b>`,
      ];
    }),
    q
      ? 'Ningún trabajo coincide.'
      : fil === 'Proforma'
        ? 'No hay proformas. Las que mandan desde la página entran solas.'
        : fil
          ? 'No hay trabajos aquí todavía.'
          : 'Los trabajos que cerrés quedan aquí.',
  )}</section>`;
}
const UN = {
    maq: ['Horas', 'Precio por hora', 'Máquina'],
    viaje: ['Viajes', 'Precio por viaje', 'Material o viaje'],
    otro: ['Cantidad', 'Precio', 'Descripción'],
  },
  propia = (l) => /^propi[ao]/i.test(l.prov || ''),
  sinp = (t) => t.lin.filter((l) => !num(l.pc) && !propia(l)),
  mone = (o, k, v) =>
    `<label>Moneda<select data-o="${o}" data-k="${k}" id="${o}-${k}">${opt(['C', 'U'], v, (x) => (x === 'C' ? MO : 'US$'))}</select></label>`;
const mon2 = (o, k, l, km, v, big) =>
  `<div class="fl"><label for="${o}-${k}">${l}</label><div class="mo${big ? ' big' : ''}"><select data-o="${o}" data-k="${km}" id="${o}-${km}" aria-label="Moneda">${opt(['C', 'U'], v, (x) => (x === 'C' ? MO : 'US$'))}</select><input data-o="${o}" data-k="${k}" id="${o}-${k}" type="text" inputmode="decimal" placeholder="0" value="${E(val(o)[k])}"></div></div>`;
const can = (o, k, l) =>
  `<div class="fl"><label for="${o}-${k}">${l}</label><div class="ca"><button type="button" data-a="mas" data-t="${o}-${k}" data-n="-1" aria-label="Quitar uno">−</button><input data-o="${o}" data-k="${k}" id="${o}-${k}" type="text" inputmode="decimal" value="${E(val(o)[k])}"><button type="button" data-a="mas" data-t="${o}-${k}" data-n="1" aria-label="Agregar uno">+</button></div></div>`;
const pl = (l, n) => (l.tipo === 'maq' ? (n === 1 ? 'hora' : 'horas') : l.tipo === 'viaje' ? (n === 1 ? 'viaje' : 'viajes') : ''),
  din = (v, m) => {
    const n = num(v);
    return (
      (m === 'U' ? '$' : MO) + n.toLocaleString('en-US', n % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})
    );
  };
function linea(l, i) {
  const tc = num(cur.tc) || TC,
    v = lv(l, tc),
    c = lc(l, tc),
    f = !num(l.pc) && !propia(l),
    n = num(l.q);
  return `<button class="li" data-a="hl" data-i="${i}"><span class="l1"><b>${E(l.d || 'Sin nombre')}</b><small>${n} ${pl(l, n)} × ${din(l.pv, l.mon)}${num(l.hf) ? ' · horómetro ' + num(l.hi) + ' a ' + num(l.hf) : ''}</small></span><span class="l2"><small>Cliente</small>${C(v)}</span><span class="l2"><small>${E(l.prov || 'Proveedor')}</small>${f ? '<em>Poner precio</em>' : propia(l) && !c ? 'Es tuya' : C(c)}</span><span class="l2"><small>Te queda</small><b class="${f ? 's' : v - c < 0 ? 'bad' : 'ok'}">${f ? 'Por definir' : C(v - c)}</b></span></button>`;
}
let hj = null;
function hoja(k) {
  if (k !== undefined) hj = k;
  const d = $('hoja'),
    t = cur;
  if (hj === null || !t) return;
  let H = '';
  if (hj === 'd')
    H = `<div class="hc"><h2>Datos del trabajo</h2><button data-a="hx">Listo</button></div><div class="hb">${inp('t', 'cli', 'Cliente', 'text', 'list="dl-cli"')}<div class="d2">${inp('t', 'tel', 'Teléfono', 'tel')}${inp('t', 'fecha', 'Fecha del trabajo', 'date')}</div>${inp('t', 'trab', 'Qué trabajo es')}${inp('t', 'lugar', 'Lugar')}<label>Notas<textarea data-o="t" data-k="nota" id="t-nota" rows="4">${E(t.nota)}</textarea></label><div class="d2">${inp('t', 'num', 'Número de proforma')}${inp('t', 'tc', 'Cambio del dólar', nm)}</div>${T.some((x) => x.id === t.id) ? `<div class="lk">${t.est === 'Cancelado' ? '' : '<button class="x" data-a="es" data-t="Cancelado">Cancelar trabajo</button>'}<button class="x bad" data-a="borra">Borrar trabajo</button></div>` : ''}</div>`;
  else {
    const l = t.lin[hj],
      o = 'l' + hj,
      m = l.tipo === 'maq',
      [a, b, n] = UN[l.tipo];
    H = `<div class="hc"><h2>${E(l.d || n)}</h2><button data-a="hx">Listo</button></div><div class="hb">${inp(o, 'd', n, 'text', 'list="dl-desc"')}
${m && (t.est !== 'Proforma' || num(l.hi) || num(l.hf)) ? `<section><h3>Horómetro</h3><div class="d2">${inp(o, 'hi', 'Al empezar', nm)}${inp(o, 'hf', 'Al terminar', nm)}</div><p class="s" id="n${hj}"></p></section>` : ''}
<section><h3>Le cobrás al cliente</h3><div class="d2">${can(o, 'q', a)}${mon2(o, 'pv', b, 'mon', l.mon)}</div><p class="su"><span>Total</span><b id="v${hj}"></b></p></section>
<section><h3>Te cobra el proveedor</h3>${inp(o, 'prov', 'Quién es', 'text', 'list="dl-prov" placeholder="Nombre, o Propia si es tuya"')}<div class="d2">${can(o, 'qc', a)}${mon2(o, 'pc', b, 'monc', l.monc || l.mon)}</div><p class="su"><span>Total</span><b id="c${hj}"></b></p></section>
<div class="lk">${m ? `<label class="mi">Mínimo de horas ${`<input data-o="${o}" data-k="min" id="${o}-min" type="text" inputmode="decimal" value="${E(l.min)}">`}</label>` : ''}<button class="x bad" data-a="ql" data-i="${hj}">Quitar esta línea</button></div></div><p class="hf" id="g${hj}"></p>`;
  }
  d.innerHTML = H;
  if (hj !== 'd') nota(hj);
  if (!d.open) d.showModal();
}
function nota(i) {
  if (!$('v' + i)) return;
  const l = cur.lin[i],
    tc = num(cur.tc) || TC,
    v = lv(l, tc),
    c = lc(l, tc),
    h = +(num(l.hf) - num(l.hi)).toFixed(1);
  $('v' + i).textContent = C(v);
  const f = !num(l.pc) && !propia(l);
  $('c' + i).textContent = propia(l) && !num(l.pc) ? 'Es tuya' : f ? 'Falta el precio' : C(c);
  $('c' + i).className = f ? 'bad' : '';
  $('g' + i).innerHTML =
    `<span>Te queda</span><strong class="${!f && v - c < 0 ? 'bad' : ''}">${f ? 'Por definir' : C(v - c)}</strong>`;
  if ($('n' + i)) {
    let a = '';
    if (num(l.hf)) {
      a = h < 0 ? 'El horómetro final es menor que el inicial.' : `Trabajó ${h} horas. `;
      if (h >= 0 && h < num(l.min))
        a +=
          h < num(l.min) / 2
            ? 'Es menos de la mitad del mínimo: se cobra el tiempo corrido.'
            : `Es menos del mínimo de ${num(l.min)}. <button class="x" data-a="min" data-i="${i}">Cobrar el mínimo</button>`;
    } else a = 'Al anotar los dos, las horas se calculan solas.';
    $('n' + i).innerHTML = a;
  }
}
const sinTras = (t) => {
  const X = t.lin.filter((l) => l.tipo !== 'maq' && /traslad|lowboy|plataforma/i.test(l.d)).map((l) => l.d);
  return t.lin
    .filter((l) => l.tipo === 'maq')
    .filter((l) => {
      const n = llano(l.d).split(' ')[0],
        i = X.findIndex((d) => llano(d).includes(n));
      if (i >= 0) {
        X.splice(i, 1);
        return false;
      }
      return true;
    })
    .filter(() => {
      const i = X.findIndex((d) => !EQ.some((e) => e[1] === 'h' && llano(d).includes(llano(e[0]).split(' ')[0])));
      if (i >= 0) {
        X.splice(i, 1);
        return false;
      }
      return true;
    });
};
function sigue(t, c) {
  const i = t.lin.findIndex((l) => !num(l.pc) && !propia(l)),
    es = (e, x) => [x, 'Pasar a ' + e, `data-a="es" data-t="${e}"`];
  if (!t.cli) return ['Empezá con el nombre del cliente.', 'Poner datos', 'data-a="hd"'];
  if (!t.lin.length) return ['Agregá la máquina, el material o el traslado que te pidieron.'];
  if (t.est === 'Cancelado') return ['Está cancelado y no cuenta en los reportes.', 'Reactivar', 'data-a="es" data-t="Proforma"'];
  const hh = (k, x) => {
    const j = t.lin.findIndex((l) => l.tipo === 'maq' && !num(l[k]));
    return j >= 0
      ? [x + ' ' + (t.lin[j].d || 'la máquina').toLowerCase() + '.', 'Anotar horómetro', `data-a="hl" data-i="${j}"`]
      : 0;
  };
  if (i >= 0)
    return [
      '¿Cuánto te cobra el proveedor por ' + (t.lin[i].d || 'esta línea').toLowerCase() + '?',
      'Poner precio',
      `data-a="hl" data-i="${i}"`,
    ];
  if (t.est === 'Proforma')
    return ['Sin aprobar: todavía no cuenta en cobros ni reportes.', 'Aprobar proforma', 'data-a="es" data-t="Aprobado"'];
  if (t.est === 'Aprobado')
    return hh('hi', 'El día del trabajo, anotá el horómetro al empezar con') || es('En curso', '¿Ya empezó el trabajo?');
  if (t.est === 'En curso') return hh('hf', 'Al terminar, anotá el horómetro final de') || es('Terminado', '¿Ya se terminó?');
  {
    const z = hh('hf', 'Falta el horómetro final de');
    if (z) return z;
  }
  if (c.deben > 1) return ['Falta que el cliente te pague ' + C(c.deben) + '.', 'Anotar pago', 'data-a="nm" data-t="ingreso"'];
  if (c.debo > 1)
    return [
      'Le debés ' +
        ((d) => (d ? C(Math.min(d[1], c.debo)) + ' a ' + (d[0] || 'tu proveedor') : C(c.debo) + ' a tu proveedor'))(
          deudas(t)[0],
        ) +
        '.',
      'Anotar pago',
      'data-a="nm" data-t="egreso"',
    ];
  return t.est === 'Cerrado' ? ['Listo: cobrado, pagado y cerrado.'] : es('Cerrado', 'Todo está pagado.');
}
function totales() {
  if (!$('res')) return;
  const c = cal(cur),
    f = sinp(cur).length,
    p = c.tot > 0 ? Math.min(100, (c.cob / c.tot) * 100) : 0,
    r = (k, v, x = '') => `<p><span>${k}</span><b class="${x}">${v}</b></p>`,
    [x, b, a] = sigue(cur, c);
  $('res').innerHTML =
    `<div class="gz"><span>${act(cur) ? 'Te queda' : 'Te quedaría'}</span><strong class="${!f && c.gan < 0 ? 'bad' : ''}">${f ? 'Por definir' : C(c.gan)}</strong><small>${f ? 'Falta el precio de un proveedor' : U(c.gan)}</small></div><div class="rs">${r('El cliente paga', C(c.tot))}${cur.iva ? r('Incluye ' + E(IMP), C(c.iva)) : ''}${r('Proveedores', f && !c.co ? 'Falta' : C(Math.max(c.co, c.pp)))}${c.g ? r('Otros gastos', C(c.g)) : ''}
${!act(cur) && !c.cob ? `<div class="av"><p><span>${cur.est === 'Proforma' ? 'Sin aprobar: nadie debe nada todavía.' : 'Cancelado: no cuenta.'}</span></p></div>` : `<div class="av"><p><span>Abonado</span><b>${C(c.cob)}</b></p><div class="pr" role="img" aria-label="Abonado ${Math.round(p)}%"><i style="width:${p}%"></i></div><p><span>${c.deben > 1 ? 'Falta cobrar' : 'Pagado completo'}</span><b class="${c.deben > 1 ? 'bad' : 'ok'}">${c.deben > 1 ? C(c.deben) : ''}</b></p></div>`}${act(cur) && c.debo > 1 ? r('Le debés al proveedor', C(c.debo), 'bad') : ''}</div>`;
  $('sig').innerHTML = `<span>${E(x)}</span>${b ? `<button class="p" ${a}>${E(b)}</button>` : ''}`;
}
function editor() {
  const t = cur,
    g = T.some((x) => x.id === t.id),
    n = EST.indexOf(t.est),
    wa = waN(t.tel),
    P = M.filter((m) => m.tid === t.id).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  return `<button class="x vo" data-a="cierra">‹ Trabajos</button>
<div class="cab"><div><h2>${E(t.cli || 'Trabajo nuevo')}</h2><p>${E([t.trab, t.lugar].filter(Boolean).join(' · ')) || 'Sin descripción'}</p><p class="s">${E([fe(t.fecha), t.num].filter(Boolean).join(' · '))}</p></div>
<div class="lk">${wa ? `<a class="b" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${/^https:\/\//.test(t.mapa || '') ? `<a class="b" href="${E(t.mapa)}" target="_blank" rel="noopener">Mapa</a>` : ''}${g ? '<button data-a="kv">Cliente</button>' : ''}<button data-a="hd">Editar datos</button>${g && t.est === 'Proforma' ? '<button data-a="es" data-t="Cancelado">No se hizo</button>' : ''}${g ? '<button class="bad" data-a="borra">Borrar</button>' : ''}</div></div>
<div class="pa" role="group" aria-label="Cómo va">${EST.slice(0, 5)
    .map(
      (e, i) =>
        `<button data-a="es" data-t="${e}"${i === n ? ' aria-current="step"' : ''} class="${i <= n && n < 5 ? 'ya' : ''}"><i></i>${e}</button>`,
    )
    .join('')}</div>
<div class="sg" id="sig"></div>
<div class="ed"><aside id="res"></aside><div>
<section class="k"><h3>Lo que pidió</h3><div class="ls">${t.lin.map(linea).join('')}</div>${sinTras(t)
    .map(
      (l) =>
        `<div class="fal"><span>Falta el traslado de ${E((l.d || 'la máquina').toLowerCase())}. Cada máquina va en su propio viaje.</span><button data-a="tr" data-t="${E(l.d || 'máquina')}">Agregar traslado</button></div>`,
    )
    .join('')}<div class="lk">${[
    ['maq', 'Máquina'],
    ['viaje', 'Viaje o material'],
    ['otro', 'Traslado u otro'],
  ]
    .map(([k, x]) => `<button data-a="al" data-t="${k}">+ ${x}</button>`)
    .join('')}</div></section>
<section class="k"><h3>Pagos y gastos</h3>${g ? `<div class="ls">${P.map((m) => `<button class="li mv" data-a="em" data-id="${E(m.id)}"><span class="l1"><b>${E(m.cat)}${m.prov ? ' · ' + E(m.prov) : ''}</b><small>${E([fe(m.fecha), como(m)].filter(Boolean).join(' · '))}</small></span><b class="${m.tipo === 'ingreso' ? 'ok' : 'bad'}">${m.tipo === 'ingreso' ? '+' : '-'}${din(m.monto, m.mon)}</b></button>`).join('') || '<p class="s">' + (t.est === 'Proforma' ? 'Se anotan cuando aprobés la proforma.' : 'Todavía no hay pagos ni gastos.') + '</p>'}</div>${act(t) ? '<div class="lk"><button data-a="nm" data-t="ingreso">+ Pago del cliente</button><button data-a="nm" data-t="egreso">+ Pago a proveedor o gasto</button></div>' : ''}` : '<p class="s">Primero poné el nombre del cliente.</p>'}</section>
<section class="k"><h3>Documento para el cliente</h3><p class="s" style="margin:-6px 0 14px">${{ Proforma: 'Sale como proforma hasta que la aprobés.', 'Cuenta por cobrar': 'Todavía no hay pagos: sale como cuenta por cobrar. Al anotar un pago, sale como recibo.', Recibo: 'Incluye los pagos que ya anotaste y el saldo.', Detalle: 'Acompaña a tu factura física.' }[docu(t)[1]]}</p><label class="sw"><span>Lleva factura<small>Suma ${E(IMP)} del ${t.ip === undefined ? IP : num(t.ip)}%</small></span><input type="checkbox" role="switch" data-o="t" data-k="iva" id="t-iva"${t.iva ? ' checked' : ''}></label>${t.iva ? inp('t', 'fac', 'Número de la factura física') : ''}<div class="lk"><button data-a="pdf">Descargar ${E(docu(t)[1].toLowerCase())} en PDF</button><button data-a="copia">Copiar para WhatsApp</button></div></section></div></div>`;
}
const como = (m) =>
  [
    m.met,
    m.met === 'Efectivo'
      ? ''
      : m.tipo === 'ingreso'
        ? m.ban && 'a ' + m.ban
        : [m.ban && 'de ' + m.ban, m.bde && 'a ' + m.bde].filter(Boolean).join(' '),
    m.ref && 'Ref. ' + m.ref,
  ]
    .filter(Boolean)
    .join(', ');
const movTabla = (L, c) =>
  tabla(
    [['Fecha'], ['Concepto'], ['Cómo y referencia'], ['Monto', 1], ['']],
    L.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')).map((m) => {
      const t = T.find((x) => x.id === m.tid);
      return [
        fe(m.fecha),
        `<b>${E(m.cat)}</b>${m.eq ? ' · ' + E(m.eq) : ''}${m.prov ? ' · ' + E(m.prov) : ''}${!c && t ? '<br><small>' + E([t.num, t.cli].filter(Boolean).join(' · ')) + '</small>' : ''}${m.nota ? '<br><small>' + E(m.nota) + '</small>' : ''}`,
        E(
          [
            m.met,
            m.met === 'Efectivo'
              ? ''
              : m.tipo === 'ingreso'
                ? m.ban && 'a ' + m.ban
                : [m.ban && 'de ' + m.ban, m.bde && 'a ' + m.bde].filter(Boolean).join(' '),
            m.ref && 'Ref. ' + m.ref,
          ]
            .filter(Boolean)
            .join(', '),
        ),
        `<b class="${m.tipo === 'ingreso' ? 'ok' : 'bad'}">${m.tipo === 'ingreso' ? '+' : '-'}${m.mon === 'U' ? '$' + num(m.monto).toLocaleString('en-US') : C(num(m.monto))}</b>`,
        `<button data-a="em" data-id="${E(m.id)}">Editar</button>`,
      ];
    }),
    'Nada anotado todavía.',
  );
function movs() {
  if (mv) return movForm();
  const L = M.filter(
    (m) =>
      (m.fecha || '').startsWith(mes) &&
      (!fm || m.tipo === fm) &&
      (!q ||
        [m.cat, m.prov, m.ref, m.nota, m.ban, (T.find((t) => t.id === m.tid) || {}).cli]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase())),
  );
  const X = M.filter((m) => (m.fecha || '').startsWith(mes)),
    z = (L, f) => L.filter(f).reduce((a, m) => a + mc(m), 0),
    en = z(X, (m) => m.tipo === 'ingreso'),
    sa = z(X, (m) => m.tipo === 'egreso'),
    ef = z(X, (m) => m.met === 'Efectivo' && m.tipo === 'ingreso') - z(X, (m) => m.met === 'Efectivo' && m.tipo === 'egreso'),
    kp = (t, v, n, x = '') => `<div class="kp ${x}"><span>${t}</span><strong>${C(v)}</strong><small>${n}</small></div>`,
    cu = (f) => {
      const n = X.filter(f).length;
      return n + (n === 1 ? ' movimiento' : ' movimientos');
    };
  return `<div class="bar"><div class="ti"><h2>Pagos y gastos</h2><p class="s">${mesTxt(mes)}</p></div><div>${mesIn()}<button data-a="nm" data-t="egreso">Anotar egreso</button><button class="p" data-a="nm" data-t="ingreso">Anotar ingreso</button></div></div>
<div class="kps">${kp('Quedó este mes', en - sa, 'Lo que entró menos lo que salió', 'pri')}${kp(
    'Entró',
    en,
    cu((m) => m.tipo === 'ingreso'),
  )}${kp(
    'Salió',
    sa,
    cu((m) => m.tipo === 'egreso'),
  )}${kp('En efectivo', ef, 'Entró menos salió en efectivo')}</div>
<div class="bar fl2"><div><select id="fm" aria-label="Tipo"><option value="">Ingresos y egresos</option><option value="ingreso"${fm === 'ingreso' ? ' selected' : ''}>Solo ingresos</option><option value="egreso"${fm === 'egreso' ? ' selected' : ''}>Solo egresos</option></select><input id="q" type="search" placeholder="Buscar referencia, proveedor o cliente" aria-label="Buscar movimiento" value="${E(q)}"></div></div><section class="k">${movTabla(L)}</section>`;
}
const fila = (k, v, x = '') => `<p><span>${k}</span><b class="${x}">${C(v)}</b></p>`;
function panel() {
  const t = T.find((x) => x.id === mv.tid),
    e = $('pan');
  if (!e) return;
  if (!t) {
    e.innerHTML =
      '<p class="s">' +
      (comb(mv)
        ? 'Si este diésel fue para un trabajo, elegilo arriba y se resta de esa ganancia.'
        : 'Elegí el trabajo para ver cuánto lleva abonado y cuánto falta.') +
      '</p>';
    return;
  }
  const o = M.filter((m) => m.tid === t.id && m.id !== mv.id),
    v = mc(mv),
    S = (f) => o.filter(f).reduce((a, m) => a + mc(m), 0),
    c = cal(t);
  let H = '',
    L = [];
  if (mv.tipo === 'ingreso') {
    const a = S((m) => m.tipo === 'ingreso'),
      q = c.tot - a - v;
    L = o.filter((m) => m.tipo === 'ingreso');
    H =
      fila('Total de la proforma', c.tot) +
      fila('Ya abonó', a) +
      fila('Este pago', v) +
      (q < -1 ? fila('Paga de más', -q, 'bad') : fila('Queda debiendo', Math.max(0, q), q > 1 ? 'bad' : 'ok'));
  } else if (mv.cat === EGR[0]) {
    const n = (mv.prov || '').trim(),
      p = t.lin.filter((l) => (l.prov || '') === n).reduce((a, l) => a + lc(l, num(t.tc)), 0),
      f = (m) => m.tipo === 'egreso' && m.cat === EGR[0] && (m.prov || '') === n,
      a = S(f);
    L = o.filter(f);
    H =
      fila('Precio de ' + E(n || 'el proveedor'), p) +
      fila('Ya le pagaste', a) +
      fila('Este pago', v) +
      fila('Le quedás debiendo', Math.max(0, p - a - v), p - a - v > 1 ? 'bad' : 'ok');
  } else
    H =
      fila('Ganancia antes de este gasto', c.gan + (M.some((m) => m.id === mv.id) ? mc(M.find((m) => m.id === mv.id)) : 0)) +
      fila('Ganancia después', c.gan + (M.some((m) => m.id === mv.id) ? mc(M.find((m) => m.id === mv.id)) : 0) - v);
  e.innerHTML = `<h3>${E([t.num, t.cli].filter(Boolean).join(' · '))}</h3><div class="tot">${H}</div>${
    L.length
      ? '<p class="s" style="margin-top:10px">Pagos anteriores: ' +
        L.sort((a, b) => a.fecha.localeCompare(b.fecha))
          .map((m) => fe(m.fecha) + ' ' + C(mc(m)) + (m.ref ? ' (ref. ' + E(m.ref) + ')' : ''))
          .join('; ') +
        '</p>'
      : ''
  }`;
}
const sug = () => {
  const t = T.find((x) => x.id === mv.tid);
  if (!t || (num(mv.monto) && mv.monto !== antM)) return;
  let v = 0;
  const g = M.find((m) => m.id === mv.id && m.tid === t.id && m.tipo === mv.tipo),
    y = g ? mc(g) : 0;
  if (mv.tipo === 'ingreso') v = cal(t).deben + y;
  else if (mv.cat === EGR[0]) v = (deudas(t).find((d) => d[0] === (mv.prov || '').trim()) || [0, 0])[1] + y;
  antM = mv.monto = v > 1 ? r2(v / (mv.mon === 'U' ? num(mv.tc) || TC : 1)) : '';
};
const saldo = (t, ti) => {
  const c = cal(t);
  return ti === 'ingreso' ? (c.deben > 1 ? 'debe ' + C(c.deben) : 'pagado') : t.est;
};
function movForm() {
  const e = mv.tipo === 'egreso',
    g = M.some((m) => m.id === mv.id),
    ef = mv.met === 'Efectivo',
    b = (k, l, L) =>
      `<label>${l}<select data-o="m" data-k="${k}" id="m-${k}">${opt(L.includes(mv[k] || '') ? L : [...L, mv[k]], mv[k] || '')}</select></label>`;
  return `<div class="bar fo"><h2>${g ? 'Editar' : 'Anotar'} ${e ? 'egreso' : 'ingreso'}</h2><div><button data-a="cm">Volver</button><button class="p" data-a="gm">Guardar</button></div></div>
<section class="k fo">${mon2('m', 'monto', 'Monto', 'mon', mv.mon, 1)}<div class="g"><label>Tipo<select data-o="m" data-k="tipo" id="m-tipo">${opt(['ingreso', 'egreso'], mv.tipo, (x) => (x === 'ingreso' ? 'Ingreso (entra)' : 'Egreso (sale)'))}</select></label><label>Concepto<select data-o="m" data-k="cat" id="m-cat">${opt(e ? EGR : ING, mv.cat)}</select></label>
<label class="w">Proforma o trabajo<select data-o="m" data-k="tid" id="m-tid"><option value="">${T.some((t) => t.est === 'Proforma') ? 'General, sin trabajo (las proformas salen aquí al aprobarlas)' : 'General, sin trabajo'}</option>${T.filter(
    (t) => act(t) || t.id === mv.tid,
  )
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
    .map(
      (t) =>
        `<option value="${E(t.id)}"${t.id === mv.tid ? ' selected' : ''}>${E([t.num || fe(t.fecha), t.cli, saldo(t, mv.tipo)].filter(Boolean).join(' · '))}</option>`,
    )
    .join('')}</select></label></div>
${comb(mv) ? camposD() : ''}<div class="pan" id="pan"></div>
<div class="g">${inp('m', 'fecha', 'Fecha', 'date')}<label>Forma de pago<select data-o="m" data-k="met" id="m-met">${opt(MET, mv.met)}</select></label>
${ef ? '' : e ? b('ban', 'Banco de donde sale', BAN) + b('bde', 'Banco a donde entra', BDE) : b('ban', 'Banco a donde llegó', BAN)}
${mv.mon === 'U' ? inp('m', 'tc', 'Cambio del dólar', nm) : ''}
${ef ? '' : inp('m', 'ref', 'Número de referencia')}${inp('m', 'prov', e ? (ef ? 'A quién le entregaste' : 'A quién le pagaste') : 'Quién pagó', 'text', 'list="' + (e ? 'dl-prov' : 'dl-cli') + '"')}<div class="w">${inp('m', 'nota', 'Nota')}</div></div>
${e && !comb(mv) ? '<p class="s" style="margin-top:12px">Para pagarle a quien te dio la máquina o el material, elegí "Pago a proveedor" y escribí su nombre igual que en el trabajo. Así no se cuenta dos veces.</p>' : ''}${g ? '<button class="x bad" data-a="bm">Borrar</button>' : ''}</section>`;
}
const hrs = (l) => (l.tipo !== 'maq' ? 0 : num(l.hf) > num(l.hi) ? num(l.hf) - num(l.hi) : num(l.q)),
  h1 = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
function datos(k) {
  const J = T.filter((t) => act(t) && (t.fecha || '').startsWith(k)).map((t) => [t, cal(t)]),
    mm = M.filter((m) => (m.fecha || '').startsWith(k)),
    s = (f) => mm.filter(f).reduce((a, m) => a + mc(m), 0),
    G = {},
    Q = {},
    B = {};
  let ho = 0;
  mm.forEach((m) => {
    const e = m.tipo === 'egreso';
    if (e) G[m.cat] = (G[m.cat] || 0) + mc(m);
    const n = m.met === 'Efectivo' ? 'Efectivo ' + (m.mon === 'U' ? 'en dólares' : 'en ' + MO) : m.ban || 'Sin banco anotado',
      u = m.mon === 'U',
      b = (B[n + u] ??= { n, u, e: 0, x: 0 });
    b[e ? 'x' : 'e'] += num(m.monto);
  });
  J.forEach(([t]) =>
    t.lin.forEach((l) => {
      if (l.tipo !== 'maq' || (!num(l.hf) && !['Terminado', 'Cerrado'].includes(t.est))) return;
      const z = hrs(l),
        n = base(l.d || 'Máquina'),
        a = (Q[n] ??= { n: n[0].toUpperCase() + n.slice(1), h: 0, v: 0, c: 0, f: 0 });
      ho += z;
      a.h += z;
      a.v += lv(l, num(t.tc) || TC);
      a.c += lc(l, num(t.tc) || TC);
      if (!num(l.pc) && !/^propi[ao]/i.test(l.prov || '')) a.f = 1;
    }),
  );
  return {
    J,
    mm,
    G: Object.entries(G).sort((a, b) => b[1] - a[1]),
    Q: Object.values(Q).sort((a, b) => b.h - a.h),
    B: Object.values(B),
    ho,
    en: s((m) => m.tipo === 'ingreso'),
    sa: s((m) => m.tipo === 'egreso'),
    ut:
      J.reduce((a, [, c]) => a + c.gan, 0) -
      s((m) => m.tipo === 'egreso' && suelto(m)) +
      s((m) => m.tipo === 'ingreso' && suelto(m)),
  };
}
const mesAnt = (m) => {
  const d = new Date(+m.slice(0, 4), +m.slice(5) - 2, 1);
  return d.getFullYear() + '-' + p2(d.getMonth() + 1);
};
function consejos(k, d) {
  const R = [],
    ag = (t, x) => R.push([t, x]),
    ds = (f) => Math.floor((new Date(hoy()) - new Date(f)) / 864e5),
    nom = (L) =>
      L.slice(0, 3)
        .map((t) => t.cli)
        .join(', ') + (L.length > 3 ? ' y ' + (L.length - 3) + ' más' : '');
  const per = d.J.filter(([, c]) => c.gan < -1);
  if (per.length)
    ag(
      'Trabajos con pérdida',
      per.map(([t, c]) => t.cli + ' (' + C(c.gan) + ')').join(', ') +
        '. Revisá qué costo se pasó antes de volver a cotizar algo parecido.',
    );
  const fal = d.J.filter(([t]) => t.lin.some((l) => !num(l.pc) && !/^propi[ao]/i.test(l.prov || ''))).map((j) => j[0]);
  if (fal.length) ag('Falta el precio del proveedor', nom(fal) + '. Hasta que lo pongás, la utilidad sale más alta de lo real.');
  const co = T.filter(act)
    .map((t) => [t, cal(t)])
    .filter(([t, c]) => c.deben > 1 && t.fecha && ds(t.fecha) >= 3)
    .sort((a, b) => b[1].deben - a[1].deben);
  if (co.length)
    ag(
      'Cobrá primero a ' + co[0][0].cli,
      'Debe ' +
        C(co[0][1].deben) +
        ' desde el ' +
        fe(co[0][0].fecha) +
        '. En total hay ' +
        C(co.reduce((a, x) => a + x[1].deben, 0)) +
        ' por cobrar de trabajos con más de 3 días.',
    );
  const pf = T.filter((t) => t.est === 'Proforma');
  if (pf.length)
    ag(
      pf.length + (pf.length === 1 ? ' proforma sin aprobar' : ' proformas sin aprobar'),
      nom(pf) + ', por ' + C(pf.reduce((a, t) => a + cal(t).v, 0)) + '. Escribiles y aprobá las que cierren.',
    );
  const g = d.G.filter((x) => x[0] !== EGR[0])[0];
  if (g && d.sa && g[1] / d.sa >= 0.2)
    ag(
      g[0] + ' es tu mayor gasto aparte de proveedores',
      C(g[1]) + ', el ' + Math.round((g[1] / d.sa) * 100) + '% de lo que salió. Ahí es donde más se nota un ahorro.',
    );
  d.Q.filter((m) => m.v && !m.f && (m.v - m.c) / m.v < 0.2).forEach((m) =>
    ag(
      m.n + ' deja poco',
      'Te queda el ' +
        Math.round(((m.v - m.c) / m.v) * 100) +
        '% de lo que cobrás, ' +
        C((m.v - m.c) / m.h) +
        ' por hora. Negociá con el proveedor o subí la tarifa.',
    ),
  );
  const mi = d.J.filter(([t]) => t.lin.some((l) => l.tipo === 'maq' && num(l.hf) > num(l.hi) && num(l.q) < num(l.min))).map(
    (j) => j[0],
  );
  if (mi.length)
    ag('Trabajos cobrados por debajo del mínimo', nom(mi) + '. Confirmá que fue por lluvia o menos de la mitad del tiempo.');
  const sr = d.mm.filter((m) => num(m.monto) && m.met !== 'Efectivo' && (!m.ref || !m.ban)).length;
  if (sr)
    ag(
      sr + (sr === 1 ? ' movimiento sin banco o referencia' : ' movimientos sin banco o referencia'),
      'Completalos para poder comprobarlos con el estado de cuenta.',
    );
  const a = datos(mesAnt(k));
  if (a.J.length && d.J.length)
    ag(
      d.ut >= a.ut ? 'La utilidad subió' : 'La utilidad bajó',
      'Este mes va en ' + C(d.ut) + ' y el anterior cerró en ' + C(a.ut) + '.',
    );
  return R;
}
const barras = (L, mx) =>
  L.map(
    ([n, v]) => `<div class="ba"><span>${E(n)}</span><b>${C(v)}</b><i style="width:${Math.max(2, (v / mx) * 100)}%"></i></div>`,
  ).join('');
function repMes() {
  const d = datos(mes),
    P = d.J.filter(([, c]) => c.gan < -1),
    K = consejos(mes, d),
    mo = (u, n) => (u ? '$' + n.toLocaleString('en-US') : C(n));
  return `<div class="top"><div>Utilidad<strong>${C(d.ut)}</strong>${U(d.ut)}</div><div>Ingresos<strong>${C(d.en)}</strong></div><div>Egresos<strong>${C(d.sa)}</strong></div><div>Horas trabajadas<strong>${h1(d.ho)}</strong></div><div>Pérdidas<strong>${C(P.reduce((a, [, c]) => a + c.gan, 0))}</strong>${P.length} trabajo${P.length === 1 ? '' : 's'}</div></div>
<section class="k"><h3>Recomendaciones</h3>${K.length ? '<ul class="re">' + K.map(([t, x]) => `<li><b>${E(t)}</b><br>${E(x)}</li>`).join('') + '</ul>' : `<p class="s">${d.J.length || d.mm.length ? 'Nada urgente este mes.' : 'Aparecen cuando anotés trabajos, pagos y gastos.'}</p>`}</section>
<div class="two"><section class="k"><h3>Dónde está el mayor gasto</h3>${d.G.length ? barras(d.G, d.G[0][1]) : '<p class="s">Sin egresos este mes.</p>'}</section>
<section class="k"><h3>Utilidad por trabajo</h3>${tabla(
    [['Trabajo'], ['Venta', 1], ['Utilidad', 1]],
    d.J.slice()
      .sort((a, b) => a[1].gan - b[1].gan)
      .map(([t, c]) => [
        lk(t),
        C(c.v),
        sinp(t).length ? '<span class="s">Falta costo</span>' : `<b class="${c.gan < 0 ? 'bad' : 'ok'}">${C(c.gan)}</b>`,
      ]),
    'Sin trabajos aprobados este mes.',
  )}</section>
<section class="k"><h3>Horas por máquina</h3>${tabla(
    [['Máquina'], ['Horas', 1], ['Venta', 1], ['Te queda por hora', 1]],
    d.Q.map((m) => [E(m.n), h1(m.h), C(m.v), m.f ? 'Falta costo' : m.h ? C((m.v - m.c) / m.h) : '']),
    'Se llenan con el horómetro de cada trabajo.',
  )}</section>
<section class="k"><h3>Movimiento por banco</h3>${tabla(
    [['Cuenta'], ['Entró', 1], ['Salió', 1], ['Diferencia', 1]],
    d.B.map((b) => [E(b.n), mo(b.u, b.e), mo(b.u, b.x), `<b class="${b.e - b.x < 0 ? 'bad' : 'ok'}">${mo(b.u, b.e - b.x)}</b>`]),
    'Sin movimientos este mes.',
  )}</section></div>`;
}
function reportes() {
  const Y = mes.slice(0, 4),
    R = MES.map((n, i) => {
      const k = Y + '-' + p2(i + 1),
        J = T.filter((t) => act(t) && (t.fecha || '').startsWith(k)).map(cal),
        mm = M.filter((m) => (m.fecha || '').startsWith(k)),
        s = (f) => mm.filter(f).reduce((a, m) => a + mc(m), 0);
      return {
        n,
        v: J.reduce((a, c) => a + c.v, 0),
        i: J.reduce((a, c) => a + c.iva, 0),
        e: s((m) => m.tipo === 'ingreso'),
        x: s((m) => m.tipo === 'egreso'),
        g:
          J.reduce((a, c) => a + c.gan, 0) -
          s((m) => m.tipo === 'egreso' && suelto(m)) +
          s((m) => m.tipo === 'ingreso' && suelto(m)),
      };
    }),
    z = (k) => R.reduce((a, r) => a + r[k], 0);
  return `<div class="bar"><h2>Reporte de ${mesTxt(mes)}</h2><div>${mesIn()}<button class="p" data-a="pm" data-t="${mes}">Reporte en PDF</button><button data-a="xls" data-t="${mes}">Excel de ${MES[+mes.slice(5) - 1]}</button><button data-a="xls" data-t="${Y}">Excel del año</button></div></div>${repMes()}<section class="k"><h3>Año ${Y}, mes por mes</h3>${tabla(
    [['Mes'], ['Ventas', 1], [E(IMP), 1], ['Ingresos', 1], ['Egresos', 1], ['Utilidad', 1]],
    R.filter((r) => r.v || r.e || r.x)
      .map((r) => [r.n, C(r.v), C(r.i), C(r.e), C(r.x), `<b class="${r.g < 0 ? 'bad' : 'ok'}">${C(r.g)}</b>`])
      .concat([['<b>Total</b>', C(z('v')), C(z('i')), C(z('e')), C(z('x')), `<b>${C(z('g'))}</b>`]]),
    '',
  )}</section><p class="s">La utilidad cuenta los trabajos aprobados según su fecha, menos proveedores y gastos, aunque todavía no te hayan pagado. Ingresos y egresos cuentan el dinero según el día en que se movió.</p>`;
}
const GL = 3.78541,
  DIE = num(NE.combustible),
  EQ = [
    ...NE.camiones.map((c) => [c.n, 'km']),
    ...NE.maquinas.map((m) => [
      m.n,
      'h',
      m.m === 'U' ? num(m.p) : num(m.p) / TC,
      num(m.g1),
      num(m.g2) || num(m.g1),
      !!m.lowboy,
      num(m.min) || 1,
      num(m.camion),
    ]),
  ],
  esKm = (e) => (EQ.find((x) => x[0] === e) || [])[1] !== 'h',
  comb = (m) => m.tipo === 'egreso' && m.cat === 'Combustible',
  gal = (m) => (m.uni === 'G' ? num(m.can) : num(m.can) / GL),
  n1 = (n, k = 1) => n.toLocaleString('en-US', { maximumFractionDigits: k });
const precioD = () => {
  const m = M.filter((m) => comb(m) && num(m.pre)).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))[0];
  return m ? r2(m.uni === 'G' ? num(m.pre) / GL : num(m.pre)) : DIE;
};
function consumo(e, X = M) {
  let p = null,
    g = 0,
    c = 0;
  const R = [];
  X.filter((m) => comb(m) && m.eq === e && num(m.lec))
    .sort((a, b) => num(a.lec) - num(b.lec) || (a.fecha || '').localeCompare(b.fecha || ''))
    .forEach((m) => {
      g += gal(m);
      c += mc(m);
      if (m.lle === false) return;
      if (p && num(m.lec) > num(p.lec)) R.push({ m, d: num(m.lec) - num(p.lec), g, c });
      p = m;
      g = 0;
      c = 0;
    });
  const d = R.reduce((a, x) => a + x.d, 0),
    G = R.reduce((a, x) => a + x.g, 0),
    co = R.reduce((a, x) => a + x.c, 0);
  return { R, p, d, g: G, c: co };
}
const rend = (e, x) => (!x.g || !x.d ? '' : esKm(e) ? n1(x.d / x.g) + ' km por galón' : n1(x.g / x.d, 2) + ' galones por hora');
function pistaD() {
  const e = $('gas');
  if (!e || !mv) return;
  const g = gal(mv),
    x = consumo(mv.eq, M.filter((m) => m.id !== mv.id).concat({ ...mv })),
    y = x.R.find((q) => q.m.id === mv.id),
    u = consumo(
      mv.eq,
      M.filter((m) => m.id !== mv.id),
    ).p,
    k = esKm(mv.eq);
  let t = g ? n1(g, 2) + ' galones. ' : '';
  if (y)
    t += k
      ? `Recorrió ${n1(y.d)} km: ${rend(mv.eq, y)}, ${C2(y.c / y.d)} por km.`
      : `Trabajó ${n1(y.d)} horas: ${rend(mv.eq, y)}, ${C2(y.c / y.d)} por hora.`;
  else if (u && num(mv.lec) && num(mv.lec) <= num(u.lec))
    t += `La lectura es menor o igual que la última (${n1(num(u.lec))}). Revisala.`;
  else if (!u)
    t += num(mv.lec)
      ? 'Este es el punto de partida. El consumo sale en el próximo llenado.'
      : 'Poné la lectura del ' + (k ? 'kilometraje' : 'horómetro') + ' para calcular el consumo.';
  else t += `Última lectura con tanque lleno: ${n1(num(u.lec))}.`;
  e.textContent = t;
}
function camposD() {
  mv.uni = mv.uni || 'L';
  if (!mv.pre) mv.pre = mv.uni === 'G' ? r2(precioD() * GL) : precioD();
  if (mv.lle === undefined) mv.lle = true;
  const k = esKm(mv.eq);
  return `<div class="pan"><div class="g"><label>Equipo<select data-o="m" data-k="eq" id="m-eq">${opt(['', ...EQ.map((e) => e[0])], mv.eq || '', (x) => x || 'Elegí el equipo')}</select></label>${inp('m', 'lec', k ? 'Kilometraje al llenar' : 'Horómetro al llenar', nm)}<label>Medida<select data-o="m" data-k="uni" id="m-uni">${opt(['L', 'G'], mv.uni, (x) => (x === 'L' ? 'Litros' : 'Galones'))}</select></label>${inp('m', 'can', mv.uni === 'L' ? 'Litros que le cupieron' : 'Galones que le cupieron', nm)}${inp('m', 'pre', mv.uni === 'L' ? 'Precio por litro, ' + MO : 'Precio por galón, ' + MO, nm)}</div><label class="sw" style="margin:14px 0 6px"><span>Quedó lleno<small>Con el tanque lleno se puede medir el consumo</small></span><input type="checkbox" role="switch" data-o="m" data-k="lle" id="m-lle"${mv.lle !== false ? ' checked' : ''}></label><p class="s" id="gas"></p></div>`;
}
function diesel() {
  const pl = precioD(),
    pg = pl * GL,
    L = M.filter(comb),
    me = L.filter((m) => (m.fecha || '').startsWith(mes)),
    ca = EQ.map((e) => [e, consumo(e[0]), L.some((m) => m.eq === e[0])]);
  return `<div class="bar"><h2>Diésel</h2><div>${mesIn()}<button class="p" data-a="cb">Anotar llenado</button></div></div>
<div class="top"><div>Gastado en ${MES[+mes.slice(5) - 1]}<strong>${C(me.reduce((a, m) => a + mc(m), 0))}</strong>${n1(me.reduce((a, m) => a + gal(m), 0))} galones</div><div>Precio que usás<strong>${C2(pl)}</strong>por litro, ${C2(pg)} el galón</div></div>
<div class="dz"><section class="k"><h3>Consumo medido</h3><div class="ls">${ca
    .filter(([e, , h]) => h || e[1] === 'km')
    .map(
      ([e, x]) =>
        `<div class="li di"><span class="l1"><b>${e[0]}</b><small>${x.p ? 'Última lectura: ' + n1(num(x.p.lec)) + (e[1] === 'km' ? ' km' : ' h') + ', ' + fe(x.p.fecha) : 'Falta la primera lectura con el tanque lleno'}</small></span><span class="l2"><small>Consumo</small><b>${rend(e[0], x) || 'Por medir'}</b></span><span class="l2"><small>${e[1] === 'km' ? 'Cada km' : 'Cada hora'}</small>${x.d ? C2(x.c / x.d) : 'Por medir'}</span><button data-a="cb" data-t="${e[0]}">${x.p ? 'Llenado' : 'Poner lectura'}</button></div>`,
    )
    .join(
      '',
    )}</div><p class="s">La primera vez, con el tanque lleno, poné solo la lectura y dejá los litros vacíos. Después, cada vez que se guarde, anotá la lectura y lo que le cupo.</p></section>
<section class="k dt"><h3>Cuánto diésel lleva cada hora</h3>${tabla(
    [
      ['Máquina'],
      ['Galones por hora', 1],
      ['Diésel por hora', 1],
      ['Cobrás por hora', 1],
      ['Queda para proveedor y ganancia', 1],
    ],
    ca
      .filter(([e]) => e[1] === 'h')
      .map(([e, x]) => {
        const z = x.d && x.g ? [x.g / x.d, x.g / x.d] : [e[3], e[4]],
          f = (a, b, k) => (k(a) === k(b) ? k(a) : k(a) + ' a ' + k(b)),
          D = (n) => C2(n * TC);
        return [
          `<b>${e[0]}</b><br><small>${x.d ? 'Medido por vos' : 'Referencia'}</small>`,
          f(z[0], z[1], (n) => n1(n, 2)),
          f((z[0] * pg) / TC, (z[1] * pg) / TC, D),
          C2(e[2] * TC),
          f(e[2] - (z[1] * pg) / TC, e[2] - (z[0] * pg) / TC, D),
        ];
      }),
    '',
  )}</section>
<section class="k"><h3>Llenados de ${MES[+mes.slice(5) - 1]}</h3>${tabla(
    [['Fecha'], ['Equipo'], ['Lectura', 1], ['Galones', 1], ['Monto', 1], ['']],
    me
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || num(b.lec) - num(a.lec))
      .map((m) => {
        const x = consumo(m.eq).R.find((q) => q.m.id === m.id);
        return [
          fe(m.fecha),
          `<b>${E(m.eq || 'Sin equipo')}</b>${x ? '<br><small>' + rend(m.eq, x) + '</small>' : ''}`,
          num(m.lec) ? n1(num(m.lec)) : '',
          num(m.can) ? n1(gal(m), 2) : 'Punto de partida',
          C(mc(m)),
          `<button data-a="em" data-id="${E(m.id)}">Editar</button>`,
        ];
      }),
    'Sin llenados este mes.',
  )}</section></div>`;
}
const LUG = Object.fromEntries(NE.zonas.map((z) => [z.n, [num(z.lat), num(z.lon)]]));
const punto = (x) => {
  let u = String(x || '');
  try {
    u = decodeURIComponent(u);
  } catch (e) {}
  const m = u.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || u.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  return m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180 ? [+m[1], +m[2]] : null;
};
const sitio = (o) => punto(o.xy) || LUG[o.lu] || null,
  km2 = (a, b) => {
    const R = Math.PI / 180,
      x =
        Math.sin(((b[0] - a[0]) * R) / 2) ** 2 + Math.cos(a[0] * R) * Math.cos(b[0] * R) * Math.sin(((b[1] - a[1]) * R) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(x)) * 1.3;
  };
const llano = (x) =>
    String(x || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/retroexcavadora|retro/, 'backhoe')
      .replace(/motoniveladora/, 'patrol')
      .replace(/ con operador.*/, '')
      .trim(),
  igual = (a, b) => {
    a = llano(a);
    b = llano(b);
    return !!a && !!b && (a === b || (a !== 'camion' && b !== 'camion' && (a.includes(b) || b.includes(a))));
  };
const provs = () => PV.filter((p) => p.id !== 'ajustes');
let AJ = null;
const ajus = () => (AJ = AJ || { id: 'ajustes', con: '', ...PV.find((p) => p.id === 'ajustes') });
const UNI = { hora: 'hora', viaje: 'viaje', servicio: 'servicio', dia: 'día', km: 'km' },
  CAL = [
    ['pun', 'Puntualidad'],
    ['equ', 'Estado del equipo'],
    ['tra', 'Trato y seriedad'],
  ],
  VE = ['', 'Sí, lo recomiendo', 'Solo si no hay otro', 'No lo vuelvo a llamar'];
const nota5 = (p) => {
    const L = CAL.map((c) => num(p[c[0]])).filter(Boolean);
    return L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0;
  },
  est5 = (n) =>
    n
      ? `<span class="st" role="img" aria-label="${n1(n)} de 5"><i style="width:${n * 20}%"></i></span> ${n1(n)}`
      : '<span class="s">Sin evaluar</span>';
const hist = (n) => {
  const J = T.filter((t) => act(t) && t.lin.some((l) => llano(l.prov) === llano(n)));
  let v = 0,
    c = 0;
  J.forEach((t) =>
    t.lin.forEach((l) => {
      if (llano(l.prov) === llano(n)) {
        v += lv(l, num(t.tc) || TC);
        c += lc(l, num(t.tc) || TC);
      }
    }),
  );
  const pg = M.filter((m) => m.tipo === 'egreso' && m.cat === EGR[0] && llano(m.prov) === llano(n)).reduce(
    (a, m) => a + mc(m),
    0,
  );
  return { n: J.length, v, c, debe: c - pg };
};
const mia = (p) => /^propi[ao]/i.test(p.nom),
  dias = (f) => (f ? Math.floor((new Date(hoy()) - new Date(f)) / 864e5) : 0),
  precioO = (o, p) =>
    !num(o.pre)
      ? p && mia(p)
        ? 'es tuya'
        : 'falta precio'
      : `${din(o.pre, o.mon)} por ${UNI[o.uni] || 'hora'}${o.uni === 'hora' ? (o.die === 'sin' ? ', sin diésel' : ', con diésel') : ''}${num(o.cap) ? ', ' + n1(num(o.cap)) + ' m³' : ''}${dias(o.fp) > 90 ? ' (precio de hace ' + Math.round(dias(o.fp) / 30) + ' meses)' : ''}`;
const pesada = (d) => {
    const e = eq(d);
    return !!(e && e[5]);
  },
  lowb = (km) =>
    provs()
      .flatMap((p) =>
        p.of
          .filter((o) => /lowboy/i.test(o.d) && num(o.pre))
          .map((o) => ({ p, v: fx(num(o.pre) * (o.uni === 'km' ? 2 * (km || 0) : 1), o.mon, TC) })),
      )
      .filter((x) => x.v > 0)
      .sort((a, b) => a.v - b.v)[0],
  falto = (p) =>
    mia(p)
      ? []
      : [
          !p.of.length && 'qué ofrece',
          p.of.some((o) => !num(o.pre)) && 'precio',
          !sitio(p) && 'ubicación',
          !p.tel && 'teléfono',
        ].filter(Boolean),
  inic = (n) =>
    E(
      String(n || '?')
        .replace(/^(el|los|la) |[^\p{L}\d ]/giu, '')
        .split(/\s+/)
        .map((x) => x[0])
        .slice(0, 2)
        .join('')
        .toUpperCase(),
    );
const pide = (p, d) => {
  const t = waN(p.tel);
  return !t
    ? ''
    : 'https://wa.me/' +
        t +
        '?text=' +
        encodeURIComponent(
          'Hola, le saluda ' +
            (NE.firma ? NE.firma + ', de ' : '') +
            NE.nombre +
            '. Estoy actualizando mi lista de proveedores para enviarle trabajo cuando salga. ¿Me ayuda con estos datos de ' +
            d.toLowerCase() +
            '?\n1. Precio con operador y diésel, y sin diésel\n2. Mínimo\n3. Si usted lo traslada, cuánto cobra\n4. Su ubicación por aquí\nGracias.',
        );
};
let vp = 'eq',
  fc = '';
const npv = (o = {}) => ({
  id: uid(),
  nom: '',
  tel: '',
  lu: '',
  xy: '',
  ve: '',
  pun: '',
  equ: '',
  tra: '',
  lle: 'yo',
  tb: '',
  tk: '',
  nota: '',
  of: [],
  ...o,
});
const estr = (p, k) =>
  `<div class="ee" role="group" aria-label="${CAL.find((c) => c[0] === k)[1]}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-a="ee" data-t="${k}" data-n="${n}" aria-label="${n} de 5" aria-pressed="${num(p[k]) >= n}">★</button>`).join('')}</div>`;
function proveedores() {
  if (pr) return provForm();
  const X = provs(),
    AL = X.filter((p) => !mia(p)),
    okp = AL.filter((p) => p.of.length && p.of.every((o) => num(o.pre))).length,
    oku = AL.filter(sitio).length,
    GR = new Map();
  X.forEach((p) =>
    p.of.forEach((o) => {
      const e = eq(o.d),
        k = e
          ? e[0]
          : /volquete/i.test(o.d)
            ? 'Volquete'
            : /cisterna/i.test(o.d)
              ? 'Cisterna de agua'
              : /lowboy/i.test(o.d)
                ? 'Lowboy'
                : /plataforma/i.test(o.d)
                  ? 'Camión plataforma'
                  : o.d.trim() || 'Sin nombre';
      if (!GR.has(k)) GR.set(k, []);
      GR.get(k).push([p, o]);
    }),
  );
  const G = [...GR].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])),
    L = X.filter(
      (p) =>
        (!q || llano([p.nom, p.lu, p.nota, ...p.of.map((o) => o.d)].join(' ')).includes(llano(q))) &&
        (!fc || falto(p).includes(fc)),
    ).sort((a, b) => mia(b) - mia(a) || nota5(b) - nota5(a) || a.nom.localeCompare(b.nom)),
    su = [...new Set(T.flatMap((t) => t.lin.map((l) => (l.prov || '').trim())))].filter(
      (n) => n && !/^propi[ao]/i.test(n) && !X.some((p) => llano(p.nom) === llano(n)),
    );
  return `<div class="bar"><div class="ti"><h2>Proveedores</h2><p class="s">${AL.length} en tu lista · ${okp} con precios completos · ${oku} con ubicación</p></div><div><button class="p" data-a="pn">Agregar proveedor</button></div></div>
<div class="pg2"><div><div class="bar" style="margin-bottom:14px"><div class="se" role="group" aria-label="Ver">${[
    ['eq', 'Por equipo'],
    ['pv', 'Por proveedor'],
  ]
    .map(([k, l]) => `<button data-a="vp" data-t="${k}" aria-pressed="${vp === k}">${l}</button>`)
    .join(
      '',
    )}</div>${vp === 'pv' ? `<div class="ch">${['', 'precio', 'ubicación', 'teléfono'].map((k) => `<button data-a="fc" data-t="${k}" aria-pressed="${fc === k}">${k ? 'Falta ' + k : 'Todos'} <b>${k ? AL.filter((p) => falto(p).includes(k)).length : X.length}</b></button>`).join('')}</div>` : ''}</div>
${
  !X.length
    ? '<section class="k"><p class="s">Agregá al primero: nombre, dónde está y lo que cobra. Después lo comparás con los demás.</p></section>'
    : vp === 'eq'
      ? `<div class="ge">${G.map(
          ([k, Z]) =>
            `<section class="k"><h3>${E(k)}<span class="cu2">${Z.length}</span></h3>${Z.sort(
              (a, b) =>
                mia(b[0]) - mia(a[0]) ||
                !num(a[1].pre) - !num(b[1].pre) ||
                fx(num(a[1].pre), a[1].mon, TC) - fx(num(b[1].pre), b[1].mon, TC),
            )
              .map(
                ([p, o]) =>
                  `<button class="pe" data-a="pe" data-id="${E(p.id)}"><i class="av3">${inic(p.nom)}</i><span><b>${E(p.nom)}</b><small>${E(p.lu || (punto(p.xy) ? 'Ubicación exacta' : 'Sin ubicación'))}</small></span><span class="${num(o.pre) ? '' : 's'}">${num(o.pre) ? `<b>${din(o.pre, o.mon)}</b><small>${o.uni === 'hora' ? (o.die === 'sin' ? 'sin diésel' : 'con diésel') : 'por ' + UNI[o.uni]}</small>` : mia(p) ? 'Es tuyo' : '<em>Falta precio</em>'}</span></button>`,
              )
              .join('')}</section>`,
        ).join('')}</div>`
      : `<input id="q" class="bu" type="search" placeholder="Buscar por nombre, máquina o lugar" aria-label="Buscar proveedor" value="${E(q)}"><section class="k"><div class="ls">${
          L.map((p) => {
            const h = hist(p.nom),
              f = falto(p);
            return `<button class="li pv" data-a="pe" data-id="${E(p.id)}"><i class="av3">${inic(p.nom)}</i><span class="l1"><b>${E(p.nom)}</b><small>${E([p.lu || (punto(p.xy) ? 'Ubicación exacta' : ''), p.tel].filter(Boolean).join(' · ')) || 'Sin ubicación'}</small></span><span>${p.of.map((o) => `<span class="tg${num(o.pre) ? ' si' : ''}">${E(o.d)}${num(o.pre) ? ' ' + din(o.pre, o.mon) : ''}</span>`).join('') || '<small>Sin equipos</small>'}</span><span>${est5(nota5(p))}<small>${h.n ? h.n + ' trabajo' + (h.n === 1 ? '' : 's') + (h.debe > 1 ? ', le debés ' + C(h.debe) : ', al día') : p.ve ? E(p.ve) : 'Sin trabajos'}</small></span><span>${f.length ? `<small class="fa">Falta ${f.join(', ')}</small>` : mia(p) ? '<small>Lo tuyo</small>' : '<small class="ok">Completo</small>'}</span></button>`;
          }).join('') || '<p class="s">Ninguno coincide.</p>'
        }</div></section>`
}
${su.length ? `<section class="k"><p class="s" style="margin-bottom:10px">Ya los usaste en trabajos y no están en la lista:</p><div class="lk">${su.map((n) => `<button data-a="pn" data-t="${E(n)}">+ ${E(n)}</button>`).join('')}</div></section>` : ''}</div>${X.length ? compara() : ''}</div>`;
}
const miN = (e) => e[6],
  minDe = (d) => {
    const e = eq(d);
    return e ? e[6] : num(NE.minimo) || 4;
  };
function eq(d) {
  const H = EQ.filter((e) => e[1] === 'h'),
    p = llano(d).split(' ')[0],
    Z = H.filter((e) => llano(e[0]).split(' ')[0] === p);
  return H.find((e) => llano(e[0]) === llano(d)) || H.find((e) => igual(e[0], d)) || (Z.length === 1 ? Z[0] : undefined);
}
function calculaP() {
  const t = T.find((x) => x.id === cq.tid),
    ob = t ? punto(t.mapa) : sitio(cq),
    pg = precioD() * GL,
    aj = ajus(),
    R = [];
  provs().forEach((p) =>
    p.of.forEach((o) => {
      if (!igual(o.d, cq.d) || (!num(o.pre) && !mia(p))) return;
      const n = Math.max(num(cq.h) || 1, num(o.min)),
        ps = sitio(p),
        km = ob && ps ? km2(ps, ob) : null,
        e = eq(o.d),
        ho = o.uni === 'hora',
        b = fx(n * num(o.pre) * (o.uni === 'km' ? km || 0 : 1), o.mon, TC);
      let di = 0,
        tr = 0,
        ft = '',
        lb = '';
      if (ho && o.die === 'sin') {
        if (e) {
          const x = consumo(e[0]);
          di = (x.d && x.g ? x.g / x.d : (e[3] + e[4]) / 2) * pg * n;
        } else ft = 'falta el diésel';
      }
      if (ho) {
        if (p.lle === 'prov') tr = km !== null ? fx(num(p.tb) + num(p.tk) * km, 'U', TC) : fx(num(p.tb), 'U', TC);
        else if (pesada(o.d)) {
          const w = lowb(km);
          if (w) {
            tr = w.v;
            lb = 'Lowboy de ' + w.p.nom;
          } else ft = [ft, 'falta el precio del lowboy'].filter(Boolean).join(', ');
        } else if (km !== null) {
          const ca = e ? e[7] : 0,
            ck = num(aj['k' + ca]);
          if (ck) {
            const vj = n > 4 ? 2 : 1;
            tr = 2 * km * ck * vj + num(aj.con);
            lb = (NE.camiones[ca] || { n: 'Tu camión' }).n + (vj > 1 ? ', 2 viajes' : ', 1 viaje');
          }
        }
        if (!tr && !/lowboy/.test(ft)) ft = [ft, 'sin contar traslado'].filter(Boolean).join(', ');
      }
      R.push({ p, o, n, km, b, di, tr, ft, lb, cu: num(o.cap) && o.uni === 'viaje' ? b / n / num(o.cap) : 0, tot: b + di + tr });
    }),
  );
  return { t, ob, R: R.sort((a, b) => (a.p.ve === VE[3]) - (b.p.ve === VE[3]) || !!a.ft - !!b.ft || a.tot - b.tot) };
}
const sinPre = () => {
  const L = provs()
    .filter((p) => !mia(p) && p.of.some((o) => igual(o.d, cq.d) && !num(o.pre)))
    .map((p) => E(p.nom));
  return L.length ? ' <b>También tienen, falta su precio:</b> ' + L.join(', ') + '.' : '';
};
function tablaP() {
  const { t, ob, R } = calculaP(),
    x = cq.d && R.length ? R[0] : null,
    l = t && t.lin.findIndex((l) => igual(l.d, cq.d)),
    e = eq(cq.d);
  return !cq.d
    ? '<p class="s">Elegí qué necesitás.</p>'
    : !R.length
      ? '<p class="s">Todavía no hay precios para comparar.' + sinPre() + '</p>'
      : `<ol class="rk">${R.map((z, i) => `<li class="cp${i ? '' : ' me'}"><div><b>${E(z.p.nom)}</b><strong>${C(z.tot)}</strong></div><small>${E(precioO(z.o, z.p))}${z.km !== null ? ' · a unos ' + n1(z.km, 0) + ' km de la obra' : ''}${z.p.ve === VE[3] ? ' · No lo vuelvo a llamar' : ''}</small><dl><div><dt>Servicio</dt><dd>${C(z.b)}</dd></div><div><dt>Diésel</dt><dd>${z.di ? C(z.di) : z.o.uni === 'hora' && z.o.die !== 'sin' ? 'Incluido' : 'No lleva'}</dd></div><div><dt>${z.lb ? E(z.lb) : 'Traslado'}</dt><dd>${z.tr ? C(z.tr) : /lowboy/.test(z.ft) ? 'Falta lowboy' : 'Sin contar'}</dd></div>${z.cu ? `<div><dt>Cada m³</dt><dd>${C(z.cu)}</dd></div>` : ''}</dl>${l >= 0 ? `<button data-a="pu" data-id="${E(z.p.id)}" data-i="${z.p.of.indexOf(z.o)}">Usar en este trabajo</button>` : ''}</li>`).join('')}</ol><p class="s">${R.length > 1 && x ? `<b class="ok">${E(x.p.nom)}${x.p === R[1].p ? (x.o.die === 'sin' ? ', sin diésel,' : ', con diésel,') : ''}</b> ${R[1].ft && !x.ft ? 'es el único con el costo completo; falta comparar con' : R[1].tot - x.tot < 1 ? 'cuesta lo mismo que' : 'sale ' + C(R[1].tot - x.tot) + ' más barato que'} ${x.p === R[1].p ? 'su otra opción' : E(R[1].p.nom)}. ${R.some((z) => z.ft) ? '<b>A alguno le falta el traslado o el diésel: completalo antes de decidir.</b> ' : ''}` : ''}${nota5(x.p) && nota5(x.p) < 3 ? 'Ojo: tiene mala evaluación. ' : ''}${e && x.o.uni === 'hora' ? `Por ${n1(Math.max(num(cq.h), miN(e)))} horas cobrás ${C(e[2] * TC * Math.max(num(cq.h), miN(e)))}, sin contar el traslado que le cobrás al cliente. ` : ''}${!ob ? 'Poné el lugar de la obra para ver la distancia. ' : 'La distancia es aproximada. '}${R.length === 1 && x.ft ? 'Falta el costo del traslado o del diésel.' : ''}${mia(x.p) ? ' A la tuya sumale el operador y el desgaste.' : ''}${sinPre()}</p>`;
}
function compara() {
  const D = [...new Map(provs().flatMap((p) => p.of.map((o) => [llano(o.d), o.d]))).values()].filter(Boolean).sort(),
    J = T.filter((t) => ['Proforma', 'Aprobado', 'En curso'].includes(t.est) && punto(t.mapa));
  if (!D.includes(cq.d)) cq.d = D[0] || '';
  return `<section class="k cmpa"><h3>¿Quién me conviene?</h3><div class="g"><label>Qué necesitás<select data-o="q" data-k="d" id="q-d">${D.map((d) => `<option value="${E(d)}"${d === cq.d ? ' selected' : ''}>${E(d)}</option>`).join('')}</select></label>${inp('q', 'h', 'Horas o viajes', nm)}<label>Lugar de la obra<select id="q-lu"><option value="">Elegí el lugar</option>${J.length ? `<optgroup label="Tus trabajos">${J.map((t) => `<option value="t:${E(t.id)}"${t.id === cq.tid ? ' selected' : ''}>${E(t.cli + (t.lugar ? ', ' + t.lugar : ''))}</option>`).join('')}</optgroup>` : ''}<optgroup label="Zonas">${Object.keys(
    LUG,
  )
    .map((k) => `<option value="z:${k}"${!cq.tid && k === cq.lu ? ' selected' : ''}>${k}</option>`)
    .join('')}</optgroup></select></label>${inp('q', 'xy', 'O pegá la ubicación')}</div>
<details class="aj"><summary>Costo de tus camiones</summary><div class="g">${NE.camiones.map((c, i) => inp('j', 'k' + i, E(c.n) + ', ' + MO + ' por km', nm)).join('')}${inp('j', 'con', 'Conductor por servicio, ' + MO, nm)}</div><p class="s" style="margin-top:8px">${NE.camiones
    .map((c) => [c.n, consumo(c.n)])
    .filter(([, x]) => x.d)
    .map(([n, x]) => E(n) + ' gasta ' + C2(x.c / x.d) + ' de combustible por km.')
    .join(
      ' ',
    )} Sumale llantas y mantenimiento. Cada máquina va en su propio viaje; las pesadas van en lowboy. Hasta 4 horas el camión espera; si son más, se cuentan dos viajes, dejarla y recogerla.</p></details><div id="cmp">${tablaP()}</div></section>`;
}
function provForm() {
  const p = pr,
    g = PV.some((x) => x.id === p.id),
    h = hist(p.nom),
    u = sitio(p);
  return `<div class="bar fo"><h2>${E(p.nom || 'Proveedor nuevo')}</h2><div><button data-a="pc">Volver</button><button class="p" data-a="pg">Guardar</button></div></div>
<section class="k fo"><h3>Quién es y dónde está</h3><div class="g">${inp('p', 'nom', 'Nombre', 'text', 'list="dl-prov"')}${inp('p', 'tel', 'Teléfono', 'tel')}<label>Zona<select data-o="p" data-k="lu" id="p-lu"><option value="">Elegí la zona</option>${(LUG[p.lu] || !p.lu ? Object.keys(LUG) : [p.lu, ...Object.keys(LUG)]).map((k) => `<option value="${E(k)}"${k === p.lu ? ' selected' : ''}>${E(k)}${LUG[k] ? '' : ' (sin medir)'}</option>`).join('')}</select></label><div class="w">${inp('p', 'xy', 'Ubicación exacta: pegá la de WhatsApp o Google Maps (opcional)')}</div></div><p class="s" id="pxy" style="margin-top:8px"></p><div class="lk" style="margin-top:10px">${pide(p, (p.of[0] || {}).d || 'su equipo') ? `<a class="b" href="${E(pide(p, p.of.map((o) => o.d).join(', ') || 'su equipo'))}" target="_blank" rel="noopener">Pedir precios por WhatsApp</a>` : ''}${waN(p.tel) ? `<a class="b" href="https://wa.me/${waN(p.tel)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${u ? `<a class="b" href="https://maps.google.com/?q=${u.join(',')}" target="_blank" rel="noopener">Ver en el mapa</a>` : ''}</div></section>
<section class="k fo"><h3>Qué ofrece y cuánto te cobra</h3>${p.of.map((o, i) => `<div class="of"><div class="g">${inp('o' + i, 'd', 'Máquina, camión o servicio', 'text', 'list="dl-of"')}${mon2('o' + i, 'pre', 'Precio', 'mon', o.mon)}<label>Por<select data-o="o${i}" data-k="uni" id="o${i}-uni">${opt(Object.keys(UNI), o.uni, (x) => UNI[x][0].toUpperCase() + UNI[x].slice(1))}</select></label>${o.uni === 'hora' ? `<label>Diésel<select data-o="o${i}" data-k="die" id="o${i}-die">${opt(['con', 'sin'], o.die, (x) => (x === 'con' ? 'Incluido' : 'Lo ponés vos'))}</select></label>` : ''}${inp('o' + i, 'min', 'Mínimo', nm)}${o.uni === 'viaje' ? inp('o' + i, 'cap', 'Capacidad, m³', nm) : ''}</div>${o.fp ? `<small>Precio anotado el ${fe(o.fp)}</small>` : ''}<button class="x bad" data-a="oq" data-i="${i}">Quitar</button></div>`).join('') || '<p class="s" style="margin-bottom:10px">Si te da la máquina con y sin diésel, agregala dos veces.</p>'}<button data-a="on">+ Máquina, camión o servicio</button>
<h3 style="margin:22px 0 10px">Traslado de la máquina</h3><div class="g"><label>Quién la lleva<select data-o="p" data-k="lle" id="p-lle">${opt(['yo', 'prov'], p.lle, (x) => (x === 'yo' ? 'Vos (tu camión o lowboy)' : 'El proveedor'))}</select></label>${p.lle === 'prov' ? inp('p', 'tb', 'Cobro fijo, US$', nm) + inp('p', 'tk', 'Más por km, US$', nm) : ''}</div></section>
<section class="k fo"><h3>Qué tal es</h3><div class="g">${CAL.map(([k, l]) => `<div class="fl"><span>${l}</span>${estr(p, k)}</div>`).join('')}<label>¿Vale la pena?<select data-o="p" data-k="ve" id="p-ve">${opt(VE, p.ve || '', (x) => x || 'Sin decidir')}</select></label><label class="w">Notas<textarea data-o="p" data-k="nota" id="p-nota" rows="3" placeholder="Cómo trabajó, si llegó a tiempo, qué falló">${E(p.nota)}</textarea></label></div>${h.n ? `<div class="tot" style="margin-top:14px">${fila('Trabajos con él: ' + h.n + '. Te cobró', h.c)}${fila('Te quedó', h.v - h.c, h.v < h.c ? 'bad' : 'ok')}${fila('Le debés', Math.max(0, h.debe), h.debe > 1 ? 'bad' : 'ok')}</div>` : ''}${g ? '<button class="x bad" data-a="pb" style="margin-top:12px">Borrar proveedor</button>' : ''}</section>`;
}
function pistaP() {
  const e = $('pxy');
  if (!e || !pr) return;
  e.textContent =
    pr.xy && !punto(pr.xy)
      ? 'No encontré las coordenadas en ese enlace. Abrilo en Google Maps, tocá el punto y copiá los números, por ejemplo 12.0381, -86.2227. Mientras, uso la zona.'
      : punto(pr.xy)
        ? 'Ubicación exacta lista.'
        : LUG[pr.lu]
          ? 'Uso el centro de la zona para calcular la distancia.'
          : pr.lu
            ? 'De ' + pr.lu + ' no tengo el punto en el mapa. Pegá la ubicación para medir la distancia.'
            : '';
}
const CT = ['', 'Persona', 'Contratista', 'Constructora', 'Empresa', 'Institución'],
  ORI = ['', 'Página web', 'Facebook', 'TikTok', 'Google', 'Recomendado', 'Ya era cliente', 'Otro'],
  tel8 = (x) => {
    const d = String(x || '').replace(/\D/g, '');
    return d.length >= 8 ? d.slice(-8) : '';
  },
  nk = (x) =>
    String(x || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\d]+/gu, ' ')
      .trim(),
  pedida = (t) => {
    const m = (t.num || '').match(/-(\d\d)(\d\d)(\d\d)-/);
    return m ? `20${m[1]}-${m[2]}-${m[3]}` : t.fecha || '';
  };
const nkl = (o = {}) => ({
  id: uid(),
  nom: '',
  tel: '',
  tel2: '',
  tipo: '',
  lu: '',
  cor: '',
  ruc: '',
  ori: '',
  sig: '',
  nota: '',
  al: [],
  ...o,
});
function banco() {
  const L = CL.map((c) => ({
    ...nkl(c),
    g: 1,
    P: new Set([c.tel, c.tel2, ...(c.al || [])].map(tel8).filter(Boolean)),
    N: new Set([c.nom, ...(c.al || []).filter((a) => !tel8(a))].map(nk).filter(Boolean)),
    J: [],
  }));
  [...T]
    .sort((a, b) => pedida(a).localeCompare(pedida(b)) || (a.num || '').localeCompare(b.num || '') || a.id.localeCompare(b.id))
    .forEach((t) => {
      const k = tel8(t.tel),
        n = nk(t.cli);
      if (!k && (!n || n === 'sin nombre')) return;
      let c = k && L.find((c) => c.P.has(k));
      if (!c && n) {
        const Z = L.filter((c) => c.N.has(n) && (!k || !c.P.size));
        if (Z.length === 1) c = Z[0];
      }
      if (!c) L.push((c = { ...nkl({ id: 'n-' + (k || n), nom: t.cli || t.tel }), P: new Set(), N: new Set(), J: [] }));
      if (k) c.P.add(k);
      if (n) c.N.add(n);
      if (!c.tel) c.tel = t.tel || '';
      if (!c.lu) c.lu = (t.lugar || '').replace(/,? a [\d.,]+ km de nuestro plantel.*/, '');
      if (!c.ori && t.ori) c.ori = 'Página web';
      c.J.push(t);
    });
  L.forEach((c) => {
    const A = c.J.filter(act),
      z = (k) => A.reduce((a, t) => a + cal(t)[k], 0);
    c.A = A.length;
    c.v = z('tot');
    c.d = A.reduce((a, t) => a + Math.max(0, cal(t).deben), 0);
    c.gan = z('gan');
    c.pf = c.J.filter((t) => t.est === 'Proforma');
    c.u = c.J.map(pedida).sort().pop() || '';
    c.pri = c.J.map(pedida).sort()[0] || '';
    c.eq = [
      ...new Map(
        c.J.flatMap((t) =>
          t.lin
            .filter((l) => !/^traslad/i.test(l.d))
            .map((l) => [nk(base(l.d)), base(l.d).replace(/^./, (x) => x.toUpperCase())]),
        ),
      ).values(),
    ].filter(Boolean);
    c.se = !!(c.sig && c.sig <= hoy()) || (!c.sig && c.pf.some((t) => dias(pedida(t)) >= 2));
  });
  return L;
}
const waC = (c, x) => {
    const d = waN(c.tel);
    return !d ? '' : 'https://wa.me/' + d + (x ? '?text=' + encodeURIComponent(x) : '');
  },
  sigueC = (c, t) =>
    'Hola' +
    (c.nom ? ' ' + c.nom : '') +
    ', le saluda ' +
    (NE.firma ? NE.firma + ', de ' : '') +
    NE.nombre +
    '. Le escribo por la proforma' +
    (t.num ? ' ' + t.num : '') +
    (t.trab ? ' de ' + t.trab.toLowerCase() : '') +
    '. ¿Le queda alguna duda o quiere que le programe el trabajo?',
  FK = [
    ['', 'Todos', () => 1],
    ['c', 'Con trabajos', (c) => c.A],
    ['p', 'Solo cotizaron', (c) => !c.A && c.J.length],
    ['d', 'Te deben', (c) => c.d > 1],
    ['s', 'Por llamar', (c) => c.se],
  ];
function clientes() {
  if (kl) return cliForm();
  const B = banco(),
    f = (FK.find((x) => x[0] === fk) || FK[0])[2],
    L = B.filter(
      (c) =>
        f(c) &&
        (!q ||
          nk([c.nom, c.tel, c.tel2, c.lu, c.tipo, c.nota, ...c.eq, ...c.N, ...c.P].join(' ')).includes(nk(q)) ||
          (/^[\d\s+-]+$/.test(q) && [...c.P].some((p) => p.includes(q.replace(/\D/g, ''))))),
    ).sort((a, b) => b.u.localeCompare(a.u) || a.nom.localeCompare(b.nom)),
    k = (t, v, n, x = '') => `<div class="kp ${x}"><span>${t}</span><strong>${v}</strong><small>${n}</small></div>`,
    nu = B.filter((c) => c.pri.startsWith(hoy().slice(0, 7))).length,
    de = B.filter((c) => c.d > 1),
    se = B.filter((c) => c.se).length;
  return `<div class="bar"><div class="ti"><h2>Clientes</h2><p class="s">Cada proforma que entra guarda aquí a su cliente</p></div><div><button class="p" data-a="kn">Agregar cliente</button></div></div>
<div class="kps">${k('En tu banco', B.length, B.filter((c) => c.A).length + ' ya con trabajos aprobados', 'pri')}${k('Nuevos este mes', nu, 'Pidieron su primera proforma')}${k('Te deben', C(de.reduce((a, c) => a + c.d, 0)), de.length ? de.length + (de.length === 1 ? ' cliente' : ' clientes') : 'Nadie te debe por ahora', de.length ? 'av2' : '')}${k('Por llamar', se, 'Con proforma sin aprobar o fecha que pusiste')}</div>
<div class="ch" role="group" aria-label="Ver">${FK.map(([i, l, z]) => `<button data-a="fk" data-t="${i}" aria-pressed="${fk === i}">${l} <b>${B.filter(z).length}</b></button>`).join('')}</div>
<input id="q" class="bu" type="search" placeholder="Buscar nombre, teléfono, lugar o máquina" aria-label="Buscar cliente" value="${E(q)}">
<section class="k"><div class="ls">${
    L.map(
      (c) =>
        `<button class="li pv cl" data-a="ke" data-id="${E(c.id)}"><i class="av3">${inic(c.nom)}</i><span class="l1"><b>${E(c.nom)}</b><small>${E([c.tel, c.lu].filter(Boolean).join(' · ')) || 'Sin teléfono'}</small></span><span>${c.eq
          .slice(0, 3)
          .map((e) => `<span class="tg">${E(e)}</span>`)
          .join(
            '',
          )}${c.eq.length > 3 ? `<span class="tg">+${c.eq.length - 3}</span>` : ''}</span><span><b>${c.A ? c.A + (c.A === 1 ? ' trabajo' : ' trabajos') : c.J.length ? 'Solo cotizó' : 'Sin trabajos'}</b><small>${c.sig ? (c.se ? '<em>Llamar: ' + fe(c.sig) + '</em>' : 'Llamar el ' + fe(c.sig)) : c.se ? '<em>Dar seguimiento</em>' : c.u ? fe(c.u) : E(c.tipo)}</small></span><span><small>${c.A ? 'Te ha comprado' : c.pf.length ? 'Cotizado' : ''}</small>${c.A ? C(c.v) : c.pf.length ? C(c.pf.reduce((a, t) => a + cal(t).tot, 0)) : ''}</span><span>${c.A ? `<small>Te debe</small><b class="${c.d > 1 ? 'bad' : 'ok'}">${c.d > 1 ? C(c.d) : 'Nada'}</b>` : ''}</span></button>`,
    ).join('') ||
    `<p class="s">${B.length ? 'Ninguno coincide.' : 'Todavía no hay clientes. Entran solos con cada proforma, o agregalos vos.'}</p>`
  }</div></section>`;
}
function cliForm() {
  const c = kl,
    g = CL.some((x) => x.id === c.id),
    J = T.filter((t) => kJ.includes(t.id)).sort((a, b) => pedida(b).localeCompare(pedida(a))),
    A = J.filter(act),
    z = (k) => A.reduce((a, t) => a + cal(t)[k], 0),
    de = A.reduce((a, t) => a + Math.max(0, cal(t).deben), 0),
    pf = J.find((t) => t.est === 'Proforma'),
    se = (k, l, L) =>
      `<label>${l}<select data-o="k" data-k="${k}" id="k-${k}">${opt(L, c[k] || '', (x) => x || 'Sin anotar')}</select></label>`,
    mp = J.find((t) => /^https:\/\//.test(t.mapa || ''));
  return `<button class="x vo" data-a="kc">‹ Clientes</button><div class="bar"><div class="ti"><h2>${E(c.nom || 'Cliente nuevo')}</h2>${((O) => (O.length ? `<p class="s">Con el mismo teléfono también pidió: ${E(O.join(', '))}</p>` : ''))([...new Map(J.filter((t) => t.cli && nk(t.cli) !== nk(c.nom)).map((t) => [nk(t.cli), t.cli])).values()])}</div><div>${waC(c) ? `<a class="b" href="${E(waC(c))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${mp ? `<a class="b" href="${E(mp.mapa)}" target="_blank" rel="noopener">Mapa</a>` : ''}<button data-a="kt">Trabajo nuevo</button><button class="p" data-a="kg">Guardar</button></div></div>
${pf ? `<div class="sg"><span>Tiene una proforma sin aprobar por ${C(cal(pf).tot)}.</span>${waC(c) ? `<a class="b p" style="text-decoration:none" href="${E(waC(c, sigueC(c, pf)))}" target="_blank" rel="noopener">Preguntarle por WhatsApp</a>` : ''}</div>` : ''}
${
  A.length
    ? `<div class="kps">${[
        ['Te ha comprado', C(z('tot')), A.length + (A.length === 1 ? ' trabajo' : ' trabajos'), 'pri'],
        ['Te ha pagado', C(z('cob')), 'Abonos recibidos', ''],
        ['Te debe', de > 1 ? C(de) : 'Nada', de > 1 ? 'Pendiente de cobro' : 'Está al día', de > 1 ? 'av2' : ''],
        [
          'Te ha dejado',
          A.some((t) => sinp(t).length) ? 'Por definir' : C(z('gan')),
          A.some((t) => sinp(t).length) ? 'Falta un precio de proveedor' : 'Ganancia',
          '',
        ],
      ]
        .map(([t, v, n, x]) => `<div class="kp ${x}"><span>${t}</span><strong>${v}</strong><small>${n}</small></div>`)
        .join('')}</div>`
    : ''
}
<div class="gd g2"><section class="k"><h3>Sus datos</h3><div class="g">${inp('k', 'nom', 'Nombre')}${inp('k', 'tel', 'Teléfono', 'tel')}${inp('k', 'tel2', 'Otro teléfono', 'tel')}${se('tipo', 'Tipo de cliente', CT)}${inp('k', 'lu', 'De dónde es')}${se('ori', 'Cómo te encontró', ORI)}${inp('k', 'cor', 'Correo', 'email')}${inp('k', 'ruc', 'RUC o cédula para la factura')}${inp('k', 'sig', 'Volver a llamar el', 'date')}<label class="w">Notas<textarea data-o="k" data-k="nota" id="k-nota" rows="4" placeholder="Cómo paga, qué trabajos suele pedir, qué le prometiste">${E(c.nota)}</textarea></label></div>${g && !J.length ? '<button class="x bad" data-a="kb" style="margin-top:12px">Borrar cliente</button>' : ''}</section>
<section class="k"><h3>Lo que te ha pedido</h3>${tabla(
    [['Trabajo'], ['Fecha'], ['Cómo va'], ['Total', 1], ['Falta', 1]],
    J.map((t) => {
      const x = cal(t);
      return [
        `<button data-a="abre" data-id="${E(t.id)}">${E(t.trab || t.lin.map((l) => l.d)[0] || 'Sin descripción')}</button><br><small>${E([t.num, t.lugar].filter(Boolean).join(' · '))}</small>`,
        fe(t.fecha),
        `<span class="et" data-e="${E(t.est)}">${E(t.est)}</span>`,
        C(x.tot),
        act(t) ? `<b class="${x.deben > 1 ? 'bad' : 'ok'}">${C(Math.max(0, x.deben))}</b>` : '',
      ];
    }),
    'Todavía no te ha pedido nada.',
  )}</section></div>`;
}
/* ---------- Ajustes: aquí se configura el negocio, sin tocar el código ---------- */
let nj = null;
const PAISES = {
  Nicaragua: ['C$', '505', 8, 'IVA', 15],
  Honduras: ['L', '504', 8, 'ISV', 15],
  Guatemala: ['Q', '502', 8, 'IVA', 12],
  'El Salvador': ['$', '503', 8, 'IVA', 13],
  'Costa Rica': ['₡', '506', 8, 'IVA', 13],
  Panamá: ['B/.', '507', 8, 'ITBMS', 7],
  México: ['MX$', '52', 10, 'IVA', 16],
  'República Dominicana': ['RD$', '1', 10, 'ITBIS', 18],
  Colombia: ['COP$', '57', 10, 'IVA', 19],
  Ecuador: ['$', '593', 9, 'IVA', 15],
  Perú: ['S/', '51', 9, 'IGV', 18],
  Bolivia: ['Bs', '591', 8, 'IVA', 13],
  Paraguay: ['₲', '595', 9, 'IVA', 10],
  Uruguay: ['$U', '598', 9, 'IVA', 22],
  Chile: ['CLP$', '56', 9, 'IVA', 19],
  Argentina: ['AR$', '54', 10, 'IVA', 21],
  Venezuela: ['Bs.', '58', 10, 'IVA', 16],
  España: ['€', '34', 9, 'IVA', 21],
};
const FILAS = {
  maquinas: {
    n: 'Máquina',
    nuevo: () => ({ n: '', p: '', m: 'U', min: 4, g1: '', g2: '', tra: '', camion: 0, lowboy: false, d: '', f: '' }),
    c: [
      ['n', 'Máquina'],
      ['p', 'Precio por hora'],
      ['m', 'Moneda', 'mon'],
      ['min', 'Mínimo de horas'],
      ['tra', 'Traslado fijo'],
      ['g1', 'Galones/hora, desde'],
      ['g2', 'Galones/hora, hasta'],
      ['camion', 'La lleva', 'cam'],
      ['lowboy', 'Va en lowboy', 'si'],
      ['d', 'Descripción'],
      ['f', 'Foto (fotos/nombre.jpg)'],
    ],
  },
  materiales: {
    n: 'Material o viaje',
    nuevo: () => ({ n: '', p: '', m: 'C' }),
    c: [
      ['n', 'Material o viaje'],
      ['p', 'Precio por viaje'],
      ['m', 'Moneda', 'mon'],
    ],
  },
  camiones: { n: 'Camión', nuevo: () => ({ n: '' }), c: [['n', 'Nombre del camión']] },
  cuentas: {
    n: 'Cuenta de banco',
    nuevo: () => ({ n: '', m: 'C' }),
    c: [
      ['n', 'Cuenta (sin el número)'],
      ['m', 'Moneda', 'mon'],
    ],
  },
  zonas: {
    n: 'Zona',
    nuevo: () => ({ n: '', lat: '', lon: '' }),
    c: [
      ['n', 'Zona o ciudad'],
      ['lat', 'Latitud'],
      ['lon', 'Longitud'],
    ],
  },
};
const cam = (k, l, x = '') => `<label>${l}<input data-j="${k}" id="j-${k}" value="${E(nj[k])}" ${x}></label>`;
const filaJ = (g, o, i) =>
  `<div class="fj">${FILAS[g].c
    .map(([k, l, t]) => {
      const at = `data-j="${g}.${i}.${k}" id="j-${g}-${i}-${k}"`;
      return `<label>${l}${t === 'mon' ? `<select ${at}>${opt(['C', 'U'], o[k], (x) => (x === 'C' ? nj.moneda || 'Local' : 'US$'))}</select>` : t === 'si' ? `<select ${at}><option value="">No</option><option value="1"${o[k] ? ' selected' : ''}>Sí</option></select>` : t === 'cam' ? `<select ${at}>${(nj.camiones.length ? nj.camiones : [{ n: 'Camión' }]).map((c, j) => `<option value="${j}"${num(o[k]) === j ? ' selected' : ''}>${E(c.n || 'Camión ' + (j + 1))}</option>`).join('')}</select>` : `<input ${at} value="${E(o[k])}"${/^(p|min|tra|g1|g2|lat|lon)$/.test(k) ? ' inputmode="decimal"' : ''}>`}</label>`;
    })
    .join('')}<button class="x bad" data-a="jq" data-t="${g}" data-i="${i}">Quitar</button></div>`;
const listaJ = (g, ti, tx) =>
  `<section class="k"><h3>${ti}</h3><p class="s">${tx}</p><div class="lista">${nj[g].map((o, i) => filaJ(g, o, i)).join('')}</div><button data-a="jm" data-t="${g}">+ ${FILAS[g].n}</button></section>`;
function ajustes() {
  if (!nj) nj = JSON.parse(JSON.stringify(NE));
  return `<div class="bar"><div class="ti"><h2>Ajustes</h2><p class="s">${NE.listo ? 'Los cambios valen para lo nuevo. Los trabajos guardados conservan sus precios.' : 'Primero contanos de tu negocio. Los precios de abajo son de ejemplo: cambialos por los tuyos.'}</p></div><div><button class="p" data-a="jg">Guardar ajustes</button></div></div>
<section class="k"><h3>Tu negocio</h3><div class="g">${cam('nombre', 'Nombre')}${cam('lema', 'Qué hacés, en una línea')}${cam('tel', 'WhatsApp')}${cam('correo', 'Correo')}${cam('firma', 'Quién firma los mensajes')}${cam('ruc', 'RUC o identificación fiscal')}${cam('web', 'Página web')}${cam('zona', 'Dónde trabajás')}</div></section>
<section class="k"><h3>Moneda e impuesto</h3><div class="g"><label>País<select id="j-pais"><option value="">Elegilo para llenar esto</option>${Object.keys(
    PAISES,
  )
    .map((p) => `<option>${p}</option>`)
    .join(
      '',
    )}</select></label>${cam('moneda', 'Símbolo de tu moneda')}${cam('cambio', 'Cuánto vale un dólar', 'inputmode="decimal"')}${cam('impuestoNombre', 'Nombre del impuesto')}${cam('impuesto', 'Porcentaje', 'inputmode="decimal"')}${cam('prefijo', 'Código del país', 'inputmode="numeric"')}${cam('digitos', 'Dígitos de un teléfono', 'inputmode="numeric"')}${cam('combustible', 'Precio del diésel por litro', 'inputmode="decimal"')}${cam('minimo', 'Mínimo de horas general', 'inputmode="decimal"')}${cam('serie', 'Letras de tus proformas', 'maxlength="6"')}</div><p class="s" style="margin-top:10px">Si tu moneda es el dólar, poné 1 en el cambio. Revisá el impuesto con tu contador: puede haber cambiado.</p></section>
${listaJ('maquinas', 'Máquinas', 'Salen en tu página pública con su precio. El consumo es solo para vos.')}
${listaJ('materiales', 'Materiales y viajes', 'También salen en tu página pública.')}
${listaJ('camiones', 'Tus camiones', 'Para medir su consumo y calcular el traslado.')}
${listaJ('cuentas', 'Tus cuentas de banco', 'Solo un nombre para reconocerlas. No pongás números de cuenta.')}
<section class="k"><h3>Otros bancos</h3><label>A los que les pagás a tus proveedores, uno por línea<textarea data-j="bancos" id="j-bancos" rows="4">${E(nj.bancos.join('\n'))}</textarea></label></section>
${listaJ('zonas', 'Zonas', 'Para calcular distancias a tus proveedores. En Google Maps, tocá el punto y copiá los dos números.')}
<section class="k"><h3>Respaldo</h3><p class="s" style="margin-bottom:12px">Baja todo en un archivo: trabajos, clientes, pagos, proveedores y ajustes. Guardalo fuera del servidor y no lo compartás.</p><div class="lk"><button data-a="jr">Descargar respaldo</button><label class="b" style="display:inline-flex">Restaurar un respaldo<input type="file" id="j-res" accept="application/json,.json" hidden></label></div></section>`;
}
const AJUSTES = {
  aj() {
    if (cur && $('hoja').open) $('hoja').close();
    ir('ajustes');
  },
  jm(b) {
    const g = b.dataset.t;
    nj[g].push(FILAS[g].nuevo());
    const y = scrollY;
    ver();
    scrollTo(0, y);
    $('j-' + g + '-' + (nj[g].length - 1) + '-n').focus();
  },
  jq(b) {
    if (!dos(b)) return;
    nj[b.dataset.t].splice(+b.dataset.i, 1);
    const y = scrollY;
    ver();
    scrollTo(0, y);
  },
  async jg(b) {
    if (!nj.nombre.trim()) {
      aviso('Escribí el nombre de tu negocio.');
      $('j-nombre').focus();
      return;
    }
    if (num(nj.cambio) <= 0) {
      aviso('Escribí cuánto vale un dólar. Si usás dólares, poné 1.');
      $('j-cambio').focus();
      return;
    }
    nj.horario = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    b.disabled = true;
    try {
      await api('ajustes', { negocio: nj });
      location.replace(location.pathname + '?g=' + Date.now() + (NE.listo ? '#ajustes' : '#resumen'));
    } catch (e) {
      b.disabled = false;
      aviso('No se pudo guardar. Revisá tu conexión y probá de nuevo.');
    }
  },
  async jr() {
    try {
      const o = await api('respaldo');
      await baja('respaldo-' + hoy() + '.json', new Blob([JSON.stringify(o)], { type: 'application/json' }));
    } catch (e) {
      aviso('No se pudo bajar el respaldo.');
    }
  },
};
document.addEventListener('input', (e) => {
  const p = e.target.dataset.j;
  if (!p || !nj) return;
  const [g, i, k] = p.split('.'),
    v = e.target.value;
  if (k === undefined)
    nj[g] =
      g === 'bancos'
        ? v
            .split('\n')
            .map((x) => x.trim())
            .filter(Boolean)
        : v;
  else nj[g][+i][k] = k === 'lowboy' ? !!v : v;
});
document.addEventListener('change', async (e) => {
  const i = e.target;
  if (i.id === 'j-pais' && PAISES[i.value]) {
    const [moneda, prefijo, digitos, impuestoNombre, impuesto] = PAISES[i.value];
    Object.assign(nj, { moneda, prefijo, digitos, impuestoNombre, impuesto, cambio: moneda === '$' ? 1 : '' });
    const y = scrollY;
    ver();
    scrollTo(0, y);
    $('j-cambio').focus();
  }
  if (i.id === 'j-res' && i.files[0]) {
    let o;
    try {
      o = JSON.parse(await i.files[0].text());
    } catch (x) {
      aviso('Ese archivo no es un respaldo.');
      return;
    }
    if (!confirm('Esto reemplaza todo lo que tenés ahora por lo que trae el respaldo. ¿Seguimos?')) {
      i.value = '';
      return;
    }
    try {
      await api('restaura', o);
      location.replace(location.pathname + '?g=' + Date.now() + '#resumen');
    } catch (x) {
      aviso('No se pudo restaurar. Revisá que sea un respaldo de este programa.');
    }
  }
});
const V = { ajustes, clientes, resumen, proveedores, diesel, trabajos, movimientos: movs, reportes };
function ver() {
  const k = V[location.hash.slice(1)] ? location.hash.slice(1) : 'resumen';
  document
    .querySelectorAll('nav a')
    .forEach((a) => (a.hash === '#' + k ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (!listo) return;
  $('m').innerHTML = V[k]();
  if (k === 'movimientos' && mv) {
    panel();
    pistaD();
  }
  if (k === 'proveedores' && pr) pistaP();
  if (k === 'trabajos' && cur) totales();
  const dl = (i, L) => ($(i).innerHTML = [...new Set(L.filter(Boolean))].map((x) => `<option value="${E(x)}">`).join(''));
  dl('dl-of', [
    ...NE.maquinas.map((m) => m.n),
    ...NE.materiales.map((m) => m.n),
    'Lowboy',
    'Camión plataforma',
    'Volquete',
    'Desalojo',
    'Cisterna de agua',
    ...provs().flatMap((p) => p.of.map((o) => o.d)),
  ]);
  dl('dl-prov', [
    ...provs().map((p) => p.nom),
    ...T.flatMap((t) => t.lin.map((l) => l.prov)),
    ...M.filter((m) => m.tipo === 'egreso').map((m) => m.prov),
  ]);
  dl('dl-cli', [...CL.map((c) => c.nom), ...T.map((t) => t.cli)]);
  dl('dl-desc', [...T.flatMap((t) => t.lin.map((l) => l.d)), ...NE.maquinas.map((m) => m.n)]);
}
const ir = (h) => {
  if (location.hash === '#' + h) ver();
  else location.hash = h;
  scrollTo(0, 0);
};
const nl = (tipo, o = {}) => ({
  tipo,
  d: '',
  prov: '',
  hi: '',
  hf: '',
  min: tipo === 'maq' ? num(NE.minimo) || 4 : '',
  q: tipo === 'maq' ? 4 : 1,
  qc: tipo === 'maq' ? 4 : 1,
  pv: '',
  pc: '',
  mon: 'C',
  monc: 'C',
  ...o,
});
const nt = (o = {}) => ({
  id: uid(),
  cli: '',
  tel: '',
  fecha: hoy(),
  est: 'Proforma',
  num: '',
  tc: TC,
  trab: '',
  lugar: '',
  mapa: '',
  iva: false,
  ip: IP,
  fac: '',
  rec: '',
  nota: '',
  lin: [],
  ...o,
});
const base = (d) =>
  d
    .toLowerCase()
    .replace(/, [\d.]+ m³$/, '')
    .replace(/ con operador.*/, '')
    .trim();
function costo(l) {
  {
    const p = l.prov && provs().find((p) => llano(p.nom) === llano(l.prov)),
      o =
        p &&
        (p.of.find((o) => igual(o.d, l.d) && num(o.pre) && o.die !== 'sin') || p.of.find((o) => igual(o.d, l.d) && num(o.pre)));
    if (o && !num(l.pc)) {
      l.pc = o.pre;
      l.monc = o.mon;
      return true;
    }
  }
  for (const t of T.slice().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')))
    for (const x of t.lin)
      if (num(x.pc) && base(x.d) === base(l.d) && (!l.prov || l.prov === x.prov)) {
        if (!num(l.pc)) {
          l.pc = x.pc;
          l.monc = x.monc || x.mon;
        }
        if (!l.prov) l.prov = x.prov;
        return true;
      }
}
const docu = (t) => {
    const c = cal(t);
    return !act(t) && !c.cob
      ? ['PROFORMA', 'Proforma']
      : t.iva
        ? ['DETALLE DEL TRABAJO', 'Detalle']
        : c.cob > 0
          ? ['RECIBO', 'Recibo']
          : ['CUENTA POR COBRAR', 'Cuenta por cobrar'];
  },
  dnum = (t) => (docu(t)[1] === 'Proforma' ? t.num || '' : t.rec);
const lib = (u) =>
  new Promise((k, x) => {
    const e = document.createElement('script');
    e.src = '../js/' + u.split('/').pop();
    e.onload = k;
    e.onerror = x;
    document.head.append(e);
  });
async function baja(n, d) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(d instanceof Blob ? d : new Blob([d]));
  a.download = n;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  aviso('Archivo listo: ' + n);
}
async function hojaPdf(ti, n) {
  if (!window.jspdf) await lib('jspdf/2.5.1/jspdf.umd.min.js');
  const d = new jspdf.jsPDF({ unit: 'mm', format: 'letter' }),
    o = { d, X: 16, R: 200, y: 43 };
  o.f = (z, b) => d.setFont('helvetica', b ? 'bold' : 'normal').setFontSize(z);
  o.w = (s, x, y, z, b, a) => {
    o.f(z, b);
    d.text(String(s), x, y, a ? { align: a } : undefined);
  };
  o.sal = (h) => {
    if (o.y + h > 262) {
      d.addPage();
      o.y = 20;
    }
  };
  o.corta = (s, m, z, b) => {
    o.f(z, b);
    return d.splitTextToSize(String(s), m);
  };
  d.setFillColor(20, 20, 18);
  d.rect(0, 0, 216, 32, 'F');
  d.setFillColor(245, 184, 0);
  d.rect(0, 32, 216, 1.6, 'F');
  d.setTextColor(255);
  o.w(o.corta(NE.nombre.toUpperCase(), 112, 19, 1)[0], 16, 14, 19, 1);
  o.w(o.corta(NE.lema || '', 118, 9.5)[0] || '', 16, 20.5, 9.5);
  o.w([NE.tel && 'WhatsApp ' + NE.tel, NE.ruc, NE.web].filter(Boolean).join('  |  '), 16, 26, 9);
  d.setTextColor(245, 184, 0);
  o.w(ti, 200, 14, 15, 1, 'right');
  d.setTextColor(255);
  if (n) o.w(n, 200, 20.5, 10, 0, 'right');
  o.w('Fecha: ' + fe(hoy()), 200, 26, 9, 0, 'right');
  d.setTextColor(20);
  o.fin = (t) => {
    const k = d.getNumberOfPages();
    for (let i = 1; i <= k; i++) {
      d.setPage(i);
      d.setTextColor(105);
      if (t) o.w(t, 16, 272, 8.5);
      if (k > 1) o.w('Página ' + i + ' de ' + k, 200, 272, 8.5, 0, 'right');
      d.setTextColor(20);
    }
    return d.output('blob');
  };
  return o;
}
const m2 = (n) => (n < 0 ? '-' : '') + C2(Math.abs(n)).slice(MO.length);
async function pdf(t) {
  const D = docu(t),
    pro = D[1] === 'Proforma',
    o = await hojaPdf(D[0], dnum(t) ? 'N.º ' + dnum(t) : ''),
    { d, X, R, w } = o,
    c = cal(t),
    tc = num(t.tc) || TC;
  [
    ['Cliente', t.cli],
    ['Teléfono', t.tel],
    ['Fecha del trabajo', fe(t.fecha)],
    ['Trabajo', t.trab],
    ['Lugar', t.lugar],
    ['Proforma', pro ? '' : t.num],
    ['Factura física', t.iva && !pro ? t.fac || 'Pendiente' : ''],
  ].forEach(([k, v]) => {
    if (!v) return;
    const z = o.corta(v, 144, 10.5);
    w(k, X, o.y, 10.5, 1);
    o.f(10.5);
    d.text(z, X + 38, o.y);
    o.y += 5 * z.length + 1.4;
  });
  o.y += 3;
  const cab = () => {
    d.setFillColor(20, 20, 18);
    d.rect(X, o.y, 184, 8.5, 'F');
    d.setTextColor(255);
    w('Descripción', X + 4, o.y + 5.7, 9.5, 1);
    w('Cantidad', 122, o.y + 5.7, 9.5, 1, 'right');
    w('Precio ' + MO, 156, o.y + 5.7, 9.5, 1, 'right');
    w('Total ' + MO, R - 4, o.y + 5.7, 9.5, 1, 'right');
    d.setTextColor(20);
    o.y += 14.5;
  };
  cab();
  t.lin.forEach((l) => {
    const z = o.corta(l.d || 'Servicio', 74, 10),
      n = num(l.q),
      p = d.getNumberOfPages();
    o.sal(14 + 5 * z.length);
    if (d.getNumberOfPages() > p) cab();
    o.f(10);
    d.text(z, X + 4, o.y);
    w(n + (pl(l, n) ? ' ' + pl(l, n) : ''), 122, o.y, 10, 0, 'right');
    w(m2(fx(num(l.pv), l.mon, tc)), 156, o.y, 10, 0, 'right');
    w(m2(lv(l, tc)), R - 4, o.y, 10, 1, 'right');
    o.y += 4.8 * z.length;
    const x = [
      l.mon === 'U' ? 'Precio: $' + num(l.pv).toLocaleString('en-US') + (l.tipo === 'maq' ? ' por hora' : '') : '',
      l.tipo === 'maq' && num(l.hf) ? 'Horómetro: de ' + num(l.hi) + ' a ' + num(l.hf) : '',
    ]
      .filter(Boolean)
      .join('.  ');
    if (x) {
      d.setTextColor(95);
      w(x, X + 4, o.y, 8.8);
      d.setTextColor(20);
      o.y += 4.6;
    }
    d.setDrawColor(210);
    d.line(X, o.y - 1, R, o.y - 1);
    o.y += 5.5;
  });
  const f = (k, v, b) => {
    if (b) o.y += 1.6;
    o.sal(9);
    w(k, 152, o.y, b ? 12 : 10.5, b, 'right');
    w(v, R - 4, o.y, b ? 12 : 10.5, b, 'right');
    o.y += b ? 6.6 : 6;
  };
  o.y += 1;
  if (t.iva) {
    f('Subtotal ' + MO, m2(c.v));
    f(IMP + ' ' + (t.ip === undefined ? IP : num(t.ip)) + '% ' + MO, m2(c.iva));
  }
  f('TOTAL ' + MO, m2(c.tot), 1);
  if (DOS)
    f('Equivale en dólares', '$' + (c.tot / tc).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const pg = c.ms.filter((m) => m.tipo === 'ingreso').sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
  if (!pro) {
    if (pg.length) {
      o.y += 4;
      o.sal(20);
      w('Pagos recibidos', X, o.y, 11, 1);
      o.y += 6.5;
      pg.forEach((m) => {
        const z = o.corta(
          [
            fe(m.fecha),
            m.met,
            m.met !== 'Efectivo' && m.ban,
            m.ref && 'Ref. ' + m.ref,
            m.mon === 'U' && '$' + num(m.monto).toLocaleString('en-US') + ' a ' + MO + (num(m.tc) || TC),
          ]
            .filter(Boolean)
            .join('   '),
          140,
          10,
        );
        o.sal(7);
        o.f(10);
        d.text(z, X, o.y);
        w(m2(mc(m)), R - 4, o.y, 10, 0, 'right');
        o.y += 5 * z.length + 0.8;
      });
      o.y += 1;
      f('Total pagado ' + MO, m2(c.cob));
    }
    f(c.deben > 1 ? ['SALDO PENDIENTE ' + MO] : 'SALDO ' + MO, m2(Math.max(0, c.deben)), 1);
    if (c.deben < -1) f('A favor del cliente ' + MO, m2(-c.deben));
    if (c.cob > 0 && c.deben <= 1) {
      o.y += 2;
      o.sal(12);
      d.setDrawColor(31, 107, 58);
      d.setTextColor(31, 107, 58);
      d.setLineWidth(0.7);
      d.roundedRect(X, o.y - 9, 46, 11, 2, 2);
      w('PAGADO', X + 23, o.y - 1.6, 14, 1, 'center');
      d.setLineWidth(0.2);
      d.setTextColor(20);
      o.y += 3;
    }
    o.sal(24);
    o.y += 16;
    d.setDrawColor(20);
    d.line(X, o.y, X + 76, o.y);
    d.line(R - 76, o.y, R, o.y);
    w('Recibí conforme (cliente)', X, o.y + 5, 9.5);
    w('Entregué conforme (' + NE.nombre.slice(0, 28) + ')', R - 76, o.y + 5, 9.5);
  }
  return o.fin(
    (t.iva && !pro ? 'Este detalle no sustituye la factura. ' : '') + (DOS ? 'Cambio usado: ' + MO + tc + ' por dólar.' : ''),
  );
}
async function pdfMes(k) {
  const d0 = datos(k),
    o = await hojaPdf('REPORTE DEL MES', mesTxt(k)),
    { d, X, R, w } = o,
    P = d0.J.filter(([, c]) => c.gan < -1),
    mo = (u, n) =>
      u
        ? (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : (n < 0 ? '-' : '') + MO + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  [
    ['Utilidad', C(d0.ut)],
    ['Ingresos', C(d0.en)],
    ['Egresos', C(d0.sa)],
    ['Horas trabajadas', h1(d0.ho)],
    ['Pérdidas', C(P.reduce((a, [, c]) => a + c.gan, 0))],
  ].forEach(([a, b], i) => {
    const x = X + i * 37.2;
    d.setFillColor(...(i ? [240, 238, 231] : [245, 184, 0]));
    d.rect(x, 40, 35.2, 18, 'F');
    w(a, x + 3, 46, 9);
    w(b, x + 3, 54, 13, 1);
  });
  o.y = 68;
  const ti = (s) => {
      o.sal(24);
      w(s, X, o.y, 13, 1);
      o.y += 7;
    },
    tb = (s, H, L, v) => {
      ti(s);
      if (!L.length) {
        d.setTextColor(95);
        w(v, X, o.y, 10);
        d.setTextColor(20);
        o.y += 10;
        return;
      }
      const cx = H.map((h, i) => h[1]);
      const cb = () => {
        d.setFillColor(20, 20, 18);
        d.rect(X, o.y - 4.5, 184, 7, 'F');
        d.setTextColor(255);
        H.forEach((h, i) => w(h[0], cx[i], o.y + 0.3, 9, 1, h[2] ? 'right' : undefined));
        d.setTextColor(20);
        o.y += 8;
      };
      cb();
      L.forEach((r) => {
        const z = r.map((c, i) => (H[i][2] ? [String(c)] : o.corta(c, H[i][3], 9.5))),
          n = Math.max(...z.map((q) => q.length)),
          p = d.getNumberOfPages();
        o.sal(5 * n + 4);
        if (d.getNumberOfPages() > p) {
          o.y += 3;
          cb();
        }
        z.forEach((q, i) => {
          o.f(9.5);
          d.text(q, cx[i], o.y, H[i][2] ? { align: 'right' } : undefined);
        });
        o.y += 4.6 * n;
        d.setDrawColor(215);
        d.line(X, o.y - 2.4, R, o.y - 2.4);
        o.y += 2.4;
      });
      o.y += 7;
    };
  const K = consejos(k, d0);
  if (K.length) {
    ti('Recomendaciones');
    K.forEach(([a, b]) => {
      const z = o.corta(b, 180, 9.5);
      o.sal(6 + 4.6 * z.length);
      w(a, X, o.y, 10, 1);
      o.y += 4.8;
      o.f(9.5);
      d.text(z, X, o.y);
      o.y += 4.6 * z.length + 2.4;
    });
    o.y += 5;
  }
  tb(
    'Dónde se fue el dinero',
    [
      ['Gasto', 18, 0, 100],
      ['Parte', 150, 1],
      ['Monto', 197, 1],
    ],
    d0.G.map(([n, v]) => [n, Math.round((v / d0.sa) * 100) + '%', C(v)]),
    'Sin egresos este mes.',
  );
  tb(
    'Utilidad por trabajo',
    [
      ['Trabajo', 18, 0, 66],
      ['Cómo va', 88, 0, 28],
      ['Venta', 140, 1],
      ['Le falta pagar', 170, 1],
      ['Utilidad', 197, 1],
    ],
    d0.J.map(([t, c]) => [
      t.cli + (t.num ? ' (' + t.num + ')' : ''),
      t.est,
      C(c.v),
      C(Math.max(0, c.deben)),
      sinp(t).length ? 'Falta costo' : C(c.gan),
    ]),
    'Sin trabajos aprobados este mes.',
  );
  tb(
    'Horas por máquina',
    [
      ['Máquina', 18, 0, 80],
      ['Horas', 125, 1],
      ['Venta', 160, 1],
      ['Te queda por hora', 197, 1],
    ],
    d0.Q.map((m) => [m.n, h1(m.h), C(m.v), m.f ? 'Falta costo' : m.h ? C((m.v - m.c) / m.h) : '']),
    'Sin horas anotadas.',
  );
  tb(
    'Movimiento por banco',
    [
      ['Cuenta', 18, 0, 80],
      ['Entró', 125, 1],
      ['Salió', 160, 1],
      ['Diferencia', 197, 1],
    ],
    d0.B.map((b) => [b.n, mo(b.u, b.e), mo(b.u, b.x), mo(b.u, b.e - b.x)]),
    'Sin movimientos este mes.',
  );
  tb(
    'Pagos y gastos del mes',
    [
      ['Fecha', 18, 0, 22],
      ['Concepto', 40, 0, 66],
      ['Cómo y referencia', 108, 0, 58],
      ['Monto', 197, 1],
    ],
    d0.mm
      .slice()
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((m) => [
        fe(m.fecha),
        m.cat + (m.prov ? ', ' + m.prov : ''),
        como(m) || 'Sin datos',
        (m.tipo === 'ingreso' ? '+' : '-') + mo(m.mon === 'U', num(m.monto)),
      ]),
    'Sin movimientos este mes.',
  );
  return o.fin(
    'La utilidad cuenta los trabajos aprobados aunque no estén pagados. Ingresos y egresos son el dinero que ya se movió.',
  );
}
async function xls(k) {
  if (!window.XLSX) await lib('xlsx/0.18.5/xlsx.full.min.js');
  const w = XLSX.utils.book_new(),
    r = (n) => Math.round(n * 100) / 100,
    A = T.filter((t) => (t.fecha || '').startsWith(k)).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    h = (n, R, vac) => {
      const L = R.length ? R : [vac],
        z = XLSX.utils.json_to_sheet(L);
      z['!cols'] = Object.keys(L[0]).map((k) => ({
        wch: Math.min(46, Math.max(k.length, ...L.map((o) => String(o[k] ?? '').length)) + 2),
      }));
      for (const q in z) if (z[q].t === 'n') z[q].z = z[q].v % 1 ? '#,##0.00' : '#,##0';
      XLSX.utils.book_append_sheet(w, z, n);
    };
  {
    const d = datos(k);
    h(
      'Resumen',
      [
        ['Ingresos ' + MO, d.en],
        ['Egresos ' + MO, d.sa],
        ['Utilidad ' + MO, d.ut],
        ['Horas trabajadas', d.ho],
        ...d.G.map((g) => ['Egreso: ' + g[0] + ' ' + MO, g[1]]),
        ...d.Q.map((m) => ['Horas de ' + m.n, m.h]),
      ].map(([a, b]) => ({ Dato: a, Valor: r(b) })),
    );
  }
  h(
    'Trabajos',
    A.map((t) => {
      const c = cal(t);
      return {
        Fecha: t.fecha,
        Cliente: t.cli,
        Teléfono: t.tel,
        Trabajo: t.trab,
        Lugar: t.lugar,
        Estado: t.est,
        Proforma: t.num,
        Recibo: t.rec,
        'Factura física': t.fac,
        ['Venta ' + MO]: r(c.v),
        [IMP + ' ' + MO]: r(c.iva),
        ['Total ' + MO]: r(c.tot),
        ['Cobrado ' + MO]: r(c.cob),
        ['Por cobrar ' + MO]: act(t) ? r(c.deben) : 0,
        ['Proveedores ' + MO]: r(c.co),
        ['Pagado a proveedores ' + MO]: r(c.pp),
        ['Otros gastos ' + MO]: r(c.g),
        ['Ganancia ' + MO]: act(t) ? r(c.gan) : 0,
      };
    }),
    { Fecha: 'Sin trabajos' },
  );
  h(
    'Detalle',
    A.flatMap((t) =>
      t.lin.map((l) => ({
        Fecha: t.fecha,
        Cliente: t.cli,
        Descripción: l.d,
        Proveedor: l.prov,
        'Horómetro inicial': l.hi,
        'Horómetro final': l.hf,
        'Cantidad cliente': num(l.q),
        'Precio cliente': num(l.pv),
        'Moneda cliente': l.mon === 'U' ? 'USD' : MO,
        'Cantidad proveedor': num(l.qc),
        'Precio proveedor': num(l.pc),
        'Moneda proveedor': (l.monc || l.mon) === 'U' ? 'USD' : MO,
        ['Venta ' + MO]: r(lv(l, num(t.tc))),
        ['Costo ' + MO]: r(lc(l, num(t.tc))),
      })),
    ),
    { Fecha: 'Sin detalle' },
  );
  {
    const B = banco();
    if (B.length)
      h(
        'Clientes',
        B.map((c) => ({
          Cliente: c.nom,
          Teléfono: c.tel,
          'Otro teléfono': c.tel2,
          Tipo: c.tipo,
          'De dónde es': c.lu,
          'Cómo te encontró': c.ori,
          Correo: c.cor,
          'RUC o cédula': c.ruc,
          'Trabajos aprobados': c.A,
          'Proformas sin aprobar': c.pf.length,
          ['Ha comprado ' + MO]: r(c.v),
          ['Debe ' + MO]: r(c.d),
          'Último pedido': c.u,
          'Volver a llamar': c.sig,
          Pide: c.eq.join(', '),
          Notas: c.nota,
        })),
      );
  }
  if (provs().length)
    h(
      'Proveedores',
      provs().flatMap((p) =>
        (p.of.length ? p.of : [{}]).map((o) => ({
          Proveedor: p.nom,
          Teléfono: p.tel,
          Zona: p.lu,
          Ofrece: o.d || '',
          Precio: num(o.pre) || '',
          Moneda: o.pre ? (o.mon === 'U' ? 'USD' : MO) : '',
          Por: o.pre ? UNI[o.uni] : '',
          Diésel: o.uni === 'hora' ? (o.die === 'sin' ? 'No incluido' : 'Incluido') : '',
          Evaluación: nota5(p) ? r(nota5(p)) : '',
          '¿Vale la pena?': p.ve || '',
          Notas: p.nota || '',
        })),
      ),
    );
  h(
    'Pagos y gastos',
    M.filter((m) => (m.fecha || '').startsWith(k))
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((m) => ({
        Fecha: m.fecha,
        Tipo: m.tipo,
        Concepto: m.cat,
        Persona: m.prov,
        Trabajo: (T.find((t) => t.id === m.tid) || {}).cli || 'General',
        Proforma: (T.find((t) => t.id === m.tid) || {}).num || '',
        Forma: m.met,
        'Banco propio': m.ban,
        'Banco destino': m.bde || '',
        Referencia: m.ref,
        Equipo: m.eq || '',
        Lectura: num(m.lec) || '',
        Galones: comb(m) && num(m.can) ? r(gal(m)) : '',
        Monto: num(m.monto),
        Moneda: m.mon === 'U' ? 'USD' : MO,
        ['Monto ' + MO]: r(mc(m)),
        Nota: m.nota,
      })),
    { Fecha: 'Sin movimientos' },
  );
  await baja('Cuentas ' + k + '.xlsx', new Uint8Array(XLSX.write(w, { type: 'array', bookType: 'xlsx' })));
}
const pon = async (c, o) => {
  const { id, ...d } = o;
  if (!db) throw 0;
  await db
    .collection(c)
    .doc(id)
    .set(JSON.parse(JSON.stringify(d)));
};
async function guarda() {
  if (!cur.cli.trim()) {
    aviso('Escribí el nombre del cliente.');
    hoja('d');
    $('t-cli').focus();
    return false;
  }
  if (!cur.fecha) cur.fecha = hoy();
  try {
    await pon('trabajos', cur);
    T = T.filter((t) => t.id !== cur.id).concat(JSON.parse(JSON.stringify(cur)));
    return true;
  } catch (e) {
    aviso('No se pudo guardar. Revisá tu conexión y probá de nuevo.');
    return false;
  }
}
let seg = null;
const dos = (b) => {
  if (seg === b) return true;
  seg = b;
  b.textContent = 'Tocá otra vez para confirmar';
  setTimeout(() => (seg = null), 4000);
  return false;
};
const nm0 = (tipo, tid) => {
  const t = T.find((x) => x.id === tid),
    c = t && cal(t),
    de = t && tipo === 'egreso' && deudas(t)[0];
  return {
    id: uid(),
    tipo,
    cat: tipo === 'egreso' ? EGR[0] : ING[0],
    fecha: hoy(),
    monto: tipo === 'ingreso' && c && c.deben > 1 ? Math.round(c.deben * 100) / 100 : de ? r2(de[1]) : '',
    mon: 'C',
    tc: t ? t.tc : TC,
    met: MET[0],
    ban: '',
    bde: '',
    ref: '',
    prov: t ? (tipo === 'ingreso' ? t.cli : de ? de[0] : (t.lin.find((l) => l.prov) || {}).prov || '') : '',
    tid: tid || '',
    nota: '',
  };
};
let vuelve = '';
const queda = async (m) => {
  if (!cur.cli.trim()) return;
  if (await guarda()) {
    const y = scrollY;
    ver();
    scrollTo(0, y);
    aviso(m || 'Guardado.');
  }
};
const deudas = (t) => {
  const P = {},
    k = (n) => (n || '').trim();
  t.lin.forEach((l) => {
    const v = lc(l, num(t.tc) || TC);
    if (v) P[k(l.prov)] = (P[k(l.prov)] || 0) + v;
  });
  M.filter((m) => m.tid === t.id && m.tipo === 'egreso' && m.cat === EGR[0]).forEach(
    (m) => (P[k(m.prov)] = (P[k(m.prov)] || 0) - mc(m)),
  );
  return Object.entries(P)
    .filter((e) => e[1] > 1)
    .sort((a, b) => b[1] - a[1]);
};
let aun = '';
const falta = (t) => {
  const c = cal(t),
    L = [];
  if (c.deben > 1) L.push('el cliente debe ' + C(c.deben));
  if (c.debo > 1) L.push('le debés ' + C(c.debo) + ' a proveedores');
  if (sinp(t).length) L.push('falta el precio de un proveedor');
  return L.join(', ');
};
let dd = 0,
  gua = 0;
const A = {
  ...AJUSTES,
  fk(b) {
    fk = b.dataset.t;
    ver();
  },
  kn() {
    kl = nkl();
    kJ = [];
    ver();
    scrollTo(0, 0);
    $('k-nom').focus();
  },
  ke(b) {
    const c = banco().find((x) => x.id === b.dataset.id);
    if (!c) return;
    A.kx(c);
    ver();
    scrollTo(0, 0);
  },
  kx(c) {
    const { g, P, N, J, A: _a, v, d, gan, pf, u, pri, eq, se, ...z } = c;
    kJ = J.map((t) => t.id);
    kl = { ...z, id: g ? z.id : uid(), al: [...new Set([...P, ...N])] };
  },
  kv() {
    const c = banco().find((x) => x.J.some((t) => t.id === cur.id));
    if (!c) return;
    A.kx(c);
    cur = null;
    ir('clientes');
  },
  kc() {
    kl = null;
    ver();
    scrollTo(0, 0);
  },
  async kg(b, sin) {
    if (!kl || gua) return;
    if (!kl.nom.trim()) {
      aviso('Escribí el nombre.');
      $('k-nom').focus();
      return;
    }
    const ot = [kl.tel, kl.tel2].map(tel8).filter(Boolean),
      re = CL.find((c) => c.id !== kl.id && [c.tel, c.tel2].map(tel8).some((x) => x && ot.includes(x)));
    if (re) {
      aviso('Ese teléfono ya es de ' + re.nom + '.');
      return;
    }
    gua = 1;
    const z = JSON.parse(JSON.stringify({ ...kl, nom: kl.nom.trim() }));
    try {
      await pon('clis', z);
      CL = CL.filter((c) => c.id !== z.id).concat(z);
      if (!sin) {
        kl = null;
        ver();
        scrollTo(0, 0);
        aviso('Cliente guardado.');
      }
      return true;
    } catch (e) {
      aviso('No se pudo guardar. Revisá tu conexión y probá de nuevo.');
    } finally {
      gua = 0;
    }
  },
  async kt() {
    const c = kl;
    if (!(await A.kg(0, 1))) return;
    cur = nt({ cli: c.nom.trim(), tel: c.tel, lugar: c.lu });
    ir('trabajos');
  },
  async kb(b) {
    if (!dos(b)) return;
    try {
      await db.collection('clis').doc(kl.id).delete();
      CL = CL.filter((c) => c.id !== kl.id);
      kl = null;
      ver();
      aviso('Cliente borrado.');
    } catch (e) {
      aviso('No se pudo borrar.');
    }
  },
  tr(b) {
    cur.lin.push(nl('otro', { d: 'Traslado de ' + b.dataset.t.toLowerCase(), mon: 'U', monc: 'U' }));
    hoja(cur.lin.length - 1);
    $('l' + hj + '-pv').focus();
  },
  vp(b) {
    vp = b.dataset.t;
    q = '';
    ver();
  },
  fc(b) {
    fc = b.dataset.t;
    ver();
  },
  ee(b) {
    const k = b.dataset.t,
      n = +b.dataset.n;
    pr[k] = num(pr[k]) === n ? '' : String(n);
    b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', num(pr[k]) >= +x.dataset.n));
  },
  pn(b) {
    pr = npv({ nom: b.dataset.t || '' });
    if (b.dataset.t)
      T.filter(act)
        .concat(T)
        .forEach((t) =>
          t.lin.forEach((l) => {
            if (llano(l.prov) === llano(b.dataset.t) && num(l.pc) && !pr.of.some((o) => igual(o.d, l.d)))
              pr.of.push({
                d: base(l.d).replace(/^./, (c) => c.toUpperCase()),
                pre: l.pc,
                mon: l.monc || l.mon,
                uni: l.tipo === 'maq' ? 'hora' : l.tipo === 'viaje' ? 'viaje' : 'servicio',
                die: 'con',
                min: '',
              });
          }),
        );
    if (!pr.of.length) A.on(1);
    ver();
    scrollTo(0, 0);
    $('p-nom').focus();
  },
  pe(b) {
    pr = JSON.parse(JSON.stringify(PV.find((p) => p.id === b.dataset.id)));
    pr.of = pr.of || [];
    ver();
    scrollTo(0, 0);
  },
  pc() {
    pr = null;
    ver();
    scrollTo(0, 0);
  },
  on(x) {
    pr.of.push({ d: '', pre: '', mon: 'U', uni: 'hora', die: 'con', min: '' });
    if (x !== 1) {
      ver();
      $('o' + (pr.of.length - 1) + '-d').focus();
    }
  },
  oq(b) {
    pr.of.splice(+b.dataset.i, 1);
    ver();
  },
  async pg() {
    if (!pr || gua) return;
    if (!pr.nom.trim()) {
      aviso('Escribí el nombre.');
      $('p-nom').focus();
      return;
    }
    if (PV.some((p) => p.id !== pr.id && llano(p.nom) === llano(pr.nom))) {
      aviso('Ya tenés un proveedor con ese nombre.');
      return;
    }
    pr.of = pr.of.filter((o) => o.d.trim() || num(o.pre));
    gua = 1;
    const an = (PV.find((p) => p.id === pr.id) || { of: [] }).of;
    pr.of.forEach((o) => {
      const v = an.find((a) => a.d === o.d && a.uni === o.uni && a.die === o.die);
      if (num(o.pre) && (!v || num(v.pre) !== num(o.pre) || !o.fp)) o.fp = hoy();
    });
    const z = JSON.parse(JSON.stringify({ ...pr, nom: pr.nom.trim() }));
    try {
      await pon('provs', z);
      PV = PV.filter((p) => p.id !== z.id).concat(z);
      pr = null;
      ver();
      scrollTo(0, 0);
      aviso('Proveedor guardado.');
    } catch (e) {
      aviso('No se pudo guardar. Revisá tu conexión y probá de nuevo.');
    } finally {
      gua = 0;
    }
  },
  async pb(b) {
    if (!dos(b)) return;
    try {
      await db.collection('provs').doc(pr.id).delete();
      PV = PV.filter((p) => p.id !== pr.id);
      pr = null;
      ver();
      aviso('Proveedor borrado.');
    } catch (e) {
      aviso('No se pudo borrar.');
    }
  },
  async pu(b) {
    const p = PV.find((x) => x.id === b.dataset.id),
      o = p.of[+b.dataset.i],
      t = JSON.parse(JSON.stringify(T.find((x) => x.id === cq.tid))),
      l = t.lin.find((l) => igual(l.d, cq.d));
    Object.assign(l, { prov: p.nom, pc: o.pre, monc: o.mon });
    try {
      await pon('trabajos', t);
      T = T.filter((x) => x.id !== t.id).concat(t);
      cur = JSON.parse(JSON.stringify(t));
      ir('trabajos');
      aviso(
        p.nom + ' quedó en ' + l.d + (o.die === 'sin' && o.uni === 'hora' ? '. Acordate de anotar el diésel como gasto.' : '.'),
      );
    } catch (e) {
      aviso('No se pudo guardar.');
    }
  },
  cb(b) {
    dd = 1;
    vuelve = '';
    mv = { ...nm0('egreso', ''), cat: 'Combustible', met: 'Efectivo', eq: b.dataset.t || (EQ[0] || [''])[0] };
    antM = mv.monto;
    ir('movimientos');
  },
  hd() {
    hoja('d');
    $('t-cli').focus();
  },
  hl(b) {
    hoja(+b.dataset.i);
  },
  hx() {
    $('hoja').close();
  },
  mas(b) {
    const i = $(b.dataset.t);
    i.value = Math.max(0, num(i.value) + +b.dataset.n);
    i.dispatchEvent(new Event('input', { bubbles: true }));
  },
  async es(b) {
    const no = vale(cur, b.dataset.t);
    if (no) {
      aviso(no);
      return;
    }
    if (b.dataset.t === 'Aprobado' && cur.est === 'Proforma') {
      if (!cur.lin.length) {
        aviso('Agregá primero lo que pidió el cliente.');
        return;
      }
      cur.apr = hoy();
    }
    const pq = b.dataset.t === 'Cerrado' && cur.est !== 'Cerrado' && falta(cur);
    if (pq && aun !== cur.id) {
      aun = cur.id;
      setTimeout(() => (aun = ''), 9000);
      aviso('Antes de cerrar: ' + pq + '. Si querés cerrarlo así, tocá Cerrado otra vez.');
      return;
    }
    aun = '';
    const a = cur.est,
      g = T.some((x) => x.id === cur.id);
    cur.est = b.dataset.t;
    hj = null;
    $('hoja').close();
    if (g && !(await guarda())) {
      cur.est = a;
      return;
    }
    const y = scrollY;
    ver();
    scrollTo(0, y);
    if (g) aviso(cur.est === 'Aprobado' ? 'Proforma aprobada. Desde ahora cuenta.' : 'Guardado: ' + cur.est + '.');
  },
  fe(b) {
    fil = b.dataset.t;
    ver();
  },
  nt() {
    cur = nt();
    ir('trabajos');
    setTimeout(() => {
      hoja('d');
      $('t-cli').focus();
    });
  },
  abre(b) {
    cur = JSON.parse(JSON.stringify(T.find((t) => t.id === b.dataset.id)));
    ir('trabajos');
  },
  cierra() {
    cur = null;
    ver();
    scrollTo(0, 0);
  },
  async guarda() {
    if (await guarda()) {
      aviso('Trabajo guardado.');
      ver();
    }
  },
  al(b) {
    cur.lin.push(nl(b.dataset.t));
    hoja(cur.lin.length - 1);
    $('l' + hj + '-d').focus();
  },
  ql(b) {
    if (!dos(b)) return;
    cur.lin.splice(+b.dataset.i, 1);
    hj = null;
    $('hoja').close();
    ver();
    queda('Línea quitada.');
  },
  min(b) {
    const i = +b.dataset.i,
      l = cur.lin[i];
    l.q = num(l.min);
    $('l' + i + '-q').value = l.q;
    nota(i);
    totales();
  },
  async borra(b) {
    const id = b.dataset.id || cur.id;
    if (M.some((m) => m.tid === id)) {
      aviso('Tiene pagos o gastos anotados. Borralos primero, o dejalo como Cancelado.');
      return;
    }
    if (!dos(b)) return;
    try {
      await db.collection('trabajos').doc(id).delete();
      T = T.filter((t) => t.id !== id);
      hj = null;
      $('hoja').close();
      cur = null;
      ver();
      aviso('Borrado.');
    } catch (e) {
      aviso('No se pudo borrar. Revisá tu conexión y probá de nuevo.');
    }
  },
  async noh(b) {
    const t = T.find((x) => x.id === b.dataset.id),
      a = t.est;
    t.est = 'Cancelado';
    try {
      await pon('trabajos', t);
      ver();
      aviso('Quedó en Cancelados. Ya no cuenta como pendiente.');
    } catch (e) {
      t.est = a;
      aviso('No se pudo guardar. Probá de nuevo.');
    }
  },
  nm(b) {
    dd = 0;
    if (cur && location.hash === '#trabajos' && !act(cur)) {
      aviso(cur.est === 'Proforma' ? 'Primero aprobá la proforma.' : 'Este trabajo está cancelado.');
      return;
    }
    const t = cur && location.hash === '#trabajos' && T.some((x) => x.id === cur.id) ? cur.id : '';
    vuelve = t;
    const go = () => {
      mv = nm0(b.dataset.t || 'egreso', t);
      antM = mv.monto;
      ir('movimientos');
    };
    if (t) guarda().then((k) => k && go());
    else go();
  },
  em(b) {
    dd = location.hash === '#diesel';
    vuelve = location.hash === '#trabajos' && cur ? cur.id : '';
    mv = { ...M.find((m) => m.id === b.dataset.id) };
    ir('movimientos');
  },
  cm() {
    mv = null;
    if (dd) {
      dd = 0;
      ir('diesel');
    } else if (vuelve) {
      cur = JSON.parse(JSON.stringify(T.find((t) => t.id === vuelve)));
      vuelve = '';
      ir('trabajos');
    } else ver();
  },
  async gm() {
    if (!mv) return;
    if (!mv.fecha) mv.fecha = hoy();
    const jt = T.find((t) => t.id === mv.tid);
    if (jt && !act(jt) && !M.some((m) => m.id === mv.id)) {
      aviso('Primero aprobá la proforma.');
      return;
    }
    if (mv.met === 'Efectivo') {
      mv.ban = '';
      mv.bde = '';
      mv.ref = '';
    }
    if (mv.tipo === 'ingreso') mv.bde = '';
    const pp = comb(mv) && mv.eq && num(mv.lec) > 0 && !num(mv.can) && mv.lle !== false;
    if (comb(mv) && !mv.eq) {
      aviso('Elegí el equipo.');
      $('m-eq').focus();
      return;
    }
    if (pp && num(mv.monto) <= 0) mv.monto = 0;
    else if (num(mv.monto) <= 0) {
      aviso('Escribí el monto.');
      $('m-monto').focus();
      return;
    }
    if (gua) return;
    gua = 1;
    const mv0 = { ...mv };
    try {
      await pon('movs', mv0);
      M = M.filter((m) => m.id !== mv0.id).concat(mv0);
      if (!mv) return;
      const tp = T.find((t) => t.id === mv.tid);
      let av =
        mv.tipo === 'ingreso' ? 'Ingreso anotado.' : pp && !num(mv.monto) ? 'Punto de partida guardado.' : 'Egreso anotado.';
      if (tp && mv.tipo === 'ingreso') {
        const f = cal(tp).deben;
        av += f > 1 ? ' Le falta ' + C(f) + '.' : ' Quedó pagado.';
      }
      aviso(av);
      A.cm();
    } catch (e) {
      aviso('No se pudo guardar. Revisá tu conexión y probá de nuevo.');
    } finally {
      gua = 0;
    }
  },
  async bm(b) {
    if (!dos(b)) return;
    try {
      await db.collection('movs').doc(mv.id).delete();
      M = M.filter((m) => m.id !== mv.id);
      A.cm();
      aviso('Borrado.');
    } catch (e) {
      aviso('No se pudo borrar.');
    }
  },
  async pdf(b) {
    const pro = docu(cur)[1] === 'Proforma';
    if (!pro && !cur.rec)
      cur.rec = 'R-' + String(Math.max(0, ...T.map((t) => +(t.rec || '').slice(2) || 0)) + 1).padStart(4, '0');
    if (!(await guarda())) {
      return;
    }
    b.disabled = true;
    try {
      await baja([docu(cur)[1], dnum(cur)].filter(Boolean).join(' ') + '.pdf', await pdf(cur));
    } catch (e) {
      aviso('No se pudo crear el PDF.');
    }
    ver();
  },
  async copia() {
    const c = cal(cur),
      s = [
        '*' + NE.nombre + '*',
        docu(cur)[1] + (dnum(cur) ? ': ' + dnum(cur) : ''),
        ...(cur.iva && cur.fac ? ['Factura física: ' + cur.fac] : []),
        'Cliente: ' + cur.cli,
        'Fecha: ' + fe(cur.fecha),
        '',
        ...cur.lin.map(
          (l) =>
            '- ' +
            l.d +
            ': ' +
            num(l.q) +
            (l.tipo === 'maq' ? ' horas' + (num(l.hf) ? ' (horómetro ' + num(l.hi) + ' a ' + num(l.hf) + ')' : '') : '') +
            ', ' +
            C(lv(l, num(cur.tc))),
        ),
        '',
        'Total: ' + C(c.tot) + (cur.iva ? ' con ' + IMP : ''),
        ...(docu(cur)[1] === 'Proforma' ? [] : ['Pagado: ' + C(c.cob), 'Saldo: ' + C(Math.max(0, c.deben))]),
      ].join('\n');
    try {
      await navigator.clipboard.writeText(s);
      aviso('Resumen copiado. Pegalo en WhatsApp.');
    } catch (e) {
      aviso('No se pudo copiar.');
    }
  },
  async pm(b) {
    b.disabled = true;
    try {
      await baja('Reporte ' + b.dataset.t + '.pdf', await pdfMes(b.dataset.t));
    } catch (e) {
      aviso('No se pudo crear el PDF.');
    }
    b.disabled = false;
  },
  async xls(b) {
    b.disabled = true;
    try {
      await xls(b.dataset.t);
    } catch (e) {
      aviso('No se pudo crear el Excel.');
    }
    b.disabled = false;
  },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (b) A[b.dataset.a](b);
});
document.addEventListener('input', (e) => {
  const i = e.target,
    k = i.dataset.k,
    o = i.dataset.o;
  if (i.id === 'q') {
    q = i.value;
    const p = i.selectionStart;
    ver();
    const n = $('q');
    n.focus();
    n.setSelectionRange(p, p);
    return;
  }
  if (!k) return;
  const v = val(o);
  v[k] = i.type === 'checkbox' ? i.checked : i.value;
  if (o[0] === 'l') {
    const n = +o.slice(1);
    if ((k === 'hi' || k === 'hf') && num(v.hf) > num(v.hi)) {
      v.q = v.qc = +(num(v.hf) - num(v.hi)).toFixed(1);
      $(o + '-q').value = v.q;
      $(o + '-qc').value = v.qc;
    }
    if (k === 'q' && v.tipo !== 'maq') {
      v.qc = v.q;
      $(o + '-qc').value = v.q;
    }
    nota(n);
  }
  if (o === 'q' || o === 'j') {
    if (k === 'xy' && v.xy) cq.tid = '';
    $('cmp').innerHTML = tablaP();
    return;
  }
  if (o === 'k') return;
  if (o === 'p') {
    if (k === 'xy' || k === 'lu') pistaP();
    return;
  }
  if (o[0] === 'o') return;
  if (o === 'm' && comb(mv) && ['can', 'pre', 'lec', 'lle'].includes(k)) {
    if (k === 'can' || k === 'pre') {
      mv.mon = 'C';
      mv.monto = r2(num(mv.can) * num(mv.pre)) || '';
      $('m-monto').value = mv.monto;
      $('m-mon').value = 'C';
    }
    panel();
    pistaD();
  }
  if (o === 'm' && ['monto', 'tc', 'prov'].includes(k)) panel();
  if (o !== 'm') (o === 't' && k === 'tc' && cur.lin.forEach((_, j) => nota(j)), totales());
  if (i.id === 't-iva') queda().then(() => $('t-iva')?.focus({ preventScroll: true }));
});
document.addEventListener('change', (e) => {
  const i = e.target;
  if (i.id === 't-cli' && cur && !cur.tel) {
    const Z = banco().filter((c) => c.N.has(nk(i.value)) && c.tel);
    if (Z.length === 1) {
      cur.tel = $('t-tel').value = Z[0].tel;
      aviso('Puse el teléfono que ya tenías de ' + Z[0].nom + '.');
    }
  }
  if (i.id === 't-fac') guarda().then((k) => k && aviso('Guardado.'));
  if (i.id === 'mes' && i.value) {
    mes = i.value;
    ver();
  }
  if (i.dataset.est) {
    const t = T.find((x) => x.id === i.dataset.est),
      a = t.est,
      no =
        vale(t, i.value) ||
        (a === 'Proforma' && i.value === 'Aprobado' && !t.lin.length ? 'Agregá primero lo que pidió el cliente.' : ''),
      pq = i.value === 'Cerrado' && falta(t);
    if (no) {
      i.value = a;
      aviso(no);
      return;
    }
    if (i.value === 'Aprobado' && a === 'Proforma') t.apr = hoy();
    if (pq) {
      i.value = a;
      aviso('No lo cerré: ' + pq + '. Abrí el trabajo para completarlo.');
      return;
    }
    t.est = i.value;
    pon('trabajos', t).then(
      () => {
        ver();
        aviso(t.cli + ': ' + t.est + '.');
      },
      () => {
        t.est = a;
        ver();
        aviso('No se pudo guardar. Probá de nuevo.');
      },
    );
  }
  if (['m-met', 'm-mon', 'm-cat'].includes(i.id)) {
    if (i.id !== 'm-met') sug();
    ver();
    $(i.id).focus();
  }
  if (i.id === 'q-lu') {
    const x = i.value;
    cq.tid = x[0] === 't' ? x.slice(2) : '';
    cq.lu = x[0] === 'z' ? x.slice(2) : '';
    cq.xy = '';
    $('q-xy').value = '';
    $('cmp').innerHTML = tablaP();
  }
  if (i.dataset.o === 'j')
    pon('provs', ajus()).then(
      () => {
        PV = PV.filter((p) => p.id !== 'ajustes').concat({ ...AJ });
        aviso('Guardado.');
      },
      () => aviso('No se pudo guardar.'),
    );
  if (i.id === 'p-lle' || /^o\d+-uni$/.test(i.id)) {
    const d = i.id;
    ver();
    $(d).focus();
  }
  if (i.id === 'm-uni') {
    mv.pre = r2(i.value === 'G' ? num(mv.pre) * GL : num(mv.pre) / GL);
    if (num(mv.can)) mv.can = r2(i.value === 'G' ? num(mv.can) / GL : num(mv.can) * GL);
    ver();
    $('m-uni').focus();
  }
  if (i.id === 'm-eq') {
    ver();
    $('m-eq').focus();
  }
  if (i.id === 'm-ban') {
    if ((NE.cuentas.find((c) => c.n === mv.ban) || {}).m === 'U') mv.mon = 'U';
    if ((NE.cuentas.find((c) => c.n === mv.ban) || {}).m === 'C') mv.mon = 'C';
    sug();
    ver();
    $('m-ban').focus();
  }
  if (i.id === 'm-tid') {
    const t = T.find((x) => x.id === mv.tid),
      c = t && cal(t);
    if (t) {
      mv.tc = num(t.tc) || TC;
      if (mv.tipo === 'ingreso') {
        mv.prov = t.cli;
        sug();
      } else {
        const d = deudas(t)[0];
        if (mv.cat === EGR[0] && d) mv.prov = d[0];
        else if (!mv.prov) mv.prov = (t.lin.find((l) => l.prov) || {}).prov || '';
        sug();
      }
    }
    ver();
    $('m-tid').focus();
  }
  if (i.id === 'm-prov' && mv.tipo === 'egreso') {
    const a = mv.monto;
    sug();
    if (mv.monto !== a) {
      $('m-monto').value = mv.monto;
      panel();
    }
  }
  if (i.id === 'fm') {
    fm = i.value;
    ver();
  }
  if (i.id === 'm-tipo') {
    mv.cat = i.value === 'egreso' ? EGR[0] : ING[0];
    ver();
  }
  if (/^l\d+-(d|prov)$/.test(i.id)) {
    const n = +i.id.slice(1).split('-')[0],
      l = cur.lin[n];
    if (!num(l.pc) && l.d && costo(l)) {
      ['prov', 'pc', 'monc'].forEach((k) => {
        const e = $('l' + n + '-' + k);
        if (e && e !== document.activeElement) e.value = l[k];
      });
      nota(n);
      totales();
      aviso('Puse el último precio de ese proveedor. Revisalo.');
    }
  }
});
$('hoja').addEventListener('close', () => {
  if (hj === null) return;
  hj = null;
  if (cur) {
    ver();
    queda();
  }
});
$('hoja').addEventListener('click', (e) => {
  if (e.target === $('hoja')) $('hoja').close();
});
addEventListener('hashchange', () => {
  if ($('hoja').open) {
    hj = null;
    $('hoja').close();
  }
  q = '';
  if (location.hash !== '#movimientos') mv = null;
  if (location.hash !== '#proveedores') pr = null;
  if (location.hash !== '#clientes') kl = null;
  ver();
});
const editando = () =>
  location.hash === '#ajustes' ||
  pr ||
  kl ||
  /^[qj]-/.test(document.activeElement?.id || '') ||
  (cur && location.hash === '#trabajos') ||
  mv ||
  document.activeElement?.id === 'q';
async function abre() {
  db = NUBE;
  const lim = setTimeout(() => {
      if (!listo) $('m').innerHTML = '<p>Está tardando en abrir. Revisá tu conexión.</p>';
    }, 10000),
    v = {};
  const mal = () => {
    clearTimeout(lim);
    aviso('Se perdió la conexión con tus datos. Volvé a abrir la página.');
  };
  [
    ['trabajos', (L) => (T = L)],
    [
      'provs',
      (L) => {
        PV = L;
        AJ = null;
      },
    ],
    ['clis', (L) => (CL = L)],
    ['movs', (L) => (M = L)],
  ].forEach(([c, f]) =>
    db.collection(c).onSnapshot((s) => {
      f(
        s.docs
          .map((d) => ({ ...JSON.parse(JSON.stringify(d.data())), id: d.id }))
          .map((t) => (t.est === 'Confirmado' ? { ...t, est: 'Aprobado' } : t)),
      );
      v[c] = 1;
      if (v.trabajos && v.movs && v.provs && v.clis) {
        clearTimeout(lim);
        const p = !listo;
        listo = 1;
        if (p || !editando()) ver();
      }
    }, mal),
  );
}

/* ---------- Conexión con el servidor (api.php) ---------- */
const api = async (a, o) => {
  const q = await fetch(
    '../api.php?a=' + a,
    o ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) } : {},
  );
  if (q.status === 401) puerta('entrar');
  if (!q.ok) {
    const e = new Error();
    e.s = q.status;
    throw e;
  }
  return q.json();
};
const oye = {};
let ult = '';
async function trae() {
  const o = await api('todo'),
    k = JSON.stringify(o);
  if (k === ult) return;
  T = o.trabajos;
  let n = 0;
  /* Las proformas que manda un cliente llegan marcadas con web:1. Se les pone el último costo conocido y se guardan. */
  for (const t of o.trabajos.filter((t) => t.web)) {
    t.lin.forEach(costo);
    delete t.web;
    const { id, ...d } = t;
    await api('guarda', { c: 'trabajos', id, d });
    n++;
  }
  ult = n ? '' : k;
  for (const c of ['trabajos', 'provs', 'clis', 'movs'])
    oye[c]?.({ docs: (o[c] || []).map((d) => ({ id: d.id, data: () => d })) });
  if (n) aviso(n === 1 ? 'Entró 1 proforma nueva de la página.' : 'Entraron ' + n + ' proformas nuevas de la página.');
}
const NUBE = {
  collection: (c) => ({
    doc: (id) => ({
      set: async (d) => {
        await api('guarda', { c, id, d });
        ult = '';
      },
      delete: async () => {
        await api('borra', { c, id });
        ult = '';
      },
    }),
    onSnapshot(f, mal) {
      oye[c] = f;
      if (c === 'movs') trae().catch((e) => e.s !== 401 && mal(e));
    },
  }),
};
const quieto = () =>
  document.visibilityState === 'visible' && !$('pu').open && !cur && !mv && !pr && !kl && location.hash !== '#ajustes' && listo;
const rev = () => {
  if (quieto()) trae().catch(() => {});
};
setInterval(rev, 45000);
document.addEventListener('visibilitychange', rev);
let modo = '';
function puerta(m) {
  const p = $('pu');
  modo = m;
  const a = m === 'crear',
    c = m === 'clave';
  $('pt1').textContent = a ? 'Creá tu clave' : c ? 'Cambiar clave' : 'Entrar a tus cuentas';
  $('pi').textContent = a ? 'Es la única llave de tus cuentas. Guardala en un lugar seguro.' : '';
  $('pn').hidden = !(a || c);
  $('pv').hidden = a;
  $('pca').hidden = !c;
  $('pe').textContent = '';
  $('pb').textContent = a ? 'Crear clave' : c ? 'Cambiar' : 'Entrar';
  $('pf').reset();
  if (!p.open) p.showModal();
  $(a ? 'p2' : 'p1').focus();
}
$('pu').addEventListener('cancel', (e) => {
  if (modo !== 'clave') e.preventDefault();
});
$('pca').onclick = () => $('pu').close();
$('pf').onsubmit = async (e) => {
  e.preventDefault();
  const n = $('p2').value,
    x = (m) => ($('pe').textContent = m);
  if (modo !== 'entrar') {
    if (n.length < 10) return x('Usá al menos 10 letras o números.');
    if (n !== $('p3').value) return x('Las dos claves no son iguales.');
  }
  $('pb').disabled = true;
  try {
    const q = await fetch('../api.php?a=' + modo, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clave: $('p1').value, nueva: n }),
    });
    if (!q.ok) {
      x(
        q.status === 429
          ? 'Muchos intentos. Esperá 15 minutos.'
          : q.status === 403
            ? modo === 'crear'
              ? 'Ya hay una clave creada. Recargá la página.'
              : 'Clave incorrecta.'
            : 'No se pudo. Probá de nuevo.',
      );
      return;
    }
    const c = modo === 'clave';
    $('pf').reset();
    $('pu').close();
    if (c) aviso('Clave cambiada. Se cerró la sesión en los otros aparatos.');
    else if (db) trae().catch(() => {});
    else location.reload();
  } catch (e) {
    x('Sin conexión. Probá de nuevo.');
  } finally {
    $('pb').disabled = false;
  }
};
$('sal').onclick = async () => {
  try {
    await api('salir', { x: 1 });
  } catch (e) {
    if (e.s !== 401) return aviso('Sin conexión. Probá de nuevo.');
  }
  location.replace(location.pathname);
};
$('cam').onclick = () => puerta('clave');
const entra = () => {
  if (!NE.listo) location.hash = '#ajustes';
  abre();
};
api('estado').then(
  (o) => {
    if (o.dentro) entra();
    else puerta(o.activa ? 'entrar' : 'crear');
  },
  () => aviso('Sin conexión. Volvé a abrir la página.'),
);
