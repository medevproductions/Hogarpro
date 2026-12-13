"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Tv,
  Users,
  Calendar,
  Plus,
  Search,
  Shield,
  AlertCircle,
  Clock,
  Trash2,
  Edit,
  UserCheck,
  Check,
  X,
  Eye,
  EyeOff,
  ArrowUpDown,
  FileSpreadsheet,
  Upload,
  Download,
  KeyRound,
  UserPlus,
  RefreshCw,
  Zap,
  Home,
  ShieldCheck,
  Lock,
  ExternalLink,
  Copy,
  Globe,
  Receipt,
  ShoppingBag,
  CreditCard,
  Wallet,
  Banknote,
  Package,
  BarChart3,
  Menu,
  Layers,
  Tag,
  ChevronRight,
  ChevronLeft,
  Bell,
  Pin,
  CalendarDays,
  CheckCircle2,
  CheckCircle,
  User,
  Briefcase,
  Phone,
  Bookmark,
  FileText,
  Info,
  ArrowLeftRight,
  ArrowLeft,
  LogOut,
  Monitor,
  History,
  Archive,
  MessageCircle,
  AlertTriangle,
  RotateCcw
} from "lucide-react";
import { formatCurrency, formatDate, formatLocalYMD, parseLocalDateOnly, addOneMonthSameDay } from "@/lib/utils";
import { copyToClipboard, buildWhatsAppUrl } from "@/lib/clipboard";
import LatamPhoneInput from "@/components/LatamPhoneInput";
import HogarProEmailInput from "@/components/HogarProEmailInput";
import {
  getStoredAccounts,
  saveStoredAccounts,
  saveStoredAccountsAsync,
  saveSingleAccountToFirestore,
  deleteStoredAccount,
  getSystemUsers,
  saveSystemUsers,
  saveSystemUser,
  deleteSystemUser,
  getCurrentUser,
  getCatalogPlatforms,
  saveCatalogPlatforms,
  deleteImportBatch,
  getStoredSales,
  saveStoredSales,
  persistNewSale,
  deleteStoredSaleRecord,
  syncSalesFromCloud,
  getStoredExpenses,
  saveStoredExpenses,
  persistSingleExpense,
  deleteStoredExpenseRecord,
  syncExpensesFromCloud,
  getStoredMonthlyClosures,
  saveStoredMonthlyClosures,
  getLastSeenFinanceMonth,
  setLastSeenFinanceMonth,
  getCurrentMonthKey,
  getPreviousMonthKey,
  extractMonthKey,
  extractAccountTimestampIso,
  formatMonthLabel,
  MonthlyFinanceClosure,
  getStoredReminders,
  saveStoredReminders,
  addCalendarReminder,
  deleteCalendarReminder,
  toggleCalendarReminder,
  syncAccountsFromCloud,
  syncUsersFromCloud,
  normalizeAccountScreens,
  getAccountScreenStats,
  getSellerAssignedScreens,
  isAccountAssignedToSeller,
  syncAccountSummaryFromScreens,
  ScreenSlot,
  CalendarReminder,
  SaleRecord,
  ExpenseRecord,
  ImportBatchRecord,
  CatalogPlatform,
  SystemUser,
  StoredStreamingAccount,
  getSessionToken
} from "@/lib/account-manager";
import { cleanAccountEmail } from "@/lib/security";

export interface StreamingAccount {
  id: string;
  platform: string;
  platformColor: string;
  email: string;
  password?: string;
  seller: string;
  sellerId?: string;
  profilesOccupied: number;
  maxProfiles: number;
  purchaseDate: string;
  expirationDate: string;
  status: "assigned" | "available" | "expiring" | "expired";
  monthlyCost: number;
  monthlyIncome: number;
  notes?: string;
  country?: string; // ej: Colombia, México, Global
  isVerified?: boolean | "verified" | "payment_failed" | "failed" | "unreviewed"; // estado de verificación (verde=funciona, amarillo=caída por pago o revisar, rojo=caída o falla)
  customerName?: string; // cliente o a quién se le vendió (opcional)
  importBatchId?: string; // id del lote de importación
  importedAt?: string; // fecha ISO de importación
  createdAt?: string; // fecha ISO de creación
  assignmentType?: "full" | "screens";
  screens?: ScreenSlot[];
  updated_at?: string;
}

export interface Seller {
  id: string;
  name: string;
  email?: string;
  password?: string;
  phone: string;
  activeAccountsCount: number;
  status: "active" | "suspended";
}


// Helper robusto para formatear fechas de Excel (maneja serial numbers numéricos ej: 45600 y strings YYYY-MM-DD o DD/MM/YYYY)
function parseExcelDate(raw: any): string {
  if (!raw) {
    return addOneMonthSameDay();
  }

  // Si es un número (formato serial de Excel)
  if (typeof raw === "number" || (!isNaN(Number(raw)) && !String(raw).includes("-") && !String(raw).includes("/"))) {
    const num = Number(raw);
    if (num > 20000 && num < 70000) {
      // Excel epoch: Dec 30 1899
      const excelEpoch = new Date(Date.UTC(1899, 11, 30));
      const dateObj = new Date(excelEpoch.getTime() + num * 86400000);
      return dateObj.toISOString().split("T")[0];
    }
  }

  const str = String(raw).trim();

  // Si viene en formato DD/MM/YYYY o DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = dmyMatch[2].padStart(2, "0");
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  // Si viene en formato YYYY/MM/DD o YYYY-MM-DD
  const ymdMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, "0");
    const day = ymdMatch[3].padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  // Intentar parsear con Date nativo
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return formatLocalYMD(parsed);
  }

  return addOneMonthSameDay();
}

// Helper para tiempo relativo transcurrido
function getTimeAgo(dateString?: string): string {
  if (!dateString) return "Desconocido";
  const diffMs = Date.now() - new Date(dateString).getTime();
  const mins = Math.floor(diffMs / (1000 * 60));
  if (mins < 1) return "Hace un momento";
  if (mins < 60) return `Hace ${mins} min`;
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Hace ${days} d`;
}

// Helper para normalizar el estado de verificación de las cuentas
function getVerificationStatus(val: any): "verified" | "payment_failed" | "failed" {
  if (val === "verified" || val === "funciona" || val === "comprobada" || val === true) {
    return "verified";
  }
  if (val === "failed" || val === "caida" || val === "falla" || val === false) {
    return "failed";
  }
  if (val === "payment_failed" || val === "caida_pago" || val === "revisar" || val === "unreviewed" || val === "sin_revisar") {
    return "payment_failed";
  }
  return "verified";
}

export default function OwnerDashboard() {
  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { credentials: "include" });
      document.cookie = "hp_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
      document.cookie = "hp_session=; path=/; max-age=0";
      localStorage.removeItem("currentUser");
      localStorage.removeItem("hp_user");
      window.location.href = "/admin";
    } catch {
      window.location.href = "/admin";
    }
  };

  const [dateFilter, setDateFilter] = useState("this_month");
  const [searchQuery, setSearchQuery] = useState("");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [accountSortBy, setAccountSortBy] = useState<"expiration" | "recent" | "email" | "free_slots">("expiration");
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [copiedFeedback, setCopiedFeedback] = useState<string | null>(null);
  const [showModalAccountPassword, setShowModalAccountPassword] = useState(false);

  // Lista de Plataformas del Catálogo (Configurable por el Admin)
  const [catalogPlatforms, setCatalogPlatforms] = useState<CatalogPlatform[]>([]);

  // Lista de Vendedores sincronizada con account-manager
  const [sellers, setSellers] = useState<Seller[]>([]);

  // Cuentas Maestras sincronizadas con account-manager
  const [accounts, setAccounts] = useState<StreamingAccount[]>([]);

  // Selección de plataforma para la lista a subir (auto o fija)
  const [selectedImportPlatform, setSelectedImportPlatform] = useState<string>("auto");

  // Historial de lotes importados para poder revertirlos/borrarlos antes de 24h
  const [recentBatches, setRecentBatches] = useState<ImportBatchRecord[]>([]);

  // Modal para Gestión / Edición de Catálogo
  const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
  const [editingPlatformId, setEditingPlatformId] = useState<string | null>(null);
  const [platformForm, setPlatformForm] = useState<CatalogPlatform>({
    id: "",
    name: "",
    color: "text-indigo-400 bg-indigo-950/40 border-indigo-500/30",
    defaultProfiles: 5,
    defaultCost: 0,
    defaultIncome: 14.0,
    price: 3.5,
    category: "Full HD • 1 Perfil",
    stock: 10,
    badge: "",
    features: ["Calidad HD/4K", "Perfil con PIN", "Soporte 24/7"]
  });

  // Estados para Modales
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [isExpDateManuallyEdited, setIsExpDateManuallyEdited] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assigningAccount, setAssigningAccount] = useState<StreamingAccount | null>(null);
  const [selectedSellerToAssign, setSelectedSellerToAssign] = useState<string>("");
  const [assignMode, setAssignMode] = useState<"full" | "screen">("full");
  const [selectedScreenNumbers, setSelectedScreenNumbers] = useState<number[]>([]);
  const [assignSalePrice, setAssignSalePrice] = useState<number>(3.0);
  const [assignPriceManuallyEdited, setAssignPriceManuallyEdited] = useState<boolean>(false);
  const [assignPaymentMethod, setAssignPaymentMethod] = useState<"efectivo" | "nequi" | "daviplata" | "transferencia" | "binance" | "otro">("efectivo");
  const [allowAccountSwitchInAssign, setAllowAccountSwitchInAssign] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({});

  // Modal de Importación Excel
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelPreviewData, setExcelPreviewData] = useState<any[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importSuccessMessage, setImportSuccessMessage] = useState<string | null>(null);

  // Modal para Crear / Editar Vendedor
  const [isSellerModalOpen, setIsSellerModalOpen] = useState(false);
  const [editingSellerId, setEditingSellerId] = useState<string | null>(null);
  const [newSellerName, setNewSellerName] = useState("");
  const [newSellerEmail, setNewSellerEmail] = useState("");
  const [newSellerPassword, setNewSellerPassword] = useState("");
  const [newSellerPhone, setNewSellerPhone] = useState("");

  // Navegación modular por secciones (HUD)
  const [activeTab, setActiveTab] = useState<"resumen" | "finanzas" | "ventas" | "cuentas" | "vendedores" | "calendario" | "catalogo" | "codigos" | "todo">("resumen");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // SELECCIÓN DE VENDEDOR PARA VER CUENTAS ASIGNADAS
  const [selectedSellerForAccounts, setSelectedSellerForAccounts] = useState<string | null>(null);
  const [sellerAccountSearch, setSellerAccountSearch] = useState<string>("");

  // CALENDARIO DE VENCIMIENTOS Y RECORDATORIOS (EXCLUSIVO OWNER)
  const [calendarReminders, setCalendarReminders] = useState<CalendarReminder[]>([]);
  const [currentCalendarDate, setCurrentCalendarDate] = useState<Date>(new Date());
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(() => formatLocalYMD());
  const [newReminderTitle, setNewReminderTitle] = useState("");
  const [newReminderCategory, setNewReminderCategory] = useState<"renovacion" | "cobro" | "proveedor" | "general">("renovacion");
  const [newReminderPriority, setNewReminderPriority] = useState<"urgente" | "normal" | "alta">("normal");
  const [reminderFilter, setReminderFilter] = useState<"all" | "pending" | "completed">("all");
  const [calendarViewTab, setCalendarViewTab] = useState<"cuentas" | "recordatorios" | "proximos">("cuentas");
  const [calendarListMode, setCalendarListMode] = useState<"selected_day" | "expiring" | "expired">("selected_day");
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [activeChartBarIndex, setActiveChartBarIndex] = useState<number | null>(null);

  // LIBRO DE VENTAS (SHEET)
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [saleFilterType, setSaleFilterType] = useState<"all" | "detal" | "mayor">("all");
  const [saleFilterPayment, setSaleFilterPayment] = useState<string>("all");
  const [saleSearchQuery, setSaleSearchQuery] = useState("");
  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false);
  const [saleSuccessMessage, setSaleSuccessMessage] = useState<string | null>(null);
  const [saleForm, setSaleForm] = useState<{
    id: string;
    type: "detal" | "mayor";
    platform: string;
    selectedAccountId: string;
    accountEmail: string;
    customerName: string;
    customerContact: string;
    paymentMethod: "efectivo" | "nequi" | "daviplata" | "transferencia" | "binance" | "otro";
    costPrice: number;
    salePrice: number;
    profit: number;
    notes: string;
    isPhysicalSale: boolean;
    selectedScreenNumber: number | null;
  }>({
    id: "",
    type: "detal",
    platform: "Netflix Premium 4K",
    selectedAccountId: "manual",
    accountEmail: "",
    customerName: "",
    customerContact: "",
    paymentMethod: "efectivo",
    costPrice: 0,
    salePrice: 4.5,
    profit: 4.5,
    notes: "",
    isPhysicalSale: false,
    selectedScreenNumber: null
  });
  // FINANZAS MENSUALES (SECCIÓN + HISTORIAL MES A MES + CIERRE AUTOMÁTICO DE MES)
  const [currentCalendarMonthKey, setCurrentCalendarMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [selectedFinanceMonth, setSelectedFinanceMonth] = useState<string>(() => getCurrentMonthKey());
  const [monthlyClosures, setMonthlyClosures] = useState<MonthlyFinanceClosure[]>([]);
  const [monthRolloverNotice, setMonthRolloverNotice] = useState<string | null>(null);
  const [financeSubTab, setFinanceSubTab] = useState<"historial" | "ventas" | "gastos" | "grafica">("historial");

  // SECCIÓN DE GASTOS
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [expenseFilterCategory, setExpenseFilterCategory] = useState<string>("all");
  const [expenseFilterPayment, setExpenseFilterPayment] = useState<string>("all");
  const [expenseSearchQuery, setExpenseSearchQuery] = useState("");
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expenseSuccessMessage, setExpenseSuccessMessage] = useState<string | null>(null);
  const [expenseForm, setExpenseForm] = useState<{
    id: string;
    date: string;
    title: string;
    category: "proveedor" | "publicidad" | "servicios" | "comision" | "operativo" | "otro";
    amount: number;
    paymentMethod: "efectivo" | "nequi" | "daviplata" | "transferencia" | "binance" | "otro";
    supplier: string;
    notes: string;
  }>({
    id: "",
    date: formatLocalYMD(),
    title: "",
    category: "proveedor",
    amount: 0,
    paymentMethod: "efectivo",
    supplier: "",
    notes: ""
  });

  // GRÁFICA FINANCIERA (CONSULTA MENSUAL Y ANUAL)
  const [chartPeriod, setChartPeriod] = useState<"mensual" | "anual">("mensual");
  const [chartYear, setChartYear] = useState<number>(new Date().getFullYear());
  const [chartMonth, setChartMonth] = useState<number>(new Date().getMonth());
  const [chartHoveredIndex, setChartHoveredIndex] = useState<number | null>(null);

  // Función para refrescar vendedores, cuentas y catálogo
  const reloadData = () => {
    const rawUsers = getSystemUsers();
    const rawAccounts = getStoredAccounts();
    const currentPlatforms = getCatalogPlatforms();
    setCatalogPlatforms(currentPlatforms);

    // Cargar Libro de Ventas
    const rawSales = getStoredSales();
    setSales(rawSales);

    // Cargar Libro de Gastos
    const rawExpenses = getStoredExpenses();
    setExpenses(rawExpenses);

    // Cargar cierres mensuales guardados
    setMonthlyClosures(getStoredMonthlyClosures());

    // Cargar Recordatorios del Calendario
    const rawReminders = getStoredReminders();
    setCalendarReminders(rawReminders);

    // Cargar historial de lotes de importación
    try {
      const storedBatches = localStorage.getItem("streamhub_import_batches");
      if (storedBatches) {
        setRecentBatches(JSON.parse(storedBatches));
      }
    } catch { }

    const formattedSellers: Seller[] = rawUsers.map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      password: u.password,
      phone: u.phone || "Sin teléfono",
      activeAccountsCount: rawAccounts.filter(a => isAccountAssignedToSeller(a, u)).length,
      status: u.status || "active"
    }));
    setSellers(formattedSellers);

    const formattedAccounts: StreamingAccount[] = rawAccounts.map(a => {
      const platObj = currentPlatforms.find(p => p.name.toLowerCase().includes(a.platform.toLowerCase())) || currentPlatforms[0] || {
        id: "default",
        name: a.platform || "Servicio Streaming",
        color: "text-indigo-400 bg-indigo-950/40 border-indigo-500/30",
        defaultProfiles: 5,
        defaultCost: 0,
        defaultIncome: 14.0
      };

      const maxProfiles = a.maxProfiles || platObj.defaultProfiles;
      const normalizedScreens = normalizeAccountScreens({ ...a, maxProfiles });
      const screenStats = getAccountScreenStats({ ...a, maxProfiles, screens: normalizedScreens });
      const hasAssignment = screenStats.occupiedCount > 0 || Boolean(a.sellerId);

      // Calcular status inteligente basado en vencimiento
      let calculatedStatus: "assigned" | "available" | "expiring" | "expired" = hasAssignment ? "assigned" : "available";
      if (a.expirationDate) {
        const exp = parseLocalDateOnly(a.expirationDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (exp) {
          const diffDays = Math.round((exp.getTime() - today.getTime()) / (1000 * 3600 * 24));
          if (diffDays < 0) {
            calculatedStatus = "expired";
          } else if (diffDays <= 7) {
            calculatedStatus = "expiring";
          }
        }
      }

      const summary = syncAccountSummaryFromScreens({ maxProfiles, customerName: a.customerName }, normalizedScreens);

      return {
        id: a.id,
        platform: a.platform || platObj.name,
        platformColor: platObj.color,
        email: a.email,
        password: a.password || "Password2026*",
        seller: summary.sellerName,
        sellerId: summary.sellerId,
        profilesOccupied: summary.occupiedProfiles,
        maxProfiles,
        purchaseDate: a.purchaseDate && a.purchaseDate !== "2026-08-01"
          ? a.purchaseDate
          : (extractAccountTimestampIso(a)?.split("T")[0] || ""),
        expirationDate: a.expirationDate || "2026-10-31",
        status: calculatedStatus,
        monthlyCost: a.monthlyCost ?? platObj.defaultCost ?? 0,
        monthlyIncome: a.monthlyIncome ?? platObj.defaultIncome,
        notes: a.notes || "",
        country: a.country || "Global",
        isVerified: a.isVerified !== undefined ? a.isVerified : "verified",
        customerName: summary.customerName || a.customerName || "",
        importBatchId: a.importBatchId,
        importedAt: a.importedAt,
        createdAt: a.createdAt,
        assignmentType: summary.assignmentType,
        screens: normalizedScreens,
        updated_at: a.updated_at
      };
    });
    setAccounts(formattedAccounts);
  };

  const router = useRouter();

  // Cargar datos iniciales y escuchar cambios (con protección de rol)
  useEffect(() => {
    const user = getCurrentUser();
    if (!user || (user.role !== "owner" && (user.role as string) !== "admin")) {
      router.push("/admin?error=unauthorized");
      return;
    }

    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get("tab");
      if (tabParam === "codigos") {
        window.location.href = "/soporte-codigos";
        return;
      }
      if (tabParam && ["resumen", "finanzas", "ventas", "cuentas", "vendedores", "calendario", "catalogo", "todo"].includes(tabParam)) {
        setActiveTab(tabParam === "ventas" ? "finanzas" : tabParam === "catalogo" ? "cuentas" : (tabParam as any));
      }
    }

    const activeMonthKey = getCurrentMonthKey();
    setCurrentCalendarMonthKey(activeMonthKey);
    const lastSeenMonth = getLastSeenFinanceMonth();
    if (lastSeenMonth && lastSeenMonth !== activeMonthKey) {
      setMonthRolloverNotice(
        `¡Nuevo mes iniciado! ${formatMonthLabel(lastSeenMonth)} cerró su ciclo y ${formatMonthLabel(activeMonthKey)} abrió limpio desde $0.00. Puedes consultar meses anteriores en Finanzas.`
      );
      setSelectedFinanceMonth(activeMonthKey);
    }
    setLastSeenFinanceMonth(activeMonthKey);

    reloadData();

    // Sincronizar inmediatamente desde Cloud Firestore para asegurar que cualquier dispositivo tenga todas las cuentas y finanzas
    syncAccountsFromCloud(true).then(() => reloadData()).catch(console.warn);
    syncUsersFromCloud(true).then(() => reloadData()).catch(console.warn);
    syncSalesFromCloud().then(() => reloadData()).catch(console.warn);
    syncExpensesFromCloud().then(() => reloadData()).catch(console.warn);

    // Escuchar cambios entre pestañas o eventos locales
    const handleStorageChange = () => reloadData();
    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("streamhub_accounts_updated", handleStorageChange);
    window.addEventListener("streamhub_users_updated", handleStorageChange);
    window.addEventListener("streamhub_reminders_updated", handleStorageChange);
    window.addEventListener("streamhub_sales_updated", handleStorageChange);
    window.addEventListener("streamhub_expenses_updated", handleStorageChange);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("streamhub_accounts_updated", handleStorageChange);
      window.removeEventListener("streamhub_users_updated", handleStorageChange);
      window.removeEventListener("streamhub_reminders_updated", handleStorageChange);
      window.removeEventListener("streamhub_sales_updated", handleStorageChange);
      window.removeEventListener("streamhub_expenses_updated", handleStorageChange);
    };
  }, [router]);

  // Guardar en Storage cuando accounts cambia
  const persistAccounts = (newAccounts: StreamingAccount[]) => {
    setAccounts(newAccounts);
    const converted: StoredStreamingAccount[] = newAccounts.map(a => {
      const normalizedScreens = normalizeAccountScreens(a);
      const summary = syncAccountSummaryFromScreens(
        { maxProfiles: a.maxProfiles, customerName: a.customerName },
        normalizedScreens
      );
      return {
        id: a.id,
        platform: a.platform,
        email: a.email,
        password: a.password,
        sellerId: summary.sellerId,
        sellerName: summary.sellerName,
        maxProfiles: a.maxProfiles,
        occupiedProfiles: summary.occupiedProfiles,
        expirationDate: a.expirationDate,
        status: (a.status === "expired" || a.status === "expiring" ? a.status : summary.status) as any,
        monthlyCost: a.monthlyCost,
        monthlyIncome: a.monthlyIncome,
        notes: a.notes,
        country: a.country,
        isVerified: a.isVerified,
        customerName: summary.customerName,
        importBatchId: a.importBatchId,
        importedAt: a.importedAt,
        purchaseDate: a.purchaseDate && a.purchaseDate !== "2026-08-01" ? a.purchaseDate : undefined,
        createdAt: a.createdAt,
        assignmentType: summary.assignmentType,
        screens: summary.screens,
        updated_at: a.updated_at || new Date().toISOString()
      };
    });
    saveStoredAccounts(converted);
  };

  // Guardar en Storage cuando sellers cambia
  const persistSellers = (newSellers: Seller[]) => {
    setSellers(newSellers);
    const converted: SystemUser[] = newSellers.map(s => ({
      id: s.id,
      name: s.name,
      email: s.email || `${s.name.toLowerCase().replace(/\s+/g, "")}@hogarpro.com`,
      phone: s.phone,
      role: "seller",
      status: s.status,
      activeAccountsCount: s.activeAccountsCount
    }));
    saveSystemUsers(converted);
  };

  // Revertir y borrar todas las cuentas de un lote importado (< 24 horas)
  const handleDeleteBatch = (batchId: string, batchPlatform: string, count: number) => {
    if (!confirm(`¿Estás seguro de que deseas revertir y eliminar todas las ${count} cuentas de este lote (${batchPlatform})?\n\nEsta acción borrará todas las cuentas subidas en esta lista y no se puede deshacer.`)) {
      return;
    }

    const updated = accounts.filter(a => a.importBatchId !== batchId);
    persistAccounts(updated);

    const updatedBatches = recentBatches.filter(b => b.id !== batchId);
    setRecentBatches(updatedBatches);
    if (typeof window !== "undefined") {
      localStorage.setItem("streamhub_import_batches", JSON.stringify(updatedBatches));
    }

    alert(`¡Se eliminaron exitosamente las ${count} cuentas de la lista seleccionada!`);
  };

  // Alternar rápidamente el estado de verificación de una cuenta (Verde: Funciona -> Amarillo: Caída por pago / Revisar -> Rojo: Caída / Falla)
  const handleToggleVerification = (acc: StreamingAccount) => {
    const current = getVerificationStatus(acc.isVerified);
    let next: "verified" | "payment_failed" | "failed" = "verified";
    if (current === "verified") {
      next = "payment_failed";
    } else if (current === "payment_failed") {
      next = "failed";
    } else {
      next = "verified";
    }

    const updated = accounts.map(a => a.id === acc.id ? { ...a, isVerified: next } : a);
    persistAccounts(updated);
  };

  // Estado del Formulario de Cuenta
  const [formData, setFormData] = useState<{
    platform: string;
    email: string;
    password: string;
    maxProfiles: number;
    profilesOccupied: number;
    seller: string;
    purchaseDate: string;
    expirationDate: string;
    monthlyCost: number;
    monthlyIncome: number;
    notes: string;
    country: string;
    isVerified: "verified" | "payment_failed" | "failed";
    customerName: string;
    assignmentType?: "full" | "screens";
    screens?: ScreenSlot[];
  }>({
    platform: "Netflix Premium 4K",
    email: "",
    password: "",
    maxProfiles: 5,
    profilesOccupied: 0,
    seller: "Sin Asignar (En Stock)",
    purchaseDate: formatLocalYMD(),
    expirationDate: addOneMonthSameDay(),
    monthlyCost: 0,
    monthlyIncome: 14.00,
    notes: "",
    country: "Global",
    isVerified: "verified",
    customerName: "",
    assignmentType: undefined,
    screens: undefined
  });

  // Helper para copiar texto con feedback visual claro en toda la página
  const handleCopyText = async (text: string, label: string) => {
    const ok = await copyToClipboard(text);
    setCopiedFeedback(ok ? `${label} copiado` : `No se pudo copiar ${label.toLowerCase()}`);
    setTimeout(() => setCopiedFeedback(null), 2500);
  };

  // Acciones en lote sobre cuentas seleccionadas en Stock de Cuentas
  const handleToggleSelectAccount = (id: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkUpdateVerification = (status: "verified" | "payment_failed" | "failed") => {
    if (selectedAccountIds.length === 0) return;
    const selectedSet = new Set(selectedAccountIds);
    const nowTs = new Date().toISOString();
    const updated = accounts.map((a) =>
      selectedSet.has(a.id) ? { ...a, isVerified: status, updated_at: nowTs } : a
    );
    persistAccounts(updated);
    setSelectedAccountIds([]);
    const statusLabel = status === "verified" ? "Funciona" : status === "payment_failed" ? "Caída por pago" : "Falla";
    setSaleSuccessMessage(`${selectedSet.size} cuenta(s) actualizadas a "${statusLabel}".`);
    setTimeout(() => setSaleSuccessMessage(null), 3500);
  };

  const handleBulkRenewOneMonth = () => {
    if (selectedAccountIds.length === 0) return;
    const selectedSet = new Set(selectedAccountIds);
    const todayStr = formatLocalYMD();
    const nowTs = new Date().toISOString();
    const updated = accounts.map((a) => {
      if (!selectedSet.has(a.id)) return a;
      const baseDate = a.expirationDate && a.expirationDate >= todayStr ? a.expirationDate : todayStr;
      const nextExp = addOneMonthSameDay(baseDate);
      return {
        ...a,
        expirationDate: nextExp,
        status: (a.profilesOccupied > 0 ? "assigned" : "available") as StreamingAccount["status"],
        updated_at: nowTs
      };
    });
    persistAccounts(updated);
    setSelectedAccountIds([]);
    setSaleSuccessMessage(`${selectedSet.size} cuenta(s) renovadas +1 mes (mismo día).`);
    setTimeout(() => setSaleSuccessMessage(null), 3500);
  };

  const handleBulkDeleteAccounts = () => {
    if (selectedAccountIds.length === 0) return;
    if (!confirm(`¿Eliminar permanentemente las ${selectedAccountIds.length} cuenta(s) seleccionadas del inventario? Esta acción no se puede deshacer.`)) {
      return;
    }
    const selectedSet = new Set(selectedAccountIds);
    selectedSet.forEach((id) => deleteStoredAccount(id));
    setAccounts((prev) => prev.filter((a) => !selectedSet.has(a.id)));
    setSelectedAccountIds([]);
    setSaleSuccessMessage(`${selectedSet.size} cuenta(s) eliminadas del inventario.`);
    setTimeout(() => setSaleSuccessMessage(null), 3500);
  };

  const handleExportAccountsExcel = () => {
    if (filteredAccounts.length === 0) {
      alert("No hay cuentas visibles para exportar con los filtros actuales.");
      return;
    }
    const exportRows = filteredAccounts.map((a) => {
      const st = getAccountScreenStats(a);
      return {
        "Plataforma": a.platform,
        "Correo": a.email,
        "Clave": a.password,
        "País": a.country || "Global",
        "Verificación": getVerificationStatus(a.isVerified) === "verified" ? "Funciona" : getVerificationStatus(a.isVerified) === "payment_failed" ? "Caída por pago" : "Falla",
        "Perfiles Ocupados": `${st.occupiedCount}/${st.total}`,
        "Modalidad": st.isFullSellerAccount ? "Cuenta completa" : st.isPartial ? "Por Perfiles" : "Disponible",
        "Revendedor / Cliente": a.customerName ? `${a.seller} (${a.customerName})` : a.seller,
        "Vencimiento": a.expirationDate || "Sin fecha",
        "Costo Mensual ($)": a.monthlyCost,
        "Notas": a.notes || ""
      };
    });
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Stock de Cuentas");
    XLSX.writeFile(wb, `Stock_Cuentas_HogarPro_${formatLocalYMD()}.xlsx`);
  };

  // FILTRADO DINÁMICO DE CUENTAS (Búsqueda + Plataforma + Estado + Ordenamiento)
  const filteredAccounts = useMemo(() => {
    return accounts
      .filter((acc) => {
        const q = searchQuery.toLowerCase().trim();
        const stats = getAccountScreenStats(acc);
        const sellerNamesInScreens = stats.distinctSellers.map(s => s.sellerName.toLowerCase()).join(" ");
        const matchSearch =
          !q ||
          acc.email.toLowerCase().includes(q) ||
          acc.platform.toLowerCase().includes(q) ||
          acc.seller.toLowerCase().includes(q) ||
          sellerNamesInScreens.includes(q) ||
          (acc.customerName && acc.customerName.toLowerCase().includes(q)) ||
          (acc.country && acc.country.toLowerCase().includes(q)) ||
          (acc.notes && acc.notes.toLowerCase().includes(q));

        const matchPlatform = platformFilter === "all" || acc.platform === platformFilter;

        // Coincidencia inteligente de estado
        let matchStatus = true;
        if (statusFilter !== "all") {
          if (statusFilter === "assigned") {
            matchStatus = stats.occupiedCount > 0 || Boolean(acc.sellerId || (acc.seller && !acc.seller.includes("Sin Asignar")));
          } else if (statusFilter === "available") {
            matchStatus = stats.availableCount > 0;
          } else if (statusFilter === "partial") {
            matchStatus = stats.isPartial;
          } else if (statusFilter === "expiring") {
            matchStatus = acc.status === "expiring" || acc.status === "expired";
          } else if (statusFilter === "expired") {
            matchStatus = acc.status === "expired";
          } else if (statusFilter === "verified") {
            matchStatus = getVerificationStatus(acc.isVerified) === "verified";
          } else if (statusFilter === "payment_failed") {
            matchStatus = getVerificationStatus(acc.isVerified) === "payment_failed";
          } else if (statusFilter === "failed") {
            matchStatus = getVerificationStatus(acc.isVerified) === "failed";
          }
        }

        return matchSearch && matchPlatform && matchStatus;
      })
      .sort((a, b) => {
        const parseTime = (dateStr?: string) => {
          const parsed = parseLocalDateOnly(dateStr);
          return parsed ? parsed.getTime() : Number.MAX_SAFE_INTEGER;
        };
        if (accountSortBy === "email") {
          return a.email.localeCompare(b.email);
        }
        if (accountSortBy === "free_slots") {
          return getAccountScreenStats(b).availableCount - getAccountScreenStats(a).availableCount;
        }
        if (accountSortBy === "recent") {
          const tA = new Date(a.updated_at || a.createdAt || 0).getTime();
          const tB = new Date(b.updated_at || b.createdAt || 0).getTime();
          return tB - tA;
        }
        return parseTime(a.expirationDate) - parseTime(b.expirationDate);
      });
  }, [accounts, searchQuery, platformFilter, statusFilter, accountSortBy]);

  // CÁLCULO DE KPIs EN TIEMPO REAL (RESPETA MES NUEVO Y FILTRO DEL HEADER)
  const stats = useMemo(() => {
    const prevMonthKey = getPreviousMonthKey(currentCalendarMonthKey);
    const currentYearPrefix = currentCalendarMonthKey.slice(0, 4);

    const matchesPeriod = (dateInput?: string) => {
      const mKey = extractMonthKey(dateInput);
      if (!mKey) return false;
      if (dateFilter === "last_month") return mKey === prevMonthKey;
      if (dateFilter === "this_year") return mKey.startsWith(currentYearPrefix);
      return mKey === currentCalendarMonthKey;
    };

    const periodSales = sales.filter((s) => matchesPeriod(s.date));
    const periodExpenses = expenses.filter((e) => matchesPeriod(e.date));

    const totalIncome = periodSales.reduce((sum, s) => sum + Number(s.salePrice || 0), 0);
    const salesAccountCost = periodSales.reduce((sum, s) => sum + Number(s.costPrice || 0), 0);
    const opExpensesTotal = periodExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const totalExpenses = salesAccountCost + opExpensesTotal;
    const netProfit = totalIncome - totalExpenses;
    const margin = totalIncome > 0 ? ((netProfit / totalIncome) * 100).toFixed(1) : "0";
    const todayLocal = new Date();
    todayLocal.setHours(0, 0, 0, 0);
    const expiringCount = accounts.filter((a) => {
      const exp = parseLocalDateOnly(a.expirationDate);
      if (!exp) return false;
      const diffDays = Math.round((exp.getTime() - todayLocal.getTime()) / (1000 * 3600 * 24));
      return diffDays >= 0 && diffDays <= 7;
    }).length;
    const expiredCount = accounts.filter((a) => {
      const exp = parseLocalDateOnly(a.expirationDate);
      if (!exp) return false;
      const diffDays = Math.round((exp.getTime() - todayLocal.getTime()) / (1000 * 3600 * 24));
      return diffDays < 0;
    }).length;

    const periodLabel =
      dateFilter === "last_month"
        ? formatMonthLabel(prevMonthKey)
        : dateFilter === "this_year"
          ? `Año ${currentYearPrefix}`
          : formatMonthLabel(currentCalendarMonthKey);

    return {
      totalRevenue: totalIncome,
      totalExpenses,
      salesAccountCost,
      opExpensesTotal,
      netProfit,
      marginPercentage: `${netProfit >= 0 ? "+" : ""}${margin}%`,
      activeAccounts: accounts.length,
      salesCount: periodSales.length,
      expensesCount: periodExpenses.length,
      expiringSoon: expiringCount,
      expiredCount,
      periodLabel
    };
  }, [accounts, sales, expenses, dateFilter, currentCalendarMonthKey]);

  // VENTAS Y GASTOS FILTRADOS ESTRICTAMENTE AL MES SELECCIONADO (CIERRE AUTOMÁTICO MES A MES)
  const selectedMonthSales = useMemo(() => {
    return sales.filter((s) => extractMonthKey(s.date) === selectedFinanceMonth);
  }, [sales, selectedFinanceMonth]);

  const selectedMonthExpenses = useMemo(() => {
    return expenses.filter((e) => extractMonthKey(e.date) === selectedFinanceMonth);
  }, [expenses, selectedFinanceMonth]);

  // FILTRADO DINÁMICO DE VENTAS (MES + TIPO + PAGO + BÚSQUEDA)
  const filteredSales = useMemo(() => {
    return selectedMonthSales.filter((s) => {
      const matchType = saleFilterType === "all" || s.type === saleFilterType;
      const matchPayment = saleFilterPayment === "all" || s.paymentMethod === saleFilterPayment;
      const q = saleSearchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        s.customerName.toLowerCase().includes(q) ||
        s.platform.toLowerCase().includes(q) ||
        (s.accountEmail && s.accountEmail.toLowerCase().includes(q)) ||
        (s.notes && s.notes.toLowerCase().includes(q));

      return matchType && matchPayment && matchSearch;
    });
  }, [selectedMonthSales, saleFilterType, saleFilterPayment, saleSearchQuery]);

  // CÁLCULO DE MÉTRICAS FINANCIERAS DEL LIBRO DE VENTAS DEL MES SELECCIONADO
  const salesStats = useMemo(() => {
    const totalCollected = selectedMonthSales.reduce((acc, s) => acc + Number(s.salePrice || 0), 0);
    const totalCost = selectedMonthSales.reduce((acc, s) => acc + Number(s.costPrice || 0), 0);
    const totalProfit = selectedMonthSales.reduce((acc, s) => acc + Number(s.profit || 0), 0);
    const margin = totalCollected > 0 ? ((totalProfit / totalCollected) * 100).toFixed(1) : "0";

    const detalSales = selectedMonthSales.filter((s) => s.type === "detal");
    const mayorSales = selectedMonthSales.filter((s) => s.type === "mayor");
    const cashSales = selectedMonthSales.filter((s) => s.paymentMethod === "efectivo");

    const detalRevenue = detalSales.reduce((acc, s) => acc + Number(s.salePrice || 0), 0);
    const detalProfit = detalSales.reduce((acc, s) => acc + Number(s.profit || 0), 0);

    const mayorRevenue = mayorSales.reduce((acc, s) => acc + Number(s.salePrice || 0), 0);
    const mayorProfit = mayorSales.reduce((acc, s) => acc + Number(s.profit || 0), 0);

    const cashRevenue = cashSales.reduce((acc, s) => acc + Number(s.salePrice || 0), 0);

    const digitalRevenue = selectedMonthSales
      .filter((s) => s.paymentMethod !== "efectivo")
      .reduce((acc, s) => acc + Number(s.salePrice || 0), 0);

    return {
      totalCollected,
      totalCost,
      totalProfit,
      margin,
      detalCount: detalSales.length,
      detalRevenue,
      detalProfit,
      mayorCount: mayorSales.length,
      mayorRevenue,
      mayorProfit,
      physicalCount: cashSales.length,
      cashRevenue,
      digitalRevenue
    };
  }, [selectedMonthSales]);

  // FILTRADO DINÁMICO DE GASTOS DEL MES SELECCIONADO
  const filteredExpenses = useMemo(() => {
    return selectedMonthExpenses.filter((e) => {
      const matchCat = expenseFilterCategory === "all" || e.category === expenseFilterCategory;
      const matchPayment = expenseFilterPayment === "all" || e.paymentMethod === expenseFilterPayment;
      const q = expenseSearchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        e.title.toLowerCase().includes(q) ||
        (e.supplier && e.supplier.toLowerCase().includes(q)) ||
        (e.notes && e.notes.toLowerCase().includes(q));

      return matchCat && matchPayment && matchSearch;
    });
  }, [selectedMonthExpenses, expenseFilterCategory, expenseFilterPayment, expenseSearchQuery]);

  // CÁLCULO DE MÉTRICAS CONSOLIDADAS DEL MES SELECCIONADO (VENTAS + GASTOS)
  const financeConsolidatedStats = useMemo(() => {
    const totalCollected = selectedMonthSales.reduce((acc, s) => acc + Number(s.salePrice || 0), 0);
    const totalAccountCosts = selectedMonthSales.reduce((acc, s) => acc + Number(s.costPrice || 0), 0);
    const totalOpExpenses = selectedMonthExpenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
    const grandTotalExpenses = totalAccountCosts + totalOpExpenses;
    const realNetProfit = totalCollected - grandTotalExpenses;
    const realMargin = totalCollected > 0 ? ((realNetProfit / totalCollected) * 100).toFixed(1) : "0";

    return {
      totalCollected,
      totalAccountCosts,
      totalOpExpenses,
      grandTotalExpenses,
      realNetProfit,
      realMargin,
      totalSalesCount: selectedMonthSales.length,
      totalExpensesCount: selectedMonthExpenses.length
    };
  }, [selectedMonthSales, selectedMonthExpenses]);

  // HELPERS DE HISTORIAL MES A MES DE CUENTAS Y CIERRE MENSUAL
  const getAccountOriginMonthKey = (acc: StreamingAccount): string | null => {
    const rawIso =
      acc.purchaseDate && acc.purchaseDate !== "2026-08-01"
        ? acc.purchaseDate
        : extractAccountTimestampIso({
          purchaseDate: acc.purchaseDate,
          createdAt: acc.createdAt,
          importedAt: acc.importedAt,
          updated_at: acc.updated_at,
          id: acc.id
        });
    return extractMonthKey(rawIso || undefined);
  };

  const allAvailableMonthKeys = useMemo(() => {
    const keys = new Set<string>();
    keys.add(currentCalendarMonthKey);
    keys.add(getPreviousMonthKey(currentCalendarMonthKey));

    sales.forEach((s) => {
      const k = extractMonthKey(s.date);
      if (k) keys.add(k);
    });
    expenses.forEach((e) => {
      const k = extractMonthKey(e.date);
      if (k) keys.add(k);
    });
    accounts.forEach((a) => {
      const orig = getAccountOriginMonthKey(a);
      if (orig) keys.add(orig);
      (a.screens || []).forEach((slot) => {
        const ak = extractMonthKey(slot.assignedAt);
        if (ak) keys.add(ak);
      });
    });
    monthlyClosures.forEach((c) => {
      if (c.monthKey) keys.add(c.monthKey);
    });

    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [currentCalendarMonthKey, sales, expenses, accounts, monthlyClosures]);

  const buildAccountMovementsForMonth = (monthKey: string) => {
    const mSales = sales.filter((s) => extractMonthKey(s.date) === monthKey);
    const coveredAccountRefs = new Set<string>();
    mSales.forEach((s) => {
      if (s.accountId) coveredAccountRefs.add(`id:${s.accountId}`);
      if (s.accountEmail) coveredAccountRefs.add(`email:${s.accountEmail.toLowerCase().trim()}`);
    });

    type AccountHistoryMovement = {
      id: string;
      accountId?: string;
      date: string;
      source: "sale" | "assignment";
      platform: string;
      email: string;
      modeLabel: string;
      counterparty: string;
      paymentMethod: string;
      salePrice: number;
      costPrice: number;
      profit: number;
      notes?: string;
    };

    const movements: AccountHistoryMovement[] = mSales.map((s) => {
      const n = (s.notes || "").toLowerCase();
      const c = (s.customerName || "").toLowerCase();
      const modeLabel =
        n.includes("cuenta completa") || c.includes("cuenta")
          ? "Cuenta"
          : n.includes("perfil") || n.includes("pantalla") || c.includes("perfil") || c.includes("pantalla")
            ? "Perfil"
            : s.type === "mayor"
              ? "Cuenta / Mayor"
              : "Perfil / Detal";
      return {
        id: s.id,
        accountId: s.accountId,
        date: s.date,
        source: "sale",
        platform: s.platform,
        email: s.accountEmail || "Entrega directa",
        modeLabel,
        counterparty: s.customerName,
        paymentMethod: s.paymentMethod,
        salePrice: Number(s.salePrice || 0),
        costPrice: Number(s.costPrice || 0),
        profit: Number(s.profit || 0),
        notes: s.notes
      };
    });

    // Complementar con asignaciones o ventas registradas en el inventario del mes sin registro duplicado en Libro de Ventas
    accounts.forEach((acc) => {
      const hasSaleRecordInMonth =
        coveredAccountRefs.has(`id:${acc.id}`) ||
        coveredAccountRefs.has(`email:${(acc.email || "").toLowerCase().trim()}`);
      if (hasSaleRecordInMonth) return;

      const monthSlots = (acc.screens || []).filter((slot) => {
        if (slot.status === "available") return false;
        if (slot.assignedAt) {
          return extractMonthKey(slot.assignedAt) === monthKey;
        }
        return getAccountOriginMonthKey(acc) === monthKey;
      });

      if (monthSlots.length > 0) {
        const isFull = monthSlots.length >= Math.max(1, acc.maxProfiles || 5) && acc.assignmentType === "full";
        const firstAssignedAt = monthSlots.find((s) => s.assignedAt)?.assignedAt || acc.updated_at || acc.purchaseDate || `${monthKey}-01`;
        const counterparty =
          monthSlots[0]?.sellerName ||
          monthSlots[0]?.customerName ||
          (acc.seller && !acc.seller.includes("Sin Asignar") ? acc.seller : acc.customerName || "Asignada en stock");
        const slotNumbers = monthSlots.map((s) => `#${s.screenNumber}`).join(", ");
        movements.push({
          id: `acc-mov-${acc.id}-${monthKey}`,
          accountId: acc.id,
          date: firstAssignedAt,
          source: "assignment",
          platform: acc.platform,
          email: acc.email,
          modeLabel: isFull ? "Cuenta" : monthSlots.length === 1 ? `Perfil #${monthSlots[0].screenNumber}` : `Perfiles ${slotNumbers}`,
          counterparty,
          paymentMethod: "stock",
          salePrice: 0,
          costPrice: Number(acc.monthlyCost || 0),
          profit: 0,
          notes: acc.notes || "Asignación desde Stock (sin venta cobrada en Libro)"
        });
      }
    });

    const accountsAdded = accounts.filter((a) => getAccountOriginMonthKey(a) === monthKey);
    return {
      movements: movements.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
      accountsAdded
    };
  };

  const monthlyFinanceHistory = useMemo(() => {
    return allAvailableMonthKeys.map((monthKey) => {
      const mSales = sales.filter((s) => extractMonthKey(s.date) === monthKey);
      const mExpenses = expenses.filter((e) => extractMonthKey(e.date) === monthKey);
      const { movements, accountsAdded } = buildAccountMovementsForMonth(monthKey);

      const income = mSales.reduce((sum, s) => sum + Number(s.salePrice || 0), 0);
      const accountCost = mSales.reduce((sum, s) => sum + Number(s.costPrice || 0), 0);
      const opExpense = mExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
      const totalExpense = accountCost + opExpense;
      const netProfit = income - totalExpense;

      const closure = monthlyClosures.find((c) => c.monthKey === monthKey);
      const isCurrent = monthKey === currentCalendarMonthKey;
      const hasSavedClosure = Boolean(closure);
      const isClosed = hasSavedClosure || monthKey < currentCalendarMonthKey;
      const isBrandNewCleanMonth =
        isCurrent &&
        !isClosed &&
        mSales.length === 0 &&
        mExpenses.length === 0 &&
        income === 0;

      return {
        monthKey,
        label: formatMonthLabel(monthKey),
        isCurrent,
        isClosed,
        hasSavedClosure,
        isBrandNewCleanMonth,
        closure,
        salesCount: mSales.length,
        expensesCount: mExpenses.length,
        accountsAddedCount: accountsAdded.length,
        movementsCount: movements.length,
        income,
        accountCost,
        opExpense,
        totalExpense,
        netProfit
      };
    });
  }, [allAvailableMonthKeys, sales, expenses, accounts, monthlyClosures, currentCalendarMonthKey]);

  const selectedMonthAccountHistory = useMemo(() => {
    return buildAccountMovementsForMonth(selectedFinanceMonth);
  }, [selectedFinanceMonth, sales, accounts]);

  const selectedMonthSummary = useMemo(() => {
    return (
      monthlyFinanceHistory.find((m) => m.monthKey === selectedFinanceMonth) || {
        monthKey: selectedFinanceMonth,
        label: formatMonthLabel(selectedFinanceMonth),
        isCurrent: selectedFinanceMonth === currentCalendarMonthKey,
        isClosed: selectedFinanceMonth < currentCalendarMonthKey,
        hasSavedClosure: false,
        isBrandNewCleanMonth: true,
        closure: undefined,
        salesCount: 0,
        expensesCount: 0,
        accountsAddedCount: 0,
        movementsCount: 0,
        income: 0,
        accountCost: 0,
        opExpense: 0,
        totalExpense: 0,
        netProfit: 0
      }
    );
  }, [monthlyFinanceHistory, selectedFinanceMonth, currentCalendarMonthKey]);

  const handleSelectFinanceMonth = (monthKey: string) => {
    setSelectedFinanceMonth(monthKey);
    const [yStr, mStr] = monthKey.split("-");
    const y = Number(yStr);
    const m = Number(mStr);
    if (y && m >= 1 && m <= 12) {
      setChartYear(y);
      setChartMonth(m - 1);
    }
  };

  const handleCloseMonthSnapshot = (monthKey: string) => {
    const summary = monthlyFinanceHistory.find((m) => m.monthKey === monthKey);
    if (!summary) return;
    if (!confirm(`¿Confirmas guardar y cerrar el balance de ${summary.label}?\n\nIngresos: ${formatCurrency(summary.income)}\nGastos/Costos: ${formatCurrency(summary.totalExpense)}\nGanancia Neta: ${formatCurrency(summary.netProfit)}`)) {
      return;
    }
    const snapshot: MonthlyFinanceClosure = {
      monthKey,
      closedAt: new Date().toISOString(),
      totalRevenue: summary.income,
      accountCost: summary.accountCost,
      opExpenses: summary.opExpense,
      netProfit: summary.netProfit,
      salesCount: summary.salesCount,
      accountsCount: summary.movementsCount,
      autoClosed: false
    };
    const nextClosures = [
      snapshot,
      ...monthlyClosures.filter((c) => c.monthKey !== monthKey)
    ];
    setMonthlyClosures(nextClosures);
    saveStoredMonthlyClosures(nextClosures);
    setSaleSuccessMessage(`¡Cierre mensual de ${summary.label} guardado en el historial!`);
    setTimeout(() => setSaleSuccessMessage(null), 4000);
  };

  // DATOS PARA LA GRÁFICA FINANCIERA (MENSUAL / ANUAL)
  const chartData = useMemo(() => {
    const monthNames = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];

    const extractYearMonthDay = (dateInput: string) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
        return {
          y: Number(dateInput.slice(0, 4)),
          m: Number(dateInput.slice(5, 7)) - 1,
          d: Number(dateInput.slice(8, 10))
        };
      }
      const parsed = new Date(dateInput);
      return {
        y: parsed.getFullYear(),
        m: parsed.getMonth(),
        d: parsed.getDate()
      };
    };

    if (chartPeriod === "anual") {
      const shortMonths = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

      const items = shortMonths.map((name, idx) => {
        const monthSales = sales.filter((s) => {
          const p = extractYearMonthDay(s.date);
          return p.y === chartYear && p.m === idx;
        });
        const income = monthSales.reduce((sum, s) => sum + Number(s.salePrice || 0), 0);
        const accountCost = monthSales.reduce((sum, s) => sum + Number(s.costPrice || 0), 0);

        const monthExpenses = expenses.filter((e) => {
          const p = extractYearMonthDay(e.date);
          return p.y === chartYear && p.m === idx;
        });
        const opExpense = monthExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

        const totalExpense = accountCost + opExpense;
        const profit = income - totalExpense;

        return {
          label: name,
          fullName: `${monthNames[idx]} ${chartYear}`,
          income,
          accountCost,
          opExpense,
          totalExpense,
          profit,
          salesCount: monthSales.length,
          expensesCount: monthExpenses.length
        };
      });

      const maxVal = Math.max(...items.map((i) => Math.max(i.income, i.totalExpense)), 10);
      const totalYearIncome = items.reduce((s, i) => s + i.income, 0);
      const totalYearExpense = items.reduce((s, i) => s + i.totalExpense, 0);
      const totalYearProfit = totalYearIncome - totalYearExpense;

      return {
        type: "anual" as const,
        year: chartYear,
        items,
        maxVal,
        totalIncome: totalYearIncome,
        totalExpense: totalYearExpense,
        totalProfit: totalYearProfit
      };
    } else {
      const weeks = [
        { label: "Sem 1", daysLabel: "Días 1 - 7", start: 1, end: 7 },
        { label: "Sem 2", daysLabel: "Días 8 - 14", start: 8, end: 14 },
        { label: "Sem 3", daysLabel: "Días 15 - 21", start: 15, end: 21 },
        { label: "Sem 4", daysLabel: "Días 22 - 28", start: 22, end: 28 },
        { label: "Sem 5", daysLabel: "Días 29+", start: 29, end: 31 }
      ];

      const items = weeks.map((w) => {
        const weekSales = sales.filter((s) => {
          const p = extractYearMonthDay(s.date);
          return p.y === chartYear && p.m === chartMonth && p.d >= w.start && p.d <= w.end;
        });
        const income = weekSales.reduce((sum, s) => sum + Number(s.salePrice || 0), 0);
        const accountCost = weekSales.reduce((sum, s) => sum + Number(s.costPrice || 0), 0);

        const weekExpenses = expenses.filter((e) => {
          const p = extractYearMonthDay(e.date);
          return p.y === chartYear && p.m === chartMonth && p.d >= w.start && p.d <= w.end;
        });
        const opExpense = weekExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

        const totalExpense = accountCost + opExpense;
        const profit = income - totalExpense;

        return {
          label: w.label,
          daysLabel: w.daysLabel,
          fullName: `${w.label} (${w.daysLabel})`,
          income,
          accountCost,
          opExpense,
          totalExpense,
          profit,
          salesCount: weekSales.length,
          expensesCount: weekExpenses.length
        };
      });

      const maxVal = Math.max(...items.map((i) => Math.max(i.income, i.totalExpense)), 10);
      const totalMonthIncome = items.reduce((s, i) => s + i.income, 0);
      const totalMonthExpense = items.reduce((s, i) => s + i.totalExpense, 0);
      const totalMonthProfit = totalMonthIncome - totalMonthExpense;

      return {
        type: "mensual" as const,
        year: chartYear,
        month: chartMonth,
        monthName: monthNames[chartMonth],
        items,
        maxVal,
        totalIncome: totalMonthIncome,
        totalExpense: totalMonthExpense,
        totalProfit: totalMonthProfit
      };
    }
  }, [sales, expenses, chartPeriod, chartYear, chartMonth]);

  // CÁLCULO DE CUENTAS POR VENCER (PRÓXIMOS 7 DÍAS)
  const expiringSoonAccounts = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return accounts.filter((a) => {
      const exp = parseLocalDateOnly(a.expirationDate);
      if (!exp) return false;
      const diffDays = Math.round((exp.getTime() - today.getTime()) / (1000 * 3600 * 24));
      return diffDays >= 0 && diffDays <= 7;
    });
  }, [accounts]);

  // CÁLCULO DE CUENTAS YA VENCIDAS
  const expiredAccounts = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return accounts.filter((a) => {
      const exp = parseLocalDateOnly(a.expirationDate);
      if (!exp) return false;
      return exp < today;
    });
  }, [accounts]);

  // CÁLCULO DE DÍAS Y DATOS DEL MES PARA EL CALENDARIO
  const calendarMonthData = useMemo(() => {
    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth(); // 0 a 11
    const firstDay = new Date(year, month, 1).getDay(); // 0 (Dom) a 6 (Sáb)
    const startOffset = (firstDay + 6) % 7; // Lunes = 0, Domingo = 6
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dayNumber: number; dateStr: string } | null> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ dayNumber: d, dateStr });
    }
    return { year, month, cells };
  }, [currentCalendarDate]);

  // Nombres de los meses en español
  const monthNames = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  // NAVEGACIÓN DEL CALENDARIO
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
    setCalendarListMode("selected_day");
  };

  // AGREGAR RECORDATORIO
  const handleAddReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReminderTitle.trim()) return;
    addCalendarReminder({
      title: newReminderTitle.trim(),
      date: selectedCalendarDate,
      category: newReminderCategory,
      priority: newReminderPriority,
      completed: false
    });
    setNewReminderTitle("");
    reloadData();
  };

  // TOGGLE RECORDATORIO COMPLETADO
  const handleToggleReminder = (id: string) => {
    toggleCalendarReminder(id);
    reloadData();
  };

  // ELIMINAR RECORDATORIO
  const handleDeleteReminder = (id: string) => {
    deleteCalendarReminder(id);
    reloadData();
  };

  // ABRIR MODAL PARA REGISTRAR VENTA
  const handleOpenCreateSale = (preselectedAccount?: StreamingAccount) => {
    setEditingSaleId(null);
    const firstPlat = preselectedAccount
      ? catalogPlatforms.find((p) => p.name === preselectedAccount.platform) || catalogPlatforms[0]
      : catalogPlatforms[0];

    const preStats = preselectedAccount ? getAccountScreenStats(preselectedAccount) : null;
    const isResellerAccount = Boolean(
      preselectedAccount && preStats?.isFullSellerAccount
    );
    const saleType: "detal" | "mayor" = isResellerAccount ? "mayor" : "detal";
    const rawFullCost = preselectedAccount ? Number(preselectedAccount.monthlyCost ?? 0) : Number(firstPlat?.defaultCost ?? 0);
    const defCost =
      preselectedAccount && saleType === "detal"
        ? Number((rawFullCost / Math.max(1, preselectedAccount.maxProfiles || 5)).toFixed(2))
        : rawFullCost;
    const defPrice = isResellerAccount
      ? (firstPlat?.wholesalePrice || 3.0)
      : (firstPlat?.retailPrice || firstPlat?.price || 3.5);
    const defProfit = Math.max(0, Number((defPrice - defCost).toFixed(2)));
    const firstAvailableScreen = preStats?.availableScreens[0]?.screenNumber ?? null;

    setSaleForm({
      id: `sale-${Date.now()}`,
      type: saleType,
      platform: preselectedAccount ? preselectedAccount.platform : (firstPlat?.name || "Netflix Premium 4K"),
      selectedAccountId: preselectedAccount ? preselectedAccount.id : "manual",
      accountEmail: preselectedAccount ? preselectedAccount.email : "",
      customerName: (isResellerAccount && preselectedAccount?.seller) ? preselectedAccount.seller : "",
      customerContact: "",
      paymentMethod: "efectivo",
      costPrice: defCost,
      salePrice: defPrice,
      profit: defProfit,
      notes: preselectedAccount
        ? (saleType === "detal" && firstAvailableScreen
          ? `Venta de Perfil #${firstAvailableScreen} (${preselectedAccount.email})`
          : `Venta manual: ${preselectedAccount.email}`)
        : "Venta directa en persona",
      isPhysicalSale: false,
      selectedScreenNumber: firstAvailableScreen
    });
    setIsSaleModalOpen(true);
  };

  // ABRIR MODAL PARA EDITAR VENTA EXISTENTE
  const handleOpenEditSale = (sale: SaleRecord) => {
    setEditingSaleId(sale.id);
    setSaleForm({
      id: sale.id,
      type: sale.type,
      platform: sale.platform,
      selectedAccountId: sale.accountId || "manual",
      accountEmail: sale.accountEmail || "",
      customerName: sale.customerName,
      customerContact: sale.customerContact || "",
      paymentMethod: sale.paymentMethod,
      costPrice: Number(sale.costPrice || 0),
      salePrice: Number(sale.salePrice || 0),
      profit: Number(sale.profit || 0),
      notes: sale.notes || "",
      isPhysicalSale: Boolean(sale.isPhysicalSale),
      selectedScreenNumber: null
    });
    setIsSaleModalOpen(true);
  };

  // GUARDAR VENTA EN EL LIBRO (CREAR O EDITAR)
  const handleSaveSale = (e: React.FormEvent) => {
    e.preventDefault();
    if (!saleForm.customerName.trim() || !saleForm.platform) {
      alert("Por favor indica el cliente y la plataforma de la venta.");
      return;
    }

    if (editingSaleId) {
      const existingSale = sales.find((s) => s.id === editingSaleId);
      const updatedRecord: SaleRecord = {
        id: editingSaleId,
        date: existingSale?.date || new Date().toISOString(),
        type: saleForm.type,
        platform: saleForm.platform,
        accountId: saleForm.selectedAccountId !== "manual" ? saleForm.selectedAccountId : existingSale?.accountId,
        accountEmail: saleForm.accountEmail,
        customerName: saleForm.customerName.trim(),
        customerContact: saleForm.customerContact.trim() || undefined,
        paymentMethod: saleForm.paymentMethod,
        costPrice: Number(saleForm.costPrice) || 0,
        salePrice: Number(saleForm.salePrice) || 0,
        profit: Number(saleForm.profit) || 0,
        notes: saleForm.notes.trim() || undefined,
        isPhysicalSale: saleForm.isPhysicalSale
      };
      const updatedSales = sales.map((s) => (s.id === editingSaleId ? updatedRecord : s));
      setSales(updatedSales);
      saveStoredSales(updatedSales);
      setEditingSaleId(null);
      setIsSaleModalOpen(false);
      setSaleSuccessMessage(`Venta de ${updatedRecord.customerName} actualizada (${formatCurrency(updatedRecord.profit)} ganancia).`);
      setTimeout(() => setSaleSuccessMessage(null), 3500);
      return;
    }

    const chosenScreenNum = saleForm.selectedScreenNumber;
    const screenNoteSuffix =
      saleForm.selectedAccountId !== "manual" && saleForm.type === "detal" && chosenScreenNum
        ? ` • Perfil #${chosenScreenNum}`
        : "";

    const newRecord: SaleRecord = {
      id: `sale-${Date.now()}`,
      date: new Date().toISOString(),
      type: saleForm.type,
      platform: saleForm.platform,
      accountId: saleForm.selectedAccountId !== "manual" ? saleForm.selectedAccountId : undefined,
      accountEmail: saleForm.accountEmail,
      customerName: saleForm.customerName.trim(),
      customerContact: saleForm.customerContact.trim() || undefined,
      paymentMethod: saleForm.paymentMethod,
      costPrice: Number(saleForm.costPrice) || 0,
      salePrice: Number(saleForm.salePrice) || 0,
      profit: Number(saleForm.profit) || 0,
      notes: ((saleForm.notes.trim() || "") + (saleForm.notes.includes("Perfil #") || saleForm.notes.includes("Pantalla #") ? "" : screenNoteSuffix)).trim() || undefined,
      isPhysicalSale: saleForm.isPhysicalSale
    };

    // Si asoció una cuenta del inventario en stock, actualizar la pantalla o cuenta completa
    if (saleForm.selectedAccountId && saleForm.selectedAccountId !== "manual") {
      const customerClean = saleForm.customerName.trim();
      const updatedAccounts = accounts.map((acc) => {
        if (acc.id !== saleForm.selectedAccountId) return acc;

        const currentScreens = normalizeAccountScreens(acc);
        let nextScreens = currentScreens;

        if (saleForm.type === "detal") {
          const targetNum =
            chosenScreenNum && currentScreens.find(s => s.screenNumber === chosenScreenNum && s.status === "available")
              ? chosenScreenNum
              : currentScreens.find(s => s.status === "available")?.screenNumber;

          if (targetNum) {
            nextScreens = currentScreens.map(s =>
              s.screenNumber === targetNum
                ? {
                  screenNumber: s.screenNumber,
                  status: "sold" as const,
                  soldBy: "owner" as const,
                  customerName: customerClean,
                  assignedAt: new Date().toISOString()
                }
                : s
            );
          }
        } else {
          // Venta al mayor: asignar todas las pantallas disponibles al comprador/revendedor
          const matchedSeller = sellers.find(
            s => s.name.toLowerCase() === customerClean.toLowerCase() || (s.email && s.email.toLowerCase() === customerClean.toLowerCase())
          );
          nextScreens = currentScreens.map(s =>
            s.status === "available"
              ? {
                screenNumber: s.screenNumber,
                status: matchedSeller ? ("assigned" as const) : ("sold" as const),
                soldBy: matchedSeller ? ("seller" as const) : ("owner" as const),
                ...(matchedSeller ? { sellerId: matchedSeller.id, sellerName: matchedSeller.name } : { customerName: customerClean }),
                assignedAt: new Date().toISOString()
              }
              : s
          );
        }

        const summary = syncAccountSummaryFromScreens(
          { maxProfiles: acc.maxProfiles, customerName: customerClean },
          nextScreens
        );

        return {
          ...acc,
          screens: summary.screens,
          profilesOccupied: summary.occupiedProfiles,
          sellerId: summary.sellerId,
          seller: summary.sellerName,
          customerName: summary.customerName,
          assignmentType: summary.assignmentType,
          status: (acc.status === "expired" || acc.status === "expiring" ? acc.status : summary.status) as StreamingAccount["status"],
          notes: (acc.notes ? acc.notes + " • " : "") + `Vendido el ${new Date().toLocaleDateString()}`
        };
      });
      persistAccounts(updatedAccounts);
    }

    const updatedSales = [newRecord, ...sales];
    setSales(updatedSales);
    persistNewSale(newRecord, updatedSales);
    const saleMonth = extractMonthKey(newRecord.date);
    if (saleMonth) handleSelectFinanceMonth(saleMonth);
    setIsSaleModalOpen(false);
    setSaleSuccessMessage(`¡Venta registrada con éxito! Ganancia añadida: ${formatCurrency(newRecord.profit)}`);
    setTimeout(() => setSaleSuccessMessage(null), 3000);
  };

  // ELIMINAR REGISTRO DE VENTA
  const handleDeleteSale = (saleId: string) => {
    const targetSale = sales.find((s) => s.id === saleId);
    const linkedWarning = targetSale?.accountId
      ? "\n\nNota: eliminar esta venta del libro NO libera automáticamente el perfil o cuenta en Stock de Cuentas. Si deseas liberar el cupo, hazlo desde Stock de Cuentas."
      : "";
    if (confirm(`¿Estás seguro de eliminar este registro del libro de ventas?${linkedWarning}`)) {
      const updated = sales.filter((s) => s.id !== saleId);
      setSales(updated);
      deleteStoredSaleRecord(saleId, updated);
    }
  };

  // EXPORTAR LIBRO DE VENTAS A EXCEL
  const handleExportSalesExcel = () => {
    const exportData = filteredSales.map((s) => ({
      "Fecha": new Date(s.date).toLocaleDateString() + " " + new Date(s.date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      "Tipo de Venta": s.type === "detal" ? "Al Detal (Cliente / Personal)" : "Al Mayor (Revendedor)",
      "En Persona (Física)": s.isPhysicalSale ? "Sí (Presencial)" : "No (Online)",
      "Cliente": s.customerName,
      "Teléfono / Contacto": s.customerContact || "-",
      "Plataforma": s.platform,
      "Cuenta / Email": s.accountEmail || "Entrega directa",
      "Método de Pago": s.paymentMethod.toUpperCase(),
      "Cobrado ($)": s.salePrice,
      "Costo ($)": s.costPrice,
      "Ganancia Neta ($)": s.profit,
      "Notas": s.notes || ""
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Libro de Ventas");
    XLSX.writeFile(wb, `Libro_Ventas_HogarPro_${formatLocalYMD()}.xlsx`);
  };

  // ABRIR MODAL PARA REGISTRAR GASTO
  const handleOpenCreateExpense = () => {
    setEditingExpenseId(null);
    setExpenseForm({
      id: `exp-${Date.now()}`,
      date: formatLocalYMD(),
      title: "",
      category: "proveedor",
      amount: 0,
      paymentMethod: "efectivo",
      supplier: "",
      notes: ""
    });
    setIsExpenseModalOpen(true);
  };

  // ABRIR MODAL PARA EDITAR GASTO
  const handleOpenEditExpense = (expense: ExpenseRecord) => {
    setEditingExpenseId(expense.id);
    setExpenseForm({
      id: expense.id,
      date: expense.date.split("T")[0],
      title: expense.title,
      category: expense.category,
      amount: expense.amount,
      paymentMethod: expense.paymentMethod,
      supplier: expense.supplier || "",
      notes: expense.notes || ""
    });
    setIsExpenseModalOpen(true);
  };

  // GUARDAR GASTO
  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseForm.title.trim() || Number(expenseForm.amount) <= 0) {
      alert("Por favor indica el concepto del gasto y un monto mayor a cero.");
      return;
    }

    const newExpenseRecord: ExpenseRecord = {
      id: editingExpenseId || `exp-${Date.now()}`,
      date: expenseForm.date || new Date().toISOString().split("T")[0],
      title: expenseForm.title.trim(),
      category: expenseForm.category,
      amount: Number(expenseForm.amount) || 0,
      paymentMethod: expenseForm.paymentMethod,
      supplier: expenseForm.supplier.trim() || undefined,
      notes: expenseForm.notes.trim() || undefined
    };

    let updated: ExpenseRecord[];
    if (editingExpenseId) {
      updated = expenses.map((item) => (item.id === editingExpenseId ? newExpenseRecord : item));
    } else {
      updated = [newExpenseRecord, ...expenses];
    }

    setExpenses(updated);
    persistSingleExpense(newExpenseRecord, updated);
    const expMonth = extractMonthKey(newExpenseRecord.date);
    if (expMonth) handleSelectFinanceMonth(expMonth);
    setIsExpenseModalOpen(false);
    setExpenseSuccessMessage(
      editingExpenseId ? "Gasto actualizado con éxito" : `¡Gasto registrado con éxito! Monto: ${formatCurrency(newExpenseRecord.amount)}`
    );
    setTimeout(() => setExpenseSuccessMessage(null), 3000);
  };

  // ELIMINAR GASTO
  const handleDeleteExpense = (expenseId: string) => {
    if (confirm("¿Estás seguro de eliminar este registro de gasto?")) {
      const updated = expenses.filter((e) => e.id !== expenseId);
      setExpenses(updated);
      deleteStoredExpenseRecord(expenseId, updated);
    }
  };

  // EXPORTAR GASTOS A EXCEL
  const handleExportExpensesExcel = () => {
    if (filteredExpenses.length === 0) {
      alert("No hay registros de gastos para exportar con los filtros actuales.");
      return;
    }

    const exportData = filteredExpenses.map((e) => ({
      "Fecha": e.date.split("T")[0],
      "Concepto": e.title,
      "Categoría": e.category.toUpperCase(),
      "Proveedor / Beneficiario": e.supplier || "No especificado",
      "Monto ($)": e.amount,
      "Método de Pago": e.paymentMethod.toUpperCase(),
      "Notas": e.notes || ""
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Libro de Gastos");
    XLSX.writeFile(wb, `Libro_Gastos_HogarPro_${formatLocalYMD()}.xlsx`);
  };

  // GESTIÓN DEL CATÁLOGO DE PLATAFORMAS (CREAR / EDITAR / ELIMINAR)
  const handleOpenCreatePlatform = () => {
    setEditingPlatformId(null);
    setPlatformForm({
      id: `plat-${Date.now()}`,
      name: "",
      color: "text-indigo-400 bg-indigo-950/40 border-indigo-500/30",
      defaultProfiles: 5,
      defaultCost: 0,
      defaultIncome: 14.0,
      price: 3.5,
      category: "Full HD • 1 Perfil",
      stock: 10,
      badge: "Nuevo",
      features: ["Acceso Inmediato 24/7", "Garantía de Servicio", "Soporte dedicado"]
    });
    setIsCatalogModalOpen(true);
  };

  const handleOpenEditPlatform = (plat: CatalogPlatform) => {
    setEditingPlatformId(plat.id);
    setPlatformForm({
      ...plat,
      features: plat.features || ["Calidad Garantizada", "Soporte 24/7"]
    });
    setIsCatalogModalOpen(true);
  };

  const handleSavePlatform = (e: React.FormEvent) => {
    e.preventDefault();
    if (!platformForm.name.trim()) return;

    let updated: CatalogPlatform[] = [];
    if (editingPlatformId) {
      updated = catalogPlatforms.map(p => p.id === editingPlatformId ? { ...platformForm } : p);
    } else {
      updated = [...catalogPlatforms, { ...platformForm, id: `plat-${Date.now()}` }];
    }
    saveCatalogPlatforms(updated);
    setCatalogPlatforms(updated);
    setIsCatalogModalOpen(false);
  };

  const handleDeletePlatform = (platId: string, platName: string) => {
    if (!confirm(`¿Eliminar la plataforma "${platName}" del catálogo? Las cuentas existentes conservarán su nombre.`)) {
      return;
    }
    const updated = catalogPlatforms.filter(p => p.id !== platId);
    saveCatalogPlatforms(updated);
    setCatalogPlatforms(updated);
  };

  // ABRIR MODAL CREAR CUENTA
  const handleOpenCreateModal = () => {
    setEditingAccountId(null);
    setShowModalAccountPassword(false);
    const firstPlat = catalogPlatforms[0] || {
      name: "Netflix Premium 4K",
      defaultProfiles: 5,
      defaultCost: 0,
      defaultIncome: 15.0
    };
    const defaultScreens = normalizeAccountScreens({
      maxProfiles: firstPlat.defaultProfiles,
      occupiedProfiles: 0
    });
    setIsExpDateManuallyEdited(false);
    const todayStr = formatLocalYMD();
    setFormData({
      platform: firstPlat.name,
      email: "",
      password: "",
      maxProfiles: firstPlat.defaultProfiles,
      profilesOccupied: 0,
      seller: "Sin Asignar (En Stock)",
      purchaseDate: todayStr,
      expirationDate: addOneMonthSameDay(todayStr),
      monthlyCost: firstPlat.defaultCost ?? 0,
      monthlyIncome: firstPlat.defaultIncome,
      notes: "",
      country: "Global",
      isVerified: "verified",
      customerName: "",
      assignmentType: undefined,
      screens: defaultScreens
    });
    setIsAccountModalOpen(true);
  };

  // ABRIR MODAL EDITAR CUENTA (OPCIONAL: PRELLENAR RENOVACIÓN +1 MES)
  const handleOpenEditModal = (acc: StreamingAccount, prefillRenew: boolean = false) => {
    setEditingAccountId(acc.id);
    setShowModalAccountPassword(false);
    setIsExpDateManuallyEdited(true);
    const todayStr = formatLocalYMD();
    const baseExp = acc.expirationDate && acc.expirationDate >= todayStr ? acc.expirationDate : todayStr;
    const nextExp = prefillRenew ? addOneMonthSameDay(baseExp) : acc.expirationDate;
    const normalizedScreens = normalizeAccountScreens(acc);
    const stats = getAccountScreenStats({ ...acc, screens: normalizedScreens });
    setFormData({
      platform: acc.platform,
      email: acc.email,
      password: acc.password || "",
      maxProfiles: acc.maxProfiles,
      profilesOccupied: stats.occupiedCount,
      seller: acc.seller,
      purchaseDate: acc.purchaseDate,
      expirationDate: nextExp,
      monthlyCost: acc.monthlyCost,
      monthlyIncome: acc.monthlyIncome,
      notes: acc.notes || "",
      country: acc.country || "Global",
      isVerified: getVerificationStatus(acc.isVerified),
      customerName: acc.customerName || "",
      assignmentType: acc.assignmentType,
      screens: normalizedScreens
    });
    setIsAccountModalOpen(true);
  };

  // GUARDAR CUENTA (CREAR O EDITAR)
  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = cleanAccountEmail(formData.email);
    if (!cleanEmail || !cleanEmail.includes("@")) {
      alert("Por favor ingresa un correo válido para la cuenta (puede contener alias con '+').");
      return;
    }

    const platObj = catalogPlatforms.find((p) => p.name === formData.platform) || catalogPlatforms[0] || {
      name: formData.platform,
      color: "text-indigo-400 bg-indigo-950/40 border-indigo-500/30"
    };

    const existingAcc = editingAccountId ? accounts.find(a => a.id === editingAccountId) : undefined;
    const isPerScreenLocked = formData.assignmentType === "screens";
    const matchedSeller = sellers.find(s => s.name === formData.seller);

    let nextScreens: ScreenSlot[] = normalizeAccountScreens({
      maxProfiles: formData.maxProfiles,
      occupiedProfiles: formData.profilesOccupied,
      screens: formData.screens
    });

    if (!isPerScreenLocked && formData.seller === "Sin Asignar (En Stock)") {
      // Si se eligió explícitamente dejar en stock y no tenía pantallas de vendedores activas, limpiar asignaciones de vendedor si había
      if (existingAcc?.assignmentType === "full") {
        nextScreens = nextScreens.map(s =>
          s.status === "assigned" ? { screenNumber: s.screenNumber, status: "available" } : s
        );
      }
    } else if (!isPerScreenLocked && matchedSeller) {
      // Asignación completa al vendedor elegido en el select
      nextScreens = Array.from({ length: Math.max(1, formData.maxProfiles) }, (_, idx) => ({
        screenNumber: idx + 1,
        status: "assigned",
        sellerId: matchedSeller.id,
        sellerName: matchedSeller.name,
        soldBy: "seller"
      }));
    }

    const summary = syncAccountSummaryFromScreens(
      { maxProfiles: formData.maxProfiles, customerName: formData.customerName || undefined },
      nextScreens
    );

    const nowTimestamp = new Date().toISOString();

    if (editingAccountId) {
      // Editar existente
      let targetAcc: StoredStreamingAccount | null = null;
      const updated = accounts.map((acc) => {
        if (acc.id === editingAccountId) {
          const item: StreamingAccount = {
            ...acc,
            ...formData,
            email: cleanEmail,
            seller: summary.sellerName,
            sellerId: summary.sellerId,
            customerName: summary.customerName,
            profilesOccupied: summary.occupiedProfiles,
            assignmentType: summary.assignmentType,
            screens: summary.screens,
            platformColor: platObj.color,
            status: (acc.status === "expired" || acc.status === "expiring" ? acc.status : summary.status) as any,
            updated_at: nowTimestamp
          };
          targetAcc = {
            id: item.id,
            platform: item.platform,
            email: item.email,
            password: item.password,
            sellerId: item.sellerId,
            sellerName: item.seller,
            maxProfiles: item.maxProfiles,
            occupiedProfiles: item.profilesOccupied,
            expirationDate: item.expirationDate,
            status: item.status === "expired" ? "expired" : summary.occupiedProfiles > 0 ? "assigned" : "available",
            monthlyCost: item.monthlyCost,
            monthlyIncome: item.monthlyIncome,
            notes: item.notes,
            country: item.country,
            isVerified: item.isVerified,
            customerName: item.customerName,
            purchaseDate: item.purchaseDate && item.purchaseDate !== "2026-08-01" ? item.purchaseDate : undefined,
            createdAt: item.createdAt,
            assignmentType: item.assignmentType,
            screens: item.screens,
            updated_at: nowTimestamp
          };
          return item;
        }
        return acc;
      });
      persistAccounts(updated);
      if (targetAcc) {
        saveSingleAccountToFirestore(targetAcc).catch(console.warn);
      }
    } else {
      // Crear nueva
      const newAcc: StreamingAccount = {
        id: `acc-${Date.now()}`,
        ...formData,
        email: cleanEmail,
        seller: summary.sellerName,
        sellerId: summary.sellerId,
        customerName: summary.customerName,
        profilesOccupied: summary.occupiedProfiles,
        assignmentType: summary.assignmentType,
        screens: summary.screens,
        platformColor: platObj.color,
        status: summary.status as any,
        createdAt: nowTimestamp,
        updated_at: nowTimestamp
      };
      persistAccounts([newAcc, ...accounts]);
      saveSingleAccountToFirestore({
        id: newAcc.id,
        platform: newAcc.platform,
        email: newAcc.email,
        password: newAcc.password,
        sellerId: summary.sellerId,
        sellerName: summary.sellerName,
        maxProfiles: newAcc.maxProfiles,
        occupiedProfiles: summary.occupiedProfiles,
        expirationDate: newAcc.expirationDate,
        status: newAcc.status === "expired" ? "expired" : summary.occupiedProfiles > 0 ? "assigned" : "available",
        monthlyCost: newAcc.monthlyCost,
        monthlyIncome: newAcc.monthlyIncome,
        notes: newAcc.notes,
        country: newAcc.country,
        isVerified: newAcc.isVerified,
        customerName: summary.customerName,
        purchaseDate: newAcc.purchaseDate,
        createdAt: nowTimestamp,
        assignmentType: summary.assignmentType,
        screens: summary.screens,
        updated_at: nowTimestamp
      }).catch(console.warn);
    }
    setActiveTab("cuentas");
    setIsAccountModalOpen(false);
  };

  // ELIMINAR CUENTA
  const handleDeleteAccount = (id: string) => {
    if (confirm("¿Estás seguro de que deseas eliminar esta cuenta maestra?")) {
      deleteStoredAccount(id);
      setAccounts((prev) => prev.filter((a) => a.id !== id));
    }
  };

  // Helper para calcular el precio por defecto en el modal de asignación
  const getDefaultAssignPrice = (acc: StreamingAccount, mode: "full" | "screen", screenCount: number = 1) => {
    const platObj = catalogPlatforms.find(p => p.name.toLowerCase().includes(acc.platform.toLowerCase())) || catalogPlatforms[0];
    if (mode === "screen") {
      const unitPrice = Number(platObj?.wholesalePrice) || Number(platObj?.price) || 3.5;
      return Number((unitPrice * Math.max(1, screenCount)).toFixed(2));
    }
    return Number(platObj?.wholesalePrice) || Number(platObj?.price ? platObj.price * 0.8 : 3.0);
  };

  // ABRIR MODAL ASIGNAR
  const handleOpenAssignModal = (
    acc: StreamingAccount,
    preselectedSellerId?: string,
    allowSwitchAccount: boolean = false,
    preferredMode?: "full" | "screen"
  ) => {
    const stats = getAccountScreenStats(acc);
    const hasPartialOrOwnerSold = stats.occupiedCount > 0 && !stats.isFullSellerAccount;
    const initialMode: "full" | "screen" =
      preferredMode
        ? preferredMode
        : (hasPartialOrOwnerSold || acc.assignmentType === "screens" ? "screen" : "full");
    const firstAvail = stats.availableScreens[0]?.screenNumber;
    const initialScreens = initialMode === "screen" && firstAvail ? [firstAvail] : [];

    setAssigningAccount(acc);
    setAllowAccountSwitchInAssign(allowSwitchAccount);
    setAssignMode(initialMode);
    setSelectedScreenNumbers(initialScreens);
    setAssignPriceManuallyEdited(false);
    setAssignPaymentMethod("efectivo");
    setSelectedSellerToAssign(
      preselectedSellerId !== undefined
        ? preselectedSellerId
        : (stats.isFullSellerAccount ? (stats.distinctSellers[0]?.sellerId || acc.sellerId || "") : "")
    );
    setAssignSalePrice(getDefaultAssignPrice(acc, initialMode, initialScreens.length || 1));
    setIsAssignModalOpen(true);
  };

  // GUARDAR ASIGNACIÓN DE VENDEDOR (CUENTA O UNO/VARIOS PERFILES)
  const handleSaveAssignment = async () => {
    if (!assigningAccount) return;
    const selectedSeller = sellers.find((s) => s.id === selectedSellerToAssign);
    const currentScreens = normalizeAccountScreens(assigningAccount);
    const stats = getAccountScreenStats({ ...assigningAccount, screens: currentScreens });

    if (assignMode === "screen") {
      if (!selectedSeller) {
        alert("Por favor selecciona el vendedor al que deseas asignar el o los perfiles.");
        return;
      }
      const sortedScreens = Array.from(new Set(selectedScreenNumbers)).sort((a, b) => a - b);
      if (sortedScreens.length === 0) {
        alert("Por favor selecciona al menos un perfil disponible.");
        return;
      }
      const invalidSelection = sortedScreens.some((num) => {
        const slot = currentScreens.find((s) => s.screenNumber === num);
        return !slot || slot.status !== "available";
      });
      if (invalidSelection) {
        alert("Uno o más perfiles seleccionados ya están vendidos o asignados. Selecciona solo perfiles disponibles.");
        return;
      }

      const selectedSet = new Set(sortedScreens);
      const assignTimestamp = new Date().toISOString();
      const nextScreens = currentScreens.map((s) =>
        selectedSet.has(s.screenNumber)
          ? {
            screenNumber: s.screenNumber,
            status: "assigned" as const,
            sellerId: selectedSeller.id,
            sellerName: selectedSeller.name,
            soldBy: "seller" as const,
            assignedAt: assignTimestamp
          }
          : s
      );

      const summary = syncAccountSummaryFromScreens(
        { maxProfiles: assigningAccount.maxProfiles, customerName: assigningAccount.customerName },
        nextScreens
      );

      const screensLabel =
        sortedScreens.length === 1
          ? `Perfil #${sortedScreens[0]}`
          : `Perfiles ${sortedScreens.map((n) => `#${n}`).join(", ")}`;

      let targetStored: StoredStreamingAccount | null = null;

      const updated = accounts.map((acc) => {
        if (acc.id === assigningAccount.id) {
          const item: StreamingAccount = {
            ...acc,
            screens: summary.screens,
            profilesOccupied: summary.occupiedProfiles,
            seller: summary.sellerName,
            sellerId: summary.sellerId,
            customerName: summary.customerName,
            assignmentType: summary.assignmentType,
            status: (acc.status === "expired" || acc.status === "expiring" ? acc.status : summary.status) as any,
            updated_at: assignTimestamp,
            notes:
              (acc.notes ? acc.notes + " • " : "") +
              `${screensLabel} asignado${sortedScreens.length > 1 ? "s" : ""} a ${selectedSeller.name} el ${new Date().toLocaleDateString()}`
          };
          targetStored = {
            id: item.id,
            platform: item.platform,
            email: item.email,
            password: item.password,
            sellerId: item.sellerId,
            sellerName: item.seller,
            maxProfiles: item.maxProfiles,
            occupiedProfiles: item.profilesOccupied,
            expirationDate: item.expirationDate,
            status: item.status === "expired" ? "expired" : summary.occupiedProfiles > 0 ? "assigned" : "available",
            monthlyCost: item.monthlyCost,
            monthlyIncome: item.monthlyIncome,
            notes: item.notes,
            country: item.country,
            isVerified: item.isVerified,
            customerName: item.customerName,
            purchaseDate: item.purchaseDate && item.purchaseDate !== "2026-08-01" ? item.purchaseDate : undefined,
            createdAt: item.createdAt,
            assignmentType: item.assignmentType,
            screens: item.screens,
            updated_at: assignTimestamp
          };
          return item;
        }
        return acc;
      });
      persistAccounts(updated);
      if (targetStored) {
        await saveSingleAccountToFirestore(targetStored).catch(console.warn);
      }

      const platObj = catalogPlatforms.find(p => p.name.toLowerCase().includes(assigningAccount.platform.toLowerCase())) || catalogPlatforms[0];
      const fullCost = Number(assigningAccount.monthlyCost ?? platObj?.defaultCost ?? 0);
      const costPrice = Number(((fullCost / Math.max(1, assigningAccount.maxProfiles || 5)) * sortedScreens.length).toFixed(2));
      const salePrice = Number(assignSalePrice) || 0;
      const profit = Math.max(0, Number((salePrice - costPrice).toFixed(2)));

      const newRecord: SaleRecord = {
        id: `sale-${Date.now()}`,
        date: assignTimestamp,
        type: "mayor",
        platform: assigningAccount.platform,
        accountId: assigningAccount.id,
        accountEmail: assigningAccount.email,
        customerName: `${selectedSeller.name} (${screensLabel})`,
        customerContact: (selectedSeller.phone && selectedSeller.phone !== "Sin teléfono") ? selectedSeller.phone : undefined,
        paymentMethod: assignPaymentMethod,
        costPrice,
        salePrice,
        profit,
        notes: `Asignación de ${screensLabel} al revendedor ${selectedSeller.name}`,
        isPhysicalSale: false
      };

      const updatedSales = [newRecord, ...sales];
      setSales(updatedSales);
      persistNewSale(newRecord, updatedSales);

      setSaleSuccessMessage(`¡${screensLabel} asignado${sortedScreens.length > 1 ? "s" : ""} a ${selectedSeller.name}! Venta registrada por ${formatCurrency(salePrice)}.`);
      setTimeout(() => setSaleSuccessMessage(null), 4000);
    } else {
      // Modo Cuenta Completa
      if (selectedSeller && stats.occupiedCount > 0 && !stats.isFullSellerAccount) {
        if (!confirm(`Esta cuenta tiene ${stats.occupiedCount} perfil(es) registrados previamente. ¿Deseas sobreescribir y asignar la Cuenta completa a ${selectedSeller.name}?`)) {
          return;
        }
      }

      const assignTimestamp = new Date().toISOString();
      const nextScreens: ScreenSlot[] = selectedSeller
        ? Array.from({ length: Math.max(1, assigningAccount.maxProfiles || 5) }, (_, idx) => ({
          screenNumber: idx + 1,
          status: "assigned",
          sellerId: selectedSeller.id,
          sellerName: selectedSeller.name,
          soldBy: "seller",
          assignedAt: assignTimestamp
        }))
        : Array.from({ length: Math.max(1, assigningAccount.maxProfiles || 5) }, (_, idx) => ({
          screenNumber: idx + 1,
          status: "available"
        }));

      const summary = syncAccountSummaryFromScreens(
        { maxProfiles: assigningAccount.maxProfiles, customerName: selectedSeller ? selectedSeller.name : undefined },
        nextScreens
      );

      let targetStored: StoredStreamingAccount | null = null;

      const updated = accounts.map((acc) => {
        if (acc.id === assigningAccount.id) {
          const item: StreamingAccount = {
            ...acc,
            screens: summary.screens,
            profilesOccupied: summary.occupiedProfiles,
            seller: summary.sellerName,
            sellerId: summary.sellerId,
            customerName: summary.customerName,
            assignmentType: summary.assignmentType,
            status: (acc.status === "expired" || acc.status === "expiring" ? acc.status : summary.status) as any,
            updated_at: assignTimestamp,
            notes: selectedSeller
              ? (acc.notes ? acc.notes + " • " : "") + `Cuenta vendida a revendedor ${selectedSeller.name} el ${new Date().toLocaleDateString()}`
              : acc.notes
          };
          targetStored = {
            id: item.id,
            platform: item.platform,
            email: item.email,
            password: item.password,
            sellerId: item.sellerId,
            sellerName: item.seller,
            maxProfiles: item.maxProfiles,
            occupiedProfiles: item.profilesOccupied,
            expirationDate: item.expirationDate,
            status: item.status === "expired" ? "expired" : summary.occupiedProfiles > 0 ? "assigned" : "available",
            monthlyCost: item.monthlyCost,
            monthlyIncome: item.monthlyIncome,
            notes: item.notes,
            country: item.country,
            isVerified: item.isVerified,
            customerName: item.customerName,
            purchaseDate: item.purchaseDate && item.purchaseDate !== "2026-08-01" ? item.purchaseDate : undefined,
            createdAt: item.createdAt,
            assignmentType: item.assignmentType,
            screens: item.screens,
            updated_at: assignTimestamp
          };
          return item;
        }
        return acc;
      });
      persistAccounts(updated);
      if (targetStored) {
        await saveSingleAccountToFirestore(targetStored).catch(console.warn);
      }

      if (selectedSeller) {
        const platObj = catalogPlatforms.find(p => p.name.toLowerCase().includes(assigningAccount.platform.toLowerCase())) || catalogPlatforms[0];
        const costPrice = Number(assigningAccount.monthlyCost ?? platObj?.defaultCost ?? 0);
        const salePrice = Number(assignSalePrice) || 0;
        const profit = Math.max(0, Number((salePrice - costPrice).toFixed(2)));

        const newRecord: SaleRecord = {
          id: `sale-${Date.now()}`,
          date: assignTimestamp,
          type: "mayor",
          platform: assigningAccount.platform,
          accountId: assigningAccount.id,
          accountEmail: assigningAccount.email,
          customerName: `${selectedSeller.name} (Cuenta)`,
          customerContact: (selectedSeller.phone && selectedSeller.phone !== "Sin teléfono") ? selectedSeller.phone : undefined,
          paymentMethod: assignPaymentMethod,
          costPrice,
          salePrice,
          profit,
          notes: `Venta automática de Cuenta completa al revendedor ${selectedSeller.name}`,
          isPhysicalSale: false
        };

        const updatedSales = [newRecord, ...sales];
        setSales(updatedSales);
        persistNewSale(newRecord, updatedSales);

        setSaleSuccessMessage(`¡Cuenta vendida y asignada a ${selectedSeller.name}! Se registró la venta por ${formatCurrency(salePrice)} en Finanzas.`);
        setTimeout(() => setSaleSuccessMessage(null), 4000);
      }
    }

    setIsAssignModalOpen(false);
    setAssigningAccount(null);
    setAllowAccountSwitchInAssign(false);
  };

  // DESASIGNACIÓN DIRECTA RÁPIDA (DEVOLVER TODA LA CUENTA A STOCK LIBRE)
  const handleQuickUnassign = async (acc: StreamingAccount) => {
    const stats = getAccountScreenStats(acc);
    const occLabel =
      stats.occupiedCount > 0
        ? `liberar los ${stats.occupiedCount} perfil(es) asignados/vendidos de "${acc.email}"`
        : `desasignar "${acc.email}"`;
    if (!confirm(`¿Deseas ${occLabel} y devolver la cuenta completa a stock libre?\n\nNota: las ventas históricas ya registradas en Finanzas no se borran.`)) {
      return;
    }
    const unassignTimestamp = new Date().toISOString();
    let targetStored: StoredStreamingAccount | null = null;

    const emptyScreens: ScreenSlot[] = Array.from(
      { length: Math.max(1, acc.maxProfiles || 5) },
      (_, idx) => ({ screenNumber: idx + 1, status: "available" })
    );
    const updated = accounts.map((a) => {
      if (a.id === acc.id) {
        const item: StreamingAccount = {
          ...a,
          screens: emptyScreens,
          profilesOccupied: 0,
          seller: "Sin Asignar (En Stock)",
          sellerId: undefined,
          customerName: undefined,
          assignmentType: undefined,
          status: (a.status === "expired" || a.status === "expiring" ? a.status : "available") as any,
          updated_at: unassignTimestamp
        };
        targetStored = {
          id: item.id,
          platform: item.platform,
          email: item.email,
          password: item.password,
          sellerId: undefined,
          sellerName: "Sin Asignar (En Stock)",
          maxProfiles: item.maxProfiles,
          occupiedProfiles: 0,
          expirationDate: item.expirationDate,
          status: item.status === "expired" ? "expired" : "available",
          monthlyCost: item.monthlyCost,
          monthlyIncome: item.monthlyIncome,
          notes: item.notes,
          country: item.country,
          isVerified: item.isVerified,
          customerName: undefined,
          assignmentType: undefined,
          screens: emptyScreens,
          updated_at: unassignTimestamp
        };
        return item;
      }
      return a;
    });
    persistAccounts(updated);
    if (targetStored) {
      await saveSingleAccountToFirestore(targetStored).catch(console.warn);
    }
  };

  // DESASIGNAR SOLO LAS PANTALLAS DE UN VENDEDOR ESPECÍFICO
  const handleQuickUnassignFromSeller = async (acc: StreamingAccount, sellerObj: Seller) => {
    const currentScreens = normalizeAccountScreens(acc);
    const sellerScreens = getSellerAssignedScreens(acc, sellerObj);
    if (sellerScreens.length === 0) {
      handleQuickUnassign(acc);
      return;
    }
    const screenText = sellerScreens.length === 1 ? `el Perfil #${sellerScreens[0].screenNumber}` : `los Perfiles ${sellerScreens.map(s => `#${s.screenNumber}`).join(", ")}`;
    if (!confirm(`¿Quitar ${screenText} de "${acc.email}" asignado(s) a ${sellerObj.name}?\n\nVolverán a quedar libres en Stock de Cuentas.`)) {
      return;
    }

    const sellerNums = new Set(sellerScreens.map((s) => s.screenNumber));
    const nextScreens = currentScreens.map((s) =>
      sellerNums.has(s.screenNumber) ? { screenNumber: s.screenNumber, status: "available" as const } : s
    );
    const summary = syncAccountSummaryFromScreens(
      { maxProfiles: acc.maxProfiles, customerName: acc.customerName },
      nextScreens
    );

    const unassignTimestamp = new Date().toISOString();
    let targetStored: StoredStreamingAccount | null = null;

    const updated = accounts.map((a) => {
      if (a.id === acc.id) {
        const item: StreamingAccount = {
          ...a,
          screens: summary.screens,
          profilesOccupied: summary.occupiedProfiles,
          seller: summary.sellerName,
          sellerId: summary.sellerId,
          customerName: summary.customerName,
          assignmentType: summary.assignmentType,
          status: (a.status === "expired" || a.status === "expiring" ? a.status : summary.status) as any,
          updated_at: unassignTimestamp
        };
        targetStored = {
          id: item.id,
          platform: item.platform,
          email: item.email,
          password: item.password,
          sellerId: item.sellerId,
          sellerName: item.seller,
          maxProfiles: item.maxProfiles,
          occupiedProfiles: item.profilesOccupied,
          expirationDate: item.expirationDate,
          status: item.status === "expired" ? "expired" : summary.occupiedProfiles > 0 ? "assigned" : "available",
          monthlyCost: item.monthlyCost,
          monthlyIncome: item.monthlyIncome,
          notes: item.notes,
          country: item.country,
          isVerified: item.isVerified,
          customerName: item.customerName,
          assignmentType: item.assignmentType,
          screens: item.screens,
          updated_at: unassignTimestamp
        };
        return item;
      }
      return a;
    });
    persistAccounts(updated);
    if (targetStored) {
      await saveSingleAccountToFirestore(targetStored).catch(console.warn);
    }
  };

  // Helper flexible para obtener valores de columnas de Excel sin importar mayúsculas, minúsculas o tildes
  const getRowValue = (row: Record<string, any>, aliases: string[]): any => {
    if (!row || typeof row !== "object") return "";
    const keys = Object.keys(row);
    const normalizedKeys = keys.map(k => ({
      key: k,
      norm: k.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "")
    }));

    for (const alias of aliases) {
      if (row[alias] !== undefined && row[alias] !== null && String(row[alias]).trim() !== "") {
        return row[alias];
      }
      const normAlias = alias.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
      const found = normalizedKeys.find(nk => nk.norm === normAlias);
      if (found && row[found.key] !== undefined && row[found.key] !== null && String(row[found.key]).trim() !== "") {
        return row[found.key];
      }
    }

    for (const alias of aliases) {
      const normAlias = alias.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
      if (normAlias.length < 3) continue;
      const found = normalizedKeys.find(nk => nk.norm.includes(normAlias) || normAlias.includes(nk.norm));
      if (found && row[found.key] !== undefined && row[found.key] !== null && String(row[found.key]).trim() !== "") {
        return row[found.key];
      }
    }
    return "";
  };

  // MANEJO DE ARCHIVO EXCEL (.xlsx / .csv)
  const handleExcelFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelFile(file);
    setImportSuccessMessage(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        let wb: XLSX.WorkBook;
        if (buffer instanceof ArrayBuffer) {
          wb = XLSX.read(buffer, { type: "array" });
        } else {
          wb = XLSX.read(buffer, { type: "binary" });
        }
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const data = XLSX.utils.sheet_to_json(ws, { defval: "" });
        setExcelPreviewData(data);
      } catch (err: any) {
        console.error("Error leyendo archivo Excel:", err);
        alert("Error al leer el archivo Excel/CSV. Asegúrate de que sea un formato válido (.xlsx, .xls o .csv).");
      }
    };
    reader.readAsArrayBuffer(file);
    // Limpiar el valor del input para permitir re-seleccionar el mismo archivo
    e.target.value = "";
  };

  // IMPORTAR FILAS PARSEADAS DE EXCEL
  const handleProcessExcelImport = async () => {
    if (excelPreviewData.length === 0) return;
    setIsImporting(true);

    try {
      const importedAccounts: StreamingAccount[] = [];
      const batchId = `batch_${Date.now()}`;
      const importTime = new Date().toISOString();

      excelPreviewData.forEach((row: any, idx) => {
        // Plataforma destino: la seleccionada en el modal o la de la fila del Excel
        const rowPlat = getRowValue(row, ["Plataforma", "Servicio", "Platform", "Tipo", "Service"]);
        let rawPlatform = selectedImportPlatform !== "auto"
          ? selectedImportPlatform
          : (rowPlat || "Netflix Premium 4K");

        const platObj = catalogPlatforms.find(p => p.name.toLowerCase().includes(String(rawPlatform).toLowerCase())) || catalogPlatforms[0] || {
          name: String(rawPlatform),
          color: "text-indigo-400 bg-indigo-950/40 border-indigo-500/30",
          defaultProfiles: 5,
          defaultCost: 0,
          defaultIncome: 14.0
        };

        const rawEmailVal = getRowValue(row, ["Correo", "Email", "Usuario", "Mail", "E-mail", "Cuenta", "User"]);
        const email = cleanAccountEmail(String(rawEmailVal || ""));
        if (!email) return;

        const rawPasswordVal = getRowValue(row, ["Clave", "Contraseña", "Password", "Pass", "Pin", "Clave Acceso"]);
        const password = String(rawPasswordVal || "Password2026*").trim();

        const rawCountryVal = getRowValue(row, ["País", "Pais", "Country", "Region", "Ubicacion", "Nacion"]);
        const country = String(rawCountryVal || "Global").trim();

        // Verificada: 3 estados (funciona/comprobada=verified, caida por pago=payment_failed, sin revisar=unreviewed)
        const rawVerified = String(
          getRowValue(row, ["Verificada (Sí/No)", "Verificada", "Verificado", "Sirve", "Estado de Verificación", "Estado", "Status"]) || "Sí"
        ).toLowerCase().trim();
        let isVerified: "verified" | "payment_failed" | "unreviewed" = "verified";
        if (rawVerified.includes("caida") || rawVerified.includes("pago") || rawVerified.includes("no") || rawVerified === "false" || rawVerified === "0" || rawVerified.includes("falla")) {
          isVerified = "payment_failed";
        } else if (rawVerified.includes("sin") || rawVerified.includes("revisar") || rawVerified.includes("pendiente") || rawVerified.includes("amarill")) {
          isVerified = "unreviewed";
        } else {
          isVerified = "verified";
        }

        const rawProfilesVal = getRowValue(row, ["Perfiles", "Cupos", "Pantallas", "Profiles", "Screens", "Max Perfiles"]);
        const maxProfiles = Number(rawProfilesVal || platObj.defaultProfiles) || platObj.defaultProfiles;

        // Vendido a / Asignado a (Vendedor o Cliente final)
        const customerOrSellerCol = String(
          getRowValue(row, [
            "Vendido a / Asignado a",
            "Vendido a",
            "Vendido A",
            "Cliente",
            "Asignado a",
            "Asignado A",
            "Vendedor",
            "Seller",
            "Revendedor",
            "Buyer",
            "Comprador"
          ]) || ""
        ).trim();

        const matchedSeller = sellers.find(s =>
          s.name.toLowerCase().includes(customerOrSellerCol.toLowerCase()) ||
          (s.email && s.email.toLowerCase() === customerOrSellerCol.toLowerCase())
        );

        const customerName = matchedSeller ? "" : customerOrSellerCol;
        const sellerDisplayName = matchedSeller
          ? matchedSeller.name
          : (customerOrSellerCol ? customerOrSellerCol : "Sin Asignar (En Stock)");

        const rawOccupiedVal = getRowValue(row, ["Ocupados", "Pantallas Ocupadas", "Perfiles Ocupados"]);
        const occupied = Number(rawOccupiedVal || (customerOrSellerCol ? 1 : 0));

        // Parsear fecha de vencimiento limpiamente (maneja serial number de excel y strings)
        const rawExp = getRowValue(row, ["Fecha Vencimiento", "Vencimiento", "Expiration", "Fecha", "Fecha Fin", "Caducidad", "Expira"]) || "";
        const expDate = parseExcelDate(rawExp);

        // Calcular estado si está por vencer o vencido
        let calculatedStatus: "assigned" | "available" | "expiring" = (matchedSeller || customerOrSellerCol) ? "assigned" : "available";
        const expObj = new Date(expDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((expObj.getTime() - today.getTime()) / (1000 * 3600 * 24));
        if (diffDays <= 5) {
          calculatedStatus = "expiring";
        }

        const importedScreens = normalizeAccountScreens({
          maxProfiles,
          occupiedProfiles: occupied,
          sellerId: matchedSeller ? matchedSeller.id : undefined,
          sellerName: matchedSeller ? matchedSeller.name : undefined,
          customerName: customerName || undefined,
          assignmentType: matchedSeller ? "full" : occupied > 0 ? "screens" : undefined
        });

        const rawNotesVal = getRowValue(row, ["Notas", "Observaciones", "Notes", "Comentarios", "Detalle"]);

        importedAccounts.push({
          id: `acc-imp-${Date.now()}-${idx}`,
          platform: platObj.name,
          platformColor: platObj.color,
          email,
          password,
          seller: sellerDisplayName,
          sellerId: matchedSeller ? matchedSeller.id : undefined,
          profilesOccupied: getAccountScreenStats({ maxProfiles, occupiedProfiles: occupied, screens: importedScreens }).occupiedCount,
          maxProfiles,
          purchaseDate: formatLocalYMD(new Date(importTime)),
          expirationDate: expDate,
          status: calculatedStatus,
          monthlyCost: platObj.defaultCost ?? 0,
          monthlyIncome: platObj.defaultIncome,
          notes: String(rawNotesVal || "Importado vía Excel/CSV"),
          country: country || "Global",
          isVerified,
          customerName: customerName || undefined,
          importBatchId: batchId,
          importedAt: importTime,
          createdAt: importTime,
          assignmentType: matchedSeller ? "full" : occupied > 0 ? "screens" : undefined,
          screens: importedScreens
        });
      });

      if (importedAccounts.length > 0) {
        const combined = [...importedAccounts, ...accounts];
        setAccounts(combined);

        const converted: StoredStreamingAccount[] = combined.map(a => {
          const normalizedScreens = normalizeAccountScreens(a);
          const summary = syncAccountSummaryFromScreens(
            { maxProfiles: a.maxProfiles, customerName: a.customerName },
            normalizedScreens
          );
          return {
            id: a.id,
            platform: a.platform,
            email: a.email,
            password: a.password,
            sellerId: summary.sellerId,
            sellerName: summary.sellerName,
            maxProfiles: a.maxProfiles,
            occupiedProfiles: summary.occupiedProfiles,
            expirationDate: a.expirationDate,
            status: (a.status === "expired" || a.status === "expiring" ? a.status : summary.status) as any,
            monthlyCost: a.monthlyCost,
            monthlyIncome: a.monthlyIncome,
            notes: a.notes,
            country: a.country,
            isVerified: a.isVerified,
            customerName: summary.customerName,
            importBatchId: a.importBatchId,
            importedAt: a.importedAt,
            purchaseDate: a.purchaseDate && a.purchaseDate !== "2026-08-01" ? a.purchaseDate : undefined,
            createdAt: a.createdAt,
            assignmentType: summary.assignmentType,
            screens: summary.screens,
            updated_at: a.updated_at || importTime
          };
        });

        // Guardar y sincronizar con Firestore esperando confirmación
        await saveStoredAccountsAsync(converted);

        // Registrar en historial de lotes (vigente por 24 horas)
        const batchPlatformName = selectedImportPlatform !== "auto"
          ? selectedImportPlatform
          : "Plataformas Mixtas (Detectadas)";

        const newBatch: ImportBatchRecord = {
          id: batchId,
          platform: batchPlatformName,
          count: importedAccounts.length,
          importedAt: importTime,
          filename: excelFile?.name || "Lista_Cuentas.xlsx"
        };
        const updatedBatches = [newBatch, ...recentBatches];
        setRecentBatches(updatedBatches);
        if (typeof window !== "undefined") {
          localStorage.setItem("streamhub_import_batches", JSON.stringify(updatedBatches));
        }

        setImportSuccessMessage(`¡Se importaron y guardaron exitosamente ${importedAccounts.length} cuentas de streaming! Sincronizadas con la nube.`);
        setActiveTab("cuentas");
        setTimeout(() => {
          setIsExcelModalOpen(false);
          setExcelFile(null);
          setExcelPreviewData([]);
          setImportSuccessMessage(null);
        }, 2000);
      } else {
        alert("No se detectaron cuentas con correo válido en el archivo. Verifica que la columna tenga el encabezado 'Correo', 'Email' o 'Usuario'.");
      }
    } catch (err: any) {
      alert("Error procesando importación: " + err.message);
    } finally {
      setIsImporting(false);
    }
  };

  // DESCARGAR PLANTILLA EXCEL DE EJEMPLO
  const handleDownloadTemplate = () => {
    const templateData = [
      {
        "País": "Colombia",
        "Plataforma": "Netflix Premium 4K",
        "Correo": "ejemplo.netflix1@correo.com",
        "Clave": "ClaveSegura2026*",
        "Verificada (Sí/No)": "Sí",
        "Fecha Vencimiento": "2026-11-15",
        "Vendido a / Asignado a": "Carlos Vendedor",
        "Perfiles": 5,
        "Notas": "Perfil 1 con PIN"
      },
      {
        "País": "México",
        "Plataforma": "Netflix Premium 4K",
        "Correo": "ejemplo.netflix2@hogarpro.com",
        "Clave": "NetflixPass2026#",
        "Verificada (Sí/No)": "Sí",
        "Fecha Vencimiento": "2026-11-20",
        "Vendido a / Asignado a": "Cliente Juan Pérez",
        "Perfiles": 5,
        "Notas": "Garantía de 30 días"
      },
      {
        "País": "Global",
        "Plataforma": "Netflix Premium 4K",
        "Correo": "ejemplo.netflix3@hogarpro.com",
        "Clave": "NetflixPass778!",
        "Verificada (Sí/No)": "Sí",
        "Fecha Vencimiento": "2026-12-01",
        "Vendido a / Asignado a": "",
        "Perfiles": 5,
        "Notas": "En Stock disponible"
      }
    ];

    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cuentas_Plantilla");
    XLSX.writeFile(wb, "Plantilla_Cuentas_Streaming_HogarPro.xlsx");
  };

  // ABRIR MODAL CREAR VENDEDOR
  const handleOpenCreateSeller = () => {
    setEditingSellerId(null);
    setNewSellerName("");
    setNewSellerEmail("");
    setNewSellerPassword("");
    setNewSellerPhone("");
    setIsSellerModalOpen(true);
  };

  // ABRIR MODAL EDITAR VENDEDOR
  const handleOpenEditSeller = (s: Seller) => {
    setEditingSellerId(s.id);
    setNewSellerName(s.name);
    setNewSellerEmail(s.email || "");
    setNewSellerPassword(s.password || "");
    setNewSellerPhone(s.phone === "Sin teléfono" ? "" : s.phone);
    setIsSellerModalOpen(true);
  };

  // GUARDAR (CREAR O EDITAR) VENDEDOR
  const handleSaveSeller = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSellerName.trim() || !newSellerEmail.trim()) return;

    // Asegurar siempre dominio @hogarpro.com
    const cleanPrefix = newSellerEmail.trim().toLowerCase();
    const finalEmail = cleanPrefix.includes("@")
      ? (cleanPrefix.endsWith("@hogarpro.com") ? cleanPrefix : `${cleanPrefix.split("@")[0]}@hogarpro.com`)
      : `${cleanPrefix}@hogarpro.com`;

    if (editingSellerId) {
      // Editar vendedor existente
      const updatedUser: SystemUser = {
        id: editingSellerId,
        name: newSellerName.trim(),
        email: finalEmail,
        password: newSellerPassword.trim() || "Ventas2026*",
        phone: newSellerPhone.trim() || "Sin teléfono",
        role: "seller",
        status: "active"
      };
      saveSystemUser(updatedUser);
    } else {
      // Crear nuevo vendedor
      const newSellerUser: SystemUser = {
        id: `s-${Date.now().toString().slice(-4)}`,
        name: newSellerName.trim(),
        email: finalEmail,
        password: newSellerPassword.trim() || "Ventas2026*",
        phone: newSellerPhone.trim() || "Sin teléfono",
        role: "seller",
        activeAccountsCount: 0,
        status: "active"
      };
      saveSystemUser(newSellerUser);
    }

    reloadData();
    setEditingSellerId(null);
    setNewSellerName("");
    setNewSellerEmail("");
    setNewSellerPassword("");
    setNewSellerPhone("");
    setIsSellerModalOpen(false);
  };

  // ELIMINAR VENDEDOR
  const handleDeleteSeller = (sellerId: string, sellerName: string) => {
    if (!confirm(`¿Estás seguro de eliminar al vendedor "${sellerName}"? Sus cuentas asignadas volverán a quedar sin asignar.`)) {
      return;
    }

    // 1. Eliminar de usuarios
    deleteSystemUser(sellerId);

    // 2. Desasignar cuentas o pantallas vinculadas a este vendedor
    const deletedSeller = sellers.find(s => s.id === sellerId) || { id: sellerId, name: sellerName };
    const updatedAccounts = accounts.map((acc) => {
      const currentScreens = normalizeAccountScreens(acc);
      const hasSellerSlots = currentScreens.some(
        s => s.status === "assigned" && (s.sellerId === sellerId || s.sellerName === sellerName)
      );
      if (hasSellerSlots || acc.sellerId === sellerId || acc.seller === sellerName) {
        const nextScreens = currentScreens.map(s =>
          s.status === "assigned" && (s.sellerId === sellerId || s.sellerName === sellerName)
            ? { screenNumber: s.screenNumber, status: "available" as const }
            : s
        );
        const summary = syncAccountSummaryFromScreens(
          { maxProfiles: acc.maxProfiles, customerName: acc.customerName },
          nextScreens
        );
        return {
          ...acc,
          screens: summary.screens,
          profilesOccupied: summary.occupiedProfiles,
          seller: summary.sellerName,
          sellerId: summary.sellerId,
          customerName: summary.customerName,
          assignmentType: summary.assignmentType,
          status: (acc.status === "expired" || acc.status === "expiring" ? acc.status : summary.status) as any
        };
      }
      return acc;
    });
    persistAccounts(updatedAccounts);

    reloadData();
  };

  const togglePasswordVisibility = (id: string) => {
    setShowPassword((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="min-h-screen bg-[#060607] text-zinc-100 flex flex-col lg:flex-row w-full max-w-full selection:bg-emerald-400/25 selection:text-emerald-200">
      {/* MOBILE & TABLET STICKY HEADER */}
      <div className="lg:hidden sticky top-0 z-40 shp-header-glass px-3.5 sm:px-6 py-3">
        <div className="flex items-center justify-between gap-2">
          {/* Logo HogarPro a la izquierda */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white text-black flex items-center justify-center font-bold shadow-sm shrink-0">
              <Tv className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-white tracking-tight leading-none">
                HogarPro
              </div>
              <div className="text-[10px] text-zinc-400 font-medium hidden sm:block mt-0.5">
                Panel Administrador
              </div>
            </div>
          </div>

          {/* Botón de Venta al lado del menú */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => handleOpenCreateSale()}
              className="shp-pill-primary px-3.5 py-1.5 text-xs cursor-pointer"
              title="Registrar Venta"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Venta</span>
            </button>

            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-full bg-white/[0.06] text-zinc-200 hover:text-white hover:bg-white/10 border border-white/10 active:scale-95 transition flex items-center justify-center cursor-pointer"
              title="Abrir menú de navegación"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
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

          {/* Menú deslizable desde la derecha con animación suave */}
          <div className="fixed inset-y-0 right-0 w-72 sm:w-80 max-w-[85vw] bg-[#0B0B0D] border-l border-white/10 shadow-2xl flex flex-col justify-between p-5 z-10 animate-drawer-right">
            <div>
              {/* Cabecera del Drawer con Logo y botón de cerrar */}
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white text-black flex items-center justify-center font-bold shadow-sm">
                    <Tv className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-white text-base tracking-tight leading-none">
                      HogarPro
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">Panel Admin</div>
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

              {/* Indicador de secciones */}
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 px-3 py-1 mb-2">
                MENÚ DE SECCIONES
              </div>

              {/* Lista Vertical de Secciones */}
              <nav className="space-y-1.5 text-xs font-semibold overflow-y-auto max-h-[calc(100vh-230px)] pr-1">
                <button
                  onClick={() => {
                    setActiveTab("resumen");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition ${activeTab === "resumen"
                    ? "bg-white text-black shadow-sm font-bold"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <BarChart3 className="w-4 h-4" />
                    <span>Resumen & KPIs</span>
                  </div>
                </button>

                <button
                  onClick={() => {
                    setActiveTab("finanzas");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition ${(activeTab === "finanzas" || activeTab === "ventas")
                    ? "bg-white text-black shadow-sm font-bold"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <Receipt className="w-4 h-4" />
                    <span>Finanzas (Mes a Mes)</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${(activeTab === "finanzas" || activeTab === "ventas")
                    ? "bg-black/15 text-black"
                    : "bg-emerald-400/10 text-emerald-300 border border-emerald-400/20"
                    }`}>
                    {selectedMonthSales.length}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setActiveTab("cuentas");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition ${activeTab === "cuentas"
                    ? "bg-white text-black shadow-sm font-bold"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <Tv className="w-4 h-4" />
                    <span>Stock de Cuentas</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${activeTab === "cuentas" ? "bg-black/15 text-black" : "bg-white/[0.06] text-zinc-300"
                    }`}>
                    {accounts.length}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setActiveTab("vendedores");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition ${activeTab === "vendedores"
                    ? "bg-white text-black shadow-sm font-bold"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <Users className="w-4 h-4" />
                    <span>Revendedores</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${activeTab === "vendedores" ? "bg-black/15 text-black" : "bg-white/[0.06] text-zinc-300"
                    }`}>
                    {sellers.length}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setActiveTab("calendario");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition ${activeTab === "calendario"
                    ? "bg-white text-black shadow-sm font-bold"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <Calendar className="w-4 h-4" />
                    <span>Calendario & Vencimientos</span>
                  </div>
                  {(expiringSoonAccounts.length + expiredAccounts.length) > 0 && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono font-bold">
                      {expiringSoonAccounts.length + expiredAccounts.length}
                    </span>
                  )}
                </button>

                <Link
                  href="/soporte-codigos"
                  target="_blank"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                >
                  <div className="flex items-center gap-3">
                    <KeyRound className="w-4 h-4 text-emerald-400" />
                    <span>Extractor de Códigos</span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
                </Link>

                <button
                  onClick={() => {
                    setActiveTab("todo");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition ${activeTab === "todo"
                    ? "bg-white text-black shadow-sm font-bold"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <Eye className="w-4 h-4" />
                    <span>Ver Todas las Secciones</span>
                  </div>
                </button>
              </nav>
            </div>

            {/* Accesos Rápidos Inferiores del Drawer */}
            <div className="pt-4 border-t border-white/[0.08] space-y-2 text-xs">
              <Link
                href="/dashboard/seller"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between p-2.5 rounded-full bg-white/[0.06] text-zinc-100 font-semibold hover:bg-white/10 border border-white/10 transition"
              >
                <div className="flex items-center gap-2 pl-1">
                  <ArrowLeftRight className="w-4 h-4 text-emerald-400" />
                  <span>Cambiar a Vista Vendedor</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 p-2.5 rounded-full text-rose-400 hover:text-rose-300 hover:bg-rose-950/25 transition font-medium"
              >
                <LogOut className="w-4 h-4 ml-1" />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DESKTOP SIDEBAR DASHBOARD (lg+ para dar máxima amplitud en tablet & móvil) */}
      <aside className="w-64 border-r border-white/[0.08] bg-[#0B0B0D] p-5 hidden lg:flex flex-col justify-between fixed inset-y-0 left-0 z-30">
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex items-center gap-3 mb-7 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-white text-black flex items-center justify-center font-bold shadow-sm">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-white text-base tracking-tight leading-none">
                HogarPro
              </div>
              <div className="text-[10px] text-emerald-400 font-medium uppercase tracking-wider mt-1 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                PANEL ADMIN
              </div>
            </div>
          </div>

          <nav className="space-y-1 text-xs font-medium overflow-y-auto flex-1 pr-1">
            <button
              onClick={() => setActiveTab("resumen")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition cursor-pointer ${activeTab === "resumen"
                ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
            >
              <div className="flex items-center gap-2.5">
                <BarChart3 className={`w-4 h-4 ${activeTab === "resumen" ? "text-emerald-400" : "text-zinc-400"}`} />
                <span>Resumen & KPIs</span>
              </div>
            </button>

            <button
              onClick={() => setActiveTab("finanzas")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition cursor-pointer ${(activeTab === "finanzas" || activeTab === "ventas")
                ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
            >
              <div className="flex items-center gap-2.5">
                <Receipt className={`w-4 h-4 ${(activeTab === "finanzas" || activeTab === "ventas") ? "text-emerald-400" : "text-zinc-400"}`} />
                <span>Finanzas (Mes a Mes)</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300 border border-emerald-400/20 font-mono font-medium">
                {selectedMonthSales.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("cuentas")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition cursor-pointer ${activeTab === "cuentas"
                ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
            >
              <div className="flex items-center gap-2.5">
                <Tv className={`w-4 h-4 ${activeTab === "cuentas" ? "text-emerald-400" : "text-zinc-400"}`} />
                <span>Stock de Cuentas</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300 font-mono">
                {accounts.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("vendedores")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition cursor-pointer ${activeTab === "vendedores"
                ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
            >
              <div className="flex items-center gap-2.5">
                <Users className={`w-4 h-4 ${activeTab === "vendedores" ? "text-emerald-400" : "text-zinc-400"}`} />
                <span>Revendedores</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300 font-mono">
                {sellers.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("calendario")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition cursor-pointer ${activeTab === "calendario"
                ? "bg-white/[0.1] text-white border border-white/15 font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
            >
              <div className="flex items-center gap-2.5">
                <Calendar className={`w-4 h-4 ${activeTab === "calendario" ? "text-emerald-400" : "text-zinc-400"}`} />
                <span>Calendario & Vencimientos</span>
              </div>
              {(expiringSoonAccounts.length + expiredAccounts.length) > 0 && (
                <span
                  title={`${expiringSoonAccounts.length} por vencer en 7 días y ${expiredAccounts.length} ya vencidas`}
                  className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-semibold border ${expiredAccounts.length > 0 ? "bg-rose-500/15 text-rose-300 border-rose-500/30" : "bg-amber-500/15 text-amber-300 border-amber-500/30"}`}
                >
                  {expiringSoonAccounts.length + expiredAccounts.length}
                </span>
              )}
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

            <div className="pt-2">
              <button
                onClick={() => setActiveTab("todo")}
                className={`w-full text-left px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-2 cursor-pointer ${activeTab === "todo" ? "bg-white/[0.1] text-white font-semibold border border-white/15" : "text-zinc-500 hover:text-zinc-200"
                  }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Ver Todas las Secciones</span>
              </button>
            </div>
          </nav>
        </div>

        <div className="pt-4 mt-2 border-t border-white/[0.08] space-y-2 text-xs shrink-0 bg-[#0B0B0D]">
          <Link href="/dashboard/seller" className="flex items-center gap-2 text-zinc-300 hover:text-white font-medium p-2 rounded-xl hover:bg-white/[0.04] transition">
            <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400" />
            <span>Cambiar a Vista Vendedor</span>
          </Link>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/20 transition p-2 rounded-xl font-medium cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="flex-1 min-w-0 lg:ml-64 p-3.5 sm:p-6 lg:p-8 max-w-full overflow-x-hidden">
        {/* HEADER PRINCIPAL MINIMALISTA */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-6 pb-6 border-b border-white/[0.08]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-[-0.03em]">
              Panel de Administración
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Control de finanzas mensuales, cuentas, perfiles y revendedores
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full xl:w-auto">
            <select
              aria-label="Periodo de métricas en Resumen"
              title="Cambia el rango de tiempo de los KPIs en Resumen (Finanzas tiene su propio selector mensual)"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-[#0D0D10] border border-white/10 text-xs text-zinc-200 rounded-full px-3.5 py-2.5 focus:outline-none focus:border-white/40 w-full sm:w-auto"
            >
              <option value="this_month">KPI: Este Mes</option>
              <option value="last_month">KPI: Mes Anterior</option>
              <option value="this_year">KPI: Año Completo</option>
            </select>

            {/* BOTÓN REGISTRAR VENTA PRIMARIO (PILL BLANCA SHOPIFY) */}
            <button
              onClick={() => handleOpenCreateSale()}
              className="shp-pill-primary px-4 py-2.5 text-xs w-full sm:w-auto cursor-pointer"
              title="Registrar una venta al detal, al mayor o en persona"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="truncate">Registrar Venta</span>
            </button>

            {/* BOTÓN NUEVA CUENTA */}
            <button
              onClick={handleOpenCreateModal}
              className="shp-pill-secondary px-4 py-2.5 text-xs w-full sm:w-auto cursor-pointer"
              title="Agregar una nueva cuenta al inventario de Stock"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Nueva Cuenta</span>
            </button>

            {/* BOTÓN IMPORTAR EXCEL */}
            <button
              onClick={() => {
                setExcelPreviewData([]);
                setExcelFile(null);
                setImportSuccessMessage(null);
                setIsExcelModalOpen(true);
              }}
              className="px-4 py-2.5 rounded-full bg-emerald-400/10 hover:bg-emerald-400/20 text-emerald-300 border border-emerald-400/25 text-xs font-semibold flex items-center justify-center gap-1.5 transition w-full sm:w-auto cursor-pointer"
              title="Importar cuentas masivamente desde archivo Excel o CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Importar Excel</span>
            </button>

            {/* BOTÓN NUEVO VENDEDOR */}
            <button
              onClick={handleOpenCreateSeller}
              className="col-span-2 sm:col-span-1 shp-pill-secondary px-4 py-2.5 text-xs w-full sm:w-auto cursor-pointer"
              title="Crear una nueva cuenta de revendedor"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Nuevo Revendedor</span>
            </button>
          </div>
        </div>

        {/* TOASTS GLOBALES DE CONFIRMACIÓN Y COPIADO */}
        {(saleSuccessMessage || expenseSuccessMessage || copiedFeedback) && (
          <div className="mb-5 space-y-2">
            {copiedFeedback && (
              <div role="status" className="p-3 rounded-2xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs flex items-center justify-between gap-2 animate-in fade-in">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{copiedFeedback}</span>
                </span>
                <button type="button" onClick={() => setCopiedFeedback(null)} aria-label="Cerrar notificación" className="text-emerald-300 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {saleSuccessMessage && (
              <div role="status" className="p-3.5 rounded-2xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs flex items-center justify-between gap-2 animate-in fade-in">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{saleSuccessMessage}</span>
                </span>
                <button type="button" onClick={() => setSaleSuccessMessage(null)} aria-label="Cerrar notificación" className="text-emerald-300 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {expenseSuccessMessage && (
              <div role="status" className="p-3.5 rounded-2xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs flex items-center justify-between gap-2 animate-in fade-in">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{expenseSuccessMessage}</span>
                </span>
                <button type="button" onClick={() => setExpenseSuccessMessage(null)} aria-label="Cerrar notificación" className="text-rose-300 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* HUD DE SECCIONES PILL (SWIPE HORIZONTAL EN MÓVIL, TABLET Y PC) */}
        <div className="relative mb-6">
          <div className="flex items-center gap-1.5 sm:gap-2 p-1.5 rounded-full bg-[#0D0D10] border border-white/[0.09] overflow-x-auto no-scrollbar shadow-lg pr-8 sm:pr-1.5">
            <button
              onClick={() => setActiveTab("resumen")}
              className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition shrink-0 cursor-pointer ${activeTab === "resumen"
                ? "bg-white text-black shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Resumen</span>
            </button>
            <button
              onClick={() => setActiveTab("finanzas")}
              className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition shrink-0 cursor-pointer ${(activeTab === "finanzas" || activeTab === "ventas")
                ? "bg-white text-black shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Finanzas</span>
              <span className={`px-2 py-0.2 rounded-full text-[10px] font-mono ${(activeTab === "finanzas" || activeTab === "ventas")
                ? "bg-black/10 text-black font-bold"
                : "bg-emerald-400/10 text-emerald-300 border border-emerald-400/20"
                }`}>
                {selectedMonthSummary.label.split(" ")[0]} • {formatCurrency(financeConsolidatedStats.realNetProfit)}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("cuentas")}
              className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition shrink-0 cursor-pointer ${activeTab === "cuentas"
                ? "bg-white text-black shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Cuentas ({accounts.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("vendedores")}
              className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition shrink-0 cursor-pointer ${activeTab === "vendedores"
                ? "bg-white text-black shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Revendedores ({sellers.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("calendario")}
              className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition shrink-0 cursor-pointer ${activeTab === "calendario"
                ? "bg-white text-black shadow-sm"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Calendario</span>
            </button>
            <Link
              href="/soporte-codigos"
              target="_blank"
              className="px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition shrink-0 text-zinc-400 hover:text-white hover:bg-white/[0.05]"
            >
              <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
              <span>Códigos</span>
              <ExternalLink className="w-3 h-3 text-zinc-500" />
            </Link>
            <button
              onClick={() => setActiveTab("todo")}
              className={`ml-auto px-3.5 py-2 rounded-full text-xs font-semibold transition shrink-0 cursor-pointer ${activeTab === "todo" ? "bg-white text-black" : "text-zinc-500 hover:text-zinc-200"
                }`}
            >
              Todo
            </button>
          </div>
          <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 rounded-r-full bg-gradient-to-l from-[#0D0D10] to-transparent sm:hidden" />
        </div>

        {/* FINANCIAL KPI CARDS (RESUMEN FINANCIERO DEL MES ACTIVO / FILTRO) */}
        {(activeTab === "resumen" || activeTab === "todo") && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 mb-8 shp-animate-in">
            {/* Ingresos */}
            <button
              type="button"
              onClick={() => {
                setActiveTab("finanzas");
                setFinanceSubTab("ventas");
              }}
              className="shp-bento p-4 sm:p-5 relative overflow-hidden min-w-0 text-left hover:border-emerald-400/50 transition cursor-pointer"
              title="Abrir Libro de Ventas en Finanzas"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider truncate">Ingresos ({stats.periodLabel})</span>
                <div className="w-8 h-8 rounded-full bg-emerald-400/10 text-emerald-400 flex items-center justify-center border border-emerald-400/20 shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-bold text-white mt-2.5 font-mono tracking-tight truncate">{formatCurrency(stats.totalRevenue)}</div>
              <div className="text-[11px] text-emerald-400 mt-1 font-medium truncate flex items-center gap-1">
                <span>{stats.salesCount} ventas • Ver Libro →</span>
              </div>
            </button>

            {/* Gastos */}
            <button
              type="button"
              onClick={() => {
                setActiveTab("finanzas");
                setFinanceSubTab("gastos");
              }}
              className="shp-bento p-4 sm:p-5 min-w-0 text-left hover:border-rose-400/40 transition cursor-pointer"
              title="Abrir Gastos Operativos en Finanzas"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider truncate">Costos & Gastos</span>
                <div className="w-8 h-8 rounded-full bg-white/[0.06] text-zinc-300 flex items-center justify-center border border-white/10 shrink-0">
                  <TrendingDown className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-bold text-white mt-2.5 font-mono tracking-tight truncate">{formatCurrency(stats.totalExpenses)}</div>
              <div className="text-[11px] text-zinc-400 mt-1 font-medium truncate">
                {formatCurrency(stats.salesAccountCost)} costo ventas + {stats.expensesCount} gastos op. →
              </div>
            </button>

            {/* Ganancia Neta */}
            <button
              type="button"
              onClick={() => {
                setActiveTab("finanzas");
                setFinanceSubTab("historial");
              }}
              className="shp-bento p-4 sm:p-5 border-emerald-400/35 hover:border-emerald-400/60 relative overflow-hidden min-w-0 cursor-pointer text-left transition"
              title="Clic para abrir Finanzas e Historial Mes a Mes"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-white uppercase tracking-wider flex items-center gap-1.5 truncate">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="truncate">Ganancia ({stats.periodLabel})</span>
                </span>
                <div className="w-8 h-8 rounded-full bg-emerald-400/15 text-emerald-300 flex items-center justify-center border border-emerald-400/30 shrink-0">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <div className={`text-xl sm:text-2xl font-bold mt-2.5 font-mono tracking-tight truncate ${stats.netProfit >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {formatCurrency(stats.netProfit)}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1 font-medium truncate">
                Margen: <span className="text-white font-semibold">{stats.marginPercentage}</span> • Historial →
              </div>
            </button>

            {/* Vencimientos Próximos */}
            <button
              type="button"
              onClick={() => {
                setActiveTab("calendario");
                setCalendarViewTab("cuentas");
                setCalendarListMode(stats.expiredCount > 0 ? "expired" : "expiring");
              }}
              className="shp-bento p-4 sm:p-5 min-w-0 text-left hover:border-amber-400/50 transition cursor-pointer"
              title="Abrir Calendario para renovar cuentas por vencer o vencidas"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider truncate">Vencen en 7 días</span>
                <div className="w-8 h-8 rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center border border-amber-500/20 shrink-0">
                  <AlertCircle className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-bold text-amber-400 mt-2.5 tracking-tight truncate">{stats.expiringSoon} cuentas</div>
              <div className="text-[11px] text-zinc-400 mt-1 truncate">
                {stats.expiredCount > 0 ? (
                  <span className="text-rose-300 font-semibold">{stats.expiredCount} ya vencida(s) • Revisar →</span>
                ) : (
                  <span>Ver en Calendario →</span>
                )}
              </div>
            </button>
          </div>
        )}

        {/* SECCIÓN FINANZAS, CIERRE MENSUAL E HISTORIAL DE CUENTAS MES A MES */}
        {(activeTab === "finanzas" || activeTab === "ventas" || activeTab === "todo") && (
          <section id="ventas-sheet" className="bg-[#0D0D10] border border-white/[0.09] rounded-3xl p-4 sm:p-6 lg:p-7 mb-8 shadow-2xl max-w-full overflow-hidden shp-animate-in">
            {/* Cabecera Principal */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5 pb-5 border-b border-[#282828]">
              <div>
                <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
                  <div className="w-1.5 h-6 bg-[#E50914] rounded-full shadow-sm shadow-red-600/50" />
                  <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                    <Receipt className="w-5 h-5 text-[#E50914]" />
                    <span>Finanzas &amp; Historial Mes a Mes</span>
                  </h2>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${selectedMonthSummary.isClosed
                    ? "bg-zinc-800/90 text-zinc-300 border-zinc-600/60"
                    : selectedMonthSummary.isBrandNewCleanMonth
                      ? "bg-emerald-950/70 text-emerald-300 border-emerald-500/40"
                      : "bg-blue-950/70 text-blue-300 border-blue-500/40"
                    }`}>
                    {selectedMonthSummary.label} •{" "}
                    {selectedMonthSummary.hasSavedClosure
                      ? "Cierre Guardado"
                      : selectedMonthSummary.isClosed
                        ? "Mes Pasado (Sin cierre guardado)"
                        : selectedMonthSummary.isBrandNewCleanMonth
                          ? "Mes Nuevo • $0.00"
                          : "En Curso"}
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  Cada mes inicia con finanzas nuevas desde $0.00 y guarda automáticamente el cierre e historial de cuentas de meses anteriores.
                </p>
              </div>

              {/* Botones de acción dinámicos según la sub-pestaña */}
              <div className="flex flex-wrap items-center gap-2">
                {selectedFinanceMonth !== currentCalendarMonthKey && (
                  <button
                    onClick={() => handleSelectFinanceMonth(currentCalendarMonthKey)}
                    className="px-3 py-2 bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-500/40 text-xs font-bold rounded-xl flex items-center gap-1.5 transition"
                    title="Volver al mes actual en curso"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Mes Actual ({formatMonthLabel(currentCalendarMonthKey)})</span>
                  </button>
                )}

                {financeSubTab === "ventas" && (
                  <button
                    onClick={handleExportSalesExcel}
                    className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-zinc-200 border border-white/10 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition shadow-sm backdrop-blur-md"
                    title="Descargar libro de ventas del mes en formato Excel (.xlsx)"
                  >
                    <Download className="w-3.5 h-3.5 text-zinc-300" />
                    <span>Excel Ventas</span>
                  </button>
                )}

                {financeSubTab === "gastos" && (
                  <>
                    <button
                      onClick={handleExportExpensesExcel}
                      className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-zinc-200 border border-white/10 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition shadow-sm backdrop-blur-md"
                      title="Descargar libro de gastos del mes en formato Excel (.xlsx)"
                    >
                      <Download className="w-3.5 h-3.5 text-zinc-300" />
                      <span>Excel Gastos</span>
                    </button>
                    <button
                      onClick={handleOpenCreateExpense}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-black rounded-xl flex items-center gap-1.5 shadow-lg shadow-rose-950/60 transition-transform active:scale-95"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Registrar Gasto</span>
                    </button>
                  </>
                )}

                {financeSubTab === "grafica" && (
                  <div className="inline-flex rounded-xl bg-[#141414] border border-[#2a2a2a] p-1">
                    <button
                      onClick={() => setChartPeriod("mensual")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${chartPeriod === "mensual" ? "bg-[#E50914] text-white shadow-sm" : "text-zinc-400 hover:text-white"
                        }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Vista Mensual</span>
                    </button>
                    <button
                      onClick={() => setChartPeriod("anual")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${chartPeriod === "anual" ? "bg-[#E50914] text-white shadow-sm" : "text-zinc-400 hover:text-white"
                        }`}
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      <span>Vista Anual</span>
                    </button>
                  </div>
                )}

                {financeSubTab !== "gastos" && (
                  <button
                    onClick={() => handleOpenCreateSale()}
                    className="px-4 py-2 bg-[#E50914] hover:bg-[#f40612] text-white text-xs font-black rounded-xl flex items-center gap-1.5 shadow-lg shadow-red-950/60 transition-transform active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Registrar Venta</span>
                  </button>
                )}
              </div>
            </div>

            {/* BARRA SELECTORA DE MES (CONSULTA MES A MES + CIERRE) */}
            <div className="mb-5 p-3 sm:p-3.5 rounded-xl bg-[#121212] border border-[#282828] flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5 mr-1">
                  <History className="w-3.5 h-3.5 text-[#E50914]" />
                  <span>Consultar Mes:</span>
                </span>
                {monthlyFinanceHistory.slice(0, 6).map((m) => {
                  const isActive = m.monthKey === selectedFinanceMonth;
                  return (
                    <button
                      key={m.monthKey}
                      type="button"
                      onClick={() => handleSelectFinanceMonth(m.monthKey)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${isActive
                        ? "bg-[#E50914] text-white border-[#E50914] shadow-md shadow-red-950/40"
                        : "bg-[#1a1a1a] text-zinc-300 border-[#2e2e2e] hover:border-zinc-500 hover:text-white"
                        }`}
                    >
                      <span>{m.label}</span>
                      {m.isCurrent ? (
                        <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono ${isActive ? "bg-black/30 text-white" : "bg-emerald-950/70 text-emerald-300 border border-emerald-500/30"
                          }`}>
                          Actual
                        </span>
                      ) : (
                        <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono ${isActive ? "bg-black/30 text-white" : m.hasSavedClosure ? "bg-zinc-800 text-zinc-300" : "bg-amber-950/60 text-amber-300"
                          }`}>
                          {m.hasSavedClosure ? "Cerrado" : "Pasado"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={selectedFinanceMonth}
                  onChange={(e) => handleSelectFinanceMonth(e.target.value)}
                  className="bg-[#1a1a1a] border border-[#333333] text-xs text-white rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#E50914]"
                  title="Seleccionar cualquier mes del historial"
                >
                  {monthlyFinanceHistory.map((m) => (
                    <option key={m.monthKey} value={m.monthKey}>
                      {m.label} ({m.isCurrent ? "Actual" : "Cerrado"}) — {formatCurrency(m.netProfit)}
                    </option>
                  ))}
                </select>

                {!selectedMonthSummary.closure && (
                  <button
                    type="button"
                    onClick={() => handleCloseMonthSnapshot(selectedFinanceMonth)}
                    className="px-3 py-1.5 rounded-xl bg-amber-950/50 hover:bg-amber-900/70 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-1.5 transition"
                    title="Guardar cierre contable de este mes en el archivo histórico"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Cerrar Mes</span>
                  </button>
                )}
              </div>
            </div>

            {monthRolloverNotice && (
              <div className="mb-5 p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-semibold">{monthRolloverNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMonthRolloverNotice(null)}
                  className="text-emerald-300 hover:text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* 4 CARDS: CONSOLIDADO FINANCIERO DEL MES SELECCIONADO */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-6">
              {/* Ingresos Totales */}
              <div className="bg-[#141414] border border-[#2a2a2a] hover:border-emerald-500/40 rounded-xl p-3 sm:p-4 transition group min-w-0 overflow-hidden">
                <div className="flex items-center justify-between text-xs text-zinc-400 gap-1">
                  <span className="font-bold uppercase text-[9px] sm:text-[10px] tracking-wider text-emerald-400 flex items-center gap-1.5 truncate">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">Ingresos ({selectedMonthSummary.label.split(" ")[0]})</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold text-zinc-400 bg-black/60 px-1.5 py-0.5 rounded shrink-0">
                    {financeConsolidatedStats.totalSalesCount} ventas
                  </span>
                </div>
                <div className="text-base sm:text-xl font-black text-white mt-2 font-mono truncate">
                  {formatCurrency(financeConsolidatedStats.totalCollected)}
                </div>
                <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5 truncate">
                  Cobros de {selectedMonthSummary.label}
                </div>
              </div>

              {/* Costos de Cuentas */}
              <div className="bg-[#141414] border border-[#2a2a2a] hover:border-amber-500/40 rounded-xl p-3 sm:p-4 transition group min-w-0 overflow-hidden">
                <div className="flex items-center justify-between text-xs text-zinc-400 gap-1">
                  <span className="font-bold uppercase text-[9px] sm:text-[10px] tracking-wider text-amber-400 flex items-center gap-1.5 truncate">
                    <Package className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">Costo Cuentas</span>
                  </span>
                  <span
                    title="Las cuentas nuevas inician con costo base $0 por defecto; puedes cambiarlo al crear/editar."
                    className="text-[10px] font-mono font-semibold text-zinc-400 bg-black/60 px-1.5 py-0.5 rounded shrink-0 cursor-help"
                  >
                    $0 por def.
                  </span>
                </div>
                <div className="text-base sm:text-xl font-black text-amber-300 mt-2 font-mono truncate">
                  -{formatCurrency(financeConsolidatedStats.totalAccountCosts)}
                </div>
                <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5 truncate">
                  {selectedMonthAccountHistory.accountsAdded.length} cuentas ingresadas al mes
                </div>
              </div>

              {/* Gastos Operativos */}
              <div className="bg-[#141414] border border-[#2a2a2a] hover:border-rose-500/40 rounded-xl p-3 sm:p-4 transition group min-w-0 overflow-hidden">
                <div className="flex items-center justify-between text-xs text-zinc-400 gap-1">
                  <span className="font-bold uppercase text-[9px] sm:text-[10px] tracking-wider text-rose-400 flex items-center gap-1.5 truncate">
                    <Wallet className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span className="truncate">Gastos Operativos</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold text-rose-400 bg-rose-950/60 border border-rose-500/30 px-1.5 py-0.5 rounded shrink-0">
                    {financeConsolidatedStats.totalExpensesCount} gastos
                  </span>
                </div>
                <div className="text-base sm:text-xl font-black text-rose-400 mt-2 font-mono truncate">
                  -{formatCurrency(financeConsolidatedStats.totalOpExpenses)}
                </div>
                <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5 truncate">
                  Gastos de {selectedMonthSummary.label}
                </div>
              </div>

              {/* Ganancia Neta Real */}
              <div className="bg-[#141414] border border-[#E50914]/40 hover:border-[#E50914] rounded-xl p-3 sm:p-4 shadow-lg shadow-red-950/20 transition group min-w-0 overflow-hidden">
                <div className="flex items-center justify-between text-xs gap-1">
                  <span className="font-black uppercase text-[9px] sm:text-[10px] tracking-wider text-white flex items-center gap-1.5 truncate">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">Ganancia Neta</span>
                  </span>
                  <span className={`text-[9px] sm:text-[10px] font-mono px-1.5 py-0.5 rounded font-bold shrink-0 ${financeConsolidatedStats.realNetProfit >= 0 ? "bg-emerald-950 text-emerald-400 border border-emerald-500/40" : "bg-rose-950 text-rose-400 border border-rose-500/40"
                    }`}>
                    {financeConsolidatedStats.realMargin}%
                  </span>
                </div>
                <div className={`text-base sm:text-2xl font-black mt-2 font-mono truncate ${financeConsolidatedStats.realNetProfit >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}>
                  {financeConsolidatedStats.realNetProfit > 0 ? "+" : ""}{formatCurrency(financeConsolidatedStats.realNetProfit)}
                </div>
                <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5 font-medium truncate">
                  {selectedMonthSummary.hasSavedClosure ? "Cierre guardado" : selectedMonthSummary.isClosed ? "Mes cerrado" : "Balance mensual actual"}
                </div>
              </div>
            </div>

            {/* BARRA DE NAVEGACIÓN DE SUB-PESTAÑAS */}
            <div className="flex items-center gap-2 border-b border-[#2a2a2a] pb-3 mb-6 overflow-x-auto no-scrollbar">
              <button
                onClick={() => setFinanceSubTab("historial")}
                className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${financeSubTab === "historial"
                  ? "bg-[#E50914] text-white shadow-md shadow-red-950/50"
                  : "bg-[#141414] text-zinc-400 hover:text-white border border-[#2a2a2a]"
                  }`}
              >
                <History className="w-4 h-4" />
                <span>Historial Mes a Mes</span>
                <span className="text-[10px] font-mono bg-black/40 px-1.5 py-0.5 rounded">
                  {monthlyFinanceHistory.length} meses
                </span>
              </button>

              <button
                onClick={() => setFinanceSubTab("ventas")}
                className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${financeSubTab === "ventas"
                  ? "bg-[#E50914] text-white shadow-md shadow-red-950/50"
                  : "bg-[#141414] text-zinc-400 hover:text-white border border-[#2a2a2a]"
                  }`}
              >
                <Receipt className="w-4 h-4" />
                <span>Libro de Ventas</span>
                <span className="text-[10px] font-mono bg-black/40 px-1.5 py-0.5 rounded">
                  {selectedMonthSales.length}
                </span>
              </button>

              <button
                onClick={() => setFinanceSubTab("gastos")}
                className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${financeSubTab === "gastos"
                  ? "bg-[#E50914] text-white shadow-md shadow-red-950/50"
                  : "bg-[#141414] text-zinc-400 hover:text-white border border-[#2a2a2a]"
                  }`}
              >
                <Wallet className="w-4 h-4" />
                <span>Gastos Operativos</span>
                <span className="text-[10px] font-mono bg-black/40 px-1.5 py-0.5 rounded">
                  {selectedMonthExpenses.length}
                </span>
              </button>

              <button
                onClick={() => setFinanceSubTab("grafica")}
                className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${financeSubTab === "grafica"
                  ? "bg-[#E50914] text-white shadow-md shadow-red-950/50"
                  : "bg-[#141414] text-zinc-400 hover:text-white border border-[#2a2a2a]"
                  }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>Gráfica &amp; Balance</span>
                <span className="text-[10px] font-mono bg-black/40 px-1.5 py-0.5 rounded text-emerald-400">
                  {chartPeriod === "anual" ? chartYear : "Semanal / Anual"}
                </span>
              </button>
            </div>

            {/* VISTA 0: HISTORIAL DE CUENTAS Y CIERRE MES A MES */}
            {financeSubTab === "historial" && (
              <div className="space-y-6">
                {/* Tabla Resumen Comparativo Mes a Mes */}
                <div className="bg-[#141414] border border-[#2a2a2a] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#262626] flex items-center justify-between flex-wrap gap-2 bg-[#1a1a1a]">
                    <div>
                      <h3 className="text-sm font-black text-white flex items-center gap-2">
                        <Archive className="w-4 h-4 text-[#E50914]" />
                        <span>Cierres Mensuales (Finanzas Independientes por Mes)</span>
                      </h3>
                      <p className="text-[11px] text-zinc-400">
                        Haz clic en cualquier mes para inspeccionar su historial completo de cuentas, ventas y gastos sin mezclar meses.
                      </p>
                    </div>
                    <span className="text-[11px] text-zinc-400 font-mono">
                      Mes actual: <strong className="text-emerald-400">{formatMonthLabel(currentCalendarMonthKey)}</strong>
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-zinc-300">
                      <thead className="bg-[#171717] text-zinc-400 uppercase font-bold text-[10px] tracking-wider border-b border-[#262626]">
                        <tr>
                          <th className="py-3 px-4">Mes</th>
                          <th className="py-3 px-4">Estado del Ciclo</th>
                          <th className="py-3 px-4 text-center">Historial Cuentas / Ventas</th>
                          <th className="py-3 px-4 text-right text-emerald-400">Ingresos (+)</th>
                          <th className="py-3 px-4 text-right text-amber-400">Costo Cuentas (-)</th>
                          <th className="py-3 px-4 text-right text-rose-400">Gastos Op. (-)</th>
                          <th className="py-3 px-4 text-right text-white">Ganancia Neta</th>
                          <th className="py-3 px-4 text-right">Consultar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222222]">
                        {monthlyFinanceHistory.map((m) => {
                          const isSelected = m.monthKey === selectedFinanceMonth;
                          return (
                            <tr
                              key={m.monthKey}
                              onClick={() => handleSelectFinanceMonth(m.monthKey)}
                              className={`cursor-pointer transition-colors ${isSelected ? "bg-[#E50914]/10" : "hover:bg-zinc-800/40"
                                }`}
                            >
                              <td className="py-3 px-4 font-bold text-white whitespace-nowrap">
                                {m.label}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {m.hasSavedClosure ? (
                                  <span
                                    title={m.closure?.closedAt ? `Snapshot guardado el ${new Date(m.closure.closedAt).toLocaleDateString()}` : "Cierre guardado"}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-800 text-zinc-200 border border-zinc-600/60"
                                  >
                                    <Lock className="w-2.5 h-2.5 text-emerald-400" />
                                    <span>Cierre Guardado</span>
                                  </span>
                                ) : m.isClosed ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/50 text-amber-300 border border-amber-500/30">
                                    <Clock className="w-2.5 h-2.5" />
                                    <span>Sin cierre guardado</span>
                                  </span>
                                ) : m.isBrandNewCleanMonth ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-500/40">
                                    <CheckCircle2 className="w-2.5 h-2.5" />
                                    <span>Mes Nuevo ($0)</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-950/70 text-blue-300 border border-blue-500/40">
                                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                                    <span>En Curso</span>
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-center font-mono text-[11px] text-zinc-300 whitespace-nowrap">
                                {m.accountsAddedCount} cuentas nuevas • {m.movementsCount} mov. / {m.salesCount} ventas
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-emerald-400 whitespace-nowrap">
                                {formatCurrency(m.income)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-amber-400 whitespace-nowrap">
                                -{formatCurrency(m.accountCost)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-rose-400 whitespace-nowrap">
                                -{formatCurrency(m.opExpense)}
                              </td>
                              <td className={`py-3 px-4 text-right font-mono font-black whitespace-nowrap ${m.netProfit >= 0 ? "text-emerald-400" : "text-rose-400"
                                }`}>
                                {m.netProfit > 0 ? "+" : ""}{formatCurrency(m.netProfit)}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-block ${isSelected
                                  ? "bg-[#E50914] text-white"
                                  : "bg-[#222222] text-zinc-300 hover:text-white"
                                  }`}>
                                  {isSelected ? "Viendo" : "Ver Mes"}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Detalle 1: Historial de Cuentas / Perfiles Vendidos y Asignados en el Mes Seleccionado */}
                <div className="bg-[#141414] border border-[#2a2a2a] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#262626] flex items-center justify-between flex-wrap gap-2 bg-[#1a1a1a]">
                    <div>
                      <h3 className="text-sm font-black text-white flex items-center gap-2">
                        <Tv className="w-4 h-4 text-emerald-400" />
                        <span>Historial de Cuentas y Perfiles Movidos — {selectedMonthSummary.label}</span>
                      </h3>
                      <p className="text-[11px] text-zinc-400">
                        Registro detallado de cuentas y perfiles vendidos o asignados únicamente durante {selectedMonthSummary.label}.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedMonthAccountHistory.movements.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const rows = selectedMonthAccountHistory.movements.map((mov) => ({
                              Fecha: new Date(mov.date).toLocaleDateString(),
                              Origen: mov.source === "sale" ? "Venta en Libro" : "Asignación Stock",
                              Plataforma: mov.platform,
                              Correo: mov.email,
                              Modalidad: mov.modeLabel,
                              Contraparte: mov.counterparty,
                              Cobrado: mov.salePrice,
                              Costo: mov.costPrice,
                              Ganancia: mov.profit,
                              Notas: mov.notes || ""
                            }));
                            const ws = XLSX.utils.json_to_sheet(rows);
                            const wb = XLSX.utils.book_new();
                            XLSX.utils.book_append_sheet(wb, ws, "Historial Mes");
                            XLSX.writeFile(wb, `Historial_${selectedMonthSummary.monthKey}_HogarPro.xlsx`);
                          }}
                          className="text-xs px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 border border-white/10 flex items-center gap-1 transition"
                          title="Exportar historial del mes a Excel"
                        >
                          <Download className="w-3 h-3" />
                          <span>Excel Mes</span>
                        </button>
                      )}
                      <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-black/50 border border-[#2e2e2e] text-zinc-300">
                        {selectedMonthAccountHistory.movements.length} movimientos
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-zinc-300">
                      <thead className="bg-[#171717] text-zinc-400 uppercase font-bold text-[10px] tracking-wider border-b border-[#262626]">
                        <tr>
                          <th className="py-3 px-4">Fecha</th>
                          <th className="py-3 px-4">Plataforma</th>
                          <th className="py-3 px-4">Correo de Cuenta</th>
                          <th className="py-3 px-4">Modalidad</th>
                          <th className="py-3 px-4">Cliente / Revendedor</th>
                          <th className="py-3 px-4 text-right">Cobrado</th>
                          <th className="py-3 px-4 text-right">Costo</th>
                          <th className="py-3 px-4 text-right">Ganancia</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222222]">
                        {selectedMonthAccountHistory.movements.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="text-center py-8 px-4 text-zinc-400">
                              <div className="font-bold text-white mb-1">
                                {selectedMonthSummary.label} sin ventas ni movimientos registrados ($0.00)
                              </div>
                              <div className="text-[11px] text-zinc-500">
                                Al comenzar un mes nuevo las finanzas abren en cero. Selecciona un mes anterior arriba para ver su historial.
                              </div>
                            </td>
                          </tr>
                        ) : (
                          selectedMonthAccountHistory.movements.map((mov) => {
                            const linkedAcc = mov.accountId ? accounts.find((a) => a.id === mov.accountId) : undefined;
                            return (
                              <tr
                                key={mov.id}
                                onClick={() => linkedAcc && handleOpenEditModal(linkedAcc)}
                                title={linkedAcc ? "Clic para editar o ver detalles de esta cuenta" : undefined}
                                className={`transition-colors ${linkedAcc ? "cursor-pointer hover:bg-zinc-800/60" : "hover:bg-zinc-800/40"}`}
                              >
                                <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-zinc-400">
                                  {new Date(mov.date).toLocaleDateString()}
                                </td>
                                <td className="py-3 px-4 font-semibold text-white whitespace-nowrap">
                                  {mov.platform}
                                </td>
                                <td className="py-3 px-4 font-mono text-[11px] text-zinc-200">
                                  <span>{mov.email}</span>
                                  {mov.source === "assignment" && (
                                    <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700 font-sans">
                                      Solo Stock (sin cobro en Libro)
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${mov.modeLabel.includes("Perfil")
                                    ? "bg-indigo-950/70 text-indigo-300 border-indigo-500/40"
                                    : "bg-emerald-950/60 text-emerald-300 border-emerald-500/30"
                                    }`}>
                                    {mov.modeLabel}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-zinc-200 font-medium">
                                  {mov.counterparty}
                                </td>
                                <td className="py-3 px-4 text-right font-mono font-bold text-white whitespace-nowrap">
                                  {mov.source === "assignment" ? <span className="text-zinc-500">—</span> : formatCurrency(mov.salePrice)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono text-zinc-400 whitespace-nowrap">
                                  {formatCurrency(mov.costPrice)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono font-black text-emerald-400 whitespace-nowrap">
                                  {mov.source === "assignment" ? <span className="text-zinc-500 font-normal">En stock</span> : `+${formatCurrency(mov.profit)}`}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Detalle 2: Cuentas Ingresadas al Inventario en el Mes Seleccionado */}
                <div className="bg-[#141414] border border-[#2a2a2a] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#262626] flex items-center justify-between flex-wrap gap-2 bg-[#1a1a1a]">
                    <div>
                      <h3 className="text-sm font-black text-white flex items-center gap-2">
                        <Package className="w-4 h-4 text-sky-400" />
                        <span>Cuentas Ingresadas al Inventario — {selectedMonthSummary.label}</span>
                      </h3>
                      <p className="text-[11px] text-zinc-400">
                        Cuentas maestras creadas o importadas durante {selectedMonthSummary.label}.
                      </p>
                    </div>
                    <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-black/50 border border-[#2e2e2e] text-zinc-300">
                      {selectedMonthAccountHistory.accountsAdded.length} cuentas
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-zinc-300">
                      <thead className="bg-[#171717] text-zinc-400 uppercase font-bold text-[10px] tracking-wider border-b border-[#262626]">
                        <tr>
                          <th className="py-3 px-4">Fecha Ingreso</th>
                          <th className="py-3 px-4">Plataforma</th>
                          <th className="py-3 px-4">Correo</th>
                          <th className="py-3 px-4 text-center">Perfiles Ocupados</th>
                          <th className="py-3 px-4 text-right">Costo Cuenta</th>
                          <th className="py-3 px-4">Vencimiento</th>
                          <th className="py-3 px-4">Estado / Revendedor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222222]">
                        {selectedMonthAccountHistory.accountsAdded.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="text-center py-6 text-zinc-500">
                              No se ingresaron cuentas maestras nuevas en {selectedMonthSummary.label}.
                            </td>
                          </tr>
                        ) : (
                          selectedMonthAccountHistory.accountsAdded.map((acc) => {
                            const accStats = getAccountScreenStats(acc);
                            return (
                              <tr
                                key={acc.id}
                                onClick={() => handleOpenEditModal(acc)}
                                title="Clic para editar o revisar esta cuenta"
                                className="hover:bg-zinc-800/60 transition-colors cursor-pointer"
                              >
                                <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[11px] text-zinc-400">
                                  {acc.purchaseDate || (acc.importedAt ? acc.importedAt.split("T")[0] : selectedMonthSummary.monthKey)}
                                </td>
                                <td className="py-2.5 px-4 font-semibold text-white whitespace-nowrap">
                                  {acc.platform}
                                </td>
                                <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-200">
                                  {acc.email}
                                </td>
                                <td className="py-2.5 px-4 text-center font-mono">
                                  {accStats.occupiedCount} / {accStats.total}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-zinc-300">
                                  {formatCurrency(Number(acc.monthlyCost ?? 0))}
                                </td>
                                <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                                  {acc.expirationDate}
                                </td>
                                <td className="py-2.5 px-4 text-zinc-300">
                                  {acc.seller}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* VISTA 1: LIBRO DE VENTAS */}
            {financeSubTab === "ventas" && (
              <div>
                {/* Métricas específicas de Ventas */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                  {/* Ventas Detal */}
                  <div className="bg-[#141414] border border-[#2a2a2a] hover:border-zinc-700 rounded-xl p-3.5 sm:p-4 transition">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-bold uppercase text-[10px] tracking-wider text-teal-400 flex items-center gap-1">
                        <Tag className="w-3 h-3" />
                        <span>Ventas al Detal</span>
                      </span>
                      <span className="text-[11px] text-zinc-400 font-mono font-bold">{salesStats.detalCount}</span>
                    </div>
                    <div className="text-lg sm:text-xl font-black text-white mt-1.5 font-mono">
                      {formatCurrency(salesStats.detalRevenue)}
                    </div>
                    <div className="text-[11px] text-emerald-400 mt-0.5 font-semibold">
                      Ganancia: +{formatCurrency(salesStats.detalProfit)}
                    </div>
                  </div>

                  {/* Ventas Mayor */}
                  <div className="bg-[#141414] border border-[#2a2a2a] hover:border-zinc-700 rounded-xl p-3.5 sm:p-4 transition">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-bold uppercase text-[10px] tracking-wider text-[#E50914] flex items-center gap-1">
                        <Package className="w-3 h-3" />
                        <span>Ventas al Mayor</span>
                      </span>
                      <span className="text-[11px] text-zinc-400 font-mono font-bold">{salesStats.mayorCount}</span>
                    </div>
                    <div className="text-lg sm:text-xl font-black text-white mt-1.5 font-mono">
                      {formatCurrency(salesStats.mayorRevenue)}
                    </div>
                    <div className="text-[11px] text-[#ff6666] mt-0.5 font-semibold">
                      Ganancia: +{formatCurrency(salesStats.mayorProfit)}
                    </div>
                  </div>

                  {/* Ganancia Neta Ventas */}
                  <div className="bg-[#141414] border border-emerald-500/40 rounded-xl p-3.5 sm:p-4 shadow-md shadow-emerald-950/20">
                    <div className="flex items-center justify-between text-xs text-emerald-300">
                      <span className="font-black uppercase text-[10px] tracking-wider flex items-center gap-1">
                        <DollarSign className="w-3 h-3" />
                        <span>Ganancia Ventas</span>
                      </span>
                      <span className="text-[10px] font-mono bg-emerald-950 px-1.5 py-0.5 rounded border border-emerald-500/40 font-bold">
                        +{salesStats.margin}%
                      </span>
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-emerald-400 mt-1.5 font-mono">
                      +{formatCurrency(salesStats.totalProfit)}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5 font-medium">
                      Cobrado: {formatCurrency(salesStats.totalCollected)}
                    </div>
                  </div>

                  {/* Caja Efectivo (En Persona) vs Digital */}
                  <div className="bg-[#141414] border border-[#2a2a2a] hover:border-zinc-700 rounded-xl p-3.5 sm:p-4 transition">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-bold uppercase text-[10px] tracking-wider text-amber-400 flex items-center gap-1">
                        <Banknote className="w-3 h-3" />
                        <span>Caja Efectivo</span>
                      </span>
                      <span className="text-[11px] text-zinc-400 font-mono font-bold">{salesStats.physicalCount} pagos</span>
                    </div>
                    <div className="text-lg sm:text-xl font-black text-amber-300 mt-1.5 font-mono">
                      {formatCurrency(salesStats.cashRevenue)}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5 font-medium">
                      Bancos/Nequi: {formatCurrency(salesStats.digitalRevenue)}
                    </div>
                  </div>
                </div>

                {/* Filtros del Sheet */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl bg-[#141414] border border-[#2a2a2a] p-1">
                      <button
                        onClick={() => setSaleFilterType("all")}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition ${saleFilterType === "all" ? "bg-[#E50914] text-white shadow-sm" : "text-zinc-400 hover:text-white"
                          }`}
                      >
                        Todas ({selectedMonthSales.length})
                      </button>
                      <button
                        onClick={() => setSaleFilterType("detal")}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${saleFilterType === "detal" ? "bg-teal-600 text-white shadow-sm" : "text-zinc-400 hover:text-white"
                          }`}
                      >
                        <Tag className="w-3 h-3" />
                        <span>Detal ({selectedMonthSales.filter(s => s.type === "detal").length})</span>
                      </button>
                      <button
                        onClick={() => setSaleFilterType("mayor")}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${saleFilterType === "mayor" ? "bg-[#E50914] text-white shadow-sm" : "text-zinc-400 hover:text-white"
                          }`}
                      >
                        <Package className="w-3 h-3" />
                        <span>Mayor ({selectedMonthSales.filter(s => s.type === "mayor").length})</span>
                      </button>
                    </div>

                    <select
                      value={saleFilterPayment}
                      onChange={(e) => setSaleFilterPayment(e.target.value)}
                      className="bg-[#141414] border border-[#2a2a2a] text-xs text-zinc-300 rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#E50914]"
                    >
                      <option value="all">Todos los Métodos</option>
                      <option value="efectivo">Efectivo (En Persona)</option>
                      <option value="nequi">Nequi</option>
                      <option value="daviplata">Daviplata</option>
                      <option value="transferencia">Transferencia / Banco</option>
                      <option value="binance">Binance / USDT</option>
                    </select>
                    {(saleFilterType !== "all" || saleFilterPayment !== "all" || saleSearchQuery.trim() !== "") && (
                      <button
                        type="button"
                        onClick={() => {
                          setSaleFilterType("all");
                          setSaleFilterPayment("all");
                          setSaleSearchQuery("");
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-200 text-xs font-semibold flex items-center gap-1 transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Limpiar filtros</span>
                      </button>
                    )}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      aria-label="Buscar ventas"
                      placeholder="Buscar cliente, cuenta o nota..."
                      value={saleSearchQuery}
                      onChange={(e) => setSaleSearchQuery(e.target.value)}
                      className="w-full bg-[#141414] border border-[#2a2a2a] rounded-xl pl-9 pr-8 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#E50914]"
                    />
                    {saleSearchQuery && (
                      <button
                        type="button"
                        aria-label="Limpiar búsqueda de ventas"
                        onClick={() => setSaleSearchQuery("")}
                        className="absolute right-2.5 top-2 text-zinc-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* TABLA SHEET DE VENTAS */}
                <div className="overflow-x-auto rounded-xl border border-[#2a2a2a] bg-[#141414]">
                  <table className="w-full text-left text-xs text-zinc-300">
                    <thead className="bg-[#1c1c1c] text-zinc-400 uppercase font-bold text-[11px] tracking-wider border-b border-[#2a2a2a]">
                      <tr>
                        <th className="py-3 px-3.5">Fecha</th>
                        <th className="py-3 px-3.5">Tipo</th>
                        <th className="py-3 px-3.5">Cliente / Contacto</th>
                        <th className="py-3 px-3.5">Plataforma / Cuenta</th>
                        <th className="py-3 px-3.5 text-center">Pago</th>
                        <th className="py-3 px-3.5 text-right">Cobrado</th>
                        <th className="py-3 px-3.5 text-right">Costo</th>
                        <th className="py-3 px-3.5 text-right">Ganancia</th>
                        <th className="py-3 px-3.5 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]">
                      {filteredSales.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="text-center py-8 text-zinc-500">
                            No hay ventas registradas con los filtros actuales.
                          </td>
                        </tr>
                      ) : (
                        filteredSales.map((sale) => (
                          <tr key={sale.id} className="hover:bg-zinc-800/40 transition-colors">
                            <td className="py-3 px-3.5 whitespace-nowrap text-zinc-400 font-mono text-[11px]">
                              {new Date(sale.date).toLocaleDateString()}
                              <div className="text-[10px] text-zinc-500">
                                {new Date(sale.date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              {sale.type === "detal" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-950/60 text-teal-300 border border-teal-500/30">
                                  <Tag className="w-2.5 h-2.5" /> Detal
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E50914]/20 text-[#ff6666] border border-[#E50914]/40">
                                  <Package className="w-2.5 h-2.5" /> Mayor
                                </span>
                              )}
                              {sale.isPhysicalSale && (
                                <span className="inline-flex items-center gap-1 mt-0.5 text-[9px] text-amber-400 font-semibold">
                                  <Banknote className="w-2.5 h-2.5" /> En Persona
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="font-semibold text-white">{sale.customerName}</div>
                              {sale.customerContact && (
                                <div className="text-[10px] text-zinc-400">{sale.customerContact}</div>
                              )}
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="font-semibold text-zinc-200">{sale.platform}</div>
                              {sale.accountEmail ? (
                                <div className="font-mono text-[10px] text-zinc-400 truncate max-w-[180px]">
                                  {sale.accountEmail}
                                </div>
                              ) : (
                                <div className="text-[10px] text-zinc-500 italic">Venta directa</div>
                              )}
                              {sale.notes && (
                                <div className="text-[10px] text-zinc-400 truncate max-w-[200px] mt-0.5" title={sale.notes}>
                                  {sale.notes}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3.5 text-center whitespace-nowrap">
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-[#222222] border border-[#333333] text-zinc-300 uppercase">
                                {sale.paymentMethod}
                              </span>
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono font-bold text-white">
                              ${Number(sale.salePrice).toFixed(2)}
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono text-zinc-400 text-[11px]">
                              ${Number(sale.costPrice).toFixed(2)}
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono font-black text-emerald-400">
                              +${Number(sale.profit).toFixed(2)}
                            </td>
                            <td className="py-3 px-3.5 text-right whitespace-nowrap space-x-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditSale(sale)}
                                aria-label={`Editar venta de ${sale.customerName}`}
                                className="p-1.5 text-zinc-400 hover:text-white transition rounded hover:bg-white/10"
                                title="Editar venta"
                              >
                                <Edit className="w-3.5 h-3.5 inline" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSale(sale.id)}
                                aria-label={`Eliminar venta de ${sale.customerName}`}
                                className="p-1.5 text-zinc-500 hover:text-[#E50914] transition rounded hover:bg-red-950/30"
                                title="Eliminar registro"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* VISTA 2: GASTOS OPERATIVOS */}
            {financeSubTab === "gastos" && (
              <div>
                {/* Desglose de Gastos en Tarjetas */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                  {/* Proveedores */}
                  <div className="bg-[#141414] border border-[#2a2a2a] hover:border-zinc-700 rounded-xl p-3.5 sm:p-4 transition">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-bold uppercase text-[10px] tracking-wider text-amber-400 flex items-center gap-1">
                        <Package className="w-3 h-3" />
                        <span>Proveedores Lotes</span>
                      </span>
                      <span className="text-[11px] text-zinc-400 font-mono font-bold">
                        {selectedMonthExpenses.filter(e => e.category === "proveedor").length}
                      </span>
                    </div>
                    <div className="text-lg sm:text-xl font-black text-white mt-1.5 font-mono">
                      {formatCurrency(selectedMonthExpenses.filter(e => e.category === "proveedor").reduce((s, e) => s + e.amount, 0))}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      Compras de cuentas y perfiles
                    </div>
                  </div>

                  {/* Publicidad */}
                  <div className="bg-[#141414] border border-[#2a2a2a] hover:border-zinc-700 rounded-xl p-3.5 sm:p-4 transition">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-bold uppercase text-[10px] tracking-wider text-purple-400 flex items-center gap-1">
                        <Tag className="w-3 h-3" />
                        <span>Publicidad &amp; Ads</span>
                      </span>
                      <span className="text-[11px] text-zinc-400 font-mono font-bold">
                        {selectedMonthExpenses.filter(e => e.category === "publicidad").length}
                      </span>
                    </div>
                    <div className="text-lg sm:text-xl font-black text-white mt-1.5 font-mono">
                      {formatCurrency(selectedMonthExpenses.filter(e => e.category === "publicidad").reduce((s, e) => s + e.amount, 0))}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      Campañas en redes y grupos
                    </div>
                  </div>

                  {/* Servicios & Infraestructura */}
                  <div className="bg-[#141414] border border-[#2a2a2a] hover:border-zinc-700 rounded-xl p-3.5 sm:p-4 transition">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-bold uppercase text-[10px] tracking-wider text-blue-400 flex items-center gap-1">
                        <Zap className="w-3 h-3" />
                        <span>Servicios &amp; Hosting</span>
                      </span>
                      <span className="text-[11px] text-zinc-400 font-mono font-bold">
                        {selectedMonthExpenses.filter(e => e.category === "servicios").length}
                      </span>
                    </div>
                    <div className="text-lg sm:text-xl font-black text-white mt-1.5 font-mono">
                      {formatCurrency(selectedMonthExpenses.filter(e => e.category === "servicios").reduce((s, e) => s + e.amount, 0))}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      Proxies, VPS y herramientas
                    </div>
                  </div>

                  {/* Total Gastos Operativos */}
                  <div className="bg-[#141414] border border-rose-500/40 rounded-xl p-3.5 sm:p-4 shadow-md shadow-rose-950/20">
                    <div className="flex items-center justify-between text-xs text-rose-300">
                      <span className="font-black uppercase text-[10px] tracking-wider flex items-center gap-1">
                        <Wallet className="w-3 h-3" />
                        <span>Total Operativos</span>
                      </span>
                      <span className="text-[10px] font-mono bg-rose-950 px-1.5 py-0.5 rounded border border-rose-500/40 font-bold">
                        {selectedMonthExpenses.length} reg
                      </span>
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-rose-400 mt-1.5 font-mono">
                      -{formatCurrency(selectedMonthExpenses.reduce((s, e) => s + e.amount, 0))}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5 font-medium truncate">
                      Comisiones/Op/Otros:{" "}
                      {formatCurrency(
                        selectedMonthExpenses
                          .filter((e) => e.category === "comision" || e.category === "operativo" || e.category === "otro")
                          .reduce((s, e) => s + e.amount, 0)
                      )}
                    </div>
                  </div>
                </div>

                {/* Filtros de Gastos */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={expenseFilterCategory}
                      onChange={(e) => setExpenseFilterCategory(e.target.value)}
                      className="bg-[#141414] border border-[#2a2a2a] text-xs text-zinc-300 rounded-xl px-3 py-1.5 focus:outline-none focus:border-rose-500"
                    >
                      <option value="all">Todas las Categorías ({selectedMonthExpenses.length})</option>
                      <option value="proveedor">Proveedor de Cuentas</option>
                      <option value="publicidad">Publicidad & Marketing</option>
                      <option value="servicios">Servicios / Hosting</option>
                      <option value="comision">Comisiones a Vendedores</option>
                      <option value="operativo">Operativo / Oficina</option>
                      <option value="otro">Otro Gasto</option>
                    </select>

                    <select
                      value={expenseFilterPayment}
                      onChange={(e) => setExpenseFilterPayment(e.target.value)}
                      className="bg-[#141414] border border-[#2a2a2a] text-xs text-zinc-300 rounded-xl px-3 py-1.5 focus:outline-none focus:border-rose-500"
                    >
                      <option value="all">Todos los Métodos de Pago</option>
                      <option value="efectivo">Efectivo</option>
                      <option value="nequi">Nequi</option>
                      <option value="daviplata">Daviplata</option>
                      <option value="transferencia">Transferencia Bancaria</option>
                      <option value="binance">Binance / USDT</option>
                      <option value="otro">Otro</option>
                    </select>

                    {(expenseFilterCategory !== "all" || expenseFilterPayment !== "all" || expenseSearchQuery.trim() !== "") && (
                      <button
                        type="button"
                        onClick={() => {
                          setExpenseFilterCategory("all");
                          setExpenseFilterPayment("all");
                          setExpenseSearchQuery("");
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-200 text-xs font-semibold flex items-center gap-1 transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Limpiar</span>
                      </button>
                    )}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      aria-label="Buscar gastos"
                      placeholder="Buscar por concepto o proveedor..."
                      value={expenseSearchQuery}
                      onChange={(e) => setExpenseSearchQuery(e.target.value)}
                      className="w-full bg-[#141414] border border-[#2a2a2a] rounded-xl pl-9 pr-8 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500"
                    />
                    {expenseSearchQuery && (
                      <button
                        type="button"
                        aria-label="Limpiar búsqueda de gastos"
                        onClick={() => setExpenseSearchQuery("")}
                        className="absolute right-2.5 top-2 text-zinc-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* TABLA SHEET DE GASTOS */}
                <div className="overflow-x-auto rounded-xl border border-[#2a2a2a] bg-[#141414]">
                  <table className="w-full text-left text-xs text-zinc-300">
                    <thead className="bg-[#1c1c1c] text-zinc-400 uppercase font-bold text-[11px] tracking-wider border-b border-[#2a2a2a]">
                      <tr>
                        <th className="py-3 px-3.5">Fecha</th>
                        <th className="py-3 px-3.5">Concepto / Descripción</th>
                        <th className="py-3 px-3.5">Categoría</th>
                        <th className="py-3 px-3.5">Proveedor / Destino</th>
                        <th className="py-3 px-3.5 text-center">Método Pago</th>
                        <th className="py-3 px-3.5 text-right">Monto ($)</th>
                        <th className="py-3 px-3.5">Notas</th>
                        <th className="py-3 px-3.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]">
                      {filteredExpenses.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-8 text-zinc-500">
                            No hay gastos registrados con los filtros actuales.
                          </td>
                        </tr>
                      ) : (
                        filteredExpenses.map((expense) => {
                          const catStyles: Record<string, { bg: string; text: string; border: string; label: string }> = {
                            proveedor: { bg: "bg-amber-950/60", text: "text-amber-300", border: "border-amber-500/30", label: "Proveedor" },
                            publicidad: { bg: "bg-purple-950/60", text: "text-purple-300", border: "border-purple-500/30", label: "Publicidad" },
                            servicios: { bg: "bg-blue-950/60", text: "text-blue-300", border: "border-blue-500/30", label: "Servicios" },
                            comision: { bg: "bg-emerald-950/60", text: "text-emerald-300", border: "border-emerald-500/30", label: "Comisión" },
                            operativo: { bg: "bg-zinc-800", text: "text-zinc-300", border: "border-zinc-700", label: "Operativo" },
                            otro: { bg: "bg-zinc-900", text: "text-zinc-400", border: "border-zinc-800", label: "Otro" }
                          };
                          const badge = catStyles[expense.category] || catStyles.otro;

                          return (
                            <tr key={expense.id} className="hover:bg-zinc-800/40 transition-colors">
                              <td className="py-3 px-3.5 whitespace-nowrap text-zinc-400 font-mono text-[11px]">
                                {expense.date.split("T")[0]}
                              </td>
                              <td className="py-3 px-3.5 font-semibold text-white">
                                {expense.title}
                              </td>
                              <td className="py-3 px-3.5 whitespace-nowrap">
                                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.bg} ${badge.text} ${badge.border}`}>
                                  {badge.label}
                                </span>
                              </td>
                              <td className="py-3 px-3.5 text-zinc-300">
                                {expense.supplier || <span className="text-zinc-500 italic">No especificado</span>}
                              </td>
                              <td className="py-3 px-3.5 text-center whitespace-nowrap">
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-[#222222] border border-[#333333] text-zinc-300 uppercase">
                                  {expense.paymentMethod}
                                </span>
                              </td>
                              <td className="py-3 px-3.5 text-right font-mono font-bold text-rose-400">
                                -${Number(expense.amount).toFixed(2)}
                              </td>
                              <td className="py-3 px-3.5 text-zinc-400 text-[11px] max-w-[200px] truncate">
                                {expense.notes || <span className="text-zinc-600">-</span>}
                              </td>
                              <td className="py-3 px-3.5 text-right whitespace-nowrap space-x-1">
                                <button
                                  onClick={() => handleOpenEditExpense(expense)}
                                  className="p-1 text-zinc-400 hover:text-white transition rounded"
                                  title="Editar gasto"
                                >
                                  <Edit className="w-3.5 h-3.5 inline" />
                                </button>
                                <button
                                  onClick={() => handleDeleteExpense(expense.id)}
                                  className="p-1 text-zinc-500 hover:text-rose-500 transition rounded"
                                  title="Eliminar gasto"
                                >
                                  <Trash2 className="w-3.5 h-3.5 inline" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* VISTA 3: GRÁFICA & BALANCE FINANCIERO (MENSUAL / ANUAL) */}
            {financeSubTab === "grafica" && (
              <div>
                {/* Selector de Periodo y Resumen del Periodo Seleccionado */}
                <div className="bg-[#141414] border border-[#2a2a2a] rounded-xl p-4 sm:p-5 mb-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#222222]">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#E50914]/20 text-[#E50914] flex items-center justify-center border border-[#E50914]/40">
                        <BarChart3 className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-bold text-white text-sm">
                          {chartPeriod === "anual"
                            ? `Balance Financiero Anual (${chartYear})`
                            : `Balance Mensual: ${(chartData as any).monthName} ${chartYear}`}
                        </h3>
                        <p className="text-[11px] text-zinc-400">
                          {chartPeriod === "anual"
                            ? "Comparativa mes a mes de ingresos, costos y gastos acumulados en el año"
                            : "Desglose por semanas dentro del mes seleccionado"}
                        </p>
                      </div>
                    </div>

                    {/* Navegador de Fecha */}
                    <div className="flex items-center gap-2">
                      {chartPeriod === "mensual" && (
                        <select
                          value={chartMonth}
                          onChange={(e) => setChartMonth(Number(e.target.value))}
                          className="bg-[#1c1c1c] border border-[#333333] text-xs text-white rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#E50914]"
                        >
                          <option value={0}>Enero</option>
                          <option value={1}>Febrero</option>
                          <option value={2}>Marzo</option>
                          <option value={3}>Abril</option>
                          <option value={4}>Mayo</option>
                          <option value={5}>Junio</option>
                          <option value={6}>Julio</option>
                          <option value={7}>Agosto</option>
                          <option value={8}>Septiembre</option>
                          <option value={9}>Octubre</option>
                          <option value={10}>Noviembre</option>
                          <option value={11}>Diciembre</option>
                        </select>
                      )}

                      <div className="inline-flex items-center bg-[#1c1c1c] border border-[#333333] rounded-xl p-0.5">
                        <button
                          onClick={() => setChartYear(y => y - 1)}
                          className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition"
                          title="Año anterior"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="font-mono font-bold text-xs px-2 text-white">{chartYear}</span>
                        <button
                          onClick={() => setChartYear(y => y + 1)}
                          className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition"
                          title="Año siguiente"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Resumen numérico del periodo seleccionado */}
                  <div className="grid grid-cols-3 gap-3 sm:gap-4 pt-4">
                    <div className="p-3 rounded-lg bg-[#181818] border border-[#2a2a2a]">
                      <div className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">
                        Ingresos Periodo
                      </div>
                      <div className="text-base sm:text-lg font-black text-white font-mono mt-1">
                        {formatCurrency(chartData.totalIncome)}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-[#181818] border border-[#2a2a2a]">
                      <div className="text-[10px] uppercase font-bold text-rose-400 tracking-wider">
                        Gastos Periodo (Cuentas + Op)
                      </div>
                      <div className="text-base sm:text-lg font-black text-rose-400 font-mono mt-1">
                        -{formatCurrency(chartData.totalExpense)}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-[#181818] border border-emerald-500/30">
                      <div className="text-[10px] uppercase font-bold text-zinc-300 tracking-wider flex items-center justify-between">
                        <span>Balance Neto</span>
                        <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono ${chartData.totalProfit >= 0 ? "bg-emerald-950 text-emerald-300 border border-emerald-500/30" : "bg-rose-950 text-rose-300 border border-rose-500/30"
                          }`}>
                          {chartData.totalIncome > 0 ? `${((chartData.totalProfit / chartData.totalIncome) * 100).toFixed(1)}%` : "0%"}
                        </span>
                      </div>
                      <div className={`text-base sm:text-lg font-black font-mono mt-1 ${chartData.totalProfit >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}>
                        {chartData.totalProfit >= 0 ? "+" : ""}{formatCurrency(chartData.totalProfit)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* GRÁFICA VISUAL INTERACTIVA (BARRAS) */}
                <div className="bg-[#141414] border border-[#2a2a2a] rounded-xl p-4 sm:p-6 mb-6">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold text-zinc-300">
                      Comparativa de Barras: Ingresos (Verde) vs Gastos Totales (Rojo)
                    </span>
                    <div className="flex items-center gap-4 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-emerald-500" />
                        <span className="text-zinc-300 font-medium">Ingresos</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-rose-500" />
                        <span className="text-zinc-300 font-medium">Gastos Totales</span>
                      </div>
                    </div>
                  </div>

                  {/* Lienzo de Barras */}
                  <div className="h-64 sm:h-72 w-full pt-6 pb-2 px-2 flex items-end justify-between gap-1.5 sm:gap-3 border-b border-[#2e2e2e]">
                    {chartData.items.map((item, idx) => {
                      const incomeHeight = chartData.maxVal > 0 && item.income > 0 ? Math.max(4, Math.round((item.income / chartData.maxVal) * 100)) : 0;
                      const expenseHeight = chartData.maxVal > 0 && item.totalExpense > 0 ? Math.max(4, Math.round((item.totalExpense / chartData.maxVal) * 100)) : 0;
                      const isHovered = chartHoveredIndex === idx || activeChartBarIndex === idx;
                      const tooltipPosClass =
                        idx === 0
                          ? "left-0"
                          : idx >= chartData.items.length - 1
                            ? "right-0"
                            : "left-1/2 -translate-x-1/2";

                      return (
                        <div
                          key={idx}
                          onMouseEnter={() => setChartHoveredIndex(idx)}
                          onMouseLeave={() => setChartHoveredIndex(null)}
                          onClick={() => setActiveChartBarIndex((prev) => (prev === idx ? null : idx))}
                          className="flex-1 flex flex-col items-center h-full justify-end group relative cursor-pointer"
                        >
                          {/* Tooltip flotante al pasar el cursor o tocar en móvil */}
                          {isHovered && (
                            <div className={`absolute bottom-[105%] ${tooltipPosClass} z-30 mb-2 w-48 p-2.5 rounded-xl bg-[#1f1f1f] border border-[#3a3a3a] shadow-2xl text-[11px] pointer-events-none animate-in fade-in zoom-in-95`}>
                              <div className="font-bold text-white border-b border-[#2e2e2e] pb-1 mb-1.5">
                                {item.fullName}
                              </div>
                              <div className="space-y-1">
                                <div className="flex justify-between text-emerald-400">
                                  <span>Ingresos:</span>
                                  <span className="font-mono font-bold">+{formatCurrency(item.income)}</span>
                                </div>
                                <div className="flex justify-between text-amber-400 text-[10px]">
                                  <span>Costo Cuentas:</span>
                                  <span className="font-mono">-{formatCurrency(item.accountCost)}</span>
                                </div>
                                <div className="flex justify-between text-rose-400 text-[10px]">
                                  <span>Gastos Op:</span>
                                  <span className="font-mono">-{formatCurrency(item.opExpense)}</span>
                                </div>
                                <div className="flex justify-between text-rose-300 pt-1 border-t border-[#2e2e2e] font-semibold">
                                  <span>Total Gastos:</span>
                                  <span className="font-mono">-{formatCurrency(item.totalExpense)}</span>
                                </div>
                                <div className="flex justify-between text-white font-bold pt-1 border-t border-[#2e2e2e]">
                                  <span>Neto:</span>
                                  <span className={`font-mono ${item.profit >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                    {item.profit >= 0 ? "+" : ""}{formatCurrency(item.profit)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Las dos barras paralelas (Ingreso vs Gasto) */}
                          <div className="w-full flex items-end justify-center gap-1 h-full pb-1">
                            {/* Barra Ingreso */}
                            <div
                              style={{ height: item.income > 0 ? `${incomeHeight}%` : "2px" }}
                              className={`w-1/2 max-w-[20px] rounded-t transition-all duration-300 ${item.income > 0
                                ? "bg-gradient-to-t from-emerald-700 to-emerald-400 group-hover:to-emerald-300 shadow-sm shadow-emerald-950/40"
                                : "bg-zinc-800/80"
                                }`}
                            />

                            {/* Barra Gasto */}
                            <div
                              style={{ height: item.totalExpense > 0 ? `${expenseHeight}%` : "2px" }}
                              className={`w-1/2 max-w-[20px] rounded-t transition-all duration-300 ${item.totalExpense > 0
                                ? "bg-gradient-to-t from-rose-700 to-rose-400 group-hover:to-rose-300 shadow-sm shadow-rose-950/40"
                                : "bg-zinc-800/80"
                                }`}
                            />
                          </div>

                          {/* Etiqueta del Eje X */}
                          <span className={`text-[10px] font-mono mt-1.5 transition ${isHovered ? "text-white font-bold" : "text-zinc-500"
                            }`}>
                            {item.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-zinc-400 mt-2 px-1 font-mono">
                    <span>Mín: $0</span>
                    <span className="text-center">Toca o pasa el cursor sobre las barras para ver el desglose</span>
                    <span>Máx: {formatCurrency(chartData.maxVal)}</span>
                  </div>
                </div>

                {/* TABLA COMPARATIVA DE DESGLOSE FINANCIERO */}
                <div className="overflow-x-auto rounded-xl border border-[#2a2a2a] bg-[#141414]">
                  <table className="w-full text-left text-xs text-zinc-300">
                    <thead className="bg-[#1c1c1c] text-zinc-400 uppercase font-bold text-[11px] tracking-wider border-b border-[#2a2a2a]">
                      <tr>
                        <th className="py-3 px-3.5">Periodo</th>
                        <th className="py-3 px-3.5 text-center">Ventas / Gastos</th>
                        <th className="py-3 px-3.5 text-right text-emerald-400">Ingresos (+)</th>
                        <th className="py-3 px-3.5 text-right text-amber-400">Costo Cuentas (-)</th>
                        <th className="py-3 px-3.5 text-right text-rose-400">Gastos Op. (-)</th>
                        <th className="py-3 px-3.5 text-right text-rose-300 font-bold">Total Gastos (-)</th>
                        <th className="py-3 px-3.5 text-right font-black">Ganancia Neta</th>
                        <th className="py-3 px-3.5 text-right">Margen</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]">
                      {chartData.items.map((row, idx) => {
                        const rowMargin = row.income > 0 ? ((row.profit / row.income) * 100).toFixed(1) : "0";
                        return (
                          <tr key={idx} className="hover:bg-zinc-800/40 transition-colors">
                            <td className="py-3 px-3.5 font-bold text-white whitespace-nowrap">
                              {row.fullName}
                            </td>
                            <td className="py-3 px-3.5 text-center font-mono text-zinc-400 whitespace-nowrap text-[11px]">
                              {row.salesCount} ventas / {row.expensesCount} gastos
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono font-bold text-emerald-400 whitespace-nowrap">
                              +{formatCurrency(row.income)}
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono text-amber-400 whitespace-nowrap text-[11px]">
                              -{formatCurrency(row.accountCost)}
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono text-rose-400 whitespace-nowrap text-[11px]">
                              -{formatCurrency(row.opExpense)}
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono font-semibold text-rose-300 whitespace-nowrap">
                              -{formatCurrency(row.totalExpense)}
                            </td>
                            <td className={`py-3 px-3.5 text-right font-mono font-black whitespace-nowrap ${row.profit >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}>
                              {row.profit >= 0 ? "+" : ""}{formatCurrency(row.profit)}
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono font-semibold text-zinc-400 whitespace-nowrap text-[11px]">
                              {rowMargin}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )}

        {/* SECCIÓN CATÁLOGO DE SERVICIOS (Ocultada por solicitud) */}
        {false && (
          <section id="catalogo" className="bg-[#181818] border border-[#2a2a2a] rounded-2xl p-3.5 sm:p-6 mb-8 shadow-2xl max-w-full overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-[#282828]">
              <div>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <div className="w-1.5 h-6 bg-[#E50914] rounded-full shadow-sm shadow-red-600/50" />
                  <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                    <Layers className="w-5 h-5 text-[#E50914]" />
                    <span>Catálogo Oficial de Servicios & Plataformas</span>
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-sm bg-black/60 text-[#ff6666] border border-[#E50914]/30">
                      {catalogPlatforms.length} servicios
                    </span>
                  </h2>
                </div>
                <p className="text-xs text-zinc-400">
                  Configura nombres, precios de venta (detal/mayor), costos base, cupos y beneficios visibles en la tienda pública
                </p>
              </div>
              <button
                onClick={handleOpenCreatePlatform}
                className="px-4 py-2.5 bg-[#E50914] hover:bg-[#f40612] text-white text-xs font-black rounded-xl flex items-center gap-2 shadow-lg shadow-red-950/60 transition-transform active:scale-95 w-fit"
              >
                <Plus className="w-4 h-4" />
                <span>+ Crear Plataforma</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {catalogPlatforms.map((plat) => (
                <div
                  key={plat.id}
                  className="p-5 rounded-2xl bg-[#141414] border border-[#2a2a2a] hover:border-[#E50914]/60 hover:scale-[1.02] flex flex-col justify-between transition-all duration-300 shadow-xl group relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-28 h-28 bg-gradient-to-bl from-white/5 to-transparent rounded-full pointer-events-none" />
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="inline-block px-2.5 py-1 rounded text-xs font-black uppercase tracking-wider bg-[#222222] border border-[#333333] text-white">
                            {plat.name}
                          </span>
                          {plat.badge && (
                            <span className="px-2 py-0.5 rounded-sm text-[9px] font-black uppercase tracking-widest bg-[#E50914] text-white shadow-sm">
                              {plat.badge}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-400 font-medium">{plat.category || "Servicio Streaming Premium"}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-black text-emerald-400 font-mono tracking-tight">
                          ${Number(plat.retailPrice || plat.price || plat.defaultIncome || 3.5).toFixed(2)}
                        </div>
                        <div className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Detal / PVP</div>
                        {plat.wholesalePrice && (
                          <div className="text-[11px] font-black text-[#ff6666] font-mono mt-0.5">
                            ${Number(plat.wholesalePrice).toFixed(2)} <span className="text-[9px] text-zinc-500 font-normal">Mayor</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 py-2.5 px-3 rounded-xl bg-[#1c1c1c] border border-[#282828] text-center text-xs">
                      <div>
                        <div className="text-zinc-500 text-[10px] font-bold uppercase">Perfiles</div>
                        <div className="font-black text-white mt-0.5">{plat.defaultProfiles}</div>
                      </div>
                      <div>
                        <div className="text-zinc-500 text-[10px] font-bold uppercase">Costo Base</div>
                        <div className="font-black text-red-400 mt-0.5">${Number(plat.defaultCost ?? 0).toFixed(2)}</div>
                      </div>
                      <div>
                        <div className="text-zinc-500 text-[10px] font-bold uppercase">Margen Est.</div>
                        <div className="font-black text-emerald-400 mt-0.5">
                          ${(Number(plat.defaultIncome || 14) - Number(plat.defaultCost ?? 0)).toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#262626] flex items-center justify-between text-xs">
                    <span className="text-[11px] text-zinc-500 font-mono">
                      {accounts.filter(a => a.platform.toLowerCase().includes(plat.name.toLowerCase())).length} cuentas en stock
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleOpenEditPlatform(plat)}
                        className="px-2.5 py-1 text-xs text-zinc-300 hover:text-white bg-white/10 hover:bg-white/20 border border-white/10 rounded-lg flex items-center gap-1 transition"
                        title="Editar características y precios de la plataforma"
                      >
                        <Edit className="w-3 h-3" />
                        <span>Editar</span>
                      </button>
                      <button
                        onClick={() => handleDeletePlatform(plat.id, plat.name)}
                        className="px-2.5 py-1 text-xs text-red-400 hover:text-white bg-red-950/40 hover:bg-red-900/60 border border-red-500/30 rounded-lg flex items-center gap-1 transition"
                        title="Eliminar del catálogo"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TABLA DE GESTIÓN DE CUENTAS INVENTARIO */}
        {(activeTab === "cuentas" || activeTab === "resumen" || activeTab === "todo") && (
          <section id="cuentas" className="bg-[#0D0D10] border border-white/[0.09] rounded-3xl p-4 sm:p-6 lg:p-7 mb-8 shadow-2xl max-w-full overflow-hidden shp-animate-in">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-4 border-b border-white/[0.08]">
              <div>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <div className="w-1.5 h-6 bg-[#E50914] rounded-full shadow-sm shadow-red-600/50" />
                  <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                    <Tv className="w-5 h-5 text-[#E50914]" />
                    <span>Inventario de Cuentas en Stock</span>
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-sm bg-black/60 text-zinc-300 border border-zinc-700">
                      {filteredAccounts.length} de {accounts.length}
                    </span>
                  </h2>
                </div>
                <p className="text-xs text-zinc-400">Control de correos, credenciales, cupos de pantalla y vendedor o comprador asignado</p>
              </div>

              {/* Acciones Rápidas: Importar Excel, Exportar Stock, Plantilla, Nueva Cuenta */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setExcelPreviewData([]);
                    setExcelFile(null);
                    setImportSuccessMessage(null);
                    setIsExcelModalOpen(true);
                  }}
                  className="px-3.5 py-2 bg-[#E50914] hover:bg-[#f40612] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-md shadow-red-950/60 transition active:scale-95"
                  title="Importar cuentas masivamente desde Excel o CSV"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importar Excel</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportAccountsExcel}
                  className="px-3.5 py-2 bg-white/[0.08] hover:bg-white/[0.15] text-zinc-200 border border-white/10 text-xs font-bold rounded-xl flex items-center gap-1.5 transition active:scale-95"
                  title="Exportar a Excel todas las cuentas visibles en el filtro actual"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Exportar Stock</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3.5 py-2 bg-[#222222] hover:bg-zinc-700 text-zinc-200 border border-[#333333] text-xs font-bold rounded-xl flex items-center gap-1.5 transition active:scale-95 shadow-sm"
                  title="Descargar archivo Excel vacío con las columnas oficiales para importar"
                >
                  <Download className="w-3.5 h-3.5 text-[#E50914]" />
                  <span>Plantilla</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 border border-white/10 transition active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nueva Cuenta</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
              <div className="flex flex-wrap items-center gap-2 w-full">
                <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    aria-label="Buscar cuentas en inventario"
                    placeholder="Buscar correo, cliente, revendedor o nota..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-[#141414] border border-[#2a2a2a] rounded-xl pl-9 pr-8 py-1.5 text-xs text-white placeholder-zinc-400 focus:outline-none focus:border-[#E50914]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Limpiar búsqueda de inventario"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-2 text-zinc-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Filtro por Plataforma */}
                <select
                  aria-label="Filtrar inventario por plataforma"
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value)}
                  className="bg-[#141414] border border-[#2a2a2a] text-xs text-zinc-200 rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#E50914]"
                >
                  <option value="all">Todas las Plataformas</option>
                  {catalogPlatforms.map((p) => (
                    <option key={p.id || p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>

                {/* Filtro por Estado */}
                <select
                  aria-label="Filtrar inventario por estado"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-[#141414] border border-[#2a2a2a] text-xs text-zinc-200 rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#E50914]"
                >
                  <option value="all">Todos los Estados</option>
                  <option value="available">En Stock (Con cupos libres)</option>
                  <option value="partial">Parciales (Perfiles libres)</option>
                  <option value="assigned">Ocupadas / Asignadas</option>
                  <option value="expiring">Por Vencer (≤ 7d) / Vencidas</option>
                  <option value="expired">Solo Ya Vencidas</option>
                  <option value="verified">Funciona (Verificada)</option>
                  <option value="payment_failed">Caída por pago / Revisar</option>
                  <option value="failed">Caída o falla</option>
                </select>

                {/* Ordenamiento */}
                <select
                  aria-label="Ordenar cuentas del inventario"
                  value={accountSortBy}
                  onChange={(e) => setAccountSortBy(e.target.value as any)}
                  className="bg-[#141414] border border-[#2a2a2a] text-xs text-zinc-200 rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#E50914]"
                >
                  <option value="expiration">Orden: Próximas a vencer</option>
                  <option value="free_slots">Orden: Más perfiles libres</option>
                  <option value="recent">Orden: Más recientes</option>
                  <option value="email">Orden: Correo A–Z</option>
                </select>

                {(searchQuery !== "" || platformFilter !== "all" || statusFilter !== "all" || accountSortBy !== "expiration") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setPlatformFilter("all");
                      setStatusFilter("all");
                      setAccountSortBy("expiration");
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-200 text-xs font-semibold flex items-center gap-1 transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Limpiar</span>
                  </button>
                )}
              </div>
            </div>

            {/* Leyenda rápida de botones e indicadores */}
            <div className="mb-3 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  <strong className="text-zinc-200">Verificada:</strong> Clic en el badge para alternar Funciona → Pago → Falla
                </span>
                <span>
                  <strong className="text-zinc-200">Perfiles:</strong>{" "}
                  <span className="text-emerald-300 font-mono">Verde = libre</span> ·{" "}
                  <span className="text-zinc-400 font-mono">Gris = vendido/asignado</span>
                </span>
              </div>
              <span className="text-zinc-400">
                <strong className="text-white">Asignar Cuenta</strong> = cuenta entera ·{" "}
                <strong className="text-indigo-300">Asignar Perfil</strong> = uno o varios cupos
              </span>
            </div>

            {/* Barra de acciones masivas al seleccionar checkboxes */}
            {selectedAccountIds.length > 0 && (
              <div className="mb-3 p-3 rounded-xl bg-emerald-950/35 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-bold text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>{selectedAccountIds.length} cuenta{selectedAccountIds.length === 1 ? "" : "s"} seleccionada{selectedAccountIds.length === 1 ? "" : "s"}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleBulkUpdateVerification("verified")}
                    className="px-2.5 py-1 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 text-emerald-200 border border-emerald-500/30 font-semibold transition"
                  >
                    Marcar Funciona
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkUpdateVerification("payment_failed")}
                    className="px-2.5 py-1 rounded-lg bg-amber-950/70 hover:bg-amber-900 text-amber-200 border border-amber-500/30 font-semibold transition"
                  >
                    Pago / Revisar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkUpdateVerification("failed")}
                    className="px-2.5 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-200 border border-rose-500/30 font-semibold transition"
                  >
                    Marcar Falla
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkRenewOneMonth}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 font-semibold transition"
                  >
                    Renovar +1 Mes
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkDeleteAccounts}
                    className="px-2.5 py-1 rounded-lg bg-red-950/70 hover:bg-red-900 text-red-200 border border-red-500/40 font-semibold transition"
                  >
                    Eliminar ({selectedAccountIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAccountIds([])}
                    className="px-2 py-1 rounded-lg text-zinc-400 hover:text-white transition"
                  >
                    Deseleccionar
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-[#2a2a2a] bg-[#141414]">
              <table className="w-full text-left text-xs text-zinc-300">
                <thead className="bg-[#1c1c1c] text-zinc-400 uppercase font-bold text-[11px] tracking-wider border-b border-[#2a2a2a]">
                  <tr>
                    <th className="py-3 px-3 w-8 text-center">
                      <input
                        type="checkbox"
                        aria-label="Seleccionar todas las cuentas visibles"
                        checked={filteredAccounts.length > 0 && filteredAccounts.every((a) => selectedAccountIds.includes(a.id))}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedAccountIds(filteredAccounts.map((a) => a.id));
                          } else {
                            setSelectedAccountIds([]);
                          }
                        }}
                        className="rounded border-zinc-600 bg-zinc-900 accent-[#E50914] cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-3.5">Plataforma &amp; País</th>
                    <th className="py-3 px-3.5">Correo &amp; Contraseña</th>
                    <th className="py-3 px-3.5 text-center whitespace-nowrap min-w-[130px]">Verificada</th>
                    <th className="py-3 px-3.5">Vendido a / Revendedor</th>
                    <th className="py-3 px-3.5 text-center">Perfiles / Cupos</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">Vencimiento</th>
                    <th className="py-3 px-3.5 text-center whitespace-nowrap min-w-[120px]">Estado</th>
                    <th className="py-3 px-3.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222]">
                  {filteredAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-8">
                        {accounts.length === 0 ? (
                          <div className="text-zinc-500 text-xs">
                            Aún no hay cuentas registradas en el inventario. Agrega una nueva o importa desde Excel.
                          </div>
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-2">
                            <span className="text-zinc-400 text-xs">
                              Hay {accounts.length} cuenta{accounts.length === 1 ? "" : "s"} en total, pero ninguna coincide con los filtros actuales.
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery("");
                                setPlatformFilter("all");
                                setStatusFilter("all");
                                setAccountSortBy("expiration");
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-[#E50914] hover:bg-[#b80710] text-white text-xs font-bold transition shadow-md shadow-red-950/40"
                            >
                              Restablecer Filtros y Ver Todas ({accounts.length})
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredAccounts.map((acc) => {
                      const screenStats = getAccountScreenStats(acc);
                      const isRowSelected = selectedAccountIds.includes(acc.id);
                      return (
                        <tr key={acc.id} className={`transition-colors ${isRowSelected ? "bg-[#E50914]/[0.07]" : "hover:bg-zinc-800/40"}`}>
                          <td className="py-3.5 px-3 text-center align-top">
                            <input
                              type="checkbox"
                              aria-label={`Seleccionar ${acc.email}`}
                              checked={isRowSelected}
                              onChange={() => handleToggleSelectAccount(acc.id)}
                              className="rounded border-zinc-600 bg-zinc-900 accent-[#E50914] cursor-pointer mt-1"
                            />
                          </td>
                          <td className="py-3.5 px-3.5">
                            <div className="flex flex-col gap-1 items-start">
                              <span className="inline-block px-2.5 py-1 rounded text-[11px] font-black uppercase tracking-wider bg-[#222222] border border-[#333333] text-white">
                                {acc.platform}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400 font-mono bg-black/40 border border-zinc-800 px-1.5 py-0.5 rounded">
                                <Globe className="w-2.5 h-2.5 text-[#E50914]" />
                                <span>{acc.country || "Global"}</span>
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-3.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-medium text-white break-all">{acc.email}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(acc.email, "Correo")}
                                aria-label={`Copiar correo ${acc.email}`}
                                title="Copiar correo"
                                className="p-1 text-zinc-400 hover:text-white rounded hover:bg-white/10 shrink-0 transition"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>
                            {acc.password && (
                              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 font-mono mt-0.5">
                                <span>{showPassword[acc.id] ? acc.password : "••••••••••••"}</span>
                                <button
                                  type="button"
                                  onClick={() => togglePasswordVisibility(acc.id)}
                                  aria-label={showPassword[acc.id] ? `Ocultar contraseña de ${acc.email}` : `Mostrar contraseña de ${acc.email}`}
                                  className="text-zinc-400 hover:text-white p-0.5"
                                  title={showPassword[acc.id] ? "Ocultar Contraseña" : "Mostrar Contraseña"}
                                >
                                  {showPassword[acc.id] ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(acc.password || "", "Contraseña")}
                                  aria-label={`Copiar contraseña de ${acc.email}`}
                                  title="Copiar contraseña"
                                  className="text-zinc-400 hover:text-white p-0.5"
                                >
                                  <Copy className="w-2.5 h-2.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyText(
                                      `*${acc.platform}*\nCorreo: ${acc.email}\nClave: ${acc.password}\nVence: ${formatDate(acc.expirationDate)}`,
                                      "Ficha de acceso"
                                    )
                                  }
                                  aria-label={`Copiar ficha completa de ${acc.email}`}
                                  title="Copiar ficha completa (Plataforma + Correo + Clave + Vencimiento) para enviar por WhatsApp"
                                  className="text-emerald-400 hover:text-emerald-300 font-sans text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-950/40 border border-emerald-500/25 ml-1"
                                >
                                  Copiar ficha
                                </button>
                              </div>
                            )}
                            {acc.notes && (
                              <div className="text-[10px] text-zinc-400 mt-1 truncate max-w-[260px]" title={acc.notes}>
                                Nota: {acc.notes}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {(() => {
                              const verStatus = getVerificationStatus(acc.isVerified);
                              if (verStatus === "verified") {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleVerification(acc)}
                                    className="whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-500/30 hover:border-emerald-400 hover:scale-105 shadow-sm shadow-emerald-950/40 transition cursor-pointer"
                                    title="Funciona / Verificada (Clic para cambiar a Caída por pago)"
                                  >
                                    <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/90 animate-pulse"></span>
                                    <span>Funciona</span>
                                  </button>
                                );
                              }
                              if (verStatus === "payment_failed") {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleVerification(acc)}
                                    className="whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-950/70 text-amber-300 border border-amber-500/30 hover:border-amber-400 hover:scale-105 shadow-sm shadow-amber-950/40 transition cursor-pointer"
                                    title="Caída por pago / Revisar (Clic para cambiar a Caída o falla)"
                                  >
                                    <span className="w-2 h-2 rounded-full bg-amber-400 shadow-sm shadow-amber-400/90"></span>
                                    <span>Caída por pago</span>
                                  </button>
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  onClick={() => handleToggleVerification(acc)}
                                  className="whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-950/70 text-rose-300 border border-rose-500/30 hover:border-rose-400 hover:scale-105 shadow-sm shadow-rose-950/40 transition cursor-pointer"
                                  title="Caída o falla (Clic para cambiar a Funciona)"
                                >
                                  <span className="w-2 h-2 rounded-full bg-rose-500 shadow-sm shadow-rose-500/90"></span>
                                  <span>Caída / Falla</span>
                                </button>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 px-4">
                            {screenStats.isFullSellerAccount ? (
                              <div>
                                {acc.customerName && (
                                  <span className="text-white font-semibold flex items-center gap-1.5 text-xs mb-0.5">
                                    <User className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                    <span>{acc.customerName}</span>
                                  </span>
                                )}
                                <span className="text-zinc-200 font-medium flex items-center gap-1.5 text-xs">
                                  <Briefcase className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                  <span>{screenStats.distinctSellers[0]?.sellerName || acc.seller}</span>
                                </span>
                                <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-500/30 font-semibold">
                                  Cuenta
                                </span>
                              </div>
                            ) : screenStats.occupiedCount > 0 ? (
                              <div className="space-y-1">
                                {screenStats.distinctSellers.map((ds, idx) => (
                                  <div key={`${ds.sellerId || ds.sellerName}-${idx}`} className="flex items-center gap-1.5 flex-wrap text-xs">
                                    <Briefcase className="w-3 h-3 text-indigo-400 shrink-0" />
                                    <span className="text-zinc-200 font-medium">{ds.sellerName}</span>
                                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-950/60 text-indigo-300 border border-indigo-500/30">
                                      {ds.screenNumbers.map(n => `P${n}`).join(", ")}
                                    </span>
                                  </div>
                                ))}
                                {screenStats.soldByOwnerScreens.length > 0 && (
                                  <div className="flex items-center gap-1.5 flex-wrap text-xs">
                                    <User className="w-3 h-3 text-zinc-400 shrink-0" />
                                    <span className="text-white font-semibold">
                                      {acc.customerName || "Vendida (Owner)"}
                                    </span>
                                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-600/50">
                                      {screenStats.soldByOwnerScreens.map(s => `P${s.screenNumber}`).join(", ")}
                                    </span>
                                  </div>
                                )}
                                {screenStats.availableCount > 0 && (
                                  <span className="text-[10px] text-emerald-400/90 font-medium block">
                                    {screenStats.availableCount} {screenStats.availableCount === 1 ? "perfil libre" : "perfiles libres"}
                                  </span>
                                )}
                              </div>
                            ) : acc.customerName ? (
                              <span className="text-white font-semibold flex items-center gap-1.5 text-xs">
                                <User className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                <span>{acc.customerName}</span>
                              </span>
                            ) : (
                              <span className="text-amber-400/90 font-semibold text-[11px]">
                                Sin Asignar (Stock)
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <div>
                              <span className="font-black text-white">{screenStats.occupiedCount}</span>
                              <span className="text-zinc-500 font-mono"> / {screenStats.total}</span>
                            </div>
                            <div className="flex items-center justify-center gap-1 mt-1 flex-wrap">
                              {screenStats.screens.map((slot) => {
                                const isTaken = slot.status !== "available";
                                const tooltip =
                                  slot.status === "available"
                                    ? `Perfil #${slot.screenNumber}: Disponible`
                                    : slot.status === "assigned"
                                      ? `Perfil #${slot.screenNumber}: Asignado a ${slot.sellerName || "Revendedor"}`
                                      : `Perfil #${slot.screenNumber}: Vendido (${slot.customerName || "Owner"})`;
                                return (
                                  <span
                                    key={slot.screenNumber}
                                    title={tooltip}
                                    className={`px-1 py-0.5 rounded text-[9px] font-mono font-bold border ${isTaken
                                      ? "bg-zinc-700/80 text-zinc-400 border-zinc-600/60"
                                      : "bg-emerald-950/60 text-emerald-300 border-emerald-500/40"
                                      }`}
                                  >
                                    P{slot.screenNumber}
                                  </span>
                                );
                              })}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className={`flex items-center gap-1.5 font-medium ${acc.status === "expired"
                              ? "text-red-400 font-bold"
                              : acc.status === "expiring"
                                ? "text-amber-300 font-bold"
                                : "text-zinc-300"
                              }`}>
                              <Clock className={`w-3.5 h-3.5 ${acc.status === "expired"
                                ? "text-red-400"
                                : acc.status === "expiring"
                                  ? "text-amber-400"
                                  : "text-zinc-500"
                                }`} />
                              <span>{formatDate(acc.expirationDate)}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-3.5 text-center whitespace-nowrap min-w-[120px]">
                            <div className="inline-flex flex-col items-center gap-1">
                              {screenStats.isPartial ? (
                                <span className="whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-950/70 text-indigo-300 border border-indigo-500/40 shadow-sm">
                                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
                                  <span>Parcial ({screenStats.availableCount} disp.)</span>
                                </span>
                              ) : acc.status === "assigned" || screenStats.isFull ? (
                                <span className="whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-950/70 text-emerald-400 border border-emerald-500/30 shadow-sm">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                                  <span>Vendida</span>
                                </span>
                              ) : (
                                <span className="whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-950/70 text-blue-400 border border-blue-500/30 shadow-sm">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span>
                                  <span>En Stock</span>
                                </span>
                              )}

                              {acc.status === "expiring" && (
                                <span className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/70 text-amber-300 border border-amber-500/40">
                                  <Clock className="w-2.5 h-2.5 text-amber-400" />
                                  <span>Por Vencer</span>
                                </span>
                              )}
                              {acc.status === "expired" && (
                                <span className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-950/70 text-red-400 border border-red-500/40">
                                  <AlertCircle className="w-2.5 h-2.5 text-red-400" />
                                  <span>Vencida</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-3.5 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleOpenCreateSale(acc)}
                              className="px-2.5 py-1 text-xs text-white bg-emerald-600 hover:bg-emerald-500 font-bold rounded-lg transition inline-flex items-center gap-1 shadow-md shadow-emerald-950/40"
                              title="Registrar venta de esta cuenta al detal o mayor en Finanzas"
                            >
                              <DollarSign className="w-3 h-3" />
                              <span>Vender</span>
                            </button>
                            {(screenStats.occupiedCount > 0 || acc.sellerId) ? (
                              <button
                                type="button"
                                onClick={() => handleQuickUnassign(acc)}
                                className="px-2 py-1 text-xs text-amber-300 hover:text-white bg-amber-950/40 hover:bg-amber-900/60 border border-amber-500/30 rounded-lg transition"
                                title="Liberar vendedor(es) y devolver cuenta completa a stock"
                              >
                                Quitar
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleOpenAssignModal(acc, undefined, false, "full")}
                              className="px-2.5 py-1 text-xs text-zinc-200 hover:text-white bg-white/10 hover:bg-white/20 border border-white/10 rounded-lg transition inline-flex items-center gap-1"
                              title={(screenStats.isFullSellerAccount || acc.sellerId) ? "Reasignar la Cuenta completa a un revendedor" : "Asignar la Cuenta completa a un revendedor"}
                            >
                              <Tv className="w-3 h-3 text-[#E50914]" />
                              <span>Asignar Cuenta</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenAssignModal(acc, undefined, false, "screen")}
                              className={`px-2.5 py-1 text-xs rounded-lg transition inline-flex items-center gap-1 border ${screenStats.availableCount > 0
                                ? "text-indigo-200 hover:text-white bg-indigo-950/60 hover:bg-indigo-900/70 border-indigo-500/40"
                                : "text-zinc-400 bg-zinc-800/50 border-zinc-700/50 hover:text-zinc-200"
                                }`}
                              title={
                                screenStats.availableCount > 0
                                  ? `Asignar 1 o varios perfiles (${screenStats.availableCount} de ${screenStats.total} disponibles)`
                                  : "Todos los perfiles ya están vendidos o asignados (clic para ver estado)"
                              }
                            >
                              <Monitor className="w-3 h-3" />
                              <span>Asignar Perfil ({screenStats.availableCount}/{screenStats.total})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                window.open(`/soporte-codigos?email=${encodeURIComponent(acc.email.trim())}`, "_blank");
                              }}
                              aria-label={`Extraer códigos de ${acc.email}`}
                              className="px-2 py-1 text-xs text-[#ff6666] hover:text-white bg-[#E50914]/20 hover:bg-[#E50914]/40 border border-[#E50914]/30 rounded-lg transition"
                              title="Extraer códigos de esta cuenta en Soporte Códigos"
                            >
                              <KeyRound className="w-3.5 h-3.5 inline" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(acc)}
                              aria-label={`Editar cuenta ${acc.email}`}
                              className="px-2 py-1 text-xs text-zinc-400 hover:text-white bg-[#222222] hover:bg-zinc-700 rounded-lg transition"
                              title="Editar Cuenta"
                            >
                              <Edit className="w-3.5 h-3.5 inline" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAccount(acc.id)}
                              aria-label={`Eliminar cuenta ${acc.email}`}
                              className="px-2 py-1 text-xs text-red-400 hover:text-white bg-red-950/30 hover:bg-red-900/50 border border-red-500/30 rounded-lg transition"
                              title="Eliminar Cuenta"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* SECCIÓN 2: GESTIÓN DE VENDEDORES REGISTRADOS */}
        {(activeTab === "vendedores" || activeTab === "todo") && (
          <section id="vendedores" className="bg-[#0D0D10] border border-white/[0.09] rounded-3xl p-4 sm:p-6 lg:p-7 mb-8 shadow-2xl max-w-full overflow-hidden shp-animate-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-white/[0.08]">
              <div>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <div className="w-1.5 h-6 bg-[#E50914] rounded-full shadow-sm shadow-red-600/50" />
                  <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#E50914]" />
                    <span>Revendedores y Distribuidores Autorizados</span>
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-sm bg-black/60 text-zinc-300 border border-zinc-700">
                      {sellers.length} activos
                    </span>
                  </h2>
                </div>
                <p className="text-xs text-zinc-400">
                  Usuarios que inician sesión en el portal de revendedor para consultar códigos y gestionar sus cuentas
                </p>
              </div>
              <button
                onClick={handleOpenCreateSeller}
                className="px-4 py-2.5 bg-[#E50914] hover:bg-[#f40612] text-white text-xs font-black rounded-xl flex items-center gap-2 shadow-lg shadow-red-950/60 transition-transform active:scale-95 w-fit"
              >
                <UserPlus className="w-4 h-4" />
                <span>Registrar Revendedor</span>
              </button>
            </div>

            {sellers.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[#141414] border border-dashed border-[#2f2f2f] text-center mb-6">
                <Users className="w-10 h-10 text-zinc-500 mx-auto mb-3" />
                <div className="text-sm font-bold text-white mb-1">Aún no hay revendedores registrados</div>
                <p className="text-xs text-zinc-400 max-w-md mx-auto mb-4">
                  Crea un usuario revendedor para asignarle cuentas completas o perfiles individuales y darle acceso al portal de vendedores.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreateSeller}
                  className="px-4 py-2 rounded-xl bg-[#E50914] hover:bg-[#f40612] text-white text-xs font-bold inline-flex items-center gap-2"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Crear Primer Revendedor</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 mb-6">
                {sellers.map((s) => {
                  const assignedCount = accounts.filter(a => isAccountAssignedToSeller(a, s)).length;
                  const isSelected = selectedSellerForAccounts === s.id;
                  const sellerEmailDisplay = s.email || `${s.name.toLowerCase().replace(/\s+/g, "")}@hogarpro.com`;
                  return (
                    <div
                      key={s.id}
                      className={`p-5 rounded-2xl flex flex-col justify-between transition-all duration-300 shadow-xl ${isSelected
                        ? "bg-[#1f1416] border-2 border-[#E50914] shadow-2xl shadow-red-950/70"
                        : "bg-[#141414] border border-[#2a2a2a] hover:border-[#E50914]/50"
                        }`}
                    >
                      <div>
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="font-black text-base text-white tracking-tight flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${isSelected ? "bg-[#E50914] animate-ping" : "bg-[#E50914]"}`} />
                              <span>{s.name}</span>
                            </div>
                            <div className="text-xs text-[#ff6666] font-mono mt-1 font-semibold flex items-center gap-1.5">
                              <span>{sellerEmailDisplay}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(sellerEmailDisplay, "Correo de acceso")}
                                aria-label={`Copiar correo de acceso de ${s.name}`}
                                className="text-zinc-400 hover:text-white p-0.5"
                                title="Copiar correo de acceso"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>
                            <div className="text-[11px] text-zinc-400 mt-1 flex items-center gap-1.5">
                              <Phone className="w-3 h-3 text-zinc-500 shrink-0" />
                              <span>{s.phone}</span>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-950/70 text-emerald-400 border border-emerald-500/30">
                              Activo
                            </span>
                            {isSelected && (
                              <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-[#E50914] text-white shadow-sm">
                                Abierto
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-[#262626] space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="text-zinc-400 text-xs font-medium">Asignadas:</span>
                            <span className="font-black text-white bg-[#222222] px-2.5 py-0.5 rounded-md text-xs border border-zinc-700 font-mono">
                              {assignedCount}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditSeller(s)}
                              className="px-2.5 py-1 text-xs text-zinc-300 hover:text-white bg-white/10 hover:bg-white/20 border border-white/10 rounded-lg flex items-center gap-1 transition"
                              title="Editar datos y clave del revendedor"
                            >
                              <Edit className="w-3 h-3" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSeller(s.id, s.name)}
                              className="px-2.5 py-1 text-xs text-red-400 hover:text-white bg-red-950/40 hover:bg-red-900/60 border border-red-500/30 rounded-lg flex items-center gap-1 transition"
                              title="Eliminar revendedor"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Eliminar</span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSellerForAccounts(isSelected ? null : s.id);
                            }}
                            className={`py-2 px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition ${isSelected
                              ? "bg-[#E50914] text-white shadow-lg shadow-red-950/60"
                              : "bg-[#202020] hover:bg-[#282828] text-white border border-[#333333]"
                              }`}
                          >
                            <Tv className="w-3.5 h-3.5 text-[#E50914]" />
                            <span>{isSelected ? "Ocultar Cuentas" : `Ver Cuentas (${assignedCount})`}</span>
                          </button>
                          <Link
                            href={`/dashboard/seller?sellerId=${s.id}`}
                            className="py-2 px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 bg-gradient-to-r from-red-950/60 to-black hover:bg-red-900/40 text-red-200 border border-red-500/40 transition shadow-sm"
                            title={`Simular el portal de vendedor tal como lo ve ${s.name}`}
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[#E50914]" />
                            <span>Simular Portal</span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* PANEL DETALLADO DE CUENTAS ASIGNADAS AL VENDEDOR SELECCIONADO */}
            {selectedSellerForAccounts && (() => {
              const activeSellerObj = sellers.find(s => s.id === selectedSellerForAccounts);
              if (!activeSellerObj) return null;

              const sellerAccounts = accounts.filter(a => isAccountAssignedToSeller(a, activeSellerObj));

              const filteredAccounts = sellerAccounts.filter(a =>
                a.email.toLowerCase().includes(sellerAccountSearch.toLowerCase()) ||
                a.platform.toLowerCase().includes(sellerAccountSearch.toLowerCase()) ||
                (a.country && a.country.toLowerCase().includes(sellerAccountSearch.toLowerCase()))
              );

              return (
                <div className="p-5 sm:p-6 rounded-2xl bg-[#121212] border-2 border-[#E50914]/50 shadow-2xl relative overflow-hidden animate-in fade-in duration-200">
                  <div className="absolute top-0 right-0 w-80 h-80 bg-[#E50914]/10 rounded-full blur-3xl pointer-events-none" />

                  {/* Header del Panel */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#282828] mb-5">
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <div className="w-1.5 h-6 bg-[#E50914] rounded-full shadow-sm shadow-red-600/50" />
                        <h3 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
                          <Users className="w-5 h-5 text-[#E50914]" />
                          <span>Cuentas Asignadas a:</span>
                          <span className="text-[#E50914]">{activeSellerObj.name}</span>
                          <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#E50914]/20 text-[#ff6666] border border-[#E50914]/30">
                            {sellerAccounts.length} cuentas
                          </span>
                        </h3>
                      </div>
                      <p className="text-xs text-zinc-400">
                        {activeSellerObj.email} • Tel: {activeSellerObj.phone} — Gestiona o quita las cuentas asignadas a este vendedor
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/dashboard/seller?sellerId=${activeSellerObj.id}`}
                        className="px-3.5 py-2 bg-gradient-to-r from-red-950/80 via-red-900/40 to-black hover:bg-red-900/60 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 border border-red-500/40 shadow-sm transition active:scale-95"
                        title={`Abrir el portal tal como lo ve ${activeSellerObj.name}`}
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#E50914]" />
                        <span>Ver Portal de {activeSellerObj.name}</span>
                      </Link>

                      <button
                        onClick={() => {
                          const availableAcc =
                            accounts.find(a => getAccountScreenStats(a).isEmpty) ||
                            accounts.find(a => getAccountScreenStats(a).availableCount > 0);
                          if (availableAcc) {
                            handleOpenAssignModal(availableAcc, activeSellerObj.id, true, "full");
                          } else {
                            alert("No hay cuentas libres en stock para asignar. Crea o importa una nueva cuenta primero.");
                          }
                        }}
                        className="px-3.5 py-2 bg-[#E50914] hover:bg-[#f40612] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-md shadow-red-950/60 transition active:scale-95"
                        title="Asignar una Cuenta completa a este revendedor"
                      >
                        <Tv className="w-3.5 h-3.5" />
                        <span>Asignar Cuenta</span>
                      </button>

                      <button
                        onClick={() => {
                          const availableAcc = accounts.find(a => getAccountScreenStats(a).availableCount > 0);
                          if (availableAcc) {
                            handleOpenAssignModal(availableAcc, activeSellerObj.id, true, "screen");
                          } else {
                            alert("No hay perfiles libres en stock para asignar. Crea o importa una nueva cuenta primero.");
                          }
                        }}
                        className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-md shadow-indigo-950/60 transition active:scale-95"
                        title="Asignar 1 o varios perfiles disponibles a este revendedor"
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>Asignar Perfil</span>
                      </button>

                      <button
                        onClick={() => setSelectedSellerForAccounts(null)}
                        className="px-3 py-2 bg-[#222222] hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-bold rounded-xl flex items-center gap-1 border border-[#333333] transition"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cerrar Vista</span>
                      </button>
                    </div>
                  </div>

                  {/* Buscador de cuentas asignadas */}
                  {sellerAccounts.length > 0 && (
                    <div className="mb-4">
                      <div className="relative max-w-md">
                        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3.5 top-3" />
                        <input
                          type="text"
                          placeholder="Buscar entre las cuentas de este vendedor (correo, plataforma, país)..."
                          value={sellerAccountSearch}
                          onChange={(e) => setSellerAccountSearch(e.target.value)}
                          className="w-full bg-[#181818] border border-[#2a2a2a] rounded-xl pl-9 pr-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#E50914]"
                        />
                      </div>
                    </div>
                  )}

                  {/* Listado de cuentas asignadas */}
                  {sellerAccounts.length === 0 ? (
                    <div className="p-8 rounded-xl bg-[#181818] border border-dashed border-[#333333] text-center">
                      <Tv className="w-10 h-10 text-zinc-600 mx-auto mb-2" />
                      <div className="text-sm font-bold text-white">Este vendedor no tiene ninguna cuenta asignada</div>
                      <p className="text-xs text-zinc-400 mt-1 max-w-md mx-auto">
                        Actualmente no posee cuentas de streaming en su panel. Puedes entregarle una cuenta libre desde el inventario.
                      </p>
                      <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
                        <button
                          onClick={() => {
                            const availableAcc =
                              accounts.find(a => getAccountScreenStats(a).isEmpty) ||
                              accounts.find(a => getAccountScreenStats(a).availableCount > 0);
                            if (availableAcc) {
                              handleOpenAssignModal(availableAcc, activeSellerObj.id, true, "full");
                            } else {
                              alert("No hay cuentas libres en stock. Crea o importa una nueva cuenta primero.");
                            }
                          }}
                          className="px-4 py-2 bg-[#E50914] hover:bg-[#f40612] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-md shadow-red-950/60"
                        >
                          <Tv className="w-3.5 h-3.5" />
                          <span>Asignar Cuenta</span>
                        </button>
                        <button
                          onClick={() => {
                            const availableAcc = accounts.find(a => getAccountScreenStats(a).availableCount > 0);
                            if (availableAcc) {
                              handleOpenAssignModal(availableAcc, activeSellerObj.id, true, "screen");
                            } else {
                              alert("No hay perfiles libres en stock. Crea o importa una nueva cuenta primero.");
                            }
                          }}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-md shadow-indigo-950/60"
                        >
                          <Monitor className="w-3.5 h-3.5" />
                          <span>Asignar Perfil</span>
                        </button>
                      </div>
                    </div>
                  ) : filteredAccounts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-zinc-400">
                      No se encontraron cuentas que coincidan con &quot;{sellerAccountSearch}&quot;.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {filteredAccounts.map((acc) => {
                        const isExpiring = acc.status === "expiring";
                        const expLocal = parseLocalDateOnly(acc.expirationDate);
                        const todayStart = new Date();
                        todayStart.setHours(0, 0, 0, 0);
                        const isExpired = Boolean(expLocal && expLocal < todayStart);
                        const accStats = getAccountScreenStats(acc);
                        const sellerScreens = getSellerAssignedScreens(acc, activeSellerObj);
                        const isPerScreenForSeller = !accStats.isFullSellerAccount && sellerScreens.length > 0;

                        return (
                          <div
                            key={acc.id}
                            className="p-4 rounded-xl bg-[#181818] border border-[#2c2c2c] hover:border-[#E50914]/40 flex flex-col justify-between transition shadow-lg group"
                          >
                            <div>
                              {/* Header tarjeta */}
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border truncate max-w-[170px] ${acc.platformColor}`}>
                                  {acc.platform}
                                </span>
                                {isExpired ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-950 text-red-400 border border-red-500/30">
                                    Vencida
                                  </span>
                                ) : isExpiring ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950 text-amber-300 border border-amber-500/30 animate-pulse">
                                    Por Vencer
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-500/30">
                                    Activa
                                  </span>
                                )}
                              </div>

                              <div className="mb-2 flex items-center gap-1.5 flex-wrap">
                                {isPerScreenForSeller ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-950/70 text-indigo-300 border border-indigo-500/40">
                                    <Monitor className="w-3 h-3" />
                                    <span>
                                      {sellerScreens.length === 1
                                        ? `Perfil #${sellerScreens[0].screenNumber}`
                                        : `Perfiles ${sellerScreens.map(s => `#${s.screenNumber}`).join(", ")}`}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-950/60 text-emerald-300 border border-emerald-500/30">
                                    <Tv className="w-3 h-3" />
                                    <span>Cuenta</span>
                                  </span>
                                )}
                              </div>

                              {/* Correo y Clave */}
                              <div className="font-mono text-xs text-white font-bold break-all flex items-center justify-between gap-1 mt-1">
                                <span>{acc.email}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(acc.email, "Correo")}
                                  aria-label={`Copiar correo ${acc.email}`}
                                  className="text-zinc-400 hover:text-white shrink-0 p-0.5"
                                  title="Copiar Correo"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              </div>

                              <div className="flex items-center gap-2 mt-1.5 text-xs text-zinc-400 font-mono">
                                <span>Clave:</span>
                                <span className="text-zinc-200">
                                  {showPassword[acc.id] ? acc.password : "••••••••"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setShowPassword(p => ({ ...p, [acc.id]: !p[acc.id] }))}
                                  aria-label={showPassword[acc.id] ? `Ocultar contraseña de ${acc.email}` : `Mostrar contraseña de ${acc.email}`}
                                  className="text-zinc-400 hover:text-white p-0.5"
                                  title={showPassword[acc.id] ? "Ocultar" : "Mostrar"}
                                >
                                  {showPassword[acc.id] ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(acc.password || "", "Contraseña")}
                                  aria-label={`Copiar contraseña de ${acc.email}`}
                                  className="text-zinc-400 hover:text-white p-0.5"
                                  title="Copiar Contraseña"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              </div>

                              {/* Datos extra */}
                              <div className="mt-2.5 pt-2 border-t border-[#262626] grid grid-cols-2 gap-2 text-[11px]">
                                <div>
                                  <span className="text-zinc-400 block">Vencimiento:</span>
                                  <span className="text-zinc-200 font-bold font-mono">{formatDate(acc.expirationDate)}</span>
                                </div>
                                <div>
                                  <span className="text-zinc-400 block">Perfiles:</span>
                                  <span className="text-zinc-200 font-mono">{accStats.occupiedCount}/{accStats.total}</span>
                                </div>
                              </div>
                            </div>

                            {/* Acciones */}
                            <div className="mt-3 pt-3 border-t border-[#262626] flex items-center justify-between gap-1.5 flex-wrap">
                              <div className="flex items-center gap-1 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    window.open(`/soporte-codigos?email=${encodeURIComponent(acc.email.trim())}`, "_blank");
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-bold text-white bg-[#E50914] hover:bg-[#f40612] rounded-lg flex items-center gap-1 shadow-sm transition"
                                  title="Abrir extractor de códigos para esta cuenta"
                                >
                                  <Zap className="w-3 h-3" />
                                  <span>Código</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleOpenCreateSale(acc)}
                                  className="px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg flex items-center gap-1 shadow-sm transition"
                                  title="Registrar venta de esta cuenta"
                                >
                                  <DollarSign className="w-3 h-3" />
                                  <span>Vender</span>
                                </button>

                                {buildWhatsAppUrl(
                                  activeSellerObj.phone,
                                  `Hola ${activeSellerObj.name}, aquí tienes los datos de tu acceso:\n*${acc.platform}*\nCorreo: ${acc.email}\nClave: ${acc.password}\n${isPerScreenForSeller ? `Perfil(es): ${sellerScreens.map((s) => `#${s.screenNumber}`).join(", ")}` : "Cuenta completa"}\nVence: ${formatDate(acc.expirationDate)}`
                                ) && (
                                  <a
                                    href={buildWhatsAppUrl(
                                      activeSellerObj.phone,
                                      `Hola ${activeSellerObj.name}, aquí tienes los datos de tu acceso:\n*${acc.platform}*\nCorreo: ${acc.email}\nClave: ${acc.password}\n${isPerScreenForSeller ? `Perfil(es): ${sellerScreens.map((s) => `#${s.screenNumber}`).join(", ")}` : "Cuenta completa"}\nVence: ${formatDate(acc.expirationDate)}`
                                    ) || "#"}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:text-white bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/30 rounded-lg transition inline-flex items-center gap-1"
                                    title="Enviar datos de acceso por WhatsApp al revendedor"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    <span>WhatsApp</span>
                                  </a>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleOpenAssignModal(acc, activeSellerObj.id, false, "full")}
                                  className="px-2 py-1 text-[11px] text-zinc-300 hover:text-white bg-white/10 hover:bg-white/20 rounded-lg transition inline-flex items-center gap-1"
                                  title="Asignar o reasignar Cuenta completa"
                                >
                                  <Tv className="w-3 h-3" />
                                  <span>Cuenta</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleOpenAssignModal(acc, activeSellerObj.id, false, "screen")}
                                  className={`px-2 py-1 text-[11px] rounded-lg transition inline-flex items-center gap-1 ${accStats.availableCount > 0
                                    ? "text-indigo-200 hover:text-white bg-indigo-950/70 hover:bg-indigo-900/80 border border-indigo-500/40"
                                    : "text-zinc-500 bg-zinc-800/60 border border-zinc-700/50"
                                    }`}
                                  title="Asignar 1 o varios perfiles disponibles"
                                >
                                  <Monitor className="w-3 h-3" />
                                  <span>Perfil ({accStats.availableCount})</span>
                                </button>
                              </div>

                              <button
                                onClick={() => handleQuickUnassignFromSeller(acc, activeSellerObj)}
                                className="px-2 py-1 text-[11px] text-amber-400 hover:text-white bg-amber-950/40 hover:bg-amber-900/60 border border-amber-500/30 rounded-lg transition"
                                title={isPerScreenForSeller ? "Liberar el o los perfiles de este vendedor" : "Quitar cuenta de este vendedor y devolver al stock"}
                              >
                                Quitar
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
          </section>
        )}

        {/* SECCIÓN CALENDARIO DE VENCIMIENTOS Y RECORDATORIOS (EXCLUSIVO OWNER) */}
        {(activeTab === "calendario" || activeTab === "todo") && (
          <section id="calendario-owner" className="bg-[#0D0D10] border border-white/[0.09] rounded-3xl p-4 sm:p-6 lg:p-7 mb-8 shadow-2xl relative overflow-hidden max-w-full shp-animate-in">
            <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-400/[0.04] rounded-full blur-3xl pointer-events-none" />

            {/* Encabezado de Sección */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-4 border-b border-white/[0.08]">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="w-1.5 h-6 bg-[#E50914] rounded-full shadow-sm shadow-red-600/50" />
                  <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-[#E50914]" />
                    <span>Calendario de Vencimientos y Recordatorios</span>
                  </h2>
                </div>
                <p className="text-xs text-zinc-400 mt-1">
                  Control visual de fechas de expiración de cuentas, avisos de renovación y recordatorios para cobros a revendedores
                </p>
              </div>

              {/* Botones de Vista */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setCalendarViewTab("cuentas")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${calendarViewTab === "cuentas"
                    ? "bg-[#E50914] text-white shadow-md shadow-red-950/60"
                    : "bg-[#222222] text-zinc-400 hover:text-white border border-[#333333]"
                    }`}
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Vista Mensual</span>
                </button>
                <button
                  onClick={() => setCalendarViewTab("proximos")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${calendarViewTab === "proximos"
                    ? "bg-[#E50914] text-white shadow-md shadow-red-950/60"
                    : "bg-[#222222] text-zinc-400 hover:text-white border border-[#333333]"
                    }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Próximos 7 Días ({expiringSoonAccounts.length})</span>
                </button>
                <button
                  onClick={() => setCalendarViewTab("recordatorios")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${calendarViewTab === "recordatorios"
                    ? "bg-[#E50914] text-white shadow-md shadow-red-950/60"
                    : "bg-[#222222] text-zinc-400 hover:text-white border border-[#333333]"
                    }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                  <span>Recordatorios ({calendarReminders.length})</span>
                </button>
              </div>
            </div>

            {/* Barra de KPIs Operativos del Calendario */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              <button
                type="button"
                onClick={() => {
                  setCalendarViewTab("proximos");
                  setCalendarListMode("expiring");
                }}
                className={`p-3.5 rounded-xl bg-[#141414] border text-left transition shadow-md group cursor-pointer ${calendarViewTab === "proximos" && calendarListMode !== "expired"
                  ? "border-amber-400 ring-1 ring-amber-400/50"
                  : "border-amber-500/30 hover:border-amber-500"
                  }`}
              >
                <div className="flex items-center justify-between text-xs text-amber-400 font-bold mb-1">
                  <span>Por Vencer (7 Días)</span>
                  <AlertCircle className="w-3.5 h-3.5" />
                </div>
                <div className="text-xl font-black text-white font-mono">{expiringSoonAccounts.length}</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">Clic para listar y renovar →</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCalendarViewTab("proximos");
                  setCalendarListMode("expired");
                }}
                className={`p-3.5 rounded-xl bg-[#141414] border text-left transition shadow-md cursor-pointer ${calendarViewTab === "proximos" && calendarListMode === "expired"
                  ? "border-red-400 ring-1 ring-red-400/50"
                  : "border-red-500/30 hover:border-red-500"
                  }`}
              >
                <div className="flex items-center justify-between text-xs text-red-400 font-bold mb-1">
                  <span>Ya Vencidas</span>
                  <X className="w-3.5 h-3.5" />
                </div>
                <div className="text-xl font-black text-white font-mono">{expiredAccounts.length}</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">Clic para revisar y renovar →</div>
              </button>

              <button
                type="button"
                onClick={() => setCalendarViewTab("recordatorios")}
                className={`p-3.5 rounded-xl bg-[#141414] border text-left transition shadow-md cursor-pointer ${calendarViewTab === "recordatorios"
                  ? "border-indigo-400 ring-1 ring-indigo-400/50"
                  : "border-indigo-500/30 hover:border-indigo-500"
                  }`}
              >
                <div className="flex items-center justify-between text-xs text-indigo-400 font-bold mb-1">
                  <span>Recordatorios Activos</span>
                  <Bell className="w-3.5 h-3.5" />
                </div>
                <div className="text-xl font-black text-white font-mono">
                  {calendarReminders.filter(r => !r.completed).length}
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">Ver o agregar notas →</div>
              </button>

              <div className="p-3.5 rounded-xl bg-[#141414] border border-[#2f2f2f] shadow-md">
                <div className="flex items-center justify-between text-xs text-zinc-400 font-bold mb-1">
                  <span>Vencimientos Mes</span>
                  <Calendar className="w-3.5 h-3.5" />
                </div>
                <div className="text-xl font-black text-white font-mono">
                  {accounts.filter(a => a.expirationDate && a.expirationDate.startsWith(`${calendarMonthData.year}-${String(calendarMonthData.month + 1).padStart(2, "0")}`)).length}
                </div>
                <div className="text-[10px] text-zinc-500 mt-0.5">Total en {monthNames[calendarMonthData.month]}</div>
              </div>
            </div>

            {/* VISTA 1: VISTA MENSUAL DEL CALENDARIO */}
            {calendarViewTab === "cuentas" && (
              <div>
                {/* Controles de Navegación de Mes */}
                <div className="flex items-center justify-between gap-3 mb-4 p-3 rounded-xl bg-[#141414] border border-[#2a2a2a]">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handlePrevMonth}
                      className="p-1.5 rounded-lg bg-[#222222] hover:bg-zinc-700 text-white transition border border-[#333333]"
                      title="Mes Anterior"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <div className="text-base font-black text-white tracking-tight flex items-center gap-2">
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

                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="hidden sm:inline-flex items-center gap-3 text-[11px] text-zinc-400">
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#E50914]" /> Vencimientos</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-indigo-400" /> Recordatorios</span>
                    </span>
                    <button
                      onClick={handleTodayCalendar}
                      className="px-3 py-1.5 bg-[#E50914]/20 hover:bg-[#E50914]/40 text-[#ff6666] hover:text-white border border-[#E50914]/30 rounded-lg text-xs font-bold transition"
                    >
                      Hoy
                    </button>
                  </div>
                </div>

                {/* Grid del Calendario */}
                <div className="rounded-xl border border-[#2a2a2a] bg-[#101010] overflow-hidden mb-6">
                  {/* Días de la semana */}
                  <div className="grid grid-cols-7 text-center py-2.5 bg-[#181818] border-b border-[#282828] text-[11px] font-black text-zinc-400 uppercase tracking-wider">
                    <div>Lun</div>
                    <div>Mar</div>
                    <div>Mié</div>
                    <div>Jue</div>
                    <div>Vie</div>
                    <div>Sáb</div>
                    <div>Dom</div>
                  </div>

                  {/* Celdas de días */}
                  <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-[#222222]">
                    {calendarMonthData.cells.map((cell, idx) => {
                      if (!cell) {
                        return (
                          <div key={`empty-${idx}`} className="min-h-[75px] sm:min-h-[90px] bg-[#0c0c0c]/40 p-1.5" />
                        );
                      }

                      const todayStr = formatLocalYMD();
                      const isToday = cell.dateStr === todayStr;
                      const isPast = cell.dateStr < todayStr;
                      const isSelected = cell.dateStr === selectedCalendarDate;

                      // Cuentas que vencen este día
                      const expiringAccountsOnDay = accounts.filter(a => a.expirationDate && a.expirationDate.split("T")[0] === cell.dateStr);
                      // Recordatorios para este día
                      const remindersOnDay = calendarReminders.filter(r => r.date === cell.dateStr);

                      return (
                        <div
                          key={cell.dateStr}
                          onClick={() => setSelectedCalendarDate(cell.dateStr)}
                          className={`min-h-[75px] sm:min-h-[90px] p-2 flex flex-col justify-between transition cursor-pointer select-none relative ${isSelected
                            ? "bg-[#221214] ring-2 ring-[#E50914] z-10 shadow-lg shadow-red-950/60"
                            : "hover:bg-[#1a1a1a]"
                            } ${isToday ? "bg-[#161214]" : ""}`}
                        >
                          {/* Número del día */}
                          <div className="flex items-center justify-between">
                            <span className={`text-xs font-black font-mono ${isToday
                              ? "w-6 h-6 rounded-full bg-[#E50914] text-white flex items-center justify-center shadow-md shadow-red-950/60"
                              : isSelected
                                ? "text-[#E50914]"
                                : "text-zinc-300"
                              }`}>
                              {cell.dayNumber}
                            </span>

                            {isToday && (
                              <span className="hidden sm:inline text-[9px] font-black uppercase text-[#E50914] bg-[#E50914]/15 px-1 rounded">
                                Hoy
                              </span>
                            )}
                          </div>

                          {/* Badges de eventos */}
                          <div className="mt-1 space-y-1">
                            {expiringAccountsOnDay.length > 0 && (
                              <div className={`px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-black tracking-tight flex items-center gap-1 shadow-sm ${isPast ? "bg-rose-950/90 text-rose-200 border border-rose-500/40" : "bg-[#E50914] text-white"}`}>
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isPast ? "bg-rose-400" : "bg-white"}`} />
                                <span className="truncate">{expiringAccountsOnDay.length} {isPast ? (expiringAccountsOnDay.length === 1 ? "vencida" : "vencidas") : (expiringAccountsOnDay.length === 1 ? "vence" : "vencen")}</span>
                              </div>
                            )}

                            {remindersOnDay.length > 0 && (
                              <div className="px-1.5 py-0.5 rounded bg-indigo-950/80 text-indigo-300 border border-indigo-500/30 text-[9px] font-bold flex items-center gap-1 truncate">
                                <Bookmark className="w-2.5 h-2.5 text-indigo-400 shrink-0" />
                                <span className="truncate">{remindersOnDay.length} rec.</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* PANEL DE DETALLE PARA LA FECHA SELECCIONADA */}
                {(() => {
                  const todayStr = formatLocalYMD();
                  const dayAccounts = accounts.filter(a => a.expirationDate && a.expirationDate.split("T")[0] === selectedCalendarDate);
                  const dayReminders = calendarReminders.filter(r => r.date === selectedCalendarDate);
                  const isPastDay = selectedCalendarDate < todayStr;
                  const isTodaySelected = selectedCalendarDate === todayStr;

                  return (
                    <div className="p-5 sm:p-6 rounded-2xl bg-[#141414] border border-[#2a2a2a] shadow-xl">
                      {/* Header de la fecha */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#262626] mb-5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-1.5 h-6 bg-[#E50914] rounded-full shadow-sm shadow-red-600/50" />
                          <div>
                            <h3 className="text-base font-black text-white tracking-tight flex items-center gap-2 flex-wrap">
                              <Calendar className="w-4 h-4 text-[#E50914]" />
                              <span>Agenda del Día:</span>
                              <span className="font-mono text-emerald-400">{formatDate(selectedCalendarDate)}</span>
                            </h3>
                            <div className="text-xs text-zinc-400 mt-0.5">
                              {dayAccounts.length} cuentas vencen esta fecha • {dayReminders.length} recordatorios programados
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* COLUMNA 1: CUENTAS QUE VENCEN ESTE DÍA */}
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                              <Tv className="w-3.5 h-3.5 text-[#E50914]" />
                              <span>Cuentas del {formatDate(selectedCalendarDate)} ({dayAccounts.length})</span>
                            </span>
                          </div>

                          {dayAccounts.length === 0 ? (
                            <div className="p-6 rounded-xl bg-[#101010] border border-dashed border-[#2a2a2a] text-center text-xs text-zinc-400">
                              No hay cuentas de streaming programadas para vencer el {formatDate(selectedCalendarDate)}.
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {dayAccounts.map((acc) => (
                                <div
                                  key={acc.id}
                                  className="p-3.5 rounded-xl bg-[#101010] border border-[#282828] hover:border-[#E50914]/40 transition flex flex-col justify-between"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${acc.platformColor}`}>
                                        {acc.platform}
                                      </span>
                                      <div className="font-mono text-xs font-bold text-white mt-1 break-all">
                                        {acc.email}
                                      </div>
                                      <div className="text-[11px] text-zinc-400 mt-0.5">
                                        Vendedor: <span className="text-zinc-200 font-semibold">{acc.seller}</span>
                                      </div>
                                    </div>

                                    <div className="flex flex-col items-end gap-1.5">
                                      {isPastDay ? (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-950 text-red-300 border border-red-500/40">
                                          Vencida
                                        </span>
                                      ) : isTodaySelected ? (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950 text-amber-300 border border-amber-500/30 animate-pulse">
                                          Vence Hoy
                                        </span>
                                      ) : (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-800 text-zinc-200 border border-zinc-600/40">
                                          Vence {formatDate(acc.expirationDate)}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="mt-3 pt-2.5 border-t border-[#222222] flex items-center justify-end gap-2">
                                    <button
                                      onClick={() => {
                                        window.open(`/soporte-codigos?email=${encodeURIComponent(acc.email.trim())}`, "_blank");
                                      }}
                                      className="px-2.5 py-1 text-[11px] font-bold text-white bg-[#E50914] hover:bg-[#f40612] rounded-lg flex items-center gap-1 transition"
                                      title="Abrir extractor de códigos para esta cuenta"
                                    >
                                      <Zap className="w-3 h-3" />
                                      <span>Código</span>
                                    </button>
                                    <button
                                      onClick={() => handleOpenCreateSale(acc)}
                                      className="px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg flex items-center gap-1 transition"
                                    >
                                      <DollarSign className="w-3 h-3" />
                                      <span>Vender</span>
                                    </button>
                                    <button
                                      onClick={() => handleOpenEditModal(acc, true)}
                                      title="Abrir edición con +1 mes precalculado"
                                      className="px-2.5 py-1 text-[11px] text-zinc-200 hover:text-white bg-[#222222] hover:bg-zinc-700 rounded-lg transition inline-flex items-center gap-1"
                                    >
                                      <Edit className="w-3 h-3 inline" />
                                      <span>Renovar +1m</span>
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* COLUMNA 2: RECORDATORIOS Y NOTAS OPERATIVAS */}
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                              <Pin className="w-3.5 h-3.5 text-indigo-400" />
                              <span>Recordatorios ({dayReminders.length})</span>
                            </span>
                          </div>

                          {/* Lista de recordatorios del día */}
                          <div className="space-y-2 mb-4">
                            {dayReminders.length === 0 ? (
                              <div className="p-4 rounded-xl bg-[#101010] border border-dashed border-[#2a2a2a] text-center text-xs text-zinc-500">
                                Sin recordatorios para esta fecha. Usa el formulario de abajo para agregar uno.
                              </div>
                            ) : (
                              dayReminders.map((rem) => {
                                const priorityColors = {
                                  urgente: "bg-red-950 text-red-400 border-red-500/30",
                                  alta: "bg-amber-950 text-amber-400 border-amber-500/30",
                                  normal: "bg-blue-950 text-blue-400 border-blue-500/30"
                                };

                                const categoryLabels = {
                                  renovacion: "Renovación",
                                  cobro: "Cobro",
                                  proveedor: "Proveedor",
                                  general: "General"
                                };

                                return (
                                  <div
                                    key={rem.id}
                                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition ${rem.completed
                                      ? "bg-[#101010] border-[#222222] opacity-60"
                                      : "bg-[#101010] border-[#2c2c2c] hover:border-zinc-600"
                                      }`}
                                  >
                                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() => handleToggleReminder(rem.id)}
                                        className={`w-5 h-5 rounded-md flex items-center justify-center transition shrink-0 ${rem.completed
                                          ? "bg-emerald-600 text-white"
                                          : "border border-zinc-600 hover:border-emerald-500 text-transparent"
                                          }`}
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                      <div className="min-w-0 flex-1">
                                        <div className={`text-xs font-semibold text-white break-words ${rem.completed ? "line-through text-zinc-500" : ""}`}>
                                          {rem.title}
                                        </div>
                                        <div className="flex items-center gap-1.5 mt-1">
                                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border uppercase tracking-wider ${priorityColors[rem.priority]}`}>
                                            {rem.priority}
                                          </span>
                                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-[#202020] text-zinc-400 border border-[#333333]">
                                            {categoryLabels[rem.category]}
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => handleDeleteReminder(rem.id)}
                                      className="text-zinc-600 hover:text-red-400 p-1 rounded transition"
                                      title="Eliminar recordatorio"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })
                            )}
                          </div>

                          {/* Formulario para agregar recordatorio a esta fecha */}
                          <form onSubmit={handleAddReminder} className="p-3.5 rounded-xl bg-[#101010] border border-[#262626]">
                            <div className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider mb-2 flex items-center gap-1">
                              <Plus className="w-3 h-3 text-[#E50914]" />
                              <span>Nuevo Recordatorio para {selectedCalendarDate}</span>
                            </div>

                            <input
                              type="text"
                              placeholder="Ej: Cobrar mensualidad a Juan, renovar cuentas Netflix con proveedor..."
                              value={newReminderTitle}
                              onChange={(e) => setNewReminderTitle(e.target.value)}
                              required
                              className="w-full bg-[#161616] border border-[#2c2c2c] rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#E50914] mb-2.5"
                            />

                            <div className="grid grid-cols-2 gap-2 mb-3">
                              <div>
                                <label className="block text-[10px] text-zinc-400 uppercase font-bold mb-1">Categoría</label>
                                <select
                                  value={newReminderCategory}
                                  onChange={(e: any) => setNewReminderCategory(e.target.value)}
                                  className="w-full bg-[#161616] border border-[#2c2c2c] rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#E50914]"
                                >
                                  <option value="renovacion">Renovación de Cuenta</option>
                                  <option value="cobro">Cobro a Revendedor</option>
                                  <option value="proveedor">Pago a Proveedor</option>
                                  <option value="general">Nota General</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] text-zinc-400 uppercase font-bold mb-1">Prioridad</label>
                                <select
                                  value={newReminderPriority}
                                  onChange={(e: any) => setNewReminderPriority(e.target.value)}
                                  className="w-full bg-[#161616] border border-[#2c2c2c] rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#E50914]"
                                >
                                  <option value="normal">Normal</option>
                                  <option value="alta">Alta</option>
                                  <option value="urgente">Urgente</option>
                                </select>
                              </div>
                            </div>

                            <button
                              type="submit"
                              className="w-full py-2 bg-[#E50914] hover:bg-[#f40612] text-white font-bold text-xs rounded-xl shadow-md shadow-red-950/60 transition active:scale-95 flex items-center justify-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Guardar Recordatorio</span>
                            </button>
                          </form>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* VISTA 2: LISTADO DE PRÓXIMOS 7 DÍAS O YA VENCIDAS */}
            {calendarViewTab === "proximos" && (() => {
              const isShowingExpired = calendarListMode === "expired";
              const listAccounts = isShowingExpired ? expiredAccounts : expiringSoonAccounts;

              return (
                <div className="p-5 rounded-2xl bg-[#141414] border border-[#2a2a2a]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#262626] mb-4">
                    <div className="flex items-center gap-2">
                      <div className={`w-1.5 h-5 rounded-full ${isShowingExpired ? "bg-red-500" : "bg-amber-500"}`} />
                      <h3 className="text-sm font-black text-white uppercase tracking-wider">
                        {isShowingExpired
                          ? `Cuentas Ya Vencidas (${expiredAccounts.length})`
                          : `Cuentas que vencen en los próximos 7 días (${expiringSoonAccounts.length})`}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setCalendarListMode("expiring")}
                        className={`px-3 py-1 rounded-lg font-bold transition ${!isShowingExpired ? "bg-amber-500 text-black" : "bg-[#222222] text-zinc-300 hover:text-white"}`}
                      >
                        Próximos 7d ({expiringSoonAccounts.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCalendarListMode("expired")}
                        className={`px-3 py-1 rounded-lg font-bold transition ${isShowingExpired ? "bg-[#E50914] text-white" : "bg-[#222222] text-zinc-300 hover:text-white"}`}
                      >
                        Ya Vencidas ({expiredAccounts.length})
                      </button>
                    </div>
                  </div>

                  {listAccounts.length === 0 ? (
                    <div className="p-8 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>
                        {isShowingExpired
                          ? "Excelente. No hay cuentas vencidas pendientes por renovar."
                          : "Todo al día. No hay cuentas por vencer en los próximos 7 días."}
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {listAccounts.map((acc) => {
                        const exp = parseLocalDateOnly(acc.expirationDate) || new Date();
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);
                        const diffDays = Math.round((exp.getTime() - today.getTime()) / (1000 * 3600 * 24));

                        return (
                          <div key={acc.id} className={`p-4 rounded-xl bg-[#181818] border flex flex-col justify-between shadow-lg ${isShowingExpired ? "border-red-500/35" : "border-amber-500/30"}`}>
                            <div>
                              <div className="flex items-center justify-between mb-2">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${acc.platformColor}`}>
                                  {acc.platform}
                                </span>
                                {diffDays < 0 ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-950 text-red-300 border border-red-500/30">
                                    Hace {Math.abs(diffDays)} {Math.abs(diffDays) === 1 ? "día" : "días"}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950 text-amber-300 border border-amber-500/30">
                                    {diffDays === 0 ? "Vence Hoy" : `En ${diffDays} días`}
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-xs font-bold text-white break-all">{acc.email}</div>
                              <div className="text-[11px] text-zinc-400 mt-1">
                                Vendedor: <span className="text-zinc-200">{acc.seller}</span> • Vence: <span className={`font-mono font-bold ${isShowingExpired ? "text-red-400" : "text-amber-400"}`}>{formatDate(acc.expirationDate)}</span>
                              </div>
                            </div>

                            <div className="mt-3 pt-3 border-t border-[#262626] flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => {
                                  window.open(`/soporte-codigos?email=${encodeURIComponent(acc.email.trim())}`, "_blank");
                                }}
                                className="px-2.5 py-1 text-[11px] font-bold text-white bg-[#E50914] hover:bg-[#f40612] rounded-lg flex items-center gap-1 transition"
                                title="Abrir extractor de códigos para esta cuenta"
                              >
                                <Zap className="w-3 h-3" />
                                <span>Código</span>
                              </button>
                              <button
                                onClick={() => handleOpenCreateSale(acc)}
                                className="px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
                              >
                                Vender
                              </button>
                              <button
                                onClick={() => handleOpenEditModal(acc, true)}
                                title="Renovar fecha +1 mes en el mismo día"
                                className="px-2.5 py-1 text-[11px] text-zinc-200 hover:text-white bg-[#222222] hover:bg-zinc-700 rounded-lg"
                              >
                                Renovar +1m
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* VISTA 3: TODOS LOS RECORDATORIOS GLOBALES */}
            {calendarViewTab === "recordatorios" && (
              <div className="p-5 rounded-2xl bg-[#141414] border border-[#2a2a2a]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#262626] mb-4">
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-5 bg-indigo-500 rounded-full" />
                    <h3 className="text-sm font-black text-white uppercase tracking-wider">
                      Lista General de Recordatorios ({calendarReminders.length})
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs">
                    <button
                      onClick={() => setReminderFilter("all")}
                      className={`px-2.5 py-1 rounded-lg font-bold transition ${reminderFilter === "all" ? "bg-[#E50914] text-white" : "bg-[#222222] text-zinc-400"}`}
                    >
                      Todos
                    </button>
                    <button
                      onClick={() => setReminderFilter("pending")}
                      className={`px-2.5 py-1 rounded-lg font-bold transition ${reminderFilter === "pending" ? "bg-[#E50914] text-white" : "bg-[#222222] text-zinc-400"}`}
                    >
                      Pendientes
                    </button>
                    <button
                      onClick={() => setReminderFilter("completed")}
                      className={`px-2.5 py-1 rounded-lg font-bold transition ${reminderFilter === "completed" ? "bg-[#E50914] text-white" : "bg-[#222222] text-zinc-400"}`}
                    >
                      Completados
                    </button>
                  </div>
                </div>

                {/* Alta rápida de recordatorio directo desde aquí */}
                <form onSubmit={handleAddReminder} className="mb-4 p-3 rounded-xl bg-[#101010] border border-[#282828] grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs">
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] text-zinc-400 uppercase font-bold mb-1">Nuevo Recordatorio</label>
                    <input
                      type="text"
                      required
                      placeholder="ej: Cobrar renovación a Andrés..."
                      value={newReminderTitle}
                      onChange={(e) => setNewReminderTitle(e.target.value)}
                      className="w-full bg-[#161616] border border-[#2c2c2c] rounded-xl px-3 py-1.5 text-xs text-white placeholder-zinc-400 focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] text-zinc-400 uppercase font-bold mb-1">Fecha</label>
                    <input
                      type="date"
                      value={selectedCalendarDate}
                      onChange={(e) => setSelectedCalendarDate(e.target.value)}
                      className="w-full bg-[#161616] border border-[#2c2c2c] rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] text-zinc-400 uppercase font-bold mb-1">Categoría</label>
                    <select
                      value={newReminderCategory}
                      onChange={(e: any) => setNewReminderCategory(e.target.value)}
                      className="w-full bg-[#161616] border border-[#2c2c2c] rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#E50914]"
                    >
                      <option value="renovacion">Renovación</option>
                      <option value="cobro">Cobro</option>
                      <option value="proveedor">Proveedor</option>
                      <option value="general">General</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="w-full py-1.5 px-3 bg-[#E50914] hover:bg-[#f40612] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar</span>
                    </button>
                  </div>
                </form>

                {calendarReminders.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-400">
                    No tienes ningún recordatorio registrado. Usa el formulario arriba para crear uno rápido.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {calendarReminders
                      .filter(r => {
                        if (reminderFilter === "pending") return !r.completed;
                        if (reminderFilter === "completed") return r.completed;
                        return true;
                      })
                      .sort((a, b) => a.date.localeCompare(b.date))
                      .map((rem) => (
                        <div
                          key={rem.id}
                          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition ${rem.completed ? "bg-[#101010] border-[#222222] opacity-60" : "bg-[#181818] border-[#2c2c2c]"
                            }`}
                        >
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <button
                              type="button"
                              aria-label={rem.completed ? `Marcar "${rem.title}" como pendiente` : `Marcar "${rem.title}" como completado`}
                              onClick={() => handleToggleReminder(rem.id)}
                              className={`w-5 h-5 rounded-md flex items-center justify-center transition shrink-0 ${rem.completed ? "bg-emerald-600 text-white" : "border border-zinc-600 hover:border-emerald-500 text-transparent"
                                }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className={`text-xs font-bold text-white break-words ${rem.completed ? "line-through text-zinc-500" : ""}`}>
                                {rem.title}
                              </div>
                              <div className="flex items-center gap-2 mt-1 text-[10px] text-zinc-400 flex-wrap">
                                <span className="font-mono text-emerald-400 bg-black/60 px-2 py-0.5 rounded border border-zinc-700 flex items-center gap-1">
                                  <Calendar className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
                                  <span>{rem.date}</span>
                                </span>
                                <span className={`px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${rem.priority === "urgente" ? "bg-red-950 text-red-400" : rem.priority === "alta" ? "bg-amber-950 text-amber-400" : "bg-blue-950 text-blue-400"
                                  }`}>
                                  {rem.priority}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-[#202020] text-zinc-300">
                                  {rem.category}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                setSelectedCalendarDate(rem.date);
                                setCalendarViewTab("cuentas");
                              }}
                              className="px-2.5 py-1 text-[11px] font-bold text-zinc-300 hover:text-white bg-[#222222] hover:bg-zinc-700 rounded-lg transition"
                            >
                              Ver Día
                            </button>
                            <button
                              onClick={() => handleDeleteReminder(rem.id)}
                              className="p-1.5 text-zinc-500 hover:text-red-400 transition"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}



        {/* MODAL CREAR / EDITAR CUENTA MAESTRA */}
        {isAccountModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-[#181818] border border-[#2f2f2f] w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl p-6 shadow-2xl shadow-black/90 relative animate-in fade-in zoom-in duration-200">
              <button
                type="button"
                aria-label="Cerrar modal de cuenta maestra"
                onClick={() => setIsAccountModalOpen(false)}
                className="absolute top-4 right-4 text-zinc-400 hover:text-white w-8 h-8 rounded-full bg-[#262626] hover:bg-[#333333] flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2.5 mb-1">
                <div className="w-1.5 h-5 bg-[#E50914] rounded-full shadow-sm shadow-red-600/50" />
                <h3 className="text-xl font-black text-white tracking-tight">
                  {editingAccountId ? "Editar Cuenta Maestra" : "Nueva Cuenta Maestra"}
                </h3>
              </div>
              <p className="text-xs text-zinc-400 mb-6 pl-4">
                Ingresa las credenciales y la configuración de perfiles para tu catálogo
              </p>

              <form onSubmit={handleSaveAccount} className="space-y-4 text-xs">
                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Plataforma</label>
                  <select
                    value={formData.platform}
                    onChange={(e) => {
                      const plat = catalogPlatforms.find((p) => p.name === e.target.value);
                      setFormData({
                        ...formData,
                        platform: e.target.value,
                        maxProfiles: plat ? plat.defaultProfiles : 5,
                        monthlyCost: plat ? (plat.defaultCost ?? 0) : 0,
                        monthlyIncome: plat ? plat.defaultIncome : 14.00
                      });
                    }}
                    className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                  >
                    {catalogPlatforms.map((p) => (
                      <option key={p.id || p.name} value={p.name}>{p.name}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Correo de la Cuenta (+embudos permitidos)</label>
                    <input
                      type="text"
                      inputMode="email"
                      autoComplete="off"
                      spellCheck={false}
                      required
                      placeholder="ej: cuenta+embudo@gmail.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                    />
                    <p className="text-[10px] text-zinc-400 mt-1">
                      Los alias con &quot;+&quot; también funcionan en Soporte Códigos.
                    </p>
                  </div>
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Contraseña</label>
                    <div className="relative">
                      <input
                        type={showModalAccountPassword ? "text" : "password"}
                        required
                        placeholder="••••••••"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl pl-3 pr-9 py-2 text-white font-mono focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                      />
                      <button
                        type="button"
                        aria-label={showModalAccountPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                        onClick={() => setShowModalAccountPassword((v) => !v)}
                        className="absolute right-2.5 top-2 text-zinc-400 hover:text-white p-0.5"
                      >
                        {showModalAccountPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">País / Región</label>
                    <input
                      type="text"
                      placeholder="ej: Colombia, México, Global"
                      value={formData.country || ""}
                      onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">¿Está Verificada?</label>
                    <select
                      value={formData.isVerified}
                      onChange={(e) => setFormData({ ...formData, isVerified: e.target.value as any })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                    >
                      <option value="verified">Funciona (Comprobada / Verificada)</option>
                      <option value="payment_failed">Caída por pago o revisar</option>
                      <option value="failed">Caída o falla</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Cliente / Vendido a (Opcional)</label>
                    <input
                      type="text"
                      placeholder="ej: Juan Pérez (WhatsApp)"
                      value={formData.customerName || ""}
                      onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                    />
                  </div>
                </div>

                {(() => {
                  const maxProf = Math.max(1, Number(formData.maxProfiles) || 5);
                  const currentModalScreens = normalizeAccountScreens({
                    maxProfiles: maxProf,
                    occupiedProfiles: formData.profilesOccupied,
                    screens: formData.screens
                  });
                  const occupiedTotal = currentModalScreens.filter(s => s.status !== "available").length;
                  const hasAssignedSellers = currentModalScreens.some(s => s.status === "assigned");

                  const handleResizeProfiles = (newMaxRaw: number) => {
                    const newMax = Math.max(1, Math.min(10, Number(newMaxRaw) || 1));
                    const trimmed = (formData.screens || currentModalScreens).filter(s => s.screenNumber <= newMax);
                    const resized = normalizeAccountScreens({
                      maxProfiles: newMax,
                      occupiedProfiles: Math.min(occupiedTotal, newMax),
                      screens: trimmed
                    });
                    setFormData({
                      ...formData,
                      maxProfiles: newMax,
                      profilesOccupied: resized.filter(s => s.status !== "available").length,
                      screens: resized
                    });
                  };

                  const handleChangeOccupiedInput = (newOccRaw: number) => {
                    const targetOcc = Math.max(0, Math.min(maxProf, Number(newOccRaw) || 0));
                    let next = [...currentModalScreens];
                    let currOcc = next.filter(s => s.status !== "available").length;

                    if (targetOcc > currOcc) {
                      for (let i = 0; i < next.length && currOcc < targetOcc; i++) {
                        if (next[i].status === "available") {
                          next[i] = {
                            screenNumber: next[i].screenNumber,
                            status: "sold",
                            soldBy: "owner",
                            customerName: formData.customerName || undefined
                          };
                          currOcc++;
                        }
                      }
                    } else if (targetOcc < currOcc) {
                      for (let i = next.length - 1; i >= 0 && currOcc > targetOcc; i--) {
                        if (next[i].status === "sold") {
                          next[i] = { screenNumber: next[i].screenNumber, status: "available" };
                          currOcc--;
                        }
                      }
                      for (let i = next.length - 1; i >= 0 && currOcc > targetOcc; i--) {
                        if (next[i].status === "assigned") {
                          next[i] = { screenNumber: next[i].screenNumber, status: "available" };
                          currOcc--;
                        }
                      }
                    }

                    const stillHasAssigned = next.some(s => s.status === "assigned");
                    setFormData({
                      ...formData,
                      profilesOccupied: next.filter(s => s.status !== "available").length,
                      screens: next,
                      assignmentType: !stillHasAssigned && formData.assignmentType === "screens" ? undefined : formData.assignmentType,
                      seller: !stillHasAssigned && formData.assignmentType === "screens" ? "Sin Asignar (En Stock)" : formData.seller
                    });
                  };

                  const handleToggleSlot = (screenNumber: number) => {
                    const next = currentModalScreens.map((slot) => {
                      if (slot.screenNumber !== screenNumber) return slot;
                      if (slot.status === "available") {
                        return {
                          screenNumber: slot.screenNumber,
                          status: "sold" as const,
                          soldBy: "owner" as const,
                          customerName: formData.customerName || undefined,
                          assignedAt: new Date().toISOString()
                        };
                      }
                      return { screenNumber: slot.screenNumber, status: "available" as const };
                    });
                    const stillHasAssigned = next.some(s => s.status === "assigned");
                    const newOcc = next.filter(s => s.status !== "available").length;
                    const newAssignType = stillHasAssigned
                      ? (next.every(s => s.status === "assigned" && s.sellerId === next[0]?.sellerId) && formData.assignmentType === "full"
                        ? "full"
                        : "screens")
                      : undefined;
                    setFormData({
                      ...formData,
                      profilesOccupied: newOcc,
                      screens: next,
                      assignmentType: newAssignType,
                      seller: !stillHasAssigned ? "Sin Asignar (En Stock)" : formData.seller
                    });
                  };

                  return (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-medium text-zinc-300 mb-1">Cupo Máximo Perfiles</label>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={formData.maxProfiles}
                            onChange={(e) => handleResizeProfiles(Number(e.target.value))}
                            className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-zinc-300 mb-1">Perfiles Vendidos</label>
                          <input
                            type="number"
                            min={0}
                            max={formData.maxProfiles}
                            value={occupiedTotal}
                            onChange={(e) => handleChangeOccupiedInput(Number(e.target.value))}
                            className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                          />
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-[#121212] border border-[#262626]">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                            <Monitor className="w-3.5 h-3.5 text-[#E50914]" />
                            <span>Estado de Perfiles ({maxProf - occupiedTotal} libres / {maxProf})</span>
                          </span>
                          <span className="text-[10px] text-zinc-500">Clic para marcar/liberar</span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {currentModalScreens.map((slot) => {
                            const isSoldOwner = slot.status === "sold";
                            const isAssigned = slot.status === "assigned";
                            return (
                              <button
                                key={slot.screenNumber}
                                type="button"
                                onClick={() => handleToggleSlot(slot.screenNumber)}
                                title={
                                  slot.status === "available"
                                    ? `Perfil #${slot.screenNumber} disponible — clic para marcar vendido (Owner)`
                                    : isAssigned
                                      ? `Perfil #${slot.screenNumber} asignado a ${slot.sellerName || "Revendedor"} — clic para liberar`
                                      : `Perfil #${slot.screenNumber} vendido (Owner) — clic para liberar`
                                }
                                className={`p-2 rounded-lg border text-center transition flex flex-col items-center justify-center gap-0.5 ${slot.status === "available"
                                  ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/40"
                                  : isAssigned
                                    ? "bg-zinc-800/90 border-zinc-600/70 text-zinc-300 hover:border-amber-500/60"
                                    : "bg-zinc-800/80 border-zinc-600/60 text-zinc-400 hover:border-amber-500/60"
                                  }`}
                              >
                                <span className="font-mono font-black text-[11px]">P{slot.screenNumber}</span>
                                <span className="text-[9px] truncate w-full">
                                  {slot.status === "available"
                                    ? "Libre"
                                    : isAssigned
                                      ? (slot.sellerName || "Vendedor").split(" ")[0]
                                      : "Owner"}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        {hasAssignedSellers && (
                          <p className="text-[10px] text-zinc-500 mt-1.5">
                            Los perfiles en gris ya están vendidos o asignados; haz clic sobre un perfil ocupado si deseas liberarlo a stock.
                          </p>
                        )}
                      </div>
                    </>
                  );
                })()}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Fecha de Compra</label>
                    <input
                      type="date"
                      value={formData.purchaseDate}
                      onChange={(e) => {
                        const nextPurchase = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          purchaseDate: nextPurchase,
                          expirationDate:
                            !editingAccountId && !isExpDateManuallyEdited && nextPurchase
                              ? addOneMonthSameDay(nextPurchase)
                              : prev.expirationDate
                        }));
                      }}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block font-medium text-zinc-300">Fecha de Vencimiento</label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsExpDateManuallyEdited(false);
                          setFormData((prev) => {
                            const baseRef = editingAccountId
                              ? (prev.expirationDate || prev.purchaseDate || formatLocalYMD())
                              : (prev.purchaseDate || formatLocalYMD());
                            return {
                              ...prev,
                              expirationDate: addOneMonthSameDay(baseRef)
                            };
                          });
                        }}
                        className="text-[10px] text-emerald-400 hover:text-emerald-300 font-semibold transition cursor-pointer"
                        title="Sumar +1 mes manteniendo el mismo día del mes"
                      >
                        +1 mes (mismo día)
                      </button>
                    </div>
                    <input
                      type="date"
                      value={formData.expirationDate}
                      onChange={(e) => {
                        setIsExpDateManuallyEdited(true);
                        setFormData({ ...formData, expirationDate: e.target.value });
                      }}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Costo Mensual ($)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={formData.monthlyCost}
                      onChange={(e) => setFormData({ ...formData, monthlyCost: Number(e.target.value) })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Ingreso Esperado ($)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={formData.monthlyIncome}
                      onChange={(e) => setFormData({ ...formData, monthlyIncome: Number(e.target.value) })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Vendedor Asignado</label>
                    <select
                      value={formData.seller}
                      disabled={formData.assignmentType === "screens"}
                      onChange={(e) => {
                        const val = e.target.value;
                        const matched = sellers.find(s => s.name === val);
                        const baseScreens = normalizeAccountScreens({
                          maxProfiles: formData.maxProfiles,
                          occupiedProfiles: formData.profilesOccupied,
                          screens: formData.screens
                        });
                        const nextScreens = matched
                          ? Array.from({ length: Math.max(1, formData.maxProfiles) }, (_, idx) => ({
                            screenNumber: idx + 1,
                            status: "assigned" as const,
                            sellerId: matched.id,
                            sellerName: matched.name,
                            soldBy: "seller" as const
                          }))
                          : baseScreens.map(s =>
                            s.status === "assigned" ? { screenNumber: s.screenNumber, status: "available" as const } : s
                          );
                        setFormData({
                          ...formData,
                          seller: val,
                          assignmentType: matched ? "full" : undefined,
                          profilesOccupied: nextScreens.filter(s => s.status !== "available").length,
                          screens: nextScreens
                        });
                      }}
                      className={`w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914] ${formData.assignmentType === "screens" ? "opacity-60 cursor-not-allowed" : ""
                        }`}
                    >
                      <option value="Sin Asignar (En Stock)">Sin Asignar (En Stock)</option>
                      {sellers.map((s) => (
                        <option key={s.id} value={s.name}>{s.name} ({s.email})</option>
                      ))}
                    </select>
                    {formData.assignmentType === "screens" ? (
                      <p className="text-[10px] text-indigo-400 mt-1">
                        Cuenta asignada por perfiles individuales. Libera o edita los perfiles arriba o desde &quot;Asignar Perfil&quot;.
                      </p>
                    ) : (
                      <p className="text-[10px] text-zinc-400 mt-1">
                        Cambiar aquí solo actualiza el inventario. Para registrar el cobro en Finanzas, usa &quot;Vender&quot; o &quot;Asignar Cuenta&quot;.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Notas / Observaciones</label>
                    <input
                      type="text"
                      placeholder="ej: Cuenta familiar, renovar el día 30"
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                    />
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-[#262626] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAccountModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#282828] hover:bg-[#383838] text-zinc-300 font-medium transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#E50914] hover:bg-[#b80710] text-white font-bold shadow-lg shadow-red-950/40 transition"
                  >
                    {editingAccountId ? "Guardar Cambios" : "Crear Cuenta"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL ASIGNAR VENDEDOR */}
        {isAssignModalOpen && assigningAccount && (() => {
          const modalStats = getAccountScreenStats(assigningAccount);
          const canAssignFull = true;
          const accountsWithFreeScreens = accounts.filter(a => getAccountScreenStats(a).availableCount > 0);
          const sortedSelectedScreens = Array.from(new Set(selectedScreenNumbers)).sort((a, b) => a - b);
          const isConfirmDisabled =
            assignMode === "screen" && (sortedSelectedScreens.length === 0 || !selectedSellerToAssign);
          const updateSelectedAssignScreens = (nextSelected: number[]) => {
            const clean = Array.from(new Set(nextSelected)).sort((a, b) => a - b);
            setSelectedScreenNumbers(clean);
            if (!assignPriceManuallyEdited) {
              setAssignSalePrice(
                clean.length > 0 ? getDefaultAssignPrice(assigningAccount, "screen", clean.length) : 0
              );
            }
          };

          return (
            <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
              <div className="bg-[#181818] border border-[#2f2f2f] w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl p-6 shadow-2xl shadow-black/90 animate-in fade-in zoom-in duration-200">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-red-600/20 text-[#E50914] flex items-center justify-center border border-red-500/30 shrink-0">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg font-black text-white">Vender / Asignar a Revendedor</h3>
                      <p className="text-xs text-zinc-400 truncate">{assigningAccount.platform} • {assigningAccount.email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Cerrar modal de asignación"
                    onClick={() => setIsAssignModalOpen(false)}
                    className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Selector de cuenta si se abrió desde la ficha de un revendedor */}
                {allowAccountSwitchInAssign && accountsWithFreeScreens.length > 0 && (
                  <div className="mb-4">
                    <label className="block text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                      Cuenta de Origen ({accountsWithFreeScreens.length} con cupo disponible)
                    </label>
                    <select
                      value={assigningAccount.id}
                      onChange={(e) => {
                        const nextAcc = accounts.find(a => a.id === e.target.value);
                        if (!nextAcc) return;
                        const nextStats = getAccountScreenStats(nextAcc);
                        const hasPartial = nextStats.occupiedCount > 0 && !nextStats.isFullSellerAccount;
                        const nextMode: "full" | "screen" =
                          assignMode === "screen"
                            ? "screen"
                            : (hasPartial || nextAcc.assignmentType === "screens" ? "screen" : "full");
                        const firstNextAvail = nextStats.availableScreens[0]?.screenNumber;
                        const nextSelected = nextMode === "screen" && firstNextAvail ? [firstNextAvail] : [];
                        setAssigningAccount(nextAcc);
                        setAssignMode(nextMode);
                        setSelectedScreenNumbers(nextSelected);
                        setAssignPriceManuallyEdited(false);
                        setAssignSalePrice(getDefaultAssignPrice(nextAcc, nextMode, nextSelected.length || 1));
                      }}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E50914] font-mono"
                    >
                      {accountsWithFreeScreens.map((a) => {
                        const st = getAccountScreenStats(a);
                        return (
                          <option key={a.id} value={a.id}>
                            {a.platform} - {a.email} ({st.availableCount}/{st.total} disp.)
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {/* Selector de modalidad: Cuenta vs Perfil */}
                <div className="mb-5">
                  <label className="block text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">
                    Modalidad de Asignación
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={!canAssignFull}
                      onClick={() => {
                        setAssignMode("full");
                        setSelectedScreenNumbers([]);
                        setAssignPriceManuallyEdited(false);
                        setAssignSalePrice(getDefaultAssignPrice(assigningAccount, "full", 1));
                      }}
                      className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${!canAssignFull
                        ? "bg-zinc-900/70 border-zinc-800 text-zinc-600 cursor-not-allowed opacity-60"
                        : assignMode === "full"
                          ? "bg-red-950/40 border-[#E50914] text-white shadow-md shadow-red-950/30"
                          : "bg-[#121212] border-[#2a2a2a] text-zinc-300 hover:border-zinc-700"
                        }`}
                    >
                      <Tv className={`w-4 h-4 mt-0.5 shrink-0 ${assignMode === "full" && canAssignFull ? "text-[#E50914]" : "text-zinc-500"}`} />
                      <div>
                        <div className="font-bold text-xs">Cuenta</div>
                        <div className="text-[10px] text-zinc-500">
                          Completa ({modalStats.total} perfiles)
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAssignMode("screen");
                        const firstAvail = modalStats.availableScreens[0]?.screenNumber;
                        const nextSelected =
                          selectedScreenNumbers.length > 0
                            ? selectedScreenNumbers
                            : (firstAvail ? [firstAvail] : []);
                        setSelectedScreenNumbers(nextSelected);
                        setAssignPriceManuallyEdited(false);
                        setAssignSalePrice(getDefaultAssignPrice(assigningAccount, "screen", nextSelected.length || 1));
                      }}
                      className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${assignMode === "screen"
                        ? "bg-indigo-950/50 border-indigo-500 text-white shadow-md shadow-indigo-950/30"
                        : "bg-[#121212] border-[#2a2a2a] text-zinc-300 hover:border-zinc-700"
                        }`}
                    >
                      <Monitor className={`w-4 h-4 mt-0.5 shrink-0 ${assignMode === "screen" ? "text-indigo-400" : "text-zinc-500"}`} />
                      <div>
                        <div className="font-bold text-xs">Perfil</div>
                        <div className="text-[10px] text-zinc-500">
                          {modalStats.availableCount} de {modalStats.total} disponibles
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Selección de uno o varios perfiles cuando assignMode === "screen" */}
                {assignMode === "screen" && (
                  <div className="mb-5 p-3.5 rounded-xl bg-[#121212] border border-[#2a2a2a]">
                    <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
                      <label className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
                        Selecciona 1 o Varios Perfiles
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-zinc-400 font-mono">
                          {sortedSelectedScreens.length} selec. • {modalStats.availableCount}/{modalStats.total} libres
                        </span>
                        {modalStats.availableCount > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const allAvail = modalStats.availableScreens.map((s) => s.screenNumber);
                              const allChosen = sortedSelectedScreens.length === allAvail.length;
                              updateSelectedAssignScreens(allChosen ? [] : allAvail);
                            }}
                            className="text-[10px] px-2 py-0.5 rounded-md bg-indigo-950/70 hover:bg-indigo-900/70 text-indigo-300 border border-indigo-500/40 font-semibold transition"
                          >
                            {sortedSelectedScreens.length === modalStats.availableCount ? "Limpiar" : "Todos libres"}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {modalStats.screens.map((slot) => {
                        const isAvailable = slot.status === "available";
                        const isSelected = isAvailable && sortedSelectedScreens.includes(slot.screenNumber);

                        if (!isAvailable) {
                          const takenReason =
                            slot.status === "assigned"
                              ? slot.sellerName || "Revendedor"
                              : slot.customerName || "Owner";
                          return (
                            <button
                              key={slot.screenNumber}
                              type="button"
                              disabled
                              title={`Perfil #${slot.screenNumber} ya vendido (${takenReason})`}
                              className="p-2.5 rounded-xl border bg-zinc-800/75 border-zinc-700/60 text-zinc-500 opacity-65 cursor-not-allowed text-left flex flex-col gap-0.5"
                            >
                              <div className="flex items-center justify-between w-full">
                                <span className="font-mono font-bold text-xs text-zinc-400">
                                  Perfil #{slot.screenNumber}
                                </span>
                                <Lock className="w-3 h-3 text-zinc-500 shrink-0" />
                              </div>
                              <span className="text-[10px] text-zinc-500 truncate w-full">
                                Vendido ({takenReason})
                              </span>
                            </button>
                          );
                        }

                        return (
                          <button
                            key={slot.screenNumber}
                            type="button"
                            onClick={() => {
                              const exists = sortedSelectedScreens.includes(slot.screenNumber);
                              const nextSelected = exists
                                ? sortedSelectedScreens.filter((n) => n !== slot.screenNumber)
                                : [...sortedSelectedScreens, slot.screenNumber];
                              updateSelectedAssignScreens(nextSelected);
                            }}
                            className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-0.5 ${isSelected
                              ? "bg-indigo-950/60 border-indigo-400 text-white shadow-md shadow-indigo-950/40"
                              : "bg-[#181818] border-emerald-500/35 text-zinc-200 hover:border-emerald-400 hover:bg-emerald-950/20"
                              }`}
                          >
                            <div className="flex items-center justify-between w-full">
                              <span className="font-mono font-bold text-xs">
                                Perfil #{slot.screenNumber}
                              </span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                            </div>
                            <span className={`text-[10px] font-semibold ${isSelected ? "text-indigo-300" : "text-emerald-400"}`}>
                              {isSelected ? "Seleccionado" : "Disponible"}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {modalStats.availableCount === 0 && (
                      <div className="mt-2.5 p-2 rounded-lg bg-amber-950/40 border border-amber-500/30 text-[11px] text-amber-300">
                        Todos los perfiles de esta cuenta ya están vendidos o asignados (marcados en gris).
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-3 my-4">
                  <label className="block text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                    Selecciona el Vendedor Responsable
                  </label>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {assignMode === "full" && (
                      <div
                        onClick={() => setSelectedSellerToAssign("")}
                        className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between ${selectedSellerToAssign === ""
                          ? "bg-red-950/40 border-[#E50914] text-white"
                          : "bg-[#121212] border-[#2a2a2a] text-zinc-400 hover:border-zinc-700"
                          }`}
                      >
                        <div>
                          <div className="font-semibold text-xs text-amber-400">Sin Asignar (Devolver a Stock Libre)</div>
                          <div className="text-[11px] text-zinc-500">Disponible para la tienda general</div>
                        </div>
                        {selectedSellerToAssign === "" && <Check className="w-4 h-4 text-[#E50914]" />}
                      </div>
                    )}

                    {sellers.length === 0 ? (
                      <div className="p-3 rounded-xl bg-[#121212] border border-[#2a2a2a] text-xs text-zinc-500 text-center">
                        No hay revendedores registrados. Crea uno primero en la pestaña Vendedores.
                      </div>
                    ) : (
                      sellers.map((s) => {
                        const sellerLiveCount = accounts.filter(a => isAccountAssignedToSeller(a, s)).length;
                        return (
                          <div
                            key={s.id}
                            onClick={() => setSelectedSellerToAssign(s.id)}
                            className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between ${selectedSellerToAssign === s.id
                              ? "bg-red-950/40 border-[#E50914] text-white"
                              : "bg-[#121212] border-[#2a2a2a] text-zinc-400 hover:border-zinc-700"
                              }`}
                          >
                            <div>
                              <div className="font-semibold text-xs text-white">{s.name}</div>
                              <div className="text-[11px] text-zinc-500">{s.phone} • {sellerLiveCount} asignadas</div>
                            </div>
                            {selectedSellerToAssign === s.id && <Check className="w-4 h-4 text-[#E50914]" />}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {(assignMode === "screen" || selectedSellerToAssign !== "") && (
                  <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-1">
                        {assignMode === "screen" && sortedSelectedScreens.length > 1
                          ? `Precio Cobrado ($ por ${sortedSelectedScreens.length} perfiles)`
                          : "Precio Cobrado al Revendedor ($)"}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={assignSalePrice}
                        onChange={(e) => {
                          setAssignPriceManuallyEdited(true);
                          setAssignSalePrice(Number(e.target.value));
                        }}
                        className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-[#E50914]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-1">
                        Método de Pago (Para Finanzas)
                      </label>
                      <select
                        value={assignPaymentMethod}
                        onChange={(e) => setAssignPaymentMethod(e.target.value as any)}
                        className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E50914]"
                      >
                        <option value="efectivo">Efectivo</option>
                        <option value="nequi">Nequi</option>
                        <option value="daviplata">Daviplata</option>
                        <option value="transferencia">Transferencia</option>
                        <option value="binance">Binance / USDT</option>
                        <option value="otro">Otro</option>
                      </select>
                    </div>
                  </div>
                )}

                {assignMode === "full" && selectedSellerToAssign !== "" && modalStats.occupiedCount > 0 && !modalStats.isFullSellerAccount && (
                  <div className="mb-3 p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-[11px] text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Esta cuenta ya tiene <strong>{modalStats.occupiedCount} perfil(es)</strong> ocupados. Confirmar en modo <strong>Cuenta</strong> reemplazará esos cupos y entregará toda la cuenta al revendedor seleccionado.
                    </span>
                  </div>
                )}

                <div className="mb-4 p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    {assignMode === "screen"
                      ? `Al confirmar, ${sortedSelectedScreens.length === 1 ? "el perfil seleccionado" : `los ${sortedSelectedScreens.length} perfiles seleccionados`} quedará${sortedSelectedScreens.length === 1 ? "" : "n"} asignado${sortedSelectedScreens.length === 1 ? "" : "s"} a este revendedor y se registrará la venta en Finanzas.`
                      : selectedSellerToAssign
                        ? "Al confirmar, la Cuenta completa pasará a estado Vendida y se registrará automáticamente en Finanzas."
                        : "Sin vendedor seleccionado: la cuenta volverá a estado Disponible (Stock Libre) sin crear venta en Finanzas."}
                  </span>
                </div>

                <div className="pt-3 border-t border-[#262626] flex justify-end gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setIsAssignModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#282828] text-zinc-300 hover:bg-[#383838] font-medium transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={isConfirmDisabled}
                    onClick={handleSaveAssignment}
                    className={`px-5 py-2 rounded-xl font-bold shadow-lg transition ${isConfirmDisabled
                      ? "bg-zinc-700 text-zinc-400 cursor-not-allowed"
                      : assignMode === "screen"
                        ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-950/40"
                        : "bg-[#E50914] hover:bg-[#b80710] text-white shadow-red-950/40"
                      }`}
                  >
                    {assignMode === "screen"
                      ? (sortedSelectedScreens.length === 0
                        ? "Selecciona 1 o más Perfiles"
                        : sortedSelectedScreens.length === 1
                          ? `Asignar Perfil #${sortedSelectedScreens[0]}`
                          : `Asignar ${sortedSelectedScreens.length} Perfiles (${sortedSelectedScreens.map(n => `#${n}`).join(", ")})`)
                      : (selectedSellerToAssign ? "Asignar Cuenta" : "Devolver a Stock Libre")}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* MODAL IMPORTAR EXCEL / CSV */}
        {isExcelModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-[#181818] border border-[#2f2f2f] w-full max-w-4xl rounded-2xl p-6 shadow-2xl shadow-black/90 relative animate-in fade-in zoom-in duration-200 max-h-[92vh] overflow-y-auto">
              <button
                type="button"
                aria-label="Cerrar modal de importación"
                onClick={() => setIsExcelModalOpen(false)}
                className="absolute top-4 right-4 text-zinc-400 hover:text-white w-8 h-8 rounded-full bg-[#262626] hover:bg-[#333333] flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-4 border-b border-[#262626] pr-8">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-red-600/20 text-[#E50914] flex items-center justify-center border border-red-500/30 shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="w-1.5 h-4 bg-[#E50914] rounded-full" />
                      <h3 className="text-lg font-black text-white">Importar Lista de Cuentas (Excel / CSV)</h3>
                    </div>
                    <p className="text-xs text-zinc-400 pl-3.5 mt-0.5">
                      Sube cuentas masivas con país, verificación, fecha de vencimiento y asignación
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-4 py-2.5 bg-[#E50914] hover:bg-[#b80710] text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-lg shadow-red-950/60 transition active:scale-95 shrink-0"
                  title="Descargar formato oficial de Excel para subir cuentas"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar Formato</span>
                </button>
              </div>

              {/* Selector de Plataforma Destino */}
              <div className="mb-4 p-4 rounded-xl bg-[#121212] border border-[#2a2a2a] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-semibold text-white block mb-0.5">¿Para qué plataforma es esta lista?</span>
                  <span className="text-[11px] text-zinc-400">
                    Puedes forzar que todas las cuentas sean de una plataforma específica o dejar que se lea de la columna del Excel.
                  </span>
                </div>
                <div className="shrink-0">
                  <select
                    value={selectedImportPlatform}
                    onChange={(e) => setSelectedImportPlatform(e.target.value)}
                    className="w-full sm:w-auto bg-[#1c1c1c] border border-[#383838] rounded-xl px-3 py-2 text-xs text-white font-semibold focus:outline-none focus:border-[#E50914] shadow-sm"
                  >
                    <option value="auto">Detectar automáticamente (Columna "Plataforma")</option>
                    {catalogPlatforms.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Lotes subidos en las últimas 24 horas (Revertir / Borrar) */}
              {(() => {
                const now = Date.now();
                const validBatches = recentBatches.filter(
                  (b) => now - new Date(b.importedAt).getTime() < 24 * 60 * 60 * 1000
                );
                if (validBatches.length === 0) return null;
                return (
                  <div className="mb-4 p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/40">
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                        <Clock className="w-4 h-4" />
                        <span>Listas subidas hace menos de 24 horas (Puedes revertir / borrar)</span>
                      </div>
                      <span className="text-[10px] text-amber-300/80 bg-amber-950/60 border border-amber-500/30 px-2 py-0.5 rounded-full font-mono">
                        Ventana activa de 24h
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mb-2.5">
                      ¿La lista era para otra plataforma o se subió por equivocación? Puedes borrar el lote completo y se eliminarán todas las cuentas que se importaron en esa carga:
                    </p>
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {validBatches.map((b) => (
                        <div
                          key={b.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-xl bg-[#141414] border border-[#2a2a2a] text-xs gap-2"
                        >
                          <div>
                            <div className="font-semibold text-white flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-red-950/50 text-red-300 text-[11px] border border-red-500/30">
                                {b.platform}
                              </span>
                              <span>{b.count} cuentas importadas</span>
                            </div>
                            <div className="text-[11px] text-zinc-400 mt-1 flex items-center gap-2">
                              <span className="flex items-center gap-1">
                                <FileText className="w-3 h-3 text-zinc-400 shrink-0" />
                                <span>{b.filename || "Lista"}</span>
                              </span>
                              <span>•</span>
                              <span>Subida {getTimeAgo(b.importedAt)} ({new Date(b.importedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteBatch(b.id, b.platform, b.count)}
                            className="px-3 py-1.5 bg-red-950/50 hover:bg-red-900/70 text-red-300 border border-red-500/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 self-end sm:self-center shadow-sm"
                            title="Borra todas las cuentas de este lote si se subió a la plataforma equivocada"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-red-400" />
                            <span>Borrar Lote Completo ({b.count})</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Botón Descargar Plantilla Oficial */}
              <div className="mb-4 p-3.5 rounded-xl bg-[#121212] border border-[#262626] flex items-center justify-between">
                <div className="text-xs text-zinc-300">
                  <span className="font-semibold text-white block">Formato Oficial de Excel para Cuentas</span>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    Incluye columnas: <span className="text-emerald-400 font-mono">País, Plataforma, Correo, Clave, Verificada (Sí/No), Fecha Vencimiento, Vendido a / Asignado a, Perfiles, Notas</span>.
                  </div>
                </div>
                <button
                  onClick={handleDownloadTemplate}
                  className="px-3.5 py-2 bg-[#222222] hover:bg-[#333333] text-zinc-200 border border-[#3a3a3a] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 ml-3 shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar Plantilla .xlsx</span>
                </button>
              </div>

              {/* Zona de Drop / Input de archivo */}
              <div className="border-2 border-dashed border-[#333333] hover:border-[#E50914] rounded-2xl p-6 text-center transition bg-[#121212] cursor-pointer relative group">
                <input
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleExcelFileUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />
                <div className="pointer-events-none">
                  <Upload className="w-10 h-10 text-[#E50914] mx-auto mb-2 opacity-80 group-hover:scale-110 transition" />
                  <div className="text-sm font-semibold text-white">
                    {excelFile ? excelFile.name : "Selecciona o arrastra tu archivo Excel / CSV aquí"}
                  </div>
                  <div className="text-xs text-zinc-400 mt-1">
                    Formatos soportados: .xlsx, .xls, .csv • Columnas vacías usan: País = Global, Verificada = Funciona, Vencimiento = +1 mes, Costo = $0
                  </div>
                </div>
              </div>

              {/* Mensaje de éxito */}
              {importSuccessMessage && (
                <div className="mt-4 p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>{importSuccessMessage}</span>
                </div>
              )}

              {/* Vista Previa de Filas Parseadas */}
              {excelPreviewData.length > 0 && !importSuccessMessage && (
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-300 mb-2">
                    <span className="flex items-center gap-2 flex-wrap">
                      <span>
                        Vista Previa ({excelPreviewData.length > 20 ? `mostrando primeras 20 de ${excelPreviewData.length}` : `${excelPreviewData.length} cuentas detectadas`})
                      </span>
                      {selectedImportPlatform !== "auto" && (
                        <span className="px-2 py-0.5 rounded bg-red-950/50 text-red-300 border border-red-500/30 text-[10px]">
                          Asignando a: {selectedImportPlatform}
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] text-emerald-400 font-medium flex items-center gap-1">
                      <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Archivo listo para procesar</span>
                    </span>
                  </div>

                  <div className="max-h-56 overflow-y-auto border border-[#2a2a2a] rounded-xl bg-[#121212]">
                    <table className="w-full text-left text-[11px] text-zinc-300">
                      <thead className="bg-[#0e0e0e] text-zinc-400 sticky top-0 border-b border-[#262626]">
                        <tr>
                          <th className="py-2.5 px-3">País</th>
                          <th className="py-2.5 px-3">Plataforma</th>
                          <th className="py-2.5 px-3">Correo</th>
                          <th className="py-2.5 px-3">Clave</th>
                          <th className="py-2.5 px-3 text-center">Verificada</th>
                          <th className="py-2.5 px-3">Vencimiento</th>
                          <th className="py-2.5 px-3">Vendido a / Asignado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#262626]">
                        {excelPreviewData.slice(0, 20).map((row: any, i) => {
                          const rawVer = String(
                            getRowValue(row, ["Verificada (Sí/No)", "Verificada", "Verificado", "Sirve", "Estado de Verificación", "Estado", "Status"]) || "Sí"
                          ).toLowerCase();
                          let verStatus: "verified" | "payment_failed" | "unreviewed" = "verified";
                          if (rawVer.includes("caida") || rawVer.includes("pago") || rawVer.includes("no") || rawVer === "false" || rawVer === "0" || rawVer.includes("falla")) {
                            verStatus = "payment_failed";
                          } else if (rawVer.includes("sin") || rawVer.includes("revisar") || rawVer.includes("pendiente") || rawVer.includes("amarill")) {
                            verStatus = "unreviewed";
                          }
                          const rowPlat = getRowValue(row, ["Plataforma", "Servicio", "Platform", "Tipo", "Service"]);
                          const platDisplay = selectedImportPlatform !== "auto"
                            ? selectedImportPlatform
                            : (rowPlat || "Netflix");
                          const rowCountry = getRowValue(row, ["País", "Pais", "Country", "Region", "Ubicacion"]) || "Global";
                          const rowEmail = getRowValue(row, ["Correo", "Email", "Usuario", "Mail", "Cuenta", "User"]) || "-";
                          const rowPass = getRowValue(row, ["Clave", "Contraseña", "Password", "Pass", "Pin"]) || "••••••••";
                          const rowExp = getRowValue(row, ["Fecha Vencimiento", "Vencimiento", "Expiration", "Fecha", "Fecha Fin", "Caducidad"]) || "";
                          const assignedCol = getRowValue(row, ["Vendido a / Asignado a", "Vendido a", "Cliente", "Vendedor", "Asignado a", "Seller"]) || "Sin Asignar";

                          return (
                            <tr key={i} className="hover:bg-[#1a1a1a]">
                              <td className="py-2 px-3 font-semibold text-cyan-300">
                                <span className="inline-flex items-center gap-1">
                                  <Globe className="w-3 h-3 text-cyan-400/80 shrink-0" />
                                  <span>{rowCountry}</span>
                                </span>
                              </td>
                              <td className="py-2 px-3 font-semibold text-white">
                                {platDisplay}
                              </td>
                              <td className="py-2 px-3 font-mono text-zinc-200">
                                {rowEmail}
                              </td>
                              <td className="py-2 px-3 font-mono text-zinc-400">
                                {rowPass}
                              </td>
                              <td className="py-2 px-3 text-center whitespace-nowrap">
                                {verStatus === "verified" && (
                                  <span className="inline-flex items-center gap-1.5 text-[10px] text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/80 animate-pulse"></span>
                                    <span>Verificada</span>
                                  </span>
                                )}
                                {verStatus === "payment_failed" && (
                                  <span className="inline-flex items-center gap-1.5 text-[10px] text-rose-300 bg-rose-950/60 border border-rose-500/30 px-2 py-0.5 rounded-full font-bold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shadow-sm shadow-rose-500/80"></span>
                                    <span>Caída por pago</span>
                                  </span>
                                )}
                                {verStatus === "unreviewed" && (
                                  <span className="inline-flex items-center gap-1.5 text-[10px] text-amber-300 bg-amber-950/60 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shadow-sm shadow-amber-400/80"></span>
                                    <span>Sin revisar</span>
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-zinc-400 font-mono">
                                {String(rowExp).substring(0, 10) || "30 días"}
                              </td>
                              <td className="py-2 px-3 text-amber-300 font-medium">
                                {assignedCol}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Botones de acción */}
              <div className="mt-6 pt-4 border-t border-[#262626] flex justify-end gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setIsExcelModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#282828] hover:bg-[#383838] text-zinc-300 font-medium transition"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={excelPreviewData.length === 0 || isImporting}
                  onClick={handleProcessExcelImport}
                  className="px-5 py-2 rounded-xl bg-[#E50914] hover:bg-[#b80710] text-white font-bold shadow-lg shadow-red-950/40 flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {isImporting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                      <span>Importando...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Cargar {excelPreviewData.length} Cuentas</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL CREAR NUEVO VENDEDOR */}
        {isSellerModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-[#181818] border border-[#2f2f2f] w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl p-6 shadow-2xl shadow-black/90 relative animate-in fade-in zoom-in duration-200">
              <button
                type="button"
                aria-label="Cerrar modal de revendedor"
                onClick={() => setIsSellerModalOpen(false)}
                className="absolute top-4 right-4 text-zinc-400 hover:text-white w-8 h-8 rounded-full bg-[#262626] hover:bg-[#333333] flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-red-600/20 text-[#E50914] flex items-center justify-center border border-red-500/30">
                  {editingSellerId ? <Edit className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-4 bg-[#E50914] rounded-full" />
                    <h3 className="text-lg font-black text-white">
                      {editingSellerId ? "Editar Vendedor" : "Registrar Nuevo Vendedor"}
                    </h3>
                  </div>
                  <p className="text-xs text-zinc-400 pl-3.5 mt-0.5">
                    {editingSellerId
                      ? "Modifica los datos de acceso y contacto del vendedor"
                      : "Crea un vendedor para que pueda iniciar sesión y recibir cuentas"}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveSeller} className="space-y-4 text-xs">
                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Nombre Completo del Vendedor</label>
                  <input
                    type="text"
                    required
                    placeholder="ej: Andrés Ventas"
                    value={newSellerName}
                    onChange={(e) => setNewSellerName(e.target.value)}
                    className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                  />
                </div>

                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Usuario / Correo Electrónico (Para Iniciar Sesión)</label>
                  <HogarProEmailInput
                    value={newSellerEmail}
                    onChange={(email) => setNewSellerEmail(email)}
                    placeholder="ej: andres"
                    required
                  />
                  <p className="text-[10px] text-zinc-500 mt-1">
                    Correo oficial de acceso: <span className="text-red-400 font-mono font-medium">{newSellerEmail || "usuario@hogarpro.com"}</span>
                  </p>
                </div>

                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Contraseña de Acceso para el Vendedor</label>
                  <input
                    type="text"
                    required
                    placeholder="ej: ClaveVentas2026*"
                    value={newSellerPassword}
                    onChange={(e) => setNewSellerPassword(e.target.value)}
                    className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914]"
                  />
                </div>

                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Teléfono / WhatsApp (LATAM)</label>
                  <LatamPhoneInput
                    value={newSellerPhone}
                    onChange={(phone) => setNewSellerPhone(phone)}
                    placeholder="412 000 1122"
                  />
                </div>

                {newSellerEmail && newSellerPassword && (
                  <div className="p-2.5 rounded-xl bg-[#121212] border border-[#262626] flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] text-zinc-400">¿Compartir accesos ahora?</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            `Acceso HogarPro (Revendedor)\nUsuario: ${newSellerEmail}\nContraseña: ${newSellerPassword}`,
                            "Accesos del revendedor"
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copiar</span>
                      </button>
                      {buildWhatsAppUrl(
                        newSellerPhone,
                        `Hola ${newSellerName || "revendedor"}, estos son tus accesos a HogarPro:\nPortal: /login\nUsuario: ${newSellerEmail}\nContraseña: ${newSellerPassword}`
                      ) && (
                        <a
                          href={
                            buildWhatsAppUrl(
                              newSellerPhone,
                              `Hola ${newSellerName || "revendedor"}, estos son tus accesos a HogarPro:\nPortal: /login\nUsuario: ${newSellerEmail}\nContraseña: ${newSellerPassword}`
                            ) || "#"
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-emerald-950/60 hover:bg-emerald-900 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-[#262626] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSellerModalOpen(false);
                      setEditingSellerId(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#282828] hover:bg-[#383838] text-zinc-300 font-medium transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#E50914] hover:bg-[#b80710] text-white font-bold shadow-lg shadow-red-950/40 transition"
                  >
                    {editingSellerId ? "Guardar Cambios" : "Registrar Vendedor"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL CREAR / EDITAR PLATAFORMA EN CATÁLOGO */}
        {isCatalogModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-[#181818] border border-[#2f2f2f] w-full max-w-lg rounded-2xl p-6 shadow-2xl shadow-black/90 relative animate-in fade-in zoom-in duration-200">
              <button
                onClick={() => setIsCatalogModalOpen(false)}
                className="absolute top-4 right-4 text-zinc-400 hover:text-white w-8 h-8 rounded-full bg-[#262626] hover:bg-[#333333] flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-red-600/20 text-[#E50914] flex items-center justify-center border border-red-500/30">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-4 bg-[#E50914] rounded-full" />
                    <h3 className="text-lg font-black text-white">
                      {editingPlatformId ? "Editar Servicio en Catálogo" : "Nuevo Servicio de Streaming"}
                    </h3>
                  </div>
                  <p className="text-xs text-zinc-400 pl-3.5 mt-0.5">
                    Configura el nombre, precio al público, costo base y cupos para este servicio
                  </p>
                </div>
              </div>

              <form onSubmit={handleSavePlatform} className="space-y-4 text-xs">
                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Nombre de la Plataforma / Plan</label>
                  <input
                    type="text"
                    required
                    placeholder="ej: Netflix Premium 4K Pantallas Extra"
                    value={platformForm.name}
                    onChange={(e) => setPlatformForm({ ...platformForm, name: e.target.value })}
                    className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914] focus:ring-1 focus:ring-[#E50914] font-medium"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-emerald-400 mb-1">Precio al Detal / Público ($)</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={platformForm.retailPrice ?? platformForm.price ?? 3.5}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setPlatformForm({
                          ...platformForm,
                          retailPrice: val,
                          price: val,
                          defaultIncome: val * (platformForm.defaultProfiles || 4)
                        });
                      }}
                      className="w-full bg-[#121212] border border-emerald-500/40 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-purple-400 mb-1">Precio al Mayor / Revendedor ($)</label>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="ej: 2.5"
                      value={platformForm.wholesalePrice ?? ""}
                      onChange={(e) => setPlatformForm({ ...platformForm, wholesalePrice: e.target.value ? Number(e.target.value) : undefined })}
                      className="w-full bg-[#121212] border border-purple-500/40 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-purple-500 font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Costo Base Invertido ($)</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={platformForm.defaultCost}
                      onChange={(e) => setPlatformForm({ ...platformForm, defaultCost: Number(e.target.value) })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Cupos / Perfiles por Defecto</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      required
                      value={platformForm.defaultProfiles}
                      onChange={(e) => setPlatformForm({ ...platformForm, defaultProfiles: Number(e.target.value) })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Etiqueta Destacada (Opcional)</label>
                    <input
                      type="text"
                      placeholder="ej: Más Vendido, 4K UHD"
                      value={platformForm.badge || ""}
                      onChange={(e) => setPlatformForm({ ...platformForm, badge: e.target.value })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Categoría / Subtítulo</label>
                    <input
                      type="text"
                      placeholder="ej: 4K HDR • 1 Pantalla Individual"
                      value={platformForm.category || ""}
                      onChange={(e) => setPlatformForm({ ...platformForm, category: e.target.value })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[#262626] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCatalogModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#282828] hover:bg-[#383838] text-zinc-300 font-medium transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#E50914] hover:bg-[#b80710] text-white font-bold shadow-lg shadow-red-950/40 transition"
                  >
                    {editingPlatformId ? "Guardar Cambios" : "Guardar en Catálogo"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL REGISTRAR / EDITAR VENTA (DETAL / MAYOR / EN PERSONA) */}
        {isSaleModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-[#181818] border border-[#2f2f2f] w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl p-5 sm:p-6 shadow-2xl shadow-black/90 relative my-8 animate-in fade-in zoom-in duration-200">
              <button
                type="button"
                aria-label="Cerrar modal de venta"
                onClick={() => {
                  setEditingSaleId(null);
                  setIsSaleModalOpen(false);
                }}
                className="absolute top-4 right-4 text-zinc-400 hover:text-white w-8 h-8 rounded-full bg-[#262626] hover:bg-[#333333] flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 mb-5">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30 shadow-md">
                  <Receipt className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-4 bg-[#E50914] rounded-full" />
                    <h3 className="text-lg font-black text-white">
                      {editingSaleId ? "Editar Venta en el Libro" : "Registrar Venta en el Libro"}
                    </h3>
                  </div>
                  <p className="text-xs text-zinc-400 pl-3.5 mt-0.5">
                    {editingSaleId
                      ? "Modifica el monto, método de pago o notas de este registro financiero"
                      : "Venta al detal, venta al mayor o cobro en persona con ganancia personalizada"}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveSale} className="space-y-4 text-xs">
                {/* Selector Tipo de Venta: Detal vs Mayor */}
                <div>
                  <label className="block font-bold text-zinc-300 uppercase tracking-wider text-[11px] mb-1.5">
                    Modalidad de Venta
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const plat = catalogPlatforms.find(p => p.name === saleForm.platform);
                        const newSalePrice = plat?.retailPrice || plat?.price || 3.5;
                        const newCost = Number(saleForm.costPrice ?? 0);
                        setSaleForm({
                          ...saleForm,
                          type: "detal",
                          salePrice: newSalePrice,
                          profit: Math.max(0, newSalePrice - newCost)
                        });
                      }}
                      className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 transition ${saleForm.type === "detal"
                        ? "bg-emerald-950/60 border-emerald-500 text-white shadow-md shadow-emerald-950/50"
                        : "bg-[#121212] border-[#282828] text-zinc-400 hover:border-zinc-700"
                        }`}
                    >
                      <ShoppingBag className="w-4 h-4 text-emerald-400" />
                      <span className="font-bold text-xs">Venta al Detal</span>
                      <span className="text-[10px] text-zinc-400">Cliente final / 1 perfil / en mano</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const plat = catalogPlatforms.find(p => p.name === saleForm.platform);
                        const newSalePrice = plat?.wholesalePrice || ((plat?.price || 3.5) * 0.8);
                        const newCost = Number(saleForm.costPrice ?? 0);
                        setSaleForm({
                          ...saleForm,
                          type: "mayor",
                          salePrice: newSalePrice,
                          profit: Math.max(0, newSalePrice - newCost)
                        });
                      }}
                      className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 transition ${saleForm.type === "mayor"
                        ? "bg-purple-950/60 border-purple-500 text-white shadow-md shadow-purple-950/50"
                        : "bg-[#121212] border-[#282828] text-zinc-400 hover:border-zinc-700"
                        }`}
                    >
                      <Layers className="w-4 h-4 text-purple-400" />
                      <span className="font-bold text-xs">Venta al Mayor</span>
                      <span className="text-[10px] text-zinc-400">Revendedor / Lote / Descuento</span>
                    </button>
                  </div>
                </div>

                {/* Venta en persona (física) checkbox pill */}
                <div className="p-3 rounded-xl bg-[#121212] border border-[#262626] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
                      <Banknote className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">¿Venta realizada en persona física?</div>
                      <div className="text-[11px] text-zinc-400">Se computará en la caja física de efectivo</div>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saleForm.isPhysicalSale}
                      onChange={(e) => setSaleForm({
                        ...saleForm,
                        isPhysicalSale: e.target.checked,
                        paymentMethod: e.target.checked ? "efectivo" : saleForm.paymentMethod
                      })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-[#333333] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>

                {/* Plataforma & Cuenta Asociada */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Plataforma</label>
                    <select
                      value={saleForm.platform}
                      onChange={(e) => {
                        const platName = e.target.value;
                        const plat = catalogPlatforms.find(p => p.name === platName);
                        const defCost = plat?.defaultCost ?? 0;
                        const defPrice = saleForm.type === "mayor"
                          ? (plat?.wholesalePrice || 2.5)
                          : (plat?.retailPrice || plat?.price || 3.5);
                        setSaleForm({
                          ...saleForm,
                          platform: platName,
                          costPrice: defCost,
                          salePrice: defPrice,
                          profit: Math.max(0, defPrice - defCost)
                        });
                      }}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    >
                      {catalogPlatforms.map(p => (
                        <option key={p.id} value={p.name}>{p.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Vincular Cuenta de Stock</label>
                    <select
                      value={saleForm.selectedAccountId}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "manual") {
                          setSaleForm({ ...saleForm, selectedAccountId: "manual", selectedScreenNumber: null });
                        } else {
                          const acc = accounts.find(a => a.id === val);
                          if (acc) {
                            const plat = catalogPlatforms.find(p => p.name === acc.platform);
                            const cost = acc.monthlyCost ?? plat?.defaultCost ?? 0;
                            const price = saleForm.type === "mayor"
                              ? (plat?.wholesalePrice || 2.5)
                              : (plat?.retailPrice || plat?.price || 3.5);
                            const accStats = getAccountScreenStats(acc);
                            const firstAvail = accStats.availableScreens[0]?.screenNumber ?? null;
                            setSaleForm({
                              ...saleForm,
                              selectedAccountId: acc.id,
                              accountEmail: acc.email,
                              platform: acc.platform,
                              costPrice: cost,
                              salePrice: price,
                              profit: Math.max(0, price - cost),
                              customerName: acc.customerName || saleForm.customerName,
                              selectedScreenNumber: firstAvail
                            });
                          }
                        }
                      }}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500 font-mono text-[11px]"
                    >
                      <option value="manual">Cuenta Externa / Manual</option>
                      {accounts.map(a => {
                        const st = getAccountScreenStats(a);
                        return (
                          <option key={a.id} value={a.id}>
                            {a.platform} - {a.email} ({st.availableCount}/{st.total} disp.)
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {/* Selector de Pantalla al vender cuenta de stock al detal */}
                {!editingSaleId && saleForm.selectedAccountId !== "manual" && saleForm.type === "mayor" && (
                  <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-500/40 text-[11px] text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Al registrar como <strong>Venta al Mayor</strong> vinculada a una cuenta en stock, todos sus perfiles disponibles pasarán a estado ocupado para el comprador.
                    </span>
                  </div>
                )}

                {!editingSaleId && saleForm.selectedAccountId !== "manual" && saleForm.type === "detal" && (() => {
                  const linkedAcc = accounts.find(a => a.id === saleForm.selectedAccountId);
                  if (!linkedAcc) return null;
                  const linkedStats = getAccountScreenStats(linkedAcc);
                  return (
                    <div className="p-3 rounded-xl bg-[#121212] border border-[#262626]">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                          <Monitor className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Perfil a Vender ({linkedStats.availableCount}/{linkedStats.total} disponibles)</span>
                        </span>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                        {linkedStats.screens.map((slot) => {
                          const isAvail = slot.status === "available";
                          const isSelected = isAvail && saleForm.selectedScreenNumber === slot.screenNumber;
                          if (!isAvail) {
                            const takenBy = slot.status === "assigned" ? (slot.sellerName || "Vendedor") : (slot.customerName || "Owner");
                            return (
                              <button
                                key={slot.screenNumber}
                                type="button"
                                disabled
                                title={`Perfil #${slot.screenNumber} ya vendido (${takenBy})`}
                                className="p-2 rounded-lg border bg-zinc-800/75 border-zinc-700/60 text-zinc-500 opacity-65 cursor-not-allowed text-center flex flex-col items-center gap-0.5"
                              >
                                <span className="font-mono font-bold text-[11px]">P{slot.screenNumber}</span>
                                <span className="text-[9px] truncate w-full">{takenBy}</span>
                              </button>
                            );
                          }
                          return (
                            <button
                              key={slot.screenNumber}
                              type="button"
                              onClick={() => setSaleForm({ ...saleForm, selectedScreenNumber: slot.screenNumber })}
                              className={`p-2 rounded-lg border text-center transition flex flex-col items-center gap-0.5 ${isSelected
                                ? "bg-emerald-950/60 border-emerald-400 text-white shadow-sm"
                                : "bg-[#181818] border-emerald-500/30 text-zinc-200 hover:border-emerald-400"
                                }`}
                            >
                              <span className="font-mono font-bold text-[11px]">P{slot.screenNumber}</span>
                              <span className="text-[9px] text-emerald-400">Libre</span>
                            </button>
                          );
                        })}
                      </div>
                      {linkedStats.availableCount === 0 && (
                        <p className="text-[10px] text-amber-400 mt-1.5">
                          Todos los perfiles de esta cuenta ya están ocupados (en gris); se registrará la venta solo en el libro.
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Correo si es manual */}
                {saleForm.selectedAccountId === "manual" && (
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Correo o Identificador de Cuenta (Opcional)</label>
                    <input
                      type="text"
                      placeholder="ej: cliente.netflix@gmail.com"
                      value={saleForm.accountEmail}
                      onChange={(e) => setSaleForm({ ...saleForm, accountEmail: e.target.value })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500 font-mono"
                    />
                  </div>
                )}

                {/* Cliente & Contacto */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Nombre del Cliente / Comprador *</label>
                    <input
                      type="text"
                      required
                      placeholder="ej: Juan Pérez (En persona)"
                      value={saleForm.customerName}
                      onChange={(e) => setSaleForm({ ...saleForm, customerName: e.target.value })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">WhatsApp / Contacto (Opcional)</label>
                    <input
                      type="text"
                      placeholder="ej: +57 300 123 4567"
                      value={saleForm.customerContact}
                      onChange={(e) => setSaleForm({ ...saleForm, customerContact: e.target.value })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Método de Pago */}
                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Método de Pago</label>
                  <select
                    value={saleForm.paymentMethod}
                    onChange={(e) => setSaleForm({ ...saleForm, paymentMethod: e.target.value as any })}
                    className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="efectivo">Efectivo (Dinero en Mano)</option>
                    <option value="nequi">Nequi</option>
                    <option value="daviplata">Daviplata</option>
                    <option value="transferencia">Transferencia Bancaria</option>
                    <option value="binance">Binance / Cripto (USDT)</option>
                    <option value="otro">Otro Método</option>
                  </select>
                </div>

                {/* CÁLCULO FINANCIERO Y GANANCIA PERSONALIZADA */}
                <div className="p-3.5 rounded-xl bg-[#141414] border border-emerald-500/30">
                  <div className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                    <span>Finanzas de la Venta (Ganancia en Tiempo Real)</span>
                    <span className="text-zinc-400 text-[10px] lowercase">editable libremente</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] text-zinc-400 mb-1 font-medium">Costo Invertido ($)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={saleForm.costPrice}
                        onChange={(e) => {
                          const cost = Number(e.target.value) || 0;
                          const sale = Number(saleForm.salePrice) || 0;
                          setSaleForm({
                            ...saleForm,
                            costPrice: cost,
                            profit: Math.max(0, sale - cost)
                          });
                        }}
                        className="w-full bg-[#181818] border border-[#2f2f2f] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] text-zinc-400 mb-1 font-medium">Precio Cobrado ($)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={saleForm.salePrice}
                        onChange={(e) => {
                          const sale = Number(e.target.value) || 0;
                          const cost = Number(saleForm.costPrice) || 0;
                          setSaleForm({
                            ...saleForm,
                            salePrice: sale,
                            profit: Math.max(0, sale - cost)
                          });
                        }}
                        className="w-full bg-[#181818] border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-xs text-emerald-300 font-bold focus:outline-none focus:border-emerald-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] text-emerald-400 mb-1 font-bold">Ganancia Neta ($)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={saleForm.profit}
                        onChange={(e) => setSaleForm({ ...saleForm, profit: Number(e.target.value) || 0 })}
                        className="w-full bg-emerald-950/50 border border-emerald-500 rounded-lg px-2.5 py-1.5 text-xs text-emerald-300 font-black focus:outline-none focus:ring-1 focus:ring-emerald-400"
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-zinc-400 mt-2 flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5" />
                    <span>Ganancia = Cobrado - Costo. Si ya registraste el lote en Gastos Operativos, deja Costo en $0 para no descontarlo dos veces.</span>
                  </p>
                </div>

                {/* Notas */}
                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Notas / Detalles del Pedido (Opcional)</label>
                  <input
                    type="text"
                    placeholder="ej: Perfil 3, PIN 1234, entregado personalmente en oficina"
                    value={saleForm.notes}
                    onChange={(e) => setSaleForm({ ...saleForm, notes: e.target.value })}
                    className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="pt-3 border-t border-[#262626] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSaleId(null);
                      setIsSaleModalOpen(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#282828] hover:bg-[#383838] text-zinc-300 font-medium transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold shadow-lg shadow-emerald-950/40 flex items-center gap-1.5 transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{editingSaleId ? "Guardar Cambios" : "Guardar y Sumar Ganancia"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL REGISTRAR / EDITAR GASTO OPERATIVO */}
        {isExpenseModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
            <div className="bg-[#181818] border border-[#2e2e2e] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
              <div className="p-5 border-b border-[#282828] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/30">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base">
                      {editingExpenseId ? "Editar Registro de Gasto" : "Registrar Nuevo Gasto Operativo"}
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Este gasto se deducirá de las ganancias netas en tus balances y gráficas
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Cerrar modal de gasto"
                  onClick={() => setIsExpenseModalOpen(false)}
                  className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveExpense} className="p-5 space-y-4 text-xs">
                {/* Fecha y Categoría */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Fecha del Gasto</label>
                    <input
                      type="date"
                      required
                      value={expenseForm.date}
                      onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Categoría</label>
                    <select
                      value={expenseForm.category}
                      onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value as any })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                    >
                      <option value="proveedor">Proveedor de Cuentas / Lotes</option>
                      <option value="publicidad">Publicidad & Marketing</option>
                      <option value="servicios">Servicios / Hosting / Proxies</option>
                      <option value="comision">Comisiones a Vendedores</option>
                      <option value="operativo">Operativo / Oficina</option>
                      <option value="otro">Otro Gasto</option>
                    </select>
                  </div>
                </div>

                {/* Concepto / Título */}
                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Concepto o Descripción *</label>
                  <input
                    type="text"
                    required
                    placeholder="ej: Lote 10 cuentas Netflix Premium a proveedor mayorista"
                    value={expenseForm.title}
                    onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                    className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                  />
                </div>

                {/* Monto y Método de Pago */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Monto del Gasto ($) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="0.00"
                      value={expenseForm.amount || ""}
                      onChange={(e) => setExpenseForm({ ...expenseForm, amount: Number(e.target.value) })}
                      className="w-full bg-[#121212] border border-rose-500/50 rounded-xl px-3 py-2 text-rose-300 font-bold focus:outline-none focus:border-rose-500"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-300 mb-1">Método de Pago</label>
                    <select
                      value={expenseForm.paymentMethod}
                      onChange={(e) => setExpenseForm({ ...expenseForm, paymentMethod: e.target.value as any })}
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                    >
                      <option value="efectivo">Efectivo</option>
                      <option value="nequi">Nequi</option>
                      <option value="daviplata">Daviplata</option>
                      <option value="transferencia">Transferencia Bancaria</option>
                      <option value="binance">Binance (USDT / Cripto)</option>
                      <option value="otro">Otro</option>
                    </select>
                  </div>
                </div>

                {/* Proveedor / Beneficiario */}
                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Proveedor / Beneficiario (Opcional)</label>
                  <input
                    type="text"
                    placeholder="ej: MegaStream Proveedor, Meta Ads, Hostinger..."
                    value={expenseForm.supplier}
                    onChange={(e) => setExpenseForm({ ...expenseForm, supplier: e.target.value })}
                    className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                  />
                </div>

                {/* Notas */}
                <div>
                  <label className="block font-medium text-zinc-300 mb-1">Notas Adicionales (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Detalles sobre garantía, ID de transacción, etc."
                    value={expenseForm.notes}
                    onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
                    className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                  />
                </div>

                <p className="text-[10px] text-zinc-400 flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5" />
                  <span>Nota: Si ya ingresaste el costo mensual individual dentro de cada cuenta o venta, no vuelvas a cargar esa misma compra aquí.</span>
                </p>

                <div className="pt-3 border-t border-[#262626] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsExpenseModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#282828] hover:bg-[#383838] text-zinc-300 font-medium transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-bold shadow-lg shadow-rose-950/40 flex items-center gap-1.5 transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{editingExpenseId ? "Actualizar Gasto" : "Guardar Gasto"}</span>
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
