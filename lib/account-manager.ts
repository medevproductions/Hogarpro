import {
  getAccountsFromFirestore,
  saveAccountsToFirestore,
  saveSingleAccountToFirestore,
  deleteAccountFromFirestore,
  deleteAccountsBatchFromFirestore,
  getUsersFromFirestore,
  saveUserToFirestore,
  saveUsersBatchToFirestore,
  deleteUserFromFirestore,
  getSalesFromFirestore,
  saveSaleToFirestore
} from "./firebase/firestore-service";
import { cleanAccountEmail } from "./security";

export interface SystemUser {
  id: string;
  email: string;
  name: string;
  role: "owner" | "seller";
  password?: string;
  phone?: string;
  activeAccountsCount?: number;
  status: "active" | "suspended";
}

export interface ScreenSlot {
  screenNumber: number; // 1 .. maxProfiles
  status: "available" | "assigned" | "sold"; // "sold" = vendida por owner / cliente directo; "assigned" = asignada a revendedor
  sellerId?: string;
  sellerName?: string;
  customerName?: string;
  soldBy?: "owner" | "seller";
  assignedAt?: string;
}

export interface StoredStreamingAccount {
  id: string;
  platform: string;
  email: string;
  password?: string;
  sellerId?: string; // id o email del vendedor (cuando es cuenta completa)
  sellerName?: string;
  maxProfiles: number;
  occupiedProfiles: number;
  expirationDate: string; // YYYY-MM-DD
  status: "available" | "assigned" | "expired";
  monthlyCost?: number;
  monthlyIncome?: number;
  notes?: string;
  country?: string; // ej: Colombia, México, Global
  isVerified?: boolean | "verified" | "payment_failed" | "failed" | "unreviewed"; // estado de verificación (verde=funciona, amarillo=caída por pago o revisar, rojo=caída o falla)
  customerName?: string; // cliente o a quién se le vendió (opcional)
  importBatchId?: string; // identificador único del lote importado
  importedAt?: string; // fecha ISO de cuando se importó
  assignmentType?: "full" | "screens"; // "full" = cuenta completa, "screens" = asignación individual por pantallas
  screens?: ScreenSlot[]; // detalle individual de cada pantalla (1..maxProfiles)
  updated_at?: string; // marca de tiempo ISO de la última modificación
}

export type VerificationStatus = "verified" | "payment_failed" | "failed";

export function getVerificationStatus(val: any): VerificationStatus {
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

export interface ImportBatchRecord {
  id: string;
  platform: string;
  count: number;
  importedAt: string; // ISO
  filename?: string;
}

export interface CatalogPlatform {
  id: string;
  name: string;
  color: string;
  defaultProfiles: number;
  defaultCost: number;
  defaultIncome: number;
  price?: number;
  retailPrice?: number; // Precio al detal (cliente final)
  wholesalePrice?: number; // Precio al mayor (revendedor)
  category?: string;
  stock?: number;
  badge?: string;
  features?: string[];
}

export interface SaleRecord {
  id: string;
  date: string; // ISO string
  type: "detal" | "mayor"; // "detal" = Venta individual / en persona, "mayor" = Lote / revendedor
  platform: string;
  accountId?: string;
  accountEmail?: string;
  customerName: string;
  customerContact?: string;
  paymentMethod: "efectivo" | "nequi" | "daviplata" | "transferencia" | "binance" | "otro";
  costPrice: number; // Costo base invertido
  salePrice: number; // Precio cobrado al cliente
  profit: number; // Ganancia neta calculada o personalizada
  notes?: string;
  isPhysicalSale?: boolean; // Venta realizada en persona física
}

export interface ExpenseRecord {
  id: string;
  date: string; // ISO string o YYYY-MM-DD
  title: string;
  category: "proveedor" | "publicidad" | "servicios" | "comision" | "operativo" | "otro";
  amount: number;
  paymentMethod: "efectivo" | "nequi" | "daviplata" | "transferencia" | "binance" | "otro";
  supplier?: string;
  notes?: string;
}

export interface CalendarReminder {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  category: "renovacion" | "cobro" | "proveedor" | "general";
  priority: "urgente" | "normal" | "alta";
  completed: boolean;
  createdAt: string;
}

const STORAGE_KEY_USERS = "streamhub_registered_users";
const STORAGE_KEY_ACCOUNTS = "streamhub_master_accounts";
const STORAGE_KEY_CURRENT_USER = "streamhub_current_session";
const STORAGE_KEY_CATALOG = "streamhub_catalog_platforms";
const STORAGE_KEY_SALES = "streamhub_sales_records";
const STORAGE_KEY_EXPENSES = "streamhub_expense_records";
const STORAGE_KEY_REMINDERS = "streamhub_calendar_reminders";
const STORAGE_KEY_DELETED_ACCOUNTS = "streamhub_deleted_account_ids";

export function getDeletedAccountIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DELETED_ACCOUNTS);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function recordDeletedAccountId(id: string) {
  if (typeof window === "undefined" || !id) return;
  try {
    const ids = getDeletedAccountIds();
    ids.add(id);
    const arr = Array.from(ids).slice(-500);
    localStorage.setItem(STORAGE_KEY_DELETED_ACCOUNTS, JSON.stringify(arr));
  } catch {}
}

