/**
 * Copia texto al portapapeles con respaldo seguro para WebViews móviles y navegadores antiguos.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Continuar al respaldo execCommand
  }

  try {
    if (typeof document === "undefined") return false;
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

/**
 * Construye un enlace directo a WhatsApp (wa.me) con número LATAM normalizado y mensaje opcional.
 */
export function buildWhatsAppUrl(phone?: string | null, message?: string): string | null {
  const digits = (phone || "").replace(/\D/g, "");
  const encodedMsg = message ? `?text=${encodeURIComponent(message)}` : "";
  if (digits.length >= 7) {
    return `https://wa.me/${digits}${encodedMsg}`;
  }
  if (message) {
    return `https://wa.me/${encodedMsg}`;
  }
  return null;
}
