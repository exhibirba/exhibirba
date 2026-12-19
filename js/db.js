// Capa de datos: misma interfaz para MODO DEMO (navegador) y MODO SUPABASE (base de datos real).
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { SEED_PRODUCTOS, CONFIG_DEFECTO } from './seed.js';
import { calcularItem, seleccionCompleta, validarGmail, validarWhatsapp, soloDigitos, faltantes, buscarInventario, ENTREGAS } from './util.js';

export const MODO = SUPABASE_KEY ? 'supabase' : 'demo';
export const DEMO_PASSWORD = 'demo1234';

let _cliente;
async function sb() {
  if (!_cliente) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    _cliente = createClient(SUPABASE_URL, SUPABASE_KEY);
  }
  return _cliente;
}
const chk = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

// ---------- Almacenamiento demo ----------
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); }
    catch { throw new Error('El navegador se quedó sin espacio para el modo demo. Usá fotos por enlace (URL) o conectá Supabase.'); }
  },
};
const K = { prod: 'exb_demo_productos', ped: 'exb_demo_pedidos', cfg: 'exb_demo_config', inv: 'exb_demo_inventario', ses: 'exb_demo_sesion' };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + Math.random().toString(16).slice(2));
function demoProductos() {
  let p = LS.get(K.prod, null);
  if (!p) { p = SEED_PRODUCTOS.map(x => ({ ...x, id: uid() })); LS.set(K.prod, p); }
  return p;
}
const ordenar = arr => arr.sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre));
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const nuevoCodigo = () => 'EXB-' + Array.from({ length: 5 }, () => ALFABETO[Math.floor(Math.random() * ALFABETO.length)]).join('');

const CAMPOS_PRODUCTO = ['nombre', 'categoria', 'descripcion', 'imagenes', 'etiqueta', 'activo', 'orden', 'tipo_ficha',
  'precio', 'desc_efectivo', 'desc_transferencia', 'paquete_tamano', 'precio_paquete', 'opciones'];
const limpiarProducto = p => Object.fromEntries(CAMPOS_PRODUCTO.filter(k => k in p).map(k => [k, p[k]]));

// En Supabase esto lo hace el trigger pedidos_mover_stock (ver schema.sql).
function demoMoverStock(antes, ahora) {
  const cuenta = p => p.pago_confirmado && p.estado !== 'cancelado';
  const descontar = cuenta(ahora) && !cuenta(antes) && !antes.stock_descontado;
  const devolver = antes.stock_descontado && !cuenta(ahora);
  if (!descontar && !devolver) return;
  const inv = LS.get(K.inv, []);
  const filas = ahora.items.map(it => buscarInventario(inv, it.producto_id, it.seleccion));
  if (descontar) ahora.costos ??= filas.map(f => f?.costo ?? null);
  ahora.stock_descontado = descontar;
  filas.forEach((f, i) => { if (f && f.stock !== null) f.stock += (descontar ? -1 : 1) * ahora.items[i].cantidad_total; });
  LS.set(K.inv, inv);
}

