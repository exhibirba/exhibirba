import { montarLayout } from '../layout.js';
import { db } from '../db.js';
import { $, esc, fmt, fmtFecha, ETAPAS, ESTADO_LABEL, FORMAS_PAGO } from '../util.js';

await montarLayout('seguimiento');
const form = $('#form-seguir');
const err = $('#error');
const res = $('#resultado');

const params = new URLSearchParams(location.search);
if (params.get('codigo')) form.codigo.value = params.get('codigo').toUpperCase();
(params.get('codigo') ? form.email : form.codigo).focus();

form.addEventListener('submit', async e => {
  e.preventDefault();
  err.hidden = true;
  const datos = { codigo: form.codigo.value.trim().toUpperCase(), email: form.email.value.trim(), whatsapp: form.whatsapp.value.trim() };
  if (!datos.codigo && !(datos.email && datos.whatsapp)) {
    err.textContent = 'Ingresá tu código de pedido, o tu Gmail y tu WhatsApp.'; err.hidden = false; return;
  }
  if (datos.codigo && !datos.email && !datos.whatsapp) {
    err.textContent = 'Junto con el código, ingresá tu Gmail o tu WhatsApp.'; err.hidden = false; return;
  }
  res.innerHTML = '<p class="cargando">Buscando…</p>';
  try {
    const pedidos = await db.seguirPedido(datos);
    res.innerHTML = pedidos.length ? pedidos.map(tarjeta).join('')
      : '<div class="vacio"><p>No encontramos pedidos con esos datos. Revisá el código y que el Gmail o WhatsApp sean los mismos que usaste al comprar.</p></div>';
  } catch (ex) {
    res.innerHTML = '';
    err.textContent = ex.message; err.hidden = false;
  }
});

function tarjeta(p) {
  const fechas = {};
  for (const h of p.historial || []) fechas[h.estado] = h.fecha;
  const idx = ETAPAS.findIndex(([k]) => k === p.estado);
  let estadoHtml;
  if (p.estado === 'cancelado') {
    estadoHtml = '<p class="estado-cancelado">Este pedido fue cancelado. Si tenés dudas, escribinos por WhatsApp.</p>';
  } else if (p.estado === 'pendiente') {
    estadoHtml = `<div class="estado-pendiente">
        <strong>Recibimos tu pedido.</strong>
        <p>Estamos esperando o verificando tu comprobante de pago por WhatsApp. Cuando lo confirmemos, vas a ver acá cómo avanza tu pedido.</p>
      </div>`;
  } else {
    estadoHtml = `<ol class="linea-tiempo">${ETAPAS.map(([k, label], i) => `
      <li class="${i < idx ? 'hecho' : i === idx ? 'actual' : ''}">
        <span class="punto">${i <= idx ? '✓' : i + 1}</span>
        <div><strong>${esc(label)}</strong>${fechas[k] && i <= idx ? `<small>${esc(fmtFecha(fechas[k]))}</small>` : ''}</div>
      </li>`).join('')}</ol>`;
  }
  return `
    <article class="pedido-seguimiento">
      <header>
        <div><small>Pedido</small><h2>${esc(p.codigo)}</h2></div>
        <span class="estado-badge estado-${esc(p.estado)}">${esc(ESTADO_LABEL[p.estado] || p.estado)}</span>
      </header>
      <p class="ayuda">Realizado el ${esc(fmtFecha(p.creado))}</p>
      ${p.aviso_activo && p.aviso_texto ? `<div class="aviso-stock">${esc(p.aviso_texto)}</div>` : ''}
      ${estadoHtml}
      <details class="detalle-items">
        <summary>Ver detalle (${p.items.length} producto${p.items.length > 1 ? 's' : ''})</summary>
        <ul>${p.items.map(it => `<li>
          <strong>${esc(it.nombre)}</strong>
          ${Object.entries(it.seleccion || {}).map(([k, v]) => ` · ${esc(k)}: ${esc(v)}`).join('')}
          <br><small>${it.paquetes ? `${it.paquetes} paq. x${it.paquete_tamano} + ` : ''}${it.unidades} un. = ${it.cantidad_total} un. · ${fmt(it.subtotal)}</small>
        </li>`).join('')}</ul>
        <p><strong>Total: ${fmt(p.total)}</strong> · ${esc(FORMAS_PAGO[p.forma_pago]?.label || '')}</p>
      </details>
    </article>`;
}
