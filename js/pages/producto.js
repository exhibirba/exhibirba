import { montarLayout } from '../layout.js';
import { db } from '../db.js';
import { carrito } from '../cart.js';
import {
  $, $$, esc, fmt, safeUrl, conSaltos, ICONOS, toast,
  esVariantes, tienePaquete, precioUnidad, precioPaquete, precioCon, calcularItem, seleccionCompleta, faltantes,
} from '../util.js';

const cfg = await montarLayout('catalogo');
const main = $('#main');
const id = new URLSearchParams(location.search).get('id');
const p = id ? await db.obtenerProducto(id).catch(() => null) : null;

if (!p || !p.activo) {
  main.innerHTML = '<div class="vacio"><h2>Producto no encontrado</h2><p><a href="index.html">Volver al catálogo</a></p></div>';
  throw new Error('Producto no encontrado');
}
document.title = `${p.nombre} · ${cfg.nombre_tienda}`;

const imagenes = (p.imagenes || []).map(safeUrl).filter(Boolean);
const estado = {
  foto: 0,
  sel: {},
  paquetes: 0,
  unidades: esVariantes(p) ? 0 : 1,
};
// Si una opción tiene un solo valor, queda elegida automáticamente.
for (const op of p.opciones || []) if (op.valores?.length === 1) estado.sel[op.nombre] = op.valores[0].nombre;

