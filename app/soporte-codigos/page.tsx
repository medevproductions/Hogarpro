"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { 
  Tv, 
  Mail, 
  Search, 
  Copy, 
  Check, 
  RefreshCw, 
  ExternalLink, 
  AlertCircle, 
  CheckCircle2, 
  Sparkles,
  Home,
  Plane,
  ShieldCheck,
  KeyRound,
  Lock,
  User,
  UserCheck,
  Shield,
  ArrowRight,
  Eye,
  EyeOff,
  LogOut,
  Clock,
  Zap,
  X
} from "lucide-react";
import CodigoHelpGuide from "@/components/soporte/CodigoHelpGuide";
import { 
  getCurrentUser, 
  setCurrentUser, 
  getStoredAccounts, 
  getSessionToken,
  SystemUser, 
  StoredStreamingAccount,
  syncAccountsFromCloud,
  syncUsersFromCloud,
  isAccountAssignedToSeller,
  getSellerAssignedScreens,
  getAccountScreenStats
} from "@/lib/account-manager";
import { cleanAccountEmail } from "@/lib/security";
import { authenticateWithFirebase } from "@/lib/firebase/auth-service";
import {
  CodeRepeatGuard,
  appendCodeToRepeatGuard,
  applyRepeatGuardParams,
  extractCodeTimestampMs
} from "@/lib/code-query-filters";

type ActionType = "auto" | "actualizar_hogar" | "acceso_temporal" | "login_code" | "verification_code" | "reset_password";

interface ActionOption {
  id: ActionType;
  label: string;
  subtitle: string;
  badge: string;
  icon: React.ReactNode;
}

const ACTION_OPTIONS: ActionOption[] = [
  {
    id: "login_code",
    label: "Código de Inicio",
    subtitle: "4 dígitos en pantalla TV",
    badge: "4 dígitos",
    icon: <Zap className="w-4 h-4 text-emerald-400" />
  },
  {
    id: "verification_code",
    label: "Código de Confirmación",
    subtitle: "6 dígitos de verificación",
    badge: "6 dígitos",
    icon: <Clock className="w-4 h-4 text-sky-400" />
  },
  {
    id: "actualizar_hogar",
    label: "Actualizar Hogar",
    subtitle: "Confirmar red doméstica",
    badge: "Enlace",
    icon: <Home className="w-4 h-4 text-blue-400" />
  },
  {
    id: "acceso_temporal",
    label: "Acceso de Viaje",
    subtitle: "TV fuera del hogar",
    badge: "Enlace",
    icon: <Plane className="w-4 h-4 text-indigo-400" />
  },
  {
    id: "reset_password",
    label: "Cambiar Clave",
    subtitle: "Restablecer contraseña",
    badge: "Enlace",
    icon: <KeyRound className="w-4 h-4 text-rose-400" />
  },
  {
    id: "auto",
    label: "Detección Automática",
    subtitle: "Cualquier solicitud reciente",
    badge: "Automático",
    icon: <Sparkles className="w-4 h-4 text-amber-400" />
  }
];

