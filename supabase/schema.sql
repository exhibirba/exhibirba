-- =====================================================================
--  ExhibirBA · Esquema de base de datos para Supabase
--  Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
--  Se puede ejecutar más de una vez sin romper nada.
--  IMPORTANTE: creá primero tu usuario en Authentication → Users,
--  porque al final este script lo registra como administradora.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Administradoras ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  creado timestamptz not null default now()
);
alter table public.admins enable row level security;
-- (sin políticas: nadie la lee desde la web; solo la usa la función es_admin)

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Productos ----------
create table if not exists public.productos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 200),
  categoria text not null default '',
  descripcion text not null default '',
  imagenes jsonb not null default '[]'::jsonb,
  etiqueta text not null default '',
  activo boolean not null default true,
  orden integer not null default 0,
  tipo_ficha text not null default 'simple' check (tipo_ficha in ('simple','variantes')),
  precio numeric(12,2) not null default 0 check (precio >= 0),
  desc_efectivo numeric(5,2) not null default 10,
  desc_transferencia numeric(5,2) not null default 0,
  paquete_tamano integer not null default 0 check (paquete_tamano >= 0),
  precio_paquete numeric(12,2) not null default 0 check (precio_paquete >= 0),
  opciones jsonb not null default '[]'::jsonb,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.productos enable row level security;

drop policy if exists "productos_ver" on public.productos;
create policy "productos_ver" on public.productos
  for select using (activo or public.es_admin());
drop policy if exists "productos_crear" on public.productos;
create policy "productos_crear" on public.productos
  for insert to authenticated with check (public.es_admin());
drop policy if exists "productos_editar" on public.productos;
create policy "productos_editar" on public.productos
  for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "productos_borrar" on public.productos;
create policy "productos_borrar" on public.productos
  for delete to authenticated using (public.es_admin());

-- ---------- Configuración de la tienda (una sola fila) ----------
create table if not exists public.configuracion (
  id integer primary key default 1 check (id = 1),
  datos jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now()
);
alter table public.configuracion enable row level security;

drop policy if exists "config_ver" on public.configuracion;
create policy "config_ver" on public.configuracion for select using (true);
drop policy if exists "config_crear" on public.configuracion;
create policy "config_crear" on public.configuracion
  for insert to authenticated with check (public.es_admin());
drop policy if exists "config_editar" on public.configuracion;
create policy "config_editar" on public.configuracion
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

insert into public.configuracion (id, datos) values (1, '{}'::jsonb)
on conflict (id) do nothing;

-- ---------- Pedidos ----------
create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  creado timestamptz not null default now(),
  cliente_nombre text not null default '',
  cliente_email text not null,
  cliente_whatsapp text not null,
  forma_pago text not null default 'lista',
  items jsonb not null,
  total_lista numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  estado text not null default 'pendiente'
    check (estado in ('pendiente','realizado','preparando','paqueteria','enviado','entregado','cancelado')),
  pago_confirmado boolean not null default false,
  historial jsonb not null default '[]'::jsonb,
  aviso_activo boolean not null default false,
  aviso_texto text not null default '',
  nota_admin text not null default ''
);
alter table public.pedidos enable row level security;
-- Los clientes NO leen esta tabla directamente: crean y consultan pedidos
-- solo a través de las funciones de abajo. Solo la administradora la ve.
drop policy if exists "pedidos_admin_ver" on public.pedidos;
create policy "pedidos_admin_ver" on public.pedidos
  for select to authenticated using (public.es_admin());
drop policy if exists "pedidos_admin_editar" on public.pedidos;
create policy "pedidos_admin_editar" on public.pedidos
  for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "pedidos_admin_borrar" on public.pedidos;
create policy "pedidos_admin_borrar" on public.pedidos
  for delete to authenticated using (public.es_admin());

