import { useState, type FormEvent } from "react";
import { supabase } from "./supabase";
import { Icono, Marca } from "./ui";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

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
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-cobre-300">Cocina profesional</p>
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
            <p className="mt-1.5 text-sm text-stone-500">Inicia sesión para continuar</p>
          </div>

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
              <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="campo" />
            </label>

            <button type="submit" disabled={enviando} className="btn btn-primario w-full">
              {enviando ? "Entrando…" : "Entrar"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-stone-500">¿No tienes acceso? Pídeselo al administrador.</p>
        </div>
      </section>
    </main>
  );
}
