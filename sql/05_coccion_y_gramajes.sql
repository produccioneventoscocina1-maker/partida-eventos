-- Fichas técnicas → Gramajes y Cocción.
-- Leen todos los usuarios activos; solo el administrador añade, cambia o borra.
create table if not exists public.coccion (
  id uuid primary key default gen_random_uuid(),
  producto text not null check (btrim(producto) <> ''),
  temperatura integer check (temperatura > 0),
  min_sin_aire numeric check (min_sin_aire > 0),
  min_con_aire numeric check (min_con_aire > 0),
  nota text,
  created_at timestamptz not null default now()
);

create table if not exists public.gramajes (
  id uuid primary key default gen_random_uuid(),
  producto text not null check (btrim(producto) <> ''),
  gramos numeric not null check (gramos > 0),
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.coccion, public.gramajes to authenticated;

alter table public.coccion enable row level security;
alter table public.gramajes enable row level security;

create policy admin_total on public.coccion for all to authenticated
  using (es_admin()) with check (es_admin());
create policy lectura_activos on public.coccion for select to authenticated
  using (es_usuario_activo());
create policy admin_total on public.gramajes for all to authenticated
  using (es_admin()) with check (es_admin());
create policy lectura_activos on public.gramajes for select to authenticated
  using (es_usuario_activo());

-- Galletas, según la hoja de horneado de la partida.
insert into public.coccion (producto, temperatura, min_sin_aire, min_con_aire)
select 'Galletas', 165, 15, 5
where not exists (select 1 from public.coccion where producto = 'Galletas');

-- Primeros gramajes por pieza.
insert into public.gramajes (producto, gramos)
select v.producto, v.gramos
from (values ('Keftas', 25), ('Mini hamburguesa de carne', 30), ('Mini albóndigas de carne', 20), ('Humus', 50)) as v(producto, gramos)
where not exists (select 1 from public.gramajes g where g.producto = v.producto);

-- Alérgenos de cada receta. Vacío (null) = sin revisar; lista vacía = revisado, no lleva ninguno.
alter table public.recetas add column if not exists alergenos text[];
