import { NextRequest, NextResponse } from "next/server";
import { memoryStore, normalizeActionType } from "@/lib/code-processor";
import {
  getCorsHeaders,
  checkRateLimit,
  getClientIp,
  isValidEmail,
  cleanAccountEmail,
  sanitizeInput,
  sanitizeStreamingLink
} from "@/lib/security";
import { getRecentCodeFromFirestore } from "@/lib/firebase/firestore-service";
import { parseIgnoredCodes } from "@/lib/code-query-filters";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

function buildNoCacheHeaders(corsHeaders: Record<string, string>) {
  return {
    ...corsHeaders,
    "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    "Pragma": "no-cache",
    "Expires": "0"
  };
}

function isValidHouseholdLink(url: string): boolean {
  if (!url || url.includes("URL_LOGO")) return false;
  let parsedHost = "";
  let parsedPath = "";
  try {
    const u = new URL(url);
    parsedHost = u.hostname.toLowerCase();
    parsedPath = u.pathname.toLowerCase();
  } catch {
    return false;
  }
  const lowerLink = url.toLowerCase();
  const isAllowedDomain = parsedHost === "netflix.com" || parsedHost.endsWith(".netflix.com");
  const isNotOtherAction =
    isAllowedDomain &&
    parsedHost !== "help.netflix.com" &&
    !parsedPath.startsWith("/help") &&
    !parsedPath.startsWith("/browse") &&
    !parsedPath.startsWith("/account/travel") &&
    !parsedPath.startsWith("/travel/verify") &&
    !parsedPath.startsWith("/verify-travel") &&
    !parsedPath.startsWith("/account/password") &&
    parsedPath !== "/password" &&
    !parsedPath.startsWith("/password/");
  return isNotOtherAction && (
    parsedPath.includes("update-household") ||
    parsedPath.includes("update-primary-location") ||
    parsedPath.includes("set-primary-location") ||
    parsedPath.includes("primary-location") ||
    parsedPath.includes("household") ||
    parsedPath.includes("email/click") ||
    parsedPath.includes("/nmtr") ||
    parsedPath.includes("/lnktrk") ||
    lowerLink.includes("update-household") ||
    lowerLink.includes("update-primary-location") ||
    lowerLink.includes("primary-location")
  );
}

function isValidResetPasswordLink(url: string): boolean {
  if (!url || /url_logo/i.test(url)) return false;
  let parsedHost = "";
  let parsedPath = "";
  try {
    const u = new URL(url);
    parsedHost = u.hostname.toLowerCase();
    parsedPath = u.pathname.toLowerCase();
  } catch {
    return false;
  }
  const lowerLink = url.toLowerCase();
  const isAllowedDomain = parsedHost === "netflix.com" || parsedHost.endsWith(".netflix.com");
  const isNotOtherAction =
    isAllowedDomain &&
    parsedHost !== "help.netflix.com" &&
    !parsedPath.startsWith("/help") &&
    !parsedPath.startsWith("/browse") &&
    !parsedPath.startsWith("/privacy") &&
    !parsedPath.startsWith("/legal") &&
    !parsedPath.startsWith("/terms") &&
    !parsedPath.includes("unsubscribe") &&
    !parsedPath.startsWith("/notifications") &&
    !parsedPath.startsWith("/youraccount") &&
    !parsedPath.startsWith("/account/travel") &&
    !parsedPath.startsWith("/travel/verify") &&
    !parsedPath.startsWith("/verify-travel") &&
    !parsedPath.startsWith("/account/update-primary-location") &&
    !parsedPath.startsWith("/update-primary-location") &&
    !parsedPath.startsWith("/set-primary-location") &&
    !parsedPath.startsWith("/account/update-household") &&
    !parsedPath.startsWith("/update-household");
  return isNotOtherAction && (
    parsedPath === "/password" ||
    parsedPath.startsWith("/password/") ||
    parsedPath.includes("/password") ||
    parsedPath.startsWith("/account/password") ||
    parsedPath.includes("reset-password") ||
    parsedPath.startsWith("/loginhelp") ||
    parsedPath.startsWith("/account/loginhelp") ||
    parsedPath.includes("/loginhelp") ||
    parsedPath.includes("email/click") ||
    parsedPath.includes("/nmtr") ||
    parsedPath.includes("/lnktrk") ||
    lowerLink.includes("password?") ||
    lowerLink.includes("reset-password")
  );
}

