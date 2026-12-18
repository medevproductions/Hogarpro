import { 
  collection, 
  query, 
  where, 
  orderBy, 
  limit, 
  getDocs, 
  addDoc, 
  updateDoc, 
  setDoc,
  deleteDoc,
  writeBatch,
  doc, 
  serverTimestamp 
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "./config";
import type { StoredStreamingAccount, SystemUser, SaleRecord, ExpenseRecord } from "@/lib/account-manager";
import { parseIgnoredCodes } from "@/lib/code-query-filters";

export interface FirestoreCodeRequest {
  id?: string;
  account_email: string;
  action_type: string;
  extracted_code?: string;
  status: "pendiente" | "completado" | "expirado";
  service?: string;
  raw_subject?: string;
  raw_body?: string;
  created_at: string;
  updated_at: string;
}

const COLLECTION_NAME = "code_requests";
const COLLECTION_ACCOUNTS = "streaming_accounts";
const COLLECTION_USERS = "system_users";
const COLLECTION_SALES = "sales_records";
const COLLECTION_EXPENSES = "expense_records";

/**
 * Guarda o actualiza un código recibido en Firestore
 */
export async function saveIncomingCodeToFirestore(payload: {
  account_email: string;
  extracted_code: string;
  action_type: string;
  raw_subject?: string;
  raw_body?: string;
}): Promise<{ success: boolean; id?: string; error?: string }> {
  if (!db || !isFirebaseConfigured()) {
    return { success: false, error: "Servicio de base de datos no disponible temporalmente." };
  }

  try {
    const cleanEmail = payload.account_email.toLowerCase().trim();
    const rawCode = (payload.extracted_code || "").trim();

    const rawPayAction = (payload.action_type || "").toLowerCase().trim();
    const isResetSave =
      rawPayAction === "reset_password" ||
      rawPayAction === "reset-password" ||
      rawPayAction === "clave" ||
      rawPayAction === "password" ||
      rawPayAction === "reset" ||
      rawPayAction === "restablecer";
    const isNonRootBrowseAllowed = isResetSave && !/^https?:\/\/[^\/?#]+\/browse\b/i.test(rawCode);

    // Descartar si el código contiene URL_LOGO o enlaces inválidos de navegación
    if (rawCode.includes("URL_LOGO") || (!isNonRootBrowseAllowed && rawCode.includes("/browse?"))) {
      return { success: false, error: "Enlace descartado por ser logotipo o URL no transaccional" };
    }

    const reqsRef = collection(db, COLLECTION_NAME);

    // Buscar si hay una solicitud pendiente para este correo
    const q = query(
      reqsRef,
      where("account_email", "==", cleanEmail)
    );

    const snapshot = await getDocs(q);

    if (!snapshot.empty) {
      // Buscar solicitudes exclusivamente en estado 'pendiente' para no sobreescribir consultas anteriores de otras acciones
      const matchingPending = snapshot.docs
        .filter(d => {
          const data = d.data();
          const recA = (data.action_type || "").toLowerCase();
          const payA = (payload.action_type || "").toLowerCase();
          const isResetAlias = (val: string) =>
            val === "reset_password" || val === "reset-password" || val === "clave" || val === "password" || val === "reset" || val === "restablecer" || val === "cambiar clave" || val === "cambiar_clave" || val === "restablecer_contrasena";
          const matchesAction = !recA || recA === payA ||
            ((recA === "actualizar" || recA === "actualizar_hogar" || recA === "hogar" || recA === "household") &&
             (payA === "actualizar" || payA === "actualizar_hogar" || payA === "hogar" || payA === "household")) ||
            (isResetAlias(recA) && isResetAlias(payA));
          return data.status === "pendiente" && matchesAction;
        })
        .sort((a, b) => {
          const timeA = new Date(a.data().updated_at || a.data().created_at || 0).getTime();
          const timeB = new Date(b.data().updated_at || b.data().created_at || 0).getTime();
          return timeB - timeA;
        });

      if (matchingPending.length > 0) {
        const pendingDoc = matchingPending[0];
        const data = pendingDoc.data();

        await updateDoc(doc(db, COLLECTION_NAME, pendingDoc.id), {
          extracted_code: payload.extracted_code,
          status: "completado",
          action_type: payload.action_type || data.action_type || "login_code",
          raw_subject: payload.raw_subject || "",
          raw_body: payload.raw_body || "",
          updated_at: new Date().toISOString()
        });

        return { success: true, id: pendingDoc.id };
      }
    }

    // Si no había solicitud pendiente, crear nuevo documento
    const newDoc = await addDoc(reqsRef, {
      account_email: cleanEmail,
      extracted_code: payload.extracted_code,
      action_type: payload.action_type || "login_code",
      status: "completado",
      raw_subject: payload.raw_subject || "",
      raw_body: payload.raw_body || "",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    });

    return { success: true, id: newDoc.id };
  } catch (error: any) {
    console.error("[FIRESTORE] Error guardando código:", error);
    return { success: false, error: error.message };
  }
}

/**
 * Consulta solicitudes pendientes en los últimos X minutos
 */
export async function getPendingCodeRequestsFirestore(minutes: number = 15): Promise<FirestoreCodeRequest[]> {
  if (!db || !isFirebaseConfigured()) {
    return [];
  }

  try {
    const thresholdMs = Date.now() - minutes * 60 * 1000;
    const reqsRef = collection(db, COLLECTION_NAME);

    // Consulta simple por estado (no requiere índice compuesto)
    const q = query(
      reqsRef,
      where("status", "==", "pendiente")
    );

    const snapshot = await getDocs(q);
    return snapshot.docs
      .map(d => ({ id: d.id, ...d.data() } as FirestoreCodeRequest))
      .filter(d => new Date(d.created_at || 0).getTime() >= thresholdMs)
      .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
      .slice(0, 10);
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia consultando pendientes:", error?.message);
    return [];
  }
}

/**
 * Consulta el código más reciente de una cuenta en Firestore
 */
export async function getRecentCodeFromFirestore(
  accountEmail: string,
  actionType?: string,
  options?: { ignoreCode?: string; ignoreCodes?: string | string[]; minTimestamp?: number }
): Promise<FirestoreCodeRequest | null> {
  if (!db || !isFirebaseConfigured()) {
    return null;
  }

  try {
    const cleanEmail = accountEmail.toLowerCase().trim();
    const reqsRef = collection(db, COLLECTION_NAME);

    // Consulta por correo (no requiere índice compuesto)
    const q = query(
      reqsRef,
      where("account_email", "==", cleanEmail)
    );

    const snapshot = await getDocs(q);
    if (snapshot.empty) return null;

    const now = Date.now();
    const resetAliases = new Set(["reset_password", "reset-password", "clave", "password", "reset", "restablecer", "cambiar clave", "cambiar_clave", "restablecer_contrasena"]);
    const rawReqLower = (actionType || "").toLowerCase().trim();
    const isResetReq = resetAliases.has(rawReqLower);
    const isLinkReq = actionType === "actualizar_hogar" || actionType === "acceso_temporal" || isResetReq;
    const MAX_AGE_MS = isLinkReq ? (24 * 60 * 60 * 1000) : (15 * 60 * 1000);
    const rawIgnoreCodes = Array.isArray(options?.ignoreCodes)
      ? options.ignoreCodes.join(",")
      : options?.ignoreCodes;
    const ignoredSet = parseIgnoredCodes(options?.ignoreCode, rawIgnoreCodes);
    const minTimestamp = options?.minTimestamp && Number.isFinite(options.minTimestamp) ? options.minTimestamp : 0;

    const sorted = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() } as FirestoreCodeRequest))
      .sort((a, b) => {
        const timeA = new Date(a.updated_at || a.created_at || 0).getTime();
        const timeB = new Date(b.updated_at || b.created_at || 0).getTime();
        return timeB - timeA;
      });

    const matched = sorted.find(r => {
      if (!r.extracted_code || r.status !== "completado") return false;
      const codeStr = String(r.extracted_code).trim();

      if (ignoredSet.has(codeStr)) {
        return false;
      }

      // Descartar logotipos de Netflix o navegación general
      if (codeStr.includes("URL_LOGO") || (!isResetReq && codeStr.includes("/browse?"))) {
        return false;
      }

      // Solo aceptar si la acción solicitada coincide con la acción del registro (soporta aliases)
      if (isResetReq && !r.action_type) {
        return false;
      }
      if (actionType && actionType !== "auto" && r.action_type) {
        const reqA = actionType.toLowerCase().replace(/_/g, "");
        const recA = r.action_type.toLowerCase().replace(/_/g, "");
        const recLower = r.action_type.toLowerCase().trim();
        const isReqHogar = reqA === "actualizar" || reqA === "actualizarhogar" || reqA === "hogar" || reqA === "household";
        const isRecHogar = recA === "actualizar" || recA === "actualizarhogar" || recA === "hogar" || recA === "household" || recA.includes("primarylocation") || recA.includes("updatehousehold");
        const matches = reqA === recA ||
          (isReqHogar && isRecHogar) ||
          (isResetReq && resetAliases.has(recLower)) ||
          (reqA.includes("hogar") && recA.includes("actualizar")) ||
          (reqA.includes("actualizar") && recA.includes("hogar")) ||
          (reqA.includes("temporal") && recA.includes("temporal")) ||
          (reqA.includes("login") && recA.includes("login")) ||
          (reqA.includes("verific") && recA.includes("verific")) ||
          (reqA.includes("pass") && recA.includes("pass")) ||
          (reqA.includes("clave") && recA.includes("pass"));
        if (!matches) return false;
      }

      // Validación estricta por tipo de acción
      if (actionType === "login_code" && !/^\d{4}$/.test(codeStr)) return false;
      if (actionType === "verification_code" && !/^\d{6}$/.test(codeStr)) return false;
      if ((actionType === "actualizar_hogar" || actionType === "acceso_temporal" || isResetReq) && !/^https?:\/\//i.test(codeStr)) {
        return false;
      }

      const timeStr = r.updated_at || r.created_at;
      if (timeStr) {
        const ts = new Date(timeStr).getTime();
        const age = now - ts;
        if (age > MAX_AGE_MS) return false; // Descartar códigos expirados
        if (minTimestamp > 0 && ts <= minTimestamp) return false;
      }
      return true;
    });

    return matched || null;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia consultando código reciente:", error?.message);
    return null;
  }
}

