/**
 * GOOGLE APPS SCRIPT (GAS) - STREAMHUB / HOGARPRO
 * EXCLUSIVO NETFLIX - EXTRACTOR AUTOMÁTICO DE 5 ACCIONES
 * 
 * 1. Codigo de inicio de sesion (4 dígitos numéricos para TV / pantalla)
 * 2. Codigo de verificacion (dura 15 minutos - OTP numérico)
 * 3. Solicitar actualizar hogar netflix (link oficial directo)
 * 4. Codigo de acceso temporal (link oficial de viaje / fuera de casa)
 * 5. Reestablecer contraseña (link oficial directo para cambiar clave)
 * 
 * Instrucciones:
 * 1. Abre https://script.google.com/
 * 2. Pega este código.
 * 3. Configura el Activador (Trigger) para ejecutarse cada 1 minuto (is:unread)
 *    o usa doGet para consultas bajo demanda desde el panel web.
 */

const CONFIG = {
  BASE_URL: "https://hogarpro-xrhd.vercel.app",
  WEBHOOK_URL: "https://hogarpro-xrhd.vercel.app/api/webhooks/incoming-code",
  WEBHOOK_SECRET: (typeof PropertiesService !== "undefined" && PropertiesService.getScriptProperties().getProperty("API_SECRET")) || "token_ultra_secreto_para_proteger_endpoint_de_codigos_2026",
  SEARCH_QUERY: "is:unread (from:account.netflix.com OR from:netflix.com OR from:mailer.netflix.com)",
  MAX_THREADS: 10
};

/**
 * Función que busca correos bajo demanda vía HTTP GET
 */
function doGet(e) {
  const email = (e && e.parameter && e.parameter.email) ? e.parameter.email.trim().toLowerCase() : "";
  const rawActionType = (e && e.parameter && e.parameter.actionType) ? e.parameter.actionType.trim().toLowerCase() : "login_code";

  if (!email) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: "email requerido" }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  const result = buscarCodigoNetflix(email, rawActionType);
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  return doGet(e);
}

/**
 * Normaliza cualquier alias a las 5 opciones de Netflix
 */
function normalizarAccion(action) {
  if (!action) return "login_code";
  const a = action.toLowerCase().trim();
  if (a === "actualizar" || a === "actualizar_hogar" || a === "hogar") return "actualizar_hogar";
  if (a === "temporal" || a === "acceso_temporal" || a === "viaje") return "acceso_temporal";
  if (a === "login_confirm" || a === "verification_code" || a === "verificacion") return "verification_code";
  if (a === "reset_password" || a === "reset-password" || a === "clave" || a === "password" || a === "restablecer" || a === "reset" || a === "cambiar clave" || a === "cambiar_clave" || a === "restablecer_contrasena") return "reset_password";
  if (a === "login_code" || a === "login" || a === "inicio") return "login_code";
  return a;
}

/**
 * Función con Activador Automático para correos no leídos
 */
function processIncomingStreamingEmails() {
  const threads = GmailApp.search(CONFIG.SEARCH_QUERY, 0, CONFIG.MAX_THREADS);

  for (let i = 0; i < threads.length; i++) {
    const messages = threads[i].getMessages();

    for (let j = 0; j < messages.length; j++) {
      const message = messages[j];
      if (message.isUnread()) {
        const subject = message.getSubject() || "";
        const body = message.getPlainBody() || "";
        const htmlBody = message.getBody() || "";
        const toEmail = extraerDestinatarioExacto(message.getTo() || "", body, htmlBody);
        const actionType = clasificarMensajeNetflix(subject, body, htmlBody);
        const extracted = extraerPorAccionNetflix(subject, body, htmlBody, actionType);

        if (extracted && toEmail) {
          Logger.log(`[NETFLIX AUTOMÁTICO] ${actionType}: ${extracted} para ${toEmail}`);

          const success = sendCodeToWebhook({
            account_email: toEmail,
            extracted_code: extracted,
            action_type: actionType,
            raw_subject: subject,
            raw_body: (body || htmlBody).substring(0, 4000)
          });

          if (success) {
            message.markRead();
          }
        }
      }
    }
  }
}

/**
 * Búsqueda bajo demanda para una cuenta específica y acción solicitada
 */
