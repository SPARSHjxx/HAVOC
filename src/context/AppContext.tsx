import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  deleteUser,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  Announcement,
  AppArea,
  AppDatabase,
  AppNotification,
  AuthUser,
  BillingMode,
  BillingUnit,
  BillRecord,
  Booking,
  BookingStatus,
  Cafe,
  CampaignLog,
  ChargeUnit,
  Customer,
  ExpenseCategory,
  FollowRecord,
  FoodOrder,
  GameItem,
  Language,
  LastCompletedSessionSummary,
  MenuItem,
  Offer,
  PlayerLocation,
  PublicFollowerRef,
  RateSlot,
  Review,
  SlotHold,
  StaffMember,
  Station,
  StationFoodItem,
  StationMessage,
  StationType,
  UserRole,
  WaitlistEntry,
} from '../types';
import {
  EntryChoice,
  loadAuthUser,
  loadDatabase,
  loadEntryChoice,
  loadLanguage,
  loadLastPaidSession,
  loadPlayerLocation,
  saveAuthUser,
  saveDatabase,
  saveEntryChoice,
  saveLanguage,
  saveLastPaidSession,
  savePlayerLocation,
  createEmptyDatabase,
} from '../services/storage';
import { auth, googleProvider } from '../services/firebase';
import {
  deleteUserAccountData,
  fetchUserProfile,
  loadOwnerDataFromFirestore,
  loadPlayerDataFromFirestore,
  loadPublicCatalogFromFirestore,
  persistBookingAndHold,
  persistCafe,
  persistCafeSubdoc,
  persistFollow,
  persistHavocRating,
  persistNotification,
  persistPushEvent,
  persistReview,
  removeCafeSubdoc,
  removeFollow,
  saveUserProfile,
  subscribeToOwnerBookings,
} from '../services/firestoreSync';
import {
  flushOfflineQueue,
  mergeByUpdatedAt,
  subscribeOfflineQueueCount,
  type SyncStatus,
} from '../services/offlineSync';
import {
  getNotificationPermissionState,
  isVapidConfigured,
  listenToForegroundPushMessages,
  playNewBookingChime,
  requestPushToken,
  showBrowserNotification,
  type PushStatus,
} from '../services/pushNotifications';
import { upsertCustomerForSessionEvent } from '../services/customerMatcher';
import {
  BOOKING_HOLD_MS,
  computeDaysInactive,
  doesBookingOverlap,
  formatHourLabel,
  generateBookingId,
  getEffectiveHourlyRate,
  getEffectiveRateDetails,
  getISTNowParts,
  getStationTypeKey,
  getTodayISO,
  isBookingBlockingSlot,
  isBookingHoldExpired,
  normalizePhone,
  playAlertBeep,
  sendBrowserNotification,
  slugify,
  validateBookingSlotTime,
} from '../services/integrations';
import {
  findNearestCityPreset,
  getDistanceToCafeKm,
  getValidCoordinates,
  hasValidCoordinates,
  requestCurrentGPSPosition,
} from '../services/location';

function syncStationsWithBookings(stations: Station[], bookings: Booking[], todayISO: string): Station[] {
  return stations.map((st) => {
    if (st.session || st.status === 'running' || st.status === 'paused' || st.status === 'maintenance') {
      return st;
    }
    const todayConfirmed = bookings
      .filter(
        (b) =>
          b.cafeId === st.cafeId &&
          b.date === todayISO &&
          b.status === 'confirmed' &&
          b.source !== 'blocked' &&
          b.stationIds.includes(st.id)
      )
      .sort((a, b) => a.startHour - b.startHour);

    if (todayConfirmed.length > 0) {
      const next = todayConfirmed[0];
      return {
        ...st,
        status: 'booked' as const,
        nextBookingText: `${next.customerName} · ${formatHourLabel(next.startHour)} (${next.durationHours}h)`,
      };
    }
    if (st.status === 'booked') {
      return { ...st, status: 'free' as const, nextBookingText: undefined };
    }
    return { ...st, nextBookingText: undefined };
  });
}

function getInitialAreaFromPath(savedChoice: EntryChoice | null, savedUser: AuthUser | null): AppArea {
  if (savedUser?.roleConfirmed) {
    return savedUser.role === 'player' ? 'public' : 'owner';
  }
  const path = typeof window !== 'undefined' ? window.location.pathname : '/';
  if (path.startsWith('/owners')) return 'owners';
  if (path.startsWith('/players')) return 'players';
  if (savedChoice === 'owners') return 'owners';
  if (savedChoice === 'players') return 'players';
  return 'landing';
}

function pushPathForArea(nextArea: AppArea) {
  if (typeof window === 'undefined') return;
  const targetPath =
    nextArea === 'landing'
      ? '/'
      : nextArea === 'players' || nextArea === 'public'
      ? '/players'
      : '/owners';
  if (window.location.pathname !== targetPath) {
    window.history.pushState({ area: nextArea }, '', targetPath);
  }
}

interface ToastItem {
  id: string;
  text: string;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}

interface AppContextValue {
  db: AppDatabase;
  now: number;
  lang: Language;
  setLang: (l: Language) => void;
  area: AppArea;
  setArea: (a: AppArea) => void;
  entryChoice: EntryChoice | null;
  selectEntryChoice: (choice: EntryChoice) => void;
  user: AuthUser | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  authErrorCode: string | null;
  clearAuthError: () => void;
  pendingRoleSelection: boolean;
  signInWithGoogle: (suggestedRole?: UserRole) => Promise<void>;
  signInWithGoogleRedirect: (suggestedRole?: UserRole) => Promise<void>;
  confirmUserRole: (role: 'player' | 'owner') => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<{ ok: boolean; error?: string }>;
  saveUserPhone: (phone: string) => Promise<void>;
  soundMuted: boolean;
  setSoundMuted: (m: boolean) => void;
  // Offline sync status
  isOnline: boolean;
  syncStatus: SyncStatus;
  pendingSyncCount: number;
  // New booking alert banner & push/sound settings
  pendingBookingAlert: Booking | null;
  dismissBookingAlert: (bookingId?: string) => void;
  soundAlertsEnabled: boolean;
  pushAlertsEnabled: boolean;
  pushStatus: PushStatus;
  vapidConfigured: boolean;
  enablePushNotifications: () => Promise<{ ok: boolean; message: string }>;
  toggleSoundAlerts: (enabled: boolean) => Promise<void>;
  togglePushAlerts: (enabled: boolean) => Promise<void>;
  sendTestNotification: () => Promise<void>;
  // Review reminders & player thank-you card
  lastPaidSession: LastCompletedSessionSummary | null;
  clearLastPaidSession: () => void;
  rateHavocApp: (rating: number, feedback?: string) => Promise<void>;
  canSendReviewReminder: (cafeId: string, customerPhone?: string, customerId?: string) => boolean;
  markReviewReminderSent: (cafeId: string, billId: string, customerPhone?: string, customerId?: string) => void;
  toasts: ToastItem[];
  pushToast: (text: string, tone?: ToastItem['tone']) => void;
  activeCafe: Cafe | null;
  publishedCafes: Cafe[];
  // Auth modal control
  authModalOpen: boolean;
  authDefaultRole: UserRole;
  openAuthModal: (role?: UserRole) => void;
  closeAuthModal: () => void;
  // Notifications
  markAllNotificationsRead: (target: 'owner' | 'staff' | 'player') => void;
  addNotification: (n: Omit<AppNotification, 'id' | 'read' | 'createdAt'>) => void;
  // Owner Onboarding & Cafe Setup
  saveOwnerCafeBasics: (payload: Partial<Cafe> & { name: string }) => Cafe;
  saveOnboardingProgress: (step: number, deferred?: boolean) => void;
  publishCafe: (cafeId: string) => void;
  updateCafeSetup: (patch: Partial<Cafe>) => void;
  // Stations CRUD
  addStation: (payload: {
    code: string;
    label: string;
    type: StationType;
    customTypeName?: string;
    playersPerTable?: number;
    specs?: string;
    notes?: string;
  }) => void;
  addStationsBulk: (payload: {
    type: StationType;
    customTypeName?: string;
    count: number;
    prefix: string;
    notes?: string;
    playersPerTable?: number;
  }) => void;
  updateStation: (station: Station) => void;
  getStationBlockingBookings: (stationId: string) => { bookings: Booking[]; hasActiveSession: boolean };
  deleteStation: (stationId: string) => { ok: boolean; error?: string; blockers?: Booking[] };
  // Slot Rates CRUD
  addRateSlot: (slot: Omit<RateSlot, 'id'>) => void;
  updateRateSlot: (slot: RateSlot) => void;
  deleteRateSlot: (slotId: string) => void;
  // Games CRUD
  addGame: (game: Omit<GameItem, 'id'>) => void;
  updateGame: (game: GameItem) => void;
  deleteGame: (gameId: string) => void;
  // Owner station actions
  startStation: (
    stationId: string,
    opts: {
      customerName: string;
      customerPhone?: string;
      customerEmail?: string;
      customerUserId?: string;
      gameName?: string;
      billingMode: BillingMode;
      billingUnit: BillingUnit;
      chargeUnit?: ChargeUnit;
      framePrice?: number;
      playersCount?: number;
      prepaidMinutes: number;
    }
  ) => void;
  incrementStationFrame: (stationId: string, delta: number) => void;
  pauseStation: (stationId: string) => void;
  resumeStation: (stationId: string) => void;
  stopStation: (stationId: string) => void;
  extendStation: (stationId: string, extraMinutes: number) => void;
  moveStation: (fromStationId: string, toStationId: string) => void;
  fastForwardStation: (stationId: string, targetMinutesLeft: number) => void;
  toggleStationMaintenance: (stationId: string) => void;
  addFoodToStation: (stationId: string, item: MenuItem, qty?: number) => void;
  // Bookings
  createBooking: (
    payload: Omit<Booking, 'id' | 'createdAt'>,
    opts?: { skipTimeValidation?: boolean }
  ) => Booking | null;
  attachPaymentScreenshot: (bookingId: string, screenshotDataUrl: string) => void;
  updateBookingStatus: (bookingId: string, status: BookingStatus) => void;
  startSessionFromBooking: (
    bookingId: string,
    overrideStationId?: string
  ) => { ok: boolean; error?: string; stationId?: string };
  reassignBookingStation: (bookingId: string, oldStationId: string, newStationId: string) => boolean;
  // Simple Billing
  createBill: (bill: Omit<BillRecord, 'id' | 'createdAt'>, stationIdToClear?: string) => BillRecord;
  // Food POS & Seat Orders
  upsertMenuItem: (
    item: Partial<MenuItem> & { name: string; category: MenuItem['category']; price: number; stock: number }
  ) => void;
  deleteMenuItem: (id: string) => void;
  createSeatOrder: (stationId: string, items: StationFoodItem[], customerName: string) => void;
  updateOrderStatus: (orderId: string, status: FoodOrder['status']) => void;
  sendStationMessage: (stationId: string, sender: 'player' | 'counter', text: string) => void;
  requestExtendFromPlayer: (stationId: string, extraMinutes: number) => void;
  // Expenses
  addExpense: (payload: { category: ExpenseCategory; title: string; date: string; amount: number; notes?: string }) => void;
  deleteExpense: (id: string) => void;
  // Customers
  topUpCustomerCredit: (customerId: string, amount: number) => void;
  addCustomer: (name: string, phone: string, email?: string) => void;
  // Staff & Shifts
  addStaffMember: (m: Omit<StaffMember, 'id' | 'cafeId' | 'presentToday' | 'paidThisMonth' | 'roster'>) => void;
  toggleStaffAttendance: (staffId: string) => void;
  updateStaffPay: (staffId: string, amount: number) => void;
  openCashShift: (staffName: string, openingCash: number) => void;
  closeCashShift: (shiftId: string, countedCash: number) => void;
  // Growth Tools
  createOffer: (offer: Omit<Offer, 'id' | 'cafeId' | 'redemptions' | 'extraRevenue' | 'createdAt'>) => void;
  toggleOffer: (offerId: string) => void;
  createAnnouncement: (ann: Omit<Announcement, 'id' | 'cafeId' | 'views' | 'bookingsAttributed' | 'createdAt'>) => void;
  addWaitlistEntry: (entry: Omit<WaitlistEntry, 'id' | 'cafeId' | 'status' | 'createdAt'>) => void;
  updateWaitlistStatus: (id: string, status: WaitlistEntry['status']) => void;
  replyToReview: (reviewId: string, reply: string) => void;
  logCampaign: (log: Omit<CampaignLog, 'id' | 'cafeId' | 'createdAt'>) => void;
  // Player Public actions
  getCafeFollowerCount: (cafeId: string) => number;
  toggleFollowCafe: (cafeId: string) => void;
  submitReview: (payload: {
    cafeId: string;
    bookingId: string;
    rating: number;
    comment: string;
    existingReviewId?: string;
  }) => void;
  activePlayerStationId: string;
  setActivePlayerStationId: (id: string) => void;
  // Player Live Location & Distance
  playerLocation: PlayerLocation | null;
  locationLoading: boolean;
  locationError: string | null;
  detectPlayerLiveLocation: () => Promise<PlayerLocation | null>;
  setManualPlayerLocation: (label: string, lat: number, lng: number, city?: string) => void;
  clearPlayerLocation: () => void;
  getCafeDistanceKm: (cafe: Pick<Cafe, 'lat' | 'lng'>) => number | null;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [entryChoice, setEntryChoiceState] = useState<EntryChoice | null>(() => loadEntryChoice());
  const [db, setDb] = useState<AppDatabase>(() => loadDatabase());
  const [lang, setLangState] = useState<Language>(() => loadLanguage());
  const [user, setUser] = useState<AuthUser | null>(() => loadAuthUser());
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [playerLocation, setPlayerLocationState] = useState<PlayerLocation | null>(() => loadPlayerLocation());
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [pendingRoleSelection, setPendingRoleSelection] = useState(false);
  const [area, setAreaState] = useState<AppArea>(() =>
    getInitialAreaFromPath(loadEntryChoice(), loadAuthUser())
  );
  const [now, setNow] = useState<number>(() => Date.now());
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle'
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [pendingBookingAlert, setPendingBookingAlert] = useState<Booking | null>(null);
  const [pushStatus, setPushStatus] = useState<PushStatus>(() => getNotificationPermissionState());
  const [lastPaidSession, setLastPaidSessionState] = useState<LastCompletedSessionSummary | null>(() =>
    loadLastPaidSession()
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDefaultRole, setAuthDefaultRole] = useState<UserRole>('player');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [activePlayerStationId, setActivePlayerStationId] = useState<string>('');
  const soundMutedRef = useRef(soundMuted);
  soundMutedRef.current = soundMuted;
  const soundAlertsEnabled = user?.soundAlertsEnabled !== false && !soundMuted;
  const pushAlertsEnabled = user?.pushAlertsEnabled !== false;
  const soundAlertsEnabledRef = useRef(soundAlertsEnabled);
  soundAlertsEnabledRef.current = soundAlertsEnabled;
  const authDefaultRoleRef = useRef(authDefaultRole);
  authDefaultRoleRef.current = authDefaultRole;