/**
 * Inserta una nueva solicitud pendiente en Firestore
 */
export async function createPendingCodeRequestFirestore(payload: {
  account_email: string;
  action_type: string;
  service?: string;
}): Promise<{ success: boolean; id?: string }> {
  if (!db || !isFirebaseConfigured()) {
    return { success: false };
  }

  try {
    const cleanEmail = payload.account_email.toLowerCase().trim();
    const docRef = await addDoc(collection(db, COLLECTION_NAME), {
      account_email: cleanEmail,
      action_type: payload.action_type,
      service: payload.service || "all",
      status: "pendiente",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    });

    return { success: true, id: docRef.id };
  } catch (error) {
    console.warn("[FIRESTORE] Advertencia creando pendiente:", error);
    return { success: false };
  }
}

// ==========================================
// CUENTAS DE STREAMING (streaming_accounts)
// ==========================================

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const clean: Record<string, any> = {};
    Object.entries(value as Record<string, any>).forEach(([k, v]) => {
      if (v !== undefined) {
        clean[k] = stripUndefinedDeep(v);
      }
    });
    return clean as T;
  }
  return value;
}

function buildFirestoreAccountPayload(acc: StoredStreamingAccount, docId: string) {
  const cleaned = stripUndefinedDeep(acc) as Record<string, any>;
  // Campos anulables explícitos para que merge:true limpie valores anteriores cuando se desasigna
  cleaned.id = docId;
  cleaned.sellerId = acc.sellerId ?? null;
  cleaned.sellerName = acc.sellerName ?? null;
  cleaned.customerName = acc.customerName ?? null;
  cleaned.assignmentType = acc.assignmentType ?? null;
  cleaned.screens = Array.isArray(acc.screens) ? stripUndefinedDeep(acc.screens) : null;
  cleaned.updated_at = acc.updated_at || new Date().toISOString();
  return cleaned;
}

