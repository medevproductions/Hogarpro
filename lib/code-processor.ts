import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookSecret, sanitizeInput, isValidEmail } from "@/lib/security";
import { saveIncomingCodeToFirestore } from "@/lib/firebase/firestore-service";

export type CodeActionType =
  | "login_code"
  | "verification_code"
  | "actualizar_hogar"
  | "acceso_temporal"
  | "reset_password"
  // Compatibilidad con aliases anteriores
  | "actualizar"
  | "temporal"
  | "login_confirm";

export function normalizeActionType(action?: string): string {
  if (!action) return "login_code";
  const a = action.toLowerCase().trim();
  if (a === "auto" || a === "any" || a === "detect" || a === "all") return "auto";
  if (a === "actualizar" || a === "actualizar_hogar" || a === "hogar" || a === "household") return "actualizar_hogar";
  if (a === "temporal" || a === "acceso_temporal" || a === "viaje" || a === "travel") return "acceso_temporal";
  if (a === "login_confirm" || a === "verification_code" || a === "verificacion" || a === "verification") return "verification_code";
  if (a === "reset_password" || a === "reset-password" || a === "clave" || a === "password" || a === "reset" || a === "restablecer" || a === "cambiar clave" || a === "cambiar_clave" || a === "restablecer_contrasena") return "reset_password";
  if (a === "login_code" || a === "login" || a === "inicio") return "login_code";
  return a;
}

export function isLinkAction(action?: string): boolean {
  const norm = normalizeActionType(action);
  return norm === "actualizar_hogar" || norm === "acceso_temporal" || norm === "reset_password";
}

interface ProcessCodePayload {
  account_email: string;
  extracted_code?: string;
  action_type: CodeActionType | string;
  raw_subject?: string;
  raw_body?: string;
}

/**
 * Extrae con alta precisión enlaces oficiales de Netflix o códigos numéricos según la opción elegida:
 * 1. login_code: Código numérico de 4 dígitos para TV / Pantalla
 * 2. verification_code: Código numérico de verificación OTP (válido 15 minutos)
 * 3. actualizar_hogar: Enlace directo HTTPS para actualizar Hogar con Netflix
 * 4. acceso_temporal: Enlace directo HTTPS para acceso temporal / viaje fuera de casa
 * 5. reset_password: Enlace directo HTTPS para restablecer contraseña
 */
function isYear(val: string): boolean {
  const num = parseInt(val, 10);
  return num >= 2020 && num <= 2030;
}

