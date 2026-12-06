"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Tv, Lock, Mail, ArrowRight, ArrowLeft, Shield, User, AlertCircle } from "lucide-react";
import { authenticateWithFirebase } from "@/lib/firebase/auth-service";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginRole, setLoginRole] = useState<"seller" | "admin">("seller");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanPass = password.trim();

      if (!cleanEmail || !cleanPass) {
        setError("Por favor ingresa tus credenciales.");
        setLoading(false);
        return;
      }

      const targetEmail = cleanEmail.includes("@") ? cleanEmail : `${cleanEmail}@hogarpro.com`;

      const result = await authenticateWithFirebase(targetEmail, cleanPass);
      if (result.success && result.user) {
        if (result.user.role === "owner" || (result.user.role as string) === "admin") {
          router.push("/dashboard/owner");
        } else {
          router.push("/dashboard/seller");
        }
      } else {
        setError(result.error || "Credenciales incorrectas. Verifica tus datos.");
        setLoading(false);
      }
    } catch (err: any) {
      setError(err?.message || "Error al autenticar. Por favor verifica tus datos.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#060607] text-zinc-100 flex flex-col justify-between px-4 py-5 sm:p-8 relative selection:bg-emerald-400/25 selection:text-emerald-200">
      {/* Minimalist backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden select-none">
        <div className="absolute inset-0 shp-grid-bg opacity-50 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_75%)]" />
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[650px] h-[300px] bg-emerald-400/[0.06] blur-[110px]" />
      </div>

      <header className="relative z-10 w-full max-w-md mx-auto flex items-center justify-between py-2 text-xs">
        <Link href="/" className="shp-pill-secondary px-3 py-1.5 text-xs">
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>Inicio</span>
        </Link>
        <span className="text-zinc-500 font-medium text-[11px] sm:text-xs">HogarPro Cloud</span>
      </header>

      <main className="relative z-10 w-full max-w-md mx-auto my-auto py-6 shp-animate-in">
        <div className="text-center mb-6">
          <Link href="/" className="inline-flex items-center gap-2.5 mb-3 group">
            <div className="w-10 h-10 rounded-xl bg-white text-black flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <Tv className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">
              HogarPro
            </span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-white">Iniciar Sesión</h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 max-w-xs sm:max-w-none mx-auto leading-relaxed">
            Acceso minimalista unificado para revendedores y administración
          </p>
        </div>

        {/* Minimalist Pill Role Switcher */}
        <div className="mb-5 p-1 bg-[#0D0D10] border border-white/10 rounded-full grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => {
              setLoginRole("seller");
              setError(null);
            }}
            className={`py-2 px-2 text-xs font-semibold rounded-full transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              loginRole === "seller"
                ? "bg-white text-black shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <User className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Revendedor</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginRole("admin");
              setError(null);
            }}
            className={`py-2 px-2 text-xs font-semibold rounded-full transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              loginRole === "admin"
                ? "bg-white text-black shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Shield className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Administrador</span>
          </button>
        </div>

        {/* Form Container */}
        <div className="bg-[#0D0D10]/95 border border-white/[0.12] rounded-3xl p-5 sm:p-7 backdrop-blur-xl shadow-2xl">
          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <div className="p-3 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                <span className="leading-snug">{error}</span>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                {loginRole === "admin" ? "Correo de Administrador" : "Usuario o Correo"}
              </label>
              <div className="relative">
                <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type={loginRole === "admin" ? "email" : "text"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={loginRole === "admin" ? "admin@hogarpro.com" : "usuario o usuario@hogarpro.com"}
                  required
                  className="w-full shp-input pl-10 pr-3.5 py-2.5 text-sm placeholder-zinc-500 font-sans"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-zinc-300">
                  Contraseña
                </label>
              </div>
              <div className="relative">
                <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full shp-input pl-10 pr-3.5 py-2.5 text-sm placeholder-zinc-500 font-sans"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3 px-5 shp-pill-primary text-sm disabled:opacity-45 cursor-pointer"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
              ) : (
                <>
                  <span>Acceder al Panel</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              )}
            </button>
          </form>
        </div>
      </main>

      <footer className="relative z-10 w-full max-w-md mx-auto py-3 text-center">
        <p className="text-xs text-zinc-500">
          HogarPro Cloud © {new Date().getFullYear()}
        </p>
      </footer>
    </div>
  );
}