export async function getAccountsFromFirestore(): Promise<StoredStreamingAccount[]> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured()) return [];
  try {
    const colRef = collection(firestore, COLLECTION_ACCOUNTS);
    const snap = await getDocs(colRef);
    if (snap.empty) return [];
    return snap.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        sellerId: data.sellerId || undefined,
        sellerName: data.sellerName || undefined,
        customerName: data.customerName || undefined,
        assignmentType: data.assignmentType || undefined,
        screens: Array.isArray(data.screens) ? data.screens : undefined,
        updated_at: data.updated_at || undefined,
        email: (data.email || "").trim()
      } as StoredStreamingAccount;
    });
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia consultando streaming_accounts:", error?.message);
    return [];
  }
}

export async function saveAccountsToFirestore(accounts: StoredStreamingAccount[]): Promise<boolean> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !accounts || accounts.length === 0) return false;
  try {
    const BATCH_SIZE = 450;
    for (let i = 0; i < accounts.length; i += BATCH_SIZE) {
      const batch = writeBatch(firestore);
      const chunk = accounts.slice(i, i + BATCH_SIZE);
      chunk.forEach(acc => {
        const docId = acc.id || `acc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        const docRef = doc(firestore, COLLECTION_ACCOUNTS, docId);
        batch.set(docRef, buildFirestoreAccountPayload(acc, docId), { merge: true });
      });
      await batch.commit();
    }
    return true;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia guardando streaming_accounts:", error?.message);
    return false;
  }
}

export async function saveSingleAccountToFirestore(account: StoredStreamingAccount): Promise<boolean> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !account) return false;
  try {
    const docId = account.id || `acc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const docRef = doc(firestore, COLLECTION_ACCOUNTS, docId);
    await setDoc(docRef, buildFirestoreAccountPayload(account, docId), { merge: true });
    return true;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia guardando cuenta individual:", error?.message);
    return false;
  }
}

export async function deleteAccountFromFirestore(accountId: string): Promise<boolean> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !accountId) return false;
  try {
    await deleteDoc(doc(firestore, COLLECTION_ACCOUNTS, accountId));
    return true;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia eliminando cuenta:", error?.message);
    return false;
  }
}

