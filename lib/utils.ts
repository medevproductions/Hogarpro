import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2
  }).format(amount);
}

export function formatLocalYMD(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseLocalDateOnly(dateString?: string): Date | null {
  if (!dateString || typeof dateString !== "string") return null;
  const trimmed = dateString.trim();
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]) - 1;
    const day = Number(ymd[3]);
    const localDate = new Date(year, month, day);
    if (!isNaN(localDate.getTime())) return localDate;
  }
  const fallback = new Date(trimmed);
  if (!isNaN(fallback.getTime())) {
    return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
  }
  return null;
}

/**
 * Calcula el vencimiento exactamente 1 mes después conservando el mismo día del mes
 * (ej: 05 de este mes -> 05 del próximo mes, nunca un día antes).
 * Si el mes siguiente tiene menos días (ej: 31 -> feb), se ajusta al último día de ese mes.
 */
export function addOneMonthSameDay(baseDate?: string | Date): string {
  let y: number;
  let m: number; // 1..12
  let d: number;

  if (typeof baseDate === "string" && baseDate.trim()) {
    const parsed = parseLocalDateOnly(baseDate);
    const ref = parsed || new Date();
    y = ref.getFullYear();
    m = ref.getMonth() + 1;
    d = ref.getDate();
  } else if (baseDate instanceof Date && !isNaN(baseDate.getTime())) {
    y = baseDate.getFullYear();
    m = baseDate.getMonth() + 1;
    d = baseDate.getDate();
  } else {
    const now = new Date();
    y = now.getFullYear();
    m = now.getMonth() + 1;
    d = now.getDate();
  }

  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const maxDaysInNextMonth = new Date(nextYear, nextMonth, 0).getDate();
  const nextDay = Math.min(d, maxDaysInNextMonth);

  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(nextDay).padStart(2, "0")}`;
}

export function formatDate(dateString: string): string {
  if (!dateString) return '';
  const date = parseLocalDateOnly(dateString) || new Date(dateString);
  if (isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}