main.innerHTML = `
  <nav class="migas"><a href="index.html">Catálogo</a> / ${esc(p.categoria || 'Productos')}</nav>
  <div class="ficha">
    <section class="galeria">
      <div class="galeria-principal">
        ${p.etiqueta ? `<span class="etiqueta-vertical">${esc(p.etiqueta)}</span>` : ''}
        ${imagenes.length ? `<img id="foto" src="${esc(imagenes[0])}" alt="${esc(p.nombre)}">` : '<div class="sin-foto">Sin foto</div>'}
        ${imagenes.length > 1 ? `
          <button class="flecha izq" id="ant" aria-label="Foto anterior">&#8249;</button>
          <button class="flecha der" id="sig" aria-label="Foto siguiente">&#8250;</button>` : ''}
      </div>
      ${imagenes.length > 1 ? `<div class="miniaturas">${imagenes.map((src, i) =>
        `<button class="mini ${i === 0 ? 'activa' : ''}" data-i="${i}"><img src="${esc(src)}" alt="Foto ${i + 1}" loading="lazy"></button>`).join('')}</div>` : ''}
    </section>

    <section class="info">
      <h1 class="ficha-titulo">${esc(p.nombre)}</h1>
      <p class="ficha-precio" id="precio"></p>
      <div class="ficha-precios-alt" id="precios-alt"></div>

      ${esVariantes(p) ? `<div class="selectores" id="selectores">${(p.opciones || []).map(op => `
        <div class="sel-fila" data-op="${esc(op.nombre)}">
          <div class="sel-label">${esc(op.nombre)}</div>
          <div class="sel-valores">${op.valores.map(v => `
            <button type="button" class="sel-valor" data-op="${esc(op.nombre)}" data-valor="${esc(v.nombre)}">${esc(v.nombre)}</button>`).join('')}
          </div>
        </div>`).join('')}</div>` : ''}

      <h3 class="cantidad-titulo">Cantidad</h3>
      <div class="cantidades">
        ${tienePaquete(p) ? contador('paquetes', `Paquete x${esc(p.paquete_tamano)}un.`) : ''}
        ${contador('unidades', 'Unidades')}
      </div>
      <div class="resumen-linea">
        <span id="cantidad-total">Cantidad: 0</span>
        <span id="total">Total: ${fmt(0)}</span>
      </div>
      <p class="aviso-sel" id="aviso-sel" hidden></p>
      <button class="btn btn-negro btn-bloque" id="agregar">AGREGAR AL CARRITO</button>

      <div class="acordeon">
        <details>
          <summary>${ICONOS.pago}<span>MEDIOS DE PAGO</span></summary>
          <div class="acordeon-cuerpo">${conSaltos(cfg.texto_medios_pago)}</div>
        </details>
        <details>
          <summary>${ICONOS.envio}<span>MEDIOS DE ENVÍO</span></summary>
          <div class="acordeon-cuerpo">${conSaltos(cfg.texto_medios_envio)}</div>
        </details>
        <details open>
          <summary>${ICONOS.desc}<span>DESCRIPCIÓN</span></summary>
          <div class="acordeon-cuerpo">${conSaltos(p.descripcion)}</div>
        </details>
      </div>
    </section>
  </div>`;

function contador(campo, label) {
  return `<div class="contador-fila">
    <div class="contador-label">${label}</div>
    <div class="contador">
      <button type="button" data-campo="${campo}" data-d="-1" aria-label="Restar">&minus;</button>
      <input type="number" min="0" inputmode="numeric" data-campo="${campo}" value="${estado[campo]}" aria-label="${label}">
      <button type="button" data-campo="${campo}" data-d="1" aria-label="Sumar">+</button>
    </div>
  </div>`;
}

// ----- Galería -----
function mostrarFoto(i) {
  if (!imagenes.length) return;
  estado.foto = (i + imagenes.length) % imagenes.length;
  $('#foto').src = imagenes[estado.foto];
  $$('.mini').forEach((m, j) => m.classList.toggle('activa', j === estado.foto));
}
$('#ant')?.addEventListener('click', () => mostrarFoto(estado.foto - 1));
$('#sig')?.addEventListener('click', () => mostrarFoto(estado.foto + 1));
$$('.mini').forEach(m => m.addEventListener('click', () => mostrarFoto(+m.dataset.i)));
let toqueX = null;
$('.galeria-principal').addEventListener('touchstart', e => { toqueX = e.touches[0].clientX; }, { passive: true });
$('.galeria-principal').addEventListener('touchend', e => {
  if (toqueX === null) return;
  const dx = e.changedTouches[0].clientX - toqueX;
  if (Math.abs(dx) > 40) mostrarFoto(estado.foto + (dx < 0 ? 1 : -1));
  toqueX = null;
});

// ----- Selectores -----
$('#selectores')?.addEventListener('click', e => {
  const b = e.target.closest('.sel-valor'); if (!b) return;
  estado.sel[b.dataset.op] = b.dataset.valor;
  actualizar();
});

// ----- Contadores -----
$('.cantidades').addEventListener('click', e => {
  const b = e.target.closest('button[data-d]'); if (!b) return;
  const c = b.dataset.campo;
  estado[c] = Math.max(0, estado[c] + Number(b.dataset.d));
  actualizar();
});
$('.cantidades').addEventListener('input', e => {
  const inp = e.target.closest('input[data-campo]'); if (!inp) return;
  estado[inp.dataset.campo] = Math.max(0, parseInt(inp.value) || 0);
  actualizar(false);
});

function actualizar(reescribirInputs = true) {
  $$('.sel-valor').forEach(b => b.classList.toggle('activo', estado.sel[b.dataset.op] === b.dataset.valor));
  if (reescribirInputs) $$('.cantidades input').forEach(i => { i.value = estado[i.dataset.campo]; });

  const completa = seleccionCompleta(p, estado.sel);
  const pu = precioUnidad(p, estado.sel);
  $('#precio').textContent = fmt(pu);
  const alt = [];
  if (Number(p.desc_efectivo)) alt.push(`${fmt(precioCon(p, 'efectivo', pu))} con Efectivo en el local`);
  if (Number(p.desc_transferencia)) alt.push(`${fmt(precioCon(p, 'transferencia', pu))} con Transferencia`);
  if (tienePaquete(p)) alt.push(`Paquete x${p.paquete_tamano}un.: ${fmt(precioPaquete(p, estado.sel))}`);
  $('#precios-alt').innerHTML = alt.map(t => `<p>${esc(t)}</p>`).join('');

  const r = calcularItem(p, estado.sel, estado.paquetes, estado.unidades);
  $('#cantidad-total').textContent = `Cantidad: ${r.cantidad_total}`;
  $('#total').textContent = `Total: ${completa ? fmt(r.subtotal_lista) : '—'}`;
  if (completa) { $('#aviso-sel').hidden = true; $$('.sel-fila').forEach(f => f.classList.remove('falta')); }
}

$('#agregar').addEventListener('click', () => {
  const falta = faltantes(p, estado.sel);
  if (falta.length) {
    $('#aviso-sel').textContent = `Elegí ${falta.join(', ')} antes de agregar al carrito.`;
    $('#aviso-sel').hidden = false;
    $$('.sel-fila').forEach(f => f.classList.toggle('falta', falta.includes(f.dataset.op)));
    return;
  }
  const r = calcularItem(p, estado.sel, estado.paquetes, estado.unidades);
  if (!r.cantidad_total) {
    $('#aviso-sel').textContent = 'Indicá la cantidad que querés comprar.';
    $('#aviso-sel').hidden = false;
    return;
  }
  const seleccion = esVariantes(p) ? Object.fromEntries(p.opciones.map(o => [o.nombre, estado.sel[o.nombre]])) : {};
  carrito.agregar({ producto_id: p.id, seleccion, paquetes: r.paquetes, unidades: r.unidades });
  toast(`Agregado al carrito. <a href="carrito.html">Ver carrito e iniciar compra →</a>`);
  estado.paquetes = 0;
  estado.unidades = esVariantes(p) ? 0 : 1;
  actualizar();
});

actualizar();