export function extractNetflixLinkOrCode(text: string, rawActionType?: string): string | null {
  if (!text) return null;

  // 1. Limpieza de saltos quoted-printable (= seguido de salto de línea) y enlaces partidos en correos MIME
  let cleaned = text.replace(/=\r?\n/g, "");
  cleaned = cleaned.replace(/(https:\/\/[^\s"'<>]*(?:netflix|account\.netflix)\.com[^\s"'<>]*)\r?\n([&?=/#][a-zA-Z0-9_.~%!$&'()*+,;=?:@\/-]+)/gi, "$1$2");

  const action = normalizeActionType(rawActionType);
  const isNumberAction = (action === "login_code" || action === "verification_code");

  // =========================================================================
  // GRUPO 1: CÓDIGOS NUMÉRICOS
  // - login_code: EXACTAMENTE 4 DÍGITOS (Inicio de sesión / TV)
  // - verification_code: EXACTAMENTE 6 DÍGITOS (Verificación OTP)
  // MODO DETECCIÓN AUTOMÁTICA: Si no se especificó acción, detectar la más probable en el mensaje
  if (action === "auto") {
    // 1. Enlaces oficiales de Hogar o Viaje (Prioritarios)
    const hogar = extractNetflixLinkOrCode(cleaned, "actualizar_hogar");
    if (hogar) return hogar;
    const temporal = extractNetflixLinkOrCode(cleaned, "acceso_temporal");
    if (temporal) return temporal;
    const reset = extractNetflixLinkOrCode(cleaned, "reset_password");
    if (reset) return reset;

    // 2. Códigos numéricos (6 dígitos verificación OTP o 4 dígitos TV)
    const verif = extractNetflixLinkOrCode(cleaned, "verification_code");
    if (verif) return verif;
    const login = extractNetflixLinkOrCode(cleaned, "login_code");
    if (login) return login;
  }

  if (action === "login_code") {
    // 1. Dígitos espaciados: "8 4 9 2"
    const spacedMatch = cleaned.match(/>\s*([0-9]\s+[0-9]\s+[0-9]\s+[0-9])\s*</) ||
      cleaned.match(/\b([0-9]\s+[0-9]\s+[0-9]\s+[0-9])\b/);
    if (spacedMatch && spacedMatch[1]) {
      const code = spacedMatch[1].replace(/\s+/g, "");
      if (code.length === 4 && !isYear(code)) return code;
    }

    // 2. Elemento HTML con tamaño de fuente grande o contenedor
    const bigFontMatch = cleaned.match(/font-size:\s*(?:2[4-9]|[3-9][0-9])px[^>]*>\s*([0-9\s]{4,6})\s*</i) ||
      cleaned.match(/letter-spacing:\s*[^>]*>\s*([0-9\s]{4,6})\s*</i) ||
      cleaned.match(/class=["'][^"']*(?:code|pin|otp|token)[^"']*["'][^>]*>\s*([0-9\s]{4,6})\s*</i);
    if (bigFontMatch && bigFontMatch[1]) {
      const code = bigFontMatch[1].replace(/\s+/g, "");
      if (code.length === 4 && !isYear(code)) return code;
    }

    // 3. Celdas de tabla consecutivas (exactamente 4 celdas)
    const cellRegex = /<td[^>]*>\s*([0-9])\s*<\/td>/gi;
    let cellMatch;
    const digits: string[] = [];
    while ((cellMatch = cellRegex.exec(cleaned)) !== null) {
      digits.push(cellMatch[1]);
      if (digits.length === 4) break;
    }
    if (digits.length === 4 && !isYear(digits.join(""))) {
      return digits.join("");
    }

    // 4. Código precedido por texto clave de inicio
    const prefixedMatch = cleaned.match(/(?:iniciar\s+sesión|iniciar|sign-in|código|code|pin|clave|acceso)[\s\:\-]+([0-9]{4})\b/i) ||
      cleaned.match(/\b([0-9]{4})\b[\s]+(?:es tu código|is your code|para iniciar|for sign-in)/i);
    if (prefixedMatch && prefixedMatch[1]) {
      const code = prefixedMatch[1].trim();
      if (!isYear(code)) return code;
    }

    // 5. Asunto del correo
    const subjectMatch = cleaned.match(/\b([0-9]{4})\b/);
    if (subjectMatch && subjectMatch[1]) {
      const code = subjectMatch[1].trim();
      if (!isYear(code)) return code;
    }

    // 6. Secuencia aislada de exactamente 4 dígitos (evitando años 2020-2030)
    const allMatches = cleaned.match(/\b([0-9]{4})\b/g);
    if (allMatches) {
      for (const cand of allMatches) {
        if (cand.length === 4 && !isYear(cand) && !cand.startsWith("19") && !cand.startsWith("202")) {
          return cand;
        }
      }
    }

    return null;
  }

  if (action === "verification_code") {
    // 1. Dígitos espaciados: "1 2 3 4 5 6"
    const spacedMatch = cleaned.match(/>\s*([0-9]\s+[0-9]\s+[0-9]\s+[0-9]\s+[0-9]\s+[0-9])\s*</) ||
      cleaned.match(/\b([0-9]\s+[0-9]\s+[0-9]\s+[0-9]\s+[0-9]\s+[0-9])\b/);
    if (spacedMatch && spacedMatch[1]) {
      const code = spacedMatch[1].replace(/\s+/g, "");
      if (code.length === 6) return code;
    }

    // 2. Elemento HTML con tamaño de fuente grande o contenedor
    const bigFontMatch = cleaned.match(/font-size:\s*(?:2[4-9]|[3-9][0-9])px[^>]*>\s*([0-9\s]{6,8})\s*</i) ||
      cleaned.match(/letter-spacing:\s*[^>]*>\s*([0-9\s]{6,8})\s*</i) ||
      cleaned.match(/class=["'][^"']*(?:code|pin|otp|token|verification)[^"']*["'][^>]*>\s*([0-9\s]{6,8})\s*</i);
    if (bigFontMatch && bigFontMatch[1]) {
      const code = bigFontMatch[1].replace(/\s+/g, "");
      if (code.length === 6) return code;
    }

    // 3. Celdas de tabla consecutivas (exactamente 6 celdas)
    const cellRegex = /<td[^>]*>\s*([0-9])\s*<\/td>/gi;
    let cellMatch;
    const digits: string[] = [];
    while ((cellMatch = cellRegex.exec(cleaned)) !== null) {
      digits.push(cellMatch[1]);
      if (digits.length === 6) break;
    }
    if (digits.length === 6) {
      return digits.join("");
    }

    // 4. Código precedido por texto clave de verificación
    const prefixedMatch = cleaned.match(/(?:verificación|verification|un\s+solo\s+uso|otp|código|code|clave)[\s\:\-]+([0-9]{6})\b/i) ||
      cleaned.match(/\b([0-9]{6})\b[\s]+(?:es tu código|is your verification code|para verificar)/i);
    if (prefixedMatch && prefixedMatch[1]) {
      return prefixedMatch[1].trim();
    }

    // 5. Secuencia aislada de exactamente 6 dígitos
    const allMatches = cleaned.match(/\b([0-9]{6})\b/g);
    if (allMatches) {
      for (const cand of allMatches) {
        if (cand.length === 6) {
          return cand;
        }
      }
    }

    return null;
  }

  // =========================================================================
  // GRUPO 2: ENLACES OFICIALES (ACTUALIZAR HOGAR, ACCESO TEMPORAL, RESTABLECER CLAVE)
  // =========================================================================
  function cleanUrl(url?: string): string | null {
    if (!url) return null;
    const cleanedUrl = url.replace(/&amp;/g, "&").replace(/[).,;'"<>]+$/, "").trim();
    if (cleanedUrl.includes("URL_LOGO") || cleanedUrl.includes("lkid=URL_LOGO") || cleanedUrl.includes("/browse?")) {
      return null;
    }
    return cleanedUrl;
  }

  // 1. SOLICITAR ACTUALIZAR HOGAR NETFLIX (LINK)
  if (action === "actualizar_hogar") {
    const qpNormalized = /href\s*=3d|https?[^\s]*=3d/i.test(cleaned)
      ? cleaned.replace(/=3d/gi, "=")
      : cleaned;

    const decodeHogarText = (val: string) => {
      let txt = val
        .replace(/&(?:zwnj|zwj|#8203|#8204|#8205);/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;|&#38;|&#x26;/gi, "&")
        .replace(/&aacute;/gi, "á")
        .replace(/&eacute;/gi, "é")
        .replace(/&iacute;/gi, "í")
        .replace(/&oacute;/gi, "ó")
        .replace(/&uacute;/gi, "ú")
        .replace(/&ntilde;/gi, "ñ")
        .replace(/&#(\d+);/g, (_, num) => {
          const c = parseInt(num, 10);
          return c > 0 ? String.fromCharCode(c) : "";
        })
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
          const c = parseInt(hex, 16);
          return c > 0 ? String.fromCharCode(c) : "";
        })
        .replace(/\s+/g, " ")
        .trim();

      if (!txt) {
        const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
        let altMatch: RegExpExecArray | null;
        while ((altMatch = altRe.exec(val)) !== null) {
          const altVal = (altMatch[1] || altMatch[2] || "").trim();
          if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
            txt = altVal;
            break;
          }
        }
      }
      return txt;
    };

    const normalizeAccents = (s: string) =>
      s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

    const cleanHogarUrl = (raw?: string): string | null => {
      if (!raw) return null;
      let u = raw
        .replace(/=\r?\n/g, "")
        .replace(/&amp;|&#38;|&#x26;/gi, "&")
        .replace(/[).,;'"<>\]\s]+$/, "")
        .trim();
      if (u.toLowerCase().startsWith("http://")) {
        u = "https://" + u.slice(7);
      }
      if (/url_logo|lkid=url_logo/i.test(u)) return null;
      try {
        const parsed = new URL(u);
        const host = parsed.hostname.toLowerCase();
        const pathname = parsed.pathname.toLowerCase();
        if (host !== "netflix.com" && !host.endsWith(".netflix.com")) return null;
        if (
          host === "help.netflix.com" ||
          pathname.startsWith("/help") ||
          pathname.startsWith("/browse") ||
          pathname.startsWith("/privacy") ||
          pathname.startsWith("/legal") ||
          pathname.startsWith("/terms") ||
          pathname.includes("unsubscribe") ||
          pathname.startsWith("/notifications") ||
          pathname.startsWith("/youraccount") ||
          pathname.startsWith("/account/travel") ||
          pathname.startsWith("/travel/verify") ||
          pathname.startsWith("/verify-travel") ||
          pathname.startsWith("/account/password") ||
          pathname === "/password" ||
          pathname.startsWith("/password/")
        ) {
          return null;
        }
        return u;
      } catch {
        return null;
      }
    };

    const ctxNorm = normalizeAccents(decodeHogarText(qpNormalized));
    const isExplicitTravel =
      ctxNorm.includes("acceso temporal") ||
      ctxNorm.includes("temporary access") ||
      ctxNorm.includes("estas de viaje") ||
      ctxNorm.includes("estoy de viaje") ||
      ctxNorm.includes("you're traveling");
    const isExplicitReset =
      ctxNorm.includes("restablece tu contrasena") ||
      ctxNorm.includes("restablecer contrasena") ||
      ctxNorm.includes("reset your password") ||
      ctxNorm.includes("cambiar contrasena");
    const hasExplicitHogar =
      ctxNorm.includes("actualizar tu hogar") ||
      ctxNorm.includes("actualizar hogar") ||
      ctxNorm.includes("update your netflix household") ||
      ctxNorm.includes("update household") ||
      ctxNorm.includes("confirmar ubicacion") ||
      ctxNorm.includes("confirmar tu ubicacion") ||
      ctxNorm.includes("confirm location") ||
      ctxNorm.includes("update-household") ||
      ctxNorm.includes("update-primary-location") ||
      ctxNorm.includes("set-primary-location");
    const hasGeneralHogar =
      ctxNorm.includes("hogar") ||
      ctxNorm.includes("household") ||
      ctxNorm.includes("ubicacion principal") ||
      ctxNorm.includes("primary location") ||
      ctxNorm.includes("red del hogar") ||
      (ctxNorm.includes("ubicacion") && (ctxNorm.includes("televisor") || ctxNorm.includes("tv")));
    const isHouseholdContext =
      hasExplicitHogar || (hasGeneralHogar && !isExplicitTravel && !isExplicitReset);

    const directPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:account\/)?(?:update-household|update-primary-location|set-primary-location|primary-location|household)(?:\/|\?|$)/i;
    const trackingPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr\b|lnktrk)/i;
    const ctaRe = /(?:^|[^a-z])(?:actualizar|hogar|si|fui\s+yo|envie|solicite|solicitud|confirmar|ubicacion|revisar|household|primary\s+location|yes|this\s+was\s+me|update|confirm|review)(?:[^a-z]|$)/i;
    const skipRe = /(?:privacidad|privacy|centro\s+de\s+ayuda|help\s+center|\bayuda\b|terminos|terms|cancelar\s+suscripci|unsubscribe|preferencias)/i;

    let tier1: string | null = null;
    let tier2: string | null = null;
    const chunks = qpNormalized.split(/<a(?=[\s>])/i);
    for (let i = 1; i < chunks.length; i++) {
      const seg = chunks[i].split(/<\/a>/i)[0] || "";
      const tagEnd = seg.indexOf(">");
      if (tagEnd === -1) continue;
      const attrs = seg.slice(0, tagEnd);
      const hm = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i);
      if (!hm) continue;

      const candidate = cleanHogarUrl(hm[1] || hm[2] || hm[3]);
      if (!candidate) continue;
      const label = normalizeAccents(decodeHogarText(seg.slice(tagEnd + 1)));
      if (label && skipRe.test(label)) continue;

      if (directPathRe.test(candidate)) {
        if ((isExplicitTravel || isExplicitReset) && !hasExplicitHogar && !/update|set/i.test(candidate)) {
          continue;
        }
        if (ctaRe.test(label)) return candidate;
        if (!tier1) tier1 = candidate;
        continue;
      }
      if (isHouseholdContext && trackingPathRe.test(candidate) && label && ctaRe.test(label)) {
        if (!tier2) tier2 = candidate;
      }
    }

    if (tier1) return tier1;
    if (tier2) return tier2;

    const directGlobalRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:account\/)?(?:update-household|update-primary-location|set-primary-location|primary-location|household)(?:\/[^\s"'<>)\]]*|\?[^\s"'<>)\]]*|(?=$|[\s"'<>)\]])))/gi;
    let dMatch: RegExpExecArray | null;
    while ((dMatch = directGlobalRe.exec(qpNormalized)) !== null) {
      const u = cleanHogarUrl(dMatch[1]);
      if (!u) continue;
      if ((isExplicitTravel || isExplicitReset) && !hasExplicitHogar && !/update|set/i.test(u)) {
        continue;
      }
      return u;
    }

    if (isHouseholdContext) {
      const textOnly = qpNormalized
        .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, " ")
        .replace(/<[^>]+>/g, " ");
      const trackRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr|lnktrk)[^\s"'<>)\]]*)/gi;
      let tMatch: RegExpExecArray | null;
      while ((tMatch = trackRe.exec(textOnly)) !== null) {
        const u = cleanHogarUrl(tMatch[1]);
        if (!u) continue;
        const before = normalizeAccents(textOnly.slice(Math.max(0, tMatch.index - 80), tMatch.index));
        const around = normalizeAccents(textOnly.slice(Math.max(0, tMatch.index - 180), Math.min(textOnly.length, tMatch.index + tMatch[0].length + 180)));
        if (skipRe.test(before)) continue;
        if (ctaRe.test(around)) return u;
      }
    }
  }

  // 2. CÓDIGO DE ACCESO TEMPORAL (LINK)
  if (action === "acceso_temporal") {
    const qpNormalized =
      !/\bhref\s*=\s*["']/i.test(cleaned) && (/href\s*=3d/i.test(cleaned) || (!/<a\b/i.test(cleaned) && /https?[^\s]*=3d/i.test(cleaned)))
        ? cleaned.replace(/=3d/gi, "=")
        : cleaned;

    const decodeTravelText = (val: string) => {
      let txt = val
        .replace(/&(?:zwnj|zwj|#8203|#8204|#8205);/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;|&#38;|&#x26;/gi, "&")
        .replace(/&aacute;/gi, "á")
        .replace(/&eacute;/gi, "é")
        .replace(/&iacute;/gi, "í")
        .replace(/&oacute;/gi, "ó")
        .replace(/&uacute;/gi, "ú")
        .replace(/&ntilde;/gi, "ñ")
        .replace(/&#(\d+);/g, (_, num) => {
          const c = parseInt(num, 10);
          return c > 0 ? String.fromCharCode(c) : "";
        })
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
          const c = parseInt(hex, 16);
          return c > 0 ? String.fromCharCode(c) : "";
        })
        .replace(/\s+/g, " ")
        .trim();

      if (!txt) {
        const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
        let altMatch: RegExpExecArray | null;
        while ((altMatch = altRe.exec(val)) !== null) {
          const altVal = (altMatch[1] || altMatch[2] || "").trim();
          if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
            txt = altVal;
            break;
          }
        }
      }
      return txt;
    };

    const collectImgAltText = (val: string) => {
      const alts: string[] = [];
      const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
      let m: RegExpExecArray | null;
      while ((m = altRe.exec(val)) !== null) {
        const altVal = (m[1] || m[2] || "").trim();
        if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
          alts.push(altVal);
        }
      }
      return alts.join(" ");
    };

    const normalizeAccents = (s: string) =>
      s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

    const cleanTravelUrl = (raw?: string): string | null => {
      if (!raw) return null;
      let u = raw
        .replace(/=\r?\n/g, "")
        .replace(/&amp;|&#38;|&#x26;/gi, "&")
        .replace(/[).,;'"<>\]\s]+$/, "")
        .trim();
      if (u.toLowerCase().startsWith("http://")) {
        u = "https://" + u.slice(7);
      }
      if (/url_logo|lkid=url_logo/i.test(u)) return null;
      try {
        const parsed = new URL(u);
        const host = parsed.hostname.toLowerCase();
        const pathname = parsed.pathname.toLowerCase();
        if (host !== "netflix.com" && !host.endsWith(".netflix.com")) return null;
        if (
          host === "help.netflix.com" ||
          pathname.startsWith("/help") ||
          pathname.startsWith("/browse") ||
          pathname.startsWith("/privacy") ||
          pathname.startsWith("/legal") ||
          pathname.startsWith("/terms") ||
          pathname.includes("unsubscribe") ||
          pathname.startsWith("/notifications") ||
          pathname.startsWith("/youraccount") ||
          pathname.startsWith("/account/password") ||
          pathname === "/password" ||
          pathname.startsWith("/password/") ||
          pathname.startsWith("/account/update-primary-location") ||
          pathname.startsWith("/update-primary-location") ||
          pathname.startsWith("/set-primary-location") ||
          pathname.startsWith("/account/update-household") ||
          pathname.startsWith("/update-household")
        ) {
          return null;
        }
        return u;
      } catch {
        return null;
      }
    };

    const ctxNorm = normalizeAccents(decodeTravelText(qpNormalized) + " " + collectImgAltText(qpNormalized));
    const isExplicitReset =
      ctxNorm.includes("restablece tu contrasena") ||
      ctxNorm.includes("restablecer tu contrasena") ||
      ctxNorm.includes("restablecer contrasena") ||
      ctxNorm.includes("restablece la contrasena") ||
      ctxNorm.includes("reset your password") ||
      ctxNorm.includes("reset password") ||
      ctxNorm.includes("password reset") ||
      ctxNorm.includes("account/password") ||
      ctxNorm.includes("reset-password") ||
      ctxNorm.includes("password?");
    const isExplicitHogar =
      ctxNorm.includes("actualizar tu hogar") ||
      ctxNorm.includes("actualizar hogar") ||
      ctxNorm.includes("update your netflix household") ||
      ctxNorm.includes("update household") ||
      ctxNorm.includes("confirmar ubicacion") ||
      ctxNorm.includes("confirmar tu ubicacion") ||
      ctxNorm.includes("confirm location");
    const hasExplicitTravel =
      ctxNorm.includes("codigo de acceso temporal") ||
      ctxNorm.includes("acceso temporal") ||
      ctxNorm.includes("temporary access") ||
      ctxNorm.includes("estas de viaje") ||
      ctxNorm.includes("estoy de viaje") ||
      ctxNorm.includes("you're traveling") ||
      ctxNorm.includes("travel/verify") ||
      ctxNorm.includes("verify-travel") ||
      ctxNorm.includes("account/travel");
    const hasGeneralTravel =
      ctxNorm.includes("viaje") ||
      ctxNorm.includes("travel") ||
      ctxNorm.includes("temporal");
    const isTravelContext =
      hasExplicitTravel || (hasGeneralTravel && !isExplicitReset && !isExplicitHogar);

    const directPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:account\/travel\/verify|travel\/verify|verify-travel|account\/travel)(?:\/|\?|$)/i;
    const trackingPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr\b|lnktrk)/i;
    const ctaRe = /(?:^|[^a-z])(?:obtener|enviar|codigo|viaje|temporal|acceso|confirmar|continuar|travel|get\s+code|temporary)(?:[^a-z]|$)/i;
    const skipRe = /(?:privacidad|privacy|centro\s+de\s+ayuda|help\s+center|\bayuda\b|terminos|terms|cancelar\s+suscripci|unsubscribe|preferencias)/i;

    let tier1: string | null = null;
    let tier2: string | null = null;
    const chunks = qpNormalized.split(/<a(?=[\s>])/i);
    for (let i = 1; i < chunks.length; i++) {
      const seg = chunks[i].split(/<\/a>/i)[0] || "";
      const tagEnd = seg.indexOf(">");
      if (tagEnd === -1) continue;
      const attrs = seg.slice(0, tagEnd);
      const hm = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i);
      if (!hm) continue;

      const candidate = cleanTravelUrl(hm[1] || hm[2] || hm[3]);
      if (!candidate) continue;
      const label = normalizeAccents(decodeTravelText(seg.slice(tagEnd + 1)));
      if (label && skipRe.test(label)) continue;

      if (directPathRe.test(candidate)) {
        if (ctaRe.test(label)) return candidate;
        if (!tier1) tier1 = candidate;
        continue;
      }
      if (isTravelContext && !(isExplicitReset || isExplicitHogar) && trackingPathRe.test(candidate) && label && ctaRe.test(label)) {
        if (!tier2) tier2 = candidate;
      }
    }

    if (tier1) return tier1;
    if (tier2) return tier2;

    const directGlobalRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:account\/travel\/verify|travel\/verify|verify-travel|account\/travel)(?:\/[^\s"'<>)\]]*|\?[^\s"'<>)\]]*|(?=$|[\s"'<>)\]])))/gi;
    let dMatch: RegExpExecArray | null;
    while ((dMatch = directGlobalRe.exec(qpNormalized)) !== null) {
      const u = cleanTravelUrl(dMatch[1]);
      if (u) return u;
    }

    if (isTravelContext && !(isExplicitReset || isExplicitHogar)) {
      const textOnly = qpNormalized
        .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, " ")
        .replace(/<[^>]+>/g, " ");
      const trackRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr|lnktrk)[^\s"'<>)\]]*)/gi;
      let tMatch: RegExpExecArray | null;
      while ((tMatch = trackRe.exec(textOnly)) !== null) {
        const u = cleanTravelUrl(tMatch[1]);
        if (!u) continue;
        const before = normalizeAccents(textOnly.slice(Math.max(0, tMatch.index - 80), tMatch.index));
        const around = normalizeAccents(textOnly.slice(Math.max(0, tMatch.index - 180), Math.min(textOnly.length, tMatch.index + tMatch[0].length + 180)));
        if (skipRe.test(before)) continue;
        if (ctaRe.test(around)) return u;
      }
    }
  }

  // 3. REESTABLECER CONTRASEÑA (LINK)
  if (action === "reset_password") {
    const qpNormalized =
      !/\bhref\s*=\s*["']/i.test(cleaned) && (/href\s*=3d/i.test(cleaned) || (!/<a\b/i.test(cleaned) && /https?[^\s]*=3d/i.test(cleaned)))
        ? cleaned.replace(/=3d/gi, "=")
        : cleaned;

    const decodeResetText = (val: string) => {
      let txt = val
        .replace(/&(?:zwnj|zwj|#8203|#8204|#8205);/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;|&#38;|&#x26;/gi, "&")
        .replace(/&aacute;/gi, "á")
        .replace(/&eacute;/gi, "é")
        .replace(/&iacute;/gi, "í")
        .replace(/&oacute;/gi, "ó")
        .replace(/&uacute;/gi, "ú")
        .replace(/&ntilde;/gi, "ñ")
        .replace(/&#(\d+);/g, (_, num) => {
          const c = parseInt(num, 10);
          return c > 0 ? String.fromCharCode(c) : "";
        })
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
          const c = parseInt(hex, 16);
          return c > 0 ? String.fromCharCode(c) : "";
        })
        .replace(/\s+/g, " ")
        .trim();

      if (!txt) {
        const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
        let altMatch: RegExpExecArray | null;
        while ((altMatch = altRe.exec(val)) !== null) {
          const altVal = (altMatch[1] || altMatch[2] || "").trim();
          if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
            txt = altVal;
            break;
          }
        }
      }
      return txt;
    };

    const normalizeAccents = (s: string) =>
      s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

    const cleanResetUrl = (raw?: string): string | null => {
      if (!raw) return null;
      let u = raw
        .replace(/=\r?\n/g, "")
        .replace(/&amp;|&#38;|&#x26;/gi, "&")
        .replace(/[).,;'"<>\]\s]+$/, "")
        .trim();
      if (u.toLowerCase().startsWith("http://")) {
        u = "https://" + u.slice(7);
      }
      if (/url_logo|lkid=url_logo/i.test(u)) return null;
      try {
        const parsed = new URL(u);
        const host = parsed.hostname.toLowerCase();
        const pathname = parsed.pathname.toLowerCase();
        if (host !== "netflix.com" && !host.endsWith(".netflix.com")) return null;
        if (
          host === "help.netflix.com" ||
          pathname.startsWith("/help") ||
          pathname.startsWith("/browse") ||
          pathname.startsWith("/privacy") ||
          pathname.startsWith("/legal") ||
          pathname.startsWith("/terms") ||
          pathname.includes("unsubscribe") ||
          pathname.startsWith("/notifications") ||
          pathname.startsWith("/youraccount") ||
          pathname.startsWith("/account/travel") ||
          pathname.startsWith("/travel/verify") ||
          pathname.startsWith("/verify-travel") ||
          pathname.startsWith("/account/update-primary-location") ||
          pathname.startsWith("/update-primary-location") ||
          pathname.startsWith("/set-primary-location") ||
          pathname.startsWith("/account/update-household") ||
          pathname.startsWith("/update-household")
        ) {
          return null;
        }
        return u;
      } catch {
        return null;
      }
    };

    const collectImgAltText = (val: string) => {
      const alts: string[] = [];
      const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
      let m: RegExpExecArray | null;
      while ((m = altRe.exec(val)) !== null) {
        const altVal = (m[1] || m[2] || "").trim();
        if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
          alts.push(altVal);
        }
      }
      return alts.join(" ");
    };

    const ctxNorm = normalizeAccents(decodeResetText(qpNormalized) + " " + collectImgAltText(qpNormalized));
    const isExplicitTravel =
      ctxNorm.includes("acceso temporal") ||
      ctxNorm.includes("temporary access") ||
      ctxNorm.includes("estas de viaje") ||
      ctxNorm.includes("estoy de viaje") ||
      ctxNorm.includes("you're traveling");
    const isExplicitHogar =
      ctxNorm.includes("actualizar tu hogar") ||
      ctxNorm.includes("actualizar hogar") ||
      ctxNorm.includes("update your netflix household") ||
      ctxNorm.includes("update household") ||
      ctxNorm.includes("confirmar ubicacion") ||
      ctxNorm.includes("confirmar tu ubicacion") ||
      ctxNorm.includes("confirm location");
    const isExplicitOtp =
      ctxNorm.includes("codigo de inicio de sesion") ||
      ctxNorm.includes("sign-in code") ||
      ctxNorm.includes("tu codigo para iniciar") ||
      ctxNorm.includes("codigo de verificacion") ||
      ctxNorm.includes("verification code") ||
      ctxNorm.includes("codigo de un solo uso") ||
      ctxNorm.includes("one-time code");
    const hasExplicitReset =
      ctxNorm.includes("restablece tu contrasena") ||
      ctxNorm.includes("restablecer tu contrasena") ||
      ctxNorm.includes("restablecer contrasena") ||
      ctxNorm.includes("restablece la contrasena") ||
      ctxNorm.includes("reset your password") ||
      ctxNorm.includes("reset password") ||
      ctxNorm.includes("password reset") ||
      ctxNorm.includes("account/password") ||
      ctxNorm.includes("reset-password") ||
      ctxNorm.includes("password?");
    const hasGeneralReset =
      ctxNorm.includes("cambiar tu contrasena") ||
      ctxNorm.includes("cambiar contrasena") ||
      ctxNorm.includes("nueva contrasena") ||
      ctxNorm.includes("change password") ||
      ctxNorm.includes("contrasena") ||
      ctxNorm.includes("password") ||
      ctxNorm.includes("restablece") ||
      ctxNorm.includes("restablecer");
    const isResetContext =
      hasExplicitReset || (hasGeneralReset && !isExplicitTravel && !isExplicitHogar && !isExplicitOtp);

    const directPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com(?:\/[a-z]{2}(?:-[a-z]{2})?)?(?:\/account)?\/(?:password|reset-password|loginhelp)(?:\/|\?|$)/i;
    const trackingPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr\b|lnktrk)/i;
    const ctaRe = /(?:^|[^a-z])(?:restablecer|restablece|cambiar|recuperar|nueva\s+contrasena|contrasena|reset|password|change|forgot)(?:[^a-z]|$)/i;
    const skipRe = /(?:privacidad|privacy|centro\s+de\s+ayuda|help\s+center|\bayuda\b|terminos|terms|cancelar\s+suscripci|unsubscribe|preferencias|iniciar\s+sesion)/i;

    let tier1: string | null = null;
    let tier2: string | null = null;
    const chunks = qpNormalized.split(/<a(?=[\s>])/i);
    for (let i = 1; i < chunks.length; i++) {
      const seg = chunks[i].split(/<\/a>/i)[0] || "";
      const tagEnd = seg.indexOf(">");
      if (tagEnd === -1) continue;
      const attrs = seg.slice(0, tagEnd);
      const hm = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i);
      if (!hm) continue;

      const candidate = cleanResetUrl(hm[1] || hm[2] || hm[3]);
      if (!candidate) continue;
      const label = normalizeAccents(decodeResetText(seg.slice(tagEnd + 1)));
      if (label && skipRe.test(label)) continue;

      if (directPathRe.test(candidate)) {
        if ((isExplicitTravel || isExplicitHogar || isExplicitOtp) && !hasExplicitReset) {
          continue;
        }
        if (ctaRe.test(label)) return candidate;
        if (!tier1) tier1 = candidate;
        continue;
      }
      if (isResetContext && trackingPathRe.test(candidate) && label && ctaRe.test(label)) {
        if (!tier2) tier2 = candidate;
      }
    }

    if (tier1) return tier1;
    if (tier2) return tier2;

    const directGlobalRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com(?:\/[a-z]{2}(?:-[a-z]{2})?)?(?:\/account)?\/(?:password|reset-password|loginhelp)(?:\/[^\s"'<>)\]]*|\?[^\s"'<>)\]]*|(?=$|[\s"'<>)\]])))/gi;
    let dMatch: RegExpExecArray | null;
    while ((dMatch = directGlobalRe.exec(qpNormalized)) !== null) {
      const u = cleanResetUrl(dMatch[1]);
      if (!u) continue;
      if ((isExplicitTravel || isExplicitHogar || isExplicitOtp) && !hasExplicitReset) {
        continue;
      }
      return u;
    }

    if (isResetContext) {
      const textOnly = qpNormalized
        .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, " ")
        .replace(/<[^>]+>/g, " ");
      const trackRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr|lnktrk)[^\s"'<>)\]]*)/gi;
      let tMatch: RegExpExecArray | null;
      while ((tMatch = trackRe.exec(textOnly)) !== null) {
        const u = cleanResetUrl(tMatch[1]);
        if (!u) continue;
        const before = normalizeAccents(textOnly.slice(Math.max(0, tMatch.index - 80), tMatch.index));
        const around = normalizeAccents(textOnly.slice(Math.max(0, tMatch.index - 180), Math.min(textOnly.length, tMatch.index + tMatch[0].length + 180)));
        if (skipRe.test(before)) continue;
        if (ctaRe.test(around)) return u;
      }
    }
  }

  return null;
}