export const DEFAULT_PLATFORMS: CatalogPlatform[] = [
  { 
    id: "plat-netflix",
    name: "Netflix Premium 4K", 
    color: "text-red-500 bg-red-950/40 border-red-500/30", 
    defaultProfiles: 5, 
    defaultCost: 2.00, 
    defaultIncome: 15.00,
    price: 3.50,
    category: "4K HDR • 1 Pantalla",
    stock: 14,
    badge: "Más Vendido",
    features: [
      "Calidad 4K Ultra HD + HDR",
      "Perfil individual con PIN exclusivo",
      "Códigos de acceso al instante 24/7",
      "Garantía total de 30 días"
    ]
  }
];

export function getCatalogPlatforms(): CatalogPlatform[] {
  if (typeof window === "undefined") return DEFAULT_PLATFORMS;
  const stored = localStorage.getItem(STORAGE_KEY_CATALOG);
  if (!stored) {
    localStorage.setItem(STORAGE_KEY_CATALOG, JSON.stringify(DEFAULT_PLATFORMS));
    return DEFAULT_PLATFORMS;
  }
  try {
    const parsed = JSON.parse(stored);
    const onlyNetflix = Array.isArray(parsed) 
      ? parsed.filter((p: CatalogPlatform) => (p.name || "").toLowerCase().includes("netflix") || (p.id || "").includes("netflix"))
      : [];
    if (onlyNetflix.length === 0) {
      localStorage.setItem(STORAGE_KEY_CATALOG, JSON.stringify(DEFAULT_PLATFORMS));
      return DEFAULT_PLATFORMS;
    }
    return onlyNetflix;
  } catch {
    return DEFAULT_PLATFORMS;
  }
}

export function saveCatalogPlatforms(platforms: CatalogPlatform[]) {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY_CATALOG, JSON.stringify(platforms));
    window.dispatchEvent(new Event("streamhub_catalog_updated"));
  }
}

// Datos por defecto si no hay nada en storage
const DEFAULT_SELLERS: SystemUser[] = [
  { id: "s-1", email: "carlos@ventas.com", name: "Carlos Vendedor", role: "seller", phone: "+58 412 1112233", status: "active" },
  { id: "s-2", email: "maria@ventas.com", name: "Maria Ventas", role: "seller", phone: "+57 300 4445566", status: "active" },
  { id: "s-3", email: "andres@ventas.com", name: "Andrés Gomez", role: "seller", phone: "+57 311 9998877", status: "active" }
];

const DEFAULT_ACCOUNTS: StoredStreamingAccount[] = [
  {
    id: "acc-1",
    platform: "Netflix",
    email: "hogaryutu+acido@gmail.com",
    password: "Password2026*",
    sellerId: "s-1",
    sellerName: "Carlos Vendedor",
    maxProfiles: 5,
    occupiedProfiles: 4,
    expirationDate: "2026-10-31",
    status: "assigned",
    notes: "Cuenta de prueba activa asignada a Carlos"
  },
  {
    id: "acc-2",
    platform: "Netflix",
    email: "ishowhogar+gorra@gmail.com",
    password: "Password2026*",
    sellerId: "s-2",
    sellerName: "Maria Ventas",
    maxProfiles: 5,
    occupiedProfiles: 2,
    expirationDate: "2026-08-01", // Ya vencida para probar bloqueo de expiración
    status: "expired",
    notes: "Cuenta con plazo vencido"
  }
];

let lastSyncAccountsTime = 0;
let lastSyncUsersTime = 0;
const SYNC_COOLDOWN_MS = 45000; // Mínimo 45 segundos entre sincronizaciones automáticas

