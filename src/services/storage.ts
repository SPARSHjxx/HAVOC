/**
 * Local cache & preference persistence for HAVOC.
 * Primary source of truth is Firebase Auth (Google) + Cloud Firestore.
 * localStorage caches entry preference ('players' | 'owners'), language, and offline snapshot.
 */

import { AppDatabase, AuthUser, Language, LastCompletedSessionSummary, PlayerLocation } from '../types';

const DB_KEY = 'havoc_db_v1';
const AUTH_KEY = 'havoc_auth_v1';
const LANG_KEY = 'havoc_lang_v1';
const ENTRY_KEY = 'havoc_entry_choice_v1';
const LAST_PAID_SESSION_KEY = 'havoc_last_paid_session_v1';
const PLAYER_LOCATION_KEY = 'havoc_player_location_v1';

export type EntryChoice = 'players' | 'owners';

export function createEmptyDatabase(): AppDatabase {
  return {
    cafes: [],
    stations: [],
    bookings: [],
    slotHolds: [],
    customers: [],
    expenses: [],
    staff: [],
    shifts: [],
    menuItems: [],
    foodOrders: [],
    messages: [],
    offers: [],
    announcements: [],
    reviews: [],
    waitlist: [],
    bills: [],
    notifications: [],
    dailyMetrics: [],
    campaignLogs: [],
    followers: [],
    followerRefs: [],
    followedCafeIds: [],
    activeCafeId: '',
  };
}

export function loadDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDatabase;
      if (parsed && Array.isArray(parsed.cafes)) {
        return {
          ...createEmptyDatabase(),
          ...parsed,
          slotHolds: parsed.slotHolds || [],
          followers: parsed.followers || [],
          followerRefs: parsed.followerRefs || [],
        };
      }
    }
  } catch (err) {
    console.warn('Could not read HAVOC storage, starting empty:', err);
  }
  const empty = createEmptyDatabase();
  saveDatabase(empty);
  return empty;
}

export function saveDatabase(db: AppDatabase): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch (err) {
    console.warn('Failed to persist HAVOC cache:', err);
  }
}

export function loadAuthUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function saveAuthUser(user: AuthUser | null): void {
  try {
    if (user) {
      localStorage.setItem(AUTH_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(AUTH_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadLanguage(): Language {
  try {
    const val = localStorage.getItem(LANG_KEY);
    return val === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

export function saveLanguage(lang: Language): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
}

export function loadEntryChoice(): EntryChoice | null {
  try {
    const val = localStorage.getItem(ENTRY_KEY);
    return val === 'players' || val === 'owners' ? val : null;
  } catch {
    return null;
  }
}

export function saveEntryChoice(choice: EntryChoice | null): void {
  try {
    if (choice) {
      localStorage.setItem(ENTRY_KEY, choice);
    } else {
      localStorage.removeItem(ENTRY_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadLastPaidSession(): LastCompletedSessionSummary | null {
  try {
    const raw = localStorage.getItem(LAST_PAID_SESSION_KEY);
    return raw ? (JSON.parse(raw) as LastCompletedSessionSummary) : null;
  } catch {
    return null;
  }
}

export function saveLastPaidSession(summary: LastCompletedSessionSummary | null): void {
  try {
    if (summary) {
      localStorage.setItem(LAST_PAID_SESSION_KEY, JSON.stringify(summary));
    } else {
      localStorage.removeItem(LAST_PAID_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadPlayerLocation(): PlayerLocation | null {
  try {
    const raw = localStorage.getItem(PLAYER_LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerLocation;
    if (
      parsed &&
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function savePlayerLocation(location: PlayerLocation | null): void {
  try {
    if (location) {
      localStorage.setItem(PLAYER_LOCATION_KEY, JSON.stringify(location));
    } else {
      localStorage.removeItem(PLAYER_LOCATION_KEY);
    }
  } catch {
    // ignore
  }
}
