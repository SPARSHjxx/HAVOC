/**
 * External Integration & Utility Helpers
 * Each helper cleanly marks where production APIs (WhatsApp Business API,
 * SMS Gateway, Image Storage/CDN, Payment Gateway) plug in later.
 */

import { Booking, Cafe, StationType } from '../types';

export const IST_TIMEZONE = 'Asia/Kolkata';
export const BOOKING_HOLD_MINUTES = 30;
export const BOOKING_HOLD_MS = BOOKING_HOLD_MINUTES * 60 * 1000;
export const BOOKING_LEAD_MINUTES = 15;

export function formatINR(amount: number): string {
  const rounded = Math.round(amount);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(rounded);
}

export function formatDuration(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatHourLabel(hourFloat: number): string {
  const totalMinutes = Math.round(hourFloat * 60);
  const normalized = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const whole = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const suffix = whole >= 12 ? 'PM' : 'AM';
  const displayHour = whole % 12 === 0 ? 12 : whole % 12;
  return `${displayHour}:${String(mins).padStart(2, '0')} ${suffix}`;
}

export function formatSlotShort(hourFloat: number): string {
  const totalMinutes = Math.round(hourFloat * 60);
  const normalized = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const whole = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const suffix = whole >= 12 ? 'PM' : 'AM';
  const displayHour = whole % 12 === 0 ? 12 : whole % 12;
  return mins === 0 ? `${displayHour}:00 ${suffix}` : `${displayHour}:${String(mins).padStart(2, '0')} ${suffix}`;
}

export function formatDaysShort(days: number[]): string {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  if (sorted.length === 5 && [1, 2, 3, 4, 5].every((d) => sorted.includes(d))) return 'Mon–Fri';
  if (sorted.length === 2 && sorted.includes(0) && sorted.includes(6)) return 'Sat–Sun';
  return sorted.map((d) => names[d]).join(', ');
}

export interface ISTDateTimeParts {
  dateISO: string;
  hour: number;
  minute: number;
  minutesFromMidnight: number;
}

export function getISTNowParts(timestamp: number = Date.now()): ISTDateTimeParts {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(timestamp));

  const map: Record<string, string> = {};
  parts.forEach((p) => {
    map[p.type] = p.value;
  });

  const rawHour = Number(map.hour ?? 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute ?? 0);
  return {
    dateISO: `${map.year}-${map.month}-${map.day}`,
    hour,
    minute,
    minutesFromMidnight: hour * 60 + minute,
  };
}

export function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function getTodayISO(): string {
  return getISTNowParts().dateISO;
}

function parseTimeTokenToMinutes(token: string): number | null {
  const match = token.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3]?.toLowerCase();
  if (minute < 0 || minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem === 'pm' && hour !== 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
  } else if (hour < 0 || hour > 24) {
    return null;
  }
  return hour * 60 + minute;
}

export interface ParsedWorkingHours {
  openMinutes: number;   // 0..1439
  closeMinutes: number;  // > openMinutes (may exceed 1440 for overnight cafes)
  crossesMidnight: boolean;
}

export function parseWorkingHours(workingHours?: string): ParsedWorkingHours {
  const raw = (workingHours || '').trim();
  if (/24\s*(\/|hrs?|hours?)/i.test(raw)) {
    return { openMinutes: 0, closeMinutes: 24 * 60, crossesMidnight: false };
  }
  const split = raw.split(/\s*(?:–|—|-|to)\s*/i);
  if (split.length >= 2) {
    const start = parseTimeTokenToMinutes(split[0]);
    const end = parseTimeTokenToMinutes(split[1]);
    if (start !== null && end !== null) {
      if (end <= start) {
        return { openMinutes: start, closeMinutes: end + 24 * 60, crossesMidnight: true };
      }
      return { openMinutes: start, closeMinutes: end, crossesMidnight: false };
    }
  }
  // Default fallback when owner leaves working hours unparseable
  return { openMinutes: 10 * 60, closeMinutes: 23 * 60, crossesMidnight: false };
}

/**
 * Generates 30-minute slot start hours inside the cafe's working hours
 * such that startTime + durationHours stays within closing time.
 * Slots after midnight (e.g., 1:00 AM) are returned as 25.0 only if
 * the owner configured closing time past midnight.
 */
