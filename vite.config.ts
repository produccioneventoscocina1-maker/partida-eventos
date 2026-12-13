import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// base "./" hace que la web funcione en cualquier dirección de GitHub Pages
// (por ejemplo https://usuario.github.io/partida-eventos/).
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
});
