import { useState, type FormEvent } from "react";
import { supabase } from "../supabase";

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
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-900 text-lg font-semibold text-white">
            PE
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Partida Eventos</h1>
          <p className="mt-1 text-sm text-stone-500">Inicia sesión para continuar</p>
        </div>

        <form
          onSubmit={entrar}
          className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
        >
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <label className="block text-sm font-medium">
            Correo electrónico
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-base outline-none focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10"
            />
          </label>

          <label className="block text-sm font-medium">
            Contraseña
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-base outline-none focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10"
            />
          </label>

          <button
            type="submit"
            disabled={enviando}
            className="w-full rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-60"
          >
            {enviando ? "Entrando…" : "Entrar"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-stone-400">
          ¿No tienes acceso? Pídeselo al administrador.
        </p>
      </div>
    </main>
  );
}
