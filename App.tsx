import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Layout from "./components/Layout";
import Cargando from "./components/Cargando";
import Login from "./pages/Login";
import Panel from "./pages/Panel";
import Usuarios from "./pages/Usuarios";
import OrdenesServicio from "./pages/OrdenesServicio";

// Rutas que exigen sesión iniciada.
function Protegida() {
  const { cargando, session } = useAuth();
  if (cargando) return <Cargando />;
  if (!session) return <Navigate to="/login" replace />;
  return <Outlet />;
}

// Rutas solo para administradores (además, la base de datos lo exige por su cuenta).
function SoloAdmin() {
  const { perfil } = useAuth();
  if (perfil?.rol !== "admin") return <Navigate to="/panel" replace />;
  return <Outlet />;
}

export default function App() {
  const { cargando, session } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={cargando ? <Cargando /> : session ? <Navigate to="/panel" replace /> : <Login />}
      />
      <Route element={<Protegida />}>
        <Route element={<Layout />}>
          <Route path="/panel" element={<Panel />} />
          <Route element={<SoloAdmin />}>
            <Route path="/admin/ordenes" element={<OrdenesServicio />} />
            <Route path="/admin/usuarios" element={<Usuarios />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/panel" replace />} />
    </Routes>
  );
}
