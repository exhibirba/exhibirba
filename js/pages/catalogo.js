import { montarLayout } from '../layout.js';
import { db } from '../db.js';
import { $, $$, esc, fmt, safeUrl, precioCon, esVariantes, tienePaquete, numeroWa } from '../util.js';

const cfg = await montarLayout('catalogo');
$('#hero-titulo').textContent = cfg.nombre_tienda || 'Catálogo';
$('#hero-sub').textContent = cfg.eslogan || '';
// Sin número cargado en Configuración, el botón de WhatsApp queda oculto.
const whatsapp = numeroWa(cfg.whatsapp_vendedor);
if (whatsapp) { $('#hero-wa').href = `https://wa.me/${whatsapp}`; $('#hero-wa').hidden = false; }
// Las fotos de la portada pasan solas. Quien pidió menos movimiento en su dispositivo ve una foto fija.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  setInterval(() => {
    const listas = $$('.hero-fotos img').filter(f => f.complete && f.naturalWidth); // saltea las que no cargaron
    const actual = $('.hero-fotos .activa');
    const siguiente = listas[(listas.indexOf(actual) + 1) % listas.length];
    if (!siguiente || siguiente === actual) return;
    actual?.classList.remove('activa');
    siguiente.classList.add('activa');
  }, (Number($('.hero-fotos').dataset.segundos) || 3) * 1000);
}

let productos = [];
let categoria = '';

try {
  productos = await db.listarProductos();
} catch (e) {
  $('#grilla').innerHTML = `<p class="error">No se pudieron cargar los productos: ${esc(e.message)}</p>`;
  throw e;
}

const categorias = [...new Set(productos.map(p => p.categoria).filter(Boolean))];
$('#categorias').innerHTML = ['', ...categorias]
  .map(c => `<button class="chip ${c === '' ? 'activo' : ''}" data-cat="${esc(c)}">${c ? esc(c) : 'Todos'}</button>`).join('');
$('#categorias').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  categoria = b.dataset.cat;
  document.querySelectorAll('.chip').forEach(x => x.classList.toggle('activo', x === b));
  render();
});
$('#buscar').addEventListener('input', render);

function render() {
  const q = $('#buscar').value.trim().toLowerCase();
  const lista = productos.filter(p =>
    (!categoria || p.categoria === categoria) &&
    (!q || `${p.nombre} ${p.categoria} ${p.descripcion}`.toLowerCase().includes(q)));
  $('#grilla').innerHTML = lista.length ? lista.map(tarjeta).join('')
    : `<p class="vacio">${productos.length ? 'No encontramos productos con esa búsqueda.' : 'Todavía no hay productos publicados.'}</p>`;
}

function tarjeta(p) {
  const img = safeUrl(p.imagenes?.[0]);
  const desde = esVariantes(p) && (p.opciones || []).some(o => o.valores.some(v => Number(v.extra) > 0)) ? 'Desde ' : '';
  return `
    <a class="tarjeta" href="producto.html?id=${encodeURIComponent(p.id)}">
      <div class="tarjeta-img">
        ${img ? `<img src="${esc(img)}" alt="${esc(p.nombre)}" loading="lazy">` : '<div class="sin-foto">Sin foto</div>'}
        ${p.etiqueta ? `<span class="etiqueta">${esc(p.etiqueta)}</span>` : ''}
      </div>
      <div class="tarjeta-info">
        <h3>${esc(p.nombre)}</h3>
        <p class="precio">${desde}${fmt(p.precio)}${tienePaquete(p) ? ' <small>c/u</small>' : ''}</p>
        ${Number(p.desc_efectivo) ? `<p class="precio-alt">${fmt(precioCon(p, 'efectivo', p.precio))} en efectivo</p>` : ''}
        ${tienePaquete(p) ? `<p class="precio-alt">Paquete x${esc(p.paquete_tamano)}un.: ${fmt(p.precio_paquete)}</p>` : ''}
      </div>
    </a>`;
}

render();
