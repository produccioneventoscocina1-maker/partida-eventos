# Partida Eventos

Aplicación web para gestionar y automatizar el trabajo de la partida de Eventos del hotel:
hojas de producción a partir de las órdenes de servicio, pedidos a proveedores, recetas y manuales.

**Estado: Fase 0 (cimientos).** Inicio de sesión, roles (administrador y cocinero) y gestión de usuarios.
El resto de módulos llegan por fases (ver el panel de la aplicación).

## Cómo funciona
- Es una web estática (React + Vite + Tailwind) que se publica en **GitHub Pages**.
- Se conecta directamente a **Supabase** (base de datos, autenticación y archivos).
- Los permisos están protegidos en la base de datos (RLS), no solo en la interfaz.
- `src/config.ts` contiene la URL y la *publishable key* de Supabase: son datos públicos por diseño.
  **Nunca** escribas ahí la *secret key* ni la contraseña de la base de datos.

## Carpetas
- `src/` código de la aplicación
- `sql/` scripts para ejecutar en el SQL Editor de Supabase
- `.github/workflows/pages.yml` publica la web automáticamente en cada cambio

## Publicación
La web se publica sola desde la rama `main` mediante GitHub Actions
(*Settings → Pages → Source: GitHub Actions*).

## Trabajar en local (opcional)
```bash
npm install
npm run dev
```
