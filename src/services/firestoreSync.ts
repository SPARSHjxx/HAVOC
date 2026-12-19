/**
 * HAVOC Firestore Sync Service
 * Handles all reads, writes, batch deletes, and real-time helpers backed by Cloud Firestore.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  Announcement,
  AppDatabase,
  AppNotification,
  AuthUser,
  BillRecord,
  Booking,
  Cafe,
  CampaignLog,
  CashShift,
  Customer,
  Expense,
  FollowRecord,
  FoodOrder,
  MenuItem,
  Offer,
  PublicFollowerRef,
  Review,
  SlotHold,
  StaffMember,
  Station,
  StationMessage,
  WaitlistEntry,
} from '../types';

/** Recursively strip undefined keys so Firestore never rejects writes. */
export function cleanForFirestore<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input
      .filter((item) => item !== undefined)
      .map((item) => cleanForFirestore(item)) as unknown as T;
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = cleanForFirestore(val);
      }
    }
    return out as T;
  }
  return input;
}

// --- Users ---
export async function fetchUserProfile(uid: string): Promise<AuthUser | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as AuthUser) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(user: AuthUser): Promise<void> {
  const path = `users/${user.id}`;
  try {
    await setDoc(doc(db, 'users', user.id), cleanForFirestore(user), { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserAccountData(user: AuthUser): Promise<void> {
  const uid = user.id;
  try {
    // Delete player's follows and public followerRefs
    const folQ = query(collection(db, 'followers'), where('userId', '==', uid), limit(100));
    const folSnap = await getDocs(folQ);
    const batch = writeBatch(db);
    folSnap.forEach((d) => {
      const cafeId = String(d.data().cafeId || '');
      if (cafeId) batch.delete(doc(db, 'cafes', cafeId, 'followerRefs', uid));
      batch.delete(d.ref);
    });

    // Delete player's reviews
    const revQ = query(collection(db, 'reviews'), where('userId', '==', uid), limit(100));
    const revSnap = await getDocs(revQ);
    revSnap.forEach((d) => batch.delete(d.ref));

    // Delete player's notifications
    const notifQ = query(collection(db, 'notifications'), where('userId', '==', uid), limit(100));
    const notifSnap = await getDocs(notifQ);
    notifSnap.forEach((d) => batch.delete(d.ref));

    // Delete user profile
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

// --- Public Data Load (Published Cafes, Stations, Menu, Offers, Announcements, Reviews, SlotHolds, FollowerRefs) ---
export async function loadPublicCatalogFromFirestore(): Promise<Partial<AppDatabase>> {
  try {
    const cafesQ = query(collection(db, 'cafes'), where('isPublished', '==', true), limit(50));
    const cafesSnap = await getDocs(cafesQ);
    const cafes = cafesSnap.docs.map((d) => d.data() as Cafe);

    const reviewsQ = query(collection(db, 'reviews'), limit(150));
    const reviewsSnap = await getDocs(reviewsQ);
    const reviews = reviewsSnap.docs.map((d) => d.data() as Review);

    const stations: Station[] = [];
    const menuItems: MenuItem[] = [];
    const offers: Offer[] = [];
    const announcements: Announcement[] = [];
    const slotHolds: SlotHold[] = [];
    const followerRefs: PublicFollowerRef[] = [];

    await Promise.all(
      cafes.map(async (cafe) => {
        try {
          const [stSnap, mnSnap, ofSnap, anSnap, shSnap, frSnap] = await Promise.all([
            getDocs(query(collection(db, 'cafes', cafe.id, 'stations'), limit(100))),
            getDocs(query(collection(db, 'cafes', cafe.id, 'menuItems'), limit(100))),
            getDocs(query(collection(db, 'cafes', cafe.id, 'offers'), limit(50))),
            getDocs(query(collection(db, 'cafes', cafe.id, 'announcements'), limit(50))),
            getDocs(query(collection(db, 'cafes', cafe.id, 'slotHolds'), limit(200))),
            getDocs(query(collection(db, 'cafes', cafe.id, 'followerRefs'), limit(500))),
          ]);
          stSnap.forEach((d) => stations.push(d.data() as Station));
          mnSnap.forEach((d) => menuItems.push(d.data() as MenuItem));
          ofSnap.forEach((d) => offers.push(d.data() as Offer));
          anSnap.forEach((d) => announcements.push(d.data() as Announcement));
          shSnap.forEach((d) => slotHolds.push(d.data() as SlotHold));
          frSnap.forEach((d) => followerRefs.push(d.data() as PublicFollowerRef));
        } catch (innerErr) {
          console.warn(`Could not load public catalog subcollections for cafe ${cafe.id}:`, innerErr);
        }
      })
    );

    return { cafes, stations, menuItems, offers, announcements, reviews, slotHolds, followerRefs };
  } catch (error) {
    console.warn('Could not load public catalog from Firestore:', error);
    return {};
  }
}

// --- Owner Cafe Full Load ---
export async function loadOwnerDataFromFirestore(ownerUid: string): Promise<Partial<AppDatabase>> {
  try {
    const cafesQ = query(collection(db, 'cafes'), where('ownerId', '==', ownerUid), limit(10));
    const cafesSnap = await getDocs(cafesQ);
    const cafes = cafesSnap.docs.map((d) => d.data() as Cafe);
    if (cafes.length === 0) return { cafes: [] };

    const [bookingsSnap, notifsSnap, folSnap] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), where('cafeOwnerId', '==', ownerUid), limit(250))),
      getDocs(query(collection(db, 'notifications'), where('cafeOwnerId', '==', ownerUid), limit(100))),
      getDocs(query(collection(db, 'followers'), where('cafeOwnerId', '==', ownerUid), limit(500))),
    ]);
    const bookings = bookingsSnap.docs.map((d) => d.data() as Booking);
    const notifications = notifsSnap.docs.map((d) => d.data() as AppNotification);
    const followers = folSnap.docs.map((d) => d.data() as FollowRecord);

    const stations: Station[] = [];
    const customers: Customer[] = [];
    const expenses: Expense[] = [];
    const staff: StaffMember[] = [];
    const shifts: CashShift[] = [];
    const menuItems: MenuItem[] = [];
    const foodOrders: FoodOrder[] = [];
    const messages: StationMessage[] = [];
    const offers: Offer[] = [];
    const announcements: Announcement[] = [];
    const waitlist: WaitlistEntry[] = [];
    const bills: BillRecord[] = [];
    const campaignLogs: CampaignLog[] = [];
    const slotHolds: SlotHold[] = [];
    const followerRefs: PublicFollowerRef[] = [];

    await Promise.all(
      cafes.map(async (cafe) => {
        const cid = cafe.id;
        const [
          stSnap,
          cuSnap,
          exSnap,
          sfSnap,
          shSnap,
          mnSnap,
          foSnap,
          msSnap,
          ofSnap,
          anSnap,
          wlSnap,
          blSnap,
          clSnap,
          hdSnap,
          frSnap,
        ] = await Promise.all([
          getDocs(query(collection(db, 'cafes', cid, 'stations'), limit(150))),
          getDocs(query(collection(db, 'cafes', cid, 'customers'), limit(300))),
          getDocs(query(collection(db, 'cafes', cid, 'expenses'), limit(200))),
          getDocs(query(collection(db, 'cafes', cid, 'staff'), limit(100))),
          getDocs(query(collection(db, 'cafes', cid, 'shifts'), limit(100))),
          getDocs(query(collection(db, 'cafes', cid, 'menuItems'), limit(150))),
          getDocs(query(collection(db, 'cafes', cid, 'foodOrders'), limit(150))),
          getDocs(query(collection(db, 'cafes', cid, 'messages'), limit(200))),
          getDocs(query(collection(db, 'cafes', cid, 'offers'), limit(100))),
          getDocs(query(collection(db, 'cafes', cid, 'announcements'), limit(100))),
          getDocs(query(collection(db, 'cafes', cid, 'waitlist'), limit(100))),
          getDocs(query(collection(db, 'cafes', cid, 'bills'), limit(250))),
          getDocs(query(collection(db, 'cafes', cid, 'campaignLogs'), limit(100))),
          getDocs(query(collection(db, 'cafes', cid, 'slotHolds'), limit(250))),
          getDocs(query(collection(db, 'cafes', cid, 'followerRefs'), limit(500))),
        ]);
        stSnap.forEach((d) => stations.push(d.data() as Station));
        cuSnap.forEach((d) => customers.push(d.data() as Customer));
        exSnap.forEach((d) => expenses.push(d.data() as Expense));
        sfSnap.forEach((d) => staff.push(d.data() as StaffMember));
        shSnap.forEach((d) => shifts.push(d.data() as CashShift));
        mnSnap.forEach((d) => menuItems.push(d.data() as MenuItem));
        foSnap.forEach((d) => foodOrders.push(d.data() as FoodOrder));
        msSnap.forEach((d) => messages.push(d.data() as StationMessage));
        ofSnap.forEach((d) => offers.push(d.data() as Offer));
        anSnap.forEach((d) => announcements.push(d.data() as Announcement));
        wlSnap.forEach((d) => waitlist.push(d.data() as WaitlistEntry));
        blSnap.forEach((d) => bills.push(d.data() as BillRecord));
        clSnap.forEach((d) => campaignLogs.push(d.data() as CampaignLog));
        hdSnap.forEach((d) => slotHolds.push(d.data() as SlotHold));
        frSnap.forEach((d) => followerRefs.push(d.data() as PublicFollowerRef));
      })
    );

    return {
      cafes,
      activeCafeId: cafes[0].id,
      stations,
      bookings,
      customers,
      expenses,
      staff,
      shifts,
      menuItems,
      foodOrders,
      messages,
      offers,
      announcements,
      waitlist,
      bills,
      campaignLogs,
      slotHolds,
      followers,
      followerRefs,
      notifications,
    };
  } catch (error) {
    console.warn('Could not load owner cafe data from Firestore:', error);
    return {};
  }
}

// --- Player Private Data Load ---
export async function loadPlayerDataFromFirestore(playerUid: string): Promise<Partial<AppDatabase>> {
  try {
    const [bookingsSnap, folSnap, notifsSnap] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), where('userId', '==', playerUid), limit(100))),
      getDocs(query(collection(db, 'followers'), where('userId', '==', playerUid), limit(100))),
      getDocs(query(collection(db, 'notifications'), where('userId', '==', playerUid), limit(100))),
    ]);
    const bookings = bookingsSnap.docs.map((d) => d.data() as Booking);
    const followers = folSnap.docs.map((d) => d.data() as FollowRecord);
    const followedCafeIds = Array.from(new Set(followers.map((f) => f.cafeId)));
    const notifications = notifsSnap.docs.map((d) => d.data() as AppNotification);
    return { bookings, followers, followedCafeIds, notifications };
  } catch (error) {
    console.warn('Could not load player data from Firestore:', error);
    return {};
  }
}

