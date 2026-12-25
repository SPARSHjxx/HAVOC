/**
 * HAVOC Domain Types
 * Backed by Firebase Authentication (Google) & Cloud Firestore.
 */

export type Language = 'en' | 'hi';
export type UserRole = 'owner' | 'staff' | 'player';
export type AppArea = 'landing' | 'players' | 'owners' | 'owner' | 'public';

export type StationType = 'PC' | 'PS5' | 'Xbox' | 'Snooker' | 'Pool' | 'Other';
export type GamePlatform = 'PC' | 'PS5' | 'Xbox';
export type StationStatus = 'free' | 'running' | 'paused' | 'booked' | 'maintenance';
export type BillingMode = 'prepaid' | 'open';
export type BillingUnit = 'hourly' | 'per_minute';
export type ChargeUnit = 'per_hour' | 'per_minute' | 'per_frame';
export type PaymentMode = 'Cash' | 'UPI' | 'Card' | 'Unpaid';

export type BookingSource = 'online' | 'manual' | 'offer' | 'follower' | 'blocked';
export type BookingStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'rejected'
  | 'arrived'
  | 'completed'
  | 'no_show'
  | 'cancelled'
  | 'refunded';

export interface AuthUser {
  id: string;                 // Firebase Google Auth UID
  name: string;
  email: string;
  photoURL?: string;
  phone: string;              // Optional until first booking; saved for cafe contact / WhatsApp
  role: UserRole;
  roleConfirmed?: boolean;    // True once user confirms role on first Google sign-in
  consentAcceptedAt?: number; // Consent line accepted at first sign-in
  cafeId?: string;
  favouriteGames?: string[];
  totalHoursPlayed?: number;
  fcmTokens?: string[];         // FCM Web Push tokens registered for this owner's devices
  soundAlertsEnabled?: boolean; // Repeating booking alert sound preference
  pushAlertsEnabled?: boolean;  // Web Push notification preference
}

export interface RateSlot {
  id: string;
  stationType: StationType;
  customTypeName?: string;    // Used when stationType === 'Other' (e.g. "VR", "Racing simulator")
  label: string;
  days: number[];             // 0 = Sun ... 6 = Sat
  startHour: number;
  endHour: number;
  chargeUnit?: ChargeUnit;    // Default 'per_hour'
  hourlyRate: number;         // INR per hour (or per minute rate when chargeUnit === 'per_minute', or frame price when 'per_frame')
  framePrice?: number;        // Explicit INR per frame/game when chargeUnit === 'per_frame'
}

export interface GameItem {
  id: string;
  name: string;
  platform: GamePlatform;
  coverImage?: string;
}

export interface StationSpec {
  type: StationType;
  customTypeName?: string;
  specs: string;
}

export interface Cafe {
  id: string;
  slug: string;
  ownerId: string;
  name: string;
  tagline: string;
  logoText: string;
  logoImage?: string;
  accentColor: string;
  photos: string[];
  address: string;
  area: string;
  city: string;
  mapLink: string;
  lat?: number;
  lng?: number;
  locationLabel?: string;
  distanceKm: number;
  phone: string;
  workingHours: string;
  isOpenNow: boolean;
  upiId: string;
  paymentQrImage?: string;
  cancellationPolicy: string;
  specsByType: StationSpec[];
  slotRates: RateSlot[];
  games: GameItem[];
  isPublished: boolean;
  followersCount: number;
  followerHistory: { month: string; count: number }[];
  rating: number;
  reviewCount: number;
  extraAppRevenue: number;
  extraOfferRevenue: number;
  extraFollowerRevenue: number;
  extraComboRevenue: number;
  googleReviewLink?: string;    // Optional Google Maps review link for post-session reminders
  onboardingStep?: number;      // 1..6 saved setup wizard progress
  onboardingDeferred?: boolean; // True when owner clicked "Save and continue later"
  reviewLinksSentCount?: number;// Total WhatsApp Google review links sent by owner
  updatedAt?: number;
}

export interface StationFoodItem {
  itemId: string;
  name: string;
  qty: number;
  price: number;
}

export interface ActiveSession {
  id: string;
  customerId?: string;
  customerUserId?: string;    // Google UID if player signed in with Google
  customerEmail?: string;     // Google email if available
  customerName: string;
  customerPhone?: string;
  bookingId?: string;
  gameName?: string;
  paidInFull?: number;        // Full booking amount already paid online via UPI
  prepaidMinutesBooked?: number; // Duration minutes already covered by paidInFull
  prepaidFoodTotal?: number;  // Food pre-order value already covered by paidInFull
  chargeUnit?: ChargeUnit;
  framePrice?: number;
  framesPlayed?: number;
  playersCount?: number;
  billingMode: BillingMode;
  billingUnit: BillingUnit;
  hourlyRate: number;
  startedAt: number;
  pausedAt?: number;
  totalPausedMs: number;
  prepaidMinutes: number;
  plannedEndAt?: number;        // Explicit epoch ms target end time for offline-safe timers
  updatedAt?: number;
  foodItems: StationFoodItem[];
  alert10Fired?: boolean;
  alert5Fired?: boolean;
  alertOverFired?: boolean;
  extendRequestedMinutes?: number;
}

