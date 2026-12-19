// Pestañas privadas del panel: Stock y Ganancias.
import { db } from '../db.js';
import {
  $, $$, esc, fmt, fmtFecha, safeUrl, toast, redondear, FORMAS_PAGO, ESTADO_LABEL,
  combinaciones, buscarInventario, gananciaPedido, precioUnidad, precioPaquete, precioCon, tienePaquete,
} from '../util.js';

const error = ex => { console.error(ex); toast(esc(ex.message || String(ex)), 'error'); };
const textoSel = sel => Object.entries(sel).map(([k, v]) => `${k}: ${v}`).join(' · ');
const num = v => (v === null || v === undefined ? '' : String(v));
const claseGanancia = n => (n < 0 ? 'pierde' : 'gana');

// Una fila por producto o por combinación de variantes.
const armarFilas = (productos, inventario) => productos.flatMap(p => combinaciones(p).map((sel, i, todas) => ({
  p, sel, primera: i === 0, variantes: todas.length,
  inv: { stock: null, stock_minimo: 0, costo: null, ...buscarInventario(inventario, p.id, sel) },
})));

async function guardar(fila, cambios) {
  await db.guardarInventario([{ producto_id: fila.p.id, seleccion: fila.sel, ...cambios }]);
  Object.assign(fila.inv, cambios);
}

const celdaProducto = f => `
  <td class="inv-prod">
    ${safeUrl(f.p.imagenes?.[0]) ? `<img class="tabla-img" src="${esc(safeUrl(f.p.imagenes[0]))}" alt="">` : ''}
    <div><strong>${esc(f.p.nombre)}</strong>${f.p.activo ? '' : ' <small>(oculto)</small>'}<br><small>${esc(textoSel(f.sel) || f.p.categoria)}</small></div>
  </td>`;

const coincide = (f, q) => !q || `${f.p.nombre} ${f.p.categoria} ${textoSel(f.sel)}`.toLowerCase().includes(q);

// =====================================================================
//  Stock
// =====================================================================
function nivel({ stock, stock_minimo }) {
  if (stock === null) return ['sin-dato', 'Sin cargar'];
  if (stock <= 0) return ['agotado', stock < 0 ? `Faltan ${-stock}` : 'Sin stock'];
  if (stock <= stock_minimo) return ['poco', 'Queda poco'];
  return ['ok', 'Disponible'];
}

export async function vistaStock(cont) {
  cont.innerHTML = '<p class="cargando">Cargando stock…</p>';
  let filas;
  try { filas = armarFilas(...await Promise.all([db.listarProductos({ incluirInactivos: true }), db.listarInventario()])); }
  catch (ex) { cont.innerHTML = `<p class="error">${esc(ex.message)}</p>`; return; }

  cont.innerHTML = `
    <p class="ayuda">Solo vos ves esta información. Cargá las <strong>unidades sueltas</strong> que tenés (un paquete x25 son 25 unidades). Se guarda solo al salir de cada casillero. Cuando confirmás el pago de un pedido se descuenta, y si lo cancelás vuelve.</p>
    <p class="alerta-pendientes" id="inv-alerta" hidden></p>
    <div class="admin-barra">
      <input type="search" id="inv-q" placeholder="Buscar producto o variante">
      <select id="inv-filtro">
        <option value="">Todos</option>
        <option value="reponer">Para reponer</option>
        <option value="sin-dato">Sin cargar</option>
      </select>
    </div>
    <div class="tabla-wrap"><table class="tabla">
      <thead><tr><th>Producto</th><th>Unidades disponibles</th><th>Avisarme cuando queden</th><th>Situación</th></tr></thead>
      <tbody id="inv-filas"></tbody>
    </table></div>`;

  const alerta = () => {
    const n = filas.filter(f => ['agotado', 'poco'].includes(nivel(f.inv)[0])).length;
    $('#inv-alerta').hidden = !n;
    $('#inv-alerta').textContent = `Hay ${n} producto(s) o variante(s) para reponer.`;
  };
  const badge = f => { const [k, t] = nivel(f.inv); return `<span class="nivel nivel-${k}">${t}</span>`; };
  const pintar = () => {
    const q = $('#inv-q').value.trim().toLowerCase(), filtro = $('#inv-filtro').value;
    $('#inv-filas').innerHTML = filas.map((f, i) => {
      const n = nivel(f.inv)[0];
      if (!coincide(f, q) || (filtro === 'sin-dato' && n !== filtro) || (filtro === 'reponer' && !['agotado', 'poco'].includes(n))) return '';
      return `<tr data-i="${i}">${celdaProducto(f)}
        <td><input class="inv-num" type="number" step="1" data-campo="stock" value="${num(f.inv.stock)}" placeholder="—" aria-label="Unidades disponibles"></td>
        <td><input class="inv-num" type="number" step="1" min="0" data-campo="stock_minimo" value="${num(f.inv.stock_minimo)}" aria-label="Avisarme cuando queden"></td>
        <td data-nivel>${badge(f)}</td></tr>`;
    }).join('') || '<tr><td colspan="4" class="vacio">No hay productos para mostrar.</td></tr>';
  };
  pintar(); alerta();
  $('#inv-q').addEventListener('input', pintar);
  $('#inv-filtro').addEventListener('change', pintar);
  $('#inv-filas').addEventListener('change', async e => {
    const campo = e.target.dataset.campo; if (!campo) return;
    const tr = e.target.closest('tr'), f = filas[+tr.dataset.i];
    const n = parseInt(e.target.value);
    const valor = campo === 'stock' ? (Number.isNaN(n) ? null : n) : Math.max(0, n || 0);
    try {
      await guardar(f, { [campo]: valor });
      e.target.value = num(valor);
      $('[data-nivel]', tr).innerHTML = badge(f);
      alerta(); toast('Stock guardado');
    } catch (ex) { e.target.value = num(f.inv[campo]); error(ex); }
  });
}