function buscarCodigoNetflix(targetEmail, rawActionType) {
  const cleanTarget = targetEmail.trim().toLowerCase();
  const action = normalizarAccion(rawActionType);
  const netflixDomains = "from:account.netflix.com OR from:netflix.com OR from:mailer.netflix.com";

  let query = `to:${cleanTarget} (${netflixDomains})`;
  let threads = GmailApp.search(query, 0, 10);

  if (threads.length === 0) {
    query = `(${netflixDomains}) "${cleanTarget}"`;
    threads = GmailApp.search(query, 0, 10);
  }

  if (threads.length === 0) {
    return { success: false, message: "No se encontraron correos de Netflix para " + cleanTarget, actionType: action };
  }

  threads.sort((a, b) => b.getLastMessageDate().getTime() - a.getLastMessageDate().getTime());

  const allMessages = [];
  for (let i = 0; i < threads.length; i++) {
    const msgs = threads[i].getMessages();
    for (let j = 0; j < msgs.length; j++) {
      allMessages.push(msgs[j]);
    }
  }

  allMessages.sort((a, b) => b.getDate().getTime() - a.getDate().getTime());

  const now = new Date().getTime();
  const MAX_MESSAGE_AGE_MS = 15 * 60 * 1000; // Máximo 15 minutos

  for (let i = 0; i < allMessages.length; i++) {
    const message = allMessages[i];
    const msgDate = message.getDate().getTime();
    if (now - msgDate > MAX_MESSAGE_AGE_MS) continue;

    const rawTo = (message.getTo() || "").toLowerCase();
    const body = message.getPlainBody() || "";
    const htmlBody = message.getBody() || "";
    const subject = message.getSubject() || "";

    const actualRecipient = extraerDestinatarioExacto(rawTo, body, htmlBody);
    if (actualRecipient !== cleanTarget && !rawTo.includes(cleanTarget)) continue;

    const detectedAction = clasificarMensajeNetflix(subject, body, htmlBody);
    if (action && normalizarAccion(action) !== normalizarAccion(detectedAction)) {
      continue;
    }

    const codeOrLink = extraerPorAccionNetflix(subject, body, htmlBody, action);
    if (codeOrLink) {
      sendCodeToWebhook({
        account_email: cleanTarget,
        extracted_code: codeOrLink,
        action_type: action,
        raw_subject: subject,
        raw_body: (body || htmlBody).substring(0, 4000)
      });

      return {
        success: true,
        code: codeOrLink,
        email: cleanTarget,
        actionType: action,
        isLink: codeOrLink.startsWith("http://") || codeOrLink.startsWith("https://")
      };
    }
  }

  return { success: false, message: "No se encontró ningún correo reciente (últimos 15 min) para la opción: " + action, actionType: action };
}

/**
 * Clasifica con precisión el mensaje de Netflix en una de las 5 opciones
 */