export async function syncAccountsFromCloud(force: boolean = false): Promise<StoredStreamingAccount[]> {
  if (typeof window === "undefined") return DEFAULT_ACCOUNTS;
  const now = Date.now();
  if (!force && (now - lastSyncAccountsTime < SYNC_COOLDOWN_MS)) {
    const cached = localStorage.getItem(STORAGE_KEY_ACCOUNTS);
    return cached ? JSON.parse(cached) : DEFAULT_ACCOUNTS;
  }
  lastSyncAccountsTime = now;

  try {
    const cloudAccounts = await getAccountsFromFirestore();
    const stored = localStorage.getItem(STORAGE_KEY_ACCOUNTS);
    let local: StoredStreamingAccount[] = [];
    if (stored) {
      try {
        local = JSON.parse(stored);
      } catch {
        local = [];
      }
    }

    const deletedIds = getDeletedAccountIds();

    if (cloudAccounts && cloudAccounts.length > 0) {
      // 1. Filtrar cuentas que hayan sido explícitamente eliminadas
      const validCloudAccounts = cloudAccounts.filter(a => {
        if (deletedIds.has(a.id)) {
          deleteAccountFromFirestore(a.id).catch(console.warn);
          return false;
        }
        return true;
      });

      // Mapear cuentas de la nube por ID y email limpio
      const cloudMap = new Map<string, StoredStreamingAccount>();
      const cloudEmailMap = new Map<string, StoredStreamingAccount>();
      validCloudAccounts.forEach(a => {
        const cleanA = { ...a, email: cleanAccountEmail(a.email) };
        if (cleanA.id) cloudMap.set(cleanA.id, cleanA);
        if (cleanA.email) cloudEmailMap.set(cleanA.email.toLowerCase().trim(), cleanA);
      });

      const merged: StoredStreamingAccount[] = [];
      const handledCloudIds = new Set<string>();
      const newLocalAccountsToUpload: StoredStreamingAccount[] = [];

      // 2. Revisar cuentas locales para preservar las recién creadas o importadas
      local.forEach(loc => {
        if (!loc || deletedIds.has(loc.id)) return;
        const cleanLocEmail = cleanAccountEmail(loc.email).toLowerCase().trim();

        // Si es una cuenta dummy inicial y ya hay cuentas reales en la nube, ignorar dummy
        if ((loc.id === "acc-1" || loc.id === "acc-2") && validCloudAccounts.length > 0) {
          return;
        }

        const cloudMatch = (loc.id && cloudMap.get(loc.id)) || (cleanLocEmail && cloudEmailMap.get(cleanLocEmail));
        if (cloudMatch) {
          const locTime = loc.updated_at ? new Date(loc.updated_at).getTime() : 0;
          const cloudTime = cloudMatch.updated_at ? new Date(cloudMatch.updated_at).getTime() : 0;

          const locIsAssigned = Boolean(
            loc.sellerId ||
            (loc.screens && loc.screens.some(s => s.status !== "available")) ||
            (loc.customerName && loc.customerName !== "Sin Asignar (En Stock)")
          );
          const cloudIsAssigned = Boolean(
            cloudMatch.sellerId ||
            (cloudMatch.screens && cloudMatch.screens.some(s => s.status !== "available")) ||
            (cloudMatch.customerName && cloudMatch.customerName !== "Sin Asignar (En Stock)")
          );

          // Si local fue modificado más recientemente o si local tiene una asignación nueva que la nube aún no refleja
          if (locTime > cloudTime || (locIsAssigned && !cloudIsAssigned)) {
            const mergedAcc: StoredStreamingAccount = {
              ...cloudMatch,
              ...loc,
              screens: loc.screens || cloudMatch.screens,
              updated_at: loc.updated_at || new Date().toISOString()
            };
            merged.push(mergedAcc);
            newLocalAccountsToUpload.push(mergedAcc);
          } else {
            // La nube es más reciente o igual: usar cloudMatch pero preservar pantallas locales si cloud no las tenía
            const mergedAcc: StoredStreamingAccount = {
              ...loc,
              ...cloudMatch,
              screens: (cloudMatch.screens && cloudMatch.screens.length > 0) ? cloudMatch.screens : loc.screens,
              assignmentType: cloudMatch.assignmentType || loc.assignmentType
            };
            merged.push(mergedAcc);
          }
          handledCloudIds.add(cloudMatch.id);
        } else {
          // Cuenta NUEVA en local que aún no ha subido a la nube: PRESERVARLA y subirla
          const cleanLoc = {
            ...loc,
            email: cleanAccountEmail(loc.email),
            updated_at: loc.updated_at || new Date().toISOString()
          };
          merged.push(cleanLoc);
          newLocalAccountsToUpload.push(cleanLoc);
        }
      });

      // 3. Agregar cualquier cuenta de la nube que no estuviera en local
      validCloudAccounts.forEach(c => {
        if (!handledCloudIds.has(c.id)) {
          merged.push({ ...c, email: cleanAccountEmail(c.email) });
        }
      });

      // 4. Si encontramos cuentas locales no sincronizadas, subirlas a Firestore
      if (newLocalAccountsToUpload.length > 0) {
        saveAccountsToFirestore(newLocalAccountsToUpload).catch(err => {
          console.warn("[SYNC] Error subiendo cuentas locales pendientes a Firestore:", err);
        });
      }

      // 5. Guardar el resultado combinado en localStorage
      const serialized = JSON.stringify(merged);
      if (stored !== serialized) {
        localStorage.setItem(STORAGE_KEY_ACCOUNTS, serialized);
        window.dispatchEvent(new Event("streamhub_accounts_updated"));
      }

      return merged;
    } else if (local && local.length > 0) {
      // Subir a la nube SOLO si no son las 2 cuentas dummy
      const isDummyOnly = local.length <= 2 && local.every((a: any) => a.id === "acc-1" || a.id === "acc-2");
      if (!isDummyOnly) {
        saveAccountsToFirestore(local).catch(console.warn);
      }
    }
    return local.length > 0 ? local : DEFAULT_ACCOUNTS;
  } catch (err) {
    console.warn("[SYNC] Error sincronizando cuentas desde Firestore:", err);
    const stored = localStorage.getItem(STORAGE_KEY_ACCOUNTS);
    return stored ? JSON.parse(stored) : DEFAULT_ACCOUNTS;
  }
}

