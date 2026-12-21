import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Layout from "./Layout";
import Cargando from "./Cargando";
import Login from "./Login";
import Panel from "./Panel";
import Usuarios from "./Usuarios";
import OrdenesServicio from "./OrdenesServicio";
import HojasProduccion from "./HojasProduccion";
import Coffee from "./Coffee";
import Fichas from "./Fichas";
import Mesas from "./Mesas";
import NuevaClave from "./NuevaClave";
import Cuenta from "./Cuenta";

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
      <Route path="/nueva-clave" element={<NuevaClave />} />
      <Route element={<Protegida />}>
        <Route element={<Layout />}>
          <Route path="/panel" element={<Panel />} />
          <Route path="/hojas" element={<HojasProduccion />} />
          <Route path="/coffee" element={<Coffee />} />
          <Route path="/mesas/:seccion?" element={<Mesas />} />
          <Route path="/fichas" element={<Fichas />} />
          <Route path="/cuenta" element={<Cuenta />} />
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