-- ---------- Crear pedido (lo usa el cliente) ----------
-- Recalcula precios en el servidor para que nadie pueda alterar el total.
create or replace function public.crear_pedido(p_items jsonb, p_cliente jsonb, p_forma_pago text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_cliente->>'email','')));
  v_wa text := regexp_replace(coalesce(p_cliente->>'whatsapp',''), '\D', '', 'g');
  v_nombre text := left(trim(coalesce(p_cliente->>'nombre','')), 120);
  v_forma text := coalesce(p_forma_pago, 'lista');
  v_item jsonb;
  v_prod public.productos;
  v_op jsonb;
  v_val jsonb;
  v_sel jsonb;
  v_sel_ok jsonb;
  v_extra numeric;
  v_paq integer;
  v_uni integer;
  v_pu numeric;
  v_pp numeric;
  v_sub_lista numeric;
  v_factor numeric;
  v_items jsonb := '[]'::jsonb;
  v_total_lista numeric := 0;
  v_total numeric := 0;
  v_codigo text;
  v_alfabeto text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i integer;
  v_ahora timestamptz := now();
begin
  if v_email !~ '^[a-z0-9._%+-]+@gmail\.com$' then
    raise exception 'Ingresá un Gmail válido (terminado en @gmail.com).';
  end if;
  if length(v_wa) < 8 or length(v_wa) > 15 then
    raise exception 'Ingresá un número de WhatsApp válido.';
  end if;
  if v_forma not in ('efectivo','transferencia','lista') then
    raise exception 'Forma de pago inválida.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El carrito está vacío.';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Demasiados productos en un mismo pedido.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_prod from public.productos
      where id = (v_item->>'producto_id')::uuid and activo;
    if not found then
      raise exception 'Uno de los productos ya no está disponible.';
    end if;

    v_paq := greatest(coalesce((v_item->>'paquetes')::integer, 0), 0);
    v_uni := greatest(coalesce((v_item->>'unidades')::integer, 0), 0);
    if v_prod.tipo_ficha <> 'variantes' or v_prod.paquete_tamano <= 0 then
      v_paq := 0;
    end if;
    if v_paq + v_uni = 0 or v_paq > 10000 or v_uni > 100000 then
      raise exception 'Cantidad inválida para %.', v_prod.nombre;
    end if;

    v_extra := 0;
    v_sel := coalesce(v_item->'seleccion', '{}'::jsonb);
    v_sel_ok := '{}'::jsonb;
    if v_prod.tipo_ficha = 'variantes' then
      for v_op in select * from jsonb_array_elements(v_prod.opciones) loop
        select val into v_val from jsonb_array_elements(v_op->'valores') as val
          where val->>'nombre' = v_sel->>(v_op->>'nombre') limit 1;
        if v_val is null then
          raise exception 'Falta elegir % en %.', v_op->>'nombre', v_prod.nombre;
        end if;
        v_extra := v_extra + coalesce((v_val->>'extra')::numeric, 0);
        v_sel_ok := v_sel_ok || jsonb_build_object(v_op->>'nombre', v_val->>'nombre');
        v_val := null;
      end loop;
    end if;

    v_pu := round(v_prod.precio + v_extra, 2);
    v_pp := case when v_paq > 0 then round(v_prod.precio_paquete + v_extra * v_prod.paquete_tamano, 2) else 0 end;
    v_sub_lista := round(v_paq * v_pp + v_uni * v_pu, 2);
    v_factor := case v_forma
      when 'efectivo' then 1 - v_prod.desc_efectivo / 100
      when 'transferencia' then 1 - v_prod.desc_transferencia / 100
      else 1 end;

    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'producto_id', v_prod.id,
      'nombre', v_prod.nombre,
      'imagen', coalesce(v_prod.imagenes->>0, ''),
      'tipo_ficha', v_prod.tipo_ficha,
      'seleccion', v_sel_ok,
      'paquetes', v_paq,
      'paquete_tamano', v_prod.paquete_tamano,
      'unidades', v_uni,
      'cantidad_total', v_paq * v_prod.paquete_tamano + v_uni,
      'precio_unitario', v_pu,
      'precio_paquete', v_pp,
      'subtotal_lista', v_sub_lista,
      'subtotal', round(v_sub_lista * v_factor, 2)
    ));
    v_total_lista := v_total_lista + v_sub_lista;
    v_total := v_total + round(v_sub_lista * v_factor, 2);
  end loop;

  loop
    v_codigo := 'EXB-';
    for i in 1..5 loop
      v_codigo := v_codigo || substr(v_alfabeto, 1 + floor(random() * length(v_alfabeto))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.pedidos where codigo = v_codigo);
  end loop;

  insert into public.pedidos (codigo, cliente_nombre, cliente_email, cliente_whatsapp,
    forma_pago, items, total_lista, total, estado, historial)
  values (v_codigo, v_nombre, v_email, v_wa, v_forma, v_items,
    round(v_total_lista, 2), round(v_total, 2), 'pendiente',
    jsonb_build_array(jsonb_build_object('estado','pendiente','fecha', v_ahora)));

  return jsonb_build_object(
    'codigo', v_codigo, 'creado', v_ahora, 'cliente_nombre', v_nombre,
    'cliente_email', v_email, 'cliente_whatsapp', v_wa, 'forma_pago', v_forma,
    'items', v_items, 'total_lista', round(v_total_lista, 2), 'total', round(v_total, 2),
    'estado', 'pendiente');