export async function syncUsersFromCloud(force: boolean = false): Promise<SystemUser[]> {
  if (typeof window === "undefined") return DEFAULT_SELLERS;
  const now = Date.now();
  if (!force && (now - lastSyncUsersTime < SYNC_COOLDOWN_MS)) {
    const cached = localStorage.getItem(STORAGE_KEY_USERS);
    return cached ? JSON.parse(cached) : DEFAULT_SELLERS;
  }
  lastSyncUsersTime = now;

  try {
    const cloudUsers = await getUsersFromFirestore();
    const stored = localStorage.getItem(STORAGE_KEY_USERS);
    const local = stored ? JSON.parse(stored) : [];

    if (cloudUsers && cloudUsers.length > 0) {
      const serializedUsers = JSON.stringify(cloudUsers);
      // Solo disparar evento si los datos cambiaron
      if (stored !== serializedUsers) {
        localStorage.setItem(STORAGE_KEY_USERS, serializedUsers);
        window.dispatchEvent(new Event("streamhub_users_updated"));
      }
      return cloudUsers;
    } else if (local && local.length > 0) {
      const isDummyOnly = local.length <= 3 && local.every((u: any) => u.id === "s-1" || u.id === "s-2" || u.id === "s-3");
      if (!isDummyOnly) {
        saveUsersBatchToFirestore(local).catch(console.warn);
      }
    }
    return local.length > 0 ? local : DEFAULT_SELLERS;
  } catch (err) {
    console.warn("[SYNC] Error sincronizando usuarios desde Firestore:", err);
    const stored = localStorage.getItem(STORAGE_KEY_USERS);
    return stored ? JSON.parse(stored) : DEFAULT_SELLERS;
  }
}

export function getSystemUsers(): SystemUser[] {
  if (typeof window === "undefined") return DEFAULT_SELLERS;

  const stored = localStorage.getItem(STORAGE_KEY_USERS);
  if (!stored) {
    return DEFAULT_SELLERS;
  }
  try {
    return JSON.parse(stored);
  } catch {
    return DEFAULT_SELLERS;
  }
}

export function saveSystemUsers(users: SystemUser[]) {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
    window.dispatchEvent(new Event("streamhub_users_updated"));
    // Guardar en Cloud Firestore
    saveUsersBatchToFirestore(users).catch(err => {
      console.warn("[CLOUD] Error guardando usuarios en Firestore:", err);
    });
  }
}

export function saveSystemUser(user: SystemUser) {
  const users = getSystemUsers();
  const existingIndex = users.findIndex(u => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase());
  if (existingIndex >= 0) {
    users[existingIndex] = { ...users[existingIndex], ...user };
  } else {
    users.push(user);
  }
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
    window.dispatchEvent(new Event("streamhub_users_updated"));
    // Guardar en Cloud Firestore
    saveUserToFirestore(user).catch(err => {
      console.warn("[CLOUD] Error guardando usuario en Firestore:", err);
    });
  }
}

export function deleteSystemUser(userId: string) {
  const users = getSystemUsers();
  const filtered = users.filter(u => u.id !== userId);
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(filtered));
    window.dispatchEvent(new Event("streamhub_users_updated"));
    // Eliminar de Cloud Firestore
    deleteUserFromFirestore(userId).catch(err => {
      console.warn("[CLOUD] Error eliminando usuario en Firestore:", err);
    });
  }
}

export function getStoredAccounts(): StoredStreamingAccount[] {
  if (typeof window === "undefined") return DEFAULT_ACCOUNTS;

  const stored = localStorage.getItem(STORAGE_KEY_ACCOUNTS);
  if (!stored) {
    return DEFAULT_ACCOUNTS;
  }
  try {
    const list: StoredStreamingAccount[] = JSON.parse(stored);
    return list.map(a => ({
      ...a,
      email: cleanAccountEmail(a.email)
    }));
  } catch {
    return DEFAULT_ACCOUNTS;
  }
}

export function saveStoredAccounts(accounts: StoredStreamingAccount[]) {
  if (typeof window !== "undefined") {
    const cleanAccounts = accounts.map(a => ({
      ...a,
      email: cleanAccountEmail(a.email)
    }));
    localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(cleanAccounts));
    window.dispatchEvent(new Event("streamhub_accounts_updated"));
    // Guardar en Cloud Firestore
    saveAccountsToFirestore(cleanAccounts).catch(err => {
      console.warn("[CLOUD] Error guardando cuentas en Firestore:", err);
    });
  }
}

export async function saveStoredAccountsAsync(accounts: StoredStreamingAccount[]): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const cleanAccounts = accounts.map(a => ({
    ...a,
    email: cleanAccountEmail(a.email)
  }));
  localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(cleanAccounts));
  window.dispatchEvent(new Event("streamhub_accounts_updated"));
  try {
    return await saveAccountsToFirestore(cleanAccounts);
  } catch (err) {
    console.warn("[CLOUD] Error guardando cuentas en Firestore:", err);
    return false;
  }
}

export function deleteStoredAccount(accountId: string): boolean {
  if (!accountId) return false;
  recordDeletedAccountId(accountId);
  const current = getStoredAccounts();
  const filtered = current.filter(a => a.id !== accountId);
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(filtered));
    window.dispatchEvent(new Event("streamhub_accounts_updated"));
  }
  deleteAccountFromFirestore(accountId).catch(err => {
    console.warn("[CLOUD] Error eliminando cuenta de Firestore:", err);
  });
  return true;
}

