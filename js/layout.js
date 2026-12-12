// Encabezado, pie y botón flotante de WhatsApp comunes a todas las páginas.
import { db, MODO } from './db.js';
import { carrito } from './cart.js';
import { $, esc, ICONOS, numeroWa } from './util.js';

let _config;
export async function config() {
  if (!_config) {
    try { _config = await db.obtenerConfig(); }
    catch (e) { console.error(e); _config = (await import('./seed.js')).CONFIG_DEFECTO; }
  }
  return _config;
}

export async function montarLayout(activo = '') {
  const cfg = await config();
  const nombre = esc(cfg.nombre_tienda || 'ExhibirBA');
  document.title = document.title.replace('ExhibirBA', cfg.nombre_tienda || 'ExhibirBA');

  const header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML = `
    ${MODO === 'demo' ? '<div class="demo-banner">Modo demo: los datos se guardan solo en este navegador.</div>' : ''}
    <div class="container header-inner">
      <a class="logo" href="index.html">${nombre}</a>
      <nav class="nav">
        <a href="index.html" class="${activo === 'catalogo' ? 'activo' : ''}">Catálogo</a>
        <a href="seguimiento.html" class="${activo === 'seguimiento' ? 'activo' : ''}">Seguí tu pedido</a>
        <a href="carrito.html" class="nav-carrito ${activo === 'carrito' ? 'activo' : ''}">Carrito <span class="badge" id="contador-carrito">0</span></a>
      </nav>
    </div>`;
  document.body.prepend(header);

  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML = `<div class="container footer-inner">
      <span>© ${new Date().getFullYear()} ${nombre}</span>
      <span>${esc(cfg.eslogan || '')}</span>
      <a href="admin.html" class="link-admin">Administración</a>
    </div>`;
  document.body.append(footer);

  if (numeroWa(cfg.whatsapp_vendedor) && activo !== 'admin') {
    const wa = document.createElement('a');
    wa.className = 'wa-flotante';
    wa.href = `https://wa.me/${numeroWa(cfg.whatsapp_vendedor)}`;
    wa.target = '_blank';
    wa.rel = 'noopener';
    wa.setAttribute('aria-label', 'Escribinos por WhatsApp');
    wa.innerHTML = ICONOS.wa;
    document.body.append(wa);
  }

  const actualizar = () => { const c = $('#contador-carrito'); if (c) c.textContent = carrito.cantidad(); };
  actualizar();
  document.addEventListener('carrito', actualizar);
  window.addEventListener('storage', actualizar);
  return cfg;
}
