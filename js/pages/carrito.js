import { montarLayout } from '../layout.js';
import { db } from '../db.js';
import { carrito } from '../cart.js';
import {
  $, esc, fmt, safeUrl, toast, FORMAS_PAGO, calcularItem, seleccionCompleta, tienePaquete,
  validarGmail, validarWhatsapp, numeroWa, waLink, mensajePedidoVendedor, urlSeguimiento, ENTREGAS,
} from '../util.js';

const cfg = await montarLayout('carrito');
const cont = $('#contenido');
const productos = new Map((await db.listarProductos()).map(p => [p.id, p]));
let forma = 'efectivo';
let datos = { nombre: '', email: '', whatsapp: '', entrega: '' };

function lineas() {
  return carrito.items().map((it, i) => {
    const p = productos.get(it.producto_id);
    const ok = p && seleccionCompleta(p, it.seleccion);
    return { i, it, p, ok, calc: ok ? calcularItem(p, it.seleccion, it.paquetes, it.unidades, forma) : null };
  });
}

function render() {
  const ls = lineas();
  if (!ls.length) {
    cont.innerHTML = '<div class="vacio"><p>Tu carrito está vacío.</p><a class="btn btn-negro" href="index.html">Ver catálogo</a></div>';
    return;
  }
  const validas = ls.filter(l => l.ok && l.calc.cantidad_total > 0);
  const totales = Object.fromEntries(Object.keys(FORMAS_PAGO).map(f =>
    [f, validas.reduce((s, l) => s + calcularItem(l.p, l.it.seleccion, l.it.paquetes, l.it.unidades, f).subtotal, 0)]));

  cont.innerHTML = `
    <div class="carrito">
      <section class="carrito-items">
        ${ls.map(l => l.ok ? itemHtml(l) : `
          <div class="item item-error">
            <div><strong>Producto no disponible</strong><p>Este producto cambió o ya no está a la venta.</p></div>
            <button class="btn-link" data-quitar="${l.i}">Quitar</button>
          </div>`).join('')}
      </section>

      <aside class="carrito-resumen">
        <h2>Resumen del pedido</h2>
        <fieldset class="formas-pago">
          <legend>Forma de pago</legend>
          ${Object.entries(FORMAS_PAGO).map(([k, f]) => `
            <label class="forma ${forma === k ? 'activo' : ''}">
              <input type="radio" name="forma" value="${k}" ${forma === k ? 'checked' : ''}>
              <span>${esc(f.label)}</span><strong>${fmt(totales[k])}</strong>
            </label>`).join('')}
        </fieldset>
        <div class="total-final"><span>Total</span><strong>${fmt(totales[forma])}</strong></div>

        <form id="form-compra" novalidate>
          <h3>Tus datos</h3>
          <p class="ayuda">Los necesitamos para enviarte el código de tu pedido y avisarte cómo avanza.</p>
          <label>Nombre y apellido <span class="opcional">(opcional)</span>
            <input name="nombre" autocomplete="name" maxlength="120" value="${esc(datos.nombre)}">
          </label>
          <label>Gmail <span class="obligatorio">*</span>
            <input name="email" type="email" autocomplete="email" placeholder="tunombre@gmail.com" required value="${esc(datos.email)}">
          </label>
          <label>WhatsApp <span class="obligatorio">*</span>
            <input name="whatsapp" type="tel" autocomplete="tel" placeholder="Ej: 11 2345 6789" required value="${esc(datos.whatsapp)}">
          </label>
          <fieldset class="entrega">
            <legend>¿Cómo lo recibís? <span class="obligatorio">*</span></legend>
            ${Object.entries(ENTREGAS).map(([k, l]) => `
              <label class="forma"><input type="radio" name="entrega" value="${k}" ${datos.entrega === k ? 'checked' : ''}> <span>${esc(l)}</span></label>`).join('')}
          </fieldset>
          <p class="error" id="error-form" hidden></p>
          <button class="btn btn-whatsapp btn-bloque" type="submit" ${validas.length ? '' : 'disabled'}>Confirmar pedido y enviar por WhatsApp</button>
          <p class="ayuda">Al confirmar se genera tu código de pedido y se abre WhatsApp con el detalle para coordinar el pago.</p>
        </form>
      </aside>
    </div>`;
}