export function getWorkingSlotStartHours(workingHours: string | undefined, durationHours: number): number[] {
  const { openMinutes, closeMinutes } = parseWorkingHours(workingHours);
  const durMin = Math.round(durationHours * 60);
  const slots: number[] = [];
  for (let m = openMinutes; m + durMin <= closeMinutes; m += 30) {
    slots.push(m / 60);
  }
  return slots;
}

export function validateBookingSlotTime(params: {
  workingHours?: string;
  dateISO: string;
  startHour: number;
  durationHours: number;
  nowMs?: number;
}): { ok: boolean; reason?: 'past_date' | 'passed' | 'within_lead' | 'outside_hours' | 'exceeds_closing' } {
  const { workingHours, dateISO, startHour, durationHours, nowMs = Date.now() } = params;
  const ist = getISTNowParts(nowMs);
  if (!dateISO || dateISO < ist.dateISO) {
    return { ok: false, reason: 'past_date' };
  }
  const { openMinutes, closeMinutes } = parseWorkingHours(workingHours);
  const startMin = Math.round(startHour * 60);
  const endMin = startMin + Math.round(durationHours * 60);
  if (startMin < openMinutes || startMin >= closeMinutes) {
    return { ok: false, reason: 'outside_hours' };
  }
  if (endMin > closeMinutes) {
    return { ok: false, reason: 'exceeds_closing' };
  }
  if (dateISO === ist.dateISO) {
    if (startMin < ist.minutesFromMidnight) {
      return { ok: false, reason: 'passed' };
    }
    if (startMin < ist.minutesFromMidnight + BOOKING_LEAD_MINUTES) {
      return { ok: false, reason: 'within_lead' };
    }
  }
  return { ok: true };
}

export function getBookingHoldExpiry(booking: Booking): number {
  return booking.holdExpiresAt ?? booking.createdAt + BOOKING_HOLD_MS;
}

export function isBookingHoldExpired(booking: Booking, nowMs: number = Date.now()): boolean {
  if (booking.status !== 'pending_payment') return false;
  return nowMs >= getBookingHoldExpiry(booking);
}

/**
 * True when a booking reserves/blocks its assigned station(s) for its date/time range.
 * - Confirmed & Arrived always block.
 * - Pending payment check blocks for up to 30 minutes (until hold expires).
 * - Rejected, Cancelled, No-show, Completed never block.
 */
export function isBookingBlockingSlot(booking: Booking, nowMs: number = Date.now()): boolean {
  if (booking.status === 'confirmed' || booking.status === 'arrived') return true;
  if (booking.status === 'pending_payment') return !isBookingHoldExpired(booking, nowMs);
  return false;
}

export function doesBookingOverlap(
  booking: Booking,
  dateISO: string,
  startHour: number,
  durationHours: number
): boolean {
  if (booking.date !== dateISO) return false;
  return startHour < booking.startHour + booking.durationHours && startHour + durationHours > booking.startHour;
}

export function formatHoldRemaining(booking: Booking, nowMs: number = Date.now()): string {
  const leftMs = Math.max(0, getBookingHoldExpiry(booking) - nowMs);
  const mins = Math.ceil(leftMs / 60000);
  return `${mins}m left`;
}

export function generateBookingId(): string {
  return `BK-${Math.floor(2100 + Math.random() * 7800)}`;
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `cafe-${Date.now()}`
  );
}

/**
 * Compress an uploaded image file to a lightweight JPEG data URL
 * so it fits comfortably inside localStorage.
 * Production plug-in: Replace with direct upload to Firebase Storage / S3 / Cloudinary.
 */
export function compressImageFile(file: File, maxDimension = 900, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * WhatsApp Prefilled Link Helper
 * Production plug-in: Replace with backend WhatsApp Business Cloud API call.
 */
export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function normalizePhone(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function computeDaysInactive(lastVisitISO?: string): number {
  if (!lastVisitISO) return 0;
  const todayISO = getTodayISO();
  const [ty, tm, td] = todayISO.split('-').map(Number);
  const [ly, lm, ld] = lastVisitISO.split('-').map(Number);
  if (!ty || !ly) return 0;
  const todayUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const lastUtc = Date.UTC(ly, (lm || 1) - 1, ld || 1);
  return Math.max(0, Math.floor((todayUtc - lastUtc) / (24 * 60 * 60 * 1000)));
}

export async function requestBrowserNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    const res = await Notification.requestPermission();
    return res === 'granted';
  } catch {
    return false;
  }
}

