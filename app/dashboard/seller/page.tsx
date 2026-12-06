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
  RefreshCw, 
  Radio, 
  Home, 
  Zap, 
  ShieldCheck, 
  Lock, 
  ExternalLink,
  Sparkles,
  AlertCircle,
  Eye,
  EyeOff,
  User,
  Settings,
  Phone,
  Mail,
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
  Plus,
  Monitor
} from "lucide-react";
import { 
  getCurrentUser, 
  setCurrentUser,
  saveSystemUser,
  getStoredAccounts, 
  getSystemUsers,
  checkAccountAuthorization, 
  getSessionToken,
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
import LatamPhoneInput from "@/components/LatamPhoneInput";
import CodigoHelpGuide from "@/components/soporte/CodigoHelpGuide";

export default function SellerLiveCodesPage() {
  const [currentUser, setCurrentUserState] = useState<SystemUser | null>(null);
  const [assignedAccounts, setAssignedAccounts] = useState<Array<{ id: string; service: string; email: string; profiles: string; country: string; assignmentLabel?: string }>>([]);
  const [rawSellerAccounts, setRawSellerAccounts] = useState<StoredStreamingAccount[]>([]);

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
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(new Date().toISOString().split("T")[0]);

  // Estados para Cambiar Contraseña del Vendedor
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [confirmPasswordInput, setConfirmPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [showPassModalText, setShowPassModalText] = useState(false);

  // Estados para Datos de la Cuenta (Nombre, Teléfono)
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  // CÁLCULO DE CUENTAS POR VENCER PARA EL VENDEDOR (PRÓXIMOS 7 DÍAS)
  const expiringSoonAccounts = React.useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return rawSellerAccounts.filter((a) => {
      if (!a.expirationDate) return false;
      const exp = new Date(a.expirationDate);
      exp.setHours(0, 0, 0, 0);
      const diff = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 3600 * 24));
      return diff >= 0 && diff <= 7;
    });
  }, [rawSellerAccounts]);

  // CÁLCULO DE CUENTAS VENCIDAS PARA EL VENDEDOR
  const expiredAccounts = React.useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return rawSellerAccounts.filter((a) => {
      if (!a.expirationDate) return false;
      const exp = new Date(a.expirationDate);
      exp.setHours(0, 0, 0, 0);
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
    setSelectedCalendarDate(now.toISOString().split("T")[0]);
  };

  // MANEJO DE CAMBIO DE CONTRASEÑA
  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!newPasswordInput.trim()) {
      setPasswordError("La nueva contraseña no puede estar vacía.");
      return;
    }

    if (newPasswordInput.length < 4) {
      setPasswordError("La contraseña debe tener al menos 4 caracteres.");
      return;
    }

    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordError("Las contraseñas no coinciden.");
      return;
    }

    // Validar contraseña actual si el usuario tiene una configurada
    if (currentUser?.password && currentPasswordInput && currentUser.password !== currentPasswordInput) {
      setPasswordError("La contraseña actual no es correcta.");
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
      setIsPasswordModalOpen(false);
      setPasswordSuccess(null);
    }, 1800);
  };

  // MANEJO DE ACTUALIZACIÓN DE DATOS DEL PERFIL
  const handleUpdateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim() || !currentUser) return;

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
      const timeA = a.expirationDate ? new Date(a.expirationDate).getTime() : Number.MAX_SAFE_INTEGER;
      const timeB = b.expirationDate ? new Date(b.expirationDate).getTime() : Number.MAX_SAFE_INTEGER;
      const validA = !isNaN(timeA) ? timeA : Number.MAX_SAFE_INTEGER;
      const validB = !isNaN(timeB) ? timeB : Number.MAX_SAFE_INTEGER;
      return validA - validB;
    });

    const formatted = validAccs.map((a) => {
      const stats = getAccountScreenStats(a);
      const sellerScreens = targetIdentity ? getSellerAssignedScreens(a, targetIdentity) : [];
      const isPerScreen = Boolean(targetIdentity && !stats.isFullSellerAccount && sellerScreens.length > 0);
      const assignmentLabel = isPerScreen
        ? (sellerScreens.length === 1
            ? `Perfil #${sellerScreens[0].screenNumber}`
            : `Perfiles ${sellerScreens.map(s => `#${s.screenNumber}`).join(", ")}`)
        : (stats.isFullSellerAccount || a.sellerId)
          ? "Cuenta"
          : undefined;

      return {
        id: a.id,
        service: a.platform || "Netflix",
        email: a.email || "sin_correo@hogarpro.com",
        profiles: `${stats.occupiedCount}/${stats.total}`,
        country: a.country || "Global",
        assignmentLabel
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

  return (
    <div className="min-h-screen bg-[#060607] text-zinc-100 flex flex-col lg:flex-row w-full max-w-full selection:bg-emerald-400/25 selection:text-emerald-200">
      {/* BARRA SUPERIOR MÓVIL & TABLET STICKY CON MENÚ */}
      <div className="lg:hidden sticky top-0 z-40 shp-header-glass px-4 py-3 flex items-center justify-between">
        <Link href={isOwnerOrAdmin ? "/dashboard/owner" : "/dashboard/seller"} className="flex items-center gap-2.5">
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
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-full bg-white/[0.06] text-zinc-400 hover:text-white border border-white/10 transition"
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
                  <div className="text-[10px] text-zinc-400 font-mono truncate">{simulatedSellerObj ? simulatedSellerObj.email : (currentUser?.email || "vendedor@ventas.com")}</div>
                </div>
              </div>

              {/* Indicador de secciones */}
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 px-2 py-1 mb-2">
                OPCIONES DE NAVEGACIÓN
              </div>

              {/* Lista Vertical de Opciones */}
              <nav className="space-y-1 text-xs font-medium overflow-y-auto max-h-[calc(100vh-320px)] pr-1">
                <button
                  onClick={() => {
                    setActiveTab("cuentas");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition ${
                    activeTab === "cuentas"
                      ? "bg-white text-black font-semibold"
                      : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4" />
                    <span>Mis Cuentas Asignadas</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${
                    activeTab === "cuentas" ? "bg-black/15 text-black" : "bg-white/[0.06] text-zinc-300"
                  }`}>
                    {assignedAccounts.length}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setActiveTab("calendario");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition ${
                    activeTab === "calendario"
                      ? "bg-white text-black font-semibold"
                      : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Calendar className="w-4 h-4" />
                    <span>Vencimientos</span>
                  </div>
                  {expiringSoonAccounts.length > 0 && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono font-medium">
                      {expiringSoonAccounts.length}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => {
                    setActiveTab("configuracion");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-full transition ${
                    activeTab === "configuracion"
                      ? "bg-white text-black font-semibold"
                      : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                  }`}
                >
                  <Settings className="w-4 h-4" />
                  <span>Mi Cuenta</span>
                </button>

                <Link
                  href="/soporte-codigos"
                  target="_blank"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                >
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4 text-emerald-400" />
                    <span>Extractor de Códigos</span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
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
          <Link href={isOwnerOrAdmin ? "/dashboard/owner" : "/dashboard/seller"} className="flex items-center gap-3 mb-6 group shrink-0">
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

          {/* BOTÓN REGRESAR A OWNER SI ES ADMINISTRADOR */}
          {isOwnerOrAdmin && (
            <div className="mb-5 p-3 rounded-2xl bg-[#121216] border border-white/10 shadow-sm shrink-0">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-medium uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Sesión Admin
                </span>
              </div>
              <Link
                href="/dashboard/owner"
                className="shp-pill-secondary w-full py-2 px-3 text-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver a Panel Admin</span>
              </Link>
            </div>
          )}

          {/* NAVEGACIÓN PRINCIPAL */}
          <nav className="space-y-1 text-sm font-medium overflow-y-auto flex-1 pr-1">
            <button
              onClick={() => setActiveTab("cuentas")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                activeTab === "cuentas"
                  ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                  : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className={`w-4 h-4 ${activeTab === "cuentas" ? "text-emerald-400" : "text-zinc-400"}`} />
                <span>Mis Cuentas</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300 font-mono">
                {assignedAccounts.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("calendario")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                activeTab === "calendario"
                  ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                  : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Calendar className={`w-4 h-4 ${activeTab === "calendario" ? "text-emerald-400" : "text-zinc-400"}`} />
                <span>Vencimientos</span>
              </div>
              {expiringSoonAccounts.length > 0 ? (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono font-medium">
                  {expiringSoonAccounts.length}
                </span>
              ) : null}
            </button>

            <button
              onClick={() => setActiveTab("configuracion")}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                activeTab === "configuracion"
                  ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                  : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
              }`}
            >
              <Settings className={`w-4 h-4 ${activeTab === "configuracion" ? "text-emerald-400" : "text-zinc-400"}`} />
              <span>Mi Cuenta</span>
            </button>

            <Link
              href="/soporte-codigos"
              target="_blank"
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition text-zinc-400 hover:text-white hover:bg-white/[0.04] group"
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-4 h-4 text-emerald-400" />
                <span>Extractor de Códigos</span>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-200 transition" />
            </Link>
          </nav>
        </div>

        {/* PIE DEL SIDEBAR */}
        <div className="pt-4 mt-2 border-t border-white/[0.08] space-y-2 shrink-0 bg-[#0B0B0D]">
          {isOwnerOrAdmin && (
            <Link
              href="/dashboard/owner"
              className="shp-pill-secondary w-full py-2 px-3 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver a Panel Admin</span>
            </Link>
          )}
          <button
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
            onClick={() => setActiveTab("cuentas")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition ${
              activeTab === "cuentas" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
            }`}
          >
            Mis Cuentas ({assignedAccounts.length})
          </button>
          <button
            onClick={() => setActiveTab("calendario")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition ${
              activeTab === "calendario" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
            }`}
          >
            Vencimientos
          </button>
          <button
            onClick={() => setActiveTab("configuracion")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition ${
              activeTab === "configuracion" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
            }`}
          >
            Mi Cuenta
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
              {activeTab === "cuentas" ? "Mis Cuentas Asignadas" : activeTab === "calendario" ? "Calendario de Vencimientos" : "Configuración de tu Cuenta"}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              {activeTab === "cuentas" 
                ? "Consulta tus cuentas o perfiles activos y extrae códigos al instante." 
                : activeTab === "calendario"
                ? "Revisa cuándo vencen tus cuentas asignadas para renovarlas a tiempo."
                : "Actualiza tus datos de revendedor y tu contraseña personal de acceso."}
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
              <div className="text-[10px] text-zinc-400 font-mono">{simulatedSellerObj ? simulatedSellerObj.email : (currentUser?.email || "vendedor@ventas.com")}</div>
            </div>
            {activeTab !== "configuracion" && (
              <button
                onClick={() => setActiveTab("configuracion")}
                className="ml-1 shp-pill-secondary px-3 py-1.5 text-xs cursor-pointer"
                title="Ir a Configuración"
              >
                <Settings className="w-3.5 h-3.5 text-zinc-300" />
                <span className="hidden sm:inline">Configurar</span>
              </button>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* VISTA 1: CONFIGURACIÓN DE CUENTA Y CONTRASEÑA */}
        {/* ========================================================================= */}
        {activeTab === "configuracion" && (
          <div className="max-w-3xl space-y-6 animate-in fade-in duration-200">
            {/* Tarjeta 1: Datos Personales */}
            <div className="bg-[#121722] border border-slate-800/80 rounded-2xl p-6 shadow-xl">
              <div className="flex items-center gap-3 mb-4 pb-4 border-b border-slate-800/80">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center font-bold border border-blue-500/20">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-4 bg-blue-500 rounded-full" />
                    <h2 className="text-base font-semibold text-slate-100">Datos Personales del Revendedor</h2>
                  </div>
                  <p className="text-xs text-slate-400 pl-3.5 mt-0.5">Información de contacto asociada a tu cuenta</p>
                </div>
              </div>

              {profileSuccess && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{profileSuccess}</span>
                </div>
              )}

              <form onSubmit={handleUpdateProfile} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-medium text-slate-300 mb-1">Nombre Completo</label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="w-full bg-[#0E131E] border border-slate-800 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-300 mb-1">Teléfono / WhatsApp (LATAM)</label>
                    <LatamPhoneInput
                      value={profilePhone}
                      onChange={(phone) => setProfilePhone(phone)}
                      placeholder="300 123 4567"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-300 mb-1">Correo Electrónico (Solo Lectura)</label>
                  <input
                    type="text"
                    disabled
                    value={currentUser?.email || ""}
                    className="w-full bg-[#080B10] border border-slate-800 text-slate-500 rounded-xl px-3 py-2.5 font-mono cursor-not-allowed"
                  />
                  <span className="text-[11px] text-slate-500 mt-1 block">
                    El correo es tu identificador único de vendedor y no se puede modificar.
                  </span>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-xl shadow-sm transition flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>Guardar Datos</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Tarjeta 2: Cambiar Contraseña */}
            <div className="bg-[#121722] border border-slate-800/80 rounded-2xl p-6 shadow-xl">
              <div className="flex items-center gap-3 mb-4 pb-4 border-b border-slate-800/80">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center font-bold border border-rose-500/20">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-4 bg-rose-500 rounded-full" />
                    <h2 className="text-base font-semibold text-slate-100">Seguridad y Cambio de Contraseña</h2>
                  </div>
                  <p className="text-xs text-slate-400 pl-3.5 mt-0.5">Actualiza tu clave de acceso para iniciar sesión en tu portal</p>
                </div>
              </div>

              {passwordError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{passwordError}</span>
                </div>
              )}

              {passwordSuccess && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
                {currentUser?.password && (
                  <div>
                    <label className="block font-medium text-slate-300 mb-1">Contraseña Actual</label>
                    <input
                      type={showPassModalText ? "text" : "password"}
                      placeholder="••••••••"
                      value={currentPasswordInput}
                      onChange={(e) => setCurrentPasswordInput(e.target.value)}
                      className="w-full bg-[#0E131E] border border-slate-800 rounded-xl px-3 py-2.5 text-slate-100 font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-medium text-slate-300">Nueva Contraseña</label>
                      <button
                        type="button"
                        onClick={() => setShowPassModalText(!showPassModalText)}
                        className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center gap-1"
                      >
                        {showPassModalText ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        <span>{showPassModalText ? "Ocultar" : "Mostrar"}</span>
                      </button>
                    </div>
                    <input
                      type={showPassModalText ? "text" : "password"}
                      required
                      placeholder="Mínimo 4 caracteres"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      className="w-full bg-[#0E131E] border border-slate-800 rounded-xl px-3 py-2.5 text-slate-100 font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-300 mb-1">Confirmar Nueva Contraseña</label>
                    <input
                      type={showPassModalText ? "text" : "password"}
                      required
                      placeholder="Repite la nueva clave"
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      className="w-full bg-[#0E131E] border border-slate-800 rounded-xl px-3 py-2.5 text-slate-100 font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-medium rounded-xl shadow-sm transition flex items-center gap-2"
                  >
                    <Lock className="w-4 h-4" />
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
            {/* Acceso Directo a los 5 Botones de Códigos */}
            <div className="p-4 sm:p-5 rounded-3xl bg-[#0D0D10] border border-white/[0.09] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-emerald-400/10 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-400/20">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">¿Necesitas consultar un código o enlace para tus clientes?</div>
                  <div className="text-[11px] text-zinc-400">Accede directamente al panel para solicitar códigos OTP o enlaces de Netflix.</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("cuentas")}
                className="shp-pill-primary px-4 py-2 text-xs shrink-0 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Solicitar Códigos</span>
              </button>
            </div>

            {/* Encabezado del Calendario */}
            <div className="bg-[#121722] border border-slate-800/80 rounded-2xl p-5 sm:p-6 shadow-xl relative overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="w-1.5 h-6 bg-blue-500 rounded-full" />
                  <div>
                    <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-blue-400" />
                      <span>Calendario de Vencimiento de Cuentas</span>
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Fechas de expiración de tus cuentas asignadas.
                    </p>
                  </div>
                </div>

                <div className="text-xs text-slate-400 font-mono">
                  Total Asignadas: <strong className="text-slate-200">{rawSellerAccounts.length}</strong>
                </div>
              </div>

              {/* KPIs de Alerta de Vencimientos */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                <div className="p-3.5 rounded-xl bg-[#0E131E] border border-amber-500/30 shadow-sm">
                  <div className="flex items-center justify-between text-xs text-amber-400 font-semibold mb-1">
                    <span>Por Vencer (7 Días)</span>
                    <Clock className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-2xl font-bold text-slate-100 font-mono">{expiringSoonAccounts.length}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Requieren renovación pronto</div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#0E131E] border border-rose-500/30 shadow-sm">
                  <div className="flex items-center justify-between text-xs text-rose-400 font-semibold mb-1">
                    <span>Ya Vencidas</span>
                    <AlertCircle className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-2xl font-bold text-slate-100 font-mono">{expiredAccounts.length}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Contacta al admin para renovar</div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#0E131E] border border-slate-800 shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-semibold mb-1">
                    <span>Mis Cuentas Activas</span>
                    <Tv className="w-3.5 h-3.5 text-blue-400" />
                  </div>
                  <div className="text-2xl font-bold text-slate-100 font-mono">
                    {rawSellerAccounts.filter(a => !a.expirationDate || new Date(a.expirationDate) >= new Date()).length}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Operando normalmente</div>
                </div>
              </div>

              {/* Controles de Navegación del Mes */}
              <div className="flex items-center justify-between gap-3 mb-4 p-3 rounded-xl bg-[#141414] border border-[#262626]">
                <div className="flex items-center gap-2">
                  <button
                    onClick={handlePrevMonth}
                    className="p-1.5 rounded-lg bg-[#222222] hover:bg-zinc-700 text-white transition border border-[#333333]"
                    title="Mes Anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="text-sm sm:text-base font-black text-white tracking-tight flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-[#E50914]" />
                    <span>{monthNames[calendarMonthData.month]} {calendarMonthData.year}</span>
                  </div>
                  <button
                    onClick={handleNextMonth}
                    className="p-1.5 rounded-lg bg-[#222222] hover:bg-zinc-700 text-white transition border border-[#333333]"
                    title="Mes Siguiente"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  onClick={handleTodayCalendar}
                  className="px-3 py-1.5 bg-[#E50914]/20 hover:bg-[#E50914]/40 text-[#ff6666] hover:text-white border border-[#E50914]/30 rounded-lg text-xs font-bold transition"
                >
                  Hoy
                </button>
              </div>

              {/* Grid del Calendario */}
              <div className="rounded-xl border border-[#262626] bg-[#101010] overflow-hidden mb-6 shadow-inner">
                {/* Días de la semana */}
                <div className="grid grid-cols-7 text-center py-2 bg-[#181818] border-b border-[#262626] text-[10px] sm:text-xs font-black text-zinc-400 uppercase tracking-wider">
                  <div>Lun</div>
                  <div>Mar</div>
                  <div>Mié</div>
                  <div>Jue</div>
                  <div>Vie</div>
                  <div>Sáb</div>
                  <div>Dom</div>
                </div>

                {/* Celdas de los días */}
                <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-[#222222]">
                  {calendarMonthData.cells.map((cell, idx) => {
                    if (!cell) {
                      return (
                        <div key={`empty-seller-${idx}`} className="min-h-[70px] sm:min-h-[85px] bg-[#0c0c0c]/40 p-1.5" />
                      );
                    }

                    const todayStr = new Date().toISOString().split("T")[0];
                    const isToday = cell.dateStr === todayStr;
                    const isSelected = cell.dateStr === selectedCalendarDate;

                    // Cuentas de este vendedor que vencen este día
                    const expiringAccountsToday = rawSellerAccounts.filter(a => {
                      if (!a.expirationDate) return false;
                      const datePart = a.expirationDate.split("T")[0];
                      return datePart === cell.dateStr;
                    });
                    const hasExpiring = expiringAccountsToday.length > 0;

                    return (
                      <div
                        key={cell.dateStr}
                        onClick={() => setSelectedCalendarDate(cell.dateStr)}
                        className={`min-h-[70px] sm:min-h-[85px] p-2 flex flex-col justify-between transition cursor-pointer select-none relative ${
                          hasExpiring
                            ? "bg-[#E50914] text-white border-2 border-red-500 shadow-md shadow-red-950/70 font-black scale-[1.01]"
                            : isSelected
                            ? "bg-[#221214] ring-2 ring-[#E50914] text-white"
                            : "bg-[#141414] hover:bg-[#1e1e1e] text-zinc-300"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-mono font-black ${
                            hasExpiring 
                              ? "text-white text-sm" 
                              : isToday 
                              ? "w-5 h-5 rounded-full bg-[#E50914] text-white flex items-center justify-center text-[11px]" 
                              : isSelected 
                              ? "text-[#E50914]" 
                              : "text-zinc-300"
                          }`}>
                            {cell.dayNumber}
                          </span>

                          {isToday && !hasExpiring && (
                            <span className="text-[8px] font-black uppercase text-[#E50914] bg-[#E50914]/20 px-1 rounded">
                              Hoy
                            </span>
                          )}
                        </div>

                        {/* Indicador de vencimiento */}
                        {hasExpiring && (
                          <div className="mt-1 bg-black/60 rounded px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black text-white tracking-tight truncate border border-white/20 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                            <span>{expiringAccountsToday.length} {expiringAccountsToday.length === 1 ? "vence" : "vencen"}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* PANEL DETALLADO DE LA FECHA SELECCIONADA */}
              {(() => {
                const dayAccounts = rawSellerAccounts.filter(a => {
                  if (!a.expirationDate) return false;
                  return a.expirationDate.split("T")[0] === selectedCalendarDate;
                });

                return (
                  <div className="p-4 sm:p-6 rounded-3xl bg-[#0D0D10] border border-white/[0.09] shadow-xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/[0.08] mb-4">
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-5 bg-[#E50914] rounded-full" />
                        <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-[#E50914]" />
                          <span>Cuentas con Vencimiento el:</span>
                          <span className="font-mono text-emerald-400">{selectedCalendarDate}</span>
                        </h3>
                      </div>
                      <span className="text-xs font-bold font-mono px-2 py-0.5 rounded bg-black/60 text-zinc-300 border border-zinc-700">
                        {dayAccounts.length} {dayAccounts.length === 1 ? "cuenta" : "cuentas"}
                      </span>
                    </div>

                    {dayAccounts.length === 0 ? (
                      <div className="p-6 rounded-xl bg-[#101010] border border-dashed border-[#262626] text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>No tienes ninguna cuenta programada para vencer el {selectedCalendarDate}.</span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {dayAccounts.map((acc) => {
                          const isExpired = new Date(acc.expirationDate) < new Date();

                          return (
                            <div
                              key={acc.id}
                              className="p-4 rounded-xl bg-[#181818] border border-red-500/40 shadow-lg flex flex-col justify-between"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E50914]/20 text-[#ff6666] border border-[#E50914]/30 truncate max-w-[120px]">
                                      {acc.platform}
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono text-zinc-300 bg-black/60 border border-zinc-700 shrink-0">
                                      <Globe className="w-2.5 h-2.5 text-[#E50914]" />
                                      <span>{acc.country || "Global"}</span>
                                    </span>
                                  </div>
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-red-950 text-red-400 border border-red-500/40 uppercase shrink-0">
                                    {isExpired ? "Vencida" : "Vence este día"}
                                  </span>
                                </div>

                                <div className="font-mono text-xs font-bold text-white break-all mb-1">
                                  {acc.email}
                                </div>

                                <div className="text-[11px] text-zinc-400 flex items-center justify-between mt-2 pt-2 border-t border-[#262626]">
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
                                        Asignado:{" "}
                                        <strong className="text-indigo-300 font-mono">
                                          {calScreens.length === 1
                                            ? `Perfil #${calScreens[0].screenNumber}`
                                            : `Perfiles ${calScreens.map(s => `#${s.screenNumber}`).join(", ")}`}
                                        </strong>
                                      </span>
                                    ) : (
                                      <span>
                                        Perfiles: <strong className="text-zinc-200 font-mono">{calStats.occupiedCount}/{calStats.total}</strong>
                                      </span>
                                    );
                                  })()}
                                  <span>Vence: <strong className="text-amber-400 font-mono">{acc.expirationDate}</strong></span>
                                </div>
                              </div>

                              <div className="mt-3 pt-3 border-t border-[#262626] flex justify-end">
                                <Link
                                  href={`/soporte-codigos?email=${encodeURIComponent(cleanAccountEmail(acc.email))}`}
                                  target="_blank"
                                  className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>Extraer Códigos en Terminal</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </Link>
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
        {/* VISTA 3: MIS CUENTAS ASIGNADAS Y PORTAL DE CÓDIGOS */}
        {/* ========================================================================= */}
        {activeTab === "cuentas" && (
          <>
            {/* PORTAL DE CÓDIGOS LINK BANNER */}
            <div className="bg-[#121722]/95 border border-slate-800/80 rounded-2xl p-5 sm:p-6 mb-6 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-rose-600 to-rose-700 flex items-center justify-center text-white shadow-md shrink-0">
                  <Tv className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100 tracking-tight">
                    Extractor de Códigos y Enlaces en Vivo
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Consulta códigos de inicio (4 dígitos), confirmación (6 dígitos) y enlaces directos de Netflix en tiempo real.
                  </p>
                </div>
              </div>
              <Link
                href="/soporte-codigos"
                target="_blank"
                className="py-2.5 px-4 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded-xl flex items-center gap-2 transition shadow-sm shrink-0"
              >
                <span>Abrir Extractor de Códigos</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            {assignedAccounts.length === 0 && (
              <div className="bg-[#121722] border border-slate-800/80 rounded-2xl p-8 text-center mb-6">
                <Tv className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-slate-200">No tienes cuentas asignadas actualmente</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  Contacta con el Administrador para que asigne cuentas de streaming a tu usuario.
                </p>
              </div>
            )}

            {/* SECCIÓN 4: CATÁLOGO DE CUENTAS ASIGNADAS */}
            {assignedAccounts.length > 0 && (
              <div className="bg-[#121722] border border-slate-800/80 rounded-2xl p-5 sm:p-6 mb-6 shadow-lg">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-4 bg-indigo-500 rounded-full" />
                    <h3 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                      Mis Cuentas Asignadas ({assignedAccounts.length})
                    </h3>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Buscar por correo o país..."
                      value={accountSearchQuery}
                      onChange={(e) => setAccountSearchQuery(e.target.value)}
                      className="w-full bg-[#0E131E] border border-slate-800 hover:border-slate-700 focus:border-blue-500 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none transition"
                    />
                  </div>
                </div>

                {(() => {
                  const filteredAccounts = assignedAccounts.filter(a => {
                    if (!accountSearchQuery.trim()) return true;
                    const q = accountSearchQuery.toLowerCase().trim();
                    return (
                      (a.email || "").toLowerCase().includes(q) ||
                      (a.service || "").toLowerCase().includes(q) ||
                      (a.country || "").toLowerCase().includes(q)
                    );
                  });

                  const displayAccounts = showAllCards ? filteredAccounts : filteredAccounts.slice(0, 4);

                  return (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {displayAccounts.map((acc) => {
                          const cleanAccEmail = cleanAccountEmail(acc.email);
                          return (
                            <div
                              key={acc.id}
                              className="p-4 rounded-2xl border border-white/[0.09] bg-[#0D0D10] hover:border-white/25 hover:bg-[#121216] text-zinc-400 transition-all duration-200 flex flex-col justify-between"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                                  <span className="text-xs font-semibold truncate max-w-[120px] text-zinc-200">
                                    {acc.service}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {acc.assignmentLabel && (
                                      <span
                                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                          (acc.assignmentLabel.startsWith("Perfil") || acc.assignmentLabel.startsWith("Pantalla"))
                                            ? "bg-indigo-950/80 text-indigo-300 border border-indigo-500/40"
                                            : "bg-emerald-400/10 text-emerald-300 border border-emerald-400/25"
                                        }`}
                                      >
                                        {(acc.assignmentLabel.startsWith("Perfil") || acc.assignmentLabel.startsWith("Pantalla")) && <Monitor className="w-2.5 h-2.5" />}
                                        <span>{acc.assignmentLabel}</span>
                                      </span>
                                    )}
                                    <span className="text-[10px] text-zinc-400 bg-white/[0.06] px-2 py-0.5 rounded-full font-mono">
                                      {acc.profiles}
                                    </span>
                                  </div>
                                </div>
                                <div className="font-mono text-xs text-white truncate mb-2">{cleanAccEmail}</div>
                              </div>
                              <div className="flex items-center justify-between pt-2.5 border-t border-white/[0.08] text-[10px]">
                                <span className="inline-flex items-center gap-1 text-zinc-400 font-mono">
                                  <Globe className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                                  <span className="truncate max-w-[70px]">{acc.country}</span>
                                </span>
                                <Link
                                  href={`/soporte-codigos?email=${encodeURIComponent(cleanAccEmail)}`}
                                  target="_blank"
                                  className="text-emerald-400 hover:text-emerald-300 font-semibold text-[10px] inline-flex items-center gap-1 transition"
                                >
                                  <span>Extraer Códigos</span>
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                </Link>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {filteredAccounts.length > 4 && (
                        <div className="flex justify-center pt-2">
                          <button
                            type="button"
                            onClick={() => setShowAllCards(!showAllCards)}
                            className="shp-pill-secondary px-4 py-1.5 text-xs cursor-pointer"
                          >
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllCards ? "rotate-180" : ""}`} />
                            <span>
                              {showAllCards 
                                ? "Mostrar solo 4 cuentas" 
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
              <CodigoHelpGuide />
            </div>
          </>
        )}

        {/* MODAL CAMBIAR CONTRASEÑA */}
        {isPasswordModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#121722] border border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-2xl relative animate-in fade-in zoom-in duration-200">
              <button
                onClick={() => setIsPasswordModalOpen(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-200 w-8 h-8 rounded-full bg-slate-800/80 hover:bg-slate-700 flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center border border-rose-500/20">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-4 bg-rose-500 rounded-full" />
                    <h3 className="text-base font-semibold text-slate-100">Cambiar Contraseña</h3>
                  </div>
                  <p className="text-xs text-slate-400 pl-3.5 mt-0.5">
                    Actualiza tu clave de acceso personal
                  </p>
                </div>
              </div>

              {passwordError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{passwordError}</span>
                </div>
              )}

              {passwordSuccess && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
                {currentUser?.password && (
                  <div>
                    <label className="block font-medium text-slate-300 mb-1">Contraseña Actual</label>
                    <input
                      type={showPassModalText ? "text" : "password"}
                      placeholder="••••••••"
                      value={currentPasswordInput}
                      onChange={(e) => setCurrentPasswordInput(e.target.value)}
                      className="w-full bg-[#0E131E] border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-medium text-slate-300">Nueva Contraseña</label>
                    <button
                      type="button"
                      onClick={() => setShowPassModalText(!showPassModalText)}
                      className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center gap-1"
                    >
                      {showPassModalText ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{showPassModalText ? "Ocultar" : "Mostrar"}</span>
                    </button>
                  </div>
                  <input
                    type={showPassModalText ? "text" : "password"}
                    required
                    placeholder="Mínimo 4 caracteres"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    className="w-full bg-[#0E131E] border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-300 mb-1">Confirmar Nueva Contraseña</label>
                  <input
                    type={showPassModalText ? "text" : "password"}
                    required
                    placeholder="Repite la nueva contraseña"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    className="w-full bg-[#0E131E] border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div className="pt-4 border-t border-slate-800/80 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPasswordModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#1C2433] hover:bg-[#253043] text-slate-300 font-medium transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-medium shadow-sm transition"
                  >
                    Guardar Contraseña
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
