-- =====================================================================
-- 04 - Los cocineros pueden CONSULTAR los menus (nombres y cantidades).
-- Solo el administrador puede crearlos, cambiarlos o borrarlos.
-- Se puede ejecutar mas de una vez.
-- =====================================================================
drop policy if exists lectura_activos on public.menus;
create policy lectura_activos on public.menus
  for select to authenticated using (public.es_usuario_activo());

drop policy if exists lectura_activos on public.menu_lineas;
create policy lectura_activos on public.menu_lineas
  for select to authenticated using (public.es_usuario_activo());

-- Comprobacion: debe salir una fila por cada tabla con su politica de lectura
select tablename, policyname from pg_policies
where schemaname = 'public' and tablename in ('menus', 'menu_lineas') order by 1, 2;
