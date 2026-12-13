"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  KeyRound,
  Tv,
  Copy,
  Check,
  Clock,
  Zap,
  Lock,
  ExternalLink,
  AlertCircle,
  Eye,
  EyeOff,
  User,
  Settings,
  LogOut,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  CheckCircle2,
  Globe,
  ArrowLeft,
  ArrowLeftRight,
  Menu,
  Users,
  Search,
  Monitor,
  MessageCircle,
  Plane,
  Home,
  Info
} from "lucide-react";
import {
  getCurrentUser,
  setCurrentUser,
  saveSystemUser,
  getStoredAccounts,
  getSystemUsers,
  syncAccountsFromCloud,
  syncUsersFromCloud,
  isAccountAssignedToSeller,
  getSellerAssignedScreens,
  getAccountScreenStats,
  StoredStreamingAccount,
  SystemUser
} from "@/lib/account-manager";
import { updatePasswordInFirebase } from "@/lib/firebase/auth-service";
import { cleanAccountEmail } from "@/lib/security";
import { parseLocalDateOnly, formatLocalYMD, formatDate } from "@/lib/utils";
import { copyToClipboard, buildWhatsAppUrl } from "@/lib/clipboard";
import LatamPhoneInput from "@/components/LatamPhoneInput";
import CodigoHelpGuide from "@/components/soporte/CodigoHelpGuide";

interface SellerFormattedAccount {
  id: string;
  service: string;
  email: string;
  profiles: string;
  country: string;
  assignmentLabel?: string;
  isPerScreen: boolean;
  expirationDate?: string;
  daysRemaining: number | null;
  isVerified?: StoredStreamingAccount["isVerified"] | "payment_issue";
}

