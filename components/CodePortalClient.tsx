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
  Lock,
  AlertCircle,
  X,
  Clock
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
import { copyToClipboard } from "@/lib/clipboard";
import CodigoHelpGuide from "@/components/soporte/CodigoHelpGuide";

interface CodePagePortalProps {
  actionType:
    | "actualizar"
    | "temporal"
    | "login_code"
    | "login_confirm"
    | "reset_password"
    | "verification_code"
    | "actualizar_hogar"
    | "acceso_temporal";
  title: string;
  badge: string;
  description: string;
  icon: React.ReactNode;
  themeColor?: string;
  buttonGradient?: string;
}

const PORTAL_NAV_LINKS = [
  { href: "/soporte-codigos", label: "Portal Completo", match: ["all"] },
  { href: "/codigo", label: "4 Dígitos", match: ["login_code"] },
  { href: "/confirmar", label: "6 Dígitos", match: ["login_confirm", "verification_code"] },
  { href: "/temporal", label: "Viaje", match: ["temporal", "acceso_temporal"] },
  { href: "/actualizar", label: "Hogar", match: ["actualizar", "actualizar_hogar"] },
  { href: "/clave", label: "Clave", match: ["reset_password"] }
];

export default function CodePortalClient({
  actionType,
  title,
  badge,
  description,
  icon
}: CodePagePortalProps) {
  const [email, setEmail] = useState("");
  const [platform] = useState<string>("netflix");
  const [isWaiting, setIsWaiting] = useState(false);
  const [receivedCode, setReceivedCode] = useState<string | null>(null);
  const [receivedAt, setReceivedAt] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    type: "validation" | "auth" | "rate_limit" | "network" | "timeout";
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [currentUser, setCurrentUserState] = useState<SystemUser | null>(null);
  const requestGenRef = React.useRef(0);
  const abortRef = React.useRef<AbortController | null>(null);
  const repeatGuardRef = React.useRef<CodeRepeatGuard | null>(null);

  useEffect(() => {
    setCurrentUserState(getCurrentUser());
  }, []);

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
    let settled = false;

    const finishWithNotice = (
      type: "auth" | "rate_limit" | "network" | "timeout",
      message: string
    ) => {
      settled = true;
      if (isMounted && requestGenRef.current === myGen) {
        setStatusNotice({ type, message });
        setIsWaiting(false);
      }
    };

    const checkCode = async () => {
      if (settled || inFlight || controller.signal.aborted || requestGenRef.current !== myGen) return;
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

        const res = await fetch(`/api/codes/check?${params.toString()}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
          cache: "no-store",
          signal: controller.signal
        });

        if (settled || controller.signal.aborted || requestGenRef.current !== myGen || !isMounted) {
          return;
        }

        const json = await res.json().catch(() => null);

        if (settled || controller.signal.aborted || requestGenRef.current !== myGen || !isMounted) {
          return;
        }

        if (res.status === 401) {
          finishWithNotice(
            "auth",
            json?.error || "Tu sesión expiró o no tiene acceso. Vuelve a iniciar sesión para consultar."
          );
          return;
        }

        if (res.status === 429) {
          finishWithNotice(
            "rate_limit",
            json?.error || "Demasiadas consultas seguidas. Espera unos segundos e intenta de nuevo."
          );
          return;
        }

        if (!res.ok) {
          finishWithNotice(
            "network",
            json?.error || json?.message || "No se pudo consultar el servidor de códigos en este momento."
          );
          return;
        }

        const returnedEmail = json?.email ? cleanAccountEmail(String(json.email)) : cleanEmail;
        if (json?.success && json.code && returnedEmail === cleanEmail) {
          const clean = cleanCodeDisplay(json.code);
          if (clean) {
            settled = true;
            const guardTs = actionType === "reset_password"
              ? (json.receivedAt ? extractCodeTimestampMs(json.receivedAt, null) : 0)
              : (extractCodeTimestampMs(json.receivedAt, json.timestamp) || Date.now());
            repeatGuardRef.current = appendCodeToRepeatGuard(
              repeatGuardRef.current,
              cleanEmail,
              json.actionType || actionType,
              clean,
              guardTs
            );
            setStatusNotice(null);
            setReceivedCode(clean);
            setReceivedAt(json.receivedAt || json.timestamp || new Date().toISOString());
            setIsWaiting(false);
          }
        }
      } catch (err: any) {
        if (!settled && err?.name !== "AbortError" && isMounted && requestGenRef.current === myGen) {
          finishWithNotice(
            "network",
            "Error de conexión al consultar códigos. Revisa tu internet e intenta nuevamente."
          );
        }
      } finally {
        inFlight = false;
      }
    };

    checkCode();
    const pollStartedAt = Date.now();
    let attempts = 0;
    const maxAttempts = actionType === "reset_password" ? 12 : 15;
    const interval = setInterval(() => {
      if (settled) {
        clearInterval(interval);
        return;
      }
      if (actionType === "reset_password") {
        if (Date.now() - pollStartedAt >= 48000) {
          clearInterval(interval);
          const isWaitingNew = Boolean(
            repeatGuardRef.current &&
              repeatGuardRef.current.email === cleanEmail &&
              repeatGuardRef.current.ignoreCodes.length > 0
          );
          finishWithNotice(
            "timeout",
            isWaitingNew
              ? `Aún no llega un enlace nuevo para '${cleanEmail}'. Solicita nuevamente en Netflix y pulsa "Volver a intentar".`
              : `No encontramos un correo reciente de Netflix para '${cleanEmail}'. Verifica haberlo enviado o prueba el Portal Completo.`
          );
          return;
        }
        if (inFlight) return;
      }
      attempts++;
      if (attempts >= maxAttempts) {
        clearInterval(interval);
        const isWaitingNew = Boolean(
          repeatGuardRef.current &&
            repeatGuardRef.current.email === cleanEmail &&
            repeatGuardRef.current.ignoreCodes.length > 0
        );
        finishWithNotice(
          "timeout",
          isWaitingNew
            ? `Aún no llega un resultado más reciente para '${cleanEmail}'. Solicita nuevamente en Netflix y pulsa "Volver a intentar".`
            : `No encontramos un correo reciente de Netflix para '${cleanEmail}'. Verifica haberlo enviado desde tu TV o prueba el Portal Completo.`
        );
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
    if (match6 && match6[1]) return match6[1];
    const match4 = trimmed.match(/\b([0-9]{4})\b/);
    if (match4 && match4[1]) return match4[1];
    const digitMatch = trimmed.match(/\b([0-9]{4,8})\b/);
    if (digitMatch && digitMatch[1]) return digitMatch[1];
    return trimmed;
  };

  const triggerCodeSearch = async (cleanEmail: string) => {
    setAuthError(null);
    setStatusNotice(null);

    const user = getCurrentUser();
    const authCheck = checkAccountAuthorization(cleanEmail, user);
    if (!authCheck.authorized) {
      setAuthError(authCheck.reason || "No estás autorizado para consultar códigos de esta cuenta.");
      repeatGuardRef.current = null;
      setIsWaiting(false);
      setReceivedCode(null);
      setReceivedAt(null);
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
    setReceivedAt(null);
    setCopied(false);
    setIsWaiting(true);

    try {
      await createPendingCodeRequestFirestore({
        account_email: cleanEmail,
        action_type: actionType,
        service: platform
      });
    } catch {}
  };

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = cleanAccountEmail(email);
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setStatusNotice({
        type: "validation",
        message: "Ingresa un correo electrónico válido (por ejemplo: cuenta@gmail.com)."
      });
      return;
    }
    if (cleanEmail !== email) {
      setEmail(cleanEmail);
    }
    await triggerCodeSearch(cleanEmail);
  };

  const handleCancelSearch = () => {
    requestGenRef.current += 1;
    if (abortRef.current) abortRef.current.abort();
    setIsWaiting(false);
  };

  const handleCopy = async () => {
    if (!receivedCode) return;
    const ok = await copyToClipboard(receivedCode);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const isAdmin = currentUser?.role === "owner" || (currentUser?.role as string) === "admin";
  const dashboardHref = isAdmin ? "/dashboard/owner" : "/dashboard/seller";
  const formattedTime = receivedAt
    ? new Date(receivedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="min-h-screen bg-[#060607] text-zinc-100 flex flex-col justify-between selection:bg-emerald-400/25 selection:text-emerald-200 relative">
      {/* Subtle Minimalist Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute inset-0 shp-grid-bg opacity-45 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_75%)]" />
      </div>

      {/* Header */}
      <header className="shp-header-glass sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link href={currentUser ? dashboardHref : "/"} className="shp-pill-secondary px-3 py-1.5 text-xs">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{currentUser ? "Mi Panel" : "Inicio"}</span>
            </Link>
            <Link href="/soporte-codigos" className="hidden sm:inline-flex shp-pill-secondary px-3 py-1.5 text-xs">
              <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
              <span>Portal Completo</span>
            </Link>
          </div>
          <Link href="/" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-white text-black flex items-center justify-center shadow-sm">
              <Tv className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-white text-sm tracking-tight">HogarPro</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl w-full mx-auto px-4 py-7 sm:py-9 relative z-10 flex-1 flex flex-col justify-center shp-animate-in space-y-6">
        {!currentUser ? (
          <div className="bg-[#0D0D10]/95 border border-white/[0.12] rounded-3xl p-7 sm:p-10 shadow-2xl backdrop-blur-xl text-center">
            <div className="w-14 h-14 rounded-2xl bg-white text-black flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Lock className="w-6 h-6" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Acceso Exclusivo Staff / Revendedores
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-white mt-2">{title}</h1>
            <p className="text-xs sm:text-sm text-zinc-400 mt-2 leading-relaxed max-w-md mx-auto">
              Para proteger las cuentas de streaming, solo revendedores y administradores pueden consultar códigos directamente.{" "}
              <strong className="text-zinc-200 font-medium">Si eres cliente final, pídele el código a tu revendedor.</strong>
            </p>
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link href="/soporte-codigos" className="w-full sm:w-auto shp-pill-primary px-5 py-2.5 text-xs">
                Iniciar Sesión en Soporte de Códigos
              </Link>
              <Link href="/login" className="w-full sm:w-auto shp-pill-secondary px-5 py-2.5 text-xs">
                Ir a Login General
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Portal quick switcher */}
            <nav aria-label="Accesos directos de códigos" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {PORTAL_NAV_LINKS.map((item) => {
                const isCurrent = item.match.includes(actionType);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition border ${
                      isCurrent
                        ? "bg-white text-black border-white font-semibold"
                        : "bg-white/[0.04] text-zinc-300 border-white/10 hover:text-white hover:border-white/25"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="bg-[#0D0D10]/95 border border-white/[0.12] rounded-3xl p-5 sm:p-8 shadow-2xl backdrop-blur-xl">
              {/* Header of Action */}
              <div className="text-center mb-6">
                <div className="inline-flex items-center gap-1.5 text-zinc-300 text-xs font-medium mb-2">
                  {icon}
                  <span>
                    {badge} • {isAdmin ? "Administrador" : `Revendedor: ${currentUser.name}`}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">{title}</h1>
                <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 max-w-md mx-auto leading-relaxed">
                  {description}
                </p>
              </div>

              <form onSubmit={handleRequestCode} noValidate className="space-y-4">
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#070709] border border-white/[0.08] text-xs">
                  <span className="text-zinc-400">Servicio</span>
                  <span className="font-semibold text-white">
                    Netflix
                  </span>
                </div>

                <div>
                  <label htmlFor="portal-email-input" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Correo de la Cuenta Netflix
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="portal-email-input"
                      type="text"
                      inputMode="email"
                      autoComplete="off"
                      spellCheck={false}
                      required
                      placeholder="ej: micuenta@gmail.com"
                      value={email}
                      onChange={(e) => {
                        requestGenRef.current += 1;
                        if (abortRef.current) abortRef.current.abort();
                        if (cleanAccountEmail(e.target.value) !== repeatGuardRef.current?.email) {
                          repeatGuardRef.current = null;
                        }
                        setIsWaiting(false);
                        setReceivedCode(null);
                        setReceivedAt(null);
                        setAuthError(null);
                        setStatusNotice(null);
                        setEmail(e.target.value);
                      }}
                      className="w-full shp-input pl-10 pr-10 py-2.5 text-sm placeholder-zinc-400 font-mono"
                    />
                    {email && (
                      <button
                        type="button"
                        onClick={() => {
                          handleCancelSearch();
                          repeatGuardRef.current = null;
                          setReceivedCode(null);
                          setReceivedAt(null);
                          setStatusNotice(null);
                          setEmail("");
                        }}
                        aria-label="Limpiar correo"
                        title="Limpiar correo"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1.5 flex items-center gap-1.5">
                    <Search className="w-3 h-3 text-zinc-400 shrink-0" />
                    <span>Primero solicita la opción en Netflix; luego presiona el botón de abajo.</span>
                  </p>
                </div>

                {isWaiting ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled
                      className="flex-1 py-3 px-4 rounded-full bg-white/85 text-black font-semibold text-sm flex items-center justify-center gap-2 cursor-wait"
                    >
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Buscando resultado ({secondsElapsed}s)...</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelSearch}
                      className="py-3 px-4 shp-pill-secondary text-xs cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="submit"
                    disabled={!email.trim()}
                    className="w-full py-3 px-5 shp-pill-primary text-sm disabled:opacity-45 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Buscar Resultado Ahora</span>
                  </button>
                )}
              </form>

              {authError && (
                <div role="alert" className="mt-5 p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-left">
                  <div className="flex items-start gap-2.5">
                    <div className="p-1 rounded-lg bg-rose-900/50 text-rose-400 shrink-0 mt-0.5">
                      <ShieldAlert className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-rose-300">Acceso No Autorizado</h4>
                      <p className="text-xs text-rose-200/90 mt-0.5 leading-relaxed">{authError}</p>
                    </div>
                  </div>
                </div>
              )}

              {statusNotice && !isWaiting && (
                <div
                  role="alert"
                  className={`mt-5 p-4 rounded-2xl border text-left ${
                    statusNotice.type === "auth" || statusNotice.type === "network"
                      ? "bg-rose-950/35 border-rose-500/30 text-rose-100"
                      : "bg-amber-950/25 border-amber-500/30 text-amber-100"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0 space-y-2.5">
                      <p className="text-xs leading-relaxed text-zinc-200">{statusNotice.message}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        {statusNotice.type === "auth" ? (
                          <Link href="/soporte-codigos" className="shp-pill-primary px-3.5 py-1.5 text-xs">
                            Iniciar Sesión Nuevamente
                          </Link>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const cleanEmail = cleanAccountEmail(email);
                                if (cleanEmail && cleanEmail.includes("@")) {
                                  triggerCodeSearch(cleanEmail);
                                }
                              }}
                              className="shp-pill-secondary px-3.5 py-1.5 text-xs cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Volver a intentar</span>
                            </button>
                            <Link
                              href={`/soporte-codigos?email=${encodeURIComponent(cleanAccountEmail(email))}&action=auto`}
                              className="px-3.5 py-1.5 rounded-full bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-400/30 text-emerald-300 text-xs font-medium transition inline-flex items-center gap-1.5"
                            >
                              <Search className="w-3.5 h-3.5" />
                              <span>Buscar el Más Reciente</span>
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div aria-live="polite">
                {isWaiting ? (
                  <div className="mt-6 pt-5 border-t border-white/[0.08] text-center">
                    <div className="w-9 h-9 rounded-full border-2 border-white/15 border-t-emerald-400 animate-spin mx-auto mb-3" />
                    <div className="text-sm font-semibold text-white">Consultando bandeja de Netflix...</div>
                    <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto leading-relaxed">
                      Netflix puede tardar entre 15 y 90 segundos en despachar el correo. El resultado aparecerá automáticamente.
                    </p>
                  </div>
                ) : receivedCode ? (
                  <div className="mt-6 pt-5 border-t border-white/[0.08] text-center">
                    {receivedCode.startsWith("http://") || receivedCode.startsWith("https://") ? (
                      <>
                        <span className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider bg-emerald-400/10 border border-emerald-400/25 px-3 py-1 rounded-full inline-flex items-center gap-1.5 mb-2">
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Enlace Oficial Listo</span>
                        </span>
                        {formattedTime && (
                          <p className="text-[11px] text-zinc-400 mb-2 flex items-center justify-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>Correo detectado a las {formattedTime}</span>
                          </p>
                        )}

                        <div className="my-2 bg-[#070709] border border-white/10 rounded-2xl p-4 text-left shadow-sm">
                          <p className="text-xs text-zinc-300 font-medium mb-3">
                            Abre directamente el enlace oficial o cópialo para enviarlo al usuario:
                          </p>
                          <a
                            href={receivedCode}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-3 px-4 shp-pill-primary text-xs"
                          >
                            <span>
                              {actionType === "actualizar" || actionType === "actualizar_hogar"
                                ? "Abrir Enlace: Actualizar Hogar"
                                : actionType === "acceso_temporal" || actionType === "temporal"
                                ? "Abrir Enlace: Acceso de Viaje"
                                : actionType === "reset_password"
                                ? "Abrir Enlace: Cambiar Contraseña"
                                : "Abrir Enlace Oficial en Netflix"}
                            </span>
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                          <button
                            type="button"
                            onClick={handleCopy}
                            className="w-full py-2.5 px-4 shp-pill-secondary text-xs cursor-pointer"
                          >
                            {copied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span className="text-emerald-400 font-medium">¡Enlace copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copiar enlace</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerCodeSearch(cleanAccountEmail(email))}
                            className="w-full py-2.5 px-4 shp-pill-secondary text-xs cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>¿Pediste otro? Buscar nuevo</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="text-xs font-medium text-emerald-300 uppercase tracking-wider bg-emerald-400/10 border border-emerald-400/25 px-3 py-1 rounded-full">
                          ¡Código Recibido!
                        </span>
                        {formattedTime && (
                          <p className="text-[11px] text-zinc-400 mt-2 flex items-center justify-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>Correo detectado a las {formattedTime}</span>
                          </p>
                        )}

                        <div className="my-4 bg-[#070709] border border-white/10 rounded-2xl py-6 px-6 shadow-inner">
                          <span className="text-4xl sm:text-6xl font-bold font-mono tracking-[0.2em] text-white select-all break-all">
                            {receivedCode.replace(/https?:\/\/[^\s]+/g, "").trim() || receivedCode}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={handleCopy}
                            className="w-full py-2.5 px-5 shp-pill-primary text-xs cursor-pointer"
                          >
                            {copied ? (
                              <>
                                <Check className="w-4 h-4 text-emerald-600" />
                                <span className="text-emerald-700 font-semibold">¡Código Copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4" />
                                <span>Copiar Código</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerCodeSearch(cleanAccountEmail(email))}
                            className="w-full py-2.5 px-4 shp-pill-secondary text-xs cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>¿Pediste otro código?</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : null}
              </div>

              <div className="mt-5 pt-4 border-t border-white/[0.08] flex items-center justify-center gap-1.5 text-xs text-zinc-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Sincronización en vivo • Gmail &amp; Cloud</span>
              </div>
            </div>

            <CodigoHelpGuide compact />
          </>
        )}
      </main>

      <footer className="relative z-10 py-4 text-center text-xs text-zinc-400 border-t border-white/[0.08]">
        © {new Date().getFullYear()} HogarPro Cloud • Soporte de Códigos
      </footer>
    </div>
  );
}
