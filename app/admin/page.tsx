"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail, ArrowRight, ArrowLeft, Shield, ShieldCheck, AlertCircle, Tv, Eye, EyeOff } from "lucide-react";
import { getCurrentUser } from "@/lib/account-manager";
import { authenticateWithFirebase } from "@/lib/firebase/auth-service";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanPass = password.trim();

      if (!cleanEmail || !cleanPass) {
        setError("Por favor ingresa tu correo y contraseña.");
        setLoading(false);
        return;
      }

      const result = await authenticateWithFirebase(cleanEmail, cleanPass);
      if (result.success && result.user) {
        if (result.user.role === "owner" || (result.user.role as string) === "admin") {
          router.push("/dashboard/owner");
        } else {
          setError("Esta cuenta no tiene permisos de administrador.");
          setLoading(false);
        }
      } else {
        setError(result.error || "Credenciales inválidas. Acceso denegado.");
        setLoading(false);
      }
    } catch (err: any) {
      setError(err?.message || "Error al autenticar. Por favor verifica tus credenciales.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060607] text-zinc-100 flex flex-col justify-between p-4 sm:p-8 relative selection:bg-emerald-400/25 selection:text-emerald-200">
      {/* Minimalist backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute inset-0 shp-grid-bg opacity-50 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_75%)]" />
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[650px] h-[300px] bg-emerald-400/[0.06] blur-[110px]" />
      </div>

      <header className="relative z-10 w-full max-w-md mx-auto flex items-center justify-between py-2">
        <Link href="/" className="shp-pill-secondary px-3 py-1.5 text-xs">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Inicio</span>
        </Link>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-zinc-300 text-xs font-medium">
          <Shield className="w-3.5 h-3.5 text-emerald-400" />
          <span>Administración</span>
        </div>
      </header>

      <main className="relative z-10 w-full max-w-md mx-auto my-auto py-8 shp-animate-in">
        <div className="text-center mb-6">
          <div className="inline-flex w-12 h-12 rounded-2xl bg-white text-black items-center justify-center mb-3.5 shadow-sm">
            <Tv className="w-6 h-6" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-white">
            Acceso Administrativo
          </h1>
          <p className="text-sm text-zinc-400 mt-1.5">
            Ingreso centralizado a inventario, finanzas mensuales y revendedores
          </p>
        </div>

        <div className="bg-[#0D0D10]/95 border border-white/[0.12] rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl">
          {error && (
            <div role="alert" className="mb-5 p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Correo de Administrador
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@hogarpro.com"
                  className="w-full shp-input pl-10 pr-4 py-2.5 text-sm placeholder-zinc-400 font-sans"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full shp-input pl-10 pr-11 py-2.5 text-sm placeholder-zinc-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !email || !password}
              className="w-full mt-2 py-3 px-5 shp-pill-primary text-sm disabled:opacity-45 cursor-pointer"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
              ) : (
                <>
                  <span>Ingresar al Panel Admin</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Acceso solo Administrador</span>
            </span>
            <Link href="/login" className="text-white hover:text-emerald-300 underline underline-offset-4 transition">
              ¿Eres Revendedor? Entrar aquí →
            </Link>
          </div>
        </div>
      </main>

      <footer className="relative z-10 w-full max-w-md mx-auto py-4 text-center">
        <p className="text-xs text-zinc-400">
          HogarPro Cloud © {new Date().getFullYear()}. Panel de Gestión Empresarial.
        </p>
      </footer>
    </div>
  );
}
