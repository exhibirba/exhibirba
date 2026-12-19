// Datos de ejemplo genéricos. Fotos de Pexels (licencia gratuita: https://www.pexels.com/license/).

const px = id => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1000`;
const fotos = (...ids) => ids.map(px);

export const CONFIG_DEFECTO = {
  nombre_tienda: 'ExhibirBA',
  eslogan: 'Muebles y exhibidores para tu casa y tu local',
  whatsapp_vendedor: '',
  marca: 'ExhibirBA',
  menu_1: 'Percheros',
  menu_2: 'Maniquíes',
  hero_titulo: 'El arte de exhibir tu marca',
  hero_texto: 'Equipamiento comercial de alta calidad para locales, boutiques y showrooms.',
  hero_boton: 'Catálogo exclusivo',
  hero_boton_wa: 'Hablar con un asesor',
  hero_sello_1: 'Calidad industrial',
  hero_sello_2: 'Entrega inmediata',
  texto_medios_pago:
    'Efectivo en el local: precio con descuento.\nTransferencia bancaria: te pasamos los datos por WhatsApp al confirmar el pedido.\nOtros medios: consultanos por WhatsApp.',
  texto_medios_envio:
    'Retiro en el local sin cargo.\nEnvíos a todo el país por transporte o correo: el costo se calcula según destino y se coordina por WhatsApp.',
  aviso_stock_defecto: '✅ ¡Tenemos stock de tu pedido! Lo estamos preparando especialmente para vos.',
  desc_efectivo_defecto: 10,
  desc_transferencia_defecto: 5,
};

const simple = (o) => ({
  tipo_ficha: 'simple', etiqueta: '', activo: true, desc_efectivo: 10, desc_transferencia: 5,
  paquete_tamano: 0, precio_paquete: 0, opciones: [], ...o,
});
const variantes = (o) => ({ ...simple({}), tipo_ficha: 'variantes', ...o });
const op = (nombre, ...valores) => ({
  nombre,
  valores: valores.map(v => (Array.isArray(v) ? { nombre: v[0], extra: v[1] } : { nombre: v, extra: 0 })),
});

export const SEED_PRODUCTOS = [
  variantes({
    nombre: 'Percheros - ménsula', categoria: 'Exhibición', etiqueta: 'NUEVO', orden: 1,
    precio: 1600, paquete_tamano: 25, precio_paquete: 35990,
    descripcion: 'Perchero tipo ménsula de acero para exhibir prendas en pared. Terminación pintura epoxi negra.\nSe vende por unidad o por paquete de 25 unidades.',
    imagenes: fotos(38725621, 36687857, 10860576, 16470015),
    opciones: [op('MEDIDA', '30 cm', ['40 cm', 250]), op('TIPO', 'Inclinado', 'Recto'), op('HERRAJE', 'Enganche cuadrado')],
  }),
  variantes({
    nombre: 'Estante flotante', categoria: 'Exhibición', orden: 2,
    precio: 18500, paquete_tamano: 10, precio_paquete: 170000,
    descripcion: 'Estante flotante de MDF con soporte oculto. Ideal para living, cocina o vidrieras.',
    imagenes: fotos(35266315, 14176327, 31979037),
    opciones: [op('MEDIDA', '60 cm', ['80 cm', 3500], ['100 cm', 6500]), op('COLOR', 'Blanco', 'Negro', ['Roble', 2000])],
  }),
  variantes({
    nombre: 'Rack exhibidor de ropa', categoria: 'Exhibición', orden: 3,
    precio: 89000,
    descripcion: 'Rack metálico con ruedas para exhibir ropa. Estructura reforzada, fácil de armar.',
    imagenes: fotos(5531711, 26292716, 3965545),
    opciones: [op('MEDIDA', '1 m', ['1,5 m', 18000]), op('COLOR', 'Negro', 'Blanco', ['Cromado', 9000])],
  }),
  variantes({
    nombre: 'Ganchos de pared', categoria: 'Exhibición', orden: 4,
    precio: 2200, paquete_tamano: 50, precio_paquete: 95000,
    descripcion: 'Ganchos metálicos para pared, para colgar abrigos, carteras o mercadería.',
    imagenes: fotos(7790205, 2813366),
    opciones: [op('TIPO', 'Simple', ['Doble', 600]), op('TERMINACIÓN', 'Negro mate', ['Dorado', 400])],
  }),
  variantes({
    nombre: 'Barral exhibidor de pared', categoria: 'Exhibición', orden: 5,
    precio: 14500, paquete_tamano: 10, precio_paquete: 135000,
    descripcion: 'Barral de caño de acero con ménsulas, para exhibición de prendas en pared.',
    imagenes: fotos(11911863, 12191199, 9393922),
    opciones: [op('MEDIDA', '60 cm', ['90 cm', 2500], ['120 cm', 5000]), op('HERRAJE', 'Ménsula recta', 'Ménsula inclinada')],
  }),
  simple({ nombre: 'Perchero de pie', categoria: 'Exhibición', orden: 6, precio: 42000,
    descripcion: 'Perchero de pie de madera maciza con 8 ganchos. Altura 1,75 m.', imagenes: fotos(10838789, 15945663) }),
  simple({ nombre: 'Estantería hexagonal', categoria: 'Exhibición', orden: 7, precio: 38000,
    descripcion: 'Set de 3 estantes hexagonales de madera para pared.', imagenes: fotos(5707426, 20727696) }),

  simple({ nombre: 'Sofá 3 cuerpos gris', categoria: 'Living', etiqueta: 'NUEVO', orden: 10, precio: 650000,
    descripcion: 'Sofá de 3 cuerpos tapizado en tela antimanchas gris. Medidas: 210 x 90 x 85 cm.', imagenes: fotos(4857775, 1239298, 4112598) }),
  simple({ nombre: 'Sofá 2 cuerpos azul', categoria: 'Living', orden: 11, precio: 520000,
    descripcion: 'Sofá de 2 cuerpos tapizado en pana azul. Medidas: 160 x 85 x 80 cm.', imagenes: fotos(30386991, 33349413) }),
  simple({ nombre: 'Sillón individual tapizado', categoria: 'Living', orden: 12, precio: 280000,
    descripcion: 'Sillón individual con patas de madera y almohadón incluido.', imagenes: fotos(7195580, 18258470, 2079246) }),
  simple({ nombre: 'Mesa ratona de madera', categoria: 'Living', orden: 13, precio: 125000,
    descripcion: 'Mesa ratona de madera maciza. Medidas: 100 x 55 x 42 cm.', imagenes: fotos(4469171, 7018400, 6580416) }),
  simple({ nombre: 'Biblioteca de madera', categoria: 'Living', orden: 14, precio: 210000,
    descripcion: 'Biblioteca de 5 estantes en madera. Medidas: 80 x 30 x 180 cm.', imagenes: fotos(8045884, 7643400, 1565245) }),

  simple({ nombre: 'Mesa de comedor roble 160 cm', categoria: 'Comedor', orden: 20, precio: 390000,
    descripcion: 'Mesa de comedor de roble para 6 personas. Medidas: 160 x 90 x 76 cm.', imagenes: fotos(7538106, 13097272, 2995012) }),
  simple({ nombre: 'Silla de madera', categoria: 'Comedor', orden: 21, precio: 58000,
    descripcion: 'Silla de madera maciza con respaldo curvo.', imagenes: fotos(29917912, 3964691, 7480783) }),
  simple({ nombre: 'Juego de comedor 4 sillas', categoria: 'Comedor', orden: 22, precio: 590000,
    descripcion: 'Mesa de 120 cm más 4 sillas de madera.', imagenes: fotos(37895915, 5444186) }),

  simple({ nombre: 'Cama 2 plazas', categoria: 'Dormitorio', orden: 30, precio: 460000,
    descripcion: 'Base de cama de 2 plazas con respaldo tapizado. No incluye colchón.', imagenes: fotos(8135505, 6207451, 4682136) }),
  simple({ nombre: 'Cama 1 plaza', categoria: 'Dormitorio', orden: 31, precio: 230000,
    descripcion: 'Cama de 1 plaza de madera. No incluye colchón.', imagenes: fotos(37460682, 8583606) }),
  simple({ nombre: 'Mesa de luz con cajón', categoria: 'Dormitorio', orden: 32, precio: 72000,
    descripcion: 'Mesa de luz de madera con un cajón y estante inferior.', imagenes: fotos(4440214, 4440215, 1024611) }),
  simple({ nombre: 'Respaldo de cama de madera', categoria: 'Dormitorio', orden: 33, precio: 98000,
    descripcion: 'Respaldo de madera para cama de 2 plazas.', imagenes: fotos(8680881, 15743375) }),

  simple({ nombre: 'Escritorio de madera', categoria: 'Oficina', orden: 40, precio: 175000,
    descripcion: 'Escritorio de madera de 120 x 60 cm con pasacables.', imagenes: fotos(6265942, 19165510, 265101) }),
  simple({ nombre: 'Silla de oficina', categoria: 'Oficina', orden: 41, precio: 145000,
    descripcion: 'Silla de oficina ergonómica con ruedas y altura regulable.', imagenes: fotos(5483245, 7652511) }),
  simple({ nombre: 'Mesa de reunión', categoria: 'Oficina', orden: 42, precio: 420000,
    descripcion: 'Mesa de reunión para 8 personas. Medidas: 240 x 100 cm.', imagenes: fotos(12703090, 9300765) }),
];