// ---------- API ----------
export const db = {
  // Productos
  async listarProductos({ incluirInactivos = false } = {}) {
    if (MODO === 'demo') return ordenar(demoProductos().filter(p => incluirInactivos || p.activo));
    let q = (await sb()).from('productos').select('*').order('orden').order('nombre');
    if (!incluirInactivos) q = q.eq('activo', true);
    return chk(await q);
  },
  async obtenerProducto(id) {
    if (MODO === 'demo') return demoProductos().find(p => p.id === id) || null;
    return chk(await (await sb()).from('productos').select('*').eq('id', id).maybeSingle());
  },
  async guardarProducto(p) {
    const datos = limpiarProducto(p);
    if (MODO === 'demo') {
      const lista = demoProductos();
      if (p.id) { const i = lista.findIndex(x => x.id === p.id); lista[i] = { ...lista[i], ...datos }; }
      else lista.push({ ...datos, id: uid() });
      LS.set(K.prod, lista);
      return;
    }
    const c = await sb();
    if (p.id) chk(await c.from('productos').update({ ...datos, actualizado: new Date().toISOString() }).eq('id', p.id));
    else chk(await c.from('productos').insert(datos));
  },
  async borrarProducto(id) {
    if (MODO === 'demo') { LS.set(K.prod, demoProductos().filter(p => p.id !== id)); return; }
    chk(await (await sb()).from('productos').delete().eq('id', id));
  },
  async cargarEjemplos() {
    if (MODO === 'demo') { localStorage.removeItem(K.prod); demoProductos(); return; }
    chk(await (await sb()).from('productos').insert(SEED_PRODUCTOS.map(limpiarProducto)));
  },
  async subirImagen(file) {
    const blob = await achicarImagen(file, MODO === 'demo' ? 900 : 1400, MODO === 'demo' ? 0.72 : 0.85);
    if (MODO === 'demo') return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
    const c = await sb();
    const ruta = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    chk(await c.storage.from('productos').upload(ruta, blob, { contentType: 'image/jpeg' }));
    return c.storage.from('productos').getPublicUrl(ruta).data.publicUrl;
  },

  // Inventario privado: stock y costos (solo administración)
  async listarInventario() {
    if (MODO === 'demo') return LS.get(K.inv, []);
    const { data, error } = await (await sb()).from('inventario').select('*');
    if (error && ['PGRST205', '42P01'].includes(error.code)) {
      throw new Error('Falta actualizar la base de datos: volvé a ejecutar supabase/schema.sql en el SQL Editor de Supabase.');
    }
    return chk({ data, error });
  },
  // Cada fila: { producto_id, seleccion, ...campos a cambiar }
  async guardarInventario(filas) {
    if (MODO === 'demo') {
      const lista = LS.get(K.inv, []);
      for (const f of filas) {
        const actual = buscarInventario(lista, f.producto_id, f.seleccion);
        if (actual) Object.assign(actual, f); else lista.push({ stock: null, stock_minimo: 0, costo: null, ...f });
      }
      LS.set(K.inv, lista);
      return;
    }
    chk(await (await sb()).from('inventario').upsert(filas, { onConflict: 'producto_id,seleccion' }));
  },

  // Configuración
  async obtenerConfig() {
    if (MODO === 'demo') return { ...CONFIG_DEFECTO, ...LS.get(K.cfg, {}) };
    const fila = chk(await (await sb()).from('configuracion').select('datos').eq('id', 1).maybeSingle());
    return { ...CONFIG_DEFECTO, ...(fila?.datos || {}) };
  },
  async guardarConfig(datos) {
    if (MODO === 'demo') { LS.set(K.cfg, datos); return; }
    chk(await (await sb()).from('configuracion').upsert({ id: 1, datos, actualizado: new Date().toISOString() }));
  },

  // Pedidos (cliente)
  async crearPedido(items, cliente, forma_pago) {
    if (MODO !== 'demo') {
      return chk(await (await sb()).rpc('crear_pedido', { p_items: items, p_cliente: cliente, p_forma_pago: forma_pago }));
    }
    if (!validarGmail(cliente.email)) throw new Error('Ingresá un Gmail válido (terminado en @gmail.com).');
    if (!validarWhatsapp(cliente.whatsapp)) throw new Error('Ingresá un número de WhatsApp válido.');
    if (!items.length) throw new Error('El carrito está vacío.');
    const productos = demoProductos();
    const calc = items.map(it => {
      const p = productos.find(x => x.id === it.producto_id && x.activo);
      if (!p) throw new Error('Uno de los productos ya no está disponible.');
      if (!seleccionCompleta(p, it.seleccion)) throw new Error(`Falta elegir ${faltantes(p, it.seleccion).join(', ')} en ${p.nombre}.`);
      const r = calcularItem(p, it.seleccion, it.paquetes, it.unidades, forma_pago);
      if (!r.cantidad_total) throw new Error(`Cantidad inválida para ${p.nombre}.`);
      const sel = Object.fromEntries((p.tipo_ficha === 'variantes' ? p.opciones : []).map(o => [o.nombre, it.seleccion[o.nombre]]));
      return { producto_id: p.id, nombre: p.nombre, imagen: p.imagenes?.[0] || '', tipo_ficha: p.tipo_ficha, seleccion: sel, ...r };
    });
    const pedidos = LS.get(K.ped, []);
    let codigo; do { codigo = nuevoCodigo(); } while (pedidos.some(p => p.codigo === codigo));
    const ahora = new Date().toISOString();
    const ped = {
      id: uid(), codigo, creado: ahora,
      cliente_nombre: (cliente.nombre || '').trim().slice(0, 120),
      cliente_email: cliente.email.trim().toLowerCase(),
      cliente_whatsapp: soloDigitos(cliente.whatsapp),
      entrega: ENTREGAS[cliente.entrega] ? cliente.entrega : '',
      forma_pago, items: calc,
      total_lista: Math.round(calc.reduce((s, i) => s + i.subtotal_lista, 0) * 100) / 100,
      total: Math.round(calc.reduce((s, i) => s + i.subtotal, 0) * 100) / 100,
      estado: 'pendiente', pago_confirmado: false,
      historial: [{ estado: 'pendiente', fecha: ahora }],
      aviso_activo: false, aviso_texto: '', nota_admin: '',
    };
    pedidos.push(ped);
    LS.set(K.ped, pedidos);
    return ped;
  },
  async seguirPedido({ codigo = '', email = '', whatsapp = '' }) {
    if (MODO !== 'demo') {
      return chk(await (await sb()).rpc('seguir_pedido', { p_codigo: codigo, p_email: email, p_whatsapp: whatsapp }));
    }
    const cod = codigo.trim().toUpperCase(), em = email.trim().toLowerCase(), wa = soloDigitos(whatsapp);
    if (!cod && (!em || wa.length < 8)) throw new Error('Sin código, ingresá tu Gmail y tu WhatsApp.');
    if (cod && !em && wa.length < 8) throw new Error('Ingresá tu Gmail o tu WhatsApp junto con el código.');
    const coincideWa = p => wa.length >= 8 && p.cliente_whatsapp.endsWith(wa.slice(-8));
    return LS.get(K.ped, [])
      .filter(p => cod ? p.codigo === cod && ((em && p.cliente_email === em) || coincideWa(p)) : p.cliente_email === em && coincideWa(p))
      .sort((a, b) => b.creado.localeCompare(a.creado));
  },

  // Comprobante (cliente): solo existe si el pago está confirmado.
  async verComprobante(id) {
    if (MODO === 'demo') return LS.get(K.ped, []).find(p => p.id === id && p.pago_confirmado && p.estado !== 'cancelado') || null;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return chk(await (await sb()).rpc('ver_comprobante', { p_id: id }));
  },

  // Pedidos (administración)
  async listarPedidos() {
    if (MODO === 'demo') return LS.get(K.ped, []).map(p => ({ entrega: '', ...p })).sort((a, b) => b.creado.localeCompare(a.creado));
    return chk(await (await sb()).from('pedidos').select('*').order('creado', { ascending: false }));
  },
  async actualizarPedido(id, cambios) {
    if (MODO === 'demo') {
      const lista = LS.get(K.ped, []);
      const i = lista.findIndex(p => p.id === id);
      const antes = lista[i];
      lista[i] = { ...antes, ...cambios };
      demoMoverStock(antes, lista[i]);
      LS.set(K.ped, lista);
      return;
    }
    chk(await (await sb()).from('pedidos').update(cambios).eq('id', id));
  },
  async borrarPedido(id) {
    if (MODO === 'demo') { LS.set(K.ped, LS.get(K.ped, []).filter(p => p.id !== id)); return; }
    chk(await (await sb()).from('pedidos').delete().eq('id', id));
  },

  // Sesión de administradora
  async iniciarSesion(email, password) {
    if (MODO === 'demo') {
      if (password !== DEMO_PASSWORD) throw new Error('Contraseña incorrecta.');
      sessionStorage.setItem(K.ses, email || 'demo');
      return;
    }
    const c = await sb();
    chk(await c.auth.signInWithPassword({ email, password }));
    const esAdmin = chk(await c.rpc('es_admin'));
    if (!esAdmin) { await c.auth.signOut(); throw new Error('Este usuario no tiene permisos de administración.'); }
  },
  async cerrarSesion() {
    if (MODO === 'demo') { sessionStorage.removeItem(K.ses); return; }
    await (await sb()).auth.signOut();
  },
  async sesionActiva() {
    if (MODO === 'demo') return !!sessionStorage.getItem(K.ses);
    const c = await sb();
    const { data } = await c.auth.getSession();
    if (!data.session) return false;
    return !!chk(await c.rpc('es_admin'));
  },
};

// Achica la foto antes de subirla (más liviana y rápida).
async function achicarImagen(file, max, calidad) {
  const img = await new Promise((ok, mal) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => mal(new Error('No se pudo leer la imagen.'));
    i.src = URL.createObjectURL(file);
  });
  const escala = Math.min(1, max / Math.max(img.width, img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.width * escala);
  cv.height = Math.round(img.height * escala);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  URL.revokeObjectURL(img.src);
  return await new Promise(r => cv.toBlob(r, 'image/jpeg', calidad));
}
