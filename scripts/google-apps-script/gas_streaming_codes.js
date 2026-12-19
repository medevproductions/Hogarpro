/**
 * GOOGLE APPS SCRIPT (GAS) - STREAMHUB / HOGARPRO
 * EXCLUSIVO NETFLIX - EXTRACTOR ESPECIALIZADO DE 5 ACCIONES
 * 
 * 1. Codigo de inicio de sesion (4 dígitos numéricos para TV / pantalla)
 * 2. Codigo de verificacion (6 dígitos numéricos - OTP de verificación)
 * 3. Solicitar actualizar hogar netflix (link oficial directo HTTPS)
 * 4. Codigo de acceso temporal (link oficial de viaje / fuera de casa HTTPS)
 * 5. Reestablecer contraseña (link oficial directo para cambiar clave HTTPS)
 * 
 * NOTA IMPORTANTE:
 * - Solo 'login_code' y 'verification_code' son números.
 * - 'actualizar_hogar', 'acceso_temporal' y 'reset_password' son enlaces (links).
 * 
 * Instrucciones:
 * 1. Pega este código completo en tu proyecto de Google Apps Script (Editor de código).
 * 2. Haz clic en "Implementar" > "Nueva implementación" > Tipo: "Aplicación web".
 * 3. Ejecutar como: "Yo" (tu cuenta de Google donde llegan los correos de Netflix).
 * 4. Quién tiene acceso: "Cualquiera" (para que el backend de HogarPro pueda consultar).
 * 5. Haz clic en "Implementar" y confirma permisos si los solicita.
 */

const CONFIG = {
  BASE_URL: "https://hogarpro-xrhd.vercel.app",
  API_SECRET: (typeof PropertiesService !== "undefined" && PropertiesService.getScriptProperties().getProperty("API_SECRET")) || "token_ultra_secreto_para_proteger_endpoint_de_codigos_2026",
  NETFLIX_FROM: "from:netflix.com OR from:account.netflix.com OR from:mailer.netflix.com"
};

/**
 * Punto de entrada HTTP GET para el backend de Next.js (/api/codes/check)
 */
