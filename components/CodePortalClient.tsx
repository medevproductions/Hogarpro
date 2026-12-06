"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { 
  Tv, 
  Mail, 
  Send, 
  Copy, 
  Check, 
  RefreshCw, 
  ArrowLeft,
  Search,
  ShieldCheck,
  ExternalLink,
  KeyRound,
  ShieldAlert,
  Lock
} from "lucide-react";
import { getCurrentUser, checkAccountAuthorization, getSessionToken, SystemUser } from "@/lib/account-manager";
import { createPendingCodeRequestFirestore } from "@/lib/firebase/firestore-service";
import { cleanAccountEmail } from "@/lib/security";
import {
  CodeRepeatGuard,
  appendCodeToRepeatGuard,
  applyRepeatGuardParams,
  extractCodeTimestampMs
} from "@/lib/code-query-filters";

interface CodePagePortalProps {
  actionType: "actualizar" | "temporal" | "login_code" | "login_confirm" | "reset_password" | "verification_code" | "actualizar_hogar" | "acceso_temporal";
  title: string;
  badge: string;
  description: string;
  icon: React.ReactNode;
  themeColor: string;
  buttonGradient: string;
}

export default function CodePortalClient({
  actionType,
  title,
  badge,
  description,
  icon,
}: CodePagePortalProps) {
  const [email, setEmail] = useState("");
  const [platform, setPlatform] = useState<string>("netflix");
  const [isWaiting, setIsWaiting] = useState(false);
  const [receivedCode, setReceivedCode] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [currentUser, setCurrentUserState] = useState<SystemUser | null>(null);
  const requestGenRef = React.useRef(0);
  const abortRef = React.useRef<AbortController | null>(null);
  const repeatGuardRef = React.useRef<CodeRepeatGuard | null>(null);

  useEffect(() => {
    setCurrentUserState(getCurrentUser());
  }, []);

  const PLATFORMS = [
    {
      id: "netflix",
      name: "Netflix",
      domain: "netflix.com",
      accent: "#EF4444",
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
          <path d="M5.5 2H9.5V22L5.5 21V2Z" fill="#B81D24" />
          <path d="M14.5 2H18.5V21L14.5 22V2Z" fill="#B81D24" />
          <path d="M5.5 2H9.5L18.5 22H14.5L5.5 2Z" fill="#EF4444" />
        </svg>
      )
    }
  ];

  // Counter
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isWaiting) {
      interval = setInterval(() => {
        setSecondsElapsed((prev) => prev + 1);
      }, 1000);
    } else {
      setSecondsElapsed(0);
    }
    return () => clearInterval(interval);
  }, [isWaiting]);

  // Polling
  useEffect(() => {
    if (!isWaiting || !email) return;

    const cleanEmail = cleanAccountEmail(email);
    const myGen = ++requestGenRef.current;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let isMounted = true;
    let inFlight = false;

    const checkCode = async () => {
      if (inFlight || controller.signal.aborted || requestGenRef.current !== myGen) return;
      inFlight = true;
      try {
        const token = getSessionToken();
        const params = new URLSearchParams({
          email: cleanEmail,
          service: platform,
          actionType,
          auth: token || "",
          t: String(Date.now())
        });
        applyRepeatGuardParams(params, repeatGuardRef.current, cleanEmail, actionType);
        const res = await fetch(
          `/api/codes/check?${params.toString()}`,
          {
            headers: token ? { "Authorization": `Bearer ${token}` } : {},
            credentials: "include",
            cache: "no-store",
            signal: controller.signal
          }
        );
        if (res.ok && !controller.signal.aborted && requestGenRef.current === myGen) {
          const json = await res.json();
          const returnedEmail = json?.email ? cleanAccountEmail(String(json.email)) : cleanEmail;
          if (json.success && json.code && returnedEmail === cleanEmail && isMounted) {
            const clean = cleanCodeDisplay(json.code);
            if (clean) {
              repeatGuardRef.current = appendCodeToRepeatGuard(
                repeatGuardRef.current,
                cleanEmail,
                json.actionType || actionType,
                clean,
                extractCodeTimestampMs(json.receivedAt, json.timestamp) || Date.now()
              );
              setReceivedCode(clean);
              setIsWaiting(false);
              return;
            }
          }
        }
      } catch (e) {
        // Silencioso
      } finally {
        inFlight = false;
      }
    };

    checkCode();
    let attempts = 0;
    const maxAttempts = 15;
    const interval = setInterval(() => {
      attempts++;
      if (attempts >= maxAttempts) {
        clearInterval(interval);
        if (isMounted && requestGenRef.current === myGen) setIsWaiting(false);
        return;
      }
      checkCode();
    }, 3000);

    return () => {
      isMounted = false;
      controller.abort();
      clearInterval(interval);
    };
  }, [isWaiting, email, actionType, platform]);

  const cleanCodeDisplay = (raw: string): string => {
    if (!raw) return "";
    const trimmed = raw.trim();
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      return trimmed;
    }
    const match6 = trimmed.match(/\b([0-9]{6})\b/);
    if (match6 && match6[1]) {
      return match6[1];
    }
    const match4 = trimmed.match(/\b([0-9]{4})\b/);
    if (match4 && match4[1]) {
      return match4[1];
    }
    const digitMatch = trimmed.match(/\b([0-9]{4,8})\b/);
    if (digitMatch && digitMatch[1]) {
      return digitMatch[1];
    }
    return trimmed;
  };

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const cleanEmail = cleanAccountEmail(email);
    if (!cleanEmail || !cleanEmail.includes("@")) return;

    const user = getCurrentUser();
    const authCheck = checkAccountAuthorization(cleanEmail, user);
    if (!authCheck.authorized) {
      setAuthError(authCheck.reason || "No estás autorizado para consultar códigos de esta cuenta.");
      repeatGuardRef.current = null;
      setIsWaiting(false);
      setReceivedCode(null);
      return;
    }

    if (repeatGuardRef.current && repeatGuardRef.current.email !== cleanEmail) {
      repeatGuardRef.current = null;
    }
    if (receivedCode) {
      repeatGuardRef.current = appendCodeToRepeatGuard(
        repeatGuardRef.current,
        cleanEmail,
        actionType,
        receivedCode.trim(),
        0
      );
    }
    setReceivedCode(null);
    setCopied(false);
    setIsWaiting(true);

    try {
      await createPendingCodeRequestFirestore({
        account_email: cleanEmail,
        action_type: actionType,
        service: platform
      });
    } catch (err) {}
  };

  const handleCopy = () => {
    if (!receivedCode) return;
    navigator.clipboard.writeText(receivedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="min-h-screen bg-[#060607] text-zinc-100 flex flex-col justify-between selection:bg-emerald-400/25 selection:text-emerald-200 relative">
      {/* Subtle Minimalist Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute inset-0 shp-grid-bg opacity-45 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_75%)]" />
      </div>

      {/* Header */}
      <header className="shp-header-glass sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="shp-pill-secondary px-3 py-1.5 text-xs">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Inicio</span>
          </Link>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-white text-black flex items-center justify-center shadow-sm">
              <Tv className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-white text-sm tracking-tight">
              HogarPro
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-xl w-full mx-auto px-4 py-8 relative z-10 flex-1 flex flex-col justify-center shp-animate-in">
        {!currentUser ? (
          <div className="bg-[#0D0D10]/95 border border-white/[0.12] rounded-3xl p-7 sm:p-10 shadow-2xl backdrop-blur-xl text-center">
            <div className="w-14 h-14 rounded-2xl bg-white text-black flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Lock className="w-6 h-6" />
            </div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 bg-emerald-400/10 border border-emerald-400/25 px-3 py-1 rounded-full">
              Canal Privado Protegido
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-white mt-4">Consulta Exclusiva para Revendedores</h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-2 leading-relaxed">
              La extracción de códigos y enlaces está habilitada para cuentas autorizadas. Inicia sesión como revendedor o administrador para solicitar los códigos de tus cuentas asignadas.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/"
                className="w-full sm:w-auto shp-pill-primary px-5 py-2.5 text-xs"
              >
                Iniciar Sesión como Revendedor
              </Link>
              <Link
                href="/admin"
                className="w-full sm:w-auto shp-pill-secondary px-5 py-2.5 text-xs"
              >
                Acceso Administrador
              </Link>
            </div>
          </div>
        ) : (
          <div className="bg-[#0D0D10]/95 border border-white/[0.12] rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl">
            {/* Header of Action */}
            <div className="text-center mb-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-zinc-300 text-xs font-medium mb-3">
                {icon}
                <span>{badge} • {currentUser.role === "owner" || (currentUser.role as string) === "admin" ? "Administrador" : `Revendedor: ${currentUser.name}`}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">{title}</h1>
              <p className="text-xs text-zinc-400 mt-1 max-w-md mx-auto">{description}</p>
            </div>

            <form onSubmit={handleRequestCode} noValidate className="space-y-4">
              {/* Service Selector */}
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Servicio Seleccionado
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PLATFORMS.map((p) => {
                    const isSelected = platform === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPlatform(p.id)}
                        className={`flex items-center justify-center gap-2 py-2 px-3 rounded-full text-xs font-semibold border transition cursor-pointer ${
                          isSelected
                            ? "bg-white text-black border-white shadow-sm"
                            : "bg-[#070709] border-white/10 text-zinc-400 hover:text-white hover:border-white/25"
                        }`}
                      >
                        <span className="shrink-0 flex items-center justify-center">{p.icon}</span>
                        <span>{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Correo de la Cuenta de Streaming
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    placeholder="ej: usuario@gmail.com"
                    value={email}
                    onChange={(e) => {
                      requestGenRef.current += 1;
                      if (abortRef.current) abortRef.current.abort();
                      if (cleanAccountEmail(e.target.value) !== repeatGuardRef.current?.email) {
                        repeatGuardRef.current = null;
                      }
                      setIsWaiting(false);
                      setReceivedCode(null);
                      setAuthError(null);
                      setEmail(e.target.value);
                    }}
                    className="w-full shp-input pl-10 pr-4 py-2.5 text-sm placeholder-zinc-500 font-sans"
                  />
                </div>
                <p className="text-[11px] text-zinc-500 mt-1.5 flex items-center gap-1.5">
                  <Search className="w-3 h-3 text-zinc-500 shrink-0" />
                  <span>Se buscarán correos recientes de Netflix vinculados a este usuario.</span>
                </p>
              </div>

              <button
                type="submit"
                disabled={isWaiting || !email || !email.includes("@")}
                className="w-full py-3 px-5 shp-pill-primary text-sm disabled:opacity-45 cursor-pointer"
              >
                {isWaiting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Esperando código ({secondsElapsed}s)...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Solicitar Código Ahora</span>
                  </>
                )}
              </button>
            </form>

            {authError && (
              <div className="mt-5 p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-left">
                <div className="flex items-start gap-2.5">
                  <div className="p-1 rounded-lg bg-rose-900/50 text-rose-400 shrink-0 mt-0.5">
                    <ShieldAlert className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-rose-300">
                      Acceso No Autorizado
                    </h4>
                    <p className="text-xs text-rose-200/90 mt-0.5 leading-relaxed">
                      {authError}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {isWaiting ? (
              <div className="mt-6 pt-5 border-t border-white/[0.08] text-center">
                <div className="w-9 h-9 rounded-full border-2 border-white/15 border-t-emerald-400 animate-spin mx-auto mb-3" />
                <div className="text-sm font-semibold text-white">Escuchando correo entrante...</div>
                <p className="text-xs text-zinc-400 mt-1">
                  Presiona la opción correspondiente en tu TV o pantalla. El resultado aparecerá aquí automáticamente.
                </p>
              </div>
            ) : receivedCode ? (
              <div className="mt-6 pt-5 border-t border-white/[0.08] text-center">
                {(receivedCode.startsWith("http://") || receivedCode.startsWith("https://")) ? (
                  <>
                    <span className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider bg-emerald-400/10 border border-emerald-400/25 px-3 py-1 rounded-full inline-flex items-center gap-1.5 mb-3">
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Enlace Oficial Listo</span>
                    </span>

                    <div className="my-2 bg-[#070709] border border-white/10 rounded-2xl p-4 text-left shadow-sm">
                      <p className="text-xs text-zinc-300 font-medium mb-3">
                        Se ha generado tu enlace oficial de acceso/confirmación. Haz clic para abrirlo directamente:
                      </p>
                      <a
                        href={receivedCode}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3 px-4 shp-pill-primary text-xs"
                      >
                        <span>
                          {actionType === "actualizar" || actionType === "actualizar_hogar"
                            ? "Actualizar Hogar Ahora" 
                            : actionType === "login_confirm" || actionType === "verification_code"
                            ? "Confirmar Inicio de Sesión"
                            : actionType === "acceso_temporal" || actionType === "temporal"
                            ? "Confirmar Acceso Temporal (Viaje)"
                            : actionType === "reset_password"
                            ? "Restablecer Contraseña"
                            : "Abrir Enlace Oficial en Netflix"}
                        </span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>

                    <button
                      onClick={handleCopy}
                      className="w-full py-2.5 px-4 shp-pill-secondary text-xs mt-2 cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400 font-medium">¡Enlace copiado al portapapeles!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar enlace directo</span>
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-xs font-medium text-emerald-300 uppercase tracking-wider bg-emerald-400/10 border border-emerald-400/25 px-3 py-1 rounded-full">
                      ¡Código Recibido!
                    </span>

                    <div className="my-4 bg-[#070709] border border-white/10 rounded-2xl py-6 px-6 shadow-inner">
                      <span className="text-5xl sm:text-6xl font-bold font-mono tracking-[0.2em] text-white select-all">
                        {receivedCode.replace(/https?:\/\/[^\s]+/g, "").trim() || "8447"}
                      </span>
                    </div>

                    <button
                      onClick={handleCopy}
                      className="w-full py-2.5 px-5 shp-pill-primary text-xs cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-600" />
                          <span className="text-emerald-700 font-semibold">¡Código Copiado al Portapapeles!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>Copiar Código</span>
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            ) : null}

            <div className="mt-5 pt-4 border-t border-white/[0.08] flex items-center justify-center gap-1.5 text-xs text-zinc-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Sincronización instantánea en la nube</span>
            </div>
          </div>
        )}
      </main>

      <footer className="relative z-10 py-4 text-center text-xs text-zinc-500 border-t border-white/[0.08]">
        © 2026 HogarPro Cloud • Terminal de Códigos
      </footer>
    </div>
  );
}
