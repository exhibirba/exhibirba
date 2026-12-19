import { montarLayout } from '../layout.js';
import { db } from '../db.js';
import { $, esc, fmt, FORMAS_PAGO, domicilioTexto, fechaComprobante, numeroWa, cantidadTexto } from '../util.js';

const cfg = await montarLayout('comprobante');
const main = $('#main');
const id = new URLSearchParams(location.search).get('id') || '';

try {
  const p = id ? await db.verComprobante(id) : null;
  if (p) mostrar(p);
  else main.innerHTML = '<div class="vacio"><p>Este comprobante no está disponible. Revisá que el enlace esté completo o escribinos por WhatsApp.</p></div>';
} catch (ex) {
  console.error(ex);
  main.innerHTML = '<div class="vacio"><p>No pudimos abrir el comprobante. Probá de nuevo en unos minutos.</p></div>';
}

function mostrar(p) {
  document.title = `Comprobante ${p.codigo} · ${cfg.nombre_tienda}`; // también es el nombre del PDF
  main.innerHTML = `
    <article class="comprobante">
      <header>
        <div><strong class="comp-tienda">${esc(cfg.nombre_tienda)}</strong><h1>Comprobante de compra</h1></div>
        <div class="comp-codigo"><small>Pedido</small><strong>${esc(p.codigo)}</strong></div>
      </header>
      <dl>
        <div><dt>Nombre</dt><dd>+${esc(numeroWa(p.cliente_whatsapp))}</dd></div>
        <div><dt>Fecha</dt><dd>${esc(fechaComprobante(p))}</dd></div>
        <div><dt>Domicilio</dt><dd>${esc(domicilioTexto(p.entrega))}</dd></div>
        <div><dt>Forma de pago</dt><dd>${esc(FORMAS_PAGO[p.forma_pago]?.label || p.forma_pago)}</dd></div>
      </dl>
      <table>
        <thead><tr><th>Producto</th><th>Cantidad</th><th>Importe</th></tr></thead>
        <tbody>${p.items.map(it => `
          <tr>
            <td><strong>${esc(it.nombre)}</strong>${Object.entries(it.seleccion || {}).map(([k, v]) => `<br><small>${esc(k)}: ${esc(v)}</small>`).join('')}</td>
            <td>${esc(it.cantidad_total)} un.${it.paquetes ? `<br><small>${esc(cantidadTexto(it))}</small>` : ''}</td>
            <td>${fmt(it.subtotal)}</td>
          </tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="2">Total pagado</td><td>${fmt(p.total)}</td></tr></tfoot>
      </table>
      <p class="comp-legal">Documento no válido como factura.</p>
    </article>
    <button class="btn btn-negro btn-bloque no-imprimir" id="imprimir">Guardar en PDF o imprimir</button>`;
  $('#imprimir').addEventListener('click', () => window.print());
}