  const pushToast = useCallback((text: string, tone: ToastItem['tone'] = 'default') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  // Strict role-based routing guard
  const setArea = useCallback(
    (requested: AppArea) => {
      let target: AppArea = requested;
      if (user?.roleConfirmed) {
        if (user.role === 'player' && (requested === 'owner' || requested === 'owners')) {
          pushToast('Players cannot open owner pages. Log out to switch accounts.', 'warning');
          target = 'public';
        } else if ((user.role === 'owner' || user.role === 'staff') && (requested === 'public' || requested === 'players')) {
          pushToast('Owners cannot open player-only pages. Log out to switch accounts.', 'warning');
          target = 'owner';
        }
      }
      setAreaState(target);
      pushPathForArea(target);
    },
    [pushToast, user]
  );

  const selectEntryChoice = useCallback(
    (choice: EntryChoice) => {
      setEntryChoiceState(choice);
      saveEntryChoice(choice);
      setAreaState(choice);
      pushPathForArea(choice);
    },
    []
  );

  // Listen to browser Back/Forward buttons
  useEffect(() => {
    const handlePop = () => {
      const p = window.location.pathname;
      if (user?.roleConfirmed) {
        setAreaState(user.role === 'player' ? 'public' : 'owner');
        return;
      }
      if (p.startsWith('/owners')) setAreaState('owners');
      else if (p.startsWith('/players')) setAreaState('players');
      else setAreaState('landing');
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, [user]);

  const setLang = useCallback((l: Language) => {
    setLangState(l);
    saveLanguage(l);
  }, []);

  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  // Sync catalog + user data from Firestore when auth initializes
  const hydrateDataForUser = useCallback(async (profile: AuthUser | null) => {
    const pub = await loadPublicCatalogFromFirestore();
    if (!profile) {
      if (pub.cafes) {
        setDb((prev) => ({
          ...prev,
          cafes: pub.cafes!.length > 0 ? pub.cafes! : prev.cafes,
          stations: pub.stations || prev.stations,
          menuItems: pub.menuItems || prev.menuItems,
          offers: pub.offers || prev.offers,
          announcements: pub.announcements || prev.announcements,
          reviews: pub.reviews || prev.reviews,
          slotHolds: pub.slotHolds || prev.slotHolds,
          followerRefs: pub.followerRefs || prev.followerRefs,
        }));
      }
      return;
    }

    if (profile.role === 'owner' || profile.role === 'staff') {
      const ownerData = await loadOwnerDataFromFirestore(profile.id);
      setDb((prev) => ({
        ...prev,
        ...ownerData,
        cafes: ownerData.cafes ? mergeByUpdatedAt(ownerData.cafes, prev.cafes.filter((c) => c.ownerId === profile.id)) : prev.cafes,
        stations: ownerData.stations ? mergeByUpdatedAt(ownerData.stations, prev.stations) : prev.stations,
        bills: ownerData.bills ? mergeByUpdatedAt(ownerData.bills, prev.bills) : prev.bills,
        bookings: ownerData.bookings ? mergeByUpdatedAt(ownerData.bookings, prev.bookings) : prev.bookings,
        customers: (ownerData.customers ? mergeByUpdatedAt(ownerData.customers, prev.customers) : prev.customers).map((c) => ({
          ...c,
          pastSessions: c.pastSessions || [],
          favouriteGames: c.favouriteGames || [],
          gamingSpend: c.gamingSpend || 0,
          foodSpend: c.foodSpend || 0,
          totalHoursPlayed: c.totalHoursPlayed || 0,
          firstVisit: c.firstVisit || c.lastVisit || getTodayISO(),
          daysInactive: computeDaysInactive(c.lastVisit),
        })),
        slotHolds: ownerData.slotHolds || prev.slotHolds,
        followers: ownerData.followers || prev.followers,
        followerRefs: ownerData.followerRefs || prev.followerRefs,
        reviews: pub.reviews || prev.reviews,
        activeCafeId: ownerData.activeCafeId || ownerData.cafes?.[0]?.id || prev.activeCafeId,
      }));
    } else {
      const playerData = await loadPlayerDataFromFirestore(profile.id);
      setDb((prev) => ({
        ...prev,
        cafes: pub.cafes || prev.cafes,
        stations: pub.stations || prev.stations,
        menuItems: pub.menuItems || prev.menuItems,
        offers: pub.offers || prev.offers,
        announcements: pub.announcements || prev.announcements,
        reviews: pub.reviews || prev.reviews,
        slotHolds: pub.slotHolds || prev.slotHolds,
        followerRefs: pub.followerRefs || prev.followerRefs,
        bookings: playerData.bookings || prev.bookings,
        followers: playerData.followers || prev.followers,
        followedCafeIds: playerData.followedCafeIds || prev.followedCafeIds,
        notifications: playerData.notifications || prev.notifications,
      }));
    }
  }, []);

  // Listen to Firebase Auth state changes AND handle returning mobile redirect sign-ins.
  useEffect(() => {
    const PENDING_ROLE_KEY = 'havoc_pending_auth_role';
    const applySignedInUser = async (fbUser: FirebaseUser, suggestedRole?: UserRole) => {
      const remote = await fetchUserProfile(fbUser.uid);
      if (remote) {
        setUser(remote);
        saveAuthUser(remote);
        const needsRole = !remote.roleConfirmed;
        setPendingRoleSelection(needsRole);
        if (needsRole) {
          setAuthModalOpen(true);
        } else {
          setAuthModalOpen(false);
          const target: AppArea = remote.role === 'player' ? 'public' : 'owner';
          setAreaState(target);
          pushPathForArea(target);
        }
        await hydrateDataForUser(remote);
      } else {
        const chosenRole: UserRole =
          suggestedRole === 'owner' || authDefaultRoleRef.current === 'owner' ? 'owner' : 'player';
        const draft: AuthUser = {
          id: fbUser.uid,
          name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Player',
          email: fbUser.email || '',
          photoURL: fbUser.photoURL || undefined,
          phone: '',
          role: chosenRole,
          roleConfirmed: false,
          favouriteGames: [],
          totalHoursPlayed: 0,
        };
        setUser(draft);
        saveAuthUser(draft);
        setAuthDefaultRole(chosenRole);
        setPendingRoleSelection(true);
        setAuthModalOpen(true);
      }
    };

    // Check if returning from a mobile Google sign-in redirect first.
    getRedirectResult(auth)
      .then(async (res) => {
        if (!res?.user) return;
        let savedRole: UserRole | undefined;
        try {
          const raw = sessionStorage.getItem(PENDING_ROLE_KEY);
          if (raw === 'owner' || raw === 'player') savedRole = raw;
          sessionStorage.removeItem(PENDING_ROLE_KEY);
        } catch {
          // ignore storage errors
        }
        setAuthError(null);
        setAuthErrorCode(null);
        await applySignedInUser(res.user, savedRole);
      })
      .catch((err: unknown) => {
        const code = (err as { code?: string })?.code || '';
        console.warn('Google redirect sign-in result error:', err);
        if (code && code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          const friendly =
            code === 'auth/unauthorized-domain'
              ? `This domain (${host}) is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.`
              : code === 'auth/network-request-failed'
              ? 'Network error during Google sign-in. Check your internet and try again.'
              : 'Google sign-in could not finish on this browser. Please try again in Chrome or Safari.';
          setAuthErrorCode(code);
          setAuthError(friendly);
          setAuthModalOpen(true);
          pushToast(friendly, 'danger');
        }
      });

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        saveAuthUser(null);
        setPendingRoleSelection(false);
        setAuthReady(true);
        void hydrateDataForUser(null);
        return;
      }

      try {
        let savedRole: UserRole | undefined;
        try {
          const raw = sessionStorage.getItem(PENDING_ROLE_KEY);
          if (raw === 'owner' || raw === 'player') savedRole = raw;
        } catch {
          // ignore
        }
        await applySignedInUser(fbUser, savedRole);
      } catch (err) {
        console.warn('Error loading Google user profile:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [hydrateDataForUser, pushToast]);

  const activeCafe: Cafe | null =
    user?.role === 'owner' || user?.role === 'staff'
      ? db.cafes.find((c) => c.ownerId === user.id || c.id === user.cafeId) || null
      : db.cafes.find((c) => c.id === db.activeCafeId) || db.cafes[0] || null;

  const publishedCafes = db.cafes.filter((c) => c.isPublished);

  useEffect(() => {
    document.documentElement.style.setProperty('--brand-accent', activeCafe?.accentColor || '#FF8A00');
  }, [activeCafe?.accentColor]);

  // 1-second timer ticker + automatic 10m / 5m / Time's Up alerts + 30m hold expiry
  useEffect(() => {
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);

      setDb((prev) => {
        let changed = false;
        const newNotifications: AppNotification[] = [];

        const stations = prev.stations.map((st) => {
          if (st.status !== 'running' || !st.session || st.session.billingMode !== 'prepaid') return st;
          // Offline-safe calculation: always compute directly from explicit plannedEndAt or timestamps.
          const plannedEnd =
            st.session.plannedEndAt ??
            st.session.startedAt + st.session.totalPausedMs + st.session.prepaidMinutes * 60 * 1000;
          const remainingMs = plannedEnd - current;
          const remainingMin = remainingMs / 60000;

          if (remainingMs <= 0 && !st.session.alertOverFired) {
            changed = true;
            playAlertBeep('timeup', soundMutedRef.current);
            sendBrowserNotification(`HAVOC · ${st.code} — Time's Up!`, `${st.session.customerName}'s session has ended.`);
            newNotifications.push({
              id: `nt-over-${st.id}-${current}`,
              target: 'owner',
              cafeId: st.cafeId,
              title: `${st.code} time is over`,
              body: `${st.session.customerName}'s prepaid session ended. Extend or notify on WhatsApp.`,
              kind: 'alert',
              read: false,
              createdAt: current,
            });
            return { ...st, session: { ...st.session, alert10Fired: true, alert5Fired: true, alertOverFired: true } };
          }
          if (remainingMin <= 5 && remainingMin > 0 && !st.session.alert5Fired) {
            changed = true;
            playAlertBeep('warning', soundMutedRef.current);
            sendBrowserNotification(`HAVOC · ${st.code} — 5 minutes left`, `Tell ${st.session.customerName} or offer an extension.`);
            newNotifications.push({
              id: `nt-5-${st.id}-${current}`,
              target: 'owner',
              cafeId: st.cafeId,
              title: `${st.code} has 5 mins remaining`,
              body: `${st.session.customerName} — one-click extend available on the live grid.`,
              kind: 'alert',
              read: false,
              createdAt: current,
            });
            return { ...st, session: { ...st.session, alert10Fired: true, alert5Fired: true } };
          }
          if (remainingMin <= 10 && remainingMin > 5 && !st.session.alert10Fired) {
            changed = true;
            playAlertBeep('warning', soundMutedRef.current);
            sendBrowserNotification(`HAVOC · ${st.code} — 10 minutes left`, `${st.session.customerName}'s timer is below 10 mins.`);
            return { ...st, session: { ...st.session, alert10Fired: true } };
          }
          return st;
        });

        const todayISO = getISTNowParts(current).dateISO;
        let expiredAny = false;
        const nextBookings = prev.bookings.map((b) => {
          if (b.status === 'pending_payment' && isBookingHoldExpired(b, current)) {
            expiredAny = true;
            changed = true;
            newNotifications.push({
              id: `nt-exp-${b.id}-${current}`,
              target: 'owner',
              cafeId: b.cafeId,
              cafeOwnerId: b.cafeOwnerId,
              title: `Hold expired for ${b.id}`,
              body: `30-minute payment hold for ${b.customerName} expired. Slot released.`,
              kind: 'booking',
              read: false,
              createdAt: current,
            });
            const updated: Booking = {
              ...b,
              status: 'cancelled',
              notes: b.notes ? `${b.notes} · Hold expired (30m)` : 'Payment hold expired (30m)',
            };
            void persistBookingAndHold(updated);
            return updated;
          }
          return b;
        });

        const nextSlotHolds = expiredAny
          ? prev.slotHolds.map((h) => {
              const hit = nextBookings.find((b) => b.id === h.id);
              return hit ? { ...h, status: hit.status, holdExpiresAt: hit.holdExpiresAt } : h;
            })
          : prev.slotHolds;

        const nextStations = expiredAny
          ? syncStationsWithBookings(stations, nextBookings, todayISO)
          : stations;

        if (!changed) return prev;
        return {
          ...prev,
          stations: nextStations,
          bookings: nextBookings,
          slotHolds: nextSlotHolds,
          notifications: [...newNotifications, ...prev.notifications].slice(0, 40),
        };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Offline / online monitoring & automatic queue flush with last-write-wins sync.
  useEffect(() => {
    const unsubQueue = subscribeOfflineQueueCount((count) => setPendingSyncCount(count));
    let syncedTimer: ReturnType<typeof setTimeout> | null = null;

    const runFlush = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        setSyncStatus('offline');
        return;
      }
      setIsOnline(true);
      setSyncStatus('syncing');
      const result = await flushOfflineQueue();
      if (result.remaining === 0) {
        setSyncStatus(result.flushed > 0 ? 'synced' : 'idle');
        if (result.flushed > 0) {
          if (syncedTimer) clearTimeout(syncedTimer);
          syncedTimer = setTimeout(() => setSyncStatus('idle'), 3500);
        }
      } else {
        setSyncStatus('offline');
      }
    };

    const handleOnline = () => {
      void runFlush();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    if (navigator.onLine) void runFlush();

    return () => {
      unsubQueue();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (syncedTimer) clearTimeout(syncedTimer);
    };
  }, []);

  // Real-time owner booking listener: triggers banner + repeating 30s sound chime until opened.
  useEffect(() => {
    if (!user?.roleConfirmed || (user.role !== 'owner' && user.role !== 'staff')) return;
    const ownerUid = user.role === 'owner' ? user.id : activeCafe?.ownerId;
    if (!ownerUid) return;

    const unsub = subscribeToOwnerBookings(
      ownerUid,
      (remoteBookings) => {
        setDb((prev) => ({
          ...prev,
          bookings: mergeByUpdatedAt(remoteBookings, prev.bookings),
        }));
      },
      (newBooking) => {
        setPendingBookingAlert(newBooking);
        if (soundAlertsEnabledRef.current) {
          playNewBookingChime();
        }
        void showBrowserNotification(
          `New booking from ${newBooking.customerName}`,
          `${newBooking.stationType} · ${newBooking.date} ${formatHourLabel(newBooking.startHour)}`,
          `havoc-booking-${newBooking.id}`
        );
      }
    );
    return () => unsub();
  }, [activeCafe?.ownerId, user?.id, user?.role, user?.roleConfirmed]);

  // Repeat booking notification sound every 30 seconds until owner views/dismisses the booking.
  useEffect(() => {
    if (!pendingBookingAlert || !soundAlertsEnabled) return;
    const interval = setInterval(() => {
      if (soundAlertsEnabledRef.current) {
        playNewBookingChime();
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [pendingBookingAlert, soundAlertsEnabled]);

  // Listen to foreground FCM messages when app tab is open.
  useEffect(() => {
    let unsub: (() => void) | null = null;
    void listenToForegroundPushMessages((title, body) => {
      pushToast(`${title}: ${body}`, 'warning');
      if (soundAlertsEnabledRef.current) {
        playNewBookingChime();
      }
    }).then((fn) => {
      unsub = fn;
    });
    return () => {
      if (unsub) unsub();
    };
  }, [pushToast]);

  const dismissBookingAlert = useCallback((bookingId?: string) => {
    setPendingBookingAlert((prev) => {
      if (!bookingId || !prev || prev.id === bookingId) return null;
      return prev;
    });
  }, []);

  const toggleSoundAlerts = useCallback(
    async (enabled: boolean) => {
      setSoundMuted(!enabled);
      if (!user) return;
      const updated: AuthUser = { ...user, soundAlertsEnabled: enabled };
      setUser(updated);
      saveAuthUser(updated);
      try {
        await saveUserProfile(updated);
      } catch {
        // non-fatal
      }
      pushToast(enabled ? 'Booking sound alerts ON' : 'Booking sound alerts muted', 'default');
    },
    [pushToast, user]
  );

  const togglePushAlerts = useCallback(
    async (enabled: boolean) => {
      if (!user) return;
      const updated: AuthUser = { ...user, pushAlertsEnabled: enabled };
      setUser(updated);
      saveAuthUser(updated);
      try {
        await saveUserProfile(updated);
      } catch {
        // non-fatal
      }
      pushToast(enabled ? 'Push alerts preference ON' : 'Push alerts paused', 'default');
    },
    [pushToast, user]
  );

  const enablePushNotifications = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const res = await requestPushToken();
    setPushStatus(res.status);
    if (user && (res.status === 'granted' || res.status === 'missing_vapid')) {
      const existingTokens = user.fcmTokens || [];
      const nextTokens =
        res.token && !existingTokens.includes(res.token)
          ? [...existingTokens.slice(-9), res.token]
          : existingTokens;
      const updated: AuthUser = {
        ...user,
        pushAlertsEnabled: true,
        fcmTokens: nextTokens,
      };
      setUser(updated);
      saveAuthUser(updated);
      try {
        await saveUserProfile(updated);
      } catch {
        // non-fatal
      }
      pushToast(res.message, res.token ? 'success' : 'warning');
      return { ok: true, message: res.message };
    }
    pushToast(res.message, res.status === 'denied' ? 'danger' : 'warning');
    return { ok: false, message: res.message };
  }, [pushToast, user]);

  const sendTestNotification = useCallback(async () => {
    if (soundAlertsEnabled) playNewBookingChime();
    const shown = await showBrowserNotification(
      'HAVOC — Test Booking Alert',
      'New booking notifications are working on this device.',
      'havoc-test-notification'
    );
    pushToast(
      shown
        ? 'Test notification & chime sent!'
        : 'Chime played! Enable browser notification permission for system popups.',
      shown ? 'success' : 'warning'
    );
  }, [pushToast, soundAlertsEnabled]);

  const clearLastPaidSession = useCallback(() => {
    setLastPaidSessionState(null);
    saveLastPaidSession(null);
  }, []);

  const rateHavocApp = useCallback(
    async (rating: number, feedback?: string) => {
      if (!lastPaidSession) return;
      const updated: LastCompletedSessionSummary = {
        ...lastPaidSession,
        havocRating: rating,
        havocFeedback: feedback?.trim() || undefined,
      };
      setLastPaidSessionState(updated);
      saveLastPaidSession(updated);
      if (user) {
        await persistHavocRating({
          id: `hr-${lastPaidSession.billId}-${Date.now()}`,
          userId: user.id,
          cafeId: lastPaidSession.cafeId,
          cafeName: lastPaidSession.cafeName,
          billId: lastPaidSession.billId,
          rating,
          feedback: updated.havocFeedback,
          createdAt: Date.now(),
        });
      }
      pushToast('Thanks for rating HAVOC!', 'success');
    },
    [lastPaidSession, pushToast, user]
  );

  const REVIEW_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const canSendReviewReminder = useCallback(
    (cafeId: string, customerPhone?: string, customerId?: string): boolean => {
      const cleanPhone = normalizePhone(customerPhone);
      const cust = db.customers.find(
        (c) =>
          c.cafeId === cafeId &&
          ((customerId && c.id === customerId) || (cleanPhone && normalizePhone(c.phone) === cleanPhone))
      );
      if (!cust?.lastReviewReminderAt) return true;
      return Date.now() - cust.lastReviewReminderAt >= REVIEW_WEEK_MS;
    },
    [REVIEW_WEEK_MS, db.customers]
  );

  const markReviewReminderSent = useCallback(
    (cafeId: string, billId: string, customerPhone?: string, customerId?: string) => {
      const ts = Date.now();
      const cleanPhone = normalizePhone(customerPhone);
      setDb((prev) => {
        const nextCafes = prev.cafes.map((c) => {
          if (c.id !== cafeId) return c;
          const up: Cafe = {
            ...c,
            reviewLinksSentCount: (c.reviewLinksSentCount || 0) + 1,
            updatedAt: ts,
          };
          void persistCafe(up);
          return up;
        });
        const nextCustomers = prev.customers.map((c) => {
          if (c.cafeId !== cafeId) return c;
          const matched =
            (customerId && c.id === customerId) ||
            (cleanPhone && normalizePhone(c.phone) === cleanPhone);
          if (!matched) return c;
          const up: Customer = { ...c, lastReviewReminderAt: ts, updatedAt: ts };
          void persistCafeSubdoc(cafeId, 'customers', up);
          return up;
        });
        const nextBills = prev.bills.map((b) => {
          if (b.id !== billId) return b;
          const up: BillRecord = { ...b, reviewReminderSentAt: ts, updatedAt: ts };
          void persistCafeSubdoc(cafeId, 'bills', up);
          return up;
        });
        return { ...prev, cafes: nextCafes, customers: nextCustomers, bills: nextBills };
      });
      pushToast('WhatsApp review reminder logged (7-day cap active)', 'success');
    },
    [pushToast]
  );

  // --- Google Authentication (Mobile + PWA + In-App Browser Safe) ---
  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthErrorCode(null);
  }, []);

  const signInWithGoogleRedirect = useCallback(
    async (suggestedRole: UserRole = 'player') => {
      const targetRole: UserRole = suggestedRole === 'owner' ? 'owner' : 'player';
      setAuthDefaultRole(targetRole);
      setAuthError(null);
      setAuthErrorCode(null);
      try {
        sessionStorage.setItem('havoc_pending_auth_role', targetRole);
      } catch {
        // ignore storage errors
      }
      setAuthLoading(true);
      try {
        await signInWithRedirect(auth, googleProvider);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        const friendly =
          code === 'auth/unauthorized-domain'
            ? `This domain (${host}) is not authorized in Firebase Authentication. Add it under Authorized domains.`
            : code === 'auth/network-request-failed'
            ? 'Network error. Check your mobile data or Wi-Fi and try again.'
            : 'Could not start Google sign-in. Try opening this link in Chrome or Safari.';
        setAuthErrorCode(code || 'redirect_failed');
        setAuthError(friendly);
        pushToast(friendly, 'danger');
        setAuthLoading(false);
      }
    },
    [pushToast]
  );

  const signInWithGoogle = useCallback(
    async (suggestedRole: UserRole = 'player') => {
      const targetRole: UserRole = suggestedRole === 'owner' ? 'owner' : 'player';
      setAuthDefaultRole(targetRole);
      setAuthError(null);
      setAuthErrorCode(null);

      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      const isInAppWebView = /FBAN|FBAV|Instagram|WhatsApp|Line\/|Twitter|Snapchat|; wv\)/i.test(ua);
      const isStandalonePWA =
        typeof window !== 'undefined' &&
        (window.matchMedia('(display-mode: standalone)').matches ||
          (window.navigator as unknown as { standalone?: boolean }).standalone === true);
      const isInsideIframe = (() => {
        try {
          return typeof window !== 'undefined' && window.self !== window.top;
        } catch {
          return true;
        }
      })();

      // Google blocks OAuth inside embedded in-app browsers (WhatsApp/Instagram WebView).
      if (isInAppWebView) {
        const msg =
          'Google sign-in is blocked inside in-app browsers. Tap "Copy link" below and open HAVOC in Chrome or Safari.';
        setAuthErrorCode('in_app_browser');
        setAuthError(msg);
        pushToast('Open HAVOC in Chrome or Safari to sign in with Google.', 'warning');
        return;
      }

      // On installed home-screen PWAs (not inside an iframe), popups often fail; use redirect directly.
      if (isStandalonePWA && !isInsideIframe) {
        await signInWithGoogleRedirect(targetRole);
        return;
      }

      try {
        sessionStorage.setItem('havoc_pending_auth_role', targetRole);
      } catch {
        // ignore
      }

      setAuthLoading(true);
      try {
        const result = await signInWithPopup(auth, googleProvider);
        const fbUser = result.user;
        try {
          sessionStorage.removeItem('havoc_pending_auth_role');
        } catch {
          // ignore
        }
        const remote = await fetchUserProfile(fbUser.uid);
        if (remote && remote.roleConfirmed) {
          setUser(remote);
          saveAuthUser(remote);
          setPendingRoleSelection(false);
          setAuthModalOpen(false);
          const target: AppArea = remote.role === 'player' ? 'public' : 'owner';
          setAreaState(target);
          pushPathForArea(target);
          await hydrateDataForUser(remote);
          pushToast(`Welcome back, ${remote.name}!`, 'success');
        } else {
          const draft: AuthUser = remote || {
            id: fbUser.uid,
            name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Player',
            email: fbUser.email || '',
            photoURL: fbUser.photoURL || undefined,
            phone: '',
            role: targetRole,
            roleConfirmed: false,
            favouriteGames: [],
            totalHoursPlayed: 0,
          };
          setUser(draft);
          saveAuthUser(draft);
          setPendingRoleSelection(true);
          setAuthModalOpen(true);
        }
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        const msg = err instanceof Error ? err.message : '';
        console.warn('Google popup sign-in error:', code, msg);

        if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
          return;
        }

        // Automatically switch to redirect sign-in on phones / blocked popups (outside iframes).
        const shouldFallbackToRedirect =
          !isInsideIframe &&
          (code === 'auth/popup-blocked' ||
            code === 'auth/operation-not-supported-in-this-environment' ||
            code === 'auth/cancelled-popup-request' ||
            code === 'auth/internal-error' ||
            msg.includes('popup-blocked'));

        if (shouldFallbackToRedirect) {
          pushToast('Popup blocked on phone — switching to Google sign-in page...', 'warning');
          try {
            await signInWithRedirect(auth, googleProvider);
            return;
          } catch (redirectErr) {
            console.warn('Redirect fallback failed:', redirectErr);
          }
        }

        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        const friendly =
          code === 'auth/unauthorized-domain'
            ? `This domain (${host}) is not allowed in Firebase Authentication yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
            : code === 'auth/network-request-failed'
            ? 'Network error. Please check your internet connection and try again.'
            : code === 'auth/popup-blocked'
            ? 'Popup was blocked by your browser. Tap "Sign in without popup" below or allow popups.'
            : code === 'auth/operation-not-supported-in-this-environment'
            ? 'This browser blocked the sign-in popup. Tap "Sign in without popup" below or open in Chrome/Safari.'
            : 'Could not complete Google sign-in. Tap "Sign in without popup" below or open HAVOC in Chrome/Safari.';

        setAuthErrorCode(code || 'popup_failed');
        setAuthError(friendly);
        pushToast(friendly, 'danger');
      } finally {
        setAuthLoading(false);
      }
    },
    [hydrateDataForUser, pushToast, signInWithGoogleRedirect]
  );

  const confirmUserRole = useCallback(
    async (role: 'player' | 'owner') => {
      if (!user) return;
      const confirmed: AuthUser = {
        ...user,
        role,
        roleConfirmed: true,
        consentAcceptedAt: user.consentAcceptedAt || Date.now(),
      };
      setAuthLoading(true);
      try {
        await saveUserProfile(confirmed);
        setUser(confirmed);
        saveAuthUser(confirmed);
        saveEntryChoice(role === 'owner' ? 'owners' : 'players');
        setEntryChoiceState(role === 'owner' ? 'owners' : 'players');
        setPendingRoleSelection(false);
        setAuthModalOpen(false);
        const target: AppArea = role === 'player' ? 'public' : 'owner';
        setAreaState(target);
        pushPathForArea(target);
        await hydrateDataForUser(confirmed);
        pushToast(`Signed in as ${confirmed.name} (${role === 'owner' ? 'Cafe Owner' : 'Player'})`, 'success');
      } catch {
        pushToast('Failed to save profile. Please try again.', 'danger');
      } finally {
        setAuthLoading(false);
      }
    },
    [hydrateDataForUser, pushToast, user]
  );

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    setUser(null);
    saveAuthUser(null);
    setPendingRoleSelection(false);
    setAuthModalOpen(false);
    setDb(createEmptyDatabase());
    const saved = loadEntryChoice();
    const target: AppArea = saved === 'owners' ? 'owners' : saved === 'players' ? 'players' : 'landing';
    setAreaState(target);
    pushPathForArea(target);
    pushToast('Logged out', 'default');
  }, [pushToast]);

  const deleteAccount = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const fbUser = auth.currentUser;
    if (!user || !fbUser) return { ok: false, error: 'Not signed in.' };
    try {
      await deleteUserAccountData(user);
      await deleteUser(fbUser);
      setUser(null);
      saveAuthUser(null);
      setDb(createEmptyDatabase());
      setAreaState('landing');
      pushPathForArea('landing');
      pushToast('Your account and data have been deleted.', 'default');
      return { ok: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('requires-recent-login')) {
        return {
          ok: false,
          error: 'For security, please log out, sign in with Google again, and then delete your account.',
        };
      }
      return { ok: false, error: 'Could not delete account right now. Please try again.' };
    }
  }, [pushToast, user]);

  const saveUserPhone = useCallback(
    async (phone: string) => {
      const normalized = normalizePhone(phone);
      if (!user || !normalized) return;
      if (user.phone === normalized) return;
      const updated: AuthUser = { ...user, phone: normalized };
      setUser(updated);
      saveAuthUser(updated);
      try {
        await saveUserProfile(updated);
      } catch {
        // non-fatal; cached locally
      }
    },
    [user]
  );

  const openAuthModal = useCallback((role: UserRole = 'player') => {
    setAuthDefaultRole(role);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    if (!pendingRoleSelection) setAuthModalOpen(false);
  }, [pendingRoleSelection]);

  const addNotification = useCallback((n: Omit<AppNotification, 'id' | 'read' | 'createdAt'>) => {
    const notif: AppNotification = {
      ...n,
      id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      read: false,
      createdAt: Date.now(),
    };
    setDb((prev) => ({
      ...prev,
      notifications: [notif, ...prev.notifications].slice(0, 50),
    }));
    if (notif.userId || notif.cafeOwnerId) {
      void persistNotification(notif);
    }
  }, []);

  const markAllNotificationsRead = useCallback((target: 'owner' | 'staff' | 'player') => {
    setDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => {
        if (n.target === target || n.target === 'all' || (target === 'owner' && n.target === 'staff')) {
          const updated = { ...n, read: true };
          if (updated.userId || updated.cafeOwnerId) void persistNotification(updated);
          return updated;
        }
        return n;
      }),
    }));
  }, []);

  // --- Owner Onboarding & Cafe Setup ---
  const saveOwnerCafeBasics = useCallback(
    (payload: Partial<Cafe> & { name: string }): Cafe => {
      const existing = activeCafe;
      if (existing) {
        const nextLat = payload.lat !== undefined ? payload.lat : existing.lat;
        const nextLng = payload.lng !== undefined ? payload.lng : existing.lng;
        const nextCoords = getValidCoordinates(nextLat, nextLng);
        const autoMapLink =
          payload.mapLink ||
          (nextCoords
            ? `https://www.google.com/maps/search/?api=1&query=${nextCoords.lat.toFixed(6)},${nextCoords.lng.toFixed(6)}`
            : existing.mapLink);
        const updated: Cafe = {
          ...existing,
          ...payload,
          mapLink: autoMapLink,
          slug: slugify(payload.name),
          logoText: (payload.logoText || payload.name.slice(0, 2)).toUpperCase(),
        };
        setDb((prev) => ({
          ...prev,
          cafes: prev.cafes.map((c) => (c.id === existing.id ? updated : c)),
        }));
        void persistCafe(updated);
        pushToast('Cafe details saved', 'success');
        return updated;
      }

      const newId = `cafe-${Date.now()}`;
      const newCafe: Cafe = {
        id: newId,
        ownerId: user?.id || `owner-${Date.now()}`,
        slug: slugify(payload.name),
        name: payload.name,
        tagline: payload.tagline || '',
        logoText: (payload.logoText || payload.name.slice(0, 2)).toUpperCase(),
        logoImage: payload.logoImage,
        accentColor: payload.accentColor || '#FF8A00',
        photos: payload.photos || [],
        address: payload.address || '',
        area: payload.area || '',
        city: payload.city || '',
        mapLink: (() => {
          if (payload.mapLink) return payload.mapLink;
          const coords = getValidCoordinates(payload.lat, payload.lng);
          if (coords) {
            return `https://www.google.com/maps/search/?api=1&query=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;
          }
          return `https://maps.google.com/?q=${encodeURIComponent(`${payload.name} ${payload.area || ''} ${payload.city || ''}`)}`;
        })(),
        lat: payload.lat,
        lng: payload.lng,
        locationLabel: payload.locationLabel,
        distanceKm: 0,
        phone: payload.phone || user?.phone || '',
        workingHours: payload.workingHours || '10:00 AM – 11:00 PM',
        isOpenNow: true,
        upiId: payload.upiId || '',
        paymentQrImage: payload.paymentQrImage,
        cancellationPolicy: payload.cancellationPolicy || '',
        specsByType: payload.specsByType || [],
        slotRates: payload.slotRates || [],
        games: payload.games || [],
        isPublished: false,
        followersCount: 0,
        followerHistory: [{ month: new Date().toLocaleString('en-US', { month: 'short' }), count: 0 }],
        rating: 0,
        reviewCount: 0,
        extraAppRevenue: 0,
        extraOfferRevenue: 0,
        extraFollowerRevenue: 0,
        extraComboRevenue: 0,
      };

      setDb((prev) => ({
        ...prev,
        cafes: [...prev.cafes, newCafe],
        activeCafeId: newId,
      }));
      void persistCafe(newCafe);
      if (user) {
        const updatedUser = { ...user, cafeId: newId };
        setUser(updatedUser);
        saveAuthUser(updatedUser);
        void saveUserProfile(updatedUser);
      }
      pushToast('Cafe profile created! Finish the remaining steps to publish.', 'success');
      return newCafe;
    },
    [activeCafe, pushToast, user]
  );

  const saveOnboardingProgress = useCallback(
    (step: number, deferred = false) => {
      if (!activeCafe) return;
      const updated: Cafe = {
        ...activeCafe,
        onboardingStep: Math.max(1, Math.min(6, step)),
        onboardingDeferred: deferred,
        updatedAt: Date.now(),
      };
      setDb((prev) => ({
        ...prev,
        cafes: prev.cafes.map((c) => (c.id === activeCafe.id ? updated : c)),
      }));
      void persistCafe(updated);
      if (deferred) {
        pushToast('Progress saved! Resume anytime from your dashboard checklist.', 'success');
      }
    },
    [activeCafe, pushToast]
  );

  const publishCafe = useCallback(
    (cafeId: string) => {
      setDb((prev) => {
        const cafes = prev.cafes.map((c) => {
          if (c.id !== cafeId) return c;
          const updated: Cafe = {
            ...c,
            isPublished: true,
            onboardingStep: 6,
            onboardingDeferred: false,
            updatedAt: Date.now(),
          };
          void persistCafe(updated);
          return updated;
        });
        return { ...prev, cafes };
      });
      pushToast('Your cafe is now live on HAVOC!', 'success');
    },
    [pushToast]
  );

  const updateCafeSetup = useCallback(
    (patch: Partial<Cafe>) => {
      if (!activeCafe) return;
      const nextLat = patch.lat !== undefined ? patch.lat : activeCafe.lat;
      const nextLng = patch.lng !== undefined ? patch.lng : activeCafe.lng;
      const nextCoords = getValidCoordinates(nextLat, nextLng);
      const nextMapLink =
        patch.mapLink !== undefined
          ? patch.mapLink
          : nextCoords && (patch.lat !== undefined || patch.lng !== undefined)
          ? `https://www.google.com/maps/search/?api=1&query=${nextCoords.lat.toFixed(6)},${nextCoords.lng.toFixed(6)}`
          : activeCafe.mapLink;
      const updated: Cafe = { ...activeCafe, ...patch, mapLink: nextMapLink, updatedAt: Date.now() };
      setDb((prev) => ({
        ...prev,
        cafes: prev.cafes.map((c) => (c.id === activeCafe.id ? updated : c)),
      }));
      void persistCafe(updated);
      pushToast('Cafe settings saved', 'success');
    },
    [activeCafe, pushToast]
  );

  const detectPlayerLiveLocation = useCallback(async (): Promise<PlayerLocation | null> => {
    setLocationLoading(true);
    setLocationError(null);
    try {
      const pos = await requestCurrentGPSPosition();
      const nearestCity = findNearestCityPreset(pos.lat, pos.lng);
      const nextLoc: PlayerLocation = {
        lat: pos.lat,
        lng: pos.lng,
        label: nearestCity ? `Live GPS · Near ${nearestCity.name}` : 'Live GPS location',
        city: nearestCity?.name,
        source: 'gps',
        updatedAt: Date.now(),
      };
      setPlayerLocationState(nextLoc);
      savePlayerLocation(nextLoc);
      pushToast(
        nearestCity
          ? `Live location detected near ${nearestCity.name}. Showing nearest cafes first!`
          : 'Live location detected. Showing nearest cafes first!',
        'success'
      );
      return nextLoc;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not detect your live location.';
      setLocationError(msg);
      pushToast(msg, 'warning');
      return null;
    } finally {
      setLocationLoading(false);
    }
  }, [pushToast]);

  const setManualPlayerLocation = useCallback(
    (label: string, lat: number, lng: number, city?: string) => {
      if (!hasValidCoordinates(lat, lng)) return;
      const nextLoc: PlayerLocation = {
        lat,
        lng,
        label,
        city: city || label,
        source: 'manual',
        updatedAt: Date.now(),
      };
      setLocationError(null);
      setPlayerLocationState(nextLoc);
      savePlayerLocation(nextLoc);
      pushToast(`Location set to ${label}. Showing nearest cafes first!`, 'success');
    },
    [pushToast]
  );

  const clearPlayerLocation = useCallback(() => {
    setLocationError(null);
    setPlayerLocationState(null);
    savePlayerLocation(null);
  }, []);

  const getCafeDistanceKm = useCallback(
    (cafe: Pick<Cafe, 'lat' | 'lng'>): number | null => {
      return getDistanceToCafeKm(cafe, playerLocation);
    },
    [playerLocation]
  );

  // --- Stations CRUD ---
  const getStationBlockingBookings = useCallback(
    (stationId: string): { bookings: Booking[]; hasActiveSession: boolean } => {
      const nowMs = Date.now();
      const ist = getISTNowParts(nowMs);
      const st = db.stations.find((s) => s.id === stationId);
      const hasActiveSession = Boolean(st?.session || st?.status === 'running' || st?.status === 'paused');
      const bookings = db.bookings.filter((b) => {
        if (!b.stationIds.includes(stationId)) return false;
        if (!isBookingBlockingSlot(b, nowMs)) return false;
        // Include arrived, or today/future confirmed/pending_payment bookings whose end hasn't passed
        if (b.status === 'arrived') return true;
        if (b.date > ist.dateISO) return true;
        if (b.date === ist.dateISO) {
          const endMin = Math.round((b.startHour + b.durationHours) * 60);
          return endMin > ist.minutesFromMidnight;
        }
        return false;
      });
      return { bookings, hasActiveSession };
    },
    [db.bookings, db.stations]
  );

  const addStation = useCallback(
    (payload: {
      code: string;
      label: string;
      type: StationType;
      customTypeName?: string;
      playersPerTable?: number;
      specs?: string;
      notes?: string;
    }) => {
      if (!activeCafe) return;
      const customType = payload.type === 'Other' ? payload.customTypeName?.trim() : undefined;
      const rateNow = getEffectiveRateDetails(
        activeCafe,
        payload.type,
        getTodayISO(),
        new Date().getHours(),
        customType
      ).rate;
      const typeLabel = getStationTypeKey(payload.type, customType);
      const cleanNotes = payload.notes?.trim() || undefined;
      const newStation: Station = {
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        cafeId: activeCafe.id,
        code: payload.code.trim().toUpperCase(),
        label: payload.label.trim() || payload.code.trim(),
        type: payload.type,
        customTypeName: customType,
        playersPerTable:
          payload.type === 'Snooker' || payload.type === 'Pool'
            ? Math.max(1, payload.playersPerTable || 4)
            : undefined,
        notes: cleanNotes,
        status: 'free',
        hourlyRate: rateNow,
        specs: payload.specs?.trim() || cleanNotes || `${typeLabel} Station`,
      };
      setDb((prev) => ({
        ...prev,
        stations: [...prev.stations, newStation],
      }));
      void persistCafeSubdoc(activeCafe.id, 'stations', newStation);
      pushToast(`Added station ${newStation.label || newStation.code}`, 'success');
    },
    [activeCafe, pushToast]
  );

  const addStationsBulk = useCallback(
    (payload: {
      type: StationType;
      customTypeName?: string;
      count: number;
      prefix: string;
      notes?: string;
      playersPerTable?: number;
    }) => {
      if (!activeCafe) return;
      const count = Math.max(1, Math.min(100, Math.floor(payload.count || 1)));
      const customType = payload.type === 'Other' ? payload.customTypeName?.trim() : undefined;
      const prefix = payload.prefix.trim() || getStationTypeKey(payload.type, customType);
      const typeLabel = getStationTypeKey(payload.type, customType);
      const cleanNotes = payload.notes?.trim() || undefined;
      const rateNow = getEffectiveRateDetails(
        activeCafe,
        payload.type,
        getTodayISO(),
        new Date().getHours(),
        customType
      ).rate;

      const existingCodes = new Set(
        db.stations.filter((s) => s.cafeId === activeCafe.id).map((s) => s.code.toUpperCase())
      );
      const created: Station[] = [];
      let num = 1;
      for (let i = 0; i < count; i++) {
        let codeCandidate = `${prefix}-${num}`.replace(/\s+/g, '-').toUpperCase();
        while (existingCodes.has(codeCandidate)) {
          num += 1;
          codeCandidate = `${prefix}-${num}`.replace(/\s+/g, '-').toUpperCase();
        }
        existingCodes.add(codeCandidate);
        const st: Station = {
          id: `st-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          cafeId: activeCafe.id,
          code: codeCandidate,
          label: `${prefix} ${num}`,
          type: payload.type,
          customTypeName: customType,
          playersPerTable:
            payload.type === 'Snooker' || payload.type === 'Pool'
              ? Math.max(1, payload.playersPerTable || 4)
              : undefined,
          notes: cleanNotes,
          status: 'free',
          hourlyRate: rateNow,
          specs: cleanNotes || `${typeLabel} Station`,
        };
        created.push(st);
        num += 1;
      }

      setDb((prev) => ({
        ...prev,
        stations: [...prev.stations, ...created],
      }));
      created.forEach((st) => {
        void persistCafeSubdoc(activeCafe.id, 'stations', st);
      });
      pushToast(`Added ${created.length} ${typeLabel} station${created.length === 1 ? '' : 's'}`, 'success');
    },
    [activeCafe, db.stations, pushToast]
  );

  const updateStation = useCallback(
    (station: Station) => {
      setDb((prev) => ({
        ...prev,
        stations: prev.stations.map((s) => (s.id === station.id ? station : s)),
      }));
      void persistCafeSubdoc(station.cafeId, 'stations', station);
      pushToast(`Updated ${station.label || station.code}`, 'success');
    },
    [pushToast]
  );

  const deleteStation = useCallback(
    (stationId: string): { ok: boolean; error?: string; blockers?: Booking[] } => {
      const target = db.stations.find((s) => s.id === stationId);
      if (!target) return { ok: false, error: 'Station not found.' };
      const { bookings: blockers, hasActiveSession } = getStationBlockingBookings(stationId);
      if (hasActiveSession) {
        const msg = `Cannot delete ${target.label || target.code} while a session is running. End or move the session first.`;
        pushToast(msg, 'danger');
        return { ok: false, error: msg, blockers };
      }
      if (blockers.length > 0) {
        const msg = `Cannot delete ${target.label || target.code}: ${blockers.length} active/future booking${blockers.length === 1 ? '' : 's'} must be moved or cancelled first.`;
        pushToast(msg, 'danger');
        return { ok: false, error: msg, blockers };
      }
      setDb((prev) => ({
        ...prev,
        stations: prev.stations.filter((s) => s.id !== stationId),
      }));
      void removeCafeSubdoc(target.cafeId, 'stations', stationId);
      pushToast(`Deleted ${target.label || target.code}`, 'default');
      return { ok: true };
    },
    [db.stations, getStationBlockingBookings, pushToast]
  );

  // --- Slot Rates CRUD ---
  const addRateSlot = useCallback(
    (slot: Omit<RateSlot, 'id'>) => {
      if (!activeCafe) return;
      const newSlot: RateSlot = {
        ...slot,
        customTypeName: slot.stationType === 'Other' ? slot.customTypeName?.trim() : undefined,
        chargeUnit: slot.chargeUnit || 'per_hour',
        framePrice: slot.chargeUnit === 'per_frame' ? (slot.framePrice || slot.hourlyRate) : undefined,
        id: `rs-${Date.now()}`,
      };
      setDb((prev) => {
        const updatedCafes = prev.cafes.map((c) => {
          if (c.id !== activeCafe.id) return c;
          const up = { ...c, slotRates: [...c.slotRates, newSlot] };
          void persistCafe(up);
          return up;
        });
        const updatedCafe = updatedCafes.find((c) => c.id === activeCafe.id)!;
        const today = getTodayISO();
        const hr = new Date().getHours();
        const updatedStations = prev.stations.map((s) => {
          if (s.cafeId !== activeCafe.id) return s;
          const matchKey = getStationTypeKey(s.type, s.customTypeName).toLowerCase();
          const slotKey = getStationTypeKey(newSlot.stationType, newSlot.customTypeName).toLowerCase();
          if (matchKey !== slotKey) return s;
          const info = getEffectiveRateDetails(updatedCafe, s.type, today, hr, s.customTypeName);
          return { ...s, hourlyRate: info.rate || s.hourlyRate };
        });
        return { ...prev, cafes: updatedCafes, stations: updatedStations };
      });
      const suffix = newSlot.chargeUnit === 'per_minute' ? '/min' : newSlot.chargeUnit === 'per_frame' ? '/frame' : '/hr';
      pushToast(`Rate slot saved: ${getStationTypeKey(newSlot.stationType, newSlot.customTypeName)} ₹${newSlot.hourlyRate}${suffix}`, 'success');
    },
    [activeCafe, pushToast]
  );

  const updateRateSlot = useCallback(
    (slot: RateSlot) => {
      if (!activeCafe) return;
      const normalizedSlot: RateSlot = {
        ...slot,
        customTypeName: slot.stationType === 'Other' ? slot.customTypeName?.trim() : undefined,
        chargeUnit: slot.chargeUnit || 'per_hour',
        framePrice: slot.chargeUnit === 'per_frame' ? (slot.framePrice || slot.hourlyRate) : undefined,
      };
      setDb((prev) => {
        const updatedCafes = prev.cafes.map((c) => {
          if (c.id !== activeCafe.id) return c;
          const up = { ...c, slotRates: c.slotRates.map((r) => (r.id === normalizedSlot.id ? normalizedSlot : r)) };
          void persistCafe(up);
          return up;
        });
        const updatedCafe = updatedCafes.find((c) => c.id === activeCafe.id)!;
        const today = getTodayISO();
        const hr = new Date().getHours();
        const updatedStations = prev.stations.map((s) => {
          if (s.cafeId !== activeCafe.id) return s;
          const info = getEffectiveRateDetails(updatedCafe, s.type, today, hr, s.customTypeName);
          return { ...s, hourlyRate: info.rate || s.hourlyRate };
        });
        return { ...prev, cafes: updatedCafes, stations: updatedStations };
      });
      pushToast('Rate slot updated', 'success');
    },
    [activeCafe, pushToast]
  );

  const deleteRateSlot = useCallback(
    (slotId: string) => {
      if (!activeCafe) return;
      setDb((prev) => ({
        ...prev,
        cafes: prev.cafes.map((c) => {
          if (c.id !== activeCafe.id) return c;
          const up = { ...c, slotRates: c.slotRates.filter((r) => r.id !== slotId) };
          void persistCafe(up);
          return up;
        }),
      }));
      pushToast('Rate slot deleted', 'default');
    },
    [activeCafe, pushToast]
  );

  // --- Games CRUD ---
  const addGame = useCallback(
    (game: Omit<GameItem, 'id'>) => {
      if (!activeCafe) return;
      const newGame: GameItem = { ...game, id: `gm-${Date.now()}` };
      setDb((prev) => ({
        ...prev,
        cafes: prev.cafes.map((c) => {
          if (c.id !== activeCafe.id) return c;
          const up = { ...c, games: [newGame, ...c.games] };
          void persistCafe(up);
          return up;
        }),
      }));
      pushToast(`Added ${game.name} (${game.platform})`, 'success');
    },
    [activeCafe, pushToast]
  );

  const updateGame = useCallback(
    (game: GameItem) => {
      if (!activeCafe) return;
      setDb((prev) => ({
        ...prev,
        cafes: prev.cafes.map((c) => {
          if (c.id !== activeCafe.id) return c;
          const up = { ...c, games: c.games.map((g) => (g.id === game.id ? game : g)) };
          void persistCafe(up);
          return up;
        }),
      }));
      pushToast('Game updated', 'success');
    },
    [activeCafe, pushToast]
  );

  const deleteGame = useCallback(
    (gameId: string) => {
      if (!activeCafe) return;
      setDb((prev) => ({
        ...prev,
        cafes: prev.cafes.map((c) => {
          if (c.id !== activeCafe.id) return c;
          const up = { ...c, games: c.games.filter((g) => g.id !== gameId) };
          void persistCafe(up);
          return up;
        }),
      }));
      pushToast('Game removed', 'default');
    },
    [activeCafe, pushToast]
  );

  // --- Station Controls (Auto-creates/updates Customer record on Start & Stop!) ---
  const startStation = useCallback(
    (
      stationId: string,
      opts: {
        customerName: string;
        customerPhone?: string;
        customerEmail?: string;
        customerUserId?: string;
        gameName?: string;
        billingMode: BillingMode;
        billingUnit: BillingUnit;
        chargeUnit?: ChargeUnit;
        framePrice?: number;
        playersCount?: number;
        prepaidMinutes: number;
      }
    ) => {
      setDb((prev) => {
        const st = prev.stations.find((x) => x.id === stationId);
        if (!st) return prev;
        const cafe = prev.cafes.find((c) => c.id === st.cafeId);
        const rateDetails = cafe
          ? getEffectiveRateDetails(cafe, st.type, getTodayISO(), new Date().getHours(), st.customTypeName)
          : { rate: st.hourlyRate || 0, label: '', chargeUnit: 'per_hour' as ChargeUnit, framePrice: undefined };
        const rate = rateDetails.rate || st.hourlyRate || 0;
        const resolvedChargeUnit = opts.chargeUnit || rateDetails.chargeUnit || (opts.billingUnit === 'per_minute' ? 'per_minute' : 'per_hour');
        const resolvedFramePrice =
          resolvedChargeUnit === 'per_frame'
            ? (opts.framePrice || rateDetails.framePrice || rate)
            : undefined;
        const sessionId = `sess-${Date.now()}`;
        const cleanName = opts.customerName.trim() || 'Walk-in Player';
        const cleanPhone = normalizePhone(opts.customerPhone);

        const { customers: nextCustomers, updatedCustomer } = upsertCustomerForSessionEvent(prev.customers, {
          cafeId: st.cafeId,
          event: 'start',
          sessionId,
          stationCode: st.code,
          name: cleanName,
          phone: cleanPhone || undefined,
          email: opts.customerEmail,
          userId: opts.customerUserId,
          gameName: opts.gameName,
          durationMinutes: opts.billingMode === 'prepaid' ? opts.prepaidMinutes : 0,
        });
        void persistCafeSubdoc(st.cafeId, 'customers', updatedCustomer);

        const startedAtMs = Date.now();
        const resolvedPrepaidMin = opts.billingMode === 'prepaid' ? opts.prepaidMinutes : 0;
        const updatedStation: Station = {
          ...st,
          hourlyRate: rate,
          status: 'running',
          updatedAt: startedAtMs,
          session: {
            id: sessionId,
            customerId: updatedCustomer.id,
            customerUserId: opts.customerUserId,
            customerEmail: opts.customerEmail,
            customerName: cleanName,
            customerPhone: cleanPhone || undefined,
            gameName: opts.gameName,
            billingMode: opts.billingMode,
            billingUnit: resolvedChargeUnit === 'per_minute' ? 'per_minute' : opts.billingUnit,
            chargeUnit: resolvedChargeUnit,
            framePrice: resolvedFramePrice,
            framesPlayed: resolvedChargeUnit === 'per_frame' ? 1 : undefined,
            playersCount: opts.playersCount,
            hourlyRate: rate,
            startedAt: startedAtMs,
            totalPausedMs: 0,
            prepaidMinutes: resolvedPrepaidMin,
            plannedEndAt:
              opts.billingMode === 'prepaid' ? startedAtMs + resolvedPrepaidMin * 60 * 1000 : undefined,
            updatedAt: startedAtMs,
            foodItems: [],
          },
        };
        void persistCafeSubdoc(st.cafeId, 'stations', updatedStation);

        return {
          ...prev,
          customers: nextCustomers,
          stations: prev.stations.map((s) => (s.id === stationId ? updatedStation : s)),
        };
      });
      pushToast('Session started & customer saved', 'success');
    },
    [pushToast]
  );

  const incrementStationFrame = useCallback((stationId: string, delta: number) => {
    setDb((prev) => ({
      ...prev,
      stations: prev.stations.map((s) => {
        if (s.id !== stationId || !s.session) return s;
        const nextFrames = Math.max(1, (s.session.framesPlayed || 1) + delta);
        const up: Station = { ...s, session: { ...s.session, framesPlayed: nextFrames } };
        void persistCafeSubdoc(up.cafeId, 'stations', up);
        return up;
      }),
    }));
  }, []);

  const pauseStation = useCallback((stationId: string) => {
    setDb((prev) => ({
      ...prev,
      stations: prev.stations.map((s) => {
        if (s.id !== stationId || !s.session || s.status !== 'running') return s;
        const up: Station = { ...s, status: 'paused', session: { ...s.session, pausedAt: Date.now() } };
        void persistCafeSubdoc(up.cafeId, 'stations', up);
        return up;
      }),
    }));
  }, []);

  const resumeStation = useCallback((stationId: string) => {
    setDb((prev) => ({
      ...prev,
      stations: prev.stations.map((s) => {
        if (s.id !== stationId || !s.session || s.status !== 'paused') return s;
        const nowMs = Date.now();
        const pausedDelta = s.session.pausedAt ? nowMs - s.session.pausedAt : 0;
        const totalPausedMs = s.session.totalPausedMs + pausedDelta;
        const plannedEndAt =
          s.session.billingMode === 'prepaid'
            ? s.session.startedAt + totalPausedMs + s.session.prepaidMinutes * 60 * 1000
            : undefined;
        const up: Station = {
          ...s,
          status: 'running',
          updatedAt: nowMs,
          session: {
            ...s.session,
            pausedAt: undefined,
            totalPausedMs,
            plannedEndAt,
            updatedAt: nowMs,
          },
        };
        void persistCafeSubdoc(up.cafeId, 'stations', up);
        return up;
      }),
    }));
  }, []);

  const stopStation = useCallback(
    (stationId: string) => {
      setDb((prev) => {
        const st = prev.stations.find((x) => x.id === stationId);
        let nextCustomers = prev.customers;

        if (st?.session) {
          const effNow = st.status === 'paused' && st.session.pausedAt ? st.session.pausedAt : Date.now();
          const elapsedMin = Math.max(0, Math.round((effNow - st.session.startedAt - st.session.totalPausedMs) / 60000));
          const res = upsertCustomerForSessionEvent(prev.customers, {
            cafeId: st.cafeId,
            event: 'end',
            sessionId: st.session.id,
            stationCode: st.code,
            name: st.session.customerName,
            phone: st.session.customerPhone,
            email: st.session.customerEmail,
            userId: st.session.customerUserId,
            gameName: st.session.gameName,
            durationMinutes: Math.max(elapsedMin, st.session.billingMode === 'prepaid' ? st.session.prepaidMinutes : elapsedMin),
          });
          nextCustomers = res.customers;
          void persistCafeSubdoc(st.cafeId, 'customers', res.updatedCustomer);
        }

        const linkedBookingId = st?.session?.bookingId;
        const nextBookings = linkedBookingId
          ? prev.bookings.map((b) => {
              if (b.id !== linkedBookingId) return b;
              const up = { ...b, status: 'completed' as const };
              void persistBookingAndHold(up);
              return up;
            })
          : prev.bookings;
        const clearedStations = prev.stations.map((s) =>
          s.id === stationId ? { ...s, status: 'free' as const, session: undefined } : s
        );
        const synced = syncStationsWithBookings(clearedStations, nextBookings, getTodayISO());
        const target = synced.find((s) => s.id === stationId);
        if (target) void persistCafeSubdoc(target.cafeId, 'stations', target);

        return {
          ...prev,
          customers: nextCustomers,
          bookings: nextBookings,
          stations: synced,
        };
      });
      pushToast('Station cleared and set to Free', 'default');
    },
    [pushToast]
  );

  const extendStation = useCallback(
    (stationId: string, extraMinutes: number) => {
      setDb((prev) => ({
        ...prev,
        stations: prev.stations.map((s) => {
          if (s.id !== stationId || !s.session) return s;
          const nowMs = Date.now();
          const currentPrepaid = s.session.billingMode === 'prepaid' ? s.session.prepaidMinutes : 60;
          const nextPrepaid = currentPrepaid + extraMinutes;
          const plannedEndAt = s.session.startedAt + s.session.totalPausedMs + nextPrepaid * 60 * 1000;
          const up: Station = {
            ...s,
            status: s.status === 'paused' ? 'paused' : 'running',
            updatedAt: nowMs,
            session: {
              ...s.session,
              billingMode: 'prepaid',
              prepaidMinutes: nextPrepaid,
              plannedEndAt,
              updatedAt: nowMs,
              alert10Fired: false,
              alert5Fired: false,
              alertOverFired: false,
              extendRequestedMinutes: undefined,
            },
          };
          void persistCafeSubdoc(up.cafeId, 'stations', up);
          return up;
        }),
      }));
      pushToast(`Extended session by +${extraMinutes} mins`, 'success');
    },
    [pushToast]
  );

  const moveStation = useCallback(
    (fromStationId: string, toStationId: string) => {
      setDb((prev) => {
        const from = prev.stations.find((s) => s.id === fromStationId);
        const to = prev.stations.find((s) => s.id === toStationId);
        if (!from || !to || !from.session || to.status !== 'free') return prev;
        return {
          ...prev,
          stations: prev.stations.map((s) => {
            if (s.id === fromStationId) {
              const up: Station = { ...s, status: 'free', session: undefined };
              void persistCafeSubdoc(up.cafeId, 'stations', up);
              return up;
            }
            if (s.id === toStationId) {
              const up: Station = { ...s, status: from.status, session: from.session };
              void persistCafeSubdoc(up.cafeId, 'stations', up);
              return up;
            }
            return s;
          }),
        };
      });
      pushToast('Player moved to new station', 'success');
    },
    [pushToast]
  );

  const fastForwardStation = useCallback((stationId: string, targetMinutesLeft: number) => {
    setDb((prev) => ({
      ...prev,
      stations: prev.stations.map((s) => {
        if (s.id !== stationId || !s.session) return s;
        const nowMs = Date.now();
        const prepaid = Math.max(s.session.prepaidMinutes || 60, 30);
        const targetElapsedMs = (prepaid - targetMinutesLeft) * 60 * 1000;
        const up: Station = {
          ...s,
          status: 'running',
          updatedAt: nowMs,
          session: {
            ...s.session,
            billingMode: 'prepaid',
            prepaidMinutes: prepaid,
            startedAt: nowMs - targetElapsedMs,
            plannedEndAt: nowMs + targetMinutesLeft * 60 * 1000,
            pausedAt: undefined,
            totalPausedMs: 0,
            updatedAt: nowMs,
            alert10Fired: false,
            alert5Fired: false,
            alertOverFired: false,
          },
        };
        void persistCafeSubdoc(up.cafeId, 'stations', up);
        return up;
      }),
    }));
  }, []);

  const toggleStationMaintenance = useCallback(
    (stationId: string) => {
      const target = db.stations.find((s) => s.id === stationId);
      if (target && target.status !== 'maintenance' && target.session) {
        pushToast(`Cannot set ${target.label || target.code} to Maintenance while a session is active.`, 'warning');
        return;
      }
      setDb((prev) => ({
        ...prev,
        stations: prev.stations.map((s) => {
          if (s.id !== stationId) return s;
          const up: Station = { ...s, status: s.status === 'maintenance' ? 'free' : 'maintenance', session: undefined };
          void persistCafeSubdoc(up.cafeId, 'stations', up);
          return up;
        }),
      }));
    },
    [db.stations, pushToast]
  );

  const addFoodToStation = useCallback(
    (stationId: string, item: MenuItem, qty = 1) => {
      setDb((prev) => ({
        ...prev,
        menuItems: prev.menuItems.map((m) =>
          m.id === item.id
            ? {
                ...m,
                stock: Math.max(0, m.stock - qty),
                soldCount: m.soldCount + qty,
                comboRevenue: m.isCombo ? (m.comboRevenue || 0) + m.price * qty : m.comboRevenue,
              }
            : m
        ),
        stations: prev.stations.map((s) => {
          if (s.id !== stationId || !s.session) return s;
          const existing = s.session.foodItems.find((fi) => fi.itemId === item.id);
          const updatedFood = existing
            ? s.session.foodItems.map((fi) => (fi.itemId === item.id ? { ...fi, qty: fi.qty + qty } : fi))
            : [...s.session.foodItems, { itemId: item.id, name: item.name, qty, price: item.price }];
          const up: Station = { ...s, session: { ...s.session, foodItems: updatedFood } };
          void persistCafeSubdoc(up.cafeId, 'stations', up);
          return up;
        }),
      }));
      pushToast(`Added ${qty}× ${item.name} to bill`, 'success');
    },
    [pushToast]
  );

  // --- Bookings ---
  const createBooking = useCallback(
    (
      payload: Omit<Booking, 'id' | 'createdAt'>,
      opts?: { skipTimeValidation?: boolean }
    ): Booking | null => {
      const nowMs = Date.now();
      const cafe = db.cafes.find((c) => c.id === payload.cafeId);

      if (!opts?.skipTimeValidation && payload.source !== 'manual' && payload.source !== 'blocked') {
        const timeCheck = validateBookingSlotTime({
          workingHours: cafe?.workingHours,
          dateISO: payload.date,
          startHour: payload.startHour,
          durationHours: payload.durationHours,
          nowMs,
        });
        if (!timeCheck.ok) {
          const msg =
            timeCheck.reason === 'past_date'
              ? 'Cannot book a date in the past.'
              : timeCheck.reason === 'passed'
              ? 'This time slot has already passed. Pick a later slot.'
              : timeCheck.reason === 'within_lead'
              ? 'This slot starts within 15 minutes. Pick a later slot.'
              : timeCheck.reason === 'exceeds_closing'
              ? 'Selected duration runs past closing time.'
              : 'Selected time is outside working hours.';
          pushToast(msg, 'danger');
          return null;
        }
      }

      const conflictingStation = payload.stationIds.find((sid) => {
        const bookingConflict = db.bookings.some(
          (b) =>
            b.cafeId === payload.cafeId &&
            b.stationIds.includes(sid) &&
            isBookingBlockingSlot(b, nowMs) &&
            doesBookingOverlap(b, payload.date, payload.startHour, payload.durationHours)
        );
        const holdConflict = db.slotHolds.some(
          (h) =>
            h.cafeId === payload.cafeId &&
            h.stationIds.includes(sid) &&
            isBookingBlockingSlot(h as unknown as Booking, nowMs) &&
            doesBookingOverlap(h as unknown as Booking, payload.date, payload.startHour, payload.durationHours)
        );
        return bookingConflict || holdConflict;
      });
      if (conflictingStation && payload.source !== 'blocked') {
        pushToast('One or more selected seats were just booked or held. Please choose another slot.', 'danger');
        return null;
      }

      const booking: Booking = {
        ...payload,
        cafeOwnerId: payload.cafeOwnerId || cafe?.ownerId,
        id: generateBookingId(),
        createdAt: nowMs,
        holdExpiresAt: payload.status === 'pending_payment' ? nowMs + BOOKING_HOLD_MS : undefined,
      };
      const newHold: SlotHold = {
        id: booking.id,
        cafeId: booking.cafeId,
        stationIds: booking.stationIds,
        stationType: booking.stationType,
        seats: booking.seats,
        date: booking.date,
        startHour: booking.startHour,
        durationHours: booking.durationHours,
        status: booking.status,
        holdExpiresAt: booking.holdExpiresAt,
      };
      const todayISO = getISTNowParts(nowMs).dateISO;

      void persistBookingAndHold(booking);

      setDb((prev) => {
        const updatedNotifications = [...prev.notifications];
        if (booking.source === 'online' || booking.source === 'offer' || booking.source === 'follower') {
          const notif: AppNotification = {
            id: `nb-${nowMs}`,
            target: 'owner',
            cafeId: booking.cafeId,
            cafeOwnerId: booking.cafeOwnerId,
            title: `New booking ${booking.id} (${booking.status === 'pending_payment' ? 'Payment check needed' : 'Confirmed'})`,
            body: `${booking.customerName} booked ${booking.seats} ${booking.stationType} seat(s) for ${booking.date} at ${formatHourLabel(booking.startHour)}.`,
            kind: 'booking',
            read: false,
            createdAt: nowMs,
          };
          updatedNotifications.unshift(notif);
          if (notif.cafeOwnerId) {
            void persistNotification(notif);
            void persistPushEvent({
              id: `pe-new-${booking.id}`,
              cafeOwnerId: notif.cafeOwnerId,
              cafeId: booking.cafeId,
              type: 'booking_created',
              bookingId: booking.id,
              title: `New booking from ${booking.customerName}`,
              body: `${booking.stationType}, ${booking.date} ${formatHourLabel(booking.startHour)}`,
              createdAt: nowMs,
            });
          }
        }
        const nextBookings = [booking, ...prev.bookings];
        const nextStationsRaw = prev.stations.map((st) => {
          if (booking.stationIds.includes(st.id) && booking.source === 'blocked' && booking.date === todayISO && !st.session) {
            return { ...st, status: 'maintenance' as const, nextBookingText: booking.customerName || booking.notes || 'Blocked slot' };
          }
          return st;
        });
        const updatedStations = syncStationsWithBookings(nextStationsRaw, nextBookings, todayISO);
        return {
          ...prev,
          bookings: nextBookings,
          slotHolds: [newHold, ...prev.slotHolds.filter((h) => h.id !== newHold.id)],
          stations: updatedStations,
          notifications: updatedNotifications.slice(0, 50),
        };
      });
      pushToast(`Booking ${booking.id} created`, 'success');
      return booking;
    },
    [db.bookings, db.cafes, db.slotHolds, pushToast]
  );

  const attachPaymentScreenshot = useCallback(
    (bookingId: string, screenshotDataUrl: string) => {
      setDb((prev) => {
        const bk = prev.bookings.find((b) => b.id === bookingId);
        if (!bk) return prev;
        const updatedBk: Booking = {
          ...bk,
          paymentScreenshot: screenshotDataUrl,
          paymentSubmittedAt: Date.now(),
          status: 'pending_payment',
        };
        void persistBookingAndHold(updatedBk);

        const notif: AppNotification = {
          id: `nps-${Date.now()}`,
          target: 'owner',
          cafeId: bk.cafeId,
          cafeOwnerId: bk.cafeOwnerId,
          title: `Payment screenshot uploaded for ${bk.id}`,
          body: `${bk.customerName} submitted a payment proof. Check your UPI/bank app for ${bk.id} before confirming.`,
          kind: 'booking',
          read: false,
          createdAt: Date.now(),
        };
        if (notif.cafeOwnerId) {
          void persistNotification(notif);
          void persistPushEvent({
            id: `pe-shot-${bk.id}-${Date.now()}`,
            cafeOwnerId: notif.cafeOwnerId,
            cafeId: bk.cafeId,
            type: 'screenshot_uploaded',
            bookingId: bk.id,
            title: `Payment screenshot from ${bk.customerName}`,
            body: `Check UPI app for Booking ID ${bk.id} to confirm payment.`,
            createdAt: Date.now(),
          });
        }

        return {
          ...prev,
          bookings: prev.bookings.map((b) => (b.id === bookingId ? updatedBk : b)),
          notifications: [notif, ...prev.notifications].slice(0, 50),
        };
      });
      pushToast('Screenshot submitted. Status: Pending payment check.', 'success');
    },
    [pushToast]
  );

  const updateBookingStatus = useCallback(
    (bookingId: string, status: BookingStatus) => {
      setDb((prev) => {
        const bk = prev.bookings.find((b) => b.id === bookingId);
        if (!bk) return prev;
        const updatedCafes = prev.cafes.map((c) => {
          if (c.id !== bk.cafeId || status !== 'confirmed' || bk.status === 'confirmed') return c;
          const up = {
            ...c,
            extraAppRevenue:
              bk.source !== 'manual' && bk.source !== 'blocked' ? c.extraAppRevenue + bk.totalAmount : c.extraAppRevenue,
            extraOfferRevenue: bk.source === 'offer' ? c.extraOfferRevenue + bk.totalAmount : c.extraOfferRevenue,
            extraFollowerRevenue:
              bk.source === 'follower' ? c.extraFollowerRevenue + bk.totalAmount : c.extraFollowerRevenue,
          };
          void persistCafe(up);
          return up;
        });

        const statusMessage =
          status === 'confirmed'
            ? `Your booking ${bk.id} has been confirmed by the cafe!`
            : status === 'rejected'
            ? `Payment for booking ${bk.id} was rejected. Please verify the transaction note or contact the cafe.`
            : status === 'refunded'
            ? `Your booking ${bk.id} has been marked as Refunded by the cafe.`
            : `Booking ${bk.id} status changed to ${status.replace('_', ' ')}.`;

        const playerNotif: AppNotification | null =
          bk.source !== 'manual' && bk.source !== 'blocked'
            ? {
                id: `np-${Date.now()}`,
                target: 'player',
                userId: bk.userId,
                cafeId: bk.cafeId,
                title:
                  status === 'confirmed'
                    ? `HAVOC · Booking ${bk.id} confirmed`
                    : status === 'rejected'
                    ? `HAVOC · Booking ${bk.id} rejected`
                    : status === 'refunded'
                    ? `HAVOC · Booking ${bk.id} refunded`
                    : `HAVOC · Booking ${bk.id} updated`,
                body: statusMessage,
                kind: 'booking',
                read: false,
                createdAt: Date.now(),
              }
            : null;

        if (playerNotif) {
          sendBrowserNotification(playerNotif.title, playerNotif.body);
          if (playerNotif.userId) void persistNotification(playerNotif);
        }

        const todayISO = getTodayISO();
        const updatedBk: Booking = {
          ...bk,
          status,
          updatedAt: Date.now(),
          refundedAt: status === 'refunded' ? Date.now() : bk.refundedAt,
          holdExpiresAt: status === 'pending_payment' ? bk.holdExpiresAt : undefined,
        };
        void persistBookingAndHold(updatedBk);
        if (status === 'cancelled' && bk.cafeOwnerId) {
          void persistPushEvent({
            id: `pe-cancel-${bk.id}-${Date.now()}`,
            cafeOwnerId: bk.cafeOwnerId,
            cafeId: bk.cafeId,
            type: 'booking_cancelled',
            bookingId: bk.id,
            title: `Booking cancelled: ${bk.customerName}`,
            body: `${bk.stationType} on ${bk.date} at ${formatHourLabel(bk.startHour)} was cancelled.`,
            createdAt: Date.now(),
          });
        }

        const nextBookings = prev.bookings.map((b) => (b.id === bookingId ? updatedBk : b));
        const nextSlotHolds = prev.slotHolds.map((h) =>
          h.id === bookingId ? { ...h, status, holdExpiresAt: updatedBk.holdExpiresAt } : h
        );
        const releasedBlockedStations =
          bk.source === 'blocked' &&
          (status === 'cancelled' || status === 'rejected' || status === 'no_show' || status === 'completed' || status === 'refunded')
            ? prev.stations.map((st) =>
                bk.stationIds.includes(st.id) && st.status === 'maintenance' && !st.session
                  ? { ...st, status: 'free' as const, nextBookingText: undefined }
                  : st
              )
            : prev.stations;
        const nextStations = syncStationsWithBookings(releasedBlockedStations, nextBookings, todayISO);

        return {
          ...prev,
          cafes: updatedCafes,
          bookings: nextBookings,
          slotHolds: nextSlotHolds,
          stations: nextStations,
          notifications: playerNotif ? [playerNotif, ...prev.notifications].slice(0, 50) : prev.notifications,
        };
      });
      pushToast(
        `Booking ${bookingId} marked ${status.replace('_', ' ')}`,
        status === 'confirmed' ? 'success' : status === 'rejected' ? 'danger' : 'default'
      );
    },
    [pushToast]
  );

  const startSessionFromBooking = useCallback(
    (
      bookingId: string,
      overrideStationId?: string
    ): { ok: boolean; error?: string; stationId?: string } => {
      const bk = db.bookings.find((b) => b.id === bookingId);
      if (!bk) {
        pushToast('Booking not found', 'danger');
        return { ok: false, error: 'Booking not found' };
      }
      if (bk.status !== 'confirmed') {
        pushToast('Only confirmed bookings can start a session.', 'warning');
        return { ok: false, error: 'Only confirmed bookings can start a session.' };
      }
      const targetId = overrideStationId || bk.stationIds[0];
      const st = db.stations.find((s) => s.id === targetId);
      if (!st) {
        pushToast('Booked station not found.', 'danger');
        return { ok: false, error: 'Booked station not found.' };
      }
      if (st.session || st.status === 'running' || st.status === 'paused') {
        const msg = `${st.code} is still occupied. Move this booking to another free station first.`;
        pushToast(msg, 'danger');
        return { ok: false, error: msg };
      }
      if (st.status === 'maintenance') {
        const msg = `${st.code} is under maintenance. Move this booking to a free station.`;
        pushToast(msg, 'danger');
        return { ok: false, error: msg };
      }

      const cafe = db.cafes.find((c) => c.id === bk.cafeId);
      const preOrderTotal = (bk.preOrderItems || []).reduce((sum, i) => sum + i.price * i.qty, 0);
      const rateInfo = cafe
        ? getEffectiveRateDetails(cafe, st.type, bk.date, bk.startHour, st.customTypeName)
        : { rate: st.hourlyRate, label: '', chargeUnit: 'per_hour' as ChargeUnit, framePrice: undefined };
      const chargeUnit: ChargeUnit = bk.chargeUnit || rateInfo.chargeUnit || 'per_hour';
      const framePrice =
        chargeUnit === 'per_frame'
          ? (bk.framePrice || rateInfo.framePrice || rateInfo.rate || st.hourlyRate)
          : undefined;
      const derivedRate =
        chargeUnit === 'per_frame'
          ? (framePrice || st.hourlyRate)
          : chargeUnit === 'per_minute'
          ? (rateInfo.rate || st.hourlyRate)
          : bk.durationHours > 0 && bk.seats > 0 && bk.totalAmount > preOrderTotal
          ? Math.round((bk.totalAmount - preOrderTotal) / (bk.durationHours * bk.seats))
          : rateInfo.rate || st.hourlyRate;

      const updatedStationIds =
        overrideStationId && bk.stationIds.length > 0 && !bk.stationIds.includes(overrideStationId)
          ? [overrideStationId, ...bk.stationIds.slice(1)]
          : bk.stationIds.includes(targetId)
          ? bk.stationIds
          : [targetId, ...bk.stationIds];

      const sessionId = `sess-${Date.now()}`;
      const prepaidMinutes = Math.max(30, Math.round(bk.durationHours * 60));
      const paidFull = bk.paidFullAmount !== undefined ? bk.paidFullAmount : bk.totalAmount;

      setDb((prev) => {
        const { customers: nextCustomers, updatedCustomer } = upsertCustomerForSessionEvent(prev.customers, {
          cafeId: bk.cafeId,
          event: 'start',
          sessionId,
          stationCode: st.code,
          name: bk.customerName,
          phone: bk.customerPhone,
          email: bk.customerEmail,
          userId: bk.userId,
          gameName: bk.gameName,
          durationMinutes: prepaidMinutes,
          dateISO: bk.date,
        });
        void persistCafeSubdoc(bk.cafeId, 'customers', updatedCustomer);

        const updatedBk: Booking = { ...bk, status: 'arrived', stationIds: updatedStationIds };
        void persistBookingAndHold(updatedBk);

        const nextBookings = prev.bookings.map((b) => (b.id === bookingId ? updatedBk : b));
        const startedStations = prev.stations.map((s) => {
          if (s.id !== targetId) return s;
          const startedAtMs = Date.now();
          const up: Station = {
            ...s,
            status: 'running',
            hourlyRate: derivedRate,
            nextBookingText: undefined,
            updatedAt: startedAtMs,
            session: {
              id: sessionId,
              customerId: updatedCustomer.id,
              customerUserId: bk.userId,
              customerEmail: bk.customerEmail,
              customerName: bk.customerName,
              customerPhone: bk.customerPhone || undefined,
              bookingId: bk.id,
              gameName: bk.gameName,
              paidInFull: paidFull,
              prepaidMinutesBooked: prepaidMinutes,
              prepaidFoodTotal: preOrderTotal,
              chargeUnit,
              framePrice,
              framesPlayed: chargeUnit === 'per_frame' ? 1 : undefined,
              playersCount: bk.playersCount,
              billingMode: 'prepaid',
              billingUnit: chargeUnit === 'per_minute' ? 'per_minute' : 'hourly',
              hourlyRate: derivedRate,
              startedAt: startedAtMs,
              totalPausedMs: 0,
              prepaidMinutes,
              plannedEndAt: startedAtMs + prepaidMinutes * 60 * 1000,
              updatedAt: startedAtMs,
              foodItems: (bk.preOrderItems || []).map((fi) => ({ ...fi })),
            },
          };
          void persistCafeSubdoc(up.cafeId, 'stations', up);
          return up;
        });

        return {
          ...prev,
          customers: nextCustomers,
          bookings: nextBookings,
          slotHolds: prev.slotHolds.map((h) => (h.id === bookingId ? { ...h, status: 'arrived' } : h)),
          stations: syncStationsWithBookings(startedStations, nextBookings, getTodayISO()),
        };
      });

      setActivePlayerStationId(targetId);
      pushToast(`Session started for ${bk.customerName} on ${st.code}`, 'success');
      return { ok: true, stationId: targetId };
    },
    [db.bookings, db.cafes, db.stations, pushToast]
  );

  const reassignBookingStation = useCallback(
    (bookingId: string, oldStationId: string, newStationId: string): boolean => {
      const target = db.stations.find((s) => s.id === newStationId);
      if (!target || target.session || target.status === 'running' || target.status === 'paused' || target.status === 'maintenance') {
        pushToast('Selected station is not free right now.', 'danger');
        return false;
      }
      setDb((prev) => {
        const nextBookings = prev.bookings.map((b) => {
          if (b.id !== bookingId) return b;
          const replaced = b.stationIds.map((id) => (id === oldStationId ? newStationId : id));
          const up = { ...b, stationIds: replaced.includes(newStationId) ? replaced : [...replaced, newStationId] };
          void persistBookingAndHold(up);
          return up;
        });
        return {
          ...prev,
          bookings: nextBookings,
          stations: syncStationsWithBookings(prev.stations, nextBookings, getTodayISO()),
        };
      });
      pushToast(`Moved booking ${bookingId} to ${target.code}`, 'success');
      return true;
    },
    [db.stations, pushToast]
  );

  // --- Simple Billing (updates customer spend, hours, past bills, loyalty without double-counting!) ---
  const createBill = useCallback(
    (bill: Omit<BillRecord, 'id' | 'createdAt'>, stationIdToClear?: string): BillRecord => {
      const clearedStation = stationIdToClear ? db.stations.find((s) => s.id === stationIdToClear) : undefined;
      const sess = clearedStation?.session;
      const nowTs = Date.now();
      const record: BillRecord = {
        ...bill,
        sessionId: bill.sessionId || sess?.id,
        customerId: bill.customerId || sess?.customerId,
        customerUserId: bill.customerUserId || sess?.customerUserId,
        customerEmail: bill.customerEmail || sess?.customerEmail,
        id: `BILL-${Math.floor(1000 + Math.random() * 8999)}`,
        createdAt: nowTs,
        updatedAt: nowTs,
      };
      void persistCafeSubdoc(record.cafeId, 'bills', record);

      const cafeMeta = db.cafes.find((c) => c.id === record.cafeId);
      const summary: LastCompletedSessionSummary = {
        billId: record.id,
        cafeId: record.cafeId,
        cafeName: cafeMeta?.name || 'HAVOC Cafe',
        cafeGoogleReviewLink: cafeMeta?.googleReviewLink,
        stationCode: record.stationCode,
        customerName: record.customerName,
        customerPhone: record.customerPhone,
        total: record.total,
        endedAt: nowTs,
      };
      setLastPaidSessionState(summary);
      saveLastPaidSession(summary);

      setDb((prev) => {
        const todayLabel = new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
        const hasToday = prev.dailyMetrics.some((d) => d.date === todayLabel);
        const updatedDaily = hasToday
          ? prev.dailyMetrics.map((d) =>
              d.date === todayLabel
                ? {
                    ...d,
                    gamingRevenue: d.gamingRevenue + bill.gamingCharge,
                    foodRevenue: d.foodRevenue + bill.foodCharge,
                  }
                : d
            )
          : [
              ...prev.dailyMetrics,
              {
                date: todayLabel,
                gamingRevenue: bill.gamingCharge,
                foodRevenue: bill.foodCharge,
                expenses: 0,
                appBookingsRevenue: 0,
              },
            ];

        const effNow = clearedStation?.status === 'paused' && sess?.pausedAt ? sess.pausedAt : Date.now();
        const elapsedMin = sess ? Math.max(0, Math.round((effNow - sess.startedAt - sess.totalPausedMs) / 60000)) : 60;
        const durationMinutes = sess?.billingMode === 'prepaid' ? Math.max(elapsedMin, sess.prepaidMinutes) : elapsedMin;

        const { customers: updatedCustomers, updatedCustomer } = upsertCustomerForSessionEvent(prev.customers, {
          cafeId: record.cafeId,
          event: 'bill',
          sessionId: record.sessionId || record.id,
          stationCode: record.stationCode,
          name: record.customerName,
          phone: record.customerPhone,
          email: record.customerEmail,
          userId: record.customerUserId,
          gameName: sess?.gameName,
          durationMinutes,
          gamingCharge: record.gamingCharge,
          foodCharge: record.foodCharge,
          total: record.total,
          billId: record.id,
          paymentMode: record.paymentMode,
        });
        void persistCafeSubdoc(record.cafeId, 'customers', updatedCustomer);

        const linkedBookingId = bill.bookingId || sess?.bookingId;
        const nextBookings = linkedBookingId
          ? prev.bookings.map((b) => {
              if (b.id !== linkedBookingId) return b;
              const up = { ...b, status: 'completed' as const };
              void persistBookingAndHold(up);
              return up;
            })
          : prev.bookings;

        const updatedStationsRaw = stationIdToClear
          ? prev.stations.map((s) => (s.id === stationIdToClear ? { ...s, status: 'free' as const, session: undefined } : s))
          : prev.stations;
        const updatedStations = syncStationsWithBookings(updatedStationsRaw, nextBookings, getTodayISO());
        const clearedTarget = stationIdToClear ? updatedStations.find((s) => s.id === stationIdToClear) : undefined;
        if (clearedTarget) void persistCafeSubdoc(clearedTarget.cafeId, 'stations', clearedTarget);

        const cashCollected = bill.extrasDue !== undefined ? bill.extrasDue : bill.total;
        const updatedShifts = prev.shifts.map((sh) =>
          sh.status === 'open' && sh.cafeId === bill.cafeId && bill.paymentMode === 'Cash'
            ? { ...sh, expectedCash: sh.expectedCash + cashCollected }
            : sh
        );

        return {
          ...prev,
          bills: [record, ...prev.bills],
          bookings: nextBookings,
          slotHolds: linkedBookingId
            ? prev.slotHolds.map((h) => (h.id === linkedBookingId ? { ...h, status: 'completed' } : h))
            : prev.slotHolds,
          dailyMetrics: updatedDaily,
          customers: updatedCustomers,
          stations: updatedStations,
          shifts: updatedShifts,
        };
      });
      pushToast(`Bill ${record.id} generated (${bill.paymentMode})`, 'success');
      return record;
    },
    [db.stations, pushToast]
  );

  // --- Food POS & Seat Ordering ---
  const upsertMenuItem = useCallback(
    (item: Partial<MenuItem> & { name: string; category: MenuItem['category']; price: number; stock: number }) => {
      if (!activeCafe) return;
      setDb((prev) => {
        if (item.id) {
          return {
            ...prev,
            menuItems: prev.menuItems.map((m) => {
              if (m.id !== item.id) return m;
              const up = { ...m, ...item };
              void persistCafeSubdoc(activeCafe.id, 'menuItems', up);
              return up;
            }),
          };
        }
        const created: MenuItem = {
          id: `m-${Date.now()}`,
          cafeId: activeCafe.id,
          name: item.name,
          category: item.category,
          price: item.price,
          stock: item.stock,
          lowStockThreshold: item.lowStockThreshold ?? 5,
          soldCount: 0,
          isCombo: item.category === 'Combos',
          comboRevenue: 0,
        };
        void persistCafeSubdoc(activeCafe.id, 'menuItems', created);
        return { ...prev, menuItems: [created, ...prev.menuItems] };
      });
      pushToast('Menu item saved', 'success');
    },
    [activeCafe, pushToast]
  );

  const deleteMenuItem = useCallback(
    (id: string) => {
      if (activeCafe) void removeCafeSubdoc(activeCafe.id, 'menuItems', id);
      setDb((prev) => ({ ...prev, menuItems: prev.menuItems.filter((m) => m.id !== id) }));
      pushToast('Menu item removed', 'default');
    },
    [activeCafe, pushToast]
  );

  const createSeatOrder = useCallback(
    (stationId: string, items: StationFoodItem[], customerName: string) => {
      const total = items.reduce((s, i) => s + i.price * i.qty, 0);
      setDb((prev) => {
        const st = prev.stations.find((x) => x.id === stationId);
        if (!st) return prev;
        const order: FoodOrder = {
          id: `fo-${Date.now()}`,
          cafeId: st.cafeId,
          stationId,
          stationCode: st.code,
          customerName,
          items,
          total,
          status: 'preparing',
          createdAt: Date.now(),
        };
        void persistCafeSubdoc(st.cafeId, 'foodOrders', order);
        const updatedStations = prev.stations.map((s) => {
          if (s.id !== stationId || !s.session) return s;
          const merged = [...s.session.foodItems];
          items.forEach((ni) => {
            const ex = merged.find((x) => x.itemId === ni.itemId);
            if (ex) ex.qty += ni.qty;
            else merged.push({ ...ni });
          });
          return { ...s, session: { ...s.session, foodItems: merged } };
        });
        const updatedMenu = prev.menuItems.map((m) => {
          const hit = items.find((i) => i.itemId === m.id);
          return hit ? { ...m, stock: Math.max(0, m.stock - hit.qty), soldCount: m.soldCount + hit.qty } : m;
        });
        return {
          ...prev,
          foodOrders: [order, ...prev.foodOrders],
          stations: updatedStations,
          menuItems: updatedMenu,
          notifications: [
            {
              id: `no-${Date.now()}`,
              target: 'owner' as const,
              cafeId: st.cafeId,
              title: `Seat order from ${st.code}`,
              body: `${items.map((i) => `${i.qty}× ${i.name}`).join(', ')} (₹${total})`,
              kind: 'order' as const,
              read: false,
              createdAt: Date.now(),
            },
            ...prev.notifications,
          ].slice(0, 50),
        };
      });
      pushToast('Order sent to counter!', 'success');
    },
    [pushToast]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: FoodOrder['status']) => {
      setDb((prev) => ({
        ...prev,
        foodOrders: prev.foodOrders.map((o) => {
          if (o.id !== orderId) return o;
          const up = { ...o, status };
          void persistCafeSubdoc(up.cafeId, 'foodOrders', up);
          return up;
        }),
      }));
      pushToast(`Order marked ${status}`, 'success');
    },
    [pushToast]
  );

  const sendStationMessage = useCallback((stationId: string, sender: 'player' | 'counter', text: string) => {
    if (!text.trim()) return;
    setDb((prev) => {
      const st = prev.stations.find((x) => x.id === stationId);
      if (!st) return prev;
      const msg: StationMessage = {
        id: `msg-${Date.now()}`,
        cafeId: st.cafeId,
        stationId,
        stationCode: st.code,
        sender,
        text: text.trim(),
        createdAt: Date.now(),
      };
      void persistCafeSubdoc(st.cafeId, 'messages', msg);
      return {
        ...prev,
        messages: [...prev.messages, msg],
      };
    });
  }, []);

  const requestExtendFromPlayer = useCallback(
    (stationId: string, extraMinutes: number) => {
      setDb((prev) => {
        const st = prev.stations.find((x) => x.id === stationId);
        if (!st || !st.session) return prev;
        return {
          ...prev,
          stations: prev.stations.map((s) =>
            s.id === stationId && s.session ? { ...s, session: { ...s.session, extendRequestedMinutes: extraMinutes } } : s
          ),
          messages: [
            ...prev.messages,
            {
              id: `msg-${Date.now()}`,
              cafeId: st.cafeId,
              stationId,
              stationCode: st.code,
              sender: 'player',
              text: `Requesting to extend session by +${extraMinutes} mins`,
              createdAt: Date.now(),
            },
          ],
          notifications: [
            {
              id: `nex-${Date.now()}`,
              target: 'owner' as const,
              cafeId: st.cafeId,
              title: `Extend request on ${st.code}`,
              body: `${st.session.customerName} asked for +${extraMinutes} mins.`,
              kind: 'alert' as const,
              read: false,
              createdAt: Date.now(),
            },
            ...prev.notifications,
          ].slice(0, 50),
        };
      });
      pushToast(`Sent +${extraMinutes} min extension request to counter`, 'success');
    },
    [pushToast]
  );

  // --- Expenses ---
  const addExpense = useCallback(
    (payload: { category: ExpenseCategory; title: string; date: string; amount: number; notes?: string }) => {
      if (!activeCafe) return;
      const exp = { id: `exp-${Date.now()}`, cafeId: activeCafe.id, ...payload };
      void persistCafeSubdoc(activeCafe.id, 'expenses', exp);
      setDb((prev) => ({
        ...prev,
        expenses: [exp, ...prev.expenses],
      }));
      pushToast('Expense recorded', 'success');
    },
    [activeCafe, pushToast]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      if (activeCafe) void removeCafeSubdoc(activeCafe.id, 'expenses', id);
      setDb((prev) => ({ ...prev, expenses: prev.expenses.filter((e) => e.id !== id) }));
    },
    [activeCafe]
  );

  // --- Customers ---
  const topUpCustomerCredit = useCallback(
    (customerId: string, amount: number) => {
      setDb((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => {
          if (c.id !== customerId) return c;
          const up = { ...c, creditBalance: c.creditBalance + amount };
          void persistCafeSubdoc(up.cafeId, 'customers', up);
          return up;
        }),
      }));
      pushToast(`Added ₹${amount} cafe credit`, 'success');
    },
    [pushToast]
  );

  const addCustomer = useCallback(
    (name: string, phone: string, email?: string) => {
      if (!activeCafe) return;
      const today = getTodayISO();
      const cust: Customer = {
        id: `cust-${Date.now()}`,
        cafeId: activeCafe.id,
        name: name.trim(),
        phone: normalizePhone(phone),
        email: email?.trim().toLowerCase() || undefined,
        visits: 0,
        totalHoursPlayed: 0,
        gamingSpend: 0,
        foodSpend: 0,
        totalSpend: 0,
        favouriteGames: [],
        firstVisit: today,
        lastVisit: today,
        pastSessions: [],
        loyaltyPoints: 0,
        tier: 'Bronze',
        creditBalance: 0,
        isFollower: false,
        daysInactive: 0,
      };
      void persistCafeSubdoc(activeCafe.id, 'customers', cust);
      setDb((prev) => ({
        ...prev,
        customers: [cust, ...prev.customers],
      }));
      pushToast('Customer added', 'success');
    },
    [activeCafe, pushToast]
  );

  // --- Staff & Shifts ---
  const addStaffMember = useCallback(
    (m: Omit<StaffMember, 'id' | 'cafeId' | 'presentToday' | 'paidThisMonth' | 'roster'>) => {
      if (!activeCafe) return;
      const member: StaffMember = {
        ...m,
        id: `stf-${Date.now()}`,
        cafeId: activeCafe.id,
        presentToday: true,
        paidThisMonth: 0,
        roster: { Mon: '10A–7P', Tue: '10A–7P', Wed: '10A–7P', Thu: '10A–7P', Fri: '10A–7P', Sat: 'Off', Sun: '12P–9P' },
      };
      void persistCafeSubdoc(activeCafe.id, 'staff', member);
      setDb((prev) => ({
        ...prev,
        staff: [...prev.staff, member],
      }));
      pushToast('Staff member added', 'success');
    },
    [activeCafe, pushToast]
  );

  const toggleStaffAttendance = useCallback((staffId: string) => {
    setDb((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => {
        if (s.id !== staffId) return s;
        const up = { ...s, presentToday: !s.presentToday };
        void persistCafeSubdoc(up.cafeId, 'staff', up);
        return up;
      }),
    }));
  }, []);

  const updateStaffPay = useCallback(
    (staffId: string, amount: number) => {
      setDb((prev) => ({
        ...prev,
        staff: prev.staff.map((s) => {
          if (s.id !== staffId) return s;
          const up = { ...s, paidThisMonth: s.paidThisMonth + amount };
          void persistCafeSubdoc(up.cafeId, 'staff', up);
          return up;
        }),
      }));
      pushToast(`Recorded ₹${amount} pay disbursement`, 'success');
    },
    [pushToast]
  );

  const openCashShift = useCallback(
    (staffName: string, openingCash: number) => {
      if (!activeCafe) return;
      const shift = {
        id: `sh-${Date.now()}`,
        cafeId: activeCafe.id,
        staffName,
        openedAt: `${getTodayISO()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        openingCash,
        expectedCash: openingCash,
        status: 'open' as const,
      };
      void persistCafeSubdoc(activeCafe.id, 'shifts', shift);
      setDb((prev) => ({
        ...prev,
        shifts: [shift, ...prev.shifts],
      }));
      pushToast('Cash shift opened', 'success');
    },
    [activeCafe, pushToast]
  );

  const closeCashShift = useCallback(
    (shiftId: string, countedCash: number) => {
      setDb((prev) => ({
        ...prev,
        shifts: prev.shifts.map((sh) => {
          if (sh.id !== shiftId) return sh;
          const mismatch = countedCash - sh.expectedCash;
          const up = {
            ...sh,
            countedCash,
            mismatch,
            closedAt: `${getTodayISO()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            status: 'closed' as const,
          };
          void persistCafeSubdoc(up.cafeId, 'shifts', up);
          return up;
        }),
      }));
      pushToast('Cash shift closed', 'success');
    },
    [pushToast]
  );

  // --- Growth Tools ---
  const createOffer = useCallback(
    (offer: Omit<Offer, 'id' | 'cafeId' | 'redemptions' | 'extraRevenue' | 'createdAt'>) => {
      if (!activeCafe) return;
      const nowTs = Date.now();
      const newOffer: Offer = { ...offer, id: `off-${nowTs}`, cafeId: activeCafe.id, redemptions: 0, extraRevenue: 0, createdAt: nowTs };
      void persistCafeSubdoc(activeCafe.id, 'offers', newOffer);

      const followerIds = Array.from(
        new Set([
          ...db.followers.filter((f) => f.cafeId === activeCafe.id).map((f) => f.userId),
          ...db.followerRefs.filter((r) => r.cafeId === activeCafe.id).map((r) => r.userId),
        ])
      );
      const targetedNotifs: AppNotification[] = followerIds.map((uid) => ({
        id: `noff-${nowTs}-${uid.slice(0, 6)}`,
        target: 'player',
        userId: uid,
        cafeId: activeCafe.id,
        cafeOwnerId: activeCafe.ownerId,
        title: `${activeCafe.name} · New offer: ${offer.title}`,
        body: `${offer.description} Use code ${offer.code}`,
        kind: 'offer',
        read: false,
        createdAt: nowTs,
      }));
      targetedNotifs.forEach((n) => void persistNotification(n));

      setDb((prev) => ({
        ...prev,
        offers: [newOffer, ...prev.offers],
        notifications: [...targetedNotifs, ...prev.notifications].slice(0, 80),
      }));
      sendBrowserNotification(`HAVOC · New offer: ${offer.title}`, offer.description);
      pushToast(
        followerIds.length > 0
          ? `Offer published & ${followerIds.length} follower${followerIds.length === 1 ? '' : 's'} notified!`
          : 'Offer published!',
        'success'
      );
    },
    [activeCafe, db.followerRefs, db.followers, pushToast]
  );

  const toggleOffer = useCallback((offerId: string) => {
    setDb((prev) => ({
      ...prev,
      offers: prev.offers.map((o) => {
        if (o.id !== offerId) return o;
        const up = { ...o, active: !o.active };
        void persistCafeSubdoc(up.cafeId, 'offers', up);
        return up;
      }),
    }));
  }, []);

  const createAnnouncement = useCallback(
    (ann: Omit<Announcement, 'id' | 'cafeId' | 'views' | 'bookingsAttributed' | 'createdAt'>) => {
      if (!activeCafe) return;
      const nowTs = Date.now();
      const newAnn: Announcement = { ...ann, id: `ann-${nowTs}`, cafeId: activeCafe.id, views: 0, bookingsAttributed: 0, createdAt: nowTs };
      void persistCafeSubdoc(activeCafe.id, 'announcements', newAnn);

      const followerIds = Array.from(
        new Set([
          ...db.followers.filter((f) => f.cafeId === activeCafe.id).map((f) => f.userId),
          ...db.followerRefs.filter((r) => r.cafeId === activeCafe.id).map((r) => r.userId),
        ])
      );
      const targetedNotifs: AppNotification[] = followerIds.map((uid) => ({
        id: `nann-${nowTs}-${uid.slice(0, 6)}`,
        target: 'player',
        userId: uid,
        cafeId: activeCafe.id,
        cafeOwnerId: activeCafe.ownerId,
        title: `${activeCafe.name} · ${ann.title}`,
        body: ann.body,
        kind: 'announcement',
        read: false,
        createdAt: nowTs,
      }));
      targetedNotifs.forEach((n) => void persistNotification(n));

      setDb((prev) => ({
        ...prev,
        announcements: [newAnn, ...prev.announcements],
        notifications: [...targetedNotifs, ...prev.notifications].slice(0, 80),
      }));
      sendBrowserNotification(`HAVOC · ${ann.title}`, ann.body);
      pushToast(
        followerIds.length > 0
          ? `Announcement sent to ${followerIds.length} follower${followerIds.length === 1 ? '' : 's'}`
          : 'Announcement published',
        'success'
      );
    },
    [activeCafe, db.followerRefs, db.followers, pushToast]
  );

  const addWaitlistEntry = useCallback(
    (entry: Omit<WaitlistEntry, 'id' | 'cafeId' | 'status' | 'createdAt'>) => {
      if (!activeCafe) return;
      const wl: WaitlistEntry = { ...entry, id: `wl-${Date.now()}`, cafeId: activeCafe.id, status: 'waiting', createdAt: Date.now() };
      void persistCafeSubdoc(activeCafe.id, 'waitlist', wl);
      setDb((prev) => ({
        ...prev,
        waitlist: [wl, ...prev.waitlist],
      }));
      pushToast('Added to waitlist', 'success');
    },
    [activeCafe, pushToast]
  );

  const updateWaitlistStatus = useCallback(
    (id: string, status: WaitlistEntry['status']) => {
      setDb((prev) => ({
        ...prev,
        waitlist: prev.waitlist.map((w) => {
          if (w.id !== id) return w;
          const up = { ...w, status };
          void persistCafeSubdoc(up.cafeId, 'waitlist', up);
          return up;
        }),
      }));
      pushToast(status === 'converted' ? 'Waitlist customer saved & seated!' : 'Waitlist updated', 'success');
    },
    [pushToast]
  );

  const replyToReview = useCallback(
    (reviewId: string, reply: string) => {
      setDb((prev) => ({
        ...prev,
        reviews: prev.reviews.map((r) => {
          if (r.id !== reviewId) return r;
          const up = { ...r, ownerReply: reply, updatedAt: Date.now() };
          void persistReview(up);
          return up;
        }),
      }));
      pushToast('Reply posted to review', 'success');
    },
    [pushToast]
  );

  const logCampaign = useCallback(
    (log: Omit<CampaignLog, 'id' | 'cafeId' | 'createdAt'>) => {
      if (!activeCafe) return;
      const rec: CampaignLog = { ...log, id: `cmp-${Date.now()}`, cafeId: activeCafe.id, createdAt: Date.now() };
      void persistCafeSubdoc(activeCafe.id, 'campaignLogs', rec);
      setDb((prev) => ({
        ...prev,
        campaignLogs: [rec, ...prev.campaignLogs],
      }));
      pushToast(`WhatsApp campaign queued for ${log.recipientsCount} contacts`, 'success');
    },
    [activeCafe, pushToast]
  );

  // --- Public Player actions ---
  const getCafeFollowerCount = useCallback(
    (cafeId: string): number => {
      const uniqueIds = new Set<string>();
      db.followerRefs.forEach((r) => {
        if (r.cafeId === cafeId) uniqueIds.add(r.userId);
      });
      db.followers.forEach((f) => {
        if (f.cafeId === cafeId) uniqueIds.add(f.userId);
      });
      return uniqueIds.size;
    },
    [db.followerRefs, db.followers]
  );

  const toggleFollowCafe = useCallback(
    (cafeId: string) => {
      if (!user) {
        openAuthModal('player');
        pushToast('Continue with Google to follow cafes.', 'warning');
        return;
      }
      const cafe = db.cafes.find((c) => c.id === cafeId);
      const docId = `${cafeId}_${user.id}`;
      const createdAt = Date.now();
      setDb((prev) => {
        const isFollowing =
          prev.followedCafeIds.includes(cafeId) ||
          prev.followers.some((f) => f.cafeId === cafeId && f.userId === user.id);

        let nextFollowers: FollowRecord[];
        let nextFollowerRefs: PublicFollowerRef[];
        let nextFollowedCafeIds: string[];

        if (isFollowing) {
          void removeFollow(cafeId, user.id);
          nextFollowedCafeIds = prev.followedCafeIds.filter((id) => id !== cafeId);
          nextFollowers = prev.followers.filter((f) => !(f.cafeId === cafeId && f.userId === user.id));
          nextFollowerRefs = prev.followerRefs.filter((r) => !(r.cafeId === cafeId && r.userId === user.id));
        } else {
          void persistFollow(cafeId, user.id, cafe?.ownerId || '', user.name, createdAt);
          nextFollowedCafeIds = Array.from(new Set([...prev.followedCafeIds, cafeId]));
          const newFollow: FollowRecord = {
            id: docId,
            cafeId,
            userId: user.id,
            playerName: user.name || 'Player',
            cafeOwnerId: cafe?.ownerId || '',
            createdAt,
          };
          const newRef: PublicFollowerRef = {
            id: user.id,
            cafeId,
            userId: user.id,
            createdAt,
          };
          nextFollowers = [...prev.followers.filter((f) => f.id !== docId), newFollow];
          nextFollowerRefs = [
            ...prev.followerRefs.filter((r) => !(r.cafeId === cafeId && r.userId === user.id)),
            newRef,
          ];
        }

        const uniqueFollowerIds = new Set<string>([
          ...nextFollowerRefs.filter((r) => r.cafeId === cafeId).map((r) => r.userId),
          ...nextFollowers.filter((f) => f.cafeId === cafeId).map((f) => f.userId),
        ]);
        const cafes = prev.cafes.map((c) =>
          c.id === cafeId ? { ...c, followersCount: uniqueFollowerIds.size } : c
        );
        return {
          ...prev,
          followedCafeIds: nextFollowedCafeIds,
          followers: nextFollowers,
          followerRefs: nextFollowerRefs,
          cafes,
        };
      });
    },
    [db.cafes, openAuthModal, pushToast, user]
  );

  const submitReview = useCallback(
    (payload: { cafeId: string; bookingId: string; rating: number; comment: string; existingReviewId?: string }) => {
      if (!user) {
        openAuthModal('player');
        return;
      }
      setDb((prev) => {
        let reviews: Review[];
        let targetRev: Review;
        if (payload.existingReviewId) {
          reviews = prev.reviews.map((r) => {
            if (r.id !== payload.existingReviewId) return r;
            targetRev = { ...r, rating: payload.rating, comment: payload.comment, updatedAt: Date.now() };
            void persistReview(targetRev);
            return targetRev;
          });
        } else {
          targetRev = {
            id: `rev-${Date.now()}`,
            cafeId: payload.cafeId,
            userId: user.id,
            playerName: user.name,
            bookingId: payload.bookingId,
            rating: payload.rating,
            comment: payload.comment,
            createdAt: Date.now(),
          };
          void persistReview(targetRev);
          reviews = [targetRev, ...prev.reviews];
        }
        const cafeRevs = reviews.filter((r) => r.cafeId === payload.cafeId);
        const avg = cafeRevs.length ? Number((cafeRevs.reduce((s, r) => s + r.rating, 0) / cafeRevs.length).toFixed(1)) : 0;
        const cafes = prev.cafes.map((c) =>
          c.id === payload.cafeId ? { ...c, rating: avg, reviewCount: cafeRevs.length } : c
        );
        return { ...prev, reviews, cafes };
      });
      pushToast(payload.existingReviewId ? 'Review updated' : 'Verified review published!', 'success');
    },
    [openAuthModal, pushToast, user]
  );

  return (
    <AppContext.Provider
      value={{
        db,
        now,
        lang,
        setLang,
        area,
        setArea,
        entryChoice,
        selectEntryChoice,
        user,
        authReady,
        authLoading,
        authError,
        authErrorCode,
        clearAuthError,
        pendingRoleSelection,
        signInWithGoogle,
        signInWithGoogleRedirect,
        confirmUserRole,
        logout,
        deleteAccount,
        saveUserPhone,
        soundMuted,
        setSoundMuted,
        isOnline,
        syncStatus,
        pendingSyncCount,
        pendingBookingAlert,
        dismissBookingAlert,
        soundAlertsEnabled,
        pushAlertsEnabled,
        pushStatus,
        vapidConfigured: isVapidConfigured(),
        enablePushNotifications,
        toggleSoundAlerts,
        togglePushAlerts,
        sendTestNotification,
        lastPaidSession,
        clearLastPaidSession,
        rateHavocApp,
        canSendReviewReminder,
        markReviewReminderSent,
        toasts,
        pushToast,
        activeCafe,
        publishedCafes,
        authModalOpen,
        authDefaultRole,
        openAuthModal,
        closeAuthModal,
        markAllNotificationsRead,
        addNotification,
        saveOwnerCafeBasics,
        saveOnboardingProgress,
        publishCafe,
        updateCafeSetup,
        addStation,
        addStationsBulk,
        updateStation,
        getStationBlockingBookings,
        deleteStation,
        addRateSlot,
        updateRateSlot,
        deleteRateSlot,
        addGame,
        updateGame,
        deleteGame,
        startStation,
        incrementStationFrame,
        pauseStation,
        resumeStation,
        stopStation,
        extendStation,
        moveStation,
        fastForwardStation,
        toggleStationMaintenance,
        addFoodToStation,
        createBooking,
        attachPaymentScreenshot,
        updateBookingStatus,
        startSessionFromBooking,
        reassignBookingStation,
        createBill,
        upsertMenuItem,
        deleteMenuItem,
        createSeatOrder,
        updateOrderStatus,
        sendStationMessage,
        requestExtendFromPlayer,
        addExpense,
        deleteExpense,
        topUpCustomerCredit,
        addCustomer,
        addStaffMember,
        toggleStaffAttendance,
        updateStaffPay,
        openCashShift,
        closeCashShift,
        createOffer,
        toggleOffer,
        createAnnouncement,
        addWaitlistEntry,
        updateWaitlistStatus,
        replyToReview,
        logCampaign,
        getCafeFollowerCount,
        toggleFollowCafe,
        submitReview,
        activePlayerStationId,
        setActivePlayerStationId,
        playerLocation,
        locationLoading,
        locationError,
        detectPlayerLiveLocation,
        setManualPlayerLocation,
        clearPlayerLocation,
        getCafeDistanceKm,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
