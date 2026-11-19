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

import { collection, query, where, getDocs } from "firebase/firestore";
import { db, isFirebaseConfigured } from "@/lib/firebase/config";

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

  const { searchParams } = new URL(req.url);
  const rawEmail = searchParams.get("email");
  const rawActionType = searchParams.get("actionType") || "login_code";

  if (!rawEmail) {
    return NextResponse.json({ success: false, code: null, message: "Parámetro 'email' requerido" }, { headers: corsHeaders });
  }

  const cleanEmail = cleanAccountEmail(rawEmail);
  if (!cleanEmail || !isValidEmail(cleanEmail)) {
    return NextResponse.json(
      { success: false, error: "Formato de correo inválido", code: null },
      { status: 400, headers: corsHeaders }
    );
  }

  // Normalizar la acción a una de las 5 opciones oficiales de Netflix o 'auto'
  const actionType = normalizeActionType(rawActionType);
  const isAuto = actionType === "auto";
  const service = "netflix"; // Exclusivo Netflix
  const isLink = actionType === "actualizar_hogar" || actionType === "acceso_temporal" || actionType === "reset_password";

  // 2. CHEQUEO INSTANTÁNEO EN MEMORIA DE SERVIDOR
  // Para enlaces: hasta 24 horas. Para códigos numéricos de Netflix: estrictamente 15 minutos (OTP)
  const MAX_CODE_AGE_MS = isLink ? (24 * 60 * 60 * 1000) : (15 * 60 * 1000);
  const now = Date.now();
  const cacheKey = `${cleanEmail}:${actionType}`;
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
    const codeIsUrl = cached.code.startsWith("http://") || cached.code.startsWith("https://");

    // Validar integridad del código en caché según la acción requerida
    let isCacheContentValid = false;
    if (isLink && codeIsUrl && !cached.code.includes("URL_LOGO") && !cached.code.includes("/browse?")) {
      isCacheContentValid = true;
    } else if (actionType === "login_code" && !codeIsUrl && /^\d{4}$/.test(cached.code)) {
      isCacheContentValid = true;
    } else if (actionType === "verification_code" && !codeIsUrl && /^\d{6}$/.test(cached.code)) {
      isCacheContentValid = true;
    } else if (isAuto && (!codeIsUrl ? (/^\d{4}$/.test(cached.code) || /^\d{6}$/.test(cached.code)) : (!cached.code.includes("URL_LOGO") && !cached.code.includes("/browse?")))) {
      isCacheContentValid = true;
    }

    if (isMatchingAction && isFresh && isCacheContentValid) {
      if ((isLink || isAuto) && codeIsUrl) {
        const safeLink = sanitizeStreamingLink(cached.code);
        if (safeLink) {
          const resolvedAction = cached.actionType || (safeLink.includes("household") ? "actualizar_hogar" : safeLink.includes("travel") ? "acceso_temporal" : "reset_password");
          return NextResponse.json({
            success: true,
            code: safeLink,
            status: "completado",
            actionType: resolvedAction,
            timestamp: new Date(cached.timestamp).toISOString(),
            source: "instant_cache"
          }, { headers: corsHeaders });
        }
      } else if (!isLink && !codeIsUrl) {
        const resolvedAction = cached.actionType || (cached.code.length === 4 ? "login_code" : "verification_code");
        return NextResponse.json({
          success: true,
          code: cached.code,
          status: "completado",
          actionType: resolvedAction,
          timestamp: new Date(cached.timestamp).toISOString(),
          source: "instant_cache"
        }, { headers: corsHeaders });
      }
    } else if (!isFresh || !isCacheContentValid) {
      memoryStore.delete(cacheKey);
      memoryStore.delete(`${cleanEmail}:${rawActionType}`);
      memoryStore.delete(cleanEmail);
    }
  }

  let gasErrorMessage: string | null = null;

  // 3. Proxy Seguro hacia Google Apps Script (Upstream protegido detrás del backend)
  const GAS_URL = process.env.GAS_WEBAPP_URL || "https://script.google.com/macros/s/AKfycbw8e69kUHigPwMYqBxXP5t-HNVW0EA6HIpNR2K6E6f8wG_VYefMXb8V7mnQHF72Wh2lGg/exec";
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    const gasRes = await fetch(
      `${GAS_URL}?email=${encodeURIComponent(cleanEmail)}&service=${encodeURIComponent(service)}&actionType=${encodeURIComponent(actionType)}&t=${Date.now()}`,
      { 
        signal: controller.signal,
        next: { revalidate: 0 } 
      }
    );
    clearTimeout(timeoutId);

    if (gasRes.ok) {
      const gasData = await gasRes.json();
      
      // BLINDAJE DE SEGURIDAD 1: Rechazar notas de fallback (correos de otros clientes asignados por error)
      const note = String(gasData?.note || "").toLowerCase();
      const isUnverifiedFallback = 
        note.includes("correo más reciente") || 
        note.includes("reciente disponible") || 
        note.includes("fallback");

      // BLINDAJE DE SEGURIDAD 2: Verificar coincidencia con el destinatario consultado
      const returnedEmail = cleanAccountEmail(gasData?.email || "");
      const baseClean = cleanEmail.includes("+") 
        ? (cleanEmail.split("+")[0] + "@" + cleanEmail.split("@")[1]) 
        : cleanEmail;
      const isEmailMatch = !returnedEmail || 
        returnedEmail === cleanEmail || 
        (cleanEmail.includes("+") && returnedEmail === baseClean);

      if (gasData && gasData.success && gasData.code && !isUnverifiedFallback && isEmailMatch) {
        let finalCode = String(gasData.code).trim();
        const codeIsUrl = finalCode.startsWith("http://") || finalCode.startsWith("https://");

        let isValidForAction = false;

        if (codeIsUrl) {
          const verifiedLink = sanitizeStreamingLink(finalCode);
          if (verifiedLink && !verifiedLink.includes("URL_LOGO") && !verifiedLink.includes("/browse?")) {
            finalCode = verifiedLink;
            if (actionType === "actualizar_hogar") {
              isValidForAction = finalCode.includes("update-household") || finalCode.includes("email/click") || finalCode.includes("nmtr");
            } else if (actionType === "acceso_temporal") {
              isValidForAction = finalCode.includes("travel") || finalCode.includes("verify") || finalCode.includes("email/click") || finalCode.includes("nmtr");
            } else if (actionType === "reset_password") {
              isValidForAction = finalCode.includes("password") || finalCode.includes("email/click") || finalCode.includes("nmtr");
            } else if (isAuto) {
              isValidForAction = true;
            }
          }
        } else {
          // Código numérico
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
            ? (finalCode.includes("household") ? "actualizar_hogar" : finalCode.includes("travel") ? "acceso_temporal" : "reset_password") 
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
            status: "completado",
            actionType: resolvedAction,
            timestamp: new Date().toISOString(),
            source: "gas_direct"
          }, { headers: corsHeaders });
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

  // 4. Consulta a Cloud Firestore (Base de datos primaria con filtro de acción y frescura)
  try {
    const firestoreCode = await getRecentCodeFromFirestore(cleanEmail, actionType);
    if (firestoreCode && firestoreCode.extracted_code) {
      let codeValue = String(firestoreCode.extracted_code).trim();
      const codeIsUrl = codeValue.startsWith("http://") || codeValue.startsWith("https://");

      if (isLink && codeIsUrl) {
        const verified = sanitizeStreamingLink(codeValue);
        if (verified && !verified.includes("URL_LOGO") && !verified.includes("/browse?")) {
          return NextResponse.json({
            success: true,
            code: verified,
            status: firestoreCode.status,
            actionType: firestoreCode.action_type || actionType,
            timestamp: firestoreCode.created_at,
            source: "firestore"
          }, { headers: corsHeaders });
        }
      } else if (!isLink && !codeIsUrl) {
        const isValidNum = actionType === "login_code" 
          ? /^\d{4}$/.test(codeValue)
          : actionType === "verification_code"
            ? /^\d{6}$/.test(codeValue)
            : (/^\d{4}$/.test(codeValue) || /^\d{6}$/.test(codeValue));

        if (isValidNum) {
          return NextResponse.json({
            success: true,
            code: codeValue,
            status: firestoreCode.status,
            actionType: firestoreCode.action_type || actionType,
            timestamp: firestoreCode.created_at,
            source: "firestore"
          }, { headers: corsHeaders });
        }
      }
    }
  } catch (fsErr) {
    console.warn("[FIRESTORE] Advertencia consultando Firestore:", fsErr);
  }

  return NextResponse.json({ 
    success: false, 
    code: null, 
    message: gasErrorMessage || `No se encontró ningún correo reciente para '${cleanEmail}'. Solicita el código desde Netflix primero.` 
  }, { headers: corsHeaders });
}
