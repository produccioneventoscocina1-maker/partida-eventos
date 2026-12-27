import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import "./recuperacion"; // debe ir primero: lee el enlace del correo antes de que arranque el enrutador
import "./index.css";
import App from "./App";
import AvisoVersion from "./AvisoVersion";
import { AuthProvider } from "./auth";
import { ConfirmarHost } from "./confirmar";

// Guarda la propia web en el dispositivo para que abra sin conexión (solo en la web publicada).
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

// HashRouter: las direcciones llevan "#/" (p. ej. .../#/panel). Es lo que permite
// que GitHub Pages sirva la web sin configurar redirecciones en un servidor.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <AuthProvider>
        <App />
        <ConfirmarHost />
        <AvisoVersion />
      </AuthProvider>
    </HashRouter>
  </StrictMode>,
);
