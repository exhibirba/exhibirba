// Utilidades compartidas: formato, cálculo de precios, estados y mensajes.

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const fmtARS = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 });
export const fmt = n => fmtARS.format(Number(n) || 0);
export const fmtFecha = d => d ? new Date(d).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const safeUrl = u => /^(https?:\/\/|data:image\/)/i.test(String(u || '')) ? String(u) : '';
export const redondear = n => Math.round((Number(n) || 0) * 100) / 100;
export const soloDigitos = s => String(s || '').replace(/\D/g, '');
export const conSaltos = s => esc(s).replace(/\n/g, '<br>');

export const validarGmail = s => /^[a-z0-9._%+-]+@gmail\.com$/i.test(String(s || '').trim());
export const validarWhatsapp = s => { const d = soloDigitos(s); return d.length >= 8 && d.length <= 15; };

// Número listo para wa.me (formato internacional, Argentina por defecto).
export function numeroWa(s) {
  let d = soloDigitos(s);
  if (!d) return '';
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = '549' + d;          // ej: 11 2345 6789 → 5491123456789
  return d;
}

// ---------- Precios ----------
export const FORMAS_PAGO = {
  efectivo: { label: 'Efectivo en el local', campo: 'desc_efectivo' },
  transferencia: { label: 'Transferencia bancaria', campo: 'desc_transferencia' },
  lista: { label: 'Otros medios (precio de lista)', campo: null },
};

export function factorPago(p, forma) {
  const campo = FORMAS_PAGO[forma]?.campo;
  return campo ? 1 - (Number(p[campo]) || 0) / 100 : 1;
}
export const precioCon = (p, forma, monto) => redondear(monto * factorPago(p, forma));

export const esVariantes = p => p.tipo_ficha === 'variantes';
export const tienePaquete = p => esVariantes(p) && Number(p.paquete_tamano) > 0;

export function extras(p, sel) {
  if (!esVariantes(p)) return 0;
  let e = 0;
  for (const op of p.opciones || []) {
    const v = (op.valores || []).find(v => v.nombre === sel?.[op.nombre]);
    if (v) e += Number(v.extra) || 0;
  }
  return e;
}
export const seleccionCompleta = (p, sel) =>
  !esVariantes(p) || (p.opciones || []).every(op => (op.valores || []).some(v => v.nombre === sel?.[op.nombre]));
export const faltantes = (p, sel) =>
  esVariantes(p) ? (p.opciones || []).filter(op => !(op.valores || []).some(v => v.nombre === sel?.[op.nombre])).map(op => op.nombre) : [];

export const precioUnidad = (p, sel) => redondear((Number(p.precio) || 0) + extras(p, sel));
export const precioPaquete = (p, sel) =>
  tienePaquete(p) ? redondear((Number(p.precio_paquete) || 0) + extras(p, sel) * Number(p.paquete_tamano)) : 0;

export function calcularItem(p, sel, paquetes, unidades, forma = 'lista') {
  const paq = tienePaquete(p) ? Math.max(0, parseInt(paquetes) || 0) : 0;
  const uni = Math.max(0, parseInt(unidades) || 0);
  const pu = precioUnidad(p, sel);
  const pp = precioPaquete(p, sel);
  const subtotal_lista = redondear(paq * pp + uni * pu);
  return {
    paquetes: paq,
    unidades: uni,
    paquete_tamano: Number(p.paquete_tamano) || 0,
    cantidad_total: paq * (Number(p.paquete_tamano) || 0) + uni,
    precio_unitario: pu,
    precio_paquete: pp,
    subtotal_lista,
    subtotal: precioCon(p, forma, subtotal_lista),
  };
}

// ---------- Inventario privado (stock y costos) ----------
// Todas las combinaciones de opciones de un producto; un producto simple tiene una sola, vacía.
export const combinaciones = p => !esVariantes(p) ? [{}]
  : (p.opciones || []).reduce((acc, op) => acc.flatMap(s => (op.valores || []).map(v => ({ ...s, [op.nombre]: v.nombre }))), [{}]);
// La base no conserva el orden de las opciones, por eso se comparan ordenadas.
const claveSel = sel => JSON.stringify(Object.entries(sel || {}).sort(([a], [b]) => (a < b ? -1 : 1)));
export const mismaFila = (f, producto_id, sel) => f.producto_id === producto_id && claveSel(f.seleccion) === claveSel(sel);
export const buscarInventario = (inventario, producto_id, sel) => inventario.find(f => mismaFila(f, producto_id, sel));

// Usa los costos guardados al confirmar el pago; si no hay, los actuales.
export function gananciaPedido(ped, inventario) {
  let costo = 0;
  const sinCosto = [];
  ped.items.forEach((it, i) => {
    const c = ped.costos?.[i] ?? buscarInventario(inventario, it.producto_id, it.seleccion)?.costo;
    if (c === null || c === undefined) sinCosto.push(it.nombre);
    else costo += Number(c) * it.cantidad_total;
  });
  return { costo: redondear(costo), ganancia: redondear(ped.total - costo), sinCosto };
}

// ---------- Entrega ----------
export const ENTREGAS = { retiro: 'Retira en tienda', envio: 'Envío a coordinar' };
export const domicilioTexto = entrega => `(${ENTREGAS[entrega] || 'Entrega a coordinar'})`;