export function sendBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body });
  } catch {
    // Ignore in restricted iframe contexts
  }
}

export function playAlertBeep(kind: 'warning' | 'timeup', muted = false): void {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const tones = kind === 'timeup' ? [880, 660, 880, 1046] : [587, 784];
    const step = kind === 'timeup' ? 0.16 : 0.14;
    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'timeup' ? 'square' : 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(kind === 'timeup' ? 0.08 : 0.05, ctx.currentTime + idx * step);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (idx + 0.9) * step);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * step);
      osc.stop(ctx.currentTime + (idx + 0.95) * step);
    });
  } catch {
    // Browser autoplay policies may block audio prior to user gesture
  }
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const { upiId, payeeName, amount, note } = params;
  return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${amount.toFixed(
    2
  )}&cu=INR&tn=${encodeURIComponent(note)}`;
}

export const STANDARD_STATION_TYPES: StationType[] = ['PC', 'PS5', 'Xbox', 'Snooker', 'Pool', 'Other'];

export function getStationTypeKey(type: string, customTypeName?: string): string {
  if (type === 'Other' && customTypeName?.trim()) return customTypeName.trim();
  return type;
}

export function isTableStationType(type: string): boolean {
  return type === 'Snooker' || type === 'Pool';
}

export function formatChargeUnitSuffix(unit?: 'per_hour' | 'per_minute' | 'per_frame'): string {
  if (unit === 'per_minute') return '/min';
  if (unit === 'per_frame') return '/frame';
  return '/hr';
}

export interface EffectiveRateInfo {
  rate: number;
  label: string;
  chargeUnit: 'per_hour' | 'per_minute' | 'per_frame';
  framePrice?: number;
}

/**
 * Resolves the active rate & charge unit from the owner's configured slotRates
 * for a given station type (or custom Other type name), date, and hour (0–23).
 */
export function getEffectiveRateDetails(
  cafe: Cafe,
  stationType: StationType,
  dateStr: string,
  hour: number,
  customTypeName?: string
): EffectiveRateInfo {
  const dateObj = dateStr ? new Date(dateStr + 'T12:00:00') : new Date();
  const day = dateObj.getDay();
  const normHour = ((Math.floor(hour) % 24) + 24) % 24;
  const key = getStationTypeKey(stationType, customTypeName).toLowerCase();
  const matches = cafe.slotRates.filter(
    (r) => getStationTypeKey(r.stationType, r.customTypeName).toLowerCase() === key
  );

  const exact = matches.find((r) => r.days.includes(day) && normHour >= r.startHour && normHour < r.endHour);
  const picked = exact || matches[0];
  if (picked) {
    const unit = picked.chargeUnit || 'per_hour';
    return {
      rate: picked.hourlyRate,
      label: picked.label,
      chargeUnit: unit,
      framePrice: unit === 'per_frame' ? (picked.framePrice || picked.hourlyRate) : undefined,
    };
  }
  return { rate: 0, label: 'Unset', chargeUnit: 'per_hour' };
}

/**
 * Resolves the active hourly rate from the owner's configured slotRates
 * for a given station type, date, and hour (0–23).
 */
export function getEffectiveHourlyRate(
  cafe: Cafe,
  stationType: StationType,
  dateStr: string,
  hour: number,
  customTypeName?: string
): { rate: number; label: string } {
  const details = getEffectiveRateDetails(cafe, stationType, dateStr, hour, customTypeName);
  return { rate: details.rate, label: details.label };
}

export function getMinCafeRate(cafe: Cafe): { amount: number; suffix: string } {
  if (!cafe.slotRates.length) return { amount: 0, suffix: '/hr' };
  const sorted = [...cafe.slotRates].sort((a, b) => a.hourlyRate - b.hourlyRate);
  const lowest = sorted[0];
  return {
    amount: lowest.chargeUnit === 'per_frame' ? (lowest.framePrice || lowest.hourlyRate) : lowest.hourlyRate,
    suffix: formatChargeUnitSuffix(lowest.chargeUnit),
  };
}

export function getTierForSpend(spend: number): 'Bronze' | 'Silver' | 'Gold' | 'Platinum' {
  if (spend >= 15000) return 'Platinum';
  if (spend >= 7500) return 'Gold';
  if (spend >= 3000) return 'Silver';
  return 'Bronze';
}