// =====================================================================
//  Ganancias
// =====================================================================
let periodo = 'mes';

export async function vistaGanancias(cont) {
  cont.innerHTML = '<p class="cargando">Cargando ganancias…</p>';
  let filas, pedidos, inventario;
  try {
    const [productos, inv, peds] = await Promise.all([db.listarProductos({ incluirInactivos: true }), db.listarInventario(), db.listarPedidos()]);
    inventario = inv; filas = armarFilas(productos, inv);
    pedidos = peds.filter(p => p.pago_confirmado && p.estado !== 'cancelado');
  } catch (ex) { cont.innerHTML = `<p class="error">${esc(ex.message)}</p>`; return; }

  cont.innerHTML = `
    <p class="ayuda">Solo vos ves esta información. La ganancia es el precio de venta menos lo que te cuesta el producto; no incluye otros gastos como envíos, comisiones o impuestos.</p>
    <div class="admin-top">
      <h2>Ventas</h2>
      <select id="gan-periodo" class="select-auto" aria-label="Período">
        <option value="mes">Este mes</option>
        <option value="anterior">Mes pasado</option>
        <option value="todo">Todo</option>
      </select>
    </div>
    <div id="gan-ventas"></div>
    <h2>Ganancia por producto</h2>
    <p class="ayuda">Escribí cuánto te cuesta <strong>cada unidad</strong>. Se guarda solo al salir del casillero.</p>
    <div class="admin-barra"><input type="search" id="gan-q" placeholder="Buscar producto o variante"></div>
    <div class="tabla-wrap"><table class="tabla tabla-ganancias">
      <thead><tr><th>Producto</th><th>Costo por unidad</th><th>Venta</th>${Object.values(FORMAS_PAGO).map(f => `<th>${esc(f.label)}</th>`).join('')}</tr></thead>
      <tbody id="gan-filas"></tbody>
    </table></div>`;

  // ----- Ventas -----
  const pintarVentas = () => {
    const hoy = new Date();
    const desde = { mes: new Date(hoy.getFullYear(), hoy.getMonth(), 1), anterior: new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1), todo: new Date(0) }[periodo];
    const hasta = periodo === 'anterior' ? new Date(hoy.getFullYear(), hoy.getMonth(), 1) : new Date(8.64e15);
    const lista = pedidos.filter(p => { const d = new Date(p.creado); return d >= desde && d < hasta; })
      .map(p => ({ p, g: gananciaPedido(p, inventario) }));
    const completos = lista.filter(x => !x.g.sinCosto.length);
    const suma = (arr, fn) => redondear(arr.reduce((s, x) => s + fn(x), 0));
    const faltan = lista.length - completos.length;
    $('#gan-ventas').innerHTML = `
      <div class="resumen-cards">
        <div><small>Pedidos pagados</small><strong>${lista.length}</strong></div>
        <div><small>Vendiste</small><strong>${fmt(suma(lista, x => Number(x.p.total)))}</strong></div>
        <div><small>Te costó${faltan ? ' *' : ''}</small><strong>${fmt(suma(completos, x => x.g.costo))}</strong></div>
        <div><small>Ganaste${faltan ? ' *' : ''}</small><strong class="${claseGanancia(suma(completos, x => x.g.ganancia))}">${fmt(suma(completos, x => x.g.ganancia))}</strong></div>
      </div>
      ${faltan ? `<p class="aviso">* No suma ${faltan} pedido(s) que tienen productos sin costo cargado. Completá los costos en la tabla de abajo.</p>` : ''}
      ${lista.length ? `<div class="tabla-wrap"><table class="tabla">
        <thead><tr><th>Pedido</th><th>Fecha</th><th>Estado</th><th class="der">Venta</th><th class="der">Costo</th><th class="der">Ganancia</th></tr></thead>
        <tbody>${lista.map(({ p, g }) => `<tr>
          <td><strong>${esc(p.codigo)}</strong><br><small>${esc(p.cliente_nombre || p.cliente_email)}</small></td>
          <td>${esc(fmtFecha(p.creado))}</td><td>${esc(ESTADO_LABEL[p.estado] || p.estado)}</td>
          <td class="der">${fmt(p.total)}</td>
          ${g.sinCosto.length ? `<td class="der" colspan="2"><small>Falta el costo de ${esc([...new Set(g.sinCosto)].join(', '))}</small></td>`
            : `<td class="der">${fmt(g.costo)}</td><td class="der"><strong class="${claseGanancia(g.ganancia)}">${fmt(g.ganancia)}</strong></td>`}
        </tr>`).join('')}</tbody></table></div>` : '<p class="vacio">No hay pedidos con pago confirmado en este período.</p>'}`;
  };
  $('#gan-periodo').value = periodo;
  $('#gan-periodo').addEventListener('change', e => { periodo = e.target.value; pintarVentas(); });
  pintarVentas();

  // ----- Productos -----
  const celdas = f => {
    const ventas = [['Unidad', precioUnidad(f.p, f.sel), 1]];
    if (tienePaquete(f.p)) ventas.push([`Paquete x${f.p.paquete_tamano}`, precioPaquete(f.p, f.sel), Number(f.p.paquete_tamano)]);
    const linea = html => `<div class="gan-linea">${html}</div>`;
    return `<td data-calc>${ventas.map(([t]) => linea(esc(t))).join('')}</td>` + Object.keys(FORMAS_PAGO).map(forma => `<td data-calc>${ventas.map(([, precio, unidades]) => {
      const venta = precioCon(f.p, forma, precio);
      if (f.inv.costo === null) return linea(`${fmt(venta)}<br><small>Cargá el costo</small>`);
      const g = redondear(venta - f.inv.costo * unidades);
      return linea(`${fmt(venta)}<br><strong class="${claseGanancia(g)}">${g < 0 ? 'Perdés' : 'Ganás'} ${fmt(Math.abs(g))}</strong>${venta ? ` <small>(${Math.round(g / venta * 100)}%)</small>` : ''}`);
    }).join('')}</td>`).join('');
  };
  const pintar = () => {
    const q = $('#gan-q').value.trim().toLowerCase();
    $('#gan-filas').innerHTML = filas.map((f, i) => !coincide(f, q) ? '' : `<tr data-i="${i}">${celdaProducto(f)}
      <td><input class="inv-num" type="number" min="0" step="0.01" data-costo value="${num(f.inv.costo)}" placeholder="$" aria-label="Costo por unidad">
        ${f.primera && f.variantes > 1 ? '<button type="button" class="btn-link" data-copiar>Usar en todas las variantes</button>' : ''}</td>
      ${celdas(f)}</tr>`).join('') || '<tr><td colspan="6" class="vacio">No hay productos para mostrar.</td></tr>';
  };
  const recalcular = async () => { inventario = await db.listarInventario(); pintarVentas(); };
  pintar();
  $('#gan-q').addEventListener('input', pintar);
  $('#gan-filas').addEventListener('change', async e => {
    if (!e.target.matches('[data-costo]')) return;
    const tr = e.target.closest('tr'), f = filas[+tr.dataset.i];
    const valor = e.target.value === '' ? null : Math.max(0, redondear(e.target.value));
    try {
      await guardar(f, { costo: valor });
      e.target.value = num(valor);
      $$('[data-calc]', tr).forEach(td => td.remove());
      tr.insertAdjacentHTML('beforeend', celdas(f));
      toast('Costo guardado');
      await recalcular();
    } catch (ex) { e.target.value = num(f.inv.costo); error(ex); }
  });
  $('#gan-filas').addEventListener('click', async e => {
    const b = e.target.closest('[data-copiar]'); if (!b) return;
    const tr = b.closest('tr'), f = filas[+tr.dataset.i];
    const valor = $('[data-costo]', tr).value;
    if (valor === '') { toast('Primero escribí el costo.', 'error'); return; }
    const costo = Math.max(0, redondear(valor));
    const hermanas = filas.filter(x => x.p.id === f.p.id);
    try {
      await db.guardarInventario(hermanas.map(x => ({ producto_id: x.p.id, seleccion: x.sel, costo })));
      hermanas.forEach(x => { x.inv.costo = costo; });
      pintar(); toast('Costo copiado a todas las variantes');
      await recalcular();
    } catch (ex) { error(ex); }
  });
}
