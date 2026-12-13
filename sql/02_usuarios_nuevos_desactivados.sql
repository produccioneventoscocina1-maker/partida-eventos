-- =====================================================================
-- 02 - Seguridad: los usuarios nuevos nacen DESACTIVADOS
--
-- Por que: la web sera publica y la "publishable key" es visible. Si alguien
-- consiguiera registrarse, su cuenta no tendria acceso a nada hasta que el
-- administrador la active desde la pantalla "Usuarios".
--
-- Como ejecutarlo: SQL Editor -> New query -> pegar todo -> Run.
-- Se puede ejecutar mas de una vez. No afecta a los usuarios que ya existen.
-- =====================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, nombre, activo)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nombre', new.email), false)
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Comprobacion: debe mostrar tu usuario administrador como activo.
select email, rol, activo from public.profiles order by created_at;