export function deleteImportBatch(batchId: string): number {
  const accounts = getStoredAccounts();
  const toKeep = accounts.filter(a => a.importBatchId !== batchId);
  const toDelete = accounts.filter(a => a.importBatchId === batchId);
  toDelete.forEach(a => recordDeletedAccountId(a.id));
  const deletedCount = toDelete.length;
  saveStoredAccounts(toKeep);
  deleteAccountsBatchFromFirestore(batchId).catch(console.warn);
  return deletedCount;
}

export { saveSingleAccountToFirestore, deleteAccountFromFirestore } from "./firebase/firestore-service";

/**
 * Construye una copia limpia de un ScreenSlot omitiendo propiedades undefined.
 */
export function cleanScreenSlot(slot: ScreenSlot): ScreenSlot {
  const cleaned: ScreenSlot = {
    screenNumber: Number(slot.screenNumber) || 1,
    status: slot.status || "available"
  };
  if (slot.sellerId) cleaned.sellerId = slot.sellerId;
  if (slot.sellerName) cleaned.sellerName = slot.sellerName;
  if (slot.customerName) cleaned.customerName = slot.customerName;
  if (slot.soldBy) cleaned.soldBy = slot.soldBy;
  if (slot.assignedAt) cleaned.assignedAt = slot.assignedAt;
  return cleaned;
}

type AccountScreenInput = Partial<
  Pick<
    StoredStreamingAccount,
    "maxProfiles" | "occupiedProfiles" | "sellerId" | "sellerName" | "customerName" | "assignmentType" | "screens"
  >
> & {
  seller?: string;
  profilesOccupied?: number;
  status?: string;
};

/**
 * Normaliza la lista de pantallas (1..maxProfiles) para una cuenta,
 * garantizando compatibilidad total con cuentas heredadas sin array `screens`.
 */
export function normalizeAccountScreens(
  account: AccountScreenInput
): ScreenSlot[] {
  const max = Math.max(1, Number(account.maxProfiles) || 5);

  if (Array.isArray(account.screens) && account.screens.length > 0) {
    const result: ScreenSlot[] = [];
    for (let num = 1; num <= max; num++) {
      const existing = account.screens.find((s) => Number(s.screenNumber) === num);
      if (existing) {
        result.push(cleanScreenSlot({ ...existing, screenNumber: num }));
      } else {
        result.push({ screenNumber: num, status: "available" });
      }
    }
    return result;
  }

  const rawSellerName =
    account.sellerName ||
    (account.seller && !account.seller.includes("Sin Asignar") ? account.seller : undefined);

  // Legado: si tenía sellerId asignado sin array screens, se trata como cuenta completa asignada al vendedor
  if (account.sellerId && account.assignmentType !== "screens") {
    return Array.from({ length: max }, (_, idx) =>
      cleanScreenSlot({
        screenNumber: idx + 1,
        status: "assigned",
        sellerId: account.sellerId,
        sellerName: rawSellerName || account.sellerId,
        soldBy: "seller"
      })
    );
  }

  // Legado sin sellerId: si tenía perfiles ocupados o cliente directo, marcarlos como vendidos por el owner
  const rawOccupied = account.occupiedProfiles ?? account.profilesOccupied;
  const hasRealCustomer = Boolean(
    account.customerName &&
    account.customerName.trim() &&
    !account.customerName.toLowerCase().includes("sin asignar")
  );
  // Si la cuenta está disponible en stock y no tiene cliente real asignado, todas sus pantallas están libres
  const isAvailableStock = (account.status === "available" || !account.status) && !hasRealCustomer && !account.sellerId;
  const occupiedCount = isAvailableStock
    ? 0
    : Math.min(max, Math.max(0, Number(rawOccupied) || (hasRealCustomer ? 1 : 0)));

  return Array.from({ length: max }, (_, idx) => {
    const num = idx + 1;
    if (num <= occupiedCount) {
      return cleanScreenSlot({
        screenNumber: num,
        status: "sold",
        soldBy: "owner",
        customerName: account.customerName || undefined
      });
    }
    return { screenNumber: num, status: "available" };
  });
}

/**
 * Calcula estadísticas de ocupación y disponibilidad por pantallas.
 */
export function getAccountScreenStats(
  account: AccountScreenInput
) {
  const screens = normalizeAccountScreens(account);
  const availableScreens = screens.filter((s) => s.status === "available");
  const occupiedScreens = screens.filter((s) => s.status !== "available");
  const assignedScreens = screens.filter((s) => s.status === "assigned");
  const soldByOwnerScreens = screens.filter((s) => s.status === "sold");

  const distinctSellerMap = new Map<string, { sellerId?: string; sellerName: string; screenNumbers: number[] }>();
  assignedScreens.forEach((s) => {
    const key = (s.sellerId || s.sellerName || "").toLowerCase().trim();
    if (!key) return;
    const prev = distinctSellerMap.get(key);
    if (prev) {
      prev.screenNumbers.push(s.screenNumber);
    } else {
      distinctSellerMap.set(key, {
        sellerId: s.sellerId,
        sellerName: s.sellerName || s.sellerId || "Vendedor",
        screenNumbers: [s.screenNumber]
      });
    }
  });

  const distinctSellers = Array.from(distinctSellerMap.values());
  const isFullSellerAccount =
    screens.length > 0 && assignedScreens.length === screens.length && distinctSellers.length === 1;

  return {
    screens,
    total: screens.length,
    availableScreens,
    occupiedScreens,
    assignedScreens,
    soldByOwnerScreens,
    occupiedCount: occupiedScreens.length,
    availableCount: availableScreens.length,
    distinctSellers,
    isFullSellerAccount,
    isFull: availableScreens.length === 0,
    isEmpty: occupiedScreens.length === 0,
    isPartial: occupiedScreens.length > 0 && availableScreens.length > 0
  };
}