// Almacén seguro con límite estricto de memoria (máximo 500 entradas con purga automática LRU)
export interface CodeStoreEntry {
  code: string;
  timestamp: number;
  service?: string;
  actionType?: string;
}

class BoundedCodeStore {
  private map = new Map<string, CodeStoreEntry>();
  private readonly MAX_ENTRIES = 500;

  get(key: string): CodeStoreEntry | undefined {
    return this.map.get(key);
  }

  set(key: string, value: CodeStoreEntry): this {
    if (this.map.size >= this.MAX_ENTRIES) {
      this.pruneExpired();
      if (this.map.size >= this.MAX_ENTRIES) {
        // Eliminar las 50 entradas más antiguas
        const it = this.map.keys();
        for (let i = 0; i < 50; i++) {
          const k = it.next().value;
          if (k) this.map.delete(k);
        }
      }
    }
    this.map.set(key, value);
    return this;
  }

  delete(key: string): boolean {
    return this.map.delete(key);
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }

  pruneExpired(): number {
    const now = Date.now();
    let count = 0;
    for (const [k, v] of this.map.entries()) {
      if (now - v.timestamp > 24 * 60 * 60 * 1000) {
        this.map.delete(k);
        count++;
      }
    }
    return count;
  }
}

const memoryStore = new BoundedCodeStore();
export { memoryStore };