export default function SellerLiveCodesPage() {
  const [currentUser, setCurrentUserState] = useState<SystemUser | null>(null);
  const [assignedAccounts, setAssignedAccounts] = useState<SellerFormattedAccount[]>([]);
  const [rawSellerAccounts, setRawSellerAccounts] = useState<StoredStreamingAccount[]>([]);
  const [copiedAccountId, setCopiedAccountId] = useState<string | null>(null);

  // Estados de Revendedores para simulación de vistas (Owner)
  const [availableSellers, setAvailableSellers] = useState<SystemUser[]>([]);
  const [simulatedSellerId, setSimulatedSellerId] = useState<string>("all");
  const [isLoadingAccounts, setIsLoadingAccounts] = useState<boolean>(true);
  const [accountSearchQuery, setAccountSearchQuery] = useState<string>("");
  const [showAllCards, setShowAllCards] = useState<boolean>(false);

  const router = useRouter();

  // Menú móvil deslizante de 3 rayas (Drawer)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Navegación de pestañas: "cuentas" | "calendario" | "configuracion"
  const [activeTab, setActiveTab] = useState<"cuentas" | "calendario" | "configuracion">("cuentas");

  // Estados del Calendario para Vendedor
  const [currentCalendarDate, setCurrentCalendarDate] = useState<Date>(new Date());
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(() => formatLocalYMD());
  const [calendarListMode, setCalendarListMode] = useState<"date" | "expiring" | "expired">("date");

  // Estados para Cambiar Contraseña del Vendedor
  const [currentPasswordInput, setCurrentPasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [confirmPasswordInput, setConfirmPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [showPassModalText, setShowPassModalText] = useState(false);

  const handleSelectTab = (tab: "cuentas" | "calendario" | "configuracion") => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState(null, "", url.toString());
    }
  };

  // Estados para Datos de la Cuenta (Nombre, Teléfono)
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  // CÁLCULO DE CUENTAS POR VENCER PARA EL VENDEDOR (PRÓXIMOS 7 DÍAS)
  const expiringSoonAccounts = React.useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return rawSellerAccounts.filter((a) => {
      const exp = parseLocalDateOnly(a.expirationDate);
      if (!exp) return false;
      const diff = Math.round((exp.getTime() - today.getTime()) / (1000 * 3600 * 24));
      return diff >= 0 && diff <= 7;
    });
  }, [rawSellerAccounts]);

  // CÁLCULO DE CUENTAS VENCIDAS PARA EL VENDEDOR
  const expiredAccounts = React.useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return rawSellerAccounts.filter((a) => {
      const exp = parseLocalDateOnly(a.expirationDate);
      if (!exp) return false;
      return exp < today;
    });
  }, [rawSellerAccounts]);

  // Nombres de los meses en español
  const monthNames = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  // CÁLCULO DE DÍAS Y DATOS DEL MES PARA EL CALENDARIO DEL VENDEDOR
  const calendarMonthData = React.useMemo(() => {
    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const startOffset = (firstDay + 6) % 7; // Lunes = 0, Domingo = 6
    const totalDays = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dayNumber: number; dateStr: string } | null> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ dayNumber: d, dateStr });
    }
    return { year, month, cells };
  }, [currentCalendarDate]);

  const handlePrevMonth = () => {
    setCurrentCalendarDate(new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentCalendarDate(new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() + 1, 1));
  };

  const handleTodayCalendar = () => {
    const now = new Date();
    setCurrentCalendarDate(now);
    setSelectedCalendarDate(formatLocalYMD(now));
    setCalendarListMode("date");
  };

  // MANEJO DE CAMBIO DE CONTRASEÑA
  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    const isSimulating = (currentUser?.role === "owner" || (currentUser?.role as string) === "admin") && simulatedSellerId !== "all";
    if (isSimulating) {
      setPasswordError("No puedes modificar contraseñas mientras simulas la vista de otro revendedor.");
      return;
    }

    if (!newPasswordInput.trim()) {
      setPasswordError("La nueva contraseña no puede estar vacía.");
      return;
    }

    if (newPasswordInput.trim().length < 6) {
      setPasswordError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }

    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordError("Las contraseñas no coinciden.");
      return;
    }

    // Validar contraseña actual siempre que el usuario tenga una configurada
    if (currentUser?.password && currentUser.password !== currentPasswordInput) {
      setPasswordError("Ingresa tu contraseña actual correctamente.");
      return;
    }

    if (!currentUser) {
      setPasswordError("No se encontró una sesión activa.");
      return;
    }

    const updatedUser: SystemUser = {
      ...currentUser,
      password: newPasswordInput.trim()
    };

    saveSystemUser(updatedUser);
    updatePasswordInFirebase(currentUser.id, newPasswordInput.trim()).catch(console.warn);
    setCurrentUser(updatedUser);
    setCurrentUserState(updatedUser);

    setPasswordSuccess("¡Tu contraseña ha sido actualizada con éxito!");
    setCurrentPasswordInput("");
    setNewPasswordInput("");
    setConfirmPasswordInput("");

    setTimeout(() => {
      setPasswordSuccess(null);
    }, 2500);
  };

  // MANEJO DE ACTUALIZACIÓN DE DATOS DEL PERFIL
  const handleUpdateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const isSimulating = (currentUser?.role === "owner" || (currentUser?.role as string) === "admin") && simulatedSellerId !== "all";
    if (!profileName.trim() || !currentUser || isSimulating) return;

    const updatedUser: SystemUser = {
      ...currentUser,
      name: profileName.trim(),
      phone: profilePhone.trim() || "Sin teléfono"
    };

    saveSystemUser(updatedUser);
    setCurrentUser(updatedUser);
    setCurrentUserState(updatedUser);

    setProfileSuccess("¡Datos de tu cuenta actualizados con éxito!");
    setTimeout(() => setProfileSuccess(null), 2500);
  };

  const handleLogout = () => {
    const isOwner = currentUser?.role === "owner" || (currentUser?.role as string) === "admin";
    setCurrentUser(null);
    if (isOwner) {
      router.push("/admin");
    } else {
      router.push("/");
    }
  };

  // Cambiar revendedor simulado (para Owner / Administrador)
  const handleSwitchSeller = (newSellerId: string) => {
    setSimulatedSellerId(newSellerId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (newSellerId === "all") {
        url.searchParams.delete("sellerId");
      } else {
        url.searchParams.set("sellerId", newSellerId);
      }
      window.history.replaceState(null, "", url.toString());
    }
    reloadSellerAccounts(newSellerId);
  };

  // Cargar cuentas asignadas al vendedor logueado o simular revendedor para el Owner
  const reloadSellerAccounts = (targetSellerIdOverride?: string) => {
    const user = getCurrentUser();
    if (!user) {
      router.push("/?error=login_required");
      return;
    }

    setCurrentUserState(user);

    // Cargar y almacenar lista de revendedores
    const allUsers = getSystemUsers();
    setAvailableSellers(allUsers);

    const allAccounts = getStoredAccounts();
    const isOwner = user.role === "owner" || (user.role as string) === "admin";
    const effectiveSimId = targetSellerIdOverride !== undefined ? targetSellerIdOverride : simulatedSellerId;

    let validAccs: StoredStreamingAccount[] = [];

    let targetIdentity: { id?: string; name?: string; email?: string } | null = null;

    if (isOwner) {
      if (effectiveSimId === "all") {
        validAccs = allAccounts;
        setProfileName("Vista Global Admin");
        setProfilePhone("Acceso Total");
      } else {
        const foundSeller = allUsers.find(
          u => u.id === effectiveSimId || (u.email && u.email.toLowerCase() === effectiveSimId.toLowerCase())
        );

        if (foundSeller) {
          setProfileName(foundSeller.name);
          setProfilePhone(foundSeller.phone || "Sin teléfono");
          targetIdentity = foundSeller;
          validAccs = allAccounts.filter(a => isAccountAssignedToSeller(a, foundSeller));
        } else {
          validAccs = allAccounts;
          setProfileName(user.name || "Administrador");
          setProfilePhone(user.phone || "");
        }
      }
    } else {
      setProfileName(user.name || "");
      setProfilePhone(user.phone || "");
      targetIdentity = user;
      validAccs = allAccounts.filter(a => isAccountAssignedToSeller(a, user));
    }

    // Ordenar primero las cuentas que están por vencer
    validAccs.sort((a, b) => {
      const parsedA = parseLocalDateOnly(a.expirationDate);
      const parsedB = parseLocalDateOnly(b.expirationDate);
      const validA = parsedA ? parsedA.getTime() : Number.MAX_SAFE_INTEGER;
      const validB = parsedB ? parsedB.getTime() : Number.MAX_SAFE_INTEGER;
      return validA - validB;
    });

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const formatted: SellerFormattedAccount[] = validAccs.map((a) => {
      const stats = getAccountScreenStats(a);
      const sellerScreens = targetIdentity ? getSellerAssignedScreens(a, targetIdentity) : [];
      const isPerScreen = Boolean(targetIdentity && !stats.isFullSellerAccount && sellerScreens.length > 0);
      const assignmentLabel = isPerScreen
        ? (sellerScreens.length === 1
          ? `Perfil #${sellerScreens[0].screenNumber}`
          : `Perfiles ${sellerScreens.map(s => `#${s.screenNumber}`).join(", ")}`)
        : (stats.isFullSellerAccount || a.sellerId)
          ? "Cuenta completa"
          : undefined;
      const expObj = parseLocalDateOnly(a.expirationDate);
      const daysRemaining = expObj
        ? Math.round((expObj.getTime() - todayStart.getTime()) / (1000 * 3600 * 24))
        : null;

      return {
        id: a.id,
        service: a.platform || "Netflix",
        email: a.email || "sin_correo@hogarpro.com",
        profiles: `${stats.occupiedCount}/${stats.total}`,
        country: a.country || "Global",
        assignmentLabel,
        isPerScreen,
        expirationDate: a.expirationDate,
        daysRemaining,
        isVerified: a.isVerified
      };
    });

    setAssignedAccounts(formatted);
    setRawSellerAccounts(validAccs);
    setIsLoadingAccounts(false);
  };

  useEffect(() => {
    let initialSellerId = "all";
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get("tab");
      if (tabParam === "calendario" || tabParam === "configuracion" || tabParam === "cuentas") {
        setActiveTab(tabParam);
      }
      const sellerParam = urlParams.get("sellerId");
      if (sellerParam) {
        initialSellerId = sellerParam;
        setSimulatedSellerId(sellerParam);
      }
    }

    reloadSellerAccounts(initialSellerId);

    // Sincronizar cuentas y revendedores desde Cloud Firestore
    Promise.all([
      syncAccountsFromCloud(true),
      syncUsersFromCloud(true)
    ]).then(() => {
      reloadSellerAccounts(initialSellerId);
    }).catch(console.warn);

    const handleUpdate = () => reloadSellerAccounts();
    window.addEventListener("storage", handleUpdate);
    window.addEventListener("streamhub_accounts_updated", handleUpdate);
    window.addEventListener("streamhub_users_updated", handleUpdate);

    return () => {
      window.removeEventListener("storage", handleUpdate);
      window.removeEventListener("streamhub_accounts_updated", handleUpdate);
      window.removeEventListener("streamhub_users_updated", handleUpdate);
    };
  }, []);

  const simulatedSellerObj = React.useMemo(() => {
    if (simulatedSellerId === "all") return null;
    return availableSellers.find(s => s.id === simulatedSellerId || (s.email && s.email.toLowerCase() === simulatedSellerId.toLowerCase())) || null;
  }, [simulatedSellerId, availableSellers]);

  const isOwnerOrAdmin = currentUser?.role === "owner" || (currentUser?.role as string) === "admin";
  const adminContact = React.useMemo(() => {
    return availableSellers.find((u) => u.role === "owner" || (u.role as string) === "admin") || null;
  }, [availableSellers]);
  const totalAlertAccounts = expiringSoonAccounts.length + expiredAccounts.length;

  const handleCopyAccountEmail = async (accId: string, rawEmail: string) => {
    const ok = await copyToClipboard(cleanAccountEmail(rawEmail));
    if (ok) {
      setCopiedAccountId(accId);
      setTimeout(() => setCopiedAccountId((prev) => (prev === accId ? null : prev)), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-[#060607] text-zinc-100 flex flex-col lg:flex-row w-full max-w-full selection:bg-emerald-400/25 selection:text-emerald-200">
      {/* BARRA SUPERIOR MÓVIL & TABLET STICKY CON MENÚ */}
      <div className="lg:hidden sticky top-0 z-40 shp-header-glass px-4 py-3 flex items-center justify-between">
        <Link href="/dashboard/seller" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-white text-black flex items-center justify-center font-bold shadow-sm">
            H
          </div>
          <div>
            <div className="font-bold text-white text-xs tracking-tight leading-none">HogarPro</div>
            <div className="text-[9px] text-zinc-400 font-medium uppercase tracking-wider mt-0.5">
              {isOwnerOrAdmin ? "Vista Revendedor" : "Portal de Revendedor"}
            </div>
          </div>
        </Link>

        {/* CONTROLES DERECHA */}
        <div className="flex items-center gap-2">
          {isOwnerOrAdmin && (
            <Link
              href="/dashboard/owner"
              className="shp-pill-secondary px-3 py-1.5 text-[11px]"
              title="Regresar a Panel de Control"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Admin</span>
            </Link>
          )}

          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 rounded-full bg-white/[0.06] text-zinc-200 hover:text-white hover:bg-white/10 border border-white/10 active:scale-95 transition flex items-center justify-center"
            title="Abrir menú de opciones"
            aria-label="Abrir menú"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* DRAWER MÓVIL / TABLET DESLIZABLE DESDE LA DERECHA */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          {/* Fondo con desenfoque (Backdrop Blur) */}
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-md animate-backdrop-fade transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Menú deslizable desde la derecha */}
          <div className="fixed inset-y-0 right-0 w-72 sm:w-80 max-w-[85vw] bg-[#0B0B0D] border-l border-white/10 shadow-2xl flex flex-col justify-between p-5 z-10 animate-drawer-right">
            <div>
              {/* Cabecera del Drawer con Logo y botón de cerrar */}
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-white text-black flex items-center justify-center font-bold shadow-sm">
                    H
                  </div>
                  <div>
                    <div className="font-bold text-white text-sm tracking-tight leading-none">
                      HogarPro
                    </div>
                    <div className="text-[9px] text-zinc-400 font-medium uppercase tracking-wider mt-0.5">
                      {isOwnerOrAdmin ? "Vista Revendedor" : "Portal de Revendedor"}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Cerrar menú"
                  className="p-1.5 rounded-full bg-white/[0.06] text-zinc-300 hover:text-white border border-white/10 transition cursor-pointer"
                  title="Cerrar menú"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Perfil del Vendedor en el Drawer */}
              <div className="mb-4 p-3 rounded-2xl bg-[#121216] border border-white/10 flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-400/10 text-emerald-400 flex items-center justify-center font-bold border border-emerald-400/20 text-xs">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                    <span>{simulatedSellerObj ? simulatedSellerObj.name : (currentUser?.name || "Vendedor")}</span>
                    {isOwnerOrAdmin && (
                      <span className="text-[8px] px-1.5 py-0.2 rounded-full bg-white text-black font-semibold uppercase">
                        {simulatedSellerObj ? "Simulación" : "Admin"}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-zinc-400 font-mono truncate">{simulatedSellerObj ? simulatedSellerObj.email : (currentUser?.email || "usuario@hogarpro.com")}</div>
                </div>
              </div>

              {/* Indicador de secciones */}
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 px-2 py-1 mb-2">
                Navegación
              </div>

              {/* Lista Vertical de Opciones */}
              <nav className="space-y-1 text-xs font-medium overflow-y-auto max-h-[calc(100vh-320px)] pr-1">
                <button
                  type="button"
                  onClick={() => {
                    handleSelectTab("cuentas");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition cursor-pointer ${activeTab === "cuentas"
                    ? "bg-white text-black font-semibold"
                    : "text-zinc-300 hover:text-white hover:bg-white/[0.06]"
                    }`}
                >
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4" />
                    <span>Mis Cuentas Asignadas</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${activeTab === "cuentas" ? "bg-black/15 text-black" : "bg-white/[0.06] text-zinc-300"
                    }`}>
                    {assignedAccounts.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleSelectTab("calendario");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition cursor-pointer ${activeTab === "calendario"
                    ? "bg-white text-black font-semibold"
                    : "text-zinc-300 hover:text-white hover:bg-white/[0.06]"
                    }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Calendar className="w-4 h-4" />
                    <span>Vencimientos</span>
                  </div>
                  {totalAlertAccounts > 0 && (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-medium border ${
                      expiredAccounts.length > 0
                        ? "bg-rose-500/20 text-rose-300 border-rose-500/35"
                        : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                    }`}>
                      {totalAlertAccounts}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleSelectTab("configuracion");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-full transition cursor-pointer ${activeTab === "configuracion"
                    ? "bg-white text-black font-semibold"
                    : "text-zinc-300 hover:text-white hover:bg-white/[0.06]"
                    }`}
                >
                  <Settings className="w-4 h-4" />
                  <span>Mi Perfil y Clave</span>
                </button>

                <Link
                  href="/soporte-codigos"
                  target="_blank"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition text-zinc-300 hover:text-white hover:bg-white/[0.06]"
                >
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4 text-emerald-400" />
                    <span>Terminal de Códigos</span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                </Link>
              </nav>
            </div>

            {/* Accesos Rápidos Inferiores del Drawer */}
            <div className="pt-4 border-t border-white/[0.08] space-y-2 text-xs">
              {isOwnerOrAdmin && (
                <Link
                  href="/dashboard/owner"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full flex items-center justify-between p-2.5 rounded-full bg-white/[0.06] border border-white/10 text-white font-semibold hover:bg-white/10 transition"
                >
                  <div className="flex items-center gap-2 pl-1">
                    <ArrowLeft className="w-4 h-4 text-emerald-400" />
                    <span>Volver a Panel Admin</span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                </Link>
              )}
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleLogout();
                }}
                className="w-full flex items-center gap-2 p-2.5 rounded-full text-rose-400 hover:text-rose-300 hover:bg-rose-950/25 transition font-medium"
              >
                <LogOut className="w-4 h-4 ml-1" />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SIDEBAR DESKTOP FIJO (lg+ para liberar ancho total en tablet y móvil) */}
      <aside className="w-64 border-r border-white/[0.08] bg-[#0B0B0D] p-5 hidden lg:flex flex-col justify-between fixed inset-y-0 left-0 z-30">
        <div className="flex-1 min-h-0 flex flex-col">
          <Link href="/dashboard/seller" className="flex items-center gap-3 mb-6 group shrink-0">
            <div className="w-10 h-10 rounded-xl bg-white text-black flex items-center justify-center font-bold text-lg shadow-sm group-hover:scale-105 transition-transform">
              H
            </div>
            <div>
              <div className="font-bold text-white tracking-tight text-base">HogarPro</div>
              <div className="text-[10px] text-emerald-400 font-medium uppercase tracking-wider flex items-center gap-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {isOwnerOrAdmin ? "Vista Revendedor" : "Portal Revendedor"}
              </div>
            </div>
          </Link>

          {/* NAVEGACIÓN PRINCIPAL */}
          <nav className="space-y-1 text-sm font-medium overflow-y-auto flex-1 pr-1">
            <button
              type="button"
              onClick={() => handleSelectTab("cuentas")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${activeTab === "cuentas"
                ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className={`w-4 h-4 ${activeTab === "cuentas" ? "text-emerald-400" : "text-zinc-400"}`} />
                <span>Mis Cuentas Asignadas</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300 font-mono">
                {assignedAccounts.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("calendario")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${activeTab === "calendario"
                ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
            >
              <div className="flex items-center gap-2.5">
                <Calendar className={`w-4 h-4 ${activeTab === "calendario" ? "text-emerald-400" : "text-zinc-400"}`} />
                <span>Vencimientos</span>
              </div>
              {totalAlertAccounts > 0 ? (
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-medium border ${
                  expiredAccounts.length > 0
                    ? "bg-rose-500/20 text-rose-300 border-rose-500/35"
                    : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                }`}>
                  {totalAlertAccounts}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("configuracion")}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${activeTab === "configuracion"
                ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
            >
              <Settings className={`w-4 h-4 ${activeTab === "configuracion" ? "text-emerald-400" : "text-zinc-400"}`} />
              <span>Mi Perfil y Clave</span>
            </button>

            <Link
              href="/soporte-codigos"
              target="_blank"
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition text-zinc-400 hover:text-white hover:bg-white/[0.04] group"
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-4 h-4 text-emerald-400" />
                <span>Terminal de Códigos</span>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-zinc-400 group-hover:text-zinc-200 transition" />
            </Link>
          </nav>
        </div>

        {/* PIE DEL SIDEBAR */}
        <div className="pt-4 mt-2 border-t border-white/[0.08] space-y-2 shrink-0 bg-[#0B0B0D]">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 text-xs text-zinc-400 hover:text-rose-400 transition py-2 px-3 rounded-xl hover:bg-rose-950/20 font-medium cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="flex-1 min-w-0 lg:ml-64 p-3.5 sm:p-6 lg:p-8 max-w-full overflow-x-hidden">
        {/* BANNER MODO VISTA CON SELECTOR DE REVENDEDORES */}
        {isOwnerOrAdmin && (
          <div className="mb-6 p-4 rounded-2xl bg-[#0D0D10] border border-white/[0.09] shadow-md">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-emerald-400/10 border border-emerald-400/20 flex items-center justify-center text-emerald-400 shrink-0 mt-1 sm:mt-0">
                  <ArrowLeftRight className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-white uppercase tracking-wider">Modo Vista de Revendedor</span>
                    <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300 border border-emerald-400/25 font-medium">
                      Sesión de Administrador
                    </span>
                    {simulatedSellerObj ? (
                      <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-white/10 text-white border border-white/15 font-medium">
                        Viendo como: {simulatedSellerObj.name}
                      </span>
                    ) : (
                      <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-white/[0.05] text-zinc-300 border border-white/10 font-medium">
                        Vista Global (Todas las Cuentas)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 mt-1">
                    Alterna entre cualquier revendedor para simular exactamente su portal y cuentas disponibles.
                  </p>
                </div>
              </div>

              {/* CONTROLES DEL BANNER: SELECTOR DE REVENDEDOR Y VOLVER */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5 bg-[#060607] border border-white/10 rounded-full px-3 py-1.5 shadow-sm">
                  <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-[11px] text-zinc-400 font-medium hidden sm:inline">Ver como:</span>
                  <select
                    value={simulatedSellerId}
                    onChange={(e) => handleSwitchSeller(e.target.value)}
                    className="bg-transparent text-zinc-200 text-xs font-medium focus:outline-none cursor-pointer pr-1"
                  >
                    <option value="all" className="bg-[#0D0D10] text-zinc-200">
                      Todas las Cuentas ({getStoredAccounts().length})
                    </option>
                    {availableSellers.filter(s => s.role !== "owner").map((s) => {
                      const count = getStoredAccounts().filter(a => isAccountAssignedToSeller(a, s)).length;
                      return (
                        <option key={s.id} value={s.id} className="bg-[#0D0D10] text-zinc-200">
                          {s.name} ({count} {count === 1 ? "cuenta" : "cuentas"})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <Link
                  href="/dashboard/owner"
                  className="shp-pill-secondary px-4 py-1.5 text-xs shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver al Panel</span>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* PILL BAR RÁPIDA EN MÓVIL/TABLET */}
        <div className="lg:hidden flex items-center gap-1.5 p-1 rounded-full bg-[#0D0D10] border border-white/[0.09] mb-5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => handleSelectTab("cuentas")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition cursor-pointer ${activeTab === "cuentas" ? "bg-white text-black" : "text-zinc-300 hover:text-white"
              }`}
          >
            Mis Cuentas ({assignedAccounts.length})
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab("calendario")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition inline-flex items-center gap-1.5 cursor-pointer ${activeTab === "calendario" ? "bg-white text-black" : "text-zinc-300 hover:text-white"
              }`}
          >
            <span>Vencimientos</span>
            {totalAlertAccounts > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                activeTab === "calendario"
                  ? "bg-black/15 text-black"
                  : expiredAccounts.length > 0
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-amber-500/20 text-amber-300"
              }`}>
                {totalAlertAccounts}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab("configuracion")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition cursor-pointer ${activeTab === "configuracion" ? "bg-white text-black" : "text-zinc-300 hover:text-white"
              }`}
          >
            Mi Perfil y Clave
          </button>
          <Link
            href="/soporte-codigos"
            target="_blank"
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 text-emerald-400 hover:text-emerald-300"
          >
            Códigos ↗
          </Link>
        </div>

        {/* HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 shp-animate-in">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-[-0.03em]">
              {activeTab === "cuentas" ? "Mis Cuentas Asignadas" : activeTab === "calendario" ? "Calendario de Vencimientos" : "Mi Perfil y Clave"}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              {activeTab === "cuentas"
                ? "Revisa tus perfiles o cuentas asignadas, su fecha de vencimiento y extrae códigos al instante."
                : activeTab === "calendario"
                  ? "Controla qué días vencen tus cuentas para solicitar renovaciones a tiempo."
                  : "Actualiza tu nombre, WhatsApp de contacto y contraseña personal de HogarPro."}
            </p>
          </div>

          {/* PERFIL DEL VENDEDOR */}
          <div className="flex items-center gap-3 bg-[#0D0D10] border border-white/[0.09] p-2.5 px-4 rounded-full shadow-sm w-fit">
            <div className="w-8 h-8 rounded-full bg-emerald-400/10 text-emerald-400 flex items-center justify-center font-bold border border-emerald-400/20">
              <User className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <span>{simulatedSellerObj ? simulatedSellerObj.name : (currentUser?.name || "Vendedor")}</span>
                {isOwnerOrAdmin && (
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-white text-black font-semibold uppercase tracking-wider">
                    {simulatedSellerObj ? "Simulación" : "Admin"}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-zinc-400 font-mono">{simulatedSellerObj ? simulatedSellerObj.email : (currentUser?.email || "usuario@hogarpro.com")}</div>
            </div>
            {activeTab !== "configuracion" && (
              <button
                type="button"
                onClick={() => handleSelectTab("configuracion")}
                aria-label="Ir a Mi Perfil y Clave"
                className="ml-1 shp-pill-secondary px-3 py-1.5 text-xs cursor-pointer"
                title="Ir a Mi Perfil y Clave"
              >
                <Settings className="w-3.5 h-3.5 text-zinc-300" />
                <span>Perfil</span>
              </button>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* VISTA 1: MI PERFIL Y CLAVE */}
        {/* ========================================================================= */}
        {activeTab === "configuracion" && (
          <div className="max-w-3xl space-y-6 animate-in fade-in duration-200">
            {isOwnerOrAdmin && simulatedSellerObj && (
              <div role="alert" className="p-4 rounded-2xl bg-amber-950/25 border border-amber-500/30 flex items-start gap-3 text-xs text-amber-100">
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-amber-300 font-semibold block">Modo Simulación Activo ({simulatedSellerObj.name})</strong>
                  <p className="text-zinc-300 mt-0.5 leading-relaxed">
                    Para evitar sobrescribir por error tus datos de Administrador, la edición de perfil y contraseña está bloqueada mientras simulas otro usuario. Edita sus datos desde el Panel Admin &rarr; Revendedores.
                  </p>
                </div>
              </div>
            )}

            {/* Tarjeta 1: Datos Personales */}
            <div className="bg-[#0D0D10] border border-white/[0.09] rounded-3xl p-5 sm:p-6 shadow-xl">
              <div className="flex items-center gap-3 mb-4 pb-4 border-b border-white/[0.08]">
                <div className="w-10 h-10 rounded-xl bg-white/[0.06] text-emerald-400 flex items-center justify-center font-bold border border-white/10">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-white">Datos Personales del Revendedor</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">Nombre y WhatsApp mostrados en tu cuenta</p>
                </div>
              </div>

              {profileSuccess && (
                <div role="status" className="mb-4 p-3 rounded-2xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{profileSuccess}</span>
                </div>
              )}

              <form onSubmit={handleUpdateProfile} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="seller-profile-name" className="block font-medium text-zinc-300 mb-1.5">Nombre Completo</label>
                    <input
                      id="seller-profile-name"
                      type="text"
                      required
                      disabled={Boolean(isOwnerOrAdmin && simulatedSellerObj)}
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full shp-input px-3.5 py-2.5 text-sm disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1.5">Teléfono / WhatsApp (LATAM)</label>
                    <LatamPhoneInput
                      value={profilePhone}
                      disabled={Boolean(isOwnerOrAdmin && simulatedSellerObj)}
                      onChange={(phone) => setProfilePhone(phone)}
                      placeholder="300 123 4567"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="seller-profile-email" className="block font-medium text-zinc-300 mb-1.5">Usuario / Correo de Acceso (Solo Lectura)</label>
                  <input
                    id="seller-profile-email"
                    type="text"
                    disabled
                    value={simulatedSellerObj ? simulatedSellerObj.email : (currentUser?.email || "")}
                    className="w-full bg-[#070709] border border-white/10 text-zinc-400 rounded-xl px-3.5 py-2.5 font-mono cursor-not-allowed"
                  />
                  <span className="text-[11px] text-zinc-400 mt-1 block">
                    Este es tu identificador fijo para iniciar sesión y recibir cuentas asignadas.
                  </span>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={Boolean(isOwnerOrAdmin && simulatedSellerObj)}
                    className="shp-pill-primary px-5 py-2.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Guardar Datos</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Tarjeta 2: Cambiar Contraseña */}
            <div className="bg-[#0D0D10] border border-white/[0.09] rounded-3xl p-5 sm:p-6 shadow-xl">
              <div className="flex items-center gap-3 mb-4 pb-4 border-b border-white/[0.08]">
                <div className="w-10 h-10 rounded-xl bg-white/[0.06] text-emerald-400 flex items-center justify-center font-bold border border-white/10">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-white">Seguridad y Contraseña</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">Actualiza tu clave personal para acceder a HogarPro</p>
                </div>
              </div>

              {passwordError && (
                <div role="alert" className="mb-4 p-3 rounded-2xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{passwordError}</span>
                </div>
              )}

              {passwordSuccess && (
                <div role="status" className="mb-4 p-3 rounded-2xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
                {currentUser?.password && !simulatedSellerObj && (
                  <div>
                    <label htmlFor="seller-current-pass" className="block font-medium text-zinc-300 mb-1.5">Contraseña Actual</label>
                    <input
                      id="seller-current-pass"
                      type={showPassModalText ? "text" : "password"}
                      required
                      placeholder="Ingresa tu contraseña actual"
                      value={currentPasswordInput}
                      onChange={(e) => setCurrentPasswordInput(e.target.value)}
                      className="w-full shp-input px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="seller-new-pass" className="block font-medium text-zinc-300">Nueva Contraseña</label>
                      <button
                        type="button"
                        onClick={() => setShowPassModalText(!showPassModalText)}
                        aria-label={showPassModalText ? "Ocultar contraseñas" : "Mostrar contraseñas"}
                        className="text-[11px] text-zinc-300 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        {showPassModalText ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        <span>{showPassModalText ? "Ocultar" : "Mostrar"}</span>
                      </button>
                    </div>
                    <input
                      id="seller-new-pass"
                      type={showPassModalText ? "text" : "password"}
                      minLength={6}
                      required
                      disabled={Boolean(isOwnerOrAdmin && simulatedSellerObj)}
                      placeholder="Mínimo 6 caracteres"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      className="w-full shp-input px-3.5 py-2.5 text-sm font-mono disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label htmlFor="seller-confirm-pass" className="block font-medium text-zinc-300 mb-1.5">Confirmar Nueva Contraseña</label>
                    <input
                      id="seller-confirm-pass"
                      type={showPassModalText ? "text" : "password"}
                      minLength={6}
                      required
                      disabled={Boolean(isOwnerOrAdmin && simulatedSellerObj)}
                      placeholder="Repite la nueva clave"
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      className="w-full shp-input px-3.5 py-2.5 text-sm font-mono disabled:opacity-50"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={Boolean(isOwnerOrAdmin && simulatedSellerObj)}
                    className="shp-pill-secondary px-5 py-2.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Lock className="w-4 h-4 text-emerald-400" />
                    <span>Actualizar Contraseña</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VISTA 2: CALENDARIO DE VENCIMIENTO DE CUENTAS DEL REVENDEDOR */}
        {/* ========================================================================= */}
        {activeTab === "calendario" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Acceso Directo a la Terminal de Códigos */}
            <div className="p-4 sm:p-5 rounded-3xl bg-[#0D0D10] border border-white/[0.09] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-emerald-400/10 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-400/20">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">¿Necesitas consultar un código o enlace para tus clientes?</div>
                  <div className="text-[11px] text-zinc-400">Abre directamente la Terminal de Códigos en vivo para buscar códigos OTP o enlaces.</div>
                </div>
              </div>
              <Link
                href="/soporte-codigos"
                target="_blank"
                className="shp-pill-primary px-4 py-2 text-xs shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Abrir Terminal de Códigos</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            {/* Encabezado del Calendario */}
            <div className="bg-[#0D0D10] border border-white/[0.09] rounded-3xl p-4 sm:p-6 shadow-xl relative overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-emerald-400 shrink-0">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                      Calendario de Vencimientos
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Toca cualquier día o tarjeta superior para ver exactamente qué cuentas renovar.
                    </p>
                  </div>
                </div>

                <div className="text-xs text-zinc-400 font-mono">
                  Total Asignadas: <strong className="text-white">{rawSellerAccounts.length}</strong>
                </div>
              </div>

              {/* KPIs de Alerta de Vencimientos (Interactivos) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                <button
                  type="button"
                  onClick={() => setCalendarListMode((m) => (m === "expiring" ? "date" : "expiring"))}
                  className={`p-4 rounded-2xl text-left transition border cursor-pointer ${
                    calendarListMode === "expiring"
                      ? "bg-amber-500/15 border-amber-400/60 ring-1 ring-amber-400/30"
                      : "bg-[#070709] border-amber-500/30 hover:border-amber-400/50"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-amber-300 font-semibold mb-1">
                    <span>Por Vencer (7 Días)</span>
                    <Clock className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-2xl font-bold text-white font-mono">{expiringSoonAccounts.length}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {calendarListMode === "expiring" ? "Mostrando lista abajo (clic para volver)" : "Clic para ver lista por vencer"}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCalendarListMode((m) => (m === "expired" ? "date" : "expired"))}
                  className={`p-4 rounded-2xl text-left transition border cursor-pointer ${
                    calendarListMode === "expired"
                      ? "bg-rose-500/15 border-rose-400/60 ring-1 ring-rose-400/30"
                      : "bg-[#070709] border-rose-500/30 hover:border-rose-400/50"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-rose-300 font-semibold mb-1">
                    <span>Ya Vencidas</span>
                    <AlertCircle className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-2xl font-bold text-white font-mono">{expiredAccounts.length}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {calendarListMode === "expired" ? "Mostrando vencidas abajo (clic para volver)" : "Clic para ver y pedir renovación"}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCalendarListMode("date")}
                  className="p-4 rounded-2xl text-left bg-[#070709] border border-white/10 hover:border-white/25 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs text-emerald-300 font-semibold mb-1">
                    <span>Vigentes (&gt; 7 días)</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-bold text-white font-mono">
                    {Math.max(0, rawSellerAccounts.length - expiredAccounts.length - expiringSoonAccounts.length)}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">Sin vencimiento cercano</div>
                </button>
              </div>

              {/* Leyenda de colores del calendario */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400 mb-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" /> Vence hoy / vencida
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" /> Vence en 1–7 días
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/70" /> Vencimiento futuro (&gt; 7d)
                </span>
              </div>

              {/* Controles de Navegación del Mes */}
              <div className="flex items-center justify-between gap-3 mb-4 p-3 rounded-2xl bg-[#070709] border border-white/10">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    aria-label="Mes anterior"
                    className="p-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 text-white transition border border-white/10 cursor-pointer"
                    title="Mes Anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-emerald-400" />
                    <span>{monthNames[calendarMonthData.month]} {calendarMonthData.year}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    aria-label="Mes siguiente"
                    className="p-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 text-white transition border border-white/10 cursor-pointer"
                    title="Mes Siguiente"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleTodayCalendar}
                  className="shp-pill-secondary px-3.5 py-1.5 text-xs cursor-pointer"
                >
                  Hoy
                </button>
              </div>

              {/* Grid del Calendario */}
              <div className="rounded-2xl border border-white/10 bg-[#070709] overflow-hidden mb-6 shadow-inner">
                {/* Días de la semana */}
                <div className="grid grid-cols-7 text-center py-2.5 bg-[#0D0D10] border-b border-white/[0.08] text-[10px] sm:text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  <div>Lun</div>
                  <div>Mar</div>
                  <div>Mié</div>
                  <div>Jue</div>
                  <div>Vie</div>
                  <div>Sáb</div>
                  <div>Dom</div>
                </div>

                {/* Celdas de los días */}
                <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-white/[0.06]">
                  {calendarMonthData.cells.map((cell, idx) => {
                    if (!cell) {
                      return (
                        <div key={`empty-seller-${idx}`} className="min-h-[64px] sm:min-h-[82px] bg-[#060607]/60 p-1.5" />
                      );
                    }

                    const todayStr = formatLocalYMD();
                    const isToday = cell.dateStr === todayStr;
                    const isSelected = calendarListMode === "date" && cell.dateStr === selectedCalendarDate;

                    const expiringAccountsToday = rawSellerAccounts.filter(a => {
                      if (!a.expirationDate) return false;
                      return a.expirationDate.split("T")[0] === cell.dateStr;
                    });
                    const hasExpiring = expiringAccountsToday.length > 0;
                    const cellDiffDays = Math.round(
                      ((parseLocalDateOnly(cell.dateStr)?.getTime() || 0) -
                        (parseLocalDateOnly(todayStr)?.getTime() || 0)) /
                        (1000 * 3600 * 24)
                    );
                    const cellUrgencyClass = !hasExpiring
                      ? isSelected
                        ? "bg-white/[0.08] text-white"
                        : "bg-[#09090B] hover:bg-white/[0.04] text-zinc-300"
                      : cellDiffDays <= 0
                        ? "bg-rose-950/55 hover:bg-rose-950/75 text-rose-100"
                        : cellDiffDays <= 7
                          ? "bg-amber-950/45 hover:bg-amber-950/65 text-amber-100"
                          : "bg-emerald-950/35 hover:bg-emerald-950/55 text-emerald-100";

                    return (
                      <button
                        type="button"
                        key={cell.dateStr}
                        onClick={() => {
                          setSelectedCalendarDate(cell.dateStr);
                          setCalendarListMode("date");
                        }}
                        className={`min-h-[64px] sm:min-h-[82px] p-1.5 sm:p-2 flex flex-col justify-between text-left transition cursor-pointer select-none relative ${cellUrgencyClass} ${
                          isSelected ? "ring-2 ring-inset ring-white" : ""
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span
                            className={`text-xs font-mono font-bold ${
                              isToday
                                ? "w-5 h-5 rounded-full bg-white text-black flex items-center justify-center text-[11px]"
                                : "text-current"
                            }`}
                          >
                            {cell.dayNumber}
                          </span>

                          {isToday && (
                            <span className="hidden sm:inline text-[9px] font-semibold uppercase text-emerald-300 bg-emerald-400/15 px-1.5 py-0.2 rounded-full">
                              Hoy
                            </span>
                          )}
                        </div>

                        {hasExpiring && (
                          <div
                            className={`mt-1 rounded-full px-1.5 py-0.5 text-[9px] sm:text-[10px] font-semibold tracking-tight truncate border flex items-center gap-1 w-full ${
                              cellDiffDays <= 0
                                ? "bg-rose-500/20 border-rose-400/40 text-rose-200"
                                : cellDiffDays <= 7
                                  ? "bg-amber-500/20 border-amber-400/40 text-amber-200"
                                  : "bg-emerald-400/15 border-emerald-400/35 text-emerald-200"
                            }`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0 hidden sm:inline-block" />
                            <span className="truncate">
                              {expiringAccountsToday.length}
                              <span className="hidden sm:inline"> {expiringAccountsToday.length === 1 ? "vence" : "vencen"}</span>
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PANEL DETALLADO (POR DÍA O FILTRO POR VENCER / VENCIDAS) */}
              {(() => {
                const todayStr = formatLocalYMD();
                const dayAccounts =
                  calendarListMode === "expiring"
                    ? expiringSoonAccounts
                    : calendarListMode === "expired"
                      ? expiredAccounts
                      : rawSellerAccounts.filter(a => {
                          if (!a.expirationDate) return false;
                          return a.expirationDate.split("T")[0] === selectedCalendarDate;
                        });

                const headingText =
                  calendarListMode === "expiring"
                    ? "Cuentas por Vencer (Próximos 7 Días)"
                    : calendarListMode === "expired"
                      ? "Cuentas Ya Vencidas"
                      : `Vencimientos el ${formatDate(selectedCalendarDate)}`;

                return (
                  <div className="p-4 sm:p-6 rounded-3xl bg-[#070709] border border-white/[0.09] shadow-xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/[0.08] mb-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                        <h3 className="text-sm sm:text-base font-bold text-white">
                          {headingText}
                        </h3>
                        {calendarListMode !== "date" && (
                          <button
                            type="button"
                            onClick={() => setCalendarListMode("date")}
                            className="text-[11px] text-zinc-300 hover:text-white underline underline-offset-4 cursor-pointer"
                          >
                            Ver día seleccionado
                          </button>
                        )}
                      </div>
                      <span className="text-xs font-semibold font-mono px-2.5 py-0.5 rounded-full bg-white/[0.06] text-zinc-200 border border-white/10 w-fit">
                        {dayAccounts.length} {dayAccounts.length === 1 ? "cuenta" : "cuentas"}
                      </span>
                    </div>

                    {dayAccounts.length === 0 ? (
                      <div className="p-6 rounded-2xl bg-[#0D0D10] border border-dashed border-white/10 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                          {calendarListMode === "expiring"
                            ? "No tienes cuentas por vencer en los próximos 7 días."
                            : calendarListMode === "expired"
                              ? "¡Todo al día! No tienes cuentas vencidas."
                              : `No tienes cuentas programadas para vencer el ${formatDate(selectedCalendarDate)}.`}
                        </span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {dayAccounts.map((acc) => {
                          const expDateObj = parseLocalDateOnly(acc.expirationDate);
                          const todayStart = parseLocalDateOnly(todayStr) || new Date();
                          const diffDays = expDateObj
                            ? Math.round((expDateObj.getTime() - todayStart.getTime()) / (1000 * 3600 * 24))
                            : null;
                          const isExpired = diffDays !== null && diffDays < 0;
                          const statusText =
                            diffDays === null
                              ? "Sin fecha"
                              : diffDays < 0
                                ? `Vencida (${Math.abs(diffDays)}d)`
                                : diffDays === 0
                                  ? "Vence hoy"
                                  : `En ${diffDays}d`;

                          const waRenewUrl = buildWhatsAppUrl(
                            adminContact?.phone,
                            `Hola${adminContact?.name ? ` ${adminContact.name}` : ""}, necesito renovar mi cuenta ${acc.platform} (${cleanAccountEmail(acc.email)}), vencimiento: ${acc.expirationDate || "pendiente"}.`
                          );

                          return (
                            <div
                              key={acc.id}
                              className={`p-4 rounded-2xl bg-[#0D0D10] border shadow-lg flex flex-col justify-between ${
                                isExpired
                                  ? "border-rose-500/35"
                                  : diffDays !== null && diffDays <= 7
                                    ? "border-amber-500/35"
                                    : "border-white/10"
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/[0.06] text-zinc-200 border border-white/10 truncate max-w-[120px]">
                                      {acc.platform}
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono text-zinc-300 bg-black/50 border border-white/10 shrink-0">
                                      <Globe className="w-2.5 h-2.5 text-emerald-400" />
                                      <span>{acc.country || "Global"}</span>
                                    </span>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                                      isExpired
                                        ? "bg-rose-950/60 text-rose-300 border-rose-500/40"
                                        : diffDays !== null && diffDays <= 7
                                          ? "bg-amber-950/60 text-amber-300 border-amber-500/40"
                                          : "bg-emerald-400/10 text-emerald-300 border-emerald-400/25"
                                    }`}
                                  >
                                    {statusText}
                                  </span>
                                </div>

                                <div className="font-mono text-xs font-semibold text-white break-all mb-1">
                                  {cleanAccountEmail(acc.email)}
                                </div>

                                <div className="text-[11px] text-zinc-400 flex items-center justify-between mt-2 pt-2 border-t border-white/[0.08]">
                                  {(() => {
                                    const viewSeller =
                                      currentUser?.role === "owner" && simulatedSellerId !== "all"
                                        ? availableSellers.find(s => s.id === simulatedSellerId) || null
                                        : currentUser?.role !== "owner"
                                          ? currentUser
                                          : null;
                                    const calStats = getAccountScreenStats(acc);
                                    const calScreens = viewSeller ? getSellerAssignedScreens(acc, viewSeller) : [];
                                    const isPerScreen = Boolean(viewSeller && !calStats.isFullSellerAccount && calScreens.length > 0);
                                    return isPerScreen ? (
                                      <span>
                                        Tu acceso:{" "}
                                        <strong className="text-indigo-300 font-mono">
                                          {calScreens.length === 1
                                            ? `Perfil #${calScreens[0].screenNumber}`
                                            : `Perfiles ${calScreens.map(s => `#${s.screenNumber}`).join(", ")}`}
                                        </strong>
                                      </span>
                                    ) : (
                                      <span>
                                        Acceso: <strong className="text-emerald-300">Cuenta completa ({calStats.occupiedCount}/{calStats.total})</strong>
                                      </span>
                                    );
                                  })()}
                                  <span>Vence: <strong className="text-zinc-200 font-mono">{formatDate(acc.expirationDate || "")}</strong></span>
                                </div>
                              </div>

                              <div className="mt-3 pt-3 border-t border-white/[0.08] flex flex-wrap gap-2">
                                <Link
                                  href={`/soporte-codigos?email=${encodeURIComponent(cleanAccountEmail(acc.email))}`}
                                  target="_blank"
                                  className="flex-1 py-2 px-3 shp-pill-primary text-[11px]"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>Consultar Códigos</span>
                                </Link>
                                {waRenewUrl && (
                                  <a
                                    href={waRenewUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="py-2 px-3 rounded-full bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                                    title="Solicitar renovación al Administrador por WhatsApp"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    <span>Renovar</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VISTA 3: MIS CUENTAS ASIGNADAS Y TERMINAL DE CÓDIGOS */}
        {/* ========================================================================= */}
        {activeTab === "cuentas" && (
          <>
            {/* PORTAL DE CÓDIGOS LINK BANNER */}
            <div className="bg-[#0D0D10] border border-white/[0.09] rounded-3xl p-5 sm:p-6 mb-6 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-white text-black flex items-center justify-center shadow-md shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">
                    Terminal de Códigos y Enlaces en Vivo
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                    Consulta códigos de 4 o 6 dígitos, enlaces de Hogar o Acceso de Viaje sin pedir contraseñas de correo.
                  </p>
                </div>
              </div>
              <Link
                href="/soporte-codigos"
                target="_blank"
                className="shp-pill-primary py-2.5 px-5 text-xs shrink-0"
              >
                <span>Abrir Terminal de Códigos</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            {isLoadingAccounts && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="p-4 rounded-2xl bg-[#0D0D10] border border-white/[0.08] animate-pulse space-y-3">
                    <div className="h-4 bg-white/10 rounded w-1/2" />
                    <div className="h-3 bg-white/10 rounded w-3/4" />
                    <div className="h-3 bg-white/[0.06] rounded w-2/3" />
                  </div>
                ))}
              </div>
            )}

            {!isLoadingAccounts && assignedAccounts.length === 0 && (
              <div className="bg-[#0D0D10] border border-white/[0.09] rounded-3xl p-8 text-center mb-6">
                <Tv className="w-10 h-10 text-zinc-500 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-white">No tienes cuentas asignadas actualmente</h3>
                <p className="text-xs text-zinc-400 mt-1.5 max-w-md mx-auto leading-relaxed">
                  Cuando el Administrador te asigne un Perfil individual o una Cuenta completa, aparecerá aquí lista para copiar y extraer códigos.
                </p>
                {(() => {
                  const waUrl = buildWhatsAppUrl(
                    adminContact?.phone,
                    `Hola${adminContact?.name ? ` ${adminContact.name}` : ""}, soy ${currentUser?.name || "revendedor"} en HogarPro y estoy listo para recibir mis primeras cuentas asignadas.`
                  );
                  return waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 mt-4 shp-pill-primary px-5 py-2.5 text-xs"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Solicitar Cuentas por WhatsApp</span>
                    </a>
                  ) : null;
                })()}
              </div>
            )}

            {/* SECCIÓN 4: CATÁLOGO DE CUENTAS ASIGNADAS */}
            {!isLoadingAccounts && assignedAccounts.length > 0 && (
              <div className="bg-[#0D0D10] border border-white/[0.09] rounded-3xl p-4 sm:p-6 mb-6 shadow-lg">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3 pb-3 border-b border-white/[0.08]">
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                      Mis Cuentas Asignadas ({assignedAccounts.length})
                    </h3>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      <span className="text-indigo-300 font-medium">Perfil</span> = solo tus pantallas asignadas •{" "}
                      <span className="text-emerald-300 font-medium">Cuenta completa</span> = acceso exclusivo total
                    </p>
                  </div>

                  <div className="relative w-full sm:w-72">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Buscar por correo, plataforma, país o perfil..."
                      aria-label="Buscar cuentas asignadas"
                      value={accountSearchQuery}
                      onChange={(e) => setAccountSearchQuery(e.target.value)}
                      className="w-full shp-input pl-8 pr-8 py-2 text-xs placeholder-zinc-400"
                    />
                    {accountSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setAccountSearchQuery("")}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-0.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {(() => {
                  const filteredAccounts = assignedAccounts.filter(a => {
                    if (!accountSearchQuery.trim()) return true;
                    const q = accountSearchQuery.toLowerCase().trim();
                    return (
                      (a.email || "").toLowerCase().includes(q) ||
                      (a.service || "").toLowerCase().includes(q) ||
                      (a.country || "").toLowerCase().includes(q) ||
                      (a.assignmentLabel || "").toLowerCase().includes(q)
                    );
                  });

                  const isFiltering = accountSearchQuery.trim().length > 0;
                  const displayAccounts = showAllCards || isFiltering ? filteredAccounts : filteredAccounts.slice(0, 8);

                  if (filteredAccounts.length === 0) {
                    return (
                      <div className="p-6 rounded-2xl bg-[#070709] border border-dashed border-white/10 text-center space-y-2">
                        <p className="text-xs text-zinc-300">
                          No se encontraron cuentas que coincidan con &quot;{accountSearchQuery}&quot;.
                        </p>
                        <button
                          type="button"
                          onClick={() => setAccountSearchQuery("")}
                          className="shp-pill-secondary px-3.5 py-1.5 text-xs cursor-pointer"
                        >
                          Limpiar búsqueda
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {displayAccounts.map((acc) => {
                          const cleanAccEmail = cleanAccountEmail(acc.email);
                          const isExpired = acc.daysRemaining !== null && acc.daysRemaining < 0;
                          const isExpiringSoon = acc.daysRemaining !== null && acc.daysRemaining >= 0 && acc.daysRemaining <= 7;
                          const isCopied = copiedAccountId === acc.id;

                          return (
                            <div
                              key={acc.id}
                              className={`p-4 rounded-2xl border bg-[#070709] hover:bg-[#101014] text-zinc-300 transition-all duration-200 flex flex-col justify-between gap-3 ${
                                isExpired
                                  ? "border-rose-500/40"
                                  : isExpiringSoon
                                    ? "border-amber-500/40"
                                    : "border-white/[0.09] hover:border-white/25"
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-1.5 mb-2">
                                  <span className="text-xs font-semibold truncate max-w-[110px] text-white">
                                    {acc.service}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {acc.assignmentLabel && (
                                      <span
                                        title={acc.isPerScreen ? "Solo tienes asignados estos perfiles específicos" : "Acceso completo a toda la cuenta"}
                                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                          acc.isPerScreen
                                            ? "bg-indigo-950/80 text-indigo-300 border border-indigo-500/40"
                                            : "bg-emerald-400/10 text-emerald-300 border border-emerald-400/25"
                                        }`}
                                      >
                                        {acc.isPerScreen && <Monitor className="w-2.5 h-2.5" />}
                                        <span>{acc.assignmentLabel}</span>
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-1.5 bg-[#0D0D10] border border-white/[0.08] rounded-xl px-2.5 py-2 mb-2">
                                  <span title={cleanAccEmail} className="font-mono text-xs text-white truncate">
                                    {cleanAccEmail}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyAccountEmail(acc.id, cleanAccEmail)}
                                    aria-label={`Copiar correo ${cleanAccEmail}`}
                                    title="Copiar correo"
                                    className="shrink-0 p-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-300 hover:text-white transition cursor-pointer"
                                  >
                                    {isCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                </div>

                                <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                                  <span className="inline-flex items-center gap-1 text-zinc-400 font-mono">
                                    <Globe className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                                    <span>{acc.country}</span>
                                    <span className="text-zinc-500" title="Ocupación global de perfiles">• {acc.profiles}</span>
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                      isExpired
                                        ? "bg-rose-950/60 text-rose-300 border-rose-500/40"
                                        : isExpiringSoon
                                          ? "bg-amber-950/60 text-amber-300 border-amber-500/40"
                                          : "bg-white/[0.05] text-zinc-300 border-white/10"
                                    }`}
                                  >
                                    {acc.daysRemaining === null
                                      ? "Activa"
                                      : isExpired
                                        ? `Vencida (${Math.abs(acc.daysRemaining)}d)`
                                        : acc.daysRemaining === 0
                                          ? "Vence hoy"
                                          : `Vence ${formatDate(acc.expirationDate || "")}`}
                                  </span>
                                </div>

                                {(acc.isVerified === "payment_failed" || acc.isVerified === "payment_issue" || acc.isVerified === "unreviewed") && (
                                  <div className="mt-2 px-2 py-1 rounded-lg bg-amber-950/40 border border-amber-500/30 text-[10px] text-amber-200 font-medium">
                                    Alerta: Revisar pago o verificar con Admin
                                  </div>
                                )}
                                {(acc.isVerified === false || acc.isVerified === "failed") && (
                                  <div className="mt-2 px-2 py-1 rounded-lg bg-rose-950/40 border border-rose-500/30 text-[10px] text-rose-200 font-medium">
                                    Alerta: Reportada caída o con falla
                                  </div>
                                )}
                              </div>

                              {/* Accesos rápidos por tipo de código */}
                              <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
                                <div className="grid grid-cols-3 gap-1">
                                  <Link
                                    href={`/soporte-codigos?email=${encodeURIComponent(cleanAccEmail)}&action=login_code`}
                                    target="_blank"
                                    className="py-1 px-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[10px] text-zinc-200 font-medium text-center transition"
                                    title="Código de inicio de 4 dígitos"
                                  >
                                    4 díg.
                                  </Link>
                                  <Link
                                    href={`/soporte-codigos?email=${encodeURIComponent(cleanAccEmail)}&action=acceso_temporal`}
                                    target="_blank"
                                    className="py-1 px-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[10px] text-zinc-200 font-medium text-center transition inline-flex items-center justify-center gap-0.5"
                                    title="Enlace temporal de viaje sin afectar otros perfiles"
                                  >
                                    <Plane className="w-2.5 h-2.5 text-indigo-300 shrink-0" />
                                    <span>Viaje</span>
                                  </Link>
                                  <Link
                                    href={`/soporte-codigos?email=${encodeURIComponent(cleanAccEmail)}&action=actualizar_hogar`}
                                    target="_blank"
                                    className="py-1 px-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[10px] text-zinc-200 font-medium text-center transition inline-flex items-center justify-center gap-0.5"
                                    title="Actualizar hogar principal"
                                  >
                                    <Home className="w-2.5 h-2.5 text-sky-300 shrink-0" />
                                    <span>Hogar</span>
                                  </Link>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <Link
                                    href={`/soporte-codigos?email=${encodeURIComponent(cleanAccEmail)}`}
                                    target="_blank"
                                    className="flex-1 py-1.5 px-2.5 rounded-full bg-white text-black hover:bg-zinc-200 font-semibold text-[11px] inline-flex items-center justify-center gap-1 transition"
                                  >
                                    <span>Consultar Códigos</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </Link>
                                  {(isExpired || isExpiringSoon) && (
                                    (() => {
                                      const waRenew = buildWhatsAppUrl(
                                        adminContact?.phone,
                                        `Hola${adminContact?.name ? ` ${adminContact.name}` : ""}, solicito renovar ${acc.service} (${cleanAccEmail}) - ${acc.assignmentLabel || "Cuenta"}.`
                                      );
                                      return waRenew ? (
                                        <a
                                          href={waRenew}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          aria-label="Solicitar renovación por WhatsApp"
                                          title="Pedir renovación al Admin por WhatsApp"
                                          className="p-1.5 rounded-full bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-400/35 text-emerald-300 transition shrink-0"
                                        >
                                          <MessageCircle className="w-3.5 h-3.5" />
                                        </a>
                                      ) : null;
                                    })()
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {!isFiltering && filteredAccounts.length > 8 && (
                        <div className="flex justify-center pt-2">
                          <button
                            type="button"
                            onClick={() => setShowAllCards(!showAllCards)}
                            className="shp-pill-secondary px-4 py-1.5 text-xs cursor-pointer"
                          >
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllCards ? "rotate-180" : ""}`} />
                            <span>
                              {showAllCards
                                ? "Mostrar solo 8 cuentas"
                                : `Ver todas las cuentas (${filteredAccounts.length})`}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* SECCIÓN 5: GUÍA DE AYUDA */}
            <div className="mb-8">
              <CodigoHelpGuide mode="seller" compact />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