function itemHtml({ i, it, p, calc }) {
  const img = safeUrl(p.imagenes?.[0]);
  return `
    <div class="item">
      <a href="producto.html?id=${encodeURIComponent(p.id)}" class="item-img">${img ? `<img src="${esc(img)}" alt="">` : ''}</a>
      <div class="item-info">
        <a href="producto.html?id=${encodeURIComponent(p.id)}" class="item-nombre">${esc(p.nombre)}</a>
        ${Object.entries(it.seleccion || {}).map(([k, v]) => `<p class="item-sel"><span>${esc(k)}:</span> ${esc(v)}</p>`).join('')}
        <div class="item-cant">
          ${tienePaquete(p) ? `<label>Paquetes x${esc(p.paquete_tamano)}un. <input type="number" min="0" value="${it.paquetes}" data-i="${i}" data-campo="paquetes"></label>` : ''}
          <label>Unidades <input type="number" min="0" value="${it.unidades}" data-i="${i}" data-campo="unidades"></label>
        </div>
        <p class="item-total-cant">Cantidad total: ${calc.cantidad_total} un.</p>
      </div>
      <div class="item-derecha">
        <strong>${fmt(calc.subtotal)}</strong>
        <button class="btn-link" data-quitar="${i}">Quitar</button>
      </div>
    </div>`;
}

function guardarDatosForm() {
  const f = $('#form-compra');
  if (f) datos = { nombre: f.nombre.value, email: f.email.value, whatsapp: f.whatsapp.value, entrega: f.entrega.value };
}

cont.addEventListener('click', e => {
  const q = e.target.closest('[data-quitar]');
  if (q) { guardarDatosForm(); carrito.quitar(+q.dataset.quitar); render(); }
});
cont.addEventListener('change', e => {
  if (e.target.name === 'forma') { guardarDatosForm(); forma = e.target.value; render(); return; }
  const inp = e.target.closest('input[data-campo]');
  if (inp) {
    guardarDatosForm();
    carrito.actualizar(+inp.dataset.i, { [inp.dataset.campo]: Math.max(0, parseInt(inp.value) || 0) });
    render();
  }
});

cont.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target;
  const err = $('#error-form');
  const cliente = { nombre: f.nombre.value.trim(), email: f.email.value.trim(), whatsapp: f.whatsapp.value.trim(), entrega: f.entrega.value };
  const problemas = [];
  if (!validarGmail(cliente.email)) problemas.push('Ingresá un Gmail válido (terminado en @gmail.com).');
  if (!validarWhatsapp(cliente.whatsapp)) problemas.push('Ingresá tu número de WhatsApp con código de área.');
  if (!cliente.entrega) problemas.push('Elegí si lo retirás en la tienda o si hay que enviarlo.');
  const items = lineas().filter(l => l.ok && l.calc.cantidad_total > 0)
    .map(l => ({ producto_id: l.p.id, seleccion: l.it.seleccion, paquetes: l.calc.paquetes, unidades: l.calc.unidades }));
  if (!items.length) problemas.push('Agregá al menos un producto con cantidad.');
  if (problemas.length) { err.innerHTML = problemas.map(esc).join('<br>'); err.hidden = false; return; }

  const btn = f.querySelector('button[type=submit]');
  btn.disabled = true; btn.textContent = 'Generando pedido…';
  try {
    const pedido = await db.crearPedido(items, cliente, forma);
    carrito.vaciar();
    exito(pedido);
  } catch (ex) {
    err.textContent = ex.message; err.hidden = false;
    btn.disabled = false; btn.textContent = 'Confirmar pedido y enviar por WhatsApp';
  }
});

function exito(pedido) {
  const url = waLink(cfg.whatsapp_vendedor, mensajePedidoVendedor(pedido));
  const sinNumero = !numeroWa(cfg.whatsapp_vendedor);
  cont.innerHTML = `
    <div class="exito">
      <h2>¡Pedido generado!</h2>
      <p>Tu código de pedido es</p>
      <p class="codigo-grande" id="codigo">${esc(pedido.codigo)}</p>
      <button class="btn btn-borde" id="copiar">Copiar código</button>
      <p>Total: <strong>${fmt(pedido.total)}</strong> · ${esc(FORMAS_PAGO[pedido.forma_pago]?.label || '')}</p>
      <ol class="pasos">
        <li>Enviá el mensaje de WhatsApp con el detalle del pedido.</li>
        <li>Te pasamos los datos para pagar y nos mandás la captura del comprobante.</li>
        <li>Cuando confirmemos el pago, vas a poder seguir tu pedido con este código.</li>
      </ol>
      ${sinNumero ? '<p class="aviso">La tienda todavía no cargó su número de WhatsApp: elegí el contacto de la tienda al abrir WhatsApp.</p>' : ''}
      <a class="btn btn-whatsapp btn-bloque" href="${esc(url)}" target="_blank" rel="noopener">Abrir WhatsApp y enviar pedido</a>
      <a class="btn btn-borde btn-bloque" href="${esc(urlSeguimiento(pedido.codigo))}">Ver estado de mi pedido</a>
    </div>`;
  $('#copiar').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(pedido.codigo); toast('Código copiado'); } catch { toast('No se pudo copiar', 'error'); }
  });
  window.open(url, '_blank', 'noopener');
}

render();