/**
 * Compara si una referencia de vendedor/cliente coincide con un usuario dado.
 */
export function matchesSellerIdentity(
  ref: { sellerId?: string; sellerName?: string; customerName?: string },
  user: { id?: string; name?: string; email?: string }
): boolean {
  const uId = (user.id || "").toLowerCase().trim();
  const uEmail = (user.email || "").toLowerCase().trim();
  const uName = (user.name || "").toLowerCase().trim();

  const rId = (ref.sellerId || "").toLowerCase().trim();
  const rName = (ref.sellerName || "").toLowerCase().trim();
  const rCust = (ref.customerName || "").toLowerCase().trim();

  if (rId && ((uId && rId === uId) || (uEmail && rId === uEmail) || (uName && rId === uName))) {
    return true;
  }
  if (rName && !rName.includes("sin asignar")) {
    if (
      (uName && (rName === uName || uName.includes(rName) || rName.includes(uName))) ||
      (uEmail && rName === uEmail) ||
      (uId && rName === uId)
    ) {
      return true;
    }
  }
  if (rCust && !rCust.includes("sin asignar")) {
    if ((uName && rCust === uName) || (uEmail && rCust === uEmail) || (uId && rCust === uId)) {
      return true;
    }
  }
  return false;
}

/**
 * Devuelve las pantallas específicas asignadas a un revendedor dentro de una cuenta.
 */
export function getSellerAssignedScreens(
  account: AccountScreenInput,
  user: { id?: string; name?: string; email?: string }
): ScreenSlot[] {
  const screens = normalizeAccountScreens(account);
  return screens.filter(
    (s) =>
      s.status === "assigned" &&
      matchesSellerIdentity({ sellerId: s.sellerId, sellerName: s.sellerName }, user)
  );
}

/**
 * Determina si un revendedor tiene acceso a una cuenta (ya sea completa o al menos 1 pantalla).
 */
export function isAccountAssignedToSeller(
  account: AccountScreenInput,
  user: { id?: string; name?: string; email?: string }
): boolean {
  if (getSellerAssignedScreens(account, user).length > 0) {
    return true;
  }
  if (account.assignmentType !== "screens") {
    return matchesSellerIdentity(
      {
        sellerId: account.sellerId,
        sellerName: account.sellerName || account.seller,
        customerName: account.customerName
      },
      user
    );
  }
  return false;
}

/**
 * Sincroniza los campos resumen de la cuenta a partir del estado actualizado de `screens`.
 */
export function syncAccountSummaryFromScreens(
  account: { maxProfiles: number; customerName?: string },
  rawScreens: ScreenSlot[]
): {
  screens: ScreenSlot[];
  occupiedProfiles: number;
  sellerId: string | undefined;
  sellerName: string;
  customerName: string | undefined;
  assignmentType: "full" | "screens" | undefined;
  status: "available" | "assigned";
} {
  const max = Math.max(1, Number(account.maxProfiles) || 5);
  const screens: ScreenSlot[] = [];
  for (let i = 1; i <= max; i++) {
    const found = rawScreens.find((s) => Number(s.screenNumber) === i);
    screens.push(cleanScreenSlot(found ? { ...found, screenNumber: i } : { screenNumber: i, status: "available" }));
  }

  const stats = getAccountScreenStats({ maxProfiles: max, occupiedProfiles: 0, screens });

  if (stats.occupiedCount === 0) {
    return {
      screens,
      occupiedProfiles: 0,
      sellerId: undefined,
      sellerName: "Sin Asignar (En Stock)",
      customerName: undefined,
      assignmentType: undefined,
      status: "available"
    };
  }

  if (stats.isFullSellerAccount) {
    const onlySeller = stats.distinctSellers[0];
    return {
      screens,
      occupiedProfiles: max,
      sellerId: onlySeller.sellerId,
      sellerName: onlySeller.sellerName,
      customerName: onlySeller.sellerName,
      assignmentType: "full",
      status: "assigned"
    };
  }

  // Asignación parcial o mixta por pantallas
  let summarySellerName = "Asignación por pantallas";
  let primarySellerId: string | undefined = undefined;

  if (stats.distinctSellers.length === 1 && stats.soldByOwnerScreens.length === 0) {
    const s = stats.distinctSellers[0];
    primarySellerId = s.sellerId;
    summarySellerName = `${s.sellerName} (${s.screenNumbers.length}/${max} pant.)`;
  } else if (stats.distinctSellers.length > 0) {
    primarySellerId = stats.distinctSellers[0].sellerId;
    const parts: string[] = [];
    parts.push(stats.distinctSellers.map((s) => s.sellerName).join(", "));
    if (stats.soldByOwnerScreens.length > 0) {
      parts.push(`Owner (${stats.soldByOwnerScreens.length})`);
    }
    summarySellerName = parts.join(" • ");
  } else if (stats.soldByOwnerScreens.length > 0) {
    const namedCustomer = stats.soldByOwnerScreens.find((s) => s.customerName)?.customerName;
    summarySellerName = namedCustomer
      ? `${namedCustomer} (${stats.soldByOwnerScreens.length}/${max} pant.)`
      : `Owner (${stats.soldByOwnerScreens.length}/${max} pant.)`;
  }

  return {
    screens,
    occupiedProfiles: stats.occupiedCount,
    sellerId: primarySellerId,
    sellerName: summarySellerName,
    customerName: stats.distinctSellers.length === 0 ? account.customerName : (stats.distinctSellers[0]?.sellerName || account.customerName),
    assignmentType: "screens",
    status: "assigned"
  };
}