export interface Station {
  id: string;
  cafeId: string;
  code: string;
  label: string;
  type: StationType;
  customTypeName?: string;    // Used when type === 'Other'
  playersPerTable?: number;   // Max players per table for Snooker / Pool
  notes?: string;             // Optional hardware specs / notes (GPU, console model, cloth type, etc.)
  status: StationStatus;
  hourlyRate: number;
  specs: string;
  session?: ActiveSession;
  nextBookingText?: string;
  updatedAt?: number;
}

export interface Booking {
  id: string;
  cafeId: string;
  cafeOwnerId?: string;       // Owner Google UID for secure Firestore list queries
  userId?: string;            // Player Google UID
  customerEmail?: string;     // Player Google email
  customerName: string;
  customerPhone: string;
  stationType: StationType;
  customStationType?: string; // Used when stationType === 'Other'
  stationIds: string[];
  seats: number;              // Seats (or tables for Snooker/Pool)
  playersCount?: number;      // Optional player count for Snooker/Pool tables
  date: string;               // YYYY-MM-DD
  startHour: number;
  durationHours: number;
  chargeUnit?: ChargeUnit;
  framePrice?: number;
  totalAmount: number;        // Full amount to pay at booking (rate x duration x seats/tables + food pre-order)
  paidFullAmount?: number;    // Full amount paid upfront
  paymentMode: PaymentMode;
  paymentScreenshot?: string;
  paymentSubmittedAt?: number;
  holdExpiresAt?: number;
  gameName?: string;
  status: BookingStatus;
  source: BookingSource;
  preOrderItems: StationFoodItem[];
  notes?: string;
  createdAt: number;
  updatedAt?: number;
  refundedAt?: number;
  offerCode?: string;
}

export interface CustomerSessionRecord {
  sessionId: string;
  date: string;               // YYYY-MM-DD
  stationCode: string;
  durationMinutes: number;
  gameName?: string;
  gamingCharge: number;
  foodCharge: number;
  total: number;
  billId?: string;
  paymentMode?: PaymentMode;
  status: 'active' | 'ended' | 'billed';
}

export interface Customer {
  id: string;
  cafeId: string;
  userId?: string;            // Google UID when available
  email?: string;             // Google email when available
  name: string;
  phone: string;              // Optional for walk-ins (empty string if omitted)
  visits: number;
  totalHoursPlayed: number;   // Cumulative hours played across sessions
  gamingSpend: number;        // Cumulative gaming spend (INR)
  foodSpend: number;          // Cumulative food spend (INR)
  totalSpend: number;         // gamingSpend + foodSpend
  favouriteGames: string[];   // Deduplicated games played
  firstVisit: string;         // YYYY-MM-DD
  lastVisit: string;          // YYYY-MM-DD
  pastSessions: CustomerSessionRecord[];
  loyaltyPoints: number;
  tier: 'Bronze' | 'Silver' | 'Gold' | 'Platinum';
  creditBalance: number;
  isFollower: boolean;
  daysInactive: number;
  lastReviewReminderAt?: number; // Timestamp of last WhatsApp Google review link sent (7-day cap)
  updatedAt?: number;
}

export type ExpenseCategory =
  | 'rent'
  | 'electricity'
  | 'internet'
  | 'salaries'
  | 'maintenance'
  | 'other';

export interface Expense {
  id: string;
  cafeId: string;
  category: ExpenseCategory;
  title: string;
  date: string;
  amount: number;
  notes?: string;
}

export interface StaffMember {
  id: string;
  cafeId: string;
  name: string;
  phone: string;
  role: 'Manager' | 'Counter Staff' | 'Technician';
  monthlySalary: number;
  presentToday: boolean;
  roster: Record<string, string>;
  paidThisMonth: number;
}

export interface CashShift {
  id: string;
  cafeId: string;
  staffName: string;
  openedAt: string;
  closedAt?: string;
  openingCash: number;
  expectedCash: number;
  countedCash?: number;
  mismatch?: number;
  status: 'open' | 'closed';
}

export interface MenuItem {
  id: string;
  cafeId: string;
  name: string;
  category: 'Drinks' | 'Snacks' | 'Meals' | 'Combos';
  price: number;
  stock: number;
  lowStockThreshold: number;
  soldCount: number;
  isCombo?: boolean;
  comboRevenue?: number;
}

export interface FoodOrder {
  id: string;
  cafeId: string;
  stationId: string;
  stationCode: string;
  customerName: string;
  items: StationFoodItem[];
  total: number;
  status: 'preparing' | 'delivered';
  createdAt: number;
}

