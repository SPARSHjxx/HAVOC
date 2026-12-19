import { Customer, CustomerSessionRecord, PaymentMode } from '../types';
import { computeDaysInactive, getTierForSpend, getTodayISO, normalizePhone } from './integrations';

export interface CustomerEventInput {
  cafeId: string;
  event: 'start' | 'end' | 'bill';
  sessionId: string;
  stationCode: string;
  name: string;
  phone?: string;
  email?: string;
  userId?: string;
  gameName?: string;
  durationMinutes?: number;
  gamingCharge?: number;
  foodCharge?: number;
  total?: number;
  billId?: string;
  paymentMode?: PaymentMode;
  dateISO?: string;
}

function normalizeEmail(email?: string): string {
  return (email || '').trim().toLowerCase();
}

function normalizeName(name?: string): string {
  return (name || '').trim().toLowerCase();
}

/**
 * Matches an existing customer ONLY within the same cafe:
 * 1. Google account (userId first, then email)
 * 2. Phone number (last 10 digits, if present)
 * 3. Walk-in name fallback (ONLY if neither Google ID/email nor phone is present)
 */
export function findMatchingCustomerIndex(
  customers: Customer[],
  input: Pick<CustomerEventInput, 'cafeId' | 'userId' | 'email' | 'phone' | 'name'>
): number {
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);
  const name = normalizeName(input.name);
  const uid = (input.userId || '').trim();

  // 1. Match by Google userId or email
  if (uid && !uid.startsWith('guest-')) {
    const byUid = customers.findIndex((c) => c.cafeId === input.cafeId && c.userId === uid);
    if (byUid >= 0) return byUid;
  }
  if (email) {
    const byEmail = customers.findIndex(
      (c) => c.cafeId === input.cafeId && normalizeEmail(c.email) === email
    );
    if (byEmail >= 0) return byEmail;
  }

  // 2. Match by normalized phone number
  if (phone) {
    const byPhone = customers.findIndex(
      (c) => c.cafeId === input.cafeId && normalizePhone(c.phone) === phone
    );
    if (byPhone >= 0) return byPhone;
  }

  // 3. Walk-in without phone or Google account: match by exact name within walk-ins
  if (!phone && !email && (!uid || uid.startsWith('guest-')) && name) {
    const byName = customers.findIndex(
      (c) =>
        c.cafeId === input.cafeId &&
        !normalizePhone(c.phone) &&
        !normalizeEmail(c.email) &&
        normalizeName(c.name) === name
    );
    if (byName >= 0) return byName;
  }

  return -1;
}

