# ExhibirBA · Catálogo y pedidos por WhatsApp

Web de la mueblería: catálogo, fichas de producto (simple y con variantes), carrito, pedidos por WhatsApp, seguimiento del pedido y panel de administración.

- **Sitio:** https://exhibirba.github.io/exhibirba/
- **Panel de administración:** https://exhibirba.github.io/exhibirba/admin.html
- **Guía de uso para la administradora:** [GUIA-DE-USO.md](GUIA-DE-USO.md)

## Cómo está hecho

- HTML, CSS y JavaScript sin paso de compilación: GitHub Pages lo publica tal cual.
- **Supabase** guarda productos, pedidos y configuración, maneja el inicio de sesión y las fotos.
- Sin la clave de Supabase la web funciona en **modo demo** (datos solo en el navegador).

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Catálogo |
| `producto.html` | Ficha de producto (simple o con variantes) |
| `carrito.html` | Carrito, datos del cliente y envío del pedido por WhatsApp |
| `comprobante.html` | Comprobante de compra para ver o guardar en PDF (desde el enlace que recibe el cliente) |
| `seguimiento.html` | El cliente consulta el estado de su pedido |
| `admin.html` | Panel: pedidos, productos, stock, ganancias y configuración |
| `js/config.js` | URL y clave **pública** de Supabase |
| `supabase/schema.sql` | Tablas, reglas de seguridad y funciones de la base de datos |

## Conectar Supabase (una sola vez)

1. En Supabase: **Authentication → Sign In / Providers →** desactivar *Allow new users to sign up*.
2. **Authentication → Users → Add user → Create new user** (tu correo y contraseña, *Auto Confirm User* tildado).
3. **SQL Editor → New query →** pegar todo `supabase/schema.sql` → **Run**.
4. Copiar la *Publishable key* (o *anon public*) en `js/config.js` → `SUPABASE_KEY`.
5. Entrar a `admin.html` → **Productos → Cargar productos de ejemplo** (opcional).

> Nunca pongas en el repositorio la *secret key* ni la *service_role key*.

## Seguridad

- Las reglas de la base (RLS) permiten que cualquiera vea el catálogo y cree pedidos, pero **solo la administradora** edita productos, ve pedidos y cambia estados.
- El stock y los costos están en una tabla aparte (`inventario`) que solo puede leer la administradora.
- Los precios del pedido se **recalculan en el servidor**: nadie puede alterar el total desde el navegador.
- El seguimiento solo muestra un pedido si coinciden el código y el Gmail o WhatsApp del cliente.

## Fotos de ejemplo

Fotos de [Pexels](https://www.pexels.com/license/) (uso gratuito). Reemplazalas por fotos propias desde el panel.

## Probar en tu computadora

Cualquier servidor estático sirve (los módulos de JavaScript no funcionan abriendo el archivo con doble clic), por ejemplo la extensión *Live Server* de VS Code.
