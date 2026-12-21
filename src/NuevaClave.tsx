import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "./supabase";
import { hayRecuperacion, recuperacionInicial, terminarRecuperacion } from "./recuperacion";
import FormularioClave from "./FormularioClave";
import Cargando from "./Cargando";
import { Marca } from "./ui";

type Fase = "comprobando" | "lista" | "caducado" | "invalida" | "hecho";

/** Pantalla a la que llega quien pulsa el enlace del correo «¿Olvidaste tu clave?». */
export default function NuevaClave() {
  const [fase, setFase] = useState<Fase>("comprobando");
  const navegar = useNavigate();

  useEffect(() => {
    let vivo = true;
    (async () => {
      const r = recuperacionInicial;
      if (r?.tipo === "error") return vivo && setFase(r.motivo === "caducado" ? "caducado" : "invalida");
      if (r?.tipo === "sesion") {
        const { error } = await supabase.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token });
        return vivo && setFase(error ? "caducado" : "lista");
      }
      // Si se recarga la página, la sesión del enlace sigue guardada.
      const { data } = await supabase.auth.getSession();
      if (vivo) setFase(hayRecuperacion() && data.session ? "lista" : "invalida");
    })();
    return () => {
      vivo = false;
    };
  }, []);

  if (fase === "comprobando") return <Cargando />;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <Marca className="mx-auto mb-4 h-16 w-16" />
          <p className="sobretitulo">Acceso del equipo</p>
          <h1 className="titulo-pagina mt-1">Elige tu clave nueva</h1>
        </div>

        <div className="tarjeta p-6">
          {fase === "lista" && (
            <FormularioClave
              pedirActual={false}
              alTerminar={() => {
                terminarRecuperacion();
                setFase("hecho");
                window.setTimeout(() => navegar("/panel", { replace: true }), 1800);
              }}
            />
          )}
          {fase === "hecho" && <p role="status" className="aviso aviso-ok">Listo, tu clave ha cambiado. Entrando…</p>}
          {(fase === "caducado" || fase === "invalida") && (
            <div className="space-y-4">
              <p role="alert" className="aviso aviso-alerta">
                {fase === "caducado"
                  ? "Este enlace ha caducado o ya se usó. Los enlaces valen solo un rato y una vez."
                  : "Este enlace no es válido."}
              </p>
              <Link to="/login" className="btn btn-primario w-full" onClick={terminarRecuperacion}>
                Volver y pedir otro enlace
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}