// ---------- Estados del pedido ----------
export const ETAPAS = [
  ['realizado', 'Pedido realizado'],
  ['preparando', 'Preparando'],
  ['paqueteria', 'En paquetería'],
  ['enviado', 'Enviado'],
  ['entregado', 'Te llegó'],
];
export const ESTADO_LABEL = {
  pendiente: 'Esperando confirmación de pago',
  cancelado: 'Cancelado',
  ...Object.fromEntries(ETAPAS),
};

// ---------- Mensajes ----------
export const urlSeguimiento = codigo =>
  new URL(`seguimiento.html?codigo=${encodeURIComponent(codigo)}`, location.href).href;

// El id del pedido es imposible de adivinar: solo abre el comprobante quien recibe el enlace.
export const urlComprobante = id => new URL(`comprobante.html?id=${encodeURIComponent(id)}`, location.href).href;

// Fecha en que se confirmó el pago.
export const fechaComprobante = ped =>
  new Date((ped.historial || []).find(h => h.estado === 'realizado')?.fecha || ped.creado)
    .toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export function cantidadTexto(it) {
  const partes = [];
  if (it.paquetes) partes.push(`${it.paquetes} paquete${it.paquetes > 1 ? 's' : ''} x${it.paquete_tamano}un.`);
  if (it.unidades) partes.push(`${it.unidades} unidad${it.unidades > 1 ? 'es' : ''}`);
  return partes.join(' + ');
}

export function detalleItems(items) {
  return items.map((it, i) => {
    const lineas = [`${i + 1}) *${it.nombre}*`];
    for (const [k, v] of Object.entries(it.seleccion || {})) lineas.push(`   • ${k}: ${v}`);
    lineas.push(`   • Cantidad: ${cantidadTexto(it)} = ${it.cantidad_total} un.`);
    lineas.push(`   • Subtotal: ${fmt(it.subtotal)}`);
    return lineas.join('\n');
  }).join('\n\n');
}

export function mensajePedidoVendedor(ped) {
  return [
    '¡Hola! Quiero hacer este pedido 🛒',
    `*Código de pedido: ${ped.codigo}*`,
    '',
    detalleItems(ped.items),
    '',
    `*Forma de pago:* ${FORMAS_PAGO[ped.forma_pago]?.label || ped.forma_pago}`,
    ped.entrega ? `*Entrega:* ${ENTREGAS[ped.entrega]}` : null,
    `*TOTAL: ${fmt(ped.total)}*`,
    '',
    '*Mis datos*',
    ped.cliente_nombre ? `Nombre: ${ped.cliente_nombre}` : null,
    `Gmail: ${ped.cliente_email}`,
    `WhatsApp: ${ped.cliente_whatsapp}`,
    '',
    `Seguimiento: ${urlSeguimiento(ped.codigo)}`,
  ].filter(l => l !== null).join('\n');
}

export function mensajeCliente(ped, tienda) {
  const aviso = ped.aviso_activo && ped.aviso_texto ? `\n${ped.aviso_texto}\n` : '';
  return [
    `¡Hola${ped.cliente_nombre ? ' ' + ped.cliente_nombre : ''}! Gracias por tu compra en ${tienda}.`,
    '',
    `Código de pedido: ${ped.codigo}`,
    `Estado actual: ${ESTADO_LABEL[ped.estado] || ped.estado}`,
    aviso,
    'Seguí tu pedido acá (ingresá tu código y tu Gmail o WhatsApp):',
    urlSeguimiento(ped.codigo),
    '',
    'Resumen:',
    detalleItems(ped.items).replace(/\*/g, ''),
    '',
    `Total: ${fmt(ped.total)}`,
    '',
    `Saludos,\n${tienda}`,
  ].join('\n');
}

export function mensajeComprobante(ped, tienda) {
  return [
    `*COMPROBANTE DE COMPRA* · ${tienda}`,
    '',
    `Pedido: ${ped.codigo}`,
    `Nombre: +${numeroWa(ped.cliente_whatsapp)}`,
    `Fecha: ${fechaComprobante(ped)}`,
    `Domicilio: ${domicilioTexto(ped.entrega)}`,
    '',
    detalleItems(ped.items),
    '',
    `Forma de pago: ${FORMAS_PAGO[ped.forma_pago]?.label || ped.forma_pago}`,
    `*TOTAL PAGADO: ${fmt(ped.total)}*`,
    '',
    'Ver o guardar en PDF:',
    urlComprobante(ped.id),
    '',
    '_Documento no válido como factura._',
  ].join('\n');
}

export const waLink = (numero, texto) => `https://wa.me/${numeroWa(numero)}?text=${encodeURIComponent(texto)}`;
export const gmailLink = (para, asunto, cuerpo) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(para)}&su=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;

// ---------- UI ----------
export function toast(msg, tipo = 'ok') {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.append(box); }
  const t = document.createElement('div');
  t.className = `toast toast-${tipo}`;
  t.innerHTML = msg;
  box.append(t);
  setTimeout(() => t.classList.add('fuera'), 3500);
  setTimeout(() => t.remove(), 4000);
}

export const ICONOS = {
  pago: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19"/></svg>',
  envio: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 6h11v10H2zM13 9h4l4 4v3h-8z"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>',
  desc: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 2.5h9l4 4v15H6z"/><path d="M9 11h7M9 14.5h7M9 18h4"/></svg>',
  wa: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>',
};
