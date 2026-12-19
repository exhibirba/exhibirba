# Guía de uso · ExhibirBA

Esta guía es para vos, la administradora. Explica cómo funciona la web por fuera (lo que ve el cliente) y por dentro (lo que manejás vos).

---

## 1. El recorrido del cliente

1. **Catálogo** (`index.html`): ve los productos, busca y filtra por categoría.
2. **Ficha del producto**:
   - **Simple**: elige unidades y toca *AGREGAR AL CARRITO*.
   - **Con variantes**: debe elegir **todas** las opciones (por ejemplo MEDIDA, TIPO, HERRAJE). Si falta alguna, la web no lo deja agregar y le marca en rojo qué le falta. Puede comprar por **Paquete** y por **Unidades** a la vez; la *Cantidad* y el *Total* se calculan al instante.
3. **Carrito**: revisa el pedido, elige la **forma de pago** (efectivo, transferencia u otros) y ve el total de cada una. Completa **Gmail** y **WhatsApp** (obligatorios) y el nombre (opcional), y elige si **retira en tienda** o si es **envío a coordinar**.
4. **Confirmar pedido**: se genera un **código** (ej: `EXB-7K3Q9`) y se abre WhatsApp con un mensaje que incluye el código, cada producto con sus opciones y cantidades, el total, la forma de pago, su Gmail, su WhatsApp y el enlace de seguimiento. El cliente solo toca *Enviar*.
5. **Seguí tu pedido** (`seguimiento.html`): con el **código + Gmail o WhatsApp**, o con **Gmail + WhatsApp** si perdió el código, ve en qué etapa está su pedido.

---

## 2. Entrar al panel

- Abrí `admin.html` (también hay un enlace *Administración* al pie de la página).
- Ingresá con el correo y la contraseña que creaste en Supabase.
- Para salir, tocá **Cerrar sesión** (hacelo siempre en computadoras compartidas).

> En **modo demo** (antes de conectar Supabase) la contraseña es `demo1234` y los datos quedan solo en ese navegador.

---

## 3. Pedidos: confirmar pago y actualizar estados

El trabajo diario es así:

1. **Llega el WhatsApp** del cliente con el código del pedido.
2. Le pasás los datos de pago por WhatsApp (esto lo hacés vos, a mano).
3. El cliente te manda la **captura del comprobante**.
4. En el panel, pestaña **Pedidos**, buscá el código y abrilo.
5. Tocá **✅ Confirmar pago recibido**. El pedido pasa a **1. Pedido realizado** y se abre WhatsApp con el **comprobante de compra** ya escrito: solo tocás *Enviar*.
6. A medida que avanza, tocá **Avanzar a: …** (o directamente la etapa):
   1. Pedido realizado
   2. Preparando
   3. En paquetería
   4. Enviado
   5. Te llegó
7. **Avisale al cliente** con los botones:
   - **Enviar por Gmail**: abre tu Gmail con el mensaje ya escrito (código, estado actual y enlace de seguimiento). Solo tocás *Enviar*.
   - **Enviar por WhatsApp**: lo mismo, por WhatsApp.

### Comprobante de compra

- Lleva el **número de WhatsApp** del cliente en lugar del nombre, la **fecha** en que confirmaste el pago, el **domicilio** —*(Retira en tienda)* o *(Envío a coordinar)*—, los productos y el total.
- El mensaje incluye un enlace para verlo prolijo y **guardarlo en PDF**.
- La entrega la elige el cliente al comprar. Podés cambiarla en el pedido, en **Entrega**. En los pedidos viejos elegila vos antes de confirmar el pago.
- Para mandarlo de nuevo, abrí el pedido y tocá **Enviar comprobante por WhatsApp**.
- Dice *"Documento no válido como factura"*: no reemplaza a la factura de ARCA.
- Si cancelás el pedido, el enlace deja de funcionar.

### Aviso para el cliente (stock / pedidos personalizados)

En cada pedido podés tildar **Mostrar aviso** y escribir un mensaje, por ejemplo:

> ✅ ¡Tenemos stock de tu pedido! Lo estamos preparando especialmente para vos.

Ese aviso aparece en verde en la página de seguimiento del cliente y también se incluye en el mensaje de Gmail/WhatsApp. Tocá **Guardar aviso y nota** para guardarlo.

La **nota interna** es solo para vos (el cliente no la ve).

### Otras acciones

- **Filtro**: por defecto ves los pedidos *en curso*. Cambiá el filtro para ver entregados, cancelados o todos.
- **Buscar**: por código, Gmail, WhatsApp o nombre.
- **Actualizar**: recarga la lista para ver pedidos nuevos.
- **Cancelar pedido**: el cliente lo ve como cancelado. Se puede **reactivar**.
- **Eliminar pedido**: lo borra para siempre (no se puede deshacer).

---

## 4. Productos

Pestaña **Productos**:

- **+ Nuevo producto**: crea uno desde cero.
- **Editar**: cambia cualquier dato.
- **Duplicar**: copia un producto (ideal para crear uno parecido rápido).
- **Visible**: el interruptor verde lo muestra u oculta en la web sin borrarlo.
- **Eliminar**: lo borra para siempre.