export async function deleteAccountsBatchFromFirestore(batchId: string): Promise<number> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !batchId) return 0;
  try {
    const colRef = collection(firestore, COLLECTION_ACCOUNTS);
    const q = query(colRef, where("importBatchId", "==", batchId));
    const snap = await getDocs(q);
    if (snap.empty) return 0;
    
    const batch = writeBatch(firestore);
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    return snap.docs.length;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia eliminando lote de cuentas:", error?.message);
    return 0;
  }
}

// ==========================================
// REVENDEDORES Y USUARIOS (system_users)
// ==========================================

export async function getUsersFromFirestore(): Promise<SystemUser[]> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured()) return [];
  try {
    const colRef = collection(firestore, COLLECTION_USERS);
    const snap = await getDocs(colRef);
    if (snap.empty) return [];
    return snap.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data
      } as SystemUser;
    });
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia consultando system_users:", error?.message);
    return [];
  }
}

export async function saveUserToFirestore(user: SystemUser): Promise<boolean> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !user) return false;
  try {
    const docId = user.id || `s-${Date.now().toString().slice(-4)}`;
    const docRef = doc(firestore, COLLECTION_USERS, docId);
    await setDoc(docRef, { ...user, id: docId, updated_at: new Date().toISOString() }, { merge: true });
    return true;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia guardando usuario:", error?.message);
    return false;
  }
}