end;
$$;

-- ---------- Seguimiento (lo usa el cliente) ----------
-- Devuelve solo datos de seguimiento, y solo si coincide el contacto.
create or replace function public.seguir_pedido(p_codigo text, p_email text, p_whatsapp text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_wa text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_cod text := upper(trim(coalesce(p_codigo, '')));
  v_res jsonb;
begin
  if v_cod = '' and (v_email = '' or length(v_wa) < 8) then
    raise exception 'Sin código, ingresá tu Gmail y tu WhatsApp.';
  end if;
  if v_cod <> '' and v_email = '' and length(v_wa) < 8 then
    raise exception 'Ingresá tu Gmail o tu WhatsApp junto con el código.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'codigo', p.codigo, 'creado', p.creado, 'estado', p.estado,
      'pago_confirmado', p.pago_confirmado, 'historial', p.historial,
      'aviso_activo', p.aviso_activo, 'aviso_texto', p.aviso_texto,
      'items', p.items, 'total', p.total, 'forma_pago', p.forma_pago,
      'cliente_nombre', p.cliente_nombre
    ) order by p.creado desc), '[]'::jsonb)
  into v_res
  from (
    select * from public.pedidos p
    where
      case when v_cod <> '' then
        p.codigo = v_cod and (
          (v_email <> '' and p.cliente_email = v_email) or
          (length(v_wa) >= 8 and (p.cliente_whatsapp like '%' || right(v_wa, 8)))
        )
      else
        p.cliente_email = v_email and p.cliente_whatsapp like '%' || right(v_wa, 8)
      end
    order by p.creado desc
    limit 20
  ) p;
  return v_res;
end;
$$;

-- ---------- Permisos para la API ----------
grant usage on schema public to anon, authenticated;
grant select on public.productos, public.configuracion to anon, authenticated;
grant insert, update, delete on public.productos to authenticated;
grant insert, update on public.configuracion to authenticated;
grant select, update, delete on public.pedidos to authenticated;
revoke all on public.admins from anon, authenticated;
grant execute on function public.crear_pedido(jsonb, jsonb, text) to anon, authenticated;
grant execute on function public.seguir_pedido(text, text, text) to anon, authenticated;
grant execute on function public.es_admin() to anon, authenticated;

-- ---------- Fotos de productos (Storage) ----------
insert into storage.buckets (id, name, public)
values ('productos', 'productos', true)
on conflict (id) do nothing;

drop policy if exists "fotos_subir" on storage.objects;
create policy "fotos_subir" on storage.objects
  for insert to authenticated with check (bucket_id = 'productos' and public.es_admin());
drop policy if exists "fotos_editar" on storage.objects;
create policy "fotos_editar" on storage.objects
  for update to authenticated using (bucket_id = 'productos' and public.es_admin());
drop policy if exists "fotos_borrar" on storage.objects;
create policy "fotos_borrar" on storage.objects
  for delete to authenticated using (bucket_id = 'productos' and public.es_admin());

-- ---------- Registrar a la administradora ----------
-- Agrega como administradora a cada usuario que exista en Authentication → Users.
-- Como desactivaste los registros, la única usuaria sos vos.
insert into public.admins (user_id)
select id from auth.users
on conflict (user_id) do nothing;