export async function processIncomingCode(payload: ProcessCodePayload, authHeader: string | null) {
  try {
    // 1. Blindaje de Autenticación: Validar Secreto de Webhook
    if (!verifyWebhookSecret(authHeader)) {
      console.warn("[ALERTA SEGURIDAD] Intento no autorizado de inyección de código sin token válido.");
      return NextResponse.json(
        { success: false, error: "No autorizado. Token de autorización de webhook inválido o ausente." },
        { status: 401 }
      );
    }

    const { account_email, extracted_code, action_type = "login_code", raw_subject = "", raw_body = "" } = payload;
    const normalizedAction = normalizeActionType(action_type);

    // Auto-extraer si no viene extraído directamente o si el cuerpo tiene un link oficial de Netflix
    let resolvedCode = extracted_code ? String(extracted_code).trim() : "";
    if (!resolvedCode && (raw_body || raw_subject)) {
      resolvedCode = extractNetflixLinkOrCode((raw_body ? raw_body + "\n" : "") + (raw_subject || ""), normalizedAction) || "";
    } else if (raw_body && isLinkAction(normalizedAction)) {
      // Si la acción requiere enlace y lo recibido no es un enlace completo, extraer el link oficial del cuerpo
      if (!resolvedCode.startsWith("http")) {
        const linkCandidate = extractNetflixLinkOrCode(raw_body, normalizedAction);
        if (linkCandidate && linkCandidate.startsWith("http")) {
          resolvedCode = linkCandidate;
        }
      }
    }

    // Si es enlace, decodificar entidades HTML y limpiar puntuación final
    if (resolvedCode.startsWith("http://") || resolvedCode.startsWith("https://")) {
      resolvedCode = resolvedCode.replace(/&amp;/g, "&").replace(/[).,;'"<>]+$/, "").trim();
      const isResetBrowseAllowed = normalizedAction === "reset_password" && !/^https?:\/\/[^\/?#]+\/browse\b/i.test(resolvedCode);
      if (resolvedCode.includes("URL_LOGO") || resolvedCode.includes("lkid=URL_LOGO") || (!isResetBrowseAllowed && resolvedCode.includes("/browse?"))) {
        return NextResponse.json(
          { success: false, error: "Enlace descartado por ser logotipo o navegación general de Netflix" },
          { status: 400 }
        );
      }
    }

    if (!account_email || !resolvedCode) {
      return NextResponse.json(
        { success: false, error: "Campos requeridos: 'account_email' y 'extracted_code' (o cuerpo de correo parseable)" },
        { status: 400 }
      );
    }

    // Validar concordancia de formato con la acción
    if (normalizedAction === "login_code" && !/^\d{4}$/.test(resolvedCode)) {
      return NextResponse.json(
        { success: false, error: "El código de inicio de sesión debe contener exactamente 4 dígitos numéricos" },
        { status: 400 }
      );
    }
    if (normalizedAction === "verification_code" && !/^\d{6}$/.test(resolvedCode)) {
      return NextResponse.json(
        { success: false, error: "El código de verificación debe contener exactamente 6 dígitos numéricos" },
        { status: 400 }
      );
    }

    let cleanEmail = account_email.toLowerCase().trim();
    if (cleanEmail.includes(" ")) {
      const [localPart, domainPart] = cleanEmail.split("@");
      if (domainPart) {
        cleanEmail = `${localPart.replace(/\s+/g, "+")}@${domainPart}`;
      }
    }
    if (!isValidEmail(cleanEmail)) {
      return NextResponse.json(
        { success: false, error: "Formato de correo electrónico inválido" },
        { status: 400 }
      );
    }

    // Sanitizar el código o enlace recibido (manteniendo URLs intactas si son seguras)
    const cleanCode = resolvedCode.startsWith("http://") || resolvedCode.startsWith("https://")
      ? resolvedCode
      : sanitizeInput(resolvedCode);

    // 2. Guardar de inmediato en memoria ultra rápida con clave normalizada y aliases
    const cacheEntry = {
      code: cleanCode,
      timestamp: Date.now(),
      actionType: normalizedAction
    };
    memoryStore.set(`${cleanEmail}:${normalizedAction}`, cacheEntry);
    if (action_type && action_type !== normalizedAction) {
      memoryStore.set(`${cleanEmail}:${action_type}`, cacheEntry);
    }

    console.log(`[EXITO TOTAL] Código/Link seguro (${normalizedAction}) guardado para ${cleanEmail}`);

    // 3. Persistencia en Cloud Firestore (Base de datos principal)
    try {
      const firestoreResult = await saveIncomingCodeToFirestore({
        account_email: cleanEmail,
        extracted_code: cleanCode,
        action_type: normalizedAction,
        raw_subject: raw_subject,
        raw_body: raw_body
      });

      if (firestoreResult.success) {
        return NextResponse.json({
          success: true,
          message: `Código/Link guardado exitosamente en Firebase para ${cleanEmail}`,
          request_id: firestoreResult.id,
          code: cleanCode,
          actionType: normalizedAction
        });
      }
    } catch (fsErr) {
      console.warn("[FIRESTORE] Error persistiendo en Firestore:", fsErr);
    }

    return NextResponse.json({
      success: true,
      message: `Código procesado y guardado para ${cleanEmail}`,
      code: cleanCode
    });
  } catch (error: any) {
    console.error("Error en processIncomingCode:", error);
    return NextResponse.json({
      success: false,
      error: "Error interno al procesar el código"
    }, { status: 500 });
  }
}