interface SessionPayload {
  id: string;
  email: string;
  role: "owner" | "seller" | "admin";
  name?: string;
  exp: number;
}

function parseSessionCookie(req: NextRequest): SessionPayload | null {
  let cookie = req.cookies.get("hp_session")?.value;
  if (!cookie) {
    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      cookie = authHeader.substring(7);
    }
  }
  if (!cookie) {
    cookie = req.nextUrl.searchParams.get("auth") || undefined;
  }
  if (!cookie) return null;

  try {
    const jsonStr = decodeURIComponent(atob(cookie));
    const data: SessionPayload = JSON.parse(jsonStr);

    if (!data.exp || Date.now() > data.exp) {
      return null;
    }

    return data;
  } catch {
    return null;
  }
}

/**
 * OPTIONS handler for CORS preflight
 */
export async function OPTIONS(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

/**
 * ENDPOINT GET: /api/codes/check?email=correo@ejemplo.com&actionType=login_code
 * Permite consultar el código o link de Netflix mediante un proxy seguro
 * ACCESO PRIVADO: Exclusivo para Owner y Revendedores autorizados
 */
export async function GET(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  const clientIp = getClientIp(req);

  // 1. CONTROL DE ACCESO: Los clientes finales NO pueden consultar códigos. Solo Owner y Revendedores
  const session = parseSessionCookie(req);
  if (!session) {
    return NextResponse.json(
      {
        success: false,
        error: "Acceso denegado. La consulta de códigos es privada para el Administrador y Revendedores autorizados.",
        code: null
      },
      { status: 401, headers: corsHeaders }
    );
  }

  // 2. RATE LIMITING: Hasta 120 consultas por minuto por dirección IP
  const rateLimitResult = checkRateLimit(`check:${clientIp}`, 120, 60 * 1000);
  if (!rateLimitResult.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: "Demasiadas solicitudes. Límite de tasa excedido, intenta de nuevo en unos momentos.",
        retryAfterMs: rateLimitResult.resetInMs
      },
      {
        status: 429,
        headers: {
          ...corsHeaders,
          "Retry-After": String(Math.ceil(rateLimitResult.resetInMs / 1000))
        }
      }
    );
  }

  const noCacheHeaders = buildNoCacheHeaders(corsHeaders);
  const { searchParams } = new URL(req.url);
  const rawEmail = searchParams.get("email");
  const rawActionType = searchParams.get("actionType") || "login_code";
  const ignoreCode = (searchParams.get("ignoreCode") || "").trim();
  const rawIgnoreCodes = (searchParams.get("ignoreCodes") || "").trim();
  const ignoredSet = parseIgnoredCodes(ignoreCode, rawIgnoreCodes);
  const minTimestampRaw = Number(searchParams.get("minTimestamp") || "0");
  const minTimestamp = Number.isFinite(minTimestampRaw) && minTimestampRaw > 0 ? minTimestampRaw : 0;

  if (!rawEmail) {
    return NextResponse.json({ success: false, code: null, message: "Parámetro 'email' requerido" }, { headers: noCacheHeaders });
  }

  const cleanEmail = cleanAccountEmail(rawEmail);
  if (!cleanEmail || !isValidEmail(cleanEmail)) {
    return NextResponse.json(
      { success: false, error: "Formato de correo inválido", code: null },
      { status: 400, headers: noCacheHeaders }
    );
  }

  // Normalizar la acción a una de las 5 opciones oficiales de Netflix o 'auto'
  const actionType = normalizeActionType(rawActionType);
  const isAuto = actionType === "auto";
  const service = "netflix"; // Exclusivo Netflix
  const isLink = actionType === "actualizar_hogar" || actionType === "acceso_temporal" || actionType === "reset_password";

  const MAX_CODE_AGE_MS = isLink ? (24 * 60 * 60 * 1000) : (15 * 60 * 1000);
  const now = Date.now();
  const cacheKey = `${cleanEmail}:${actionType}`;

  let gasErrorMessage: string | null = null;
  let gasReached = false;

  // 2. Consulta directa en vivo hacia Google Apps Script (sin devolver caché obsoleta antes de consultar Gmail)
  const GAS_URL = process.env.GAS_WEBAPP_URL || "https://script.google.com/macros/s/AKfycbw8e69kUHigPwMYqBxXP5t-HNVW0EA6HIpNR2K6E6f8wG_VYefMXb8V7mnQHF72Wh2lGg/exec";
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    const gasParams = new URLSearchParams({
      email: cleanEmail,
      service,
      actionType,
      t: String(Date.now())
    });
    if (ignoreCode) gasParams.set("ignoreCode", ignoreCode);
    if (rawIgnoreCodes) gasParams.set("ignoreCodes", rawIgnoreCodes);
    if (minTimestamp > 0) gasParams.set("minTimestamp", String(minTimestamp));

    const gasRes = await fetch(
      `${GAS_URL}?${gasParams.toString()}`,
      {
        signal: controller.signal,
        cache: "no-store"
      }
    );
    clearTimeout(timeoutId);

    if (gasRes.ok) {
      gasReached = true;
      const gasData = await gasRes.json();

      // BLINDAJE DE SEGURIDAD 1: Rechazar notas de fallback (correos de otros clientes asignados por error)
      const note = String(gasData?.note || "").toLowerCase();
      const isUnverifiedFallback =
        note.includes("correo más reciente") ||
        note.includes("reciente disponible") ||
        note.includes("fallback");

      // BLINDAJE DE SEGURIDAD 2: Verificar coincidencia ESTRICTA con el correo consultado
      const returnedEmail = cleanAccountEmail(gasData?.email || "");
      const isEmailMatch = !returnedEmail || returnedEmail === cleanEmail;

      if (gasData && gasData.success && gasData.code && !isUnverifiedFallback && isEmailMatch) {
        let finalCode = String(gasData.code).trim();
        const msgTimeMs = gasData.receivedAt ? new Date(gasData.receivedAt).getTime() : 0;
        const isIgnoredOld =
          ignoredSet.has(finalCode) ||
          (minTimestamp > 0 && msgTimeMs > 0 && msgTimeMs <= minTimestamp);

        if (!isIgnoredOld) {
          const codeIsUrl = finalCode.startsWith("http://") || finalCode.startsWith("https://");
          let isValidForAction = false;

          if (codeIsUrl) {
            const verifiedLink = sanitizeStreamingLink(finalCode);
            const isValidBaseLink = Boolean(
              verifiedLink &&
              !verifiedLink.includes("URL_LOGO") &&
              (actionType === "actualizar_hogar" || actionType === "reset_password" || !verifiedLink.includes("/browse?"))
            );
            const notIgnoredSanitized = verifiedLink && !(actionType === "reset_password" && ignoredSet.has(verifiedLink));
            if (verifiedLink && isValidBaseLink && notIgnoredSanitized) {
              finalCode = verifiedLink;
              if (actionType === "actualizar_hogar") {
                isValidForAction = isValidHouseholdLink(finalCode);
              } else if (actionType === "acceso_temporal") {
                isValidForAction = finalCode.includes("travel") || finalCode.includes("verify") || finalCode.includes("email/click") || finalCode.includes("nmtr");
              } else if (actionType === "reset_password") {
                isValidForAction = isValidResetPasswordLink(finalCode);
              } else if (isAuto) {
                isValidForAction = true;
              }
            }
          } else {
            if (actionType === "login_code") {
              isValidForAction = /^\d{4}$/.test(finalCode);
            } else if (actionType === "verification_code") {
              isValidForAction = /^\d{6}$/.test(finalCode);
            } else if (isAuto) {
              isValidForAction = /^\d{4}$/.test(finalCode) || /^\d{6}$/.test(finalCode);
            }
          }

          if (isValidForAction) {
            const resolvedAction = gasData.actionType || (codeIsUrl
              ? ((finalCode.toLowerCase().includes("household") || finalCode.toLowerCase().includes("primary-location")) ? "actualizar_hogar" : finalCode.includes("travel") ? "acceso_temporal" : actionType === "actualizar_hogar" ? "actualizar_hogar" : "reset_password")
              : (finalCode.length === 4 ? "login_code" : "verification_code"));

            const freshEntry = {
              code: finalCode,
              timestamp: Date.now(),
              actionType: resolvedAction,
              service: service || undefined
            };
            memoryStore.set(`${cleanEmail}:${resolvedAction}`, freshEntry);

            return NextResponse.json({
              success: true,
              code: finalCode,
              email: cleanEmail,
              status: "completado",
              actionType: resolvedAction,
              receivedAt: gasData.receivedAt || undefined,
              timestamp: new Date().toISOString(),
              source: "gas_direct"
            }, { headers: noCacheHeaders });
          }
        }
      } else if (gasData && gasData.message && !isUnverifiedFallback) {
        gasErrorMessage = gasData.message;
      }
    }
  } catch (gasErr: any) {
    gasErrorMessage = gasErr?.name === "AbortError"
      ? "La consulta a Google Apps Script tardó demasiado tiempo."
      : (gasErr?.message || null);
  }

  // 3. Fallback a Cloud Firestore (solo si no está excluido por ignoreCode / ignoreCodes / minTimestamp)
  try {
    const firestoreCode = await getRecentCodeFromFirestore(cleanEmail, actionType, {
      ignoreCode: ignoreCode || undefined,
      ignoreCodes: rawIgnoreCodes || undefined,
      minTimestamp: minTimestamp || undefined
    });
    if (firestoreCode && firestoreCode.extracted_code) {
      let codeValue = String(firestoreCode.extracted_code).trim();
      const codeIsUrl = codeValue.startsWith("http://") || codeValue.startsWith("https://");

      if (isLink && codeIsUrl) {
        const verified = sanitizeStreamingLink(codeValue);
        const validFsLink = verified && (
          actionType === "actualizar_hogar"
            ? isValidHouseholdLink(verified)
            : actionType === "reset_password"
              ? isValidResetPasswordLink(verified)
              : (!verified.includes("URL_LOGO") && !verified.includes("/browse?"))
        );
        if (validFsLink && verified && !ignoredSet.has(verified)) {
          return NextResponse.json({
            success: true,
            code: verified,
            email: cleanEmail,
            status: firestoreCode.status,
            actionType: actionType === "reset_password" ? "reset_password" : (firestoreCode.action_type || actionType),
            timestamp: firestoreCode.updated_at || firestoreCode.created_at,
            source: "firestore"
          }, { headers: noCacheHeaders });
        }
      } else if (!isLink && !codeIsUrl) {
        const isValidNum = actionType === "login_code"
          ? /^\d{4}$/.test(codeValue)
          : actionType === "verification_code"
            ? /^\d{6}$/.test(codeValue)
            : (/^\d{4}$/.test(codeValue) || /^\d{6}$/.test(codeValue));

        if (isValidNum && !ignoredSet.has(codeValue)) {
          return NextResponse.json({
            success: true,
            code: codeValue,
            email: cleanEmail,
            status: firestoreCode.status,
            actionType: firestoreCode.action_type || actionType,
            timestamp: firestoreCode.updated_at || firestoreCode.created_at,
            source: "firestore"
          }, { headers: noCacheHeaders });
        }
      }
    }
  } catch (fsErr) {
    console.warn("[FIRESTORE] Advertencia consultando Firestore:", fsErr);
  }

  // 4. Fallback de emergencia en memoria (solo si GAS no respondió y el webhook ya dejó uno nuevo en memoria)
  if (!gasReached) {
    const cached = isAuto
      ? (memoryStore.get(`${cleanEmail}:actualizar_hogar`) ||
        memoryStore.get(`${cleanEmail}:acceso_temporal`) ||
        memoryStore.get(`${cleanEmail}:verification_code`) ||
        memoryStore.get(`${cleanEmail}:login_code`) ||
        memoryStore.get(`${cleanEmail}:reset_password`) ||
        memoryStore.get(cleanEmail))
      : (memoryStore.get(cacheKey) || memoryStore.get(`${cleanEmail}:${rawActionType}`));

    if (cached) {
      const isMatchingAction = isAuto || !cached.actionType ||
        cached.actionType === actionType ||
        normalizeActionType(cached.actionType) === actionType;
      const isFresh = (now - cached.timestamp) <= MAX_CODE_AGE_MS;
      const notIgnored = !ignoredSet.has(cached.code.trim()) &&
        (!minTimestamp || cached.timestamp > minTimestamp);
      const codeIsUrl = cached.code.startsWith("http://") || cached.code.startsWith("https://");

      let isCacheContentValid = false;
      if (isLink && codeIsUrl && !cached.code.includes("URL_LOGO") && (actionType === "actualizar_hogar" || actionType === "reset_password" || !cached.code.includes("/browse?"))) {
        isCacheContentValid = true;
      } else if (actionType === "login_code" && !codeIsUrl && /^\d{4}$/.test(cached.code)) {
        isCacheContentValid = true;
      } else if (actionType === "verification_code" && !codeIsUrl && /^\d{6}$/.test(cached.code)) {
        isCacheContentValid = true;
      } else if (isAuto && (!codeIsUrl ? (/^\d{4}$/.test(cached.code) || /^\d{6}$/.test(cached.code)) : (!cached.code.includes("URL_LOGO") && !cached.code.includes("/browse?")))) {
        isCacheContentValid = true;
      }

      if (isMatchingAction && isFresh && isCacheContentValid && notIgnored) {
        if ((isLink || isAuto) && codeIsUrl) {
          const safeLink = sanitizeStreamingLink(cached.code);
          const validMemLink = safeLink && (
            actionType === "actualizar_hogar"
              ? isValidHouseholdLink(safeLink)
              : actionType === "reset_password"
                ? isValidResetPasswordLink(safeLink)
                : true
          );
          if (validMemLink && safeLink && !ignoredSet.has(safeLink)) {
            const resolvedAction = actionType === "reset_password"
              ? "reset_password"
              : (cached.actionType || ((safeLink.toLowerCase().includes("household") || safeLink.toLowerCase().includes("primary-location")) ? "actualizar_hogar" : safeLink.includes("travel") ? "acceso_temporal" : actionType === "actualizar_hogar" ? "actualizar_hogar" : "reset_password"));
            return NextResponse.json({
              success: true,
              code: safeLink,
              email: cleanEmail,
              status: "completado",
              actionType: resolvedAction,
              timestamp: new Date(cached.timestamp).toISOString(),
              source: "memory_fallback"
            }, { headers: noCacheHeaders });
          }
        } else if (!isLink && !codeIsUrl) {
          const resolvedAction = cached.actionType || (cached.code.length === 4 ? "login_code" : "verification_code");
          return NextResponse.json({
            success: true,
            code: cached.code,
            email: cleanEmail,
            status: "completado",
            actionType: resolvedAction,
            timestamp: new Date(cached.timestamp).toISOString(),
            source: "memory_fallback"
          }, { headers: noCacheHeaders });
        }
      }
    }
  }

  return NextResponse.json({
    success: false,
    code: null,
    email: cleanEmail,
    message: ignoredSet.size > 0
      ? `Aún no llega un código nuevo distinto al anterior para '${cleanEmail}'. Solicita el código en Netflix y espera unos segundos.`
      : (gasErrorMessage || `No se encontró ningún correo reciente para '${cleanEmail}'. Solicita el código desde Netflix primero.`)
  }, { headers: noCacheHeaders });
}
