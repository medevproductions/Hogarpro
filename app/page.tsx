"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Tv,
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  User,
  Shield,
  Menu,
  X,
  Zap,
  Layers,
  Calendar,
  KeyRound,
  Monitor,
  TrendingUp,
  Smartphone,
  ChevronRight,
  Eye,
  EyeOff
} from "lucide-react";
import {
  SystemUser,
  getCurrentUser,
  syncUsersFromCloud,
  syncAccountsFromCloud
} from "@/lib/account-manager";
import { authenticateWithFirebase, registerSellerWithFirebase } from "@/lib/firebase/auth-service";
import LatamPhoneInput from "@/components/LatamPhoneInput";
import HogarProEmailInput from "@/components/HogarProEmailInput";

type ShowcaseTab = "asignacion" | "finanzas" | "codigos";

export default function HomeOrSellerCatalogPage() {
  const router = useRouter();
  const [loadingSession, setLoadingSession] = useState(true);
  const [activeUser, setActiveUser] = useState<SystemUser | null>(null);

  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showcaseTab, setShowcaseTab] = useState<ShowcaseTab>("asignacion");
  const [previewAssignMode, setPreviewAssignMode] = useState<"account" | "profile">("profile");
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [showRegPass, setShowRegPass] = useState(false);
  const authCardRef = useRef<HTMLDivElement | null>(null);

  // Form fields
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  useEffect(() => {
    setActiveUser(getCurrentUser());
    setLoadingSession(false);

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("error") === "restricted") {
        setLoginError("Acceso protegido: Ingresa como revendedor o administrador para consultar códigos.");
      } else if (params.get("error") === "login_required") {
        setLoginError("Inicia sesión con tu cuenta para acceder al panel.");
      }
    }

    syncUsersFromCloud(true).catch(console.warn);
    syncAccountsFromCloud(true).catch(console.warn);
  }, []);

  // Scroll-reveal observer for Shopify-style smooth entrance on scroll
  useEffect(() => {
    if (loadingSession || typeof window === "undefined") return;
    const nodes = Array.from(document.querySelectorAll(".shp-reveal"));
    if (nodes.length === 0) return;

    if (!("IntersectionObserver" in window)) {
      nodes.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
    );

    nodes.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [loadingSession]);

  const scrollToAuth = (mode: "login" | "register") => {
    setAuthMode(mode);
    setLoginError(null);
    setMobileNavOpen(false);
    authCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handleSellerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);

    try {
      const cleanInput = loginEmail.trim().toLowerCase();
      const cleanPass = loginPassword.trim();
      if (!cleanInput || !cleanPass) {
        setLoginError("Por favor ingresa tu correo y contraseña.");
        setLoggingIn(false);
        return;
      }
      const targetEmail = cleanInput.includes("@") ? cleanInput : `${cleanInput}@hogarpro.com`;
      const result = await authenticateWithFirebase(targetEmail, cleanPass);
      if (result.success && result.user) {
        if (result.user.role === "owner" || (result.user.role as string) === "admin") {
          router.push("/dashboard/owner");
        } else {
          router.push("/dashboard/seller");
        }
      } else {
        setLoginError(result.error || "Credenciales incorrectas.");
        setLoggingIn(false);
      }
    } catch (err: any) {
      setLoginError(err?.message || "Error al autenticar. Por favor verifica tus datos.");
      setLoggingIn(false);
    }
  };

  const handleSellerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);

    try {
      const result = await registerSellerWithFirebase({
        name: regName,
        email: regEmail,
        password: regPassword,
        phone: regPhone
      });

      if (result.success && result.user) {
        router.push("/dashboard/seller");
      } else {
        setLoginError(result.error || "No se pudo registrar.");
        setLoggingIn(false);
      }
    } catch (err: any) {
      setLoginError(err?.message || "Error al registrarse. Por favor verifica los datos ingresados.");
      setLoggingIn(false);
    }
  };

  if (loadingSession) {
    return (
      <div className="min-h-screen bg-[#060607] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white/15 border-t-emerald-400 rounded-full animate-spin" />
      </div>
    );
  }

  const isActiveAdmin = activeUser?.role === "owner" || (activeUser?.role as string) === "admin";
  const activeDashboardHref = isActiveAdmin ? "/dashboard/owner" : "/dashboard/seller";

  const MARQUEE_ITEMS = [
    "Control por Perfil & Cuenta",
    "Finanzas Limpias Mes a Mes",
    "Códigos OTP en Tiempo Real",
    "Portal Dedicado para Revendedores",
    "Importación Masiva Excel / CSV",
    "Costo Base Predeterminado $0",
    "Adaptable Móvil • Tablet • PC"
  ];

  return (
    <div className="min-h-screen bg-[#060607] text-zinc-100 flex flex-col relative selection:bg-emerald-400/25 selection:text-emerald-200">
      {/* Subtle Shopify-inspired minimalist grid + quiet emerald atmosphere */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute inset-0 shp-grid-bg opacity-60 [mask-image:radial-gradient(ellipse_at_top,black_25%,transparent_75%)]" />
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full bg-emerald-400/[0.06] blur-[120px] shp-float-slow" />
      </div>

      {/* MINIMALIST STICKY GLASS HEADER */}
      <header className="sticky top-0 z-50 shp-header-glass">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-9 h-9 rounded-xl bg-white text-black flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <Tv className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white">
                HogarPro
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-400/10 border border-emerald-400/20 text-[10px] font-medium text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                En línea
              </span>
            </div>
          </Link>

          {/* Desktop Center Nav */}
          <nav className="hidden lg:flex items-center gap-7 text-xs font-medium text-zinc-400">
            <a href="#vista-previa" className="hover:text-white transition-colors">
              Módulos
            </a>
            <a href="#funciones" className="hover:text-white transition-colors">
              Funciones
            </a>
            <Link href="/soporte-codigos" className="hover:text-white transition-colors">
              Terminal de Códigos
            </Link>
          </nav>

          {/* Actions Right */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <Link
              href="/soporte-codigos"
              className="hidden sm:inline-flex shp-pill-secondary px-3.5 py-2 text-xs"
            >
              <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
              <span>Códigos</span>
            </Link>
            <Link
              href="/admin"
              className="hidden sm:inline-flex shp-pill-secondary px-3.5 py-2 text-xs"
            >
              <span>Admin</span>
            </Link>
            {activeUser ? (
              <Link href={activeDashboardHref} className="shp-pill-primary px-4 py-2 text-xs">
                <span>Ir a mi Panel</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => scrollToAuth("login")}
                className="shp-pill-primary px-4 py-2 text-xs cursor-pointer"
              >
                <span>Entrar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Mobile & Tablet Hamburger */}
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-full bg-white/[0.06] border border-white/10 text-zinc-200 hover:bg-white/10 transition"
              aria-label="Abrir menú"
              title="Abrir menú"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE / TABLET SLIDE-OVER NAV DRAWER */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-md animate-backdrop-fade"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 w-72 max-w-[85vw] bg-[#0B0B0D] border-l border-white/10 p-5 flex flex-col justify-between z-10 animate-drawer-right">
            <div>
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-white text-black flex items-center justify-center">
                    <Tv className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-white text-sm">HogarPro</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Cerrar menú"
                  title="Cerrar menú"
                  className="p-1.5 rounded-full bg-white/[0.06] text-zinc-300 hover:text-white border border-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 text-sm font-medium">
                <a
                  href="#vista-previa"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-zinc-300 hover:text-white hover:bg-white/[0.05] transition"
                >
                  <span>Módulos</span>
                  <ChevronRight className="w-4 h-4 text-zinc-400" />
                </a>
                <a
                  href="#funciones"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-zinc-300 hover:text-white hover:bg-white/[0.05] transition"
                >
                  <span>Funciones</span>
                  <ChevronRight className="w-4 h-4 text-zinc-400" />
                </a>
                <Link
                  href="/soporte-codigos"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-zinc-300 hover:text-white hover:bg-white/[0.05] transition"
                >
                  <span>Terminal de Códigos</span>
                  <KeyRound className="w-4 h-4 text-emerald-400" />
                </Link>
                <Link
                  href="/admin"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-zinc-300 hover:text-white hover:bg-white/[0.05] transition"
                >
                  <span>Acceso Administrador</span>
                  <Shield className="w-4 h-4 text-zinc-400" />
                </Link>
              </div>
            </div>

            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <button
                type="button"
                onClick={() => scrollToAuth("register")}
                className="w-full shp-pill-primary py-2.5 px-4 text-xs"
              >
                <span>Crear Cuenta de Revendedor</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollToAuth("login")}
                className="w-full shp-pill-secondary py-2.5 px-4 text-xs"
              >
                <span>Iniciar Sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="relative z-10 flex-1">
        {/* HERO SECTION (Responsive 1-col Mobile/Tablet -> 12-col Editorial Split on Desktop) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 sm:pt-14 sm:pb-20 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy Column */}
            <div className="lg:col-span-7 text-center lg:text-left">
              <div className="shp-animate-in inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.05] border border-white/10 text-xs font-medium text-zinc-300 mb-6">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Infraestructura Stream &amp; Resellers • 2026</span>
              </div>

              <h1 className="shp-animate-in shp-delay-1 text-4xl sm:text-5xl lg:text-6xl xl:text-[62px] font-bold tracking-[-0.04em] leading-[1.03] text-white">
                Tu negocio de streaming,{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-zinc-200 to-emerald-400">
                  en un solo lugar.
                </span>
              </h1>

              <p className="shp-animate-in shp-delay-2 text-sm sm:text-base lg:text-lg text-zinc-400 mt-5 max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal">
                Asigna por <strong className="text-zinc-200 font-semibold">Perfil</strong> o{" "}
                <strong className="text-zinc-200 font-semibold">Cuenta</strong> completa, controla finanzas
                independientes mes a mes y entrega códigos de verificación al instante en cualquier dispositivo.
              </p>

              {/* Action Pill Strip */}
              <div className="shp-animate-in shp-delay-3 mt-7 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
                {activeUser ? (
                  <Link href={activeDashboardHref} className="w-full sm:w-auto shp-pill-primary px-6 py-3.5 text-sm">
                    <span>Ir a mi Panel ({activeUser.name})</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => scrollToAuth("register")}
                    className="w-full sm:w-auto shp-pill-primary px-6 py-3.5 text-sm cursor-pointer group"
                  >
                    <span>Crear Cuenta de Revendedor</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                )}
                <Link
                  href="/soporte-codigos"
                  className="w-full sm:w-auto shp-pill-secondary px-6 py-3.5 text-sm"
                >
                  <KeyRound className="w-4 h-4 text-emerald-400" />
                  <span>Terminal de Códigos (Staff)</span>
                </Link>
              </div>
              <p className="shp-animate-in shp-delay-3 text-[11px] sm:text-xs text-zinc-400 mt-3 max-w-xl mx-auto lg:mx-0">
                <strong className="text-zinc-200 font-medium">¿Quién usa cada opción?</strong> Revendedores y Administración gestionan cuentas y códigos desde su cuenta; si eres cliente final, pídele tus códigos directamente a tu revendedor.
              </p>

              {/* Crisp Minimalist Key Metrics */}
              <div className="shp-animate-in shp-delay-4 mt-10 pt-8 border-t border-white/[0.08] grid grid-cols-3 gap-4 max-w-lg mx-auto lg:mx-0 text-left">
                <div>
                  <div className="text-lg sm:text-2xl font-bold text-white tracking-tight font-mono">
                    &lt; 3s
                  </div>
                  <div className="text-[11px] sm:text-xs text-zinc-400 mt-0.5">
                    Lectura OTP en vivo
                  </div>
                </div>
                <div>
                  <div className="text-lg sm:text-2xl font-bold text-emerald-400 tracking-tight font-mono">
                    Mes a Mes
                  </div>
                  <div className="text-[11px] sm:text-xs text-zinc-400 mt-0.5">
                    Cierre automático en $0
                  </div>
                </div>
                <div>
                  <div className="text-lg sm:text-2xl font-bold text-white tracking-tight font-mono">
                    100%
                  </div>
                  <div className="text-[11px] sm:text-xs text-zinc-400 mt-0.5">
                    Móvil, Tablet y PC
                  </div>
                </div>
              </div>
            </div>

            {/* Right Auth Column */}
            <div ref={authCardRef} className="lg:col-span-5 w-full max-w-md mx-auto lg:max-w-none">
              <div className="shp-animate-in shp-delay-2 rounded-3xl bg-[#0D0D10]/95 border border-white/[0.12] p-5 sm:p-7 lg:p-8 shadow-2xl backdrop-blur-xl">
                <div className="flex items-center justify-between gap-2 mb-5">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                      {authMode === "login" ? "Acceso Unificado" : "Registro de Revendedor"}
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {authMode === "login"
                        ? "Entra como Revendedor o Administrador según tu cuenta"
                        : "Crea tu usuario de revendedor en segundos"}
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-emerald-400 shrink-0" aria-hidden="true">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>

                {activeUser && (
                  <div className="mb-5 p-3.5 rounded-2xl bg-emerald-400/[0.08] border border-emerald-400/25 flex items-center justify-between gap-3">
                    <div className="min-w-0 text-xs">
                      <div className="font-semibold text-emerald-300">Sesión iniciada</div>
                      <div className="text-zinc-200 truncate">{activeUser.name} ({isActiveAdmin ? "Admin" : "Revendedor"})</div>
                    </div>
                    <Link href={activeDashboardHref} className="shp-pill-primary px-3.5 py-1.5 text-xs shrink-0">
                      Abrir Panel
                    </Link>
                  </div>
                )}

                {/* Pill Segmented Control */}
                <div className="grid grid-cols-2 p-1 bg-[#060607] border border-white/[0.09] rounded-full mb-6">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setLoginError(null);
                    }}
                    className={`py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                      authMode === "login"
                        ? "bg-white text-black shadow-sm"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Iniciar Sesión
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("register");
                      setLoginError(null);
                    }}
                    className={`py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                      authMode === "register"
                        ? "bg-white text-black shadow-sm"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Crear Cuenta
                  </button>
                </div>

                {loginError && (
                  <div role="alert" className="mb-5 p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{loginError}</span>
                  </div>
                )}

                {authMode === "login" ? (
                  <form onSubmit={handleSellerLogin} className="space-y-4">
                    <div>
                      <label htmlFor="home-login-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Usuario o Correo de HogarPro
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3.5 pointer-events-none" />
                        <input
                          id="home-login-email"
                          type="text"
                          autoComplete="username"
                          required
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="ej: carlos o admin@hogarpro.com"
                          className="w-full shp-input pl-10 pr-4 py-2.5 text-sm placeholder-zinc-400 font-sans"
                        />
                      </div>
                      {loginEmail.trim() && !loginEmail.includes("@") && (
                        <p className="text-[11px] text-zinc-400 mt-1">
                          Se buscará <span className="font-mono text-emerald-300">{loginEmail.trim().toLowerCase()}@hogarpro.com</span>
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="home-login-pass" className="block text-xs font-medium text-zinc-300">
                          Contraseña
                        </label>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3.5 pointer-events-none" />
                        <input
                          id="home-login-pass"
                          type={showLoginPass ? "text" : "password"}
                          autoComplete="current-password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="••••••••••••"
                          className="w-full shp-input pl-10 pr-10 py-2.5 text-sm placeholder-zinc-400"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPass((v) => !v)}
                          aria-label={showLoginPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                          title={showLoginPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loggingIn || !loginEmail || !loginPassword}
                      className="w-full mt-2 py-3 px-5 shp-pill-primary text-sm disabled:opacity-45 cursor-pointer"
                    >
                      {loggingIn ? (
                        <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                      ) : (
                        <>
                          <span>Iniciar Sesión</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleSellerRegister} className="space-y-3.5">
                    <div>
                      <label htmlFor="home-reg-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Nombre Completo
                      </label>
                      <input
                        id="home-reg-name"
                        type="text"
                        required
                        placeholder="ej: Juan Pérez"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        className="w-full shp-input px-3.5 py-2.5 text-sm placeholder-zinc-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="home-reg-user" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Nombre de Usuario (se creará @hogarpro.com)
                      </label>
                      <HogarProEmailInput
                        id="home-reg-user"
                        value={regEmail}
                        onChange={(email) => setRegEmail(email)}
                        placeholder="ej: juanperez"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        WhatsApp o Teléfono (LATAM)
                      </label>
                      <LatamPhoneInput
                        value={regPhone}
                        onChange={(phone) => setRegPhone(phone)}
                        required
                        placeholder="300 123 4567"
                      />
                    </div>

                    <div>
                      <label htmlFor="home-reg-pass" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Contraseña
                      </label>
                      <div className="relative">
                        <input
                          id="home-reg-pass"
                          type={showRegPass ? "text" : "password"}
                          minLength={6}
                          required
                          placeholder="Mínimo 6 caracteres"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          className="w-full shp-input pl-3.5 pr-10 py-2.5 text-sm placeholder-zinc-400"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPass((v) => !v)}
                          aria-label={showRegPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                          title={showRegPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loggingIn || !regName || !regEmail || regPassword.trim().length < 6}
                      className="w-full mt-2 py-3 px-5 shp-pill-primary text-sm disabled:opacity-45 cursor-pointer"
                    >
                      {loggingIn ? (
                        <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                      ) : (
                        <>
                          <span>Crear Cuenta de Revendedor</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                )}

                <div className="mt-6 pt-4 border-t border-white/[0.08] flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Acceso unificado seguro</span>
                  </span>
                  <Link href="/admin" className="text-zinc-200 hover:text-white underline-offset-4 hover:underline transition">
                    Acceso directo Admin
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SMOOTH HORIZONTAL MARQUEE STRIP */}
        <div className="border-y border-white/[0.07] bg-[#0A0A0C]/80 py-3.5 overflow-hidden shp-marquee-container">
          <div className="shp-marquee-track items-center gap-8 sm:gap-12">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
              <div key={idx} className="flex items-center gap-3 text-xs font-medium text-zinc-400 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/70" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* INTERACTIVE MODULE SWITCHER (SHOPIFY SHOWCASE STYLE) */}
        <section id="vista-previa" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="shp-reveal text-center max-w-2xl mx-auto mb-10">
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-400">
              Flujo Minimalista
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-white mt-2">
              Control total sin pantallas recargadas.
            </h2>
            <p className="text-sm text-zinc-400 mt-3 leading-relaxed">
              Explora los módulos clave diseñados para operar rápido tanto desde tu celular como en escritorio.
            </p>
          </div>

          {/* Interactive Pill Selector */}
          <div className="shp-reveal flex items-center justify-center gap-2 flex-wrap mb-8">
            <button
              type="button"
              onClick={() => setShowcaseTab("asignacion")}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                showcaseTab === "asignacion"
                  ? "bg-white text-black shadow-md"
                  : "bg-white/[0.04] text-zinc-400 hover:text-white border border-white/10"
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Perfil &amp; Cuenta</span>
            </button>
            <button
              type="button"
              onClick={() => setShowcaseTab("finanzas")}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                showcaseTab === "finanzas"
                  ? "bg-white text-black shadow-md"
                  : "bg-white/[0.04] text-zinc-400 hover:text-white border border-white/10"
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Finanzas Mes a Mes</span>
            </button>
            <button
              type="button"
              onClick={() => setShowcaseTab("codigos")}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                showcaseTab === "codigos"
                  ? "bg-white text-black shadow-md"
                  : "bg-white/[0.04] text-zinc-400 hover:text-white border border-white/10"
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Códigos en Vivo</span>
            </button>
          </div>

          {/* Live Interactive Preview Container */}
          <div className="shp-reveal shp-bento p-5 sm:p-8 lg:p-10 max-w-5xl mx-auto">
            {showcaseTab === "asignacion" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-10 items-center">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-zinc-300 mb-3">
                    <Layers className="w-3.5 h-3.5 text-emerald-400" />
                    Panel Administrador • Asignación Perfil / Cuenta
                  </span>
                  <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                    Vende por Perfil individual o la Cuenta completa
                  </h3>
                  <p className="text-sm text-zinc-400 mt-3 leading-relaxed">
                    {previewAssignMode === "account"
                      ? "Modo Cuenta completa: entrega todos los perfiles de la cuenta a un revendedor o cliente exclusivo en un solo clic."
                      : "Modo Perfil: asigna 1 o varios perfiles específicos (P4 y P5 libres) manteniendo protegidos los ya vendidos."}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#070709] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs border-b border-white/[0.08] pb-3">
                    <span className="font-mono text-zinc-300 truncate">cuenta.4k@hogarpro.com</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300 border border-emerald-400/20 text-[10px] font-medium">
                      {previewAssignMode === "account" ? "5/5 cuenta completa" : "2/5 libres"}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[
                      { num: 1, label: previewAssignMode === "account" ? "Completa" : "Carlos", free: false },
                      { num: 2, label: previewAssignMode === "account" ? "Completa" : "Carlos", free: false },
                      { num: 3, label: previewAssignMode === "account" ? "Completa" : "Owner", free: false },
                      { num: 4, label: previewAssignMode === "account" ? "Completa" : "Libre", free: previewAssignMode === "profile" },
                      { num: 5, label: previewAssignMode === "account" ? "Completa" : "Libre", free: previewAssignMode === "profile" }
                    ].map((s) => (
                      <div
                        key={s.num}
                        className={`p-2 rounded-xl border text-center transition ${
                          s.free
                            ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-300"
                            : "bg-zinc-900 border-white/10 text-zinc-400"
                        }`}
                      >
                        <div className="font-mono font-bold text-xs">P{s.num}</div>
                        <div className="text-[9px] truncate mt-0.5">{s.label}</div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-zinc-400">Simula modo:</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewAssignMode("account")}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                          previewAssignMode === "account"
                            ? "bg-white text-black"
                            : "bg-white/[0.06] border border-white/10 text-zinc-300 hover:text-white"
                        }`}
                      >
                        Cuenta
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewAssignMode("profile")}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                          previewAssignMode === "profile"
                            ? "bg-white text-black"
                            : "bg-white/[0.06] border border-white/10 text-zinc-300 hover:text-white"
                        }`}
                      >
                        Perfil (2/5)
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {showcaseTab === "finanzas" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-10 items-center">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-zinc-300 mb-3">
                    <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                    Panel Administrador • Finanzas Mensuales
                  </span>
                  <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                    Cada mes inicia en cero, sin perder el historial anterior
                  </h3>
                  <p className="text-sm text-zinc-400 mt-3 leading-relaxed">
                    Al cerrar un mes, tus balances quedan archivados con su detalle de cuentas y gastos para consultarlos cuando quieras. El nuevo mes arranca limpio en $0.00.
                  </p>
                </div>
                <div className="rounded-2xl bg-[#070709] border border-white/10 p-4 space-y-2.5">
                  <div className="p-3 rounded-xl bg-emerald-400/[0.07] border border-emerald-400/25 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-white">Diciembre 2026</div>
                      <div className="text-[10px] text-emerald-300">Mes Nuevo • En curso</div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-sm font-bold text-emerald-400">$0.00</div>
                      <div className="text-[10px] text-zinc-400">0 ventas</div>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-zinc-200">Noviembre 2026</div>
                      <div className="text-[10px] text-zinc-400">Cerrado (Histórico consultable)</div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-sm font-bold text-white">+$480.00</div>
                      <div className="text-[10px] text-emerald-300 font-medium">Historial archivado</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {showcaseTab === "codigos" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-10 items-center">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-zinc-300 mb-3">
                    <Zap className="w-3.5 h-3.5 text-emerald-400" />
                    Admin &amp; Revendedores • Códigos en Vivo
                  </span>
                  <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                    Códigos de inicio, hogar y viaje en segundos
                  </h3>
                  <p className="text-sm text-zinc-400 mt-3 leading-relaxed">
                    Consulta el último código de 4 o 6 dígitos o el enlace directo de Netflix sin compartir contraseñas de correo con clientes finales.
                  </p>
                </div>
                <div className="rounded-2xl bg-[#070709] border border-white/10 p-5 text-center space-y-3">
                  <div className="text-[11px] text-emerald-400 font-medium inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Código de Inicio Detectado
                  </div>
                  <div className="py-3 px-6 rounded-2xl bg-[#111115] border border-white/10 inline-block">
                    <span className="text-4xl font-bold font-mono tracking-[0.22em] text-white">
                      8492
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Copia con 1 toque • Compatible con múltiples solicitudes seguidas
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* BENTO GRID DE CARACTERÍSTICAS */}
        <section id="funciones" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            <div className="shp-reveal shp-bento p-6 flex flex-col justify-between gap-4">
              <div className="w-10 h-10 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-emerald-400">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Botones Perfil y Cuenta</h3>
                <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 leading-relaxed">
                  Flujo separado para asignar 1 o varios perfiles libres o entregar cuentas maestras completas sin errores.
                </p>
              </div>
            </div>

            <div className="shp-reveal shp-bento p-6 flex flex-col justify-between gap-4">
              <div className="w-10 h-10 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-white">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Finanzas &amp; Cierre Mensual</h3>
                <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 leading-relaxed">
                  Cada cambio de mes inicia contabilidad nueva en $0 con acceso instantáneo al archivo de meses pasados.
                </p>
              </div>
            </div>

            <div className="shp-reveal shp-bento p-6 flex flex-col justify-between gap-4 sm:col-span-2 lg:col-span-1">
              <div className="w-10 h-10 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-emerald-400">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Diseño Adaptativo Total</h3>
                <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 leading-relaxed">
                  Navegación optimizada para usar con una mano en teléfono, vista amplia en tablet y panel multipantalla en PC.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* MINIMALIST FOOTER */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#060607]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
          <div className="flex items-center gap-2 text-zinc-300 font-medium">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>HogarPro Cloud © 2026. Todos los derechos reservados.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/soporte-codigos" className="hover:text-white transition">
              Terminal de Códigos
            </Link>
            <Link href="/login" className="hover:text-white transition">
              Revendedores
            </Link>
            <Link href="/admin" className="hover:text-white transition">
              Administrador
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
