import { useState } from "react";
import { useAuth } from "./auth";
import FormularioClave from "./FormularioClave";
import { Cabecera } from "./ui";

/** «Mi cuenta»: datos de quien ha entrado y cambio de clave. */
export default function Cuenta() {
  const { perfil, session } = useAuth();
  const [hecho, setHecho] = useState(false);
  const email = perfil?.email ?? session?.user.email ?? null;

  return (
    <div className="space-y-6">
      <Cabecera sobre="Tu perfil" titulo="Mi cuenta" />

      <section className="tarjeta p-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div><dt className="etiqueta">Nombre</dt><dd className="mt-1">{perfil?.nombre ?? "—"}</dd></div>
          <div><dt className="etiqueta">Correo</dt><dd className="mt-1 break-all">{email ?? "—"}</dd></div>
          <div><dt className="etiqueta">Puesto</dt><dd className="mt-1">{perfil?.rol === "admin" ? "Administrador" : "Cocinero"}</dd></div>
        </dl>
      </section>

      <section className="tarjeta max-w-md p-5">
        <h2 className="text-lg font-bold">Cambiar mi clave</h2>
        <p className="mb-4 mt-1 text-sm text-stone-600">Escribe la clave de ahora y la nueva dos veces.</p>
        {hecho && <p role="status" className="aviso aviso-ok mb-4">Tu clave se ha cambiado.</p>}
        <FormularioClave
          key={String(hecho)}
          pedirActual
          email={email}
          textoBoton="Cambiar mi clave"
          alTerminar={() => setHecho(true)}
        />
      </section>
    </div>
  );
}