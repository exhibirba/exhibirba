// Carrito guardado en el navegador del cliente.
const KEY = 'exb_carrito';

export const carrito = {
  items() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } },
  guardar(items) { localStorage.setItem(KEY, JSON.stringify(items)); document.dispatchEvent(new Event('carrito')); },
  agregar({ producto_id, seleccion = {}, paquetes = 0, unidades = 0 }) {
    const items = this.items();
    const clave = JSON.stringify([producto_id, seleccion]);
    const ex = items.find(i => JSON.stringify([i.producto_id, i.seleccion]) === clave);
    if (ex) { ex.paquetes += paquetes; ex.unidades += unidades; }
    else items.push({ producto_id, seleccion, paquetes, unidades });
    this.guardar(items);
  },
  actualizar(i, cambios) { const items = this.items(); Object.assign(items[i], cambios); this.guardar(items); },
  quitar(i) { const items = this.items(); items.splice(i, 1); this.guardar(items); },
  vaciar() { this.guardar([]); },
  cantidad() { return this.items().length; },
};
