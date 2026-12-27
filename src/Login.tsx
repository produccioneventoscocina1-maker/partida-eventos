import { useState, type FormEvent } from "react";
import CampoClave from "./CampoClave";
import { supabase } from "./supabase";
import { Icono, Marca } from "./ui";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [olvido, setOlvido] = useState(false); // pantalla «¿Olvidaste tu clave?»
  const [enviado, setEnviado] = useState(false);

  async function pedirEnlace(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    // El enlace del correo vuelve a esta misma web (la dirección debe estar permitida en Supabase).
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + window.location.pathname,
    });
    setEnviando(false);
    if (error && /rate|seconds/i.test(error.message)) {
      setError("Ya se ha pedido un enlace hace poco. Espera un minuto e inténtalo de nuevo.");
    } else if (error) {
      setError("No se ha podido enviar el correo. Inténtalo de nuevo o pídele ayuda al administrador.");
    } else {
      setEnviado(true); // se muestra lo mismo exista o no el correo, para no revelar quién tiene cuenta
    }
  }

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setEnviando(false);
    if (error) {
      setError(
        error.message.toLowerCase().includes("invalid login")
          ? "El correo o la contraseña no son correctos."
          : "No se ha podido iniciar sesión. Inténtalo de nuevo.",
      );
    }
    // Si todo va bien, la sesión cambia y la aplicación te lleva al panel sola.
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-bosque-900 p-12 text-crema lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute -bottom-40 -right-32 h-[30rem] w-[30rem] rounded-full border-[48px] border-white/5" />
        <div className="flex items-center gap-3">
          <Marca className="h-12 w-12" />
          <span className="font-serif text-xl font-bold">Partida Eventos</span>
        </div>
        <div className="max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cobre-300">Cocina profesional</p>
          <h2 className="mt-3 text-4xl font-bold leading-tight text-white">Producción, fichas y pedidos en un mismo sitio.</h2>
          <ul className="mt-7 space-y-3 text-sm text-bosque-200">
            {([["coffee", "Hojas de coffee con checklist por servicio"], ["fichas", "Fichas técnicas calculadas por raciones"], ["hojas", "Hojas de producción a partir de las órdenes"]] as const).map(([icono, texto]) => (
              <li key={texto} className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-cobre-300"><Icono nombre={icono} /></span>
                {texto}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-bosque-300">Uso interno del equipo de cocina.</p>
      </section>

      <section className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-7 text-center">
            <Marca className="mx-auto mb-4 h-16 w-16 lg:hidden" />
            <p className="sobretitulo">Acceso del equipo</p>
            <h1 className="titulo-pagina mt-1">Partida Eventos</h1>
            <p className="mt-1.5 text-sm text-stone-500">{olvido ? "Te enviamos un enlace para elegir otra clave" : "Inicia sesión para continuar"}</p>
          </div>

          {olvido ? (
            <form onSubmit={pedirEnlace} className="tarjeta space-y-4 p-6">
              {error && <p role="alert" className="aviso aviso-error">{error}</p>}
              {enviado ? (
                <p role="status" className="aviso aviso-ok">
                  Si ese correo tiene cuenta, en unos minutos te llegará un enlace para elegir una clave nueva. Mira también en spam.
                </p>
              ) : (
                <>
                  <label className="etiqueta">
                    Correo electrónico
                    <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="campo" />
                  </label>
                  <button type="submit" disabled={enviando} className="btn btn-primario w-full">
                    {enviando ? "Enviando…" : "Enviarme el enlace"}
                  </button>
                </>
              )}
              <button type="button" onClick={() => { setOlvido(false); setEnviado(false); setError(null); }} className="btn w-full">
                Volver a entrar
              </button>
            </form>
          ) : (
          <form onSubmit={entrar} className="tarjeta space-y-4 p-6">
            {error && (
              <p role="alert" className="aviso aviso-error">{error}</p>
            )}

            <label className="etiqueta">
              Correo electrónico
              <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="campo" />
            </label>

            <label className="etiqueta">
              Contraseña
              <CampoClave autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>

            <button type="submit" disabled={enviando} className="btn btn-primario w-full">
              {enviando ? "Entrando…" : "Entrar"}
            </button>
            <button type="button" onClick={() => { setOlvido(true); setError(null); }} className="block min-h-11 w-full text-center text-sm font-bold text-bosque-700 underline underline-offset-2 hover:text-bosque-900">
              ¿Olvidaste tu clave?
            </button>
          </form>
          )}

          <p className="mt-6 text-center text-xs text-stone-500">¿No tienes acceso? Pídeselo al administrador.</p>
        </div>
      </section>
    </main>
  );
}