export function upsertCustomerForSessionEvent(
  customers: Customer[],
  input: CustomerEventInput
): { customers: Customer[]; updatedCustomer: Customer } {
  const dateISO = input.dateISO || getTodayISO();
  const phone = normalizePhone(input.phone);
  const email = normalizeEmail(input.email);
  const uid = input.userId && !input.userId.startsWith('guest-') ? input.userId : undefined;
  const cleanName = input.name.trim() || 'Walk-in Player';
  const durationMinutes = Math.max(0, Math.round(input.durationMinutes || 0));
  const gamingCharge = Math.max(0, Math.round(input.gamingCharge || 0));
  const foodCharge = Math.max(0, Math.round(input.foodCharge || 0));
  const totalCharge = input.total !== undefined ? Math.max(0, Math.round(input.total)) : gamingCharge + foodCharge;

  const idx = findMatchingCustomerIndex(customers, {
    cafeId: input.cafeId,
    userId: uid,
    email,
    phone,
    name: cleanName,
  });

  const existing: Customer =
    idx >= 0
      ? {
          ...customers[idx],
          pastSessions: Array.isArray(customers[idx].pastSessions) ? [...customers[idx].pastSessions] : [],
          favouriteGames: Array.isArray(customers[idx].favouriteGames) ? [...customers[idx].favouriteGames] : [],
        }
      : {
          id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          cafeId: input.cafeId,
          userId: uid,
          email: email || undefined,
          name: cleanName,
          phone,
          visits: 0,
          totalHoursPlayed: 0,
          gamingSpend: 0,
          foodSpend: 0,
          totalSpend: 0,
          favouriteGames: [],
          firstVisit: dateISO,
          lastVisit: dateISO,
          pastSessions: [],
          loyaltyPoints: 0,
          tier: 'Bronze',
          creditBalance: 0,
          isFollower: false,
          daysInactive: 0,
        };

  // Enrich identity fields without wiping existing values
  if (!existing.userId && uid) existing.userId = uid;
  if (!existing.email && email) existing.email = email;
  if (!existing.phone && phone) existing.phone = phone;
  if (cleanName && (existing.name === 'Walk-in Player' || !existing.name)) existing.name = cleanName;
  if (!existing.firstVisit || dateISO < existing.firstVisit) existing.firstVisit = dateISO;
  if (!existing.lastVisit || dateISO > existing.lastVisit) existing.lastVisit = dateISO;
  existing.daysInactive = computeDaysInactive(existing.lastVisit);

  // Track favourite games
  if (input.gameName && !existing.favouriteGames.some((g) => g.toLowerCase() === input.gameName!.toLowerCase())) {
    existing.favouriteGames = [...existing.favouriteGames, input.gameName].slice(0, 12);
  }

  // Locate or create session entry in pastSessions so visits/spend are NEVER double-counted
  const sIdx = existing.pastSessions.findIndex(
    (s) => s.sessionId === input.sessionId || (input.billId && s.billId === input.billId)
  );
  const prevRec: CustomerSessionRecord | undefined = sIdx >= 0 ? existing.pastSessions[sIdx] : undefined;

  const isNewVisit = !prevRec;
  const nextStatus: CustomerSessionRecord['status'] =
    input.event === 'bill' ? 'billed' : input.event === 'end' ? 'ended' : prevRec?.status || 'active';

  const prevMinutes = prevRec?.durationMinutes || 0;
  const nextMinutes = Math.max(prevMinutes, durationMinutes);
  const prevGaming = prevRec?.gamingCharge || 0;
  const prevFood = prevRec?.foodCharge || 0;
  const prevTotal = prevRec?.total || 0;

  const nextRec: CustomerSessionRecord = {
    sessionId: prevRec?.sessionId || input.sessionId,
    date: prevRec?.date || dateISO,
    stationCode: input.stationCode || prevRec?.stationCode || '',
    durationMinutes: nextMinutes,
    gameName: input.gameName || prevRec?.gameName,
    gamingCharge: input.event === 'bill' ? gamingCharge : prevGaming,
    foodCharge: input.event === 'bill' ? foodCharge : prevFood,
    total: input.event === 'bill' ? totalCharge : prevTotal,
    billId: input.billId || prevRec?.billId,
    paymentMode: input.paymentMode || prevRec?.paymentMode,
    status: nextStatus,
  };

  if (sIdx >= 0) {
    existing.pastSessions[sIdx] = nextRec;
  } else {
    existing.pastSessions = [nextRec, ...existing.pastSessions].slice(0, 50);
  }

  if (isNewVisit) {
    existing.visits = (existing.visits || 0) + 1;
  }

  // Recompute delta hours & spend cleanly
  const deltaHours = Math.max(0, (nextMinutes - prevMinutes) / 60);
  existing.totalHoursPlayed = Number(((existing.totalHoursPlayed || 0) + deltaHours).toFixed(2));

  if (input.event === 'bill') {
    const deltaGaming = nextRec.gamingCharge - prevGaming;
    const deltaFood = nextRec.foodCharge - prevFood;
    const deltaTotal = nextRec.total - prevTotal;
    existing.gamingSpend = Math.max(0, (existing.gamingSpend || 0) + deltaGaming);
    existing.foodSpend = Math.max(0, (existing.foodSpend || 0) + deltaFood);
    existing.totalSpend = Math.max(0, (existing.totalSpend || 0) + deltaTotal);
    existing.loyaltyPoints = Math.max(0, (existing.loyaltyPoints || 0) + Math.floor(Math.max(0, deltaTotal) / 10));
    existing.tier = getTierForSpend(existing.totalSpend);
  }

  const nextList = idx >= 0
    ? customers.map((c, i) => (i === idx ? existing : c))
    : [existing, ...customers];

  return { customers: nextList, updatedCustomer: existing };
}