export default function SoporteCodigosPage() {
  const [currentUser, setCurrentUserState] = useState<SystemUser | null>(null);
  const [loadingInitialSession, setLoadingInitialSession] = useState(true);

  // In-Page Authentication State
  const [loginRole, setLoginRole] = useState<"seller" | "admin">("seller");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Code Query State
  const [email, setEmail] = useState("");
  const [selectedAction, setSelectedAction] = useState<ActionType>("login_code");
  const [isSearching, setIsSearching] = useState(false);
  const [result, setResult] = useState<{
    code?: string;
    email?: string;
    actionType?: string;
    isLink?: boolean;
    message?: string;
    success?: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);
  const searchIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const repeatGuardRef = useRef<CodeRepeatGuard | null>(null);

  // Autocomplete Suggestions State (Debounce 1 segundo)
  const [suggestions, setSuggestions] = useState<StoredStreamingAccount[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const suggestionsBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Sincronizar sesión activa si el usuario ya inició sesión previamente en la plataforma
    const active = getCurrentUser();
    if (active) {
      setCurrentUserState(active);
    }
    setLoadingInitialSession(false);

    // Leer posibles parámetros de consulta de la URL (ej: ?email=cuenta@gmail.com&action=login_code)
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const emailParam = params.get("email");
      if (emailParam) {
        setEmail(cleanAccountEmail(emailParam));
      }
      const actionParam = params.get("action") || params.get("actionType");
      if (actionParam && ["login_code", "verification_code", "actualizar_hogar", "acceso_temporal", "reset_password", "auto"].includes(actionParam)) {
        setSelectedAction(actionParam as ActionType);
      }
    }

    syncAccountsFromCloud(true).catch(console.warn);
    syncUsersFromCloud(true).catch(console.warn);
  }, []);

  const cancelActiveSearch = () => {
    searchIdRef.current += 1;
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    inFlightRef.current = false;
  };

  useEffect(() => {
    return () => {
      cancelActiveSearch();
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  // Cerrar sugerencias al hacer clic fuera del componente
  useEffect(() => {
    const handleClickOutside = (ev: MouseEvent) => {
      if (suggestionsBoxRef.current && !suggestionsBoxRef.current.contains(ev.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isSearching) {
      setSecondsElapsed(0);
      timer = setInterval(() => {
        setSecondsElapsed((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isSearching]);

  // Cuentas asignadas al usuario actual con correos sanitizados
  const assignedAccounts = useMemo(() => {
    if (!currentUser) return [];
    const all = getStoredAccounts();
    const mapped = all.map(a => ({
      ...a,
      email: cleanAccountEmail(a.email)
    }));

    if (currentUser.role === "owner" || (currentUser.role as string) === "admin") {
      return mapped;
    }

    return mapped.filter((a) => isAccountAssignedToSeller(a, currentUser));
  }, [currentUser]);

  // Manejador de Login Directo en la Página
  const handleInPageLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);

    try {
      const cleanId = loginIdentifier.trim();
      const cleanPass = loginPassword.trim();
      if (!cleanId || !cleanPass) {
        setLoginError("Por favor ingresa tus credenciales completas.");
        setLoginLoading(false);
        return;
      }

      let targetEmail = cleanId.toLowerCase();
      if (loginRole === "seller" && !targetEmail.includes("@")) {
        targetEmail = `${targetEmail}@hogarpro.com`;
      }

      const res = await authenticateWithFirebase(targetEmail, cleanPass);
      if (res.success && res.user) {
        if (loginRole === "admin") {
          if (res.user.role === "owner" || (res.user.role as string) === "admin") {
            setCurrentUserState(res.user);
            setLoginPassword("");
            setLoginError(null);
          } else {
            setLoginError("Esta cuenta no tiene permisos de Administrador. Cambia a la pestaña 'Revendedor' para iniciar sesión.");
            setLoginLoading(false);
            return;
          }
        } else {
          setCurrentUserState(res.user);
          setLoginPassword("");
          setLoginError(null);
        }
      } else {
        setLoginError(res.error || "Credenciales incorrectas. Verifica tus datos de acceso.");
      }
    } catch (err: any) {
      setLoginError(err?.message || "Error al autenticar. Por favor verifica tus credenciales.");
    } finally {
      setLoginLoading(false);
    }
  };

  // Cerrar Sesión Directo en la Página
  const handleLogout = () => {
    cancelActiveSearch();
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    setSuggestions([]);
    setShowSuggestions(false);
    setCurrentUser(null);
    setCurrentUserState(null);
    setResult(null);
    repeatGuardRef.current = null;
    setIsSearching(false);
    setEmail("");
  };

  // Manejador del cambio de texto con debounce de 1 segundo para sugerencias
  const handleEmailChange = (val: string) => {
    cancelActiveSearch();
    setIsSearching(false);
    setEmail(val);
    setResult(null);
    if (cleanAccountEmail(val) !== repeatGuardRef.current?.email) {
      repeatGuardRef.current = null;
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const trimmed = cleanAccountEmail(val);
    if (!trimmed) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    // Esperar exactamente 1 segundo (1000ms) después de escribir para mostrar sugerencias
    debounceTimerRef.current = setTimeout(() => {
      if (assignedAccounts.length > 0) {
        const matches = assignedAccounts.filter(acc => {
          const accEmail = cleanAccountEmail(acc.email);
          return accEmail.includes(trimmed);
        });
        setSuggestions(matches.slice(0, 6));
        setShowSuggestions(matches.length > 0);
      }
    }, 1000);
  };

  const handleSelectSuggestion = (acc: StoredStreamingAccount) => {
    cancelActiveSearch();
    setIsSearching(false);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    const clean = cleanAccountEmail(acc.email);
    setEmail(clean);
    setSuggestions([]);
    setShowSuggestions(false);
    setResult(null);
    if (clean !== repeatGuardRef.current?.email) {
      repeatGuardRef.current = null;
    }
  };

  // Consulta de Código
  const handleSearch = async (e?: React.FormEvent, options?: { ignoreCode?: string }) => {
    if (e) e.preventDefault();
    cancelActiveSearch();
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    setShowSuggestions(false);

    const cleanEmail = cleanAccountEmail(email);
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setIsSearching(false);
      setResult({
        success: false,
        email: cleanEmail,
        message: "Por favor ingresa un correo de Netflix válido (ej: micuenta@gmail.com)."
      });
      return;
    }
    if (email !== cleanEmail) {
      setEmail(cleanEmail);
    }

    if (!currentUser) {
      setIsSearching(false);
      setResult({
        success: false,
        email: cleanEmail,
        message: "Por favor inicia sesión con tu usuario de Revendedor o Administrador para consultar códigos."
      });
      return;
    }

    // Si el usuario ya tenía un código mostrado o una espera repetida en curso para este mismo correo/acción,
    // ignorar todo el historial previo y exigir un correo posterior en Gmail/Firestore.
    const previousVisibleCode =
      options?.ignoreCode ??
      (result?.success &&
      result?.code &&
      cleanAccountEmail(result.email || "") === cleanEmail &&
      (!result.actionType || result.actionType === selectedAction || selectedAction === "auto")
        ? result.code
        : undefined);

    if (repeatGuardRef.current && repeatGuardRef.current.email !== cleanEmail) {
      repeatGuardRef.current = null;
    }
    if (previousVisibleCode) {
      repeatGuardRef.current = appendCodeToRepeatGuard(
        repeatGuardRef.current,
        cleanEmail,
        result?.actionType || selectedAction,
        previousVisibleCode,
        0
      );
    }

    const mySearchId = ++searchIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsSearching(true);
    setResult(null);
    setCopied(false);

    let attempts = 0;
    const maxAttempts = 12;

    const queryEndpoint = async (): Promise<"done" | "pending" | "aborted"> => {
      if (searchIdRef.current !== mySearchId || controller.signal.aborted) {
        return "aborted";
      }
      if (inFlightRef.current) return "pending";
      inFlightRef.current = true;

      try {
        const sessionToken = getSessionToken() || btoa(encodeURIComponent(JSON.stringify({
          id: currentUser.id,
          email: currentUser.email,
          role: currentUser.role,
          name: currentUser.name,
          exp: Date.now() + 7 * 24 * 3600 * 1000
        })));

        const queryParams = new URLSearchParams({
          email: cleanEmail,
          service: "netflix",
          actionType: selectedAction,
          auth: sessionToken,
          t: String(Date.now())
        });
        applyRepeatGuardParams(
          queryParams,
          repeatGuardRef.current,
          cleanEmail,
          selectedAction,
          previousVisibleCode
        );

        const res = await fetch(
          `/api/codes/check?${queryParams.toString()}`,
          {
            headers: sessionToken ? { "Authorization": `Bearer ${sessionToken}` } : {},
            credentials: "include",
            cache: "no-store",
            signal: controller.signal
          }
        );

        if (searchIdRef.current !== mySearchId || controller.signal.aborted) {
          return "aborted";
        }

        const data = await res.json().catch(() => null);

        if (searchIdRef.current !== mySearchId || controller.signal.aborted) {
          return "aborted";
        }

        const returnedEmail = data?.email ? cleanAccountEmail(data.email) : cleanEmail;
        if (returnedEmail && returnedEmail !== cleanEmail) {
          return "pending";
        }

        if (res.ok && data && data.success && data.code) {
          const finalCode = String(data.code).trim();
          const isUrl = finalCode.startsWith("http://") || finalCode.startsWith("https://");
          const msgTs = extractCodeTimestampMs(data.receivedAt, data.timestamp) || Date.now();
          repeatGuardRef.current = appendCodeToRepeatGuard(
            repeatGuardRef.current,
            cleanEmail,
            data.actionType || selectedAction,
            finalCode,
            msgTs
          );
          setResult({
            success: true,
            code: finalCode,
            email: cleanEmail,
            actionType: data.actionType || selectedAction,
            isLink: isUrl
          });
          setIsSearching(false);
          if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
          }
          return "done";
        }

        // Si el backend reporta sesión no válida
        if (res.status === 401) {
          setResult({
            success: false,
            email: cleanEmail,
            message: data?.error || data?.message || "Sesión expirada o no autorizada. Por favor vuelve a iniciar sesión."
          });
          setIsSearching(false);
          if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
          }
          return "done";
        }

        // Si hay un error explícito del backend (límite de tasa, etc.)
        if (res.status === 429 || (data && !data.success && data.error)) {
          setResult({
            success: false,
            email: cleanEmail,
            message: data?.error || data?.message || "Error al consultar el código. Intenta de nuevo."
          });
          setIsSearching(false);
          if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
          }
          return "done";
        }
      } catch (err: any) {
        if (err?.name === "AbortError" || searchIdRef.current !== mySearchId) {
          return "aborted";
        }
      } finally {
        inFlightRef.current = false;
      }
      return "pending";
    };

    const immediateStatus = await queryEndpoint();
    if (immediateStatus !== "pending" || searchIdRef.current !== mySearchId) return;

    pollingRef.current = setInterval(async () => {
      if (searchIdRef.current !== mySearchId || controller.signal.aborted) {
        if (pollingRef.current) {
          clearInterval(pollingRef.current);
          pollingRef.current = null;
        }
        return;
      }
      if (inFlightRef.current) return;
      attempts++;
      const status = await queryEndpoint();
      if (status !== "pending" || attempts >= maxAttempts) {
        if (pollingRef.current) {
          clearInterval(pollingRef.current);
          pollingRef.current = null;
        }
        if (status === "pending" && searchIdRef.current === mySearchId) {
          const waitingForNewCode = Boolean(
            previousVisibleCode ||
            (repeatGuardRef.current &&
              repeatGuardRef.current.email === cleanEmail &&
              repeatGuardRef.current.ignoreCodes.length > 0)
          );
          setIsSearching(false);
          setResult({
            success: false,
            email: cleanEmail,
            message: waitingForNewCode
              ? `Aún no se detecta un código nuevo distinto al anterior para '${cleanEmail}'. Solicita el nuevo código en Netflix y pulsa "Volver a intentar".`
              : `Aún no se ha detectado el correo de Netflix para '${cleanEmail}'. Ve a tu pantalla de Netflix, presiona la opción para enviar el código/enlace y vuelve a buscar en unos segundos.`
          });
        }
      }
    }, 3000);
  };

  const handleCancelSearch = () => {
    cancelActiveSearch();
    setIsSearching(false);
  };

  const handleCopyCode = (textToCopy: string) => {
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const getActionTitle = (type?: string) => {
    switch (type) {
      case "actualizar_hogar":
        return "Aprobación de Hogar Netflix";
      case "acceso_temporal":
        return "Acceso de Viaje";
      case "reset_password":
        return "Restablecimiento de Contraseña";
      case "verification_code":
        return "Código de Confirmación (6 Dígitos)";
      case "login_code":
        return "Código de Inicio (4 Dígitos)";
      default:
        return "Código o Enlace Encontrado";
    }
  };

  const isAdmin = currentUser?.role === "owner" || (currentUser?.role as string) === "admin";

  if (loadingInitialSession) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-slate-700 border-t-rose-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#060607] text-zinc-100 flex flex-col justify-between selection:bg-emerald-400/25 selection:text-emerald-200 relative">
      {/* Subtle Shopify grid & soft glow */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute inset-0 shp-grid-bg opacity-45 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_75%)]" />
        <div className="absolute -top-28 left-1/2 -translate-x-1/2 w-[700px] h-[300px] bg-emerald-400/[0.05] blur-[110px]" />
      </div>

      {/* NAVBAR */}
      <header className="shp-header-glass sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-8 h-8 rounded-xl bg-white text-black flex items-center justify-center font-bold shadow-sm group-hover:scale-105 transition-transform">
              <Tv className="w-4 h-4" />
            </div>
            <div className="font-bold text-sm text-white tracking-tight">
              HogarPro
            </div>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            {currentUser ? (
              <>
                <div className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-xs">
                  {isAdmin ? (
                    <>
                      <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="text-zinc-200 font-medium">Administrador</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="text-zinc-300 font-medium truncate max-w-[160px]">
                        Revendedor: <strong className="text-white">{currentUser.name}</strong>
                      </span>
                    </>
                  )}
                </div>

                <Link
                  href={isAdmin ? "/dashboard/owner" : "/dashboard/seller"}
                  className="shp-pill-secondary px-3.5 py-1.5 text-xs"
                >
                  {isAdmin ? "Panel" : "Mi Panel"}
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-full bg-white/[0.05] hover:bg-rose-950/50 text-zinc-400 hover:text-rose-300 border border-white/10 transition cursor-pointer"
                  title="Cerrar Sesión"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <Link
                href="/"
                className="shp-pill-secondary px-3.5 py-1.5 text-xs"
              >
                Volver al Inicio
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL */}
      <main className="relative z-10 max-w-4xl w-full mx-auto px-3.5 sm:px-6 py-7 sm:py-12 flex-1">
        {!currentUser ? (
          /* ========================================================================= */
          /* FORMULARIO DE INGRESO DIRECTO (REVENDEDOR & ADMINISTRADOR) */
          /* ========================================================================= */
          <div className="max-w-md mx-auto my-2 sm:my-4 shp-animate-in">
            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-white text-black flex items-center justify-center mx-auto mb-3.5 shadow-md">
                <Lock className="w-5 h-5" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-white">
                Terminal de Códigos
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 max-w-sm mx-auto leading-relaxed">
                Ingresa con tu cuenta autorizada para solicitar códigos de inicio, confirmación o enlaces de Netflix.
              </p>
            </div>

            <div className="rounded-3xl bg-[#0D0D10]/95 border border-white/[0.12] p-5 sm:p-7 shadow-2xl backdrop-blur-xl">
              {/* Selector de Rol Pill */}
              <div className="grid grid-cols-2 p-1 bg-[#060607] border border-white/10 rounded-full mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("seller");
                    setLoginError(null);
                  }}
                  className={`py-2 px-2 text-xs font-semibold rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    loginRole === "seller"
                      ? "bg-white text-black shadow-sm"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Revendedor</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("admin");
                    setLoginError(null);
                  }}
                  className={`py-2 px-2 text-xs font-semibold rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    loginRole === "admin"
                      ? "bg-white text-black shadow-sm"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Administrador</span>
                </button>
              </div>

              {loginError && (
                <div className="mb-4 p-3 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span className="leading-snug">{loginError}</span>
                </div>
              )}

              <form onSubmit={handleInPageLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    {loginRole === "seller" ? "Usuario o Correo" : "Correo de Administrador"}
                  </label>
                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none">
                      {loginRole === "seller" ? <User className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
                    </div>
                    <input
                      type={loginRole === "admin" ? "email" : "text"}
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder={loginRole === "seller" ? "usuario o usuario@hogarpro.com" : "admin@hogarpro.com"}
                      className="w-full shp-input pl-10 pr-3.5 py-2.5 text-sm placeholder-zinc-500 font-sans"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Contraseña
                  </label>
                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showLoginPassword ? "text" : "password"}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full shp-input pl-10 pr-10 py-2.5 text-sm placeholder-zinc-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white p-1 cursor-pointer"
                    >
                      {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loginLoading || !loginIdentifier.trim() || !loginPassword.trim()}
                  className="w-full mt-2 py-3 px-5 shp-pill-primary text-sm disabled:opacity-45 cursor-pointer"
                >
                  {loginLoading ? (
                    <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  ) : (
                    <>
                      <span className="truncate">{loginRole === "admin" ? "Ingresar como Administrador" : "Iniciar Sesión como Revendedor"}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-white/[0.08] text-center">
                <span className="text-[11px] text-zinc-500">
                  Canal seguro • Las solicitudes se auditan contra tu inventario autorizado
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* ========================================================================= */
          /* TERMINAL DE CONSULTA ACTIVA PARA USUARIO AUTENTICADO */
          /* ========================================================================= */
          <div className="shp-animate-in">
            <div className="text-center mb-6 sm:mb-8">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.05] border border-white/10 text-zinc-300 text-xs font-medium mb-3">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>{isAdmin ? "Acceso Administrador" : `Revendedor: ${currentUser.name}`}</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-[-0.03em]">
                Consulta de Códigos Netflix
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 max-w-lg mx-auto mt-2 leading-relaxed">
                Extracción minimalista de códigos de inicio, confirmación y enlaces en tiempo real.
              </p>
            </div>

            {/* TARJETA DE BÚSQUEDA CENTRAL */}
            <div className="rounded-3xl bg-[#0D0D10]/95 border border-white/[0.11] p-4 sm:p-7 shadow-2xl relative overflow-hidden mb-8">
              {/* SELECTOR DE ACCIÓN */}
              <div className="mb-6">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                    Tipo de Solicitud
                  </label>
                  <span className="text-[11px] text-zinc-500">
                    Elige una opción
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {ACTION_OPTIONS.map((opt) => {
                    const isSelected = selectedAction === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          cancelActiveSearch();
                          setIsSearching(false);
                          if (opt.id !== selectedAction) {
                            repeatGuardRef.current = null;
                          }
                          setSelectedAction(opt.id);
                          setResult(null);
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between gap-2 cursor-pointer min-h-[86px] sm:min-h-[96px] ${
                          isSelected 
                            ? "bg-white/[0.09] border-white/60 text-white shadow-sm ring-1 ring-white/25" 
                            : "bg-[#08080A] border-white/[0.08] text-zinc-400 hover:border-white/25 hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className={`p-1.5 rounded-xl shrink-0 ${isSelected ? "bg-white text-black" : "bg-white/[0.06] text-zinc-300"}`}>
                            {opt.icon}
                          </span>
                          <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                            isSelected ? "bg-emerald-400/15 text-emerald-300 border border-emerald-400/25" : "bg-white/[0.05] text-zinc-400"
                          }`}>
                            {opt.badge}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className={`text-xs font-semibold tracking-tight truncate ${isSelected ? "text-white" : "text-zinc-200"}`}>
                            {opt.label}
                          </div>
                          <div className="text-[10px] text-zinc-500 mt-0.5 leading-tight truncate">
                            {opt.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* FORMULARIO DE BÚSQUEDA */}
              <form onSubmit={handleSearch} noValidate className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                      Correo de la Cuenta Netflix
                    </label>
                    <span className="text-[10px] text-zinc-500">
                      Lectura directa en vivo
                    </span>
                  </div>

                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none z-10">
                      <Mail className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      inputMode="email"
                      autoComplete="off"
                      spellCheck={false}
                      required
                      placeholder="Escribe el correo de tu cuenta (ej: micuenta@gmail.com)"
                      value={email}
                      onChange={(e) => handleEmailChange(e.target.value)}
                      onBlur={() => {
                        setEmail(prev => cleanAccountEmail(prev));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setShowSuggestions(false);
                        }
                      }}
                      className="w-full shp-input pl-10 pr-4 py-3 text-xs sm:text-sm placeholder-zinc-500 font-mono"
                    />

                    {/* DROPDOWN DE SUGERENCIAS DE CUENTAS ASIGNADAS */}
                    {showSuggestions && suggestions.length > 0 && (
                      <div
                        ref={suggestionsBoxRef}
                        className="absolute left-0 right-0 top-full mt-2 z-30 bg-[#0D0D10]/95 border border-white/15 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl animate-in fade-in slide-in-from-top-1 duration-150"
                      >
                        <div className="px-3.5 py-2 bg-[#08080A] border-b border-white/10 flex items-center justify-between text-[11px] text-zinc-400">
                          <span className="flex items-center gap-1.5 font-medium text-emerald-400">
                            <Sparkles className="w-3 h-3" />
                            <span>Cuentas sugeridas de tu inventario:</span>
                          </span>
                          <span className="text-[10px] text-zinc-500 font-mono">
                            {suggestions.length} {suggestions.length === 1 ? "cuenta" : "cuentas"}
                          </span>
                        </div>

                        <div className="max-h-60 overflow-y-auto divide-y divide-white/[0.06]">
                          {suggestions.map((acc) => {
                            const clean = cleanAccountEmail(acc.email);
                            return (
                              <button
                                key={acc.id}
                                type="button"
                                onClick={() => handleSelectSuggestion(acc)}
                                className="w-full px-3.5 py-2.5 text-left hover:bg-white/[0.05] flex items-center justify-between gap-3 transition cursor-pointer group"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-mono font-medium text-zinc-200 group-hover:text-white transition truncate">
                                    {clean}
                                  </div>
                                  <div className="text-[10px] text-zinc-400 flex items-center gap-2 mt-0.5 flex-wrap">
                                    <span>{acc.platform || (acc as any).service || "Netflix"}</span>
                                    <span>•</span>
                                    <span>{acc.country || "Global"}</span>
                                    {(() => {
                                      const accStats = getAccountScreenStats(acc);
                                      const sellerScreens =
                                        currentUser && currentUser.role !== "owner" && (currentUser.role as string) !== "admin"
                                          ? getSellerAssignedScreens(acc, currentUser)
                                          : [];
                                      const isPerScreen = sellerScreens.length > 0 && !accStats.isFullSellerAccount;
                                      return (
                                        <>
                                          <span>•</span>
                                          <span>Perfiles: {accStats.occupiedCount}/{accStats.total}</span>
                                          {isPerScreen ? (
                                            <span className="px-2 py-0.5 rounded-full bg-indigo-950/70 text-indigo-300 border border-indigo-500/40 font-semibold">
                                              {sellerScreens.length === 1
                                                ? `Perfil #${sellerScreens[0].screenNumber}`
                                                : `Perfiles ${sellerScreens.map(s => `#${s.screenNumber}`).join(", ")}`}
                                            </span>
                                          ) : accStats.isFullSellerAccount ? (
                                            <span className="px-2 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300 border border-emerald-400/25 font-semibold">
                                              Cuenta
                                            </span>
                                          ) : null}
                                        </>
                                      );
                                    })()}
                                  </div>
                                </div>

                                <span className="text-[10px] font-medium px-2.5 py-1 rounded-full bg-white/[0.06] text-zinc-300 border border-white/10 group-hover:bg-white group-hover:text-black transition shrink-0">
                                  Usar cuenta
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Chips para autocompletar dominio rápido */}
                  <div className="flex items-center gap-1.5 flex-wrap mt-2.5">
                    <span className="text-[10px] sm:text-[11px] text-zinc-500 font-medium">Autocompletar:</span>
                    {["@gmail.com", "@hotmail.com", "@outlook.com"].map((dom) => (
                      <button
                        key={dom}
                        type="button"
                        onClick={() => {
                          const atIndex = email.indexOf("@");
                          const prefix = atIndex !== -1 ? email.substring(0, atIndex) : email;
                          if (prefix.trim()) {
                            cancelActiveSearch();
                            setIsSearching(false);
                            setResult(null);
                            const nextEmail = `${prefix.trim()}${dom}`;
                            if (cleanAccountEmail(nextEmail) !== repeatGuardRef.current?.email) {
                              repeatGuardRef.current = null;
                            }
                            setEmail(nextEmail);
                          }
                        }}
                        className="text-[10px] sm:text-[11px] px-2.5 py-0.5 rounded-full bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer"
                      >
                        {dom}
                      </button>
                    ))}
                  </div>

                  <p className="text-[11px] text-zinc-500 mt-2 leading-relaxed">
                    El sistema buscará el correo más reciente de Netflix correspondiente a esta cuenta y mostrará el código al instante.
                  </p>
                </div>

                <div className="pt-1">
                  {isSearching ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled
                        className="flex-1 py-3 px-5 rounded-full bg-white/80 text-black font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-wait"
                      >
                        <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                        <span className="truncate">Buscando en Netflix... ({secondsElapsed}s)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelSearch}
                        className="py-3 px-4 rounded-full bg-white/[0.06] hover:bg-white/10 text-zinc-300 font-medium text-xs border border-white/10 transition shrink-0 cursor-pointer"
                        title="Cancelar consulta"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="submit"
                      disabled={!email.trim()}
                      className="w-full py-3 px-5 shp-pill-primary text-xs sm:text-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Search className="w-4 h-4 shrink-0" />
                      <span>Buscar Código</span>
                    </button>
                  )}
                </div>
              </form>

              {/* ESTADO EN VIVO DURANTE LA BÚSQUEDA */}
              {isSearching && (
                <div className="mt-6 p-5 rounded-2xl bg-[#070709] border border-white/10 text-center animate-in fade-in duration-200">
                  <div className="w-8 h-8 rounded-full border-2 border-white/15 border-t-emerald-400 animate-spin mx-auto mb-2.5" />
                  <p className="text-xs sm:text-sm font-semibold text-white">
                    Consultando correo entrante de Netflix
                  </p>
                  <p className="text-xs font-mono text-zinc-400 mt-0.5 break-all">
                    {email}
                  </p>
                  <p className="text-xs text-emerald-400 mt-2">
                    Esperando emisión ({secondsElapsed} seg)...
                  </p>
                </div>
              )}

              {/* RESULTADO DE LA BÚSQUEDA */}
              {result && !isSearching && (
                <div className="mt-6 animate-in fade-in duration-200">
                  {result.success && result.code ? (
                    result.isLink ? (
                      /* RESULTADO: ENLACE OFICIAL */
                      <div className="p-5 sm:p-6 rounded-2xl bg-[#070709] border border-white/10 shadow-md">
                        <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
                          <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium uppercase tracking-wider">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>¡Enlace Encontrado!</span>
                          </div>
                          {result.email && (
                            <span className="text-[10px] font-mono text-zinc-400 bg-white/[0.05] px-2.5 py-0.5 rounded-full border border-white/10 truncate max-w-full">
                              {result.email}
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-bold text-white mb-1">
                          {getActionTitle(result.actionType)}
                        </h3>
                        <p className="text-xs text-zinc-400 mb-4">
                          Haz clic a continuación para abrir Netflix y confirmar tu dispositivo de inmediato:
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
                          <a
                            href={result.code}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shp-pill-primary py-2.5 px-4 text-xs"
                          >
                            <ExternalLink className="w-4 h-4 shrink-0" />
                            <span className="truncate">Abrir Enlace de Netflix</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => handleCopyCode(result.code!)}
                            className="shp-pill-secondary py-2.5 px-4 text-xs cursor-pointer"
                          >
                            {copied ? (
                              <>
                                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                                <span className="text-emerald-400">¡Enlace Copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4 shrink-0" />
                                <span>Copiar Enlace</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="p-3 rounded-xl bg-[#0D0D10] border border-white/10 text-[11px] text-emerald-300 font-mono break-all select-all">
                          {result.code}
                        </div>

                        <div className="mt-4 pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] text-zinc-500">¿Necesitas un enlace nuevo?</span>
                          <button
                            type="button"
                            onClick={() => handleSearch(undefined, { ignoreCode: result.code })}
                            className="shp-pill-secondary px-3 py-1.5 text-[11px] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Buscar nuevo enlace</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* RESULTADO: CÓDIGO NUMÉRICO */
                      <div className="p-5 sm:p-7 rounded-2xl bg-[#070709] border border-white/10 text-center shadow-md">
                        <div className="inline-flex items-center gap-1.5 text-emerald-400 text-xs font-medium uppercase tracking-wider mb-1.5">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{getActionTitle(result.actionType)}</span>
                        </div>
                        {result.email && (
                          <div className="mb-2.5">
                            <span className="text-[10px] font-mono text-zinc-400 bg-white/[0.05] px-2.5 py-0.5 rounded-full border border-white/10">
                              {result.email}
                            </span>
                          </div>
                        )}

                        <p className="text-xs text-zinc-400 mb-3">
                          Ingresa estos dígitos en la pantalla de Netflix:
                        </p>

                        <div className="my-3 py-4 px-7 sm:py-5 sm:px-10 rounded-2xl bg-[#0D0D10] border border-white/10 inline-block max-w-full overflow-hidden">
                          <span className="text-4xl sm:text-5xl font-bold font-mono tracking-[0.2em] text-white select-all break-all">
                            {result.code}
                          </span>
                        </div>

                        <div className="max-w-xs mx-auto mt-3 space-y-2">
                          <button
                            type="button"
                            onClick={() => handleCopyCode(result.code!)}
                            className="w-full py-2.5 px-4 shp-pill-primary text-xs cursor-pointer"
                          >
                            {copied ? (
                              <>
                                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span className="text-emerald-700 font-semibold">¡Código Copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4 shrink-0" />
                                <span>Copiar Código</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSearch(undefined, { ignoreCode: result.code })}
                            className="w-full py-2 px-3 shp-pill-secondary text-[11px] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3 shrink-0" />
                            <span>¿Pediste otro código? Buscar el más reciente</span>
                          </button>
                        </div>

                        <p className="text-[11px] text-zinc-500 mt-4">
                          Válido por aprox. 15 minutos. Si expiró, vuelve a solicitarlo en tu pantalla.
                        </p>
                      </div>
                    )
                  ) : (
                    /* RESULTADO: NO ENCONTRADO O TIMEOUT */
                    <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-amber-300 uppercase tracking-wider text-[11px] mb-1">
                          Aviso de Consulta
                        </div>
                        <p className="text-zinc-300 leading-relaxed font-sans mb-3 text-xs">
                          {result.message}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleSearch()}
                          className="px-3.5 py-1.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 font-medium text-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                          <span>Volver a intentar</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <CodigoHelpGuide className="mt-6 sm:mt-8" />
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#060607] py-5 px-4 text-center text-xs text-zinc-500">
        <p>© {new Date().getFullYear()} HogarPro Cloud. Terminal de Asistencia Técnica.</p>
      </footer>
    </div>
  );
}