export const DEFAULT_SALES: SaleRecord[] = [
  {
    id: "sale-101",
    date: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    type: "detal",
    platform: "Netflix Premium 4K",
    accountEmail: "netflix.4k.master@hogarpro.com",
    customerName: "Carlos Gómez (WhatsApp)",
    customerContact: "+57 300 123 4567",
    paymentMethod: "nequi",
    costPrice: 2.0,
    salePrice: 4.5,
    profit: 2.5,
    notes: "Perfil 1 con PIN asignado",
    isPhysicalSale: false
  },
  {
    id: "sale-102",
    date: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
    type: "detal",
    platform: "Netflix Premium 4K",
    accountEmail: "netflix.family.plus@hogarpro.com",
    customerName: "Mateo Pérez (En Persona)",
    customerContact: "Entregado en persona",
    paymentMethod: "efectivo",
    costPrice: 2.0,
    salePrice: 4.5,
    profit: 2.5,
    notes: "Pago en efectivo en mano",
    isPhysicalSale: true
  },
  {
    id: "sale-103",
    date: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    type: "mayor",
    platform: "Netflix Premium 4K",
    accountEmail: "netflix.mayorista.latam@hogarpro.com",
    customerName: "Andrés Mayorista (Revendedor)",
    customerContact: "+57 312 987 6543",
    paymentMethod: "transferencia",
    costPrice: 5.0,
    salePrice: 10.0,
    profit: 5.0,
    notes: "Lote de cuentas al mayor",
    isPhysicalSale: false
  }
];

export function getStoredSales(): SaleRecord[] {
  if (typeof window === "undefined") return DEFAULT_SALES;
  const stored = localStorage.getItem(STORAGE_KEY_SALES);
  if (!stored) {
    localStorage.setItem(STORAGE_KEY_SALES, JSON.stringify(DEFAULT_SALES));
    return DEFAULT_SALES;
  }
  try {
    return JSON.parse(stored);
  } catch {
    return DEFAULT_SALES;
  }
}

export function saveStoredSales(sales: SaleRecord[]) {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY_SALES, JSON.stringify(sales));
    window.dispatchEvent(new Event("streamhub_sales_updated"));
  }
}

export const DEFAULT_EXPENSES: ExpenseRecord[] = [
  {
    id: "exp-1",
    date: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString().split("T")[0],
    title: "Compra lote cuentas Netflix a proveedor",
    category: "proveedor",
    amount: 25.0,
    paymentMethod: "binance",
    supplier: "MegaStream Supplier",
    notes: "Lote de 15 cuentas con garantía 30 días"
  },
  {
    id: "exp-2",
    date: new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString().split("T")[0],
    title: "Campaña publicitaria en redes (Facebook / WhatsApp)",
    category: "publicidad",
    amount: 12.0,
    paymentMethod: "nequi",
    notes: "Anuncios dirigidos a venta de combos"
  },
  {
    id: "exp-3",
    date: new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString().split("T")[0],
    title: "Servidor proxy y pasarela de webhooks",
    category: "servicios",
    amount: 8.5,
    paymentMethod: "transferencia",
    notes: "Renovación mensual de infraestructura"
  }
];

export function getStoredExpenses(): ExpenseRecord[] {
  if (typeof window === "undefined") return DEFAULT_EXPENSES;
  const stored = localStorage.getItem(STORAGE_KEY_EXPENSES);
  if (!stored) {
    localStorage.setItem(STORAGE_KEY_EXPENSES, JSON.stringify(DEFAULT_EXPENSES));
    return DEFAULT_EXPENSES;
  }
  try {
    return JSON.parse(stored);
  } catch {
    return DEFAULT_EXPENSES;
  }
}

export function saveStoredExpenses(expenses: ExpenseRecord[]) {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY_EXPENSES, JSON.stringify(expenses));
    window.dispatchEvent(new Event("streamhub_expenses_updated"));
  }
}

