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
import { copyToClipboard } from "@/lib/clipboard";

type ActionType = "auto" | "actualizar_hogar" | "acceso_temporal" | "login_code" | "verification_code" | "reset_password";

interface ActionOption {
  id: ActionType;
  label: string;
  subtitle: string;
  helperTip: string;
  badge: string;
  icon: React.ReactNode;
}

const ACTION_OPTIONS: ActionOption[] = [
  {
    id: "login_code",
    label: "Código de Inicio",
    subtitle: "4 dígitos en TV o móvil",
    helperTip: "Úsalo cuando Netflix pida ingresar un código corto de 4 dígitos para iniciar sesión.",
    badge: "4 dígitos",
    icon: <Zap className="w-4 h-4 text-emerald-400" />
  },
  {
    id: "verification_code",
    label: "Código de Confirmación",
    subtitle: "6 dígitos de verificación",
    helperTip: "Úsalo cuando Netflix envíe un código de seguridad de 6 dígitos para confirmar tu identidad.",
    badge: "6 dígitos",
    icon: <Clock className="w-4 h-4 text-sky-400" />
  },
  {
    id: "actualizar_hogar",
    label: "Actualizar Hogar",
    subtitle: "Fijar Wi-Fi principal",
    helperTip: "Cuidado: cambia la red principal de toda la cuenta. Úsalo solo en el TV principal o cuenta completa.",
    badge: "Enlace",
    icon: <Home className="w-4 h-4 text-blue-400" />
  },
  {
    id: "acceso_temporal",
    label: "Acceso de Viaje",
    subtitle: "Ver temporalmente fuera",
    helperTip: "Recomendado para perfiles compartidos: da acceso temporal ('Estoy de viaje') sin desconectar otros TVs.",
    badge: "Enlace",
    icon: <Plane className="w-4 h-4 text-indigo-400" />
  },
  {
    id: "reset_password",
    label: "Cambiar Clave",
    subtitle: "Restablecer contraseña",
    helperTip: "Obtiene el enlace oficial de Netflix para asignar una contraseña nueva a la cuenta.",
    badge: "Enlace",
    icon: <KeyRound className="w-4 h-4 text-rose-400" />
  },
  {
    id: "auto",
    label: "El Más Reciente",
    subtitle: "Último correo recibido",
    helperTip: "¿No sabes qué llegó? Busca el último código o enlace válido recibido en los últimos 15 minutos.",
    badge: "Reciente",
    icon: <Search className="w-4 h-4 text-amber-400" />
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
    receivedAt?: string;
    priorCode?: string;
    errorType?: "validation" | "auth" | "rate_limit" | "network" | "timeout";
  } | null>(null);
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [totalSuggestionMatches, setTotalSuggestionMatches] = useState(0);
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
      const rawActionParam = (params.get("action") || params.get("actionType") || "").toLowerCase().trim();
      const normalizedActionParam =
        rawActionParam === "actualizar" || rawActionParam === "hogar" || rawActionParam === "household"
          ? "actualizar_hogar"
          : rawActionParam === "clave" ||
            rawActionParam === "reset" ||
            rawActionParam === "reset-password" ||
            rawActionParam === "password" ||
            rawActionParam === "restablecer" ||
            rawActionParam === "cambiar_clave"
            ? "reset_password"
            : rawActionParam;
      if (normalizedActionParam && ["login_code", "verification_code", "actualizar_hogar", "acceso_temporal", "reset_password", "auto"].includes(normalizedActionParam)) {
        setSelectedAction(normalizedActionParam as ActionType);
      }
    }

    syncAccountsFromCloud(true).then(() => setAccountsVersion(v => v + 1)).catch(console.warn);
    syncUsersFromCloud(true).catch(console.warn);

    const handleAccountsUpdated = () => setAccountsVersion(v => v + 1);
    window.addEventListener("streamhub_accounts_updated", handleAccountsUpdated);
    window.addEventListener("storage", handleAccountsUpdated);
    return () => {
      window.removeEventListener("streamhub_accounts_updated", handleAccountsUpdated);
      window.removeEventListener("storage", handleAccountsUpdated);
    };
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
  }, [currentUser, accountsVersion]);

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
            setCurrentUser(null);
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

  // Manejador del cambio de texto con filtro rápido (150ms) para sugerencias
  const filterAccountSuggestions = (rawVal: string) => {
    if (assignedAccounts.length === 0) {
      setSuggestions([]);
      setTotalSuggestionMatches(0);
      setShowSuggestions(false);
      return;
    }
    const trimmed = cleanAccountEmail(rawVal);
    const matches = trimmed
      ? assignedAccounts.filter((acc) => cleanAccountEmail(acc.email).includes(trimmed))
      : assignedAccounts;
    setTotalSuggestionMatches(matches.length);
    setSuggestions(matches.slice(0, 8));
    setShowSuggestions(matches.length > 0);
  };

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

    debounceTimerRef.current = setTimeout(() => {
      filterAccountSuggestions(val);
    }, 150);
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
  const handleSearch = async (e?: React.FormEvent, options?: { ignoreCode?: string; overrideAction?: ActionType }) => {
    if (e) e.preventDefault();
    cancelActiveSearch();
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    setShowSuggestions(false);

    const activeAction = options?.overrideAction ?? selectedAction;
    if (options?.overrideAction && options.overrideAction !== selectedAction) {
      setSelectedAction(options.overrideAction);
    }

    const cleanEmail = cleanAccountEmail(email);
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setIsSearching(false);
      setResult({
        success: false,
        email: cleanEmail,
        errorType: "validation",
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
        (!result.actionType || result.actionType === activeAction || activeAction === "auto")
        ? result.code
        : undefined);
    const preservedPriorCode =
      previousVisibleCode ||
      (repeatGuardRef.current?.email === cleanEmail && repeatGuardRef.current.ignoreCodes.length > 0
        ? repeatGuardRef.current.ignoreCodes[repeatGuardRef.current.ignoreCodes.length - 1]
        : undefined);

    if (repeatGuardRef.current && repeatGuardRef.current.email !== cleanEmail) {
      repeatGuardRef.current = null;
    }
    if (previousVisibleCode) {
      repeatGuardRef.current = appendCodeToRepeatGuard(
        repeatGuardRef.current,
        cleanEmail,
        result?.actionType || activeAction,
        previousVisibleCode,
        0
      );
    }

    const mySearchId = ++searchIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const searchStartedAt = Date.now();
    let localPolling: NodeJS.Timeout | null = null;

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
          actionType: activeAction,
          auth: sessionToken,
          t: String(Date.now())
        });
        applyRepeatGuardParams(
          queryParams,
          repeatGuardRef.current,
          cleanEmail,
          activeAction,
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
          const msgTs = activeAction === "reset_password"
            ? (data.receivedAt ? extractCodeTimestampMs(data.receivedAt, null) : 0)
            : (extractCodeTimestampMs(data.receivedAt, data.timestamp) || Date.now());
          repeatGuardRef.current = appendCodeToRepeatGuard(
            repeatGuardRef.current,
            cleanEmail,
            data.actionType || activeAction,
            finalCode,
            msgTs
          );
          setResult({
            success: true,
            code: finalCode,
            email: cleanEmail,
            actionType: data.actionType || activeAction,
            isLink: isUrl,
            receivedAt: data.receivedAt || data.timestamp || new Date().toISOString()
          });
          setIsSearching(false);
          if (pollingRef.current === localPolling) {
            if (localPolling) clearInterval(localPolling);
            pollingRef.current = null;
          }
          return "done";
        }

        // Si el backend reporta sesión no válida
        if (res.status === 401) {
          setResult({
            success: false,
            email: cleanEmail,
            errorType: "auth",
            priorCode: preservedPriorCode,
            message: data?.error || data?.message || "Tu sesión expiró o no está autorizada. Vuelve a iniciar sesión."
          });
          setIsSearching(false);
          if (pollingRef.current === localPolling) {
            if (localPolling) clearInterval(localPolling);
            pollingRef.current = null;
          }
          return "done";
        }

        // Si hay error de tasa o falla explícita del servidor
        if (res.status === 429 || !res.ok || (data && !data.success && data.error)) {
          setResult({
            success: false,
            email: cleanEmail,
            errorType: res.status === 429 ? "rate_limit" : "network",
            priorCode: preservedPriorCode,
            message: data?.error || data?.message || "No se pudo completar la consulta en el servidor. Intenta nuevamente."
          });
          setIsSearching(false);
          if (pollingRef.current === localPolling) {
            if (localPolling) clearInterval(localPolling);
            pollingRef.current = null;
          }
          return "done";
        }
      } catch (err: any) {
        if (err?.name === "AbortError" || searchIdRef.current !== mySearchId) {
          return "aborted";
        }
        setResult({
          success: false,
          email: cleanEmail,
          errorType: "network",
          priorCode: preservedPriorCode,
          message: "Error de conexión al consultar el servidor. Revisa tu internet e intenta nuevamente."
        });
        setIsSearching(false);
        if (pollingRef.current === localPolling) {
          if (localPolling) clearInterval(localPolling);
          pollingRef.current = null;
        }
        return "done";
      } finally {
        if (searchIdRef.current === mySearchId) {
          inFlightRef.current = false;
        }
      }
      return "pending";
    };

    const immediateStatus = await queryEndpoint();
    if (immediateStatus !== "pending" || searchIdRef.current !== mySearchId) return;

    localPolling = setInterval(async () => {
      if (searchIdRef.current !== mySearchId || controller.signal.aborted) {
        if (localPolling) clearInterval(localPolling);
        if (pollingRef.current === localPolling) {
          pollingRef.current = null;
        }
        return;
      }
      if (activeAction === "reset_password" && Date.now() - searchStartedAt >= 48000) {
        searchIdRef.current += 1;
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        controller.abort();
        inFlightRef.current = false;
        if (localPolling) clearInterval(localPolling);
        if (pollingRef.current === localPolling) {
          pollingRef.current = null;
        }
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
          errorType: "timeout",
          priorCode: preservedPriorCode,
          message: waitingForNewCode
            ? `Aún no recibimos un enlace nuevo de contraseña para '${cleanEmail}'. Solicita el nuevo correo en Netflix y pulsa "Volver a intentar".`
            : `No encontramos todavía el correo de restablecimiento para '${cleanEmail}'. Revisa los puntos de abajo o prueba con "El Más Reciente".`
        });
        return;
      }
      if (inFlightRef.current) return;
      attempts++;
      const status = await queryEndpoint();
      if (searchIdRef.current !== mySearchId) {
        if (localPolling) clearInterval(localPolling);
        if (pollingRef.current === localPolling) {
          pollingRef.current = null;
        }
        return;
      }
      if (status !== "pending" || attempts >= maxAttempts || (activeAction === "reset_password" && Date.now() - searchStartedAt >= 48000)) {
        if (localPolling) clearInterval(localPolling);
        if (pollingRef.current === localPolling) {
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
            errorType: "timeout",
            priorCode: preservedPriorCode,
            message: waitingForNewCode
              ? `Aún no recibimos un código nuevo distinto al anterior para '${cleanEmail}'. Solicita el nuevo envío en Netflix y pulsa "Volver a intentar".`
              : `No encontramos todavía el correo de Netflix para '${cleanEmail}'. Revisa los puntos de abajo o prueba con "El Más Reciente".`
          });
        }
      }
    }, 3000);
    pollingRef.current = localPolling;
  };

  const handleCancelSearch = () => {
    cancelActiveSearch();
    setIsSearching(false);
  };

  const handleCopyCode = async (textToCopy: string) => {
    const ok = await copyToClipboard(textToCopy);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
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
      <div role="status" aria-label="Cargando sesión" className="min-h-screen bg-[#060607] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white/15 border-t-emerald-400 rounded-full animate-spin" />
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
                <div className="hidden md:flex items-center gap-1.5 text-xs">
                  {isAdmin ? (
                    <>
                      <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="text-zinc-300 font-medium">Administrador</span>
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
                  aria-label="Cerrar sesión"
                  className="p-2 rounded-full bg-white/[0.05] hover:bg-rose-950/50 text-zinc-300 hover:text-rose-300 border border-white/10 transition cursor-pointer"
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
                Soporte de Códigos
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 max-w-sm mx-auto leading-relaxed">
                Acceso exclusivo para Revendedores y Administradores. Usa tus credenciales de HogarPro (no las de Netflix).
              </p>
            </div>

            <div className="rounded-3xl bg-[#0D0D10]/95 border border-white/[0.12] p-5 sm:p-7 shadow-2xl backdrop-blur-xl">
              {/* Selector de Rol Pill */}
              <div role="tablist" aria-label="Tipo de usuario" className="grid grid-cols-2 p-1 bg-[#060607] border border-white/10 rounded-full mb-5">
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginRole === "seller"}
                  onClick={() => {
                    setLoginRole("seller");
                    setLoginError(null);
                  }}
                  className={`py-2 px-2 text-xs font-semibold rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer ${loginRole === "seller"
                    ? "bg-white text-black shadow-sm"
                    : "text-zinc-400 hover:text-white"
                    }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Revendedor</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginRole === "admin"}
                  onClick={() => {
                    setLoginRole("admin");
                    setLoginError(null);
                  }}
                  className={`py-2 px-2 text-xs font-semibold rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer ${loginRole === "admin"
                    ? "bg-white text-black shadow-sm"
                    : "text-zinc-400 hover:text-white"
                    }`}
                >
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Administrador</span>
                </button>
              </div>

              {loginError && (
                <div role="alert" className="mb-4 p-3 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span className="leading-snug">{loginError}</span>
                </div>
              )}

              <form onSubmit={handleInPageLogin} className="space-y-4">
                <div>
                  <label htmlFor="terminal-login-id" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    {loginRole === "seller" ? "Usuario o Correo de HogarPro" : "Correo de Administrador"}
                  </label>
                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none">
                      {loginRole === "seller" ? <User className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
                    </div>
                    <input
                      id="terminal-login-id"
                      type={loginRole === "admin" ? "email" : "text"}
                      autoComplete="username"
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder={loginRole === "seller" ? "ej: carlos o carlos@hogarpro.com" : "admin@hogarpro.com"}
                      className="w-full shp-input pl-10 pr-3.5 py-2.5 text-sm placeholder-zinc-400 font-sans"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="terminal-login-pass" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Contraseña de HogarPro
                  </label>
                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="terminal-login-pass"
                      type={showLoginPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full shp-input pl-10 pr-10 py-2.5 text-sm placeholder-zinc-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      aria-label={showLoginPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                      aria-pressed={showLoginPassword}
                      title={showLoginPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-1.5 cursor-pointer"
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

              <div className="mt-5 pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>Canal privado HogarPro</span>
                <Link href="/" className="text-emerald-400 hover:text-emerald-300 underline underline-offset-4">
                  ¿Nuevo revendedor? Regístrate
                </Link>
              </div>
            </div>
          </div>
        ) : (
          /* ========================================================================= */
          /* TERMINAL DE CONSULTA ACTIVA PARA USUARIO AUTENTICADO */
          /* ========================================================================= */
          <div className="shp-animate-in">
            <div className="text-center mb-6 sm:mb-8">
              <p className="text-xs font-medium text-emerald-400 mb-2">
                {isAdmin ? "Acceso Administrador" : `Revendedor: ${currentUser.name}`}
              </p>
              <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-[-0.03em]">
                Consulta de Códigos Netflix
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 max-w-lg mx-auto mt-2 leading-relaxed">
                Elige qué te pide la pantalla de Netflix e ingresa el correo de esa cuenta para obtener el código o enlace al instante.
              </p>
            </div>

            {/* TARJETA DE BÚSQUEDA CENTRAL */}
            <div className="rounded-3xl bg-[#0D0D10]/95 border border-white/[0.11] p-4 sm:p-7 shadow-2xl relative overflow-hidden mb-8">
              {/* SELECTOR DE ACCIÓN */}
              <div className="mb-6">
                <div className="flex items-center justify-between mb-3">
                  <span id="action-selector-label" className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                    1. ¿Qué te pide Netflix?
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    Elige una opción
                  </span>
                </div>

                <div role="radiogroup" aria-labelledby="action-selector-label" className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {ACTION_OPTIONS.map((opt) => {
                    const isSelected = selectedAction === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          cancelActiveSearch();
                          setIsSearching(false);
                          if (opt.id !== selectedAction) {
                            repeatGuardRef.current = null;
                          }
                          setSelectedAction(opt.id);
                          setResult(null);
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between gap-2 cursor-pointer min-h-[92px] sm:min-h-[100px] ${isSelected
                          ? "bg-white/[0.09] border-white/60 text-white shadow-sm ring-1 ring-white/25"
                          : "bg-[#08080A] border-white/[0.08] text-zinc-400 hover:border-white/25 hover:bg-white/[0.04]"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className={`p-1.5 rounded-xl shrink-0 ${isSelected ? "bg-white text-black" : "bg-white/[0.06] text-zinc-300"}`}>
                            {opt.icon}
                          </span>
                          <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 ${isSelected ? "bg-emerald-400/15 text-emerald-300 border border-emerald-400/25" : "bg-white/[0.05] text-zinc-300"
                            }`}>
                            {opt.badge}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className={`text-xs font-semibold tracking-tight leading-snug ${isSelected ? "text-white" : "text-zinc-200"}`}>
                            {opt.label}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                            {opt.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Explicación contextual de la opción elegida */}
                {(() => {
                  const activeOpt = ACTION_OPTIONS.find((o) => o.id === selectedAction);
                  if (!activeOpt) return null;
                  return (
                    <div className="mt-3 px-3.5 py-2.5 rounded-2xl bg-[#070709] border border-white/[0.08] flex items-start gap-2 text-xs text-zinc-300 leading-relaxed">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-white">{activeOpt.label}:</strong> {activeOpt.helperTip}
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* FORMULARIO DE BÚSQUEDA */}
              <form onSubmit={handleSearch} noValidate className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="soporte-netflix-email" className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                      2. Correo de la Cuenta Netflix
                    </label>
                    <span className="text-[11px] text-zinc-400">
                      {assignedAccounts.length > 0 ? `${assignedAccounts.length} en tu inventario` : "Lectura directa en vivo"}
                    </span>
                  </div>

                  <div className="relative" ref={suggestionsBoxRef}>
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none z-10">
                      <Mail className="w-4 h-4" />
                    </div>
                    <input
                      id="soporte-netflix-email"
                      type="text"
                      inputMode="email"
                      autoComplete="off"
                      spellCheck={false}
                      required
                      placeholder="Escribe o elige el correo de Netflix (ej: cuenta@gmail.com)"
                      value={email}
                      onFocus={() => {
                        filterAccountSuggestions(email);
                      }}
                      onChange={(e) => handleEmailChange(e.target.value)}
                      onBlur={() => {
                        setEmail(prev => cleanAccountEmail(prev));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setShowSuggestions(false);
                        }
                      }}
                      className="w-full shp-input pl-10 pr-10 py-3 text-xs sm:text-sm placeholder-zinc-400 font-mono"
                    />
                    {email && (
                      <button
                        type="button"
                        onClick={() => {
                          handleEmailChange("");
                        }}
                        aria-label="Borrar correo escrito"
                        title="Borrar correo"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer z-10"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* DROPDOWN DE SUGERENCIAS DE CUENTAS ASIGNADAS */}
                    {showSuggestions && suggestions.length > 0 && (
                      <div
                        role="listbox"
                        aria-label="Cuentas sugeridas de tu inventario"
                        className="absolute left-0 right-0 top-full mt-2 z-30 bg-[#0D0D10]/95 border border-white/15 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl animate-in fade-in slide-in-from-top-1 duration-150"
                      >
                        <div className="px-3.5 py-2 bg-[#08080A] border-b border-white/10 flex items-center justify-between text-[11px] text-zinc-300">
                          <span className="flex items-center gap-1.5 font-medium text-emerald-400">
                            <Search className="w-3 h-3" />
                            <span>Cuentas sugeridas:</span>
                          </span>
                          <span className="text-[11px] text-zinc-400 font-mono">
                            {totalSuggestionMatches > suggestions.length
                              ? `Mostrando ${suggestions.length} de ${totalSuggestionMatches}`
                              : `${suggestions.length} ${suggestions.length === 1 ? "cuenta" : "cuentas"}`}
                          </span>
                        </div>

                        <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.06]">
                          {suggestions.map((acc) => {
                            const clean = cleanAccountEmail(acc.email);
                            return (
                              <button
                                key={acc.id}
                                type="button"
                                role="option"
                                aria-selected={cleanAccountEmail(email) === clean}
                                onClick={() => handleSelectSuggestion(acc)}
                                className="w-full px-3.5 py-2.5 text-left hover:bg-white/[0.05] flex items-center justify-between gap-3 transition cursor-pointer group"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-mono font-medium text-zinc-200 group-hover:text-white transition truncate">
                                    {clean}
                                  </div>
                                  <div className="text-[11px] text-zinc-400 flex items-center gap-2 mt-0.5 flex-wrap">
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
                                          {isAdmin && (
                                            <>
                                              <span>•</span>
                                              <span>Ocupación: {accStats.occupiedCount}/{accStats.total}</span>
                                            </>
                                          )}
                                          {isPerScreen ? (
                                            <span className="px-2 py-0.5 rounded-full bg-indigo-950/70 text-indigo-300 border border-indigo-500/40 font-semibold">
                                              {sellerScreens.length === 1
                                                ? `Tu acceso: Perfil #${sellerScreens[0].screenNumber}`
                                                : `Tus perfiles: ${sellerScreens.map(s => `#${s.screenNumber}`).join(", ")}`}
                                            </span>
                                          ) : accStats.isFullSellerAccount ? (
                                            <span className="px-2 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300 border border-emerald-400/25 font-semibold">
                                              Cuenta completa
                                            </span>
                                          ) : isAdmin && accStats.occupiedCount > 0 ? (
                                            <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300 border border-white/10 font-medium">
                                              Parcial
                                            </span>
                                          ) : null}
                                        </>
                                      );
                                    })()}
                                  </div>
                                </div>

                                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/[0.06] text-zinc-200 border border-white/10 group-hover:bg-white group-hover:text-black transition shrink-0">
                                  Usar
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
                    <span className="text-[11px] text-zinc-400 font-medium">Dominio rápido:</span>
                    {["@gmail.com", "@hotmail.com", "@outlook.com"].map((dom) => {
                      const hasPrefix = Boolean((email.includes("@") ? email.split("@")[0] : email).trim());
                      return (
                        <button
                          key={dom}
                          type="button"
                          disabled={!hasPrefix}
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
                          className="text-[11px] px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-40 disabled:cursor-not-allowed text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer"
                        >
                          {dom}
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[11px] text-zinc-400 mt-2 leading-relaxed">
                    Primero presiona la opción en Netflix (TV o celular) para que envíen el correo; luego pulsa Buscar Código.
                  </p>
                </div>

                <div className="pt-1">
                  {isSearching ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled
                        className="flex-1 py-3 px-5 rounded-full bg-white/85 text-black font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-wait"
                      >
                        <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                        <span className="truncate">Consultando ({secondsElapsed}s / {selectedAction === "reset_password" ? "~48s" : "~36s"})...</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelSearch}
                        aria-label="Cancelar búsqueda en curso"
                        className="py-3 px-4 rounded-full bg-white/[0.06] hover:bg-white/10 text-zinc-200 font-medium text-xs border border-white/15 transition shrink-0 cursor-pointer flex items-center gap-1.5"
                        title="Cancelar consulta"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancelar</span>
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
              <div aria-live="polite">
                {isSearching && (
                  <div className="mt-6 p-5 rounded-2xl bg-[#070709] border border-white/10 text-center animate-in fade-in duration-200">
                    <div className="w-8 h-8 rounded-full border-2 border-white/15 border-t-emerald-400 animate-spin mx-auto mb-2.5" />
                    <p className="text-xs sm:text-sm font-semibold text-white">
                      Buscando: {getActionTitle(selectedAction)}
                    </p>
                    <p className="text-xs font-mono text-zinc-300 mt-0.5 break-all">
                      {email}
                    </p>
                    <p className="text-xs text-emerald-400 mt-2">
                      Esperando llegada del correo ({secondsElapsed} seg)...
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-1">
                      Netflix puede demorar entre 15 y 90 s en entregar correos nuevos.
                    </p>
                  </div>
                )}
              </div>

              {/* RESULTADO DE LA BÚSQUEDA */}
              <div aria-live="polite">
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
                            <div className="flex flex-wrap items-center gap-2">
                              {result.email && (
                                <span className="text-[11px] font-mono text-zinc-300 bg-white/[0.05] px-2.5 py-0.5 rounded-full border border-white/10 truncate max-w-full">
                                  {result.email}
                                </span>
                              )}
                              {result.receivedAt && (
                                <span className="text-[11px] text-zinc-400 inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {new Date(result.receivedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                </span>
                              )}
                            </div>
                          </div>

                          <h3 className="text-base font-bold text-white mb-1">
                            {getActionTitle(result.actionType)}
                          </h3>
                          <p className="text-xs text-zinc-300 mb-4 leading-relaxed">
                            {result.actionType === "reset_password"
                              ? "Haz clic a continuación para abrir el formulario seguro de Netflix y establecer la nueva contraseña."
                              : result.actionType === "acceso_temporal"
                                ? "Haz clic a continuación para aprobar el acceso temporal ('Estoy de viaje') sin alterar el hogar principal."
                                : "Haz clic a continuación para abrir Netflix y confirmar tu dispositivo de inmediato:"}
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
                            <span className="text-[11px] text-zinc-400">¿Necesitas un enlace nuevo?</span>
                            <button
                              type="button"
                              onClick={() => handleSearch(undefined, { ignoreCode: result.code })}
                              className="shp-pill-secondary px-3 py-1.5 text-xs cursor-pointer"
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
                          <div className="flex flex-wrap items-center justify-center gap-2 mb-2.5">
                            {result.email && (
                              <span className="text-[11px] font-mono text-zinc-300 bg-white/[0.05] px-2.5 py-0.5 rounded-full border border-white/10">
                                {result.email}
                              </span>
                            )}
                            {result.receivedAt && (
                              <span className="text-[11px] text-zinc-400 inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {new Date(result.receivedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </span>
                            )}
                          </div>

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

                          <p className="text-[11px] text-zinc-400 mt-4">
                            Válido por aprox. 15 minutos. Si ya expiró, pide otro en tu pantalla y presiona &quot;Buscar el más reciente&quot;.
                          </p>
                        </div>
                      )
                    ) : (
                      /* RESULTADO: NO ENCONTRADO, ERROR O TIMEOUT */
                      <div
                        role="alert"
                        className={`p-4 sm:p-5 rounded-2xl border text-xs flex items-start gap-3 ${result.errorType === "auth" || result.errorType === "network"
                          ? "bg-rose-950/30 border-rose-500/35 text-rose-100"
                          : "bg-amber-950/20 border-amber-500/30 text-amber-100"
                          }`}
                      >
                        <AlertCircle
                          className={`w-5 h-5 shrink-0 mt-0.5 ${result.errorType === "auth" || result.errorType === "network" ? "text-rose-400" : "text-amber-400"
                            }`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold uppercase tracking-wider text-[11px] mb-1 text-white">
                            {result.errorType === "auth"
                              ? "Sesión Expirada"
                              : result.errorType === "network"
                                ? "Error de Conexión"
                                : "No Encontrado Todavía"}
                          </div>
                          <p className="text-zinc-200 leading-relaxed font-sans mb-3 text-xs">
                            {result.message}
                          </p>

                          {result.errorType === "timeout" && (
                            <ul className="text-[11px] text-zinc-300 space-y-1 mb-3 list-disc list-inside">
                              <li>Confirma que ya pulsaste &quot;Enviar código / enlace&quot; dentro de Netflix.</li>
                              <li>Revisa que el correo esté exacto (incluyendo alias <span className="font-mono">+tag</span> si aplica).</li>
                              <li>Si Netflix envió otro tipo de mensaje, prueba con &quot;El Más Reciente&quot;.</li>
                            </ul>
                          )}

                          {result.priorCode && (
                            <div className="mb-3 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-[11px] text-zinc-300 flex flex-wrap items-center justify-between gap-2">
                              <span>Último resultado previo encontrado:</span>
                              <span className="font-mono text-white font-semibold truncate max-w-[220px]">
                                {result.priorCode}
                              </span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            {result.errorType === "auth" ? (
                              <button
                                type="button"
                                onClick={handleLogout}
                                className="shp-pill-primary px-4 py-1.5 text-xs cursor-pointer"
                              >
                                Volver a Iniciar Sesión
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSearch()}
                                  className="px-3.5 py-2 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 font-medium text-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                                  <span>Volver a intentar</span>
                                </button>
                                {selectedAction !== "auto" && result.errorType === "timeout" && (
                                  <button
                                    type="button"
                                    onClick={() => handleSearch(undefined, { overrideAction: "auto" })}
                                    className="px-3.5 py-2 rounded-full bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-400/35 text-emerald-200 font-medium text-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Search className="w-3.5 h-3.5 shrink-0" />
                                    <span>Buscar el Más Reciente</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <CodigoHelpGuide className="mt-6 sm:mt-8" />
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#060607] py-5 px-4 text-center text-xs text-zinc-400">
        <p>© {new Date().getFullYear()} HogarPro Cloud. Soporte de Códigos.</p>
      </footer>
    </div>
  );
}
