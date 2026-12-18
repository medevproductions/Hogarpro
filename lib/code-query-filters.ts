export interface CodeRepeatGuard {
  email: string;
  actionType: string;
  ignoreCodes: string[];
  minTimestamp: number;
}

const MAX_IGNORED_HISTORY = 12;

export function parseIgnoredCodes(
  ignoreCode?: string | null,
  ignoreCodes?: string | null
): Set<string> {
  const result = new Set<string>();

  if (ignoreCodes) {
    for (const raw of String(ignoreCodes).split(",")) {
      const cleaned = raw.trim();
      if (cleaned) {
        result.add(cleaned);
        if (result.size >= MAX_IGNORED_HISTORY * 2) break;
      }
    }
  }

  if (ignoreCode) {
    const cleaned = String(ignoreCode).trim();
    if (cleaned) {
      result.add(cleaned);
    }
  }

  return result;
}

export function extractCodeTimestampMs(
  receivedAt?: string | null,
  timestamp?: string | null
): number {
  for (const candidate of [receivedAt, timestamp]) {
    if (!candidate) continue;
    const ms = new Date(candidate).getTime();
    if (Number.isFinite(ms) && ms > 0) {
      return ms;
    }
  }
  return 0;
}

const RESET_PASSWORD_GUARD_ALIASES = new Set([
  "reset_password",
  "reset-password",
  "clave",
  "password",
  "reset",
  "restablecer",
  "cambiar clave",
  "cambiar_clave",
  "restablecer_contrasena"
]);

export function isCompatibleGuardAction(a?: string | null, b?: string | null): boolean {
  const normA = (a || "").trim().toLowerCase();
  const normB = (b || "").trim().toLowerCase();
  if (!normA || !normB) return true;
  if (normA === "auto" || normB === "auto") return true;
  if (
    (normA === "actualizar" && normB === "actualizar_hogar") ||
    (normA === "actualizar_hogar" && normB === "actualizar")
  ) {
    return true;
  }
  if (RESET_PASSWORD_GUARD_ALIASES.has(normA) && RESET_PASSWORD_GUARD_ALIASES.has(normB)) {
    return true;
  }
  return normA === normB;
}

export function appendCodeToRepeatGuard(
  prev: CodeRepeatGuard | null,
  email: string,
  actionType: string,
  code: string,
  minTimestamp: number
): CodeRepeatGuard {
  const cleanEmail = email.trim().toLowerCase();
  const cleanCode = String(code || "").trim();
  const safeTs = Number.isFinite(minTimestamp) && minTimestamp > 0 ? minTimestamp : 0;

  const sameContext =
    prev !== null &&
    prev.email === cleanEmail &&
    isCompatibleGuardAction(prev.actionType, actionType);

  const history = sameContext ? [...prev.ignoreCodes] : [];
  if (cleanCode && !history.includes(cleanCode)) {
    history.push(cleanCode);
  }
  const trimmedHistory = history.slice(-MAX_IGNORED_HISTORY);

  return {
    email: cleanEmail,
    actionType: (actionType || "login_code").trim().toLowerCase(),
    ignoreCodes: trimmedHistory,
    minTimestamp: sameContext ? Math.max(prev.minTimestamp || 0, safeTs) : safeTs
  };
}

export function applyRepeatGuardParams(
  params: URLSearchParams,
  guard: CodeRepeatGuard | null,
  email: string,
  actionType: string,
  explicitIgnoreCode?: string | null
): { ignoreCode?: string; ignoreCodes: string[]; minTimestamp: number } {
  const cleanEmail = email.trim().toLowerCase();
  const sameContext =
    guard !== null &&
    guard.email === cleanEmail &&
    isCompatibleGuardAction(guard.actionType, actionType);

  const codes = sameContext ? [...guard.ignoreCodes] : [];
  const explicit = explicitIgnoreCode ? String(explicitIgnoreCode).trim() : "";
  if (explicit && !codes.includes(explicit)) {
    codes.push(explicit);
  }

  const trimmedCodes = codes.slice(-MAX_IGNORED_HISTORY);
  const latestCode = trimmedCodes.length > 0 ? trimmedCodes[trimmedCodes.length - 1] : undefined;
  const minTimestamp = sameContext ? guard.minTimestamp : 0;

  if (latestCode) {
    params.set("ignoreCode", latestCode);
  }
  if (trimmedCodes.length > 0) {
    params.set("ignoreCodes", trimmedCodes.join(","));
  }
  if (minTimestamp > 0) {
    params.set("minTimestamp", String(minTimestamp));
  }

  return {
    ignoreCode: latestCode,
    ignoreCodes: trimmedCodes,
    minTimestamp
  };
}
