import { montarLayout } from '../layout.js';
import { db, MODO, DEMO_PASSWORD } from '../db.js';
import { CONFIG_DEFECTO } from '../seed.js';
import {
  $, $$, esc, fmt, fmtFecha, safeUrl, toast, redondear,
  ETAPAS, ESTADO_LABEL, FORMAS_PAGO, detalleItems,
  mensajeCliente, gmailLink, waLink, numeroWa,
  buscarInventario, gananciaPedido, ENTREGAS, mensajeComprobante, urlComprobante,
} from '../util.js';
import { vistaStock, vistaGanancias } from './admin-inventario.js';

let cfg = await montarLayout('admin');
const main = $('#main');
let pestaña = sessionStorage.getItem('exb_admin_tab') || 'pedidos';

// =====================================================================
//  Login
// =====================================================================
function login() {
  main.innerHTML = `
    <div class="login">
      <h1>Administración</h1>
      <form id="form-login" class="tarjeta-form">
        <label>Correo <input name="email" type="email" autocomplete="username" required></label>
        <label>Contraseña <input name="password" type="password" autocomplete="current-password" required></label>
        <p class="error" id="error" hidden></p>
        <button class="btn btn-negro btn-bloque">Ingresar</button>
        ${MODO === 'demo' ? `<p class="ayuda">Modo demo: usá cualquier correo y la contraseña <code>${DEMO_PASSWORD}</code>.</p>` : ''}
      </form>
    </div>`;
  $('#form-login').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button');
    btn.disabled = true;
    try { await db.iniciarSesion(f.email.value.trim(), f.password.value); panel(); }
    catch (ex) { $('#error').textContent = ex.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos.' : ex.message; $('#error').hidden = false; }
    finally { btn.disabled = false; }
  });
}