export interface StationMessage {
  id: string;
  cafeId: string;
  stationId: string;
  stationCode: string;
  sender: 'player' | 'counter';
  text: string;
  createdAt: number;
}

export interface Offer {
  id: string;
  cafeId: string;
  title: string;
  code: string;
  description: string;
  daysLabel: string;
  timeWindow: string;
  discountPerHour: number;
  stationTypes: StationType[];
  active: boolean;
  redemptions: number;
  extraRevenue: number;
  createdAt: number;
}

export interface Announcement {
  id: string;
  cafeId: string;
  title: string;
  body: string;
  category: 'New Game' | 'Setup Upgrade' | 'Weekend Offer' | 'Event';
  views: number;
  bookingsAttributed: number;
  createdAt: number;
}

export interface Review {
  id: string;
  cafeId: string;
  userId: string;
  playerName: string;
  bookingId: string;
  rating: number;
  comment: string;
  ownerReply?: string;
  createdAt: number;
  updatedAt?: number;
}

export interface WaitlistEntry {
  id: string;
  cafeId: string;
  customerName: string;
  customerPhone: string;
  stationType: StationType;
  partySize: number;
  status: 'waiting' | 'converted' | 'left';
  createdAt: number;
}

export interface BillRecord {
  id: string;
  cafeId: string;
  stationCode: string;
  sessionId?: string;
  bookingId?: string;
  customerId?: string;
  customerUserId?: string;
  customerEmail?: string;
  customerName: string;
  customerPhone?: string;
  gamingCharge: number;
  foodCharge: number;
  foodItems: StationFoodItem[];
  discount: number;
  subtotal: number;
  paidInFull?: number;
  extrasDue?: number;
  total: number;
  paymentMode: PaymentMode;
  createdAt: number;
  updatedAt?: number;
  reviewReminderSentAt?: number;
}

export interface LastCompletedSessionSummary {
  billId: string;
  cafeId: string;
  cafeName: string;
  cafeGoogleReviewLink?: string;
  stationCode: string;
  customerName: string;
  customerPhone?: string;
  total: number;
  endedAt: number;
  havocRating?: number;
  havocFeedback?: string;
}

export interface PushEvent {
  id: string;
  cafeOwnerId: string;
  cafeId: string;
  type: 'booking_created' | 'screenshot_uploaded' | 'booking_cancelled';
  bookingId: string;
  title: string;
  body: string;
  createdAt: number;
}

export interface HavocAppRating {
  id: string;
  userId?: string;
  cafeId: string;
  cafeName: string;
  billId: string;
  rating: number;
  feedback?: string;
  createdAt: number;
}

export interface FollowRecord {
  id: string;                 // Deterministic: `${cafeId}_${userId}`
  cafeId: string;
  userId: string;
  playerName: string;
  cafeOwnerId: string;
  createdAt: number;
}

export interface PublicFollowerRef {
  id: string;                 // Deterministic: userId inside /cafes/{cafeId}/followerRefs/{userId}
  cafeId: string;
  userId: string;
  createdAt: number;
}

export interface AppNotification {
  id: string;
  target: 'owner' | 'staff' | 'player' | 'all';
  userId?: string;
  cafeId?: string;
  cafeOwnerId?: string;
  title: string;
  body: string;
  kind: 'alert' | 'booking' | 'offer' | 'announcement' | 'order' | 'info';
  read: boolean;
  createdAt: number;
}

export interface DailyMetric {
  date: string;
  gamingRevenue: number;
  foodRevenue: number;
  expenses: number;
  appBookingsRevenue: number;
}

export interface CampaignLog {
  id: string;
  cafeId: string;
  template: string;
  audience: string;
  recipientsCount: number;
  message: string;
  createdAt: number;
}

export interface SlotHold {
  id: string;
  cafeId: string;
  stationIds: string[];
  stationType: StationType;
  seats: number;
  date: string;
  startHour: number;
  durationHours: number;
  status: BookingStatus;
  holdExpiresAt?: number;
}

export interface PlayerLocation {
  lat: number;
  lng: number;
  label?: string;
  city?: string;
  source: 'gps' | 'manual';
  updatedAt: number;
}

export interface AppDatabase {
  cafes: Cafe[];
  stations: Station[];
  bookings: Booking[];
  slotHolds: SlotHold[];
  customers: Customer[];
  expenses: Expense[];
  staff: StaffMember[];
  shifts: CashShift[];
  menuItems: MenuItem[];
  foodOrders: FoodOrder[];
  messages: StationMessage[];
  offers: Offer[];
  announcements: Announcement[];
  reviews: Review[];
  waitlist: WaitlistEntry[];
  bills: BillRecord[];
  notifications: AppNotification[];
  dailyMetrics: DailyMetric[];
  campaignLogs: CampaignLog[];
  followers: FollowRecord[];
  followerRefs: PublicFollowerRef[];
  followedCafeIds: string[];
  activeCafeId: string;
}
