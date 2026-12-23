'use strict';
(() => {
  const N = window.NEGOCIO,
    $ = (i) => document.getElementById(i);
  const num = (v) => parseFloat(String(v ?? '').replace(/,/g, '')) || 0;
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const TC = num(N.cambio) || 1;
  const local = (v, m) => Math.round((m === 'U' ? v * TC : v) * 100) / 100;
  const plata = (v) => N.moneda + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const lista = { maq: N.maquinas, mat: N.materiales };
  let pide = []; // [{g: 'maq' | 'mat', n: nombre, q: horas o viajes}]

  const datos = (x) => lista[x.g].find((y) => y.n === x.n);
  const minimo = (x) => (x.g === 'maq' ? num(datos(x).min) || 1 : 1);
  const renglones = () =>
    pide.map((x) => {
      const y = datos(x),
        tra = x.g === 'maq' ? num(y.tra) : 0;
      return {
        ...x,
        y,
        sub: local(num(y.p) * x.q, y.m),
        tra: tra ? local(tra, y.m) : 0,
        cotiza: y.p === '' || (x.g === 'maq' && !tra),
      };
    });

  function pinta() {
    const R = renglones(),
      iva = $('fo').iva.checked;
    const s = R.reduce((a, r) => a + r.sub + r.tra, 0),
      t = iva ? Math.round(s * num(N.impuesto)) / 100 : 0;
    $('re').innerHTML = !R.length
      ? '<p class="s">Todavía no agregás nada. Escogé una máquina o un material de arriba.</p>'
      : R.map(
          (
            r,
            i,
          ) => `<div class="rg"><div><b>${E(r.n)}</b><small>${r.y.p === '' ? 'A cotizar' : plata(r.sub)}${r.tra ? ', más traslado ' + plata(r.tra) : ''}</small></div>
        <div class="ca"><button type="button" data-q="-1" data-i="${i}" aria-label="Quitar una">−</button><output>${r.q} ${r.g === 'maq' ? 'h' : r.q === 1 ? 'viaje' : 'viajes'}</output><button type="button" data-q="1" data-i="${i}" aria-label="Agregar una">+</button></div>
        <button type="button" class="qu" data-qu="${i}">Quitar</button></div>`,
        ).join('') +
        `${iva ? `<p class="su"><span>${E(N.impuestoNombre)}</span><b>${plata(t)}</b></p>` : ''}<p class="su to"><span>Total estimado</span><b>${plata(s + t)}</b></p>` +
        (R.some((r) => r.cotiza) ? '<p class="s">Falta sumar lo que se cotiza según el lugar.</p>' : '');
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.mas) {
      const x = { g: b.dataset.mas, n: b.dataset.n, q: 1 },
        ya = pide.find((p) => p.g === x.g && p.n === x.n);
      if (ya) ya.q++;
      else {
        x.q = minimo(x);
        pide.push(x);
      }
      pinta();
      b.textContent = 'Agregado';
      setTimeout(() => (b.textContent = 'Agregar'), 1500);
    }
    if (b.dataset.q) {
      const x = pide[+b.dataset.i];
      x.q = Math.min(500, Math.max(minimo(x), x.q + +b.dataset.q));
      pinta();
    }
    if (b.dataset.qu) {
      pide.splice(+b.dataset.qu, 1);
      pinta();
    }
    if (b.id === 'im') print();
  });
  $('fo').iva.addEventListener('change', pinta);
  $('ub').onclick = () => {
    if (!navigator.geolocation) {
      $('er').textContent = 'Tu navegador no da la ubicación. Pegá el enlace de Google Maps.';
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        ($('fo').mapa.value = 'https://maps.google.com/?q=' + p.coords.latitude.toFixed(6) + ',' + p.coords.longitude.toFixed(6)),
      () => ($('er').textContent = 'No se pudo leer tu ubicación. Pegá el enlace de Google Maps o escribí el lugar.'),
    );
  };

  $('fo').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target,
      mal = (t, c) => {
        $('er').textContent = t;
        if (c) c.focus();
      };
    if (!pide.length) return mal('Agregá primero una máquina o un material.');
    if (!f.cli.value.trim()) return mal('Escribí tu nombre.', f.cli);
    if (f.tel.value.replace(/\D/g, '').length < 7) return mal('Revisá tu número de teléfono.', f.tel);
    if (!f.fecha.value) return mal('Escogé la fecha del trabajo.', f.fecha);
    mal('');
    const en = $('en');
    en.disabled = true;
    try {
      const d = Object.fromEntries(new FormData(f));
      const q = await fetch('api.php?a=proforma', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...d, iva: f.iva.checked, pide }),
      });
      if (!q.ok)
        return mal(
          q.status === 429
            ? 'Ya mandaste varias. Esperá un rato o escribinos por WhatsApp.'
            : 'No se pudo enviar. Revisá los datos y probá de nuevo.',
        );
      listo((await q.json()).num, d);
    } catch (x) {
      mal('Sin conexión. Probá de nuevo.');
    } finally {
      en.disabled = false;
    }
  };

  function listo(n, d) {
    const R = renglones(),
      w = String(N.tel || '').replace(/\D/g, ''),
      tel = w.length < 7 ? '' : w.length <= (num(N.digitos) || 8) ? String(N.prefijo).replace(/\D/g, '') + w : w;
    const t = [
      'Hola, mandé la proforma ' + n + '.',
      'Nombre: ' + d.cli,
      'Fecha: ' + d.fecha.split('-').reverse().join('/'),
      d.lugar && 'Lugar: ' + d.lugar,
      ...R.map((r) => '- ' + r.n + ': ' + r.q + (r.g === 'maq' ? ' horas' : ' viajes')),
    ]
      .filter(Boolean)
      .join('\n');
    const s = document.createElement('div');
    s.className = 'ls';
    s.tabIndex = -1;
    s.innerHTML = `<h3>Recibimos tu proforma ${E(n)}</h3><p>Te confirmamos precio y fecha por teléfono o WhatsApp. La fecha queda apartada cuando te la confirmemos.</p><div class="bs">${tel ? `<a class="bo" target="_blank" rel="noopener" href="https://wa.me/${tel}?text=${encodeURIComponent(t)}">Avisar por WhatsApp</a>` : ''}<button type="button" id="im">Imprimir</button></div>`;
    $('fo').replaceWith(s);
    document.querySelectorAll('#re button,[data-mas]').forEach((b) => b.remove());
    s.focus();
  }

  const h = new Date();
  $('fo').fecha.min = new Date(h - h.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  pinta();
})();