// --- Safe Write Helpers ---
export async function persistCafe(cafe: Cafe): Promise<void> {
  try {
    await setDoc(doc(db, 'cafes', cafe.id), cleanForFirestore(cafe));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cafes/${cafe.id}`);
  }
}

export async function persistCafeSubdoc<T extends { id: string }>(
  cafeId: string,
  subcollection: string,
  data: T
): Promise<void> {
  const path = `cafes/${cafeId}/${subcollection}/${data.id}`;
  try {
    await setDoc(doc(db, 'cafes', cafeId, subcollection, data.id), cleanForFirestore(data));
  } catch (error) {
    console.warn(`Firestore write failed at ${path}:`, error);
  }
}

export async function removeCafeSubdoc(
  cafeId: string,
  subcollection: string,
  docId: string
): Promise<void> {
  const path = `cafes/${cafeId}/${subcollection}/${docId}`;
  try {
    await deleteDoc(doc(db, 'cafes', cafeId, subcollection, docId));
  } catch (error) {
    console.warn(`Firestore delete failed at ${path}:`, error);
  }
}

export async function persistBookingAndHold(booking: Booking): Promise<void> {
  try {
    const hold: SlotHold = {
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
    const batch = writeBatch(db);
    batch.set(doc(db, 'bookings', booking.id), cleanForFirestore(booking));
    batch.set(doc(db, 'cafes', booking.cafeId, 'slotHolds', booking.id), cleanForFirestore(hold));
    await batch.commit();
  } catch (error) {
    console.warn(`Firestore booking write failed for ${booking.id}:`, error);
  }
}

export async function persistFollow(
  cafeId: string,
  userId: string,
  cafeOwnerId: string,
  playerName: string,
  createdAt: number = Date.now()
): Promise<void> {
  const id = `${cafeId}_${userId}`;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'followers', id),
      cleanForFirestore({
        id,
        cafeId,
        userId,
        playerName: playerName || 'Player',
        cafeOwnerId,
        createdAt,
      })
    );
    batch.set(
      doc(db, 'cafes', cafeId, 'followerRefs', userId),
      cleanForFirestore({
        id: userId,
        cafeId,
        userId,
        createdAt,
      })
    );
    await batch.commit();
  } catch (error) {
    console.warn(`Firestore follow write failed for ${id}:`, error);
  }
}

export async function removeFollow(cafeId: string, userId: string): Promise<void> {
  const id = `${cafeId}_${userId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'followers', id));
    batch.delete(doc(db, 'cafes', cafeId, 'followerRefs', userId));
    await batch.commit();
  } catch (error) {
    console.warn(`Firestore follow delete failed for ${id}:`, error);
  }
}

export async function persistReview(review: Review): Promise<void> {
  try {
    await setDoc(doc(db, 'reviews', review.id), cleanForFirestore(review));
  } catch (error) {
    console.warn(`Firestore review write failed for ${review.id}:`, error);
  }
}

export async function persistNotification(notif: AppNotification): Promise<void> {
  try {
    await setDoc(doc(db, 'notifications', notif.id), cleanForFirestore(notif));
  } catch (error) {
    console.warn(`Firestore notification write failed for ${notif.id}:`, error);
  }
}