### Datos del producto

- **Nombre**, **Categoría** (agrupa los filtros del catálogo), **Descripción**.
- **Etiqueta sobre la foto**: por ejemplo `NUEVO` u `OFERTA`. Vacío = sin etiqueta.
- **Orden en el catálogo**: los números más bajos aparecen primero.
- **Fotos**: agregá por enlace o subí desde tu computadora o celular. La **primera** es la principal; ordenalas con ◀ ▶ y quitá con ✕.

### Precios

- **Precio de lista por unidad**.
- **Descuento en efectivo (%)** y **Descuento por transferencia (%)**: la web calcula y muestra los tres precios. Abajo ves *"Así se verá"* para controlar. Un número negativo funciona como recargo.

### Tipo de ficha

- **Simple**: precio único, el cliente elige unidades.
- **Con variantes**: aparece la sección **Paquete y opciones**:
  - **Unidades por paquete** (ej: 25) y **Precio de lista del paquete**. Poné 0 unidades si no vendés por paquete.
  - **Opciones**: tocá *+ Agregar opción* y escribí el nombre (ej: `MEDIDA`). Agregá sus valores (`30 cm`, `40 cm`…).
  - **Extra por unidad (+ $)**: si un valor cuesta más (ej: 40 cm +$250), escribilo ahí. En el paquete el extra se multiplica por las unidades del paquete.
  - Si una opción tiene **un solo valor** (ej: HERRAJE: Enganche cuadrado) queda elegida sola.

Tocá **Guardar producto**. Los cambios se ven en la web al instante.

---

## 5. Stock (privado)

Pestaña **Stock**. Solo la ves vos: los clientes no ven cuánto tenés ni se les bloquea la compra.

- **Unidades disponibles**: cargá las unidades **sueltas** (un paquete x25 son 25). Los productos con variantes tienen una fila por cada combinación. Si lo dejás vacío, ese producto no se controla.
- **Avisarme cuando queden**: al llegar a ese número, la fila dice *Queda poco* y se suma al aviso de arriba.
- **Se guarda solo** al salir del casillero.
- Al **confirmar el pago** de un pedido, sus unidades se descuentan solas. Si lo **cancelás**, vuelven. Si lo **eliminás**, no vuelven: cancelalo antes si la venta no se hizo.
- En un pedido que espera el pago ves cuánto pide y cuánto tenés.

Los pedidos confirmados antes de tener esta función no descuentan stock.

---

## 6. Ganancias (privado)

Pestaña **Ganancias**. También la ves solo vos.

- **Ganancia por producto**: escribí cuánto te cuesta **cada unidad** y vas a ver cuánto ganás con cada forma de pago, por unidad y por paquete. Con *Usar en todas las variantes* copiás el costo a todas las combinaciones.
- **Ventas**: cuánto vendiste, cuánto te costó y cuánto ganaste en el mes, el mes pasado o en total, con el detalle de cada pedido pagado.
- Al confirmar un pago se guarda el costo de ese momento: si después cambia, las ganancias de ventas anteriores no se modifican.
- La ganancia es **venta menos costo del producto**. No descuenta envíos, comisiones ni impuestos.

Si cambiás el nombre de una opción o de un valor (por ejemplo `40 cm` por `40cm`), volvé a cargar su stock y su costo.

---

## 7. Configuración

Pestaña **Configuración**:

- **Nombre de la tienda** y **eslogan**.
- **WhatsApp de ventas**: el número que recibe los pedidos. Podés escribirlo como `11 2345 6789`; abajo te muestra cómo queda. Mientras esté vacío, el cliente tiene que elegir tu contacto al abrir WhatsApp.
- **Portada y menú**: el título grande, el texto, los dos botones, los sellos (★ y ✓), la marca de arriba y dos accesos del menú. Si dejás uno vacío, no se muestra. Los accesos buscan esa misma palabra en tus productos.
- **MEDIOS DE PAGO** y **MEDIOS DE ENVÍO**: los textos de los desplegables de cada ficha.
- **Aviso de stock por defecto**: el texto que aparece al activar el aviso en un pedido.
- **Descuentos por defecto** para los productos nuevos.

---

## 8. Preguntas frecuentes

**¿Dónde se guardan los datos?** En Supabase (tu base de datos en la nube). GitHub Pages solo muestra la web.

**¿Alguien más puede entrar al panel?** No. Desactivaste los registros en Supabase y solo tu usuario figura como administradora.

**Olvidé mi contraseña.** Entrá a supabase.com → tu proyecto → *Authentication → Users*, tocá tu usuario y enviá un correo de recuperación (o creá una nueva contraseña desde ahí).

**¿Puede un cliente cambiar el precio?** No. El total se recalcula en el servidor con los precios cargados por vos.

**¿El plan gratis de Supabase alcanza?** Sí, de sobra para empezar. Un detalle: si el proyecto pasa **7 días sin ninguna visita**, Supabase lo pausa; se reactiva desde su panel con un clic.
