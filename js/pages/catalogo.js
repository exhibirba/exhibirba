import { montarLayout } from '../layout.js';
import { db } from '../db.js';
import { $, $$, esc, fmt, safeUrl, precioCon, esVariantes, tienePaquete, numeroWa } from '../util.js';

const cfg = await montarLayout('catalogo');
// Textos de la portada, editables en Configuración. Los vacíos no se muestran.
$$('[data-texto]').forEach(el => {
  el.textContent = cfg[el.dataset.texto] || '';
  (el.closest('li') || el).hidden = !el.textContent.trim();
});
// Sin número cargado en Configuración, el botón de WhatsApp queda oculto.
const whatsapp = numeroWa(cfg.whatsapp_vendedor);
if (whatsapp) $('#hero-wa').href = `https://wa.me/${whatsapp}`;
else $('#hero-wa').hidden = true;
// Las fotos de la portada se deslizan solas hacia la derecha.
setInterval(() => {
  const listas = $$('.hero-fotos .foto').filter(f => [...f.children].every(i => i.complete && i.naturalWidth)); // saltea las que no cargaron
  const actual = $('.hero-fotos .activa');
  const siguiente = listas[(listas.indexOf(actual) + 1) % listas.length];
  if (!siguiente || siguiente === actual) return;
  $('.hero-fotos .sale')?.classList.remove('sale');
  actual.classList.replace('activa', 'sale');
  siguiente.classList.add('activa');
}, (Number($('.hero-fotos').dataset.segundos) || 4) * 1000);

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

// Sin tildes ni mayúsculas, para que "maniquí" encuentre "Maniquies".
const simple = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function render() {
  const q = simple($('#buscar').value.trim()).replace(/(?<=.{4})e?s$/, ''); // "percheros" también encuentra "perchero"
  const lista = productos.filter(p =>
    (!categoria || p.categoria === categoria) &&
    (!q || simple(`${p.nombre} ${p.categoria} ${p.descripcion}`).includes(q)));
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

// El menú llega con la búsqueda hecha: index.html?buscar=Percheros#grilla
$('#buscar').value = new URLSearchParams(location.search).get('buscar') || '';
render();
if (location.hash === '#grilla') $('#grilla').scrollIntoView();