export async function saveUsersBatchToFirestore(users: SystemUser[]): Promise<boolean> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !users || users.length === 0) return false;
  try {
    const batch = writeBatch(firestore);
    users.forEach(u => {
      const docId = u.id || `s-${Date.now().toString().slice(-4)}`;
      const docRef = doc(firestore, COLLECTION_USERS, docId);
      batch.set(docRef, { ...u, id: docId, updated_at: new Date().toISOString() }, { merge: true });
    });
    await batch.commit();
    return true;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia guardando lote de usuarios:", error?.message);
    return false;
  }
}

export async function deleteUserFromFirestore(userId: string): Promise<boolean> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !userId) return false;
  try {
    await deleteDoc(doc(firestore, COLLECTION_USERS, userId));
    return true;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia eliminando usuario:", error?.message);
    return false;
  }
}

// ==========================================
// REGISTROS DE VENTAS (sales_records)
// ==========================================

export async function getSalesFromFirestore(): Promise<SaleRecord[]> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured()) return [];
  try {
    const colRef = collection(firestore, COLLECTION_SALES);
    const snap = await getDocs(colRef);
    if (snap.empty) return [];
    return snap.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data
      } as SaleRecord;
    });
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia consultando sales_records:", error?.message);
    return [];
  }
}

export async function saveSaleToFirestore(sale: SaleRecord): Promise<boolean> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !sale) return false;
  try {
    const docId = sale.id || `sale-${Date.now()}`;
    const docRef = doc(firestore, COLLECTION_SALES, docId);
    const cleaned = Object.fromEntries(
      Object.entries({ ...sale, id: docId, updated_at: new Date().toISOString() }).filter(([, v]) => v !== undefined)
    );
    await setDoc(docRef, cleaned, { merge: true });
    return true;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia guardando venta:", error?.message);
    return false;
  }
}

export async function deleteSaleFromFirestore(saleId: string): Promise<boolean> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !saleId) return false;
  try {
    await deleteDoc(doc(firestore, COLLECTION_SALES, saleId));
    return true;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia eliminando venta:", error?.message);
    return false;
  }
}

// ==========================================
// REGISTROS DE GASTOS (expense_records)
// ==========================================

export async function getExpensesFromFirestore(): Promise<ExpenseRecord[]> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured()) return [];
  try {
    const colRef = collection(firestore, COLLECTION_EXPENSES);
    const snap = await getDocs(colRef);
    if (snap.empty) return [];
    return snap.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data
      } as ExpenseRecord;
    });
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia consultando expense_records:", error?.message);
    return [];
  }
}

export async function saveExpenseToFirestore(expense: ExpenseRecord): Promise<boolean> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !expense) return false;
  try {
    const docId = expense.id || `exp-${Date.now()}`;
    const docRef = doc(firestore, COLLECTION_EXPENSES, docId);
    const cleaned = Object.fromEntries(
      Object.entries({ ...expense, id: docId, updated_at: new Date().toISOString() }).filter(([, v]) => v !== undefined)
    );
    await setDoc(docRef, cleaned, { merge: true });
    return true;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia guardando gasto:", error?.message);
    return false;
  }
}

export async function deleteExpenseFromFirestore(expenseId: string): Promise<boolean> {
  const firestore = db;
  if (!firestore || !isFirebaseConfigured() || !expenseId) return false;
  try {
    await deleteDoc(doc(firestore, COLLECTION_EXPENSES, expenseId));
    return true;
  } catch (error: any) {
    console.warn("[FIRESTORE] Advertencia eliminando gasto:", error?.message);
    return false;
  }
}

