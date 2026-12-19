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
  const marca = esc(cfg.marca || cfg.nombre_tienda || 'ExhibirBA');
  const wa = numeroWa(cfg.whatsapp_vendedor);
  const acceso = t => t?.trim() ? `<a href="index.html?buscar=${encodeURIComponent(t.trim())}#grilla">${esc(t)}</a>` : '';
  document.title = document.title.replace('ExhibirBA', cfg.nombre_tienda || 'ExhibirBA');

  const header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML = `
    ${MODO === 'demo' ? '<div class="demo-banner">Modo demo: los datos se guardan solo en este navegador.</div>' : ''}
    <div class="container header-inner">
      <a class="logo" href="index.html">
        <span class="logo-letra" aria-hidden="true">${esc((cfg.marca || cfg.nombre_tienda || "E").trim().charAt(0))}</span>
        <span>${marca}${nombre === marca ? '' : `<small>${nombre}</small>`}</span>
      </a>
      <nav class="nav" id="menu">
        <a href="index.html" class="${activo === 'catalogo' ? 'activo' : ''}">Inicio</a>
        <a href="index.html#grilla">Catálogo</a>
        ${acceso(cfg.menu_1)}
        ${acceso(cfg.menu_2)}
        ${wa ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        <a href="seguimiento.html" class="${activo === 'seguimiento' ? 'activo' : ''}">Seguí tu pedido</a>
      </nav>
      <a href="carrito.html" class="nav-carrito ${activo === 'carrito' ? 'activo' : ''}">Carrito <span class="badge" id="contador-carrito">0</span></a>
      <button class="menu-boton" type="button" aria-label="Menú" aria-controls="menu" aria-expanded="false">☰</button>
    </div>`;
  document.body.prepend(header);
  const boton = header.querySelector('.menu-boton');
  const abrir = si => { header.classList.toggle('menu-abierto', si); boton.setAttribute('aria-expanded', si); };
  boton.addEventListener('click', () => abrir(!header.classList.contains('menu-abierto')));
  header.querySelector('.nav').addEventListener('click', () => abrir(false));

  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML = `<div class="container footer-inner">
      <span>© ${new Date().getFullYear()} ${nombre}</span>
      <span>${esc(cfg.eslogan || '')}</span>
      <a href="admin.html" class="link-admin">Administración</a>
    </div>`;
  document.body.append(footer);

  if (wa && activo !== 'admin') {
    const flotante = document.createElement('a');
    flotante.className = 'wa-flotante';
    flotante.href = `https://wa.me/${wa}`;
    flotante.target = '_blank';
    flotante.rel = 'noopener';
    flotante.setAttribute('aria-label', 'Escribinos por WhatsApp');
    flotante.innerHTML = ICONOS.wa;
    document.body.append(flotante);
  }

  const actualizar = () => { const c = $('#contador-carrito'); if (c) c.textContent = carrito.cantidad(); };
  actualizar();
  document.addEventListener('carrito', actualizar);
  window.addEventListener('storage', actualizar);
  return cfg;
}