function clasificarMensajeNetflix(subject, body, htmlBody) {
  const htmlFallbackText = !body && htmlBody
    ? String(htmlBody).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
    : "";
  const combined = ((subject || "") + " " + (body || htmlFallbackText)).toLowerCase();

  // 1. Restablecer contraseña (frases explícitas)
  if (combined.includes("restablece tu contraseña") || combined.includes("restablecer contraseña") ||
    combined.includes("restablecer tu contraseña") || combined.includes("restablece la contraseña") ||
    combined.includes("reset your password") || combined.includes("reset password") ||
    combined.includes("password reset") || combined.includes("cambiar contraseña") ||
    combined.includes("cambiar tu contraseña") || combined.includes("account/password") ||
    combined.includes("reset-password") || combined.includes("netflix.com/password?")) {
    return "reset_password";
  }

  // 2. Actualizar hogar explícito (prioritario incluso si menciona "de viaje" en texto informativo)
  if (combined.includes("actualizar tu hogar") || combined.includes("actualizar hogar") ||
    combined.includes("update your netflix household") || combined.includes("update household") ||
    combined.includes("update-household") || combined.includes("update-primary-location") ||
    combined.includes("set-primary-location") || combined.includes("confirmar ubicacion") ||
    combined.includes("confirmar ubicación") || combined.includes("confirmar tu ubicacion") ||
    combined.includes("confirmar tu ubicación") || combined.includes("confirm location") ||
    combined.includes("red del hogar")) {
    return "actualizar_hogar";
  }

  // 3. Acceso temporal (Estoy de viaje / TV fuera de casa)
  if (combined.includes("código de acceso temporal") || combined.includes("acceso temporal") ||
    combined.includes("estás de viaje") || combined.includes("estoy de viaje") ||
    combined.includes("temporary access") || combined.includes("travel/verify") || combined.includes("verify-travel")) {
    return "acceso_temporal";
  }

  // 4. Actualizar hogar por menciones generales (cuando no corresponde a Acceso Temporal)
  if (combined.includes("hogar con netflix") || combined.includes("ubicacion principal") ||
    combined.includes("ubicación principal") || combined.includes("primary location")) {
    return "actualizar_hogar";
  }

  // 4. Código de verificación (dura 15 minutos)
  if (combined.includes("código de verificación") || combined.includes("codigo de verificacion") ||
    combined.includes("verificación") || combined.includes("verification code") ||
    combined.includes("15 minutos") || combined.includes("un solo uso") || combined.includes("one-time code")) {
    return "verification_code";
  }

  // 5. Código de inicio de sesión (TV / pantalla)
  if (combined.includes("iniciar sesión") || combined.includes("iniciar sesion") ||
    combined.includes("sign-in code") || combined.includes("código para iniciar") ||
    combined.includes("tu código para iniciar")) {
    return "login_code";
  }

  return "login_code";
}

/**
 * Extrae código de 4 dígitos, OTP o enlace según la opción de Netflix
 */