// =====================================================================
//  Panel
// =====================================================================
function panel() {
  main.innerHTML = `
    <div class="admin-top">
      <h1>Panel de administración</h1>
      <button class="btn btn-borde" id="salir">Cerrar sesión</button>
    </div>
    <nav class="tabs">
      <button data-tab="pedidos">Pedidos</button>
      <button data-tab="productos">Productos</button>
      <button data-tab="stock">Stock</button>
      <button data-tab="ganancias">Ganancias</button>
      <button data-tab="config">Configuración</button>
    </nav>
    <section id="vista"></section>`;
  $('#salir').addEventListener('click', async () => { await db.cerrarSesion(); location.reload(); });
  $('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) irA(b.dataset.tab); });
  irA(pestaña);
}

function irA(tab) {
  pestaña = tab;
  sessionStorage.setItem('exb_admin_tab', tab);
  $$('.tabs button').forEach(b => b.classList.toggle('activo', b.dataset.tab === tab));
  ({ pedidos: vistaPedidos, productos: vistaProductos, stock: () => vistaStock(vista()), ganancias: () => vistaGanancias(vista()), config: vistaConfig })[tab]();
}

const vista = () => $('#vista');
const error = ex => { console.error(ex); toast(esc(ex.message || String(ex)), 'error'); };

// =====================================================================
//  Pedidos
// =====================================================================
let pedidos = [];
let inventario = [];
let abierto = null;
let filtro = { estado: 'activos', q: '' };

async function vistaPedidos() {
  vista().innerHTML = '<p class="cargando">Cargando pedidos…</p>';
  try { pedidos = await db.listarPedidos(); } catch (ex) { error(ex); vista().innerHTML = ''; return; }
  // Si la base todavía no tiene el inventario, los pedidos funcionan igual.
  inventario = await db.listarInventario().catch(() => []);
  renderPedidos();
}

function renderPedidos() {
  const cuenta = k => pedidos.filter(p => p.estado === k).length;
  const q = filtro.q.toLowerCase();
  const lista = pedidos.filter(p => {
    if (filtro.estado === 'activos' && ['entregado', 'cancelado'].includes(p.estado)) return false;
    if (!['activos', 'todos'].includes(filtro.estado) && p.estado !== filtro.estado) return false;
    return !q || `${p.codigo} ${p.cliente_nombre} ${p.cliente_email} ${p.cliente_whatsapp}`.toLowerCase().includes(q);
  });
  vista().innerHTML = `
    <div class="admin-barra">
      <select id="f-estado">
        <option value="activos">En curso (sin entregados ni cancelados)</option>
        <option value="todos">Todos</option>
        <option value="pendiente">Esperando pago (${cuenta('pendiente')})</option>
        ${ETAPAS.map(([k, l]) => `<option value="${k}">${esc(l)} (${cuenta(k)})</option>`).join('')}
        <option value="cancelado">Cancelados (${cuenta('cancelado')})</option>
      </select>
      <input type="search" id="f-q" placeholder="Buscar por código, Gmail, WhatsApp o nombre" value="${esc(filtro.q)}">
      <button class="btn btn-borde" id="recargar">Actualizar</button>
    </div>
    ${cuenta('pendiente') ? `<p class="alerta-pendientes">Tenés ${cuenta('pendiente')} pedido(s) esperando confirmación de pago.</p>` : ''}
    <div class="lista-pedidos">
      ${lista.length ? lista.map(filaPedido).join('') : '<p class="vacio">No hay pedidos para mostrar.</p>'}
    </div>`;
  $('#f-estado').value = filtro.estado;
  $('#f-estado').addEventListener('change', e => { filtro.estado = e.target.value; renderPedidos(); });
  $('#f-q').addEventListener('input', e => {
    filtro.q = e.target.value;
    const pos = e.target.selectionStart;
    renderPedidos();
    const nuevo = $('#f-q'); nuevo.focus(); nuevo.setSelectionRange(pos, pos);
  });
  $('#recargar').addEventListener('click', vistaPedidos);
  vista().querySelector('.lista-pedidos').addEventListener('click', accionPedido);
  vista().querySelector('.lista-pedidos').addEventListener('change', cambiarEntrega);
}

function filaPedido(p) {
  const abiertoAhora = abierto === p.id;
  return `
    <article class="pedido ${abiertoAhora ? 'abierto' : ''}" data-id="${esc(p.id)}">
      <button class="pedido-resumen" data-accion="toggle">
        <span class="pedido-codigo">${esc(p.codigo)}</span>
        <span class="pedido-fecha">${esc(fmtFecha(p.creado))}</span>
        <span class="pedido-cliente">${esc(p.cliente_nombre || p.cliente_email)}</span>
        <span class="pedido-total">${fmt(p.total)}</span>
        <span class="estado-badge estado-${esc(p.estado)}">${esc(ESTADO_LABEL[p.estado] || p.estado)}</span>
      </button>
      ${abiertoAhora ? detallePedido(p) : ''}
    </article>`;
}

function detallePedido(p) {
  const idx = ETAPAS.findIndex(([k]) => k === p.estado);
  const siguiente = idx >= 0 && idx < ETAPAS.length - 1 ? ETAPAS[idx + 1] : null;
  const asunto = `Tu pedido ${p.codigo} – ${cfg.nombre_tienda}`;
  const cuerpo = mensajeCliente(p, cfg.nombre_tienda);
  return `
    <div class="pedido-detalle">
      <div class="pd-grid">
        <div>
          <h4>Cliente</h4>
          <p>${p.cliente_nombre ? esc(p.cliente_nombre) + '<br>' : ''}
             Gmail: <a href="mailto:${esc(p.cliente_email)}">${esc(p.cliente_email)}</a><br>
             WhatsApp: ${esc(p.cliente_whatsapp)}</p>
          <h4>Pago</h4>
          <p>${esc(FORMAS_PAGO[p.forma_pago]?.label || p.forma_pago)} · <strong>${fmt(p.total)}</strong>
             ${p.total_lista !== p.total ? `<br><small>Precio de lista: ${fmt(p.total_lista)}</small>` : ''}</p>
          ${p.entrega === undefined ? '' : `
          <h4>Entrega</h4>
          <select data-entrega aria-label="Entrega">
            ${p.entrega ? '' : '<option value="">Elegí cómo se entrega</option>'}
            ${Object.entries(ENTREGAS).map(([k, l]) => `<option value="${k}" ${p.entrega === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}
          </select>`}
        </div>
        <div>
          <h4>Productos</h4>
          <pre class="pd-items">${esc(detalleItems(p.items).replace(/\*/g, ''))}</pre>
          ${resumenPrivado(p)}
        </div>
      </div>

      <div class="pd-bloque">
        <h4>Estado del pedido</h4>
        ${p.estado === 'pendiente' ? `
          <p>Cuando recibas y verifiques la captura del comprobante por WhatsApp, confirmá el pago. Se abre WhatsApp con el comprobante de compra ya escrito para que toques Enviar:</p>
          <button class="btn btn-verde" data-accion="confirmar">✅ Confirmar pago recibido</button>`
        : p.estado === 'cancelado' ? `<p>Pedido cancelado.</p><button class="btn btn-borde" data-accion="reactivar">Reactivar pedido</button>`
        : `
          <div class="etapas-admin">${ETAPAS.map(([k, l], i) => `
            <button class="etapa ${i < idx ? 'hecho' : i === idx ? 'actual' : ''}" data-accion="estado" data-estado="${k}">${i + 1}. ${esc(l)}</button>`).join('')}
          </div>
          ${siguiente ? `<button class="btn btn-negro" data-accion="estado" data-estado="${siguiente[0]}">Avanzar a: ${esc(siguiente[1])} →</button>` : '<p>✔ Pedido entregado.</p>'}`}
      </div>

      <div class="pd-bloque">
        <h4>Aviso para el cliente</h4>
        <p class="ayuda">Se muestra en la página de seguimiento del cliente, arriba de las etapas.</p>
        <label class="check"><input type="checkbox" id="aviso-activo-${esc(p.id)}" ${p.aviso_activo ? 'checked' : ''}> Mostrar aviso</label>
        <textarea id="aviso-texto-${esc(p.id)}" rows="2">${esc(p.aviso_texto || cfg.aviso_stock_defecto)}</textarea>
        <h4>Nota interna <small>(solo la ves vos)</small></h4>
        <textarea id="nota-${esc(p.id)}" rows="2" placeholder="Ej: personalizado con logo, entrega el viernes…">${esc(p.nota_admin || '')}</textarea>
        <button class="btn btn-borde" data-accion="guardar-aviso">Guardar aviso y nota</button>
      </div>

      ${p.pago_confirmado && p.estado !== 'cancelado' && p.entrega !== undefined ? `
      <div class="pd-bloque">
        <h4>Comprobante de compra</h4>
        <div class="pd-acciones">
          <button class="btn btn-whatsapp" data-accion="comprobante">Enviar comprobante por WhatsApp</button>
          <a class="btn btn-borde" href="${esc(urlComprobante(p.id))}" target="_blank" rel="noopener">Ver comprobante</a>
        </div>
      </div>` : ''}

      <div class="pd-bloque">
        <h4>Avisar al cliente</h4>
        <p class="ayuda">Abre el mensaje ya escrito con el código, el estado actual y el enlace de seguimiento. Solo tenés que tocar Enviar.</p>
        <div class="pd-acciones">
          <a class="btn btn-gmail" href="${esc(gmailLink(p.cliente_email, asunto, cuerpo))}" target="_blank" rel="noopener">Enviar por Gmail</a>
          <a class="btn btn-whatsapp" href="${esc(waLink(p.cliente_whatsapp, cuerpo))}" target="_blank" rel="noopener">Enviar por WhatsApp</a>
        </div>
      </div>

      <div class="pd-peligro">
        ${p.estado !== 'cancelado' ? '<button class="btn-link" data-accion="cancelar">Cancelar pedido</button>' : ''}
        <button class="btn-link rojo" data-accion="borrar">Eliminar pedido</button>
      </div>
    </div>`;
}

// Stock disponible (antes de confirmar) y ganancia del pedido: solo para la administradora.
function resumenPrivado(p) {
  const g = gananciaPedido(p, inventario);
  const ganancia = g.sinCosto.length ? `Cargá el costo de ${esc([...new Set(g.sinCosto)].join(', '))} en la pestaña Ganancias para ver cuánto ganás.`
    : `Te cuesta ${fmt(g.costo)} · ${g.ganancia < 0 ? 'Perdés' : 'Ganás'} <strong class="${g.ganancia < 0 ? 'pierde' : 'gana'}">${fmt(Math.abs(g.ganancia))}</strong>`;
  const stock = p.estado !== 'pendiente' ? '' : p.items.map(it => {
    const tengo = buscarInventario(inventario, it.producto_id, it.seleccion)?.stock ?? null;
    if (tengo === null) return '';
    return `<li class="${tengo < it.cantidad_total ? 'pierde' : ''}">${esc(it.nombre)}: pide ${it.cantidad_total}, tenés ${tengo}</li>`;
  }).join('');
  return `<div class="pd-privado"><small>Solo lo ves vos</small><p>${ganancia}</p>${stock ? `<ul>${stock}</ul>` : ''}</div>`;
}

async function cambiarEntrega(e) {
  const sel = e.target.closest('[data-entrega]'); if (!sel) return;
  const p = pedidos.find(x => x.id === sel.closest('.pedido').dataset.id);
  try { await db.actualizarPedido(p.id, { entrega: sel.value }); p.entrega = sel.value; toast('Entrega guardada'); }
  catch (ex) { sel.value = p.entrega; error(ex); }
}

const linkComprobante = p => waLink(p.cliente_whatsapp, mensajeComprobante(p, cfg.nombre_tienda));

async function accionPedido(e) {
  const b = e.target.closest('[data-accion]'); if (!b) return;
  const art = b.closest('.pedido');
  const p = pedidos.find(x => x.id === art.dataset.id);
  const acc = b.dataset.accion;
  if (acc === 'toggle') { abierto = abierto === p.id ? null : p.id; renderPedidos(); return; }

  if (['confirmar', 'comprobante'].includes(acc) && p.entrega === '') {
    toast('Primero elegí cómo se entrega: va en el comprobante.', 'error');
    art.querySelector('[data-entrega]').focus();
    return;
  }
  if (acc === 'comprobante') { window.open(linkComprobante(p), '_blank', 'noopener'); return; }

  const ahora = new Date().toISOString();
  const cambiarEstado = estado => ({ estado, historial: [...(p.historial || []), { estado, fecha: ahora }] });
  let cambios = null;

  if (acc === 'confirmar') cambios = { ...cambiarEstado('realizado'), pago_confirmado: true };
  if (acc === 'estado' && b.dataset.estado !== p.estado) cambios = cambiarEstado(b.dataset.estado);
  if (acc === 'reactivar') cambios = cambiarEstado(p.pago_confirmado ? 'realizado' : 'pendiente');
  if (acc === 'cancelar' && confirm(`¿Cancelar el pedido ${p.codigo}? El cliente lo verá como cancelado.`)) cambios = cambiarEstado('cancelado');
  if (acc === 'guardar-aviso') cambios = {
    aviso_activo: $(`#aviso-activo-${CSS.escape(p.id)}`).checked,
    aviso_texto: $(`#aviso-texto-${CSS.escape(p.id)}`).value.trim(),
    nota_admin: $(`#nota-${CSS.escape(p.id)}`).value.trim(),
  };
  if (acc === 'borrar') {
    if (!confirm(`¿Eliminar definitivamente el pedido ${p.codigo}? No se puede deshacer.${p.stock_descontado ? ' Su stock no vuelve: si la venta no se hizo, cancelalo antes de eliminarlo.' : ''}`)) return;
    try { await db.borrarPedido(p.id); toast('Pedido eliminado'); abierto = null; await vistaPedidos(); } catch (ex) { error(ex); }
    return;
  }
  if (!cambios) return;
  // La pestaña se abre ya, con el toque: si se espera a guardar, el navegador la bloquea.
  const conComprobante = acc === 'confirmar' && p.entrega !== undefined;
  const ventana = conComprobante ? window.open('', '_blank') : null;
  try {
    await db.actualizarPedido(p.id, cambios);
    Object.assign(p, cambios);
    if (ventana) { ventana.opener = null; ventana.location.href = linkComprobante(p); }
    // Al confirmar o cancelar, la base mueve el stock y guarda los costos: se vuelve a leer.
    if (cambios.estado) [pedidos, inventario] = await Promise.all([db.listarPedidos(), db.listarInventario().catch(() => [])]);
    toast(acc === 'guardar-aviso' ? 'Aviso guardado'
      : conComprobante ? (ventana ? 'Pago confirmado. Tocá Enviar en WhatsApp para mandar el comprobante.' : 'Pago confirmado. Tocá "Enviar comprobante por WhatsApp".')
      : `Estado: ${esc(ESTADO_LABEL[p.estado])}. Avisale al cliente con los botones de abajo.`);
    renderPedidos();
  } catch (ex) { if (!p.pago_confirmado) ventana?.close(); error(ex); }
}

// =====================================================================
//  Productos
// =====================================================================
let productos = [];

async function vistaProductos() {
  vista().innerHTML = '<p class="cargando">Cargando productos…</p>';
  try { productos = await db.listarProductos({ incluirInactivos: true }); } catch (ex) { error(ex); vista().innerHTML = ''; return; }
  vista().innerHTML = `
    <div class="admin-barra">
      <button class="btn btn-negro" id="nuevo">+ Nuevo producto</button>
      <input type="search" id="p-q" placeholder="Buscar producto">
      ${!productos.length ? '<button class="btn btn-borde" id="ejemplos">Cargar productos de ejemplo</button>' : ''}
    </div>
    <div class="tabla-wrap">
      <table class="tabla">
        <thead><tr><th></th><th>Producto</th><th>Ficha</th><th>Precio</th><th>Visible</th><th></th></tr></thead>
        <tbody id="tbody-prod"></tbody>
      </table>
    </div>`;
  const pintar = () => {
    const q = $('#p-q').value.trim().toLowerCase();
    $('#tbody-prod').innerHTML = productos.filter(p => !q || `${p.nombre} ${p.categoria}`.toLowerCase().includes(q)).map(p => `
      <tr data-id="${esc(p.id)}">
        <td>${safeUrl(p.imagenes?.[0]) ? `<img class="tabla-img" src="${esc(safeUrl(p.imagenes[0]))}" alt="">` : ''}</td>
        <td><strong>${esc(p.nombre)}</strong><br><small>${esc(p.categoria)}</small></td>
        <td>${p.tipo_ficha === 'variantes' ? 'Con variantes' : 'Simple'}</td>
        <td>${fmt(p.precio)}</td>
        <td><label class="switch"><input type="checkbox" data-accion="activo" ${p.activo ? 'checked' : ''}><span></span></label></td>
        <td class="acciones">
          <button class="btn btn-borde btn-chico" data-accion="editar">Editar</button>
          <button class="btn btn-borde btn-chico" data-accion="duplicar">Duplicar</button>
          <button class="btn-link rojo" data-accion="borrar">Eliminar</button>
        </td>
      </tr>`).join('') || '<tr><td colspan="6" class="vacio">No hay productos.</td></tr>';
  };
  pintar();
  $('#p-q').addEventListener('input', pintar);
  $('#nuevo').addEventListener('click', () => editor({
    nombre: '', categoria: '', descripcion: '', imagenes: [], etiqueta: '', activo: true, orden: productos.length + 1,
    tipo_ficha: 'simple', precio: 0, desc_efectivo: cfg.desc_efectivo_defecto, desc_transferencia: cfg.desc_transferencia_defecto,
    paquete_tamano: 0, precio_paquete: 0, opciones: [],
  }));
  $('#ejemplos')?.addEventListener('click', async () => {
    try { await db.cargarEjemplos(); toast('Productos de ejemplo cargados'); vistaProductos(); } catch (ex) { error(ex); }
  });
  $('#tbody-prod').addEventListener('click', async e => {
    const b = e.target.closest('[data-accion]'); if (!b) return;
    const p = productos.find(x => x.id === b.closest('tr').dataset.id);
    if (b.dataset.accion === 'editar') editor(structuredClone(p));
    if (b.dataset.accion === 'duplicar') { const c = structuredClone(p); delete c.id; c.nombre += ' (copia)'; editor(c); }
    if (b.dataset.accion === 'borrar' && confirm(`¿Eliminar "${p.nombre}"? Si solo querés ocultarlo, usá el interruptor "Visible".`)) {
      try { await db.borrarProducto(p.id); toast('Producto eliminado'); vistaProductos(); } catch (ex) { error(ex); }
    }
  });
  $('#tbody-prod').addEventListener('change', async e => {
    const inp = e.target.closest('[data-accion="activo"]'); if (!inp) return;
    const p = productos.find(x => x.id === inp.closest('tr').dataset.id);
    try { await db.guardarProducto({ id: p.id, activo: inp.checked }); p.activo = inp.checked; toast(inp.checked ? 'Producto visible' : 'Producto oculto'); }
    catch (ex) { inp.checked = !inp.checked; error(ex); }
  });
}

// ----- Editor de producto -----
let ed = null;

function editor(producto) {
  ed = producto;
  ed.opciones ||= [];
  ed.imagenes ||= [];
  const cats = [...new Set(productos.map(p => p.categoria).filter(Boolean))];
  vista().innerHTML = `
    <form id="editor" class="editor" novalidate>
      <div class="admin-top">
        <h2>${ed.id ? 'Editar producto' : 'Nuevo producto'}</h2>
        <button type="button" class="btn btn-borde" id="volver">← Volver</button>
      </div>

      <fieldset><legend>Datos básicos</legend>
        <div class="grid-2">
          <label>Nombre * <input name="nombre" required maxlength="200" value="${esc(ed.nombre)}"></label>
          <label>Categoría <input name="categoria" list="lista-cats" value="${esc(ed.categoria)}" placeholder="Ej: Living, Exhibición">
            <datalist id="lista-cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
          <label>Etiqueta sobre la foto <input name="etiqueta" maxlength="20" value="${esc(ed.etiqueta)}" placeholder="Ej: NUEVO, OFERTA (vacío = sin etiqueta)"></label>
          <label>Orden en el catálogo <input name="orden" type="number" value="${esc(ed.orden ?? 0)}"></label>
        </div>
        <label class="check"><input type="checkbox" name="activo" ${ed.activo ? 'checked' : ''}> Visible en la web</label>
        <label>Descripción <textarea name="descripcion" rows="4">${esc(ed.descripcion)}</textarea></label>
      </fieldset>

      <fieldset><legend>Fotos</legend>
        <div class="fotos-editor" id="fotos"></div>
        <div class="grid-2">
          <label>Agregar foto por enlace (URL)
            <span class="fila-input"><input id="foto-url" placeholder="https://…"><button type="button" class="btn btn-borde" id="agregar-url">Agregar</button></span>
          </label>
          <label>Subir fotos desde tu equipo
            <input type="file" id="foto-archivo" accept="image/*" multiple>
          </label>
        </div>
        ${MODO === 'demo' ? '<p class="ayuda">En modo demo las fotos subidas se guardan en el navegador (pocas y livianas). Con Supabase se guardan en la nube.</p>' : ''}
      </fieldset>

      <fieldset><legend>Tipo de ficha</legend>
        <label class="radio"><input type="radio" name="tipo_ficha" value="simple" ${ed.tipo_ficha !== 'variantes' ? 'checked' : ''}>
          <span><strong>Simple</strong> — precio único y cantidad por unidades.</span></label>
        <label class="radio"><input type="radio" name="tipo_ficha" value="variantes" ${ed.tipo_ficha === 'variantes' ? 'checked' : ''}>
          <span><strong>Con variantes</strong> — el cliente elige obligatoriamente cada opción (medida, tipo, herraje…) y puede comprar por paquete y por unidad.</span></label>
      </fieldset>

      <fieldset><legend>Precios</legend>
        <div class="grid-3">
          <label>Precio de lista por unidad ($) * <input name="precio" type="number" min="0" step="0.01" value="${esc(ed.precio)}"></label>
          <label>Descuento en efectivo (%) <input name="desc_efectivo" type="number" step="0.01" value="${esc(ed.desc_efectivo)}"></label>
          <label>Descuento por transferencia (%) <input name="desc_transferencia" type="number" step="0.01" value="${esc(ed.desc_transferencia)}"></label>
        </div>
        <p class="ayuda" id="vista-precios"></p>
        <p class="ayuda">Usá 0 si no hay descuento. Un número negativo funciona como recargo.</p>
      </fieldset>

      <fieldset id="bloque-variantes" ${ed.tipo_ficha === 'variantes' ? '' : 'hidden'}><legend>Paquete y opciones</legend>
        <div class="grid-2">
          <label>Unidades por paquete <input name="paquete_tamano" type="number" min="0" value="${esc(ed.paquete_tamano)}">
            <small>0 = no se vende por paquete</small></label>
          <label>Precio de lista del paquete ($) <input name="precio_paquete" type="number" min="0" step="0.01" value="${esc(ed.precio_paquete)}"></label>
        </div>
        <p class="ayuda">Cada valor puede sumar un <strong>extra por unidad</strong> (ej: 40 cm +$250). En el paquete el extra se multiplica por las unidades del paquete.</p>
        <div id="opciones"></div>
        <button type="button" class="btn btn-borde" data-op-accion="agregar-opcion">+ Agregar opción (ej: MEDIDA, TIPO, HERRAJE)</button>
      </fieldset>

      <p class="error" id="error-editor" hidden></p>
      <div class="editor-pie">
        <button type="button" class="btn btn-borde" id="cancelar">Cancelar</button>
        <button class="btn btn-negro">Guardar producto</button>
      </div>
    </form>`;

  pintarFotos();
  pintarOpciones();
  vistaPreciosEditor();
  const f = $('#editor');
  f.addEventListener('input', vistaPreciosEditor);
  f.addEventListener('change', e => {
    if (e.target.name === 'tipo_ficha') $('#bloque-variantes').hidden = e.target.value !== 'variantes';
  });
  $('#volver').addEventListener('click', vistaProductos);
  $('#cancelar').addEventListener('click', vistaProductos);
  $('#agregar-url').addEventListener('click', () => {
    const u = $('#foto-url').value.trim();
    if (!/^https?:\/\//i.test(u)) { toast('El enlace debe empezar con https://', 'error'); return; }
    ed.imagenes.push(u); $('#foto-url').value = ''; pintarFotos();
  });
  $('#foto-archivo').addEventListener('change', async e => {
    const archivos = [...e.target.files];
    for (const a of archivos) {
      try { toast(`Subiendo ${esc(a.name)}…`); ed.imagenes.push(await db.subirImagen(a)); pintarFotos(); }
      catch (ex) { error(ex); }
    }
    e.target.value = '';
  });
  $('#fotos').addEventListener('click', e => {
    const b = e.target.closest('[data-foto]'); if (!b) return;
    const i = +b.dataset.i, a = b.dataset.foto;
    if (a === 'quitar') ed.imagenes.splice(i, 1);
    if (a === 'izq' && i > 0) [ed.imagenes[i - 1], ed.imagenes[i]] = [ed.imagenes[i], ed.imagenes[i - 1]];
    if (a === 'der' && i < ed.imagenes.length - 1) [ed.imagenes[i + 1], ed.imagenes[i]] = [ed.imagenes[i], ed.imagenes[i + 1]];
    pintarFotos();
  });
  $('#bloque-variantes').addEventListener('click', e => {
    const b = e.target.closest('[data-op-accion]'); if (!b) return;
    leerOpciones();
    const oi = +b.dataset.oi, vi = +b.dataset.vi;
    switch (b.dataset.opAccion) {
      case 'agregar-opcion': ed.opciones.push({ nombre: '', valores: [{ nombre: '', extra: 0 }] }); break;
      case 'quitar-opcion': ed.opciones.splice(oi, 1); break;
      case 'subir-opcion': if (oi > 0) [ed.opciones[oi - 1], ed.opciones[oi]] = [ed.opciones[oi], ed.opciones[oi - 1]]; break;
      case 'agregar-valor': ed.opciones[oi].valores.push({ nombre: '', extra: 0 }); break;
      case 'quitar-valor': ed.opciones[oi].valores.splice(vi, 1); break;
    }
    pintarOpciones();
  });
  f.addEventListener('submit', guardarEditor);
}

function pintarFotos() {
  $('#fotos').innerHTML = ed.imagenes.length ? ed.imagenes.map((u, i) => `
    <div class="foto-item">
      <img src="${esc(safeUrl(u))}" alt="">
      ${i === 0 ? '<span class="foto-principal">Principal</span>' : ''}
      <div class="foto-botones">
        <button type="button" data-foto="izq" data-i="${i}" title="Mover a la izquierda">◀</button>
        <button type="button" data-foto="der" data-i="${i}" title="Mover a la derecha">▶</button>
        <button type="button" data-foto="quitar" data-i="${i}" title="Quitar">✕</button>
      </div>
    </div>`).join('') : '<p class="ayuda">Todavía no hay fotos. La primera foto es la principal.</p>';
}

function pintarOpciones() {
  $('#opciones').innerHTML = ed.opciones.map((op, oi) => `
    <div class="opcion" data-oi="${oi}">
      <div class="opcion-cabecera">
        <input class="op-nombre" value="${esc(op.nombre)}" placeholder="Nombre de la opción (ej: MEDIDA)">
        <button type="button" class="btn btn-borde btn-chico" data-op-accion="subir-opcion" data-oi="${oi}" title="Subir">↑</button>
        <button type="button" class="btn-link rojo" data-op-accion="quitar-opcion" data-oi="${oi}">Quitar opción</button>
      </div>
      <div class="valores">
        ${op.valores.map((v, vi) => `
          <div class="valor" data-vi="${vi}">
            <input class="val-nombre" value="${esc(v.nombre)}" placeholder="Valor (ej: 30 cm)">
            <label class="val-extra">+ $ <input type="number" step="0.01" class="val-extra-input" value="${esc(v.extra ?? 0)}"></label>
            <button type="button" class="btn-link rojo" data-op-accion="quitar-valor" data-oi="${oi}" data-vi="${vi}">✕</button>
          </div>`).join('')}
        <button type="button" class="btn-link" data-op-accion="agregar-valor" data-oi="${oi}">+ Agregar valor</button>
      </div>
    </div>`).join('') || '<p class="ayuda">Sin opciones todavía.</p>';
}

function leerOpciones() {
  ed.opciones = $$('#opciones .opcion').map(o => ({
    nombre: $('.op-nombre', o).value.trim(),
    valores: $$('.valor', o).map(v => ({ nombre: $('.val-nombre', v).value.trim(), extra: redondear($('.val-extra-input', v).value) })),
  }));
}

function vistaPreciosEditor() {
  const f = $('#editor'); if (!f) return;
  const precio = Number(f.precio.value) || 0;
  const ef = redondear(precio * (1 - (Number(f.desc_efectivo.value) || 0) / 100));
  const tr = redondear(precio * (1 - (Number(f.desc_transferencia.value) || 0) / 100));
  $('#vista-precios').textContent = `Así se verá: ${fmt(precio)} · ${fmt(ef)} en efectivo · ${fmt(tr)} por transferencia`;
}

async function guardarEditor(e) {
  e.preventDefault();
  const f = e.target;
  leerOpciones();
  const err = $('#error-editor');
  const p = {
    ...ed,
    nombre: f.nombre.value.trim(),
    categoria: f.categoria.value.trim(),
    etiqueta: f.etiqueta.value.trim(),
    orden: parseInt(f.orden.value) || 0,
    activo: f.activo.checked,
    descripcion: f.descripcion.value.trim(),
    tipo_ficha: f.tipo_ficha.value,
    precio: redondear(f.precio.value),
    desc_efectivo: Number(f.desc_efectivo.value) || 0,
    desc_transferencia: Number(f.desc_transferencia.value) || 0,
    paquete_tamano: Math.max(0, parseInt(f.paquete_tamano.value) || 0),
    precio_paquete: redondear(f.precio_paquete.value),
  };
  const problemas = [];
  if (!p.nombre) problemas.push('Poné un nombre.');
  if (p.precio < 0) problemas.push('El precio no puede ser negativo.');
  if ([p.desc_efectivo, p.desc_transferencia].some(d => d >= 100 || d <= -100)) problemas.push('Los descuentos deben estar entre -99 y 99 %.');
  if (p.tipo_ficha === 'variantes') {
    if (!p.opciones.length) problemas.push('Agregá al menos una opción (ej: MEDIDA).');
    if (p.paquete_tamano > 0 && !(p.precio_paquete > 0)) problemas.push('Indicá el precio del paquete.');
    const nombres = new Set();
    p.opciones.forEach((op, i) => {
      if (!op.nombre) problemas.push(`La opción ${i + 1} no tiene nombre.`);
      if (nombres.has(op.nombre)) problemas.push(`La opción "${op.nombre}" está repetida.`);
      nombres.add(op.nombre);
      if (!op.valores.length || op.valores.some(v => !v.nombre)) problemas.push(`Completá todos los valores de "${op.nombre || 'opción ' + (i + 1)}".`);
      if (new Set(op.valores.map(v => v.nombre)).size !== op.valores.length) problemas.push(`Hay valores repetidos en "${op.nombre}".`);
    });
  } else {
    p.opciones = []; p.paquete_tamano = 0; p.precio_paquete = 0;
  }
  if (problemas.length) { err.innerHTML = problemas.map(esc).join('<br>'); err.hidden = false; err.scrollIntoView({ block: 'center' }); return; }

  const btn = f.querySelector('.editor-pie .btn-negro');
  btn.disabled = true;
  try { await db.guardarProducto(p); toast('Producto guardado'); vistaProductos(); }
  catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; }
}

// =====================================================================
//  Configuración
// =====================================================================
function vistaConfig() {
  const c = { ...CONFIG_DEFECTO, ...cfg };
  vista().innerHTML = `
    <form id="form-config" class="editor">
      <fieldset><legend>Tienda</legend>
        <div class="grid-2">
          <label>Nombre de la tienda <input name="nombre_tienda" value="${esc(c.nombre_tienda)}"></label>
          <label>Frase / eslogan <input name="eslogan" value="${esc(c.eslogan)}"></label>
        </div>
        <label>WhatsApp de ventas (recibe los pedidos)
          <input name="whatsapp_vendedor" type="tel" value="${esc(c.whatsapp_vendedor)}" placeholder="Ej: 11 2345 6789 o 5491123456789">
          <small id="wa-vista"></small>
        </label>
      </fieldset>
      <fieldset><legend>Portada y menú</legend>
        <p class="ayuda">Son las palabras que se ven al entrar a tu web. Si dejás una vacía, no se muestra.</p>
        <label>Título grande <input name="hero_titulo" maxlength="60" value="${esc(c.hero_titulo)}"></label>
        <label>Texto debajo del título <input name="hero_texto" maxlength="140" value="${esc(c.hero_texto)}"></label>
        <div class="grid-2">
          <label>Botón blanco (lleva al catálogo) <input name="hero_boton" maxlength="28" value="${esc(c.hero_boton)}"></label>
          <label>Botón de WhatsApp <input name="hero_boton_wa" maxlength="28" value="${esc(c.hero_boton_wa)}"></label>
          <label>Sello ★ <input name="hero_sello_1" maxlength="24" value="${esc(c.hero_sello_1)}"></label>
          <label>Sello ✓ <input name="hero_sello_2" maxlength="24" value="${esc(c.hero_sello_2)}"></label>
          <label>Acceso del menú 1 <input name="menu_1" maxlength="20" value="${esc(c.menu_1)}"><small>Al tocarlo, busca esa palabra en tus productos.</small></label>
          <label>Acceso del menú 2 <input name="menu_2" maxlength="20" value="${esc(c.menu_2)}"><small>Al tocarlo, busca esa palabra en tus productos.</small></label>
        </div>
        <label>Marca arriba a la izquierda <input name="marca" maxlength="20" value="${esc(c.marca)}"><small>Debajo va el nombre de la tienda, en letra más chica.</small></label>
      </fieldset>
      <fieldset><legend>Textos de la ficha de producto</legend>
        <label>MEDIOS DE PAGO <textarea name="texto_medios_pago" rows="4">${esc(c.texto_medios_pago)}</textarea></label>
        <label>MEDIOS DE ENVÍO <textarea name="texto_medios_envio" rows="4">${esc(c.texto_medios_envio)}</textarea></label>
      </fieldset>
      <fieldset><legend>Pedidos</legend>
        <label>Aviso de stock por defecto <textarea name="aviso_stock_defecto" rows="2">${esc(c.aviso_stock_defecto)}</textarea></label>
        <div class="grid-2">
          <label>Descuento en efectivo para productos nuevos (%) <input name="desc_efectivo_defecto" type="number" step="0.01" value="${esc(c.desc_efectivo_defecto)}"></label>
          <label>Descuento por transferencia para productos nuevos (%) <input name="desc_transferencia_defecto" type="number" step="0.01" value="${esc(c.desc_transferencia_defecto)}"></label>
        </div>
      </fieldset>
      <div class="editor-pie"><button class="btn btn-negro">Guardar configuración</button></div>
    </form>`;
  const f = $('#form-config');
  const vistaWa = () => {
    const n = numeroWa(f.whatsapp_vendedor.value);
    $('#wa-vista').textContent = n ? `Los pedidos se enviarán a wa.me/${n}` : 'Sin número: el cliente deberá elegir el contacto al abrir WhatsApp.';
  };
  vistaWa();
  f.whatsapp_vendedor.addEventListener('input', vistaWa);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(f));
    datos.desc_efectivo_defecto = Number(datos.desc_efectivo_defecto) || 0;
    datos.desc_transferencia_defecto = Number(datos.desc_transferencia_defecto) || 0;
    try { await db.guardarConfig(datos); cfg = { ...cfg, ...datos }; toast('Configuración guardada'); }
    catch (ex) { error(ex); }
  });
}

// ----- Inicio (al final, cuando todo lo anterior ya está definido) -----
if (await db.sesionActiva().catch(() => false)) panel(); else login();