function doGet(e) {
  try {
    const email = (e && e.parameter && e.parameter.email) ? e.parameter.email.trim().toLowerCase() : "";
    const rawActionType = (e && e.parameter && e.parameter.actionType) ? e.parameter.actionType.trim().toLowerCase() : "login_code";
    const ignoreCode = (e && e.parameter && e.parameter.ignoreCode) ? String(e.parameter.ignoreCode).trim() : "";
    const ignoreCodes = (e && e.parameter && e.parameter.ignoreCodes) ? String(e.parameter.ignoreCodes).trim() : "";
    const minTimestamp = (e && e.parameter && e.parameter.minTimestamp) ? Number(e.parameter.minTimestamp) : 0;

    if (!email) {
      return ContentService.createTextOutput(JSON.stringify({ 
        success: false, 
        error: "Parámetro 'email' es requerido" 
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const result = buscarCodigoNetflix(email, rawActionType, ignoreCode, minTimestamp, ignoreCodes);
    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ 
      success: false, 
      error: "Error interno en Google Apps Script: " + err.message 
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  return doGet(e);
}

/**
 * Normaliza cualquier alias a las 5 acciones oficiales de Netflix
 */
function normalizarAccion(action) {
  if (!action) return "login_code";
  const a = action.toLowerCase().trim();
  if (a === "auto" || a === "any" || a === "detect" || a === "all") return "auto";
  if (a === "actualizar" || a === "actualizar_hogar" || a === "hogar" || a === "household") return "actualizar_hogar";
  if (a === "temporal" || a === "acceso_temporal" || a === "viaje" || a === "travel") return "acceso_temporal";
  if (a === "login_confirm" || a === "verification_code" || a === "verificacion" || a === "verification" || a === "otp") return "verification_code";
  if (a === "reset_password" || a === "reset-password" || a === "clave" || a === "password" || a === "restablecer" || a === "reset" || a === "cambiar clave" || a === "cambiar_clave" || a === "restablecer_contrasena") return "reset_password";
  if (a === "login_code" || a === "login" || a === "inicio" || a === "signin") return "login_code";
  return a;
}

/**
 * Genera palabras clave para priorizar la búsqueda en Gmail según la acción
 */
function obtenerQueryKeywords(action) {
  switch (action) {
    case "login_code":
      return '(subject:"iniciar sesión" OR subject:"iniciar sesion" OR subject:"sign-in" OR subject:"código" OR subject:"codigo" OR subject:"login")';
    case "verification_code":
      return '(subject:"código de verificación" OR subject:"codigo de verificacion" OR subject:"verificación" OR subject:"verification" OR subject:"código" OR subject:"codigo")';
    case "actualizar_hogar":
      return '(subject:"hogar" OR subject:"actualizar" OR subject:"household" OR subject:"ubicación" OR subject:"ubicacion" OR subject:"location" OR subject:"principal" OR subject:"solicitud")';
    case "acceso_temporal":
      return '(subject:"temporal" OR subject:"viaje" OR subject:"travel")';
    case "reset_password":
      return '(subject:"contraseña" OR subject:"password" OR subject:"restablece" OR subject:"restablecer" OR subject:"reset" OR subject:"clave")';
    default:
      return "";
  }
}

/**
 * Busca correos en Gmail para el correo objetivo y la acción solicitada
 */
function buscarCodigoNetflix(targetEmail, rawActionType, ignoreCode, minTimestamp, ignoreCodes) {
  const cleanTarget = targetEmail.trim().toLowerCase();
  const action = normalizarAccion(rawActionType);
  const isNumberAction = (action === "login_code" || action === "verification_code");
  const keywords = obtenerQueryKeywords(action);

  // Manejo de alias con '+' (Plus-Addressing ej: hogaryutu+acido@gmail.com)
  const baseEmail = cleanTarget.includes("+") 
    ? (cleanTarget.split("+")[0] + "@" + cleanTarget.split("@")[1]) 
    : cleanTarget;

  let threads = [];

  // Intento 1: Búsqueda exacta del correo con comillas + remitente Netflix (compatible con embudos)
  try {
    const urlEncoded = cleanTarget.replace("@", "%40");
    const q1 = `("${cleanTarget}" OR to:"${cleanTarget}" OR "${urlEncoded}") (${CONFIG.NETFLIX_FROM})`.trim();
    Logger.log("Búsqueda 1: " + q1);
    threads = GmailApp.search(q1, 0, 10);
  } catch (e1) {
    Logger.log("Error búsqueda 1: " + e1.message);
  }

  // Intento 2: Si tiene '+' y Gmail ignoró el tag en búsqueda, buscar en la casilla base
  // pero filtrar ESTRICTAMENTE por coincidencia exacta de '+tag' en procesarHilosNetflix
  if ((!threads || threads.length === 0) && cleanTarget.includes("+")) {
    try {
      const q2 = `to:"${baseEmail}" (${CONFIG.NETFLIX_FROM}) ${keywords}`.trim();
      Logger.log("Búsqueda 2 (base email): " + q2);
      threads = GmailApp.search(q2, 0, 10);
    } catch (e2) {
      Logger.log("Error búsqueda 2: " + e2.message);
    }
  }

  // NOTA: Se eliminaron búsquedas globales sin destinatario (Intentos 3 y 4) 
  // para evitar extraer códigos de cuentas ajenas.

  if (!threads || threads.length === 0) {
    return { 
      success: false, 
      message: "No se encontraron correos de Netflix en la bandeja para " + cleanTarget + ". Asegúrate de haber solicitado el código desde Netflix.",
      actionType: action 
    };
  }

  // Ordenar los hilos por fecha del último mensaje descendente
  threads.sort((a, b) => b.getLastMessageDate().getTime() - a.getLastMessageDate().getTime());

  const seenMsgIds = {};
  const firstResult = procesarHilosNetflix(threads, cleanTarget, action, ignoreCode, minTimestamp, ignoreCodes, seenMsgIds);
  if (firstResult && firstResult.success) {
    return firstResult;
  }

  // Reintento dirigido para 'actualizar_hogar' y 'reset_password' cuando hay muchos mensajes/hilos previos o alias '+'
  if ((action === "actualizar_hogar" || action === "reset_password") && (cleanTarget.includes("+") || threads.length >= 10)) {
    const threadMap = {};
    for (let i = 0; i < threads.length; i++) {
      try { threadMap[threads[i].getId()] = true; } catch (e0) {}
    }

    const householdThreads = [];
    const targetsToTry = cleanTarget.includes("+") && baseEmail !== cleanTarget
      ? [cleanTarget, baseEmail]
      : [cleanTarget];

    for (let t = 0; t < targetsToTry.length; t++) {
      const addr = targetsToTry[t];
      const addrEnc = addr.replace("@", "%40");
      try {
        const qHogar = `("${addr}" OR to:"${addr}" OR "${addrEnc}") (${CONFIG.NETFLIX_FROM}) ${keywords}`.trim();
        const found = GmailApp.search(qHogar, 0, 10);
        if (found && found.length > 0) {
          for (let f = 0; f < found.length; f++) {
            const tid = found[f].getId ? found[f].getId() : ("idx_" + t + "_" + f);
            if (!threadMap[tid]) {
              threadMap[tid] = true;
              householdThreads.push(found[f]);
            }
          }
        }
      } catch (eh) {}
    }

    if (householdThreads.length > 0) {
      householdThreads.sort((a, b) => b.getLastMessageDate().getTime() - a.getLastMessageDate().getTime());
      const retryResult = procesarHilosNetflix(householdThreads, cleanTarget, action, ignoreCode, minTimestamp, ignoreCodes, seenMsgIds);
      if (retryResult && retryResult.success) {
        return retryResult;
      }
    }
  }

  return firstResult;
}

function escapeRegExpGas(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function contieneCorreoExacto(text, targetEmail) {
  if (!text || !targetEmail) return false;
  const escaped = escapeRegExpGas(targetEmail.toLowerCase());
  const re = new RegExp("(^|[^a-z0-9._%+\\-])" + escaped + "($|[^a-z0-9.\\-])", "i");
  return re.test(text);
}

/**
 * Procesa los mensajes de los hilos encontrados y extrae el resultado exacto
 */
function procesarHilosNetflix(threads, targetEmail, requestedAction, ignoreCode, minTimestamp, ignoreCodes, seenMsgIds) {
  const allMessages = [];
  const localMsgMap = {};
  for (let i = 0; i < threads.length; i++) {
    const msgs = threads[i].getMessages();
    for (let j = 0; j < msgs.length; j++) {
      const m = msgs[j];
      const mid = m.getId ? m.getId() : (m.getDate().getTime() + "_" + i + "_" + j);
      if (seenMsgIds && seenMsgIds[mid]) continue;
      if (localMsgMap[mid]) continue;
      localMsgMap[mid] = true;
      allMessages.push(m);
    }
  }

  // Ordenar de más nuevo a más viejo; para 'actualizar_hogar' o 'reset_password' revisar hasta 25 por si hay muchos correos previos
  allMessages.sort((a, b) => b.getDate().getTime() - a.getDate().getTime());
  const msgLimit = (requestedAction === "actualizar_hogar" || requestedAction === "reset_password") ? 25 : 15;
  const recentMessages = allMessages.slice(0, msgLimit);

  const now = new Date().getTime();
  const isNumberCode = (requestedAction === "login_code" || requestedAction === "verification_code");
  
  // Para enlaces: hasta 24 horas de vigencia. Para números: estrictamente 30 minutos (los códigos OTP expiran en 15 min)
  const MAX_AGE_MS = isNumberCode ? (30 * 60 * 1000) : (24 * 60 * 60 * 1000);
  const ignoredCodesMap = {};
  const registerIgnoredItem = function(rawVal) {
    const cleaned = String(rawVal || "").trim();
    if (!cleaned) return;
    ignoredCodesMap[cleaned] = true;
    if (requestedAction === "reset_password" || requestedAction === "auto") {
      let normReset = cleaned.replace(/&amp;|&#38;|&#x26;/gi, "&").replace(/[).,;'"<>\]\s]+$/, "").trim();
      if (normReset.toLowerCase().startsWith("http://")) {
        normReset = "https://" + normReset.slice(7);
      }
      if (normReset) ignoredCodesMap[normReset] = true;
    }
  };
  if (ignoreCodes) {
    String(ignoreCodes).split(",").forEach(registerIgnoredItem);
  }
  if (ignoreCode) {
    registerIgnoredItem(ignoreCode);
  }
  const minTs = minTimestamp && !isNaN(Number(minTimestamp)) ? Number(minTimestamp) : 0;

  const cleanTarget = targetEmail.trim().toLowerCase();
  const urlEncodedTarget = cleanTarget.replace("@", "%40");
  const plusEncodedTarget = cleanTarget.replace(/\+/g, "%2b").replace("@", "%40");

  // Búsqueda estricta en mensajes recientes asegurando que pertenezca EXACTAMENTE al destinatario objetivo
  for (let i = 0; i < recentMessages.length; i++) {
    const message = recentMessages[i];
    if (seenMsgIds && message.getId) {
      seenMsgIds[message.getId()] = true;
    }
    const msgDate = message.getDate().getTime();

    // Descartar mensajes fuera de la ventana de tiempo o anteriores al mínimo solicitado
    if (now - msgDate > MAX_AGE_MS) {
      continue;
    }
    if (minTs > 0 && msgDate <= minTs) {
      continue;
    }

    const rawTo = (message.getTo() || "").toLowerCase();
    const body = message.getPlainBody() || "";
    const htmlBody = message.getBody() || "";
    const subject = message.getSubject() || "";

    // Validación estricta de destinatario (SIN fallback a baseEmail para evitar cruce entre alias +tag)
    let matchesTarget = contieneCorreoExacto(rawTo, cleanTarget) ||
                        contieneCorreoExacto(body, cleanTarget) ||
                        contieneCorreoExacto(htmlBody, cleanTarget) ||
                        htmlBody.toLowerCase().includes(urlEncodedTarget) ||
                        htmlBody.toLowerCase().includes(plusEncodedTarget);

    if (!matchesTarget) {
      try {
        const rawContent = message.getRawContent ? message.getRawContent().toLowerCase() : "";
        // Solo inspeccionar cabeceras de destinatario directo (To, X-Original-To, Cc), no hops de Delivered-To del recolector
        if (rawContent) {
          const recipientHeaderLines = (rawContent.match(/^(?:to|x-original-to|cc):[^\r\n]*(?:\r?\n[ \t]+[^\r\n]*)*/gim) || []).join("\n");
          if (contieneCorreoExacto(recipientHeaderLines, cleanTarget)) {
            matchesTarget = true;
          }
        }
      } catch (err) {}
    }

    if (!matchesTarget) {
      continue;
    }

    const codeOrLink = extraerPorAccionNetflix(subject, body, htmlBody, requestedAction);
    if (codeOrLink) {
      const finalCode = (typeof codeOrLink === "object" && codeOrLink.code) ? codeOrLink.code : codeOrLink;
      if (ignoredCodesMap[String(finalCode).trim()]) {
        continue;
      }
      const finalAction = (typeof codeOrLink === "object" && codeOrLink.action) ? codeOrLink.action : requestedAction;
      const finalIsLink = (typeof codeOrLink === "object" && typeof codeOrLink.isLink === "boolean") ? codeOrLink.isLink : !isNumberCode;

      Logger.log(`[NETFLIX EXITO] ${cleanTarget} | Acción: ${finalAction} -> ${finalCode}`);
      enviarAlServidor(cleanTarget, finalCode, finalAction, subject, body || htmlBody);
      return {
        success: true,
        code: finalCode,
        email: cleanTarget,
        actionType: finalAction,
        isLink: finalIsLink,
        receivedAt: new Date(msgDate).toISOString()
      };
    }
  }

  // NOTA: Se eliminó PASADA 2 (Fallback sin filtro de destinatario) 
  // para garantizar que NUNCA se devuelva el código de otro usuario.

  return { 
    success: false, 
    message: isNumberCode
      ? "No se encontró ningún código numérico reciente para " + cleanTarget + ". Solicita el código en la pantalla de Netflix e inténtalo de nuevo."
      : "No se encontró ningún enlace reciente para " + cleanTarget + ". Solicita la confirmación en Netflix e inténtalo de nuevo.",
    actionType: requestedAction 
  };
}

/**
 * Extrae con exactitud el código o enlace según la acción requerida de Netflix
 * - login_code y verification_code -> EXCLUSIVAMENTE NÚMEROS
 * - actualizar_hogar, acceso_temporal y reset_password -> EXCLUSIVAMENTE ENLACES (LINKS)
 */
function extraerPorAccionNetflix(subject, body, htmlBody, actionType) {
  const normAction = normalizarAccion(actionType);

  // MODO DETECCIÓN AUTOMÁTICA
  if (normAction === "auto") {
    const linkHogar = extraerLinkNetflix(subject, body, htmlBody, "actualizar_hogar");
    if (linkHogar) return { code: linkHogar, action: "actualizar_hogar", isLink: true };

    const linkViaje = extraerLinkNetflix(subject, body, htmlBody, "acceso_temporal");
    if (linkViaje) return { code: linkViaje, action: "acceso_temporal", isLink: true };

    const linkReset = extraerLinkNetflix(subject, body, htmlBody, "reset_password");
    if (linkReset) return { code: linkReset, action: "reset_password", isLink: true };

    const code6 = extraerCodigoVerificacion6Digitos(subject, body, htmlBody);
    if (code6) return { code: code6, action: "verification_code", isLink: false };

    const code4 = extraerCodigoInicioSesion4Digitos(subject, body, htmlBody);
    if (code4) return { code: code4, action: "login_code", isLink: false };

    return null;
  }

  if (normAction === "login_code") {
    // 1. Código de Inicio de Sesión: ESTRICTAMENTE 4 DÍGITOS (para TV o pantalla)
    return extraerCodigoInicioSesion4Digitos(subject, body, htmlBody);
  } else if (normAction === "verification_code") {
    // 2. Código de Verificación: ESTRICTAMENTE 6 DÍGITOS (OTP numérico)
    return extraerCodigoVerificacion6Digitos(subject, body, htmlBody);
  } else {
    // 3, 4 y 5: Son ENLACES OFICIALES (LINKS)
    return extraerLinkNetflix(subject, body, htmlBody, normAction);
  }
}

/**
 * EXTRACTOR ESTRICTO DE CÓDIGO DE INICIO DE SESIÓN (EXACTAMENTE 4 DÍGITOS)
 * Diseñado específicamente para TV, pantalla o login de Netflix
 */
function extraerCodigoInicioSesion4Digitos(subject, body, htmlBody) {
  const cleanBody = (body || "").replace(/=\r?\n/g, "");
  const cleanHtml = (htmlBody || "").replace(/=\r?\n/g, "");
  const combined = (subject || "") + "\n" + cleanBody;

  // 1. Dígitos espaciados en HTML o texto (ej: "8 4 9 2")
  const spacedHtml = cleanHtml.match(/>\s*([0-9]\s+[0-9]\s+[0-9]\s+[0-9])\s*</);
  if (spacedHtml && spacedHtml[1]) {
    const code = spacedHtml[1].replace(/\s+/g, "");
    if (code.length === 4 && !esAnio(code)) return code;
  }

  const spacedText = combined.match(/\b([0-9]\s+[0-9]\s+[0-9]\s+[0-9])\b/);
  if (spacedText && spacedText[1]) {
    const code = spacedText[1].replace(/\s+/g, "");
    if (code.length === 4 && !esAnio(code)) return code;
  }

  // 2. Elemento HTML con tamaño de fuente grande o contenedor de código
  const bigFontMatch = cleanHtml.match(/font-size:\s*(?:2[4-9]|[3-9][0-9])px[^>]*>\s*([0-9\s]{4,6})\s*</i) ||
                       cleanHtml.match(/letter-spacing:\s*[^>]*>\s*([0-9\s]{4,6})\s*</i) ||
                       cleanHtml.match(/class=["'][^"']*(?:code|pin|otp|token)[^"']*["'][^>]*>\s*([0-9\s]{4,6})\s*</i);
  if (bigFontMatch && bigFontMatch[1]) {
    const code = bigFontMatch[1].replace(/\s+/g, "");
    if (code.length === 4 && !esAnio(code)) return code;
  }

  // 3. Dígitos en exactamente 4 celdas de tabla <td>8</td><td>4</td>...
  const cellRegex = /<td[^>]*>\s*([0-9])\s*<\/td>/gi;
  let cellMatch;
  const digits = [];
  while ((cellMatch = cellRegex.exec(cleanHtml)) !== null) {
    digits.push(cellMatch[1]);
    if (digits.length === 4) break;
  }
  if (digits.length === 4 && !esAnio(digits.join(""))) {
    return digits.join("");
  }

  // 4. Código precedido por texto clave ("iniciar sesión: 8492", "código para iniciar: 8492", "código es: 8492")
  const prefixedMatch = combined.match(/(?:iniciar\s+sesión|iniciar|sign-in|código|code|pin|clave|acceso)[\s\:\-]+([0-9]{4})\b/i) ||
                        combined.match(/\b([0-9]{4})\b[\s]+(?:es tu código|is your code|para iniciar|for sign-in)/i);
  if (prefixedMatch && prefixedMatch[1]) {
    const code = prefixedMatch[1].trim();
    if (!esAnio(code)) return code;
  }

  // 5. Código presente en el asunto del correo (ej: "8492 es tu código para iniciar sesión")
  const subjectMatch = (subject || "").match(/\b([0-9]{4})\b/);
  if (subjectMatch && subjectMatch[1]) {
    const code = subjectMatch[1].trim();
    if (!esAnio(code)) return code;
  }

  // 6. Secuencia aislada de exactamente 4 dígitos en el cuerpo (evitando años 2020-2030)
  const allMatches = cleanBody.match(/\b([0-9]{4})\b/g);
  if (allMatches) {
    for (let k = 0; k < allMatches.length; k++) {
      const cand = allMatches[k];
      if (cand.length === 4 && !esAnio(cand) && !cand.startsWith("19") && !cand.startsWith("202")) {
        return cand;
      }
    }
  }

  return null;
}

/**
 * EXTRACTOR ESTRICTO DE CÓDIGO DE VERIFICACIÓN (EXACTAMENTE 6 DÍGITOS)
 * Código OTP numérico de verificación de Netflix
 */
function extraerCodigoVerificacion6Digitos(subject, body, htmlBody) {
  const cleanBody = (body || "").replace(/=\r?\n/g, "");
  const cleanHtml = (htmlBody || "").replace(/=\r?\n/g, "");
  const combined = (subject || "") + "\n" + cleanBody;

  // 1. Dígitos espaciados en HTML o texto (ej: "1 2 3 4 5 6")
  const spacedHtml = cleanHtml.match(/>\s*([0-9]\s+[0-9]\s+[0-9]\s+[0-9]\s+[0-9]\s+[0-9])\s*</);
  if (spacedHtml && spacedHtml[1]) {
    const code = spacedHtml[1].replace(/\s+/g, "");
    if (code.length === 6) return code;
  }

  const spacedText = combined.match(/\b([0-9]\s+[0-9]\s+[0-9]\s+[0-9]\s+[0-9]\s+[0-9])\b/);
  if (spacedText && spacedText[1]) {
    const code = spacedText[1].replace(/\s+/g, "");
    if (code.length === 6) return code;
  }

  // 2. Elemento HTML con tamaño de fuente grande o contenedor de código OTP
  const bigFontMatch = cleanHtml.match(/font-size:\s*(?:2[4-9]|[3-9][0-9])px[^>]*>\s*([0-9\s]{6,8})\s*</i) ||
                       cleanHtml.match(/letter-spacing:\s*[^>]*>\s*([0-9\s]{6,8})\s*</i) ||
                       cleanHtml.match(/class=["'][^"']*(?:code|pin|otp|token|verification)[^"']*["'][^>]*>\s*([0-9\s]{6,8})\s*</i);
  if (bigFontMatch && bigFontMatch[1]) {
    const code = bigFontMatch[1].replace(/\s+/g, "");
    if (code.length === 6) return code;
  }

  // 3. Dígitos en exactamente 6 celdas de tabla <td>1</td><td>2</td>...
  const cellRegex = /<td[^>]*>\s*([0-9])\s*<\/td>/gi;
  let cellMatch;
  const digits = [];
  while ((cellMatch = cellRegex.exec(cleanHtml)) !== null) {
    digits.push(cellMatch[1]);
    if (digits.length === 6) break;
  }
  if (digits.length === 6) {
    return digits.join("");
  }

  // 4. Código precedido por texto clave de verificación ("código de verificación: 123456", "código es: 123456")
  const prefixedMatch = combined.match(/(?:verificación|verification|un\s+solo\s+uso|otp|código|code|clave)[\s\:\-]+([0-9]{6})\b/i) ||
                        combined.match(/\b([0-9]{6})\b[\s]+(?:es tu código|is your verification code|para verificar)/i);
  if (prefixedMatch && prefixedMatch[1]) {
    return prefixedMatch[1].trim();
  }

  // 5. Código de 6 dígitos en el asunto del correo (ej: "123456 es tu código de verificación")
  const subjectMatch = (subject || "").match(/\b([0-9]{6})\b/);
  if (subjectMatch && subjectMatch[1]) {
    return subjectMatch[1].trim();
  }

  // 6. Secuencia aislada de exactamente 6 dígitos en el cuerpo
  const allMatches = cleanBody.match(/\b([0-9]{6})\b/g);
  if (allMatches) {
    for (let k = 0; k < allMatches.length; k++) {
      const cand = allMatches[k];
      if (cand.length === 6) {
        return cand;
      }
    }
  }

  return null;
}

function esAnio(val) {
  const num = parseInt(val, 10);
  return num >= 2020 && num <= 2030;
}

/**
 * EXTRACTOR DE ENLACES OFICIALES (LINKS)
 * Diseñado específicamente para Hogar, Acceso Temporal y Restablecer Contraseña
 */
function extraerLinkNetflix(subject, body, htmlBody, action) {
  const cleanHtml = (htmlBody || "").replace(/=\r?\n/g, "");
  const cleanBody = (body || "").replace(/=\r?\n/g, "");

  // 1. ACTUALIZAR HOGAR NETFLIX (LINK)
  if (action === "actualizar_hogar") {
    return extraerLinkActualizarHogar(subject, cleanBody, cleanHtml);
  }

  // 2. ACCESO TEMPORAL / VIAJE (LINK)
  if (action === "acceso_temporal") {
    return extraerLinkAccesoTemporal(subject, cleanBody, cleanHtml);
  }

  // 3. RESTABLECER CONTRASEÑA (LINK)
  if (action === "reset_password") {
    return extraerLinkResetPassword(subject, cleanBody, cleanHtml);
  }

  return null;
}

function limpiarUrl(url) {
  if (!url) return null;
  const clean = url.replace(/&amp;/g, "&").replace(/[).,;'"<>]+$/, "").trim();
  // Descartar logotipos de Netflix, rastreadores de imagen o navegación general
  if (clean.includes("URL_LOGO") || clean.includes("lkid=URL_LOGO") || clean.includes("/browse?")) {
    return null;
  }
  return clean;
}

function decodificarTextoHtmlHogar(text) {
  if (!text) return "";
  let decoded = String(text)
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
    .replace(/&iquest;/gi, "¿")
    .replace(/&#(\d+);/g, function(_, num) {
      const code = parseInt(num, 10);
      return code > 0 ? String.fromCharCode(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, function(_, hex) {
      const code = parseInt(hex, 16);
      return code > 0 ? String.fromCharCode(code) : "";
    })
    .replace(/\s+/g, " ")
    .trim();

  if (!decoded) {
    const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let altMatch;
    while ((altMatch = altRe.exec(String(text))) !== null) {
      const altVal = (altMatch[1] || altMatch[2] || "").trim();
      if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
        decoded = altVal;
        break;
      }
    }
  }
  return decoded;
}

function normalizarTextoHogar(str) {
  if (!str) return "";
  return String(str).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function limpiarUrlHogar(rawUrl) {
  if (!rawUrl) return null;
  let candidate = String(rawUrl)
    .replace(/=\r?\n/g, "")
    .replace(/&amp;|&#38;|&#x26;/gi, "&")
    .replace(/[).,;'"<>\]\s]+$/, "")
    .trim();
  if (candidate.toLowerCase().startsWith("http://")) {
    candidate = "https://" + candidate.slice(7);
  }
  if (/url_logo|lkid=url_logo/i.test(candidate)) {
    return null;
  }
  if (!/^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com(?:\/|$)/i.test(candidate)) {
    return null;
  }
  const withoutOrigin = candidate.replace(/^https:\/\/([^\/?#]+)([^?#]*).*$/i, "$1|$2");
  const parts = withoutOrigin.split("|");
  const host = (parts[0] || "").toLowerCase();
  const pathname = (parts[1] || "/").toLowerCase();

  if (
    host === "help.netflix.com" ||
    pathname.startsWith("/help") ||
    pathname.startsWith("/browse") ||
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/legal") ||
    pathname.startsWith("/terms") ||
    pathname.indexOf("unsubscribe") !== -1 ||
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
  return candidate;
}

function extraerLinkActualizarHogar(subject, cleanBody, cleanHtml) {
  const html = /href\s*=3d|https?[^\s]*=3d/i.test(cleanHtml || "")
    ? String(cleanHtml || "").replace(/=3d/gi, "=")
    : String(cleanHtml || "");
  const body = /https?[^\s]*=3d/i.test(cleanBody || "")
    ? String(cleanBody || "").replace(/=3d/gi, "=")
    : String(cleanBody || "");

  const ctxNorm = normalizarTextoHogar(decodificarTextoHtmlHogar((subject || "") + " " + body + " " + html));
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
  const hasExplicitHogarPhrase =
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
  const hasGeneralHogarMention =
    ctxNorm.includes("hogar") ||
    ctxNorm.includes("household") ||
    ctxNorm.includes("ubicacion principal") ||
    ctxNorm.includes("primary location") ||
    ctxNorm.includes("red del hogar") ||
    (ctxNorm.includes("ubicacion") && (ctxNorm.includes("televisor") || ctxNorm.includes("tv")));
  const isHouseholdEmail =
    hasExplicitHogarPhrase || (hasGeneralHogarMention && !isExplicitTravel && !isExplicitReset);

  const directPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:account\/)?(?:update-household|update-primary-location|set-primary-location|primary-location|household)(?:\/|\?|$)/i;
  const trackingPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr\b|lnktrk)/i;
  const ctaLabelRe = /(?:^|[^a-z])(?:actualizar|hogar|si|fui\s+yo|envie|solicite|solicitud|confirmar|ubicacion|revisar|household|primary\s+location|yes|this\s+was\s+me|update|confirm|review)(?:[^a-z]|$)/i;
  const skipLabelRe = /(?:privacidad|privacy|centro\s+de\s+ayuda|help\s+center|\bayuda\b|terminos|terms|cancelar\s+suscripci|unsubscribe|preferencias)/i;

  let tier1Url = null;
  let tier2Url = null;

  // Analizar cada etiqueta <a> de forma segura con split para evitar cruzar etiquetas no cerradas o data-href
  const anchorChunks = html.split(/<a(?=[\s>])/i);
  for (let i = 1; i < anchorChunks.length; i++) {
    const seg = anchorChunks[i].split(/<\/a>/i)[0] || "";
    const tagEnd = seg.indexOf(">");
    if (tagEnd === -1) continue;
    const attrs = seg.slice(0, tagEnd);
    const innerHtml = seg.slice(tagEnd + 1);

    const hrefMatch = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i);
    if (!hrefMatch) continue;

    const url = limpiarUrlHogar(hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || "");
    if (!url) continue;

    const labelNorm = normalizarTextoHogar(decodificarTextoHtmlHogar(innerHtml));
    if (labelNorm && skipLabelRe.test(labelNorm)) continue;

    if (directPathRe.test(url)) {
      if ((isExplicitTravel || isExplicitReset) && !hasExplicitHogarPhrase && !/update|set/i.test(url)) {
        continue;
      }
      if (ctaLabelRe.test(labelNorm)) return url;
      if (!tier1Url) tier1Url = url;
      continue;
    }

    if (isHouseholdEmail && trackingPathRe.test(url) && labelNorm && ctaLabelRe.test(labelNorm)) {
      if (!tier2Url) tier2Url = url;
    }
  }

  if (tier1Url) return tier1Url;
  if (tier2Url) return tier2Url;

  // Respaldo global para URLs directas en HTML y texto plano
  const directGlobalRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:account\/)?(?:update-household|update-primary-location|set-primary-location|primary-location|household)(?:\/[^\s"'<>)\]]*|\?[^\s"'<>)\]]*|(?=$|[\s"'<>)\]])))/gi;
  const sources = [html, body];
  for (let s = 0; s < sources.length; s++) {
    let dMatch;
    while ((dMatch = directGlobalRe.exec(sources[s])) !== null) {
      const url = limpiarUrlHogar(dMatch[1]);
      if (!url) continue;
      if ((isExplicitTravel || isExplicitReset) && !hasExplicitHogarPhrase && !/update|set/i.test(url)) {
        continue;
      }
      return url;
    }
  }

  // Respaldo tracking en texto plano únicamente cuando el correo corresponde a Hogar
  if (isHouseholdEmail) {
    const trackingRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr|lnktrk)[^\s"'<>)\]]*)/gi;
    let tMatch;
    while ((tMatch = trackingRe.exec(body)) !== null) {
      const url = limpiarUrlHogar(tMatch[1]);
      if (!url) continue;
      const before = normalizarTextoHogar(body.slice(Math.max(0, tMatch.index - 80), tMatch.index));
      const around = normalizarTextoHogar(body.slice(Math.max(0, tMatch.index - 180), Math.min(body.length, tMatch.index + tMatch[0].length + 180)));
      if (skipLabelRe.test(before)) continue;
      if (ctaLabelRe.test(around)) return url;
    }
  }

  return null;
}

function limpiarUrlResetPassword(rawUrl) {
  if (!rawUrl) return null;
  let candidate = String(rawUrl)
    .replace(/=\r?\n/g, "")
    .replace(/&amp;|&#38;|&#x26;/gi, "&")
    .replace(/[).,;'"<>\]\s]+$/, "")
    .trim();
  if (candidate.toLowerCase().startsWith("http://")) {
    candidate = "https://" + candidate.slice(7);
  }
  if (/url_logo|lkid=url_logo/i.test(candidate)) {
    return null;
  }
  if (!/^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com(?:\/|$)/i.test(candidate)) {
    return null;
  }
  const withoutOrigin = candidate.replace(/^https:\/\/([^\/?#]+)([^?#]*).*$/i, "$1|$2");
  const parts = withoutOrigin.split("|");
  const host = (parts[0] || "").toLowerCase();
  const pathname = (parts[1] || "/").toLowerCase();

  if (
    host === "help.netflix.com" ||
    pathname.startsWith("/help") ||
    pathname.startsWith("/browse") ||
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/legal") ||
    pathname.startsWith("/terms") ||
    pathname.indexOf("unsubscribe") !== -1 ||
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
  return candidate;
}

function extraerLinkResetPassword(subject, cleanBody, cleanHtml) {
  const html = !/\bhref\s*=\s*["']/i.test(cleanHtml || "") && /href\s*=3d/i.test(cleanHtml || "")
    ? String(cleanHtml || "").replace(/=3d/gi, "=")
    : String(cleanHtml || "");
  const body = !/<a\b/i.test(cleanBody || "") && /https?[^\s]*=3d/i.test(cleanBody || "")
    ? String(cleanBody || "").replace(/=3d/gi, "=")
    : String(cleanBody || "");

  const collectImgAltReset = function(val) {
    const alts = [];
    const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let m;
    while ((m = altRe.exec(String(val || ""))) !== null) {
      const altVal = (m[1] || m[2] || "").trim();
      if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
        alts.push(altVal);
      }
    }
    return alts.join(" ");
  };

  const ctxNorm = normalizarTextoHogar(decodificarTextoHtmlHogar((subject || "") + " " + body + " " + html) + " " + collectImgAltReset(html));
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
  const hasExplicitResetPhrase =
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
  const hasGeneralResetMention =
    ctxNorm.includes("cambiar tu contrasena") ||
    ctxNorm.includes("cambiar contrasena") ||
    ctxNorm.includes("nueva contrasena") ||
    ctxNorm.includes("change password") ||
    ctxNorm.includes("contrasena") ||
    ctxNorm.includes("password") ||
    ctxNorm.includes("restablece") ||
    ctxNorm.includes("restablecer");
  const isResetEmail =
    hasExplicitResetPhrase || (hasGeneralResetMention && !isExplicitTravel && !isExplicitHogar && !isExplicitOtp);

  const directPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com(?:\/[a-z]{2}(?:-[a-z]{2})?)?(?:\/account)?\/(?:password|reset-password|loginhelp)(?:\/|\?|$)/i;
  const trackingPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr\b|lnktrk)/i;
  const ctaLabelRe = /(?:^|[^a-z])(?:restablecer|restablece|cambiar|recuperar|nueva\s+contrasena|contrasena|reset|password|change|forgot)(?:[^a-z]|$)/i;
  const skipLabelRe = /(?:privacidad|privacy|centro\s+de\s+ayuda|help\s+center|\bayuda\b|terminos|terms|cancelar\s+suscripci|unsubscribe|preferencias|iniciar\s+sesion)/i;

  let tier1Url = null;
  let tier2Url = null;

  const anchorChunks = html.split(/<a(?=[\s>])/i);
  for (let i = 1; i < anchorChunks.length; i++) {
    const seg = anchorChunks[i].split(/<\/a>/i)[0] || "";
    const tagEnd = seg.indexOf(">");
    if (tagEnd === -1) continue;
    const attrs = seg.slice(0, tagEnd);
    const innerHtml = seg.slice(tagEnd + 1);

    const hrefMatch = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i);
    if (!hrefMatch) continue;

    const url = limpiarUrlResetPassword(hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || "");
    if (!url) continue;

    const labelNorm = normalizarTextoHogar(decodificarTextoHtmlHogar(innerHtml));
    if (labelNorm && skipLabelRe.test(labelNorm)) continue;

    if (directPathRe.test(url)) {
      if ((isExplicitTravel || isExplicitHogar || isExplicitOtp) && !hasExplicitResetPhrase) {
        continue;
      }
      if (ctaLabelRe.test(labelNorm)) return url;
      if (!tier1Url) tier1Url = url;
      continue;
    }

    if (isResetEmail && trackingPathRe.test(url) && labelNorm && ctaLabelRe.test(labelNorm)) {
      if (!tier2Url) tier2Url = url;
    }
  }

  if (tier1Url) return tier1Url;
  if (tier2Url) return tier2Url;

  const directGlobalRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com(?:\/[a-z]{2}(?:-[a-z]{2})?)?(?:\/account)?\/(?:password|reset-password|loginhelp)(?:\/[^\s"'<>)\]]*|\?[^\s"'<>)\]]*|(?=$|[\s"'<>)\]])))/gi;
  const sources = [html, body];
  for (let s = 0; s < sources.length; s++) {
    let dMatch;
    while ((dMatch = directGlobalRe.exec(sources[s])) !== null) {
      const url = limpiarUrlResetPassword(dMatch[1]);
      if (!url) continue;
      if ((isExplicitTravel || isExplicitHogar || isExplicitOtp) && !hasExplicitResetPhrase) {
        continue;
      }
      return url;
    }
  }

  if (isResetEmail) {
    const trackingRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr|lnktrk)[^\s"'<>)\]]*)/gi;
    let tMatch;
    while ((tMatch = trackingRe.exec(body)) !== null) {
      const url = limpiarUrlResetPassword(tMatch[1]);
      if (!url) continue;
      const before = normalizarTextoHogar(body.slice(Math.max(0, tMatch.index - 80), tMatch.index));
      const around = normalizarTextoHogar(body.slice(Math.max(0, tMatch.index - 180), Math.min(body.length, tMatch.index + tMatch[0].length + 180)));
      if (skipLabelRe.test(before)) continue;
      if (ctaLabelRe.test(around)) return url;
    }
  }

  return null;
}

function limpiarUrlAccesoTemporal(rawUrl) {
  if (!rawUrl) return null;
  let candidate = String(rawUrl)
    .replace(/=\r?\n/g, "")
    .replace(/&amp;|&#38;|&#x26;/gi, "&")
    .replace(/[).,;'"<>\]\s]+$/, "")
    .trim();
  if (candidate.toLowerCase().startsWith("http://")) {
    candidate = "https://" + candidate.slice(7);
  }
  if (/url_logo|lkid=url_logo/i.test(candidate)) {
    return null;
  }
  if (!/^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com(?:\/|$)/i.test(candidate)) {
    return null;
  }
  const withoutOrigin = candidate.replace(/^https:\/\/([^\/?#]+)([^?#]*).*$/i, "$1|$2");
  const parts = withoutOrigin.split("|");
  const host = (parts[0] || "").toLowerCase();
  const pathname = (parts[1] || "/").toLowerCase();

  if (
    host === "help.netflix.com" ||
    pathname.startsWith("/help") ||
    pathname.startsWith("/browse") ||
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/legal") ||
    pathname.startsWith("/terms") ||
    pathname.indexOf("unsubscribe") !== -1 ||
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
  return candidate;
}

function extraerLinkAccesoTemporal(subject, cleanBody, cleanHtml) {
  const html = !/\bhref\s*=\s*["']/i.test(cleanHtml || "") && /href\s*=3d/i.test(cleanHtml || "")
    ? String(cleanHtml || "").replace(/=3d/gi, "=")
    : String(cleanHtml || "");
  const body = !/<a\b/i.test(cleanBody || "") && /https?[^\s]*=3d/i.test(cleanBody || "")
    ? String(cleanBody || "").replace(/=3d/gi, "=")
    : String(cleanBody || "");

  const collectImgAltTravel = function(val) {
    const alts = [];
    const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let m;
    while ((m = altRe.exec(String(val || ""))) !== null) {
      const altVal = (m[1] || m[2] || "").trim();
      if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
        alts.push(altVal);
      }
    }
    return alts.join(" ");
  };

  const ctxNorm = normalizarTextoHogar(decodificarTextoHtmlHogar((subject || "") + " " + body + " " + html) + " " + collectImgAltTravel(html));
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
  const hasExplicitTravelPhrase =
    ctxNorm.includes("codigo de acceso temporal") ||
    ctxNorm.includes("acceso temporal") ||
    ctxNorm.includes("temporary access") ||
    ctxNorm.includes("estas de viaje") ||
    ctxNorm.includes("estoy de viaje") ||
    ctxNorm.includes("you're traveling") ||
    ctxNorm.includes("travel/verify") ||
    ctxNorm.includes("verify-travel") ||
    ctxNorm.includes("account/travel");
  const hasGeneralTravelMention =
    ctxNorm.includes("viaje") ||
    ctxNorm.includes("travel") ||
    ctxNorm.includes("temporal");
  const isTravelEmail =
    hasExplicitTravelPhrase || (hasGeneralTravelMention && !isExplicitReset && !isExplicitHogar);

  const directPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:account\/travel\/verify|travel\/verify|verify-travel|account\/travel)(?:\/|\?|$)/i;
  const trackingPathRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr\b|lnktrk)/i;
  const ctaLabelRe = /(?:^|[^a-z])(?:obtener|enviar|codigo|viaje|temporal|acceso|confirmar|continuar|travel|get\s+code|temporary)(?:[^a-z]|$)/i;
  const skipLabelRe = /(?:privacidad|privacy|centro\s+de\s+ayuda|help\s+center|\bayuda\b|terminos|terms|cancelar\s+suscripci|unsubscribe|preferencias)/i;

  let tier1Url = null;
  let tier2Url = null;

  const anchorChunks = html.split(/<a(?=[\s>])/i);
  for (let i = 1; i < anchorChunks.length; i++) {
    const seg = anchorChunks[i].split(/<\/a>/i)[0] || "";
    const tagEnd = seg.indexOf(">");
    if (tagEnd === -1) continue;
    const attrs = seg.slice(0, tagEnd);
    const innerHtml = seg.slice(tagEnd + 1);

    const hrefMatch = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i);
    if (!hrefMatch) continue;

    const url = limpiarUrlAccesoTemporal(hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || "");
    if (!url) continue;

    const labelNorm = normalizarTextoHogar(decodificarTextoHtmlHogar(innerHtml));
    if (labelNorm && skipLabelRe.test(labelNorm)) continue;

    if (directPathRe.test(url)) {
      if (ctaLabelRe.test(labelNorm)) return url;
      if (!tier1Url) tier1Url = url;
      continue;
    }

    if (isTravelEmail && !(isExplicitReset || isExplicitHogar) && trackingPathRe.test(url) && labelNorm && ctaLabelRe.test(labelNorm)) {
      if (!tier2Url) tier2Url = url;
    }
  }

  if (tier1Url) return tier1Url;
  if (tier2Url) return tier2Url;

  const directGlobalRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:account\/travel\/verify|travel\/verify|verify-travel|account\/travel)(?:\/[^\s"'<>)\]]*|\?[^\s"'<>)\]]*|(?=$|[\s"'<>)\]])))/gi;
  const sources = [html, body];
  for (let s = 0; s < sources.length; s++) {
    let dMatch;
    while ((dMatch = directGlobalRe.exec(sources[s])) !== null) {
      const url = limpiarUrlAccesoTemporal(dMatch[1]);
      if (url) return url;
    }
  }

  if (isTravelEmail && !(isExplicitReset || isExplicitHogar)) {
    const trackingRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr|lnktrk)[^\s"'<>)\]]*)/gi;
    let tMatch;
    while ((tMatch = trackingRe.exec(body)) !== null) {
      const url = limpiarUrlAccesoTemporal(tMatch[1]);
      if (!url) continue;
      const before = normalizarTextoHogar(body.slice(Math.max(0, tMatch.index - 80), tMatch.index));
      const around = normalizarTextoHogar(body.slice(Math.max(0, tMatch.index - 180), Math.min(body.length, tMatch.index + tMatch[0].length + 180)));
      if (skipLabelRe.test(before)) continue;
      if (ctaLabelRe.test(around)) return url;
    }
  }

  return null;
}

/**
 * Envía el código o enlace extraído al Webhook central de Next.js
 */
function enviarAlServidor(email, codeOrLink, actionType, subject, body) {
  const targetUrl = CONFIG.BASE_URL + "/api/webhooks/incoming-code";
  const payload = {
    account_email: email,
    extracted_code: codeOrLink,
    action_type: actionType,
    raw_subject: subject,
    raw_body: body ? body.substring(0, 4000) : ""
  };

  try {
    UrlFetchApp.fetch(targetUrl, {
      method: "post",
      contentType: "application/json",
      headers: { "Authorization": "Bearer " + CONFIG.API_SECRET },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
  } catch (e) {
    Logger.log("Error enviando al webhook: " + e.message);
  }
}