function extraerPorAccionNetflix(subject, body, htmlBody, actionType) {
  const normAction = normalizarAccion(actionType);
  const rawBody = (body || "").replace(/=\r?\n/g, "");
  const cleanBody = /https?[^\s]*=3d/i.test(rawBody) ? rawBody.replace(/=3d/gi, "=") : rawBody;
  const fullText = subject + "\n" + cleanBody;

  // 1. ACTUALIZAR HOGAR (LINK)
  if (normAction === "actualizar_hogar") {
    const decodeInner = (val) => {
      let decoded = String(val || "")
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
        .replace(/&#(\d+);/g, function (_, num) {
          const code = parseInt(num, 10);
          return code > 0 ? String.fromCharCode(code) : "";
        })
        .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
          const code = parseInt(hex, 16);
          return code > 0 ? String.fromCharCode(code) : "";
        })
        .replace(/\s+/g, " ")
        .trim();
      if (!decoded) {
        const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
        let altMatch;
        while ((altMatch = altRe.exec(String(val || ""))) !== null) {
          const altVal = (altMatch[1] || altMatch[2] || "").trim();
          if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
            decoded = altVal;
            break;
          }
        }
      }
      return decoded;
    };
    const normalizeAccents = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const rawHtml = (htmlBody || "").replace(/=\r?\n/g, "");
    const cleanHtml = /href\s*=3d|https?[^\s]*=3d/i.test(rawHtml) ? rawHtml.replace(/=3d/gi, "=") : rawHtml;
    const ctx = normalizeAccents(decodeInner((subject || "") + " " + cleanBody + " " + cleanHtml));
    const isTravel = ctx.includes("acceso temporal") || ctx.includes("temporary access") || ctx.includes("estas de viaje") || ctx.includes("estoy de viaje") || ctx.includes("you're traveling");
    const isReset = ctx.includes("restablece tu contrasena") || ctx.includes("restablecer contrasena") || ctx.includes("reset your password") || ctx.includes("cambiar contrasena");
    const hasExplicitHogar =
      ctx.includes("actualizar tu hogar") ||
      ctx.includes("actualizar hogar") ||
      ctx.includes("update your netflix household") ||
      ctx.includes("update household") ||
      ctx.includes("confirmar ubicacion") ||
      ctx.includes("confirmar tu ubicacion") ||
      ctx.includes("confirm location") ||
      ctx.includes("update-household") ||
      ctx.includes("update-primary-location") ||
      ctx.includes("set-primary-location");
    const hasGeneralHogar =
      ctx.includes("hogar") ||
      ctx.includes("household") ||
      ctx.includes("ubicacion principal") ||
      ctx.includes("primary location") ||
      ctx.includes("red del hogar") ||
      (ctx.includes("ubicacion") && (ctx.includes("televisor") || ctx.includes("tv")));
    const isHousehold = hasExplicitHogar || (hasGeneralHogar && !isTravel && !isReset);
    const directRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:account\/)?(?:update-household|update-primary-location|set-primary-location|primary-location|household)(?:\/|\?|$)/i;
    const ctaRe = /(?:^|[^a-z])(?:actualizar|hogar|si|fui\s+yo|envie|solicite|solicitud|confirmar|ubicacion|revisar|household|primary\s+location|yes|this\s+was\s+me|update|confirm|review)(?:[^a-z]|$)/i;
    const skipRe = /(?:privacidad|privacy|centro\s+de\s+ayuda|help\s+center|\bayuda\b|terminos|terms|cancelar\s+suscripci|unsubscribe|preferencias)/i;
    const cleanCandidate = (raw) => {
      if (!raw) return null;
      let u = String(raw).replace(/=\r?\n/g, "").replace(/&amp;|&#38;|&#x26;/gi, "&").replace(/[).,;'"<>\]\s]+$/, "").trim();
      if (u.toLowerCase().startsWith("http://")) u = "https://" + u.slice(7);
      if (/url_logo|lkid=url_logo/i.test(u)) return null;
      if (!/^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com(?:\/|$)/i.test(u)) return null;
      const withoutOrigin = u.replace(/^https:\/\/([^\/?#]+)([^?#]*).*$/i, "$1|$2");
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
      return u;
    };
    if (cleanHtml) {
      const chunks = cleanHtml.split(/<a(?=[\s>])/i);
      let fallbackTier1 = null;
      let fallbackTier2 = null;
      for (let i = 1; i < chunks.length; i++) {
        const seg = chunks[i].split(/<\/a>/i)[0] || "";
        const tagEnd = seg.indexOf(">");
        if (tagEnd === -1) continue;
        const attrs = seg.slice(0, tagEnd);
        const hm = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i);
        if (!hm) continue;
        const candUrl = cleanCandidate(hm[1] || hm[2] || hm[3]);
        if (!candUrl) continue;
        const inner = normalizeAccents(decodeInner(seg.slice(tagEnd + 1)));
        if (inner && skipRe.test(inner)) continue;
        if (directRe.test(candUrl)) {
          if ((isTravel || isReset) && !hasExplicitHogar && !/update|set/i.test(candUrl)) continue;
          if (ctaRe.test(inner)) return candUrl;
          if (!fallbackTier1) fallbackTier1 = candUrl;
        } else if (isHousehold && /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr\b|lnktrk)/i.test(candUrl) && inner && ctaRe.test(inner)) {
          if (!fallbackTier2) fallbackTier2 = candUrl;
        }
      }
      if (fallbackTier1) return fallbackTier1;
      if (fallbackTier2) return fallbackTier2;
    }
    const textRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:account\/)?(?:update-household|update-primary-location|set-primary-location|primary-location|household)(?:\/[^\s"'<>)\]]*|\?[^\s"'<>)\]]*|(?=$|[\s"'<>)\]])))/gi;
    const sources = [cleanHtml, cleanBody];
    for (let s = 0; s < sources.length; s++) {
      let tm;
      while ((tm = textRe.exec(sources[s])) !== null) {
        const cu = cleanCandidate(tm[1]);
        if (!cu) continue;
        if ((isTravel || isReset) && !hasExplicitHogar && !/update|set/i.test(cu)) continue;
        return cu;
      }
    }
    if (isHousehold) {
      const trackRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr|lnktrk)[^\s"'<>)\]]*)/gi;
      let tm;
      while ((tm = trackRe.exec(cleanBody)) !== null) {
        const cu = cleanCandidate(tm[1]);
        if (!cu) continue;
        const before = normalizeAccents(cleanBody.slice(Math.max(0, tm.index - 80), tm.index));
        const around = normalizeAccents(cleanBody.slice(Math.max(0, tm.index - 180), Math.min(cleanBody.length, tm.index + tm[0].length + 180)));
        if (skipRe.test(before)) continue;
        if (ctaRe.test(around)) return cu;
      }
    }
  }

  // 2. ACCESO TEMPORAL (LINK)
  if (normAction === "acceso_temporal") {
    const decodeInnerTravel = (val) => {
      let decoded = String(val || "")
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
        while ((altMatch = altRe.exec(String(val || ""))) !== null) {
          const altVal = (altMatch[1] || altMatch[2] || "").trim();
          if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
            decoded = altVal;
            break;
          }
        }
      }
      return decoded;
    };
    const normalizeAccentsTravel = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const rawHtmlTravel = (htmlBody || "").replace(/=\r?\n/g, "");
    const cleanHtmlTravel = !/\bhref\s*=\s*["']/i.test(rawHtmlTravel) && /href\s*=3d/i.test(rawHtmlTravel) ? rawHtmlTravel.replace(/=3d/gi, "=") : rawHtmlTravel;
    const ctxTravel = normalizeAccentsTravel(decodeInnerTravel((subject || "") + " " + cleanBody + " " + cleanHtmlTravel));
    const isResetCtx = ctxTravel.includes("restablece tu contrasena") || ctxTravel.includes("restablecer tu contrasena") || ctxTravel.includes("restablecer contrasena") || ctxTravel.includes("reset your password") || ctxTravel.includes("reset password") || ctxTravel.includes("account/password") || ctxTravel.includes("reset-password") || ctxTravel.includes("password?");
    const isHogarCtx = ctxTravel.includes("actualizar tu hogar") || ctxTravel.includes("actualizar hogar") || ctxTravel.includes("update your netflix household") || ctxTravel.includes("update household") || ctxTravel.includes("confirmar ubicacion") || ctxTravel.includes("confirm location");
    const hasExplicitTravel =
      ctxTravel.includes("codigo de acceso temporal") ||
      ctxTravel.includes("acceso temporal") ||
      ctxTravel.includes("temporary access") ||
      ctxTravel.includes("estas de viaje") ||
      ctxTravel.includes("estoy de viaje") ||
      ctxTravel.includes("you're traveling") ||
      ctxTravel.includes("travel/verify") ||
      ctxTravel.includes("verify-travel") ||
      ctxTravel.includes("account/travel");
    const hasGeneralTravel = ctxTravel.includes("viaje") || ctxTravel.includes("travel") || ctxTravel.includes("temporal");
    const isTravelEmail = hasExplicitTravel || (hasGeneralTravel && !isResetCtx && !isHogarCtx);
    const directTravelRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:account\/travel\/verify|travel\/verify|verify-travel|account\/travel)(?:\/|\?|$)/i;
    const ctaTravelRe = /(?:^|[^a-z])(?:obtener|enviar|codigo|viaje|temporal|acceso|confirmar|continuar|travel|get\s+code|temporary)(?:[^a-z]|$)/i;
    const skipTravelRe = /(?:privacidad|privacy|centro\s+de\s+ayuda|help\s+center|\bayuda\b|terminos|terms|cancelar\s+suscripci|unsubscribe|preferencias)/i;
    const cleanTravelCand = (raw) => {
      if (!raw) return null;
      let u = String(raw).replace(/=\r?\n/g, "").replace(/&amp;|&#38;|&#x26;/gi, "&").replace(/[).,;'"<>\]\s]+$/, "").trim();
      if (u.toLowerCase().startsWith("http://")) u = "https://" + u.slice(7);
      if (/url_logo|lkid=url_logo/i.test(u)) return null;
      if (!/^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com(?:\/|$)/i.test(u)) return null;
      const withoutOrigin = u.replace(/^https:\/\/([^\/?#]+)([^?#]*).*$/i, "$1|$2");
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
      return u;
    };
    if (cleanHtmlTravel) {
      const chunks = cleanHtmlTravel.split(/<a(?=[\s>])/i);
      let fallbackTier1 = null;
      let fallbackTier2 = null;
      for (let i = 1; i < chunks.length; i++) {
        const seg = chunks[i].split(/<\/a>/i)[0] || "";
        const tagEnd = seg.indexOf(">");
        if (tagEnd === -1) continue;
        const attrs = seg.slice(0, tagEnd);
        const hm = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i);
        if (!hm) continue;
        const candUrl = cleanTravelCand(hm[1] || hm[2] || hm[3]);
        if (!candUrl) continue;
        const inner = normalizeAccentsTravel(decodeInnerTravel(seg.slice(tagEnd + 1)));
        if (inner && skipTravelRe.test(inner)) continue;
        if (directTravelRe.test(candUrl)) {
          if (ctaTravelRe.test(inner)) return candUrl;
          if (!fallbackTier1) fallbackTier1 = candUrl;
        } else if (isTravelEmail && !(isResetCtx || isHogarCtx) && /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr\b|lnktrk)/i.test(candUrl) && inner && ctaTravelRe.test(inner)) {
          if (!fallbackTier2) fallbackTier2 = candUrl;
        }
      }
      if (fallbackTier1) return fallbackTier1;
      if (fallbackTier2) return fallbackTier2;
    }
    const textTravelRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:account\/travel\/verify|travel\/verify|verify-travel|account\/travel)(?:\/[^\s"'<>)\]]*|\?[^\s"'<>)\]]*|(?=$|[\s"'<>)\]])))/gi;
    const sources = [cleanHtmlTravel, cleanBody];
    for (let s = 0; s < sources.length; s++) {
      let tm;
      while ((tm = textTravelRe.exec(sources[s])) !== null) {
        const cu = cleanTravelCand(tm[1]);
        if (cu) return cu;
      }
    }
    if (isTravelEmail && !(isResetCtx || isHogarCtx)) {
      const trackRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr|lnktrk)[^\s"'<>)\]]*)/gi;
      let tm;
      while ((tm = trackRe.exec(cleanBody)) !== null) {
        const cu = cleanTravelCand(tm[1]);
        if (!cu) continue;
        const before = normalizeAccentsTravel(cleanBody.slice(Math.max(0, tm.index - 80), tm.index));
        const around = normalizeAccentsTravel(cleanBody.slice(Math.max(0, tm.index - 180), Math.min(cleanBody.length, tm.index + tm[0].length + 180)));
        if (skipTravelRe.test(before)) continue;
        if (ctaTravelRe.test(around)) return cu;
      }
    }
  }

  // 3. RESTABLECER CONTRASEÑA (LINK)
  if (normAction === "reset_password") {
    const decodeInnerReset = (val) => {
      let decoded = String(val || "")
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
        .replace(/&#(\d+);/g, function (_, num) {
          const code = parseInt(num, 10);
          return code > 0 ? String.fromCharCode(code) : "";
        })
        .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
          const code = parseInt(hex, 16);
          return code > 0 ? String.fromCharCode(code) : "";
        })
        .replace(/\s+/g, " ")
        .trim();
      if (!decoded) {
        const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
        let altMatch;
        while ((altMatch = altRe.exec(String(val || ""))) !== null) {
          const altVal = (altMatch[1] || altMatch[2] || "").trim();
          if (altVal && !/^(?:netflix|logo)$/i.test(altVal)) {
            decoded = altVal;
            break;
          }
        }
      }
      return decoded;
    };
    const collectAltReset = (val) => {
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
    const normalizeAccentsReset = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const rawHtmlReset = (htmlBody || "").replace(/=\r?\n/g, "");
    const cleanHtmlReset = !/\bhref\s*=\s*["']/i.test(rawHtmlReset) && /href\s*=3d/i.test(rawHtmlReset) ? rawHtmlReset.replace(/=3d/gi, "=") : rawHtmlReset;
    const ctxReset = normalizeAccentsReset(decodeInnerReset((subject || "") + " " + cleanBody + " " + cleanHtmlReset) + " " + collectAltReset(cleanHtmlReset));
    const isTravelCtx = ctxReset.includes("acceso temporal") || ctxReset.includes("temporary access") || ctxReset.includes("estas de viaje") || ctxReset.includes("estoy de viaje") || ctxReset.includes("you're traveling");
    const isHogarCtx = ctxReset.includes("actualizar tu hogar") || ctxReset.includes("actualizar hogar") || ctxReset.includes("update your netflix household") || ctxReset.includes("update household") || ctxReset.includes("confirmar ubicacion") || ctxReset.includes("confirm location");
    const isOtpCtx =
      ctxReset.includes("codigo de inicio de sesion") ||
      ctxReset.includes("sign-in code") ||
      ctxReset.includes("tu codigo para iniciar") ||
      ctxReset.includes("codigo de verificacion") ||
      ctxReset.includes("verification code") ||
      ctxReset.includes("codigo de un solo uso") ||
      ctxReset.includes("one-time code");
    const hasExplicitReset =
      ctxReset.includes("restablece tu contrasena") ||
      ctxReset.includes("restablecer tu contrasena") ||
      ctxReset.includes("restablecer contrasena") ||
      ctxReset.includes("restablece la contrasena") ||
      ctxReset.includes("reset your password") ||
      ctxReset.includes("reset password") ||
      ctxReset.includes("password reset") ||
      ctxReset.includes("account/password") ||
      ctxReset.includes("reset-password") ||
      ctxReset.includes("password?");
    const hasGeneralReset =
      ctxReset.includes("cambiar tu contrasena") ||
      ctxReset.includes("cambiar contrasena") ||
      ctxReset.includes("nueva contrasena") ||
      ctxReset.includes("change password") ||
      ctxReset.includes("contrasena") ||
      ctxReset.includes("password") ||
      ctxReset.includes("restablece") ||
      ctxReset.includes("restablecer");
    const isResetEmail = hasExplicitReset || (hasGeneralReset && !isTravelCtx && !isHogarCtx && !isOtpCtx);
    const directResetRe = /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com(?:\/[a-z]{2}(?:-[a-z]{2})?)?(?:\/account)?\/(?:password|reset-password|loginhelp)(?:\/|\?|$)/i;
    const ctaResetRe = /(?:^|[^a-z])(?:restablecer|restablece|cambiar|recuperar|nueva\s+contrasena|contrasena|reset|password|change|forgot)(?:[^a-z]|$)/i;
    const skipResetRe = /(?:privacidad|privacy|centro\s+de\s+ayuda|help\s+center|\bayuda\b|terminos|terms|cancelar\s+suscripci|unsubscribe|preferencias|iniciar\s+sesion)/i;
    const cleanResetCand = (raw) => {
      if (!raw) return null;
      let u = String(raw).replace(/=\r?\n/g, "").replace(/&amp;|&#38;|&#x26;/gi, "&").replace(/[).,;'"<>\]\s]+$/, "").trim();
      if (u.toLowerCase().startsWith("http://")) u = "https://" + u.slice(7);
      if (/url_logo|lkid=url_logo/i.test(u)) return null;
      if (!/^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com(?:\/|$)/i.test(u)) return null;
      const withoutOrigin = u.replace(/^https:\/\/([^\/?#]+)([^?#]*).*$/i, "$1|$2");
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
      return u;
    };
    if (cleanHtmlReset) {
      const chunks = cleanHtmlReset.split(/<a(?=[\s>])/i);
      let fallbackTier1 = null;
      let fallbackTier2 = null;
      for (let i = 1; i < chunks.length; i++) {
        const seg = chunks[i].split(/<\/a>/i)[0] || "";
        const tagEnd = seg.indexOf(">");
        if (tagEnd === -1) continue;
        const attrs = seg.slice(0, tagEnd);
        const hm = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i);
        if (!hm) continue;
        const candUrl = cleanResetCand(hm[1] || hm[2] || hm[3]);
        if (!candUrl) continue;
        const inner = normalizeAccentsReset(decodeInnerReset(seg.slice(tagEnd + 1)));
        if (inner && skipResetRe.test(inner)) continue;
        if (directResetRe.test(candUrl)) {
          if ((isTravelCtx || isHogarCtx || isOtpCtx) && !hasExplicitReset) continue;
          if (ctaResetRe.test(inner)) return candUrl;
          if (!fallbackTier1) fallbackTier1 = candUrl;
        } else if (isResetEmail && /^https:\/\/(?:[a-z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr\b|lnktrk)/i.test(candUrl) && inner && ctaResetRe.test(inner)) {
          if (!fallbackTier2) fallbackTier2 = candUrl;
        }
      }
      if (fallbackTier1) return fallbackTier1;
      if (fallbackTier2) return fallbackTier2;
    }
    const textResetRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com(?:\/[a-z]{2}(?:-[a-z]{2})?)?(?:\/account)?\/(?:password|reset-password|loginhelp)(?:\/[^\s"'<>)\]]*|\?[^\s"'<>)\]]*|(?=$|[\s"'<>)\]])))/gi;
    const sources = [cleanHtmlReset, cleanBody];
    for (let s = 0; s < sources.length; s++) {
      let tm;
      while ((tm = textResetRe.exec(sources[s])) !== null) {
        const cu = cleanResetCand(tm[1]);
        if (!cu) continue;
        if ((isTravelCtx || isHogarCtx || isOtpCtx) && !hasExplicitReset) continue;
        return cu;
      }
    }
    if (isResetEmail) {
      const trackRe = /(https?:\/\/(?:[a-zA-Z0-9-]+\.)*netflix\.com\/(?:email\/click|nmtr|lnktrk)[^\s"'<>)\]]*)/gi;
      let tm;
      while ((tm = trackRe.exec(cleanBody)) !== null) {
        const cu = cleanResetCand(tm[1]);
        if (!cu) continue;
        const before = normalizeAccentsReset(cleanBody.slice(Math.max(0, tm.index - 80), tm.index));
        const around = normalizeAccentsReset(cleanBody.slice(Math.max(0, tm.index - 180), Math.min(cleanBody.length, tm.index + tm[0].length + 180)));
        if (skipResetRe.test(before)) continue;
        if (ctaResetRe.test(around)) return cu;
      }
    }
  }

  // 4. CÓDIGO DE INICIO DE SESIÓN (4 DÍGITOS PARA TV O PANTALLA)
  if (normAction === "login_code") {
    const spaced4 = fullText.match(/\b([0-9]\s+[0-9]\s+[0-9]\s+[0-9])\b/);
    if (spaced4 && spaced4[1]) return spaced4[1].replace(/\s+/g, "");

    const prefixed4 = fullText.match(/(?:código|code|pin|clave|acceso|iniciar\s+sesión)[\s\:\-]+([0-9]{4})\b/i) ||
      fullText.match(/\b([0-9]{4})[\s]+(?:es tu código|is your code)/i);
    if (prefixed4 && prefixed4[1]) return prefixed4[1].trim();

    const four = fullText.match(/\b([0-9]{4})\b/);
    if (four && four[1]) return four[1].trim();
  }

  // 5. CÓDIGO DE VERIFICACIÓN (DURA 15 MINUTOS - OTP NUMÉRICO)
  if (normAction === "verification_code") {
    const prefixedOtp = fullText.match(/(?:verificación|verification|un\s+solo\s+uso|otp|código|code)[\s\:\-]+([0-9]{4,6})\b/i) ||
      fullText.match(/\b([0-9]{4,6})[\s]+(?:es tu código|is your verification code)/i);
    if (prefixedOtp && prefixedOtp[1]) return prefixedOtp[1].trim();

    const spaced = fullText.match(/\b([0-9]\s+[0-9]\s+[0-9]\s+[0-9](?:\s+[0-9]\s+[0-9])?)\b/);
    if (spaced && spaced[1]) return spaced[1].replace(/\s+/g, "");

    const otpMatch = fullText.match(/\b([0-9]{4,6})\b/);
    if (otpMatch && otpMatch[1]) return otpMatch[1].trim();
  }

  return null;
}

/**
 * Extrae el destinatario exacto
 */
function extraerDestinatarioExacto(toHeader, body, htmlBody) {
  const match = toHeader.match(/<([^>]+)>/) || [null, toHeader];
  let email = (match[1] || toHeader).trim().toLowerCase().replace(/['"<>\s]/g, "");

  if (!email.includes("+")) {
    const combined = body + " " + htmlBody;
    const aliasMatch = combined.match(/([a-zA-Z0-9._%+-]+\+[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (aliasMatch && aliasMatch[1]) {
      return aliasMatch[1].trim().toLowerCase();
    }
  }

  return email;
}

/**
 * Envía el código al Webhook Next.js
 */
function sendCodeToWebhook(payload) {
  const options = {
    method: "post",
    contentType: "application/json",
    headers: {
      "Authorization": "Bearer " + CONFIG.WEBHOOK_SECRET
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  try {
    const response = UrlFetchApp.fetch(CONFIG.WEBHOOK_URL, options);
    const responseCode = response.getResponseCode();
    return responseCode >= 200 && responseCode < 300;
  } catch (error) {
    Logger.log("Error enviando al Webhook: " + error.toString());
    return false;
  }
}