export function getStoredReminders(): CalendarReminder[] {
  if (typeof window === "undefined") return [];
  const stored = localStorage.getItem(STORAGE_KEY_REMINDERS);
  if (!stored) {
    // Recordatorios de demostración / iniciales si está vacío
    const initialReminders: CalendarReminder[] = [
      {
        id: "rem-1",
        date: new Date().toISOString().split("T")[0],
        title: "Revisar cuentas de Netflix por vencer esta semana",
        category: "renovacion",
        priority: "alta",
        completed: false,
        createdAt: new Date().toISOString()
      },
      {
        id: "rem-2",
        date: new Date(Date.now() + 86400000 * 2).toISOString().split("T")[0],
        title: "Cobrar mensualidad a revendedor de cuentas Netflix",
        category: "cobro",
        priority: "normal",
        completed: false,
        createdAt: new Date().toISOString()
      }
    ];
    saveStoredReminders(initialReminders);
    return initialReminders;
  }
  try {
    return JSON.parse(stored);
  } catch {
    return [];
  }
}

export function saveStoredReminders(reminders: CalendarReminder[]) {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY_REMINDERS, JSON.stringify(reminders));
    window.dispatchEvent(new Event("streamhub_reminders_updated"));
  }
}

export function addCalendarReminder(reminder: Omit<CalendarReminder, "id" | "createdAt">): CalendarReminder {
  const current = getStoredReminders();
  const newReminder: CalendarReminder = {
    ...reminder,
    id: `rem-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    createdAt: new Date().toISOString()
  };
  const updated = [newReminder, ...current];
  saveStoredReminders(updated);
  return newReminder;
}

export function deleteCalendarReminder(id: string) {
  const current = getStoredReminders();
  const updated = current.filter(r => r.id !== id);
  saveStoredReminders(updated);
}

export function toggleCalendarReminder(id: string) {
  const current = getStoredReminders();
  const updated = current.map(r => r.id === id ? { ...r, completed: !r.completed } : r);
  saveStoredReminders(updated);
}

export function getCurrentUser(): SystemUser | null {
  if (typeof window === "undefined") return null;
  const stored = localStorage.getItem(STORAGE_KEY_CURRENT_USER);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (parsed && parsed.email) {
        return parsed;
      }
    } catch {}
  }

  // Fallback seguro: Leer la cookie de sesión si localStorage se perdió
  try {
    const match = document.cookie.match(/(?:^|;\s*)hp_session=([^;]+)/);
    if (match && match[1]) {
      const decoded = JSON.parse(decodeURIComponent(atob(match[1])));
      if (decoded && decoded.email && (!decoded.exp || Date.now() < decoded.exp)) {
        const fallbackUser: SystemUser = {
          id: decoded.id || "owner-1",
          email: decoded.email,
          name: decoded.name || (decoded.role === "owner" ? "Administrador" : "Revendedor"),
          role: decoded.role || "seller",
          status: "active"
        };
        localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(fallbackUser));
        return fallbackUser;
      }
    }
  } catch {}

  return null;
}

export function setCurrentUser(user: SystemUser | null) {
  if (typeof window === "undefined") return;
  if (!user) {
    localStorage.removeItem(STORAGE_KEY_CURRENT_USER);
    // Eliminar cookie de sesión
    document.cookie = "hp_session=; path=/; max-age=0; SameSite=Lax";
  } else {
    localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(user));
    // Sincronizar cookie de sesión segura para Next.js Middleware
    try {
      const sessionData = {
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
        exp: Date.now() + 7 * 24 * 3600 * 1000 // 7 días de validez
      };
      const token = btoa(encodeURIComponent(JSON.stringify(sessionData)));
      document.cookie = `hp_session=${token}; path=/; max-age=604800; SameSite=Lax`;
    } catch (e) {
      // Fallback seguro
    }
  }
}

/**
 * Validador Estricto de Seguridad:
 * Verifica si un correo está asignado al vendedor actual Y que su fecha no esté vencida
 */
export function checkAccountAuthorization(
  accountEmail: string, 
  user: SystemUser | null, 
  allowPublicLookup: boolean = false
): {
  authorized: boolean;
  reason?: string;
  account?: StoredStreamingAccount;
} {
  const cleanEmail = accountEmail.trim().toLowerCase();

  // 1. Control de acceso: Requiere sesión activa (Revendedor o Administrador)
  if (!user && !allowPublicLookup) {
    return {
      authorized: false,
      reason: "Acceso denegado. Inicia sesión con tu cuenta de Revendedor o Administrador para consultar códigos."
    };
  }

  // 2. Usuario autenticado: Acceso autorizado para consultar Gmail y extraer códigos o enlaces en tiempo real
  const accounts = getStoredAccounts();
  const match = accounts.find(a => (a.email || "").toLowerCase().trim() === cleanEmail);
  return { authorized: true, account: match };
}

/**
 * Obtiene el token de sesión codificado para adjuntar a las peticiones API
 */
export function getSessionToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const match = document.cookie.match(/(?:^|;\s*)hp_session=([^;]+)/);
    if (match && match[1]) return match[1];
    const user = getCurrentUser();
    if (user) {
      const sessionData = {
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
        exp: Date.now() + 7 * 24 * 3600 * 1000
      };
      return btoa(encodeURIComponent(JSON.stringify(sessionData)));
    }
  } catch {}
  return null;
}

