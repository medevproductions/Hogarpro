import { NextRequest, NextResponse } from "next/server";

// Dominios autorizados para CORS y Anti-Hotlinking
const ALLOWED_ORIGINS = [
  "https://hogarpro-xrhd.vercel.app",
  "https://hogarpro-xrhd-git-main-medevproductions.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000"
];

/**
 * Validador de Origen y Generador de Encabezados CORS
 */
export function getCorsHeaders(req: NextRequest) {
  const origin = req.headers.get("origin") || req.headers.get("referer") || "";
  let matchedOrigin = ALLOWED_ORIGINS[0];

  // Si el origen de la petición coincide con alguno permitido, se utiliza
  for (const allowed of ALLOWED_ORIGINS) {
    if (origin.startsWith(allowed)) {
      matchedOrigin = allowed;
      break;
    }
  }

  return {
    "Access-Control-Allow-Origin": matchedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin"
  };
}

/**
 * Verifica si la petición proviene de un origen legítimo (Anti-Hotlinking)
 */
export function isAllowedOrigin(req: NextRequest): boolean {
  // En Next.js peticiones internas directas pueden no tener origin o referer
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");

  // Si no hay ninguno, puede ser una llamada servidor a servidor o local
  if (!origin && !referer) {
    const host = req.headers.get("host") || "";
    return host.includes("localhost") || host.includes("hogarpro-xrhd.vercel.app") || host.includes("vercel.app");
  }

  const check = (origin || referer || "").toLowerCase();
  return ALLOWED_ORIGINS.some(allowed => check.startsWith(allowed.toLowerCase()));
}

/**
 * In-Memory Sliding Window Rate Limiter
 * Protege contra fuerza bruta y scraping masivo
 */
interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitRecord>();

// Limpieza periódica de memoria cada 5 minutos (con unref para evitar memory leaks en Node.js)
if (typeof setInterval !== "undefined") {
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, value] of rateLimitStore.entries()) {
      if (now > value.resetAt) {
        rateLimitStore.delete(key);
      }
    }
  }, 5 * 60 * 1000);

  if (cleanupTimer && typeof (cleanupTimer as any).unref === "function") {
    (cleanupTimer as any).unref();
  }
}

export function checkRateLimit(
  identifier: string,
  maxRequests: number = 25,
  windowMs: number = 60 * 1000
): { allowed: boolean; remaining: number; resetInMs: number } {
  const now = Date.now();

  // Control estricto de consumo de memoria: si hay más de 1,500 entradas, purgar expirados
  if (rateLimitStore.size > 1500) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (now > v.resetAt) {
        rateLimitStore.delete(k);
      }
    }
    if (rateLimitStore.size > 1500) {
      rateLimitStore.clear(); // Reseteo de seguridad contra ataques masivos de IPs falsas
    }
  }

  const record = rateLimitStore.get(identifier);

  if (!record || now > record.resetAt) {
    rateLimitStore.set(identifier, {
      count: 1,
      resetAt: now + windowMs
    });
    return { allowed: true, remaining: maxRequests - 1, resetInMs: windowMs };
  }

  if (record.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      resetInMs: Math.max(0, record.resetAt - now)
    };
  }

  record.count += 1;
  return {
    allowed: true,
    remaining: maxRequests - record.count,
    resetInMs: Math.max(0, record.resetAt - now)
  };
}

/**
 * Obtener IP real del cliente detrás de Vercel/Cloudflare
 */
export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return req.headers.get("x-real-ip") || "127.0.0.1";
}

/**
 * Verificador Estricto del Secreto de Webhook
 */
export function verifyWebhookSecret(authHeader: string | null): boolean {
  if (!authHeader) return false;

  const expectedSecret = process.env.WEBHOOK_SECRET || "token_ultra_secreto_para_proteger_endpoint_de_codigos_2026";
  const cleanHeader = authHeader.replace(/^Bearer\s+/i, "").trim();

  // Comparación segura
  return cleanHeader === expectedSecret.trim();
}

/**
 * Sanitización de Entradas contra XSS e Inyecciones
 */
export function sanitizeInput(input: string): string {
  if (!input || typeof input !== "string") return "";
  return input
    .replace(/<[^>]*>?/gm, "") // Eliminar cualquier etiqueta HTML
    .replace(/[<>'"]/g, "")     // Eliminar caracteres peligrosos
    .trim();
}

/**
 * Limpieza profunda y sanitización estricta de correos electrónicos
 * Elimina BOM (\uFEFF), espacios de ancho cero (\u200B), non-breaking spaces (\u00A0),
 * colones o contraseñas pegadas (ej: correo@gmail.com:pass), caracteres de control y espacios invisibles.
 */
export function cleanAccountEmail(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "";

  // 1. Eliminar BOM, espacios invisibles Unicode y caracteres de control
  let cleaned = raw
    .replace(/[\uFEFF\u200B\u200C\u200D\u200E\u200F\u00A0\u2028\u2029]/g, "")
    .replace(/[\x00-\x1F\x7F]/g, "")
    .trim();

  // 2. Si viene en formato combo "correo@dominio.com:clave", "correo@dominio.com|clave" o "correo@dominio.com;clave"
  if (cleaned.includes("@")) {
    const match = cleaned.match(/([a-zA-Z0-9._%+ -]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (match) {
      cleaned = match[1];
    }
  }

  // 3. Normalizar espacios: si en query params vino '+' decodificado como ' ' en la parte local
  if (cleaned.includes("@") && cleaned.includes(" ")) {
    const [localPart, ...domainParts] = cleaned.split("@");
    const domainPart = domainParts.join("@");
    cleaned = `${localPart.replace(/\s+/g, "+")}@${domainPart.replace(/\s+/g, "")}`;
  } else {
    cleaned = cleaned.replace(/\s+/g, "");
  }

  return cleaned.toLowerCase().trim();
}

/**
 * Validación de Formato de Correo Electrónico
 */
export function isValidEmail(email: string): boolean {
  if (!email || typeof email !== "string") return false;
  const cleaned = cleanAccountEmail(email);
  if (!cleaned || !cleaned.includes("@")) return false;
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(cleaned);
}

/**
 * Sanitización y validación de URL de streaming / confirmación
 * Solo permite enlaces HTTPS provenientes de proveedores oficiales
 */
export function sanitizeStreamingLink(url: string): string | null {
  if (!url || typeof url !== "string") return null;
  // 1. Limpiar espacios, decodificar entidades HTML completas y eliminar signos de puntuación pegados al final
  let cleaned = url
    .trim()
    .replace(/&amp;|&#38;|&#x26;/gi, "&")
    .replace(/[).,;'"<>\]\s]+$/, "");
  if (cleaned.toLowerCase().startsWith("http://")) {
    cleaned = "https://" + cleaned.slice(7);
  }

  if (!cleaned.startsWith("https://")) return null;

  try {
    const parsed = new URL(cleaned);
    const validDomains = [
      "netflix.com",
      "account.netflix.com",
      "disneyplus.com",
      "disney.com",
      "max.com",
      "hbomax.com",
      "primevideo.com",
      "amazon.com",
      "spotify.com",
      "crunchyroll.com"
    ];

    const isMatch = validDomains.some(d => parsed.hostname === d || parsed.hostname.endsWith(`.${d}`));
    if (!isMatch) return null;

    // Descartar logotipos de Netflix, enlaces de rastreo de imágenes o páginas de navegación general
    if (cleaned.includes("URL_LOGO") || cleaned.includes("lkid=URL_LOGO") || parsed.pathname === "/browse") {
      return null;
    }

    return cleaned;
  } catch {
    return null;
  }
}
