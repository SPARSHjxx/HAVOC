/**
 * HAVOC Push Notifications & Alert Sound Service
 *
 * ---------------------------------------------------------------------------
 * FIREBASE CLOUD MESSAGING (FCM) SETUP REQUIRED BY OWNER / ADMIN
 * ---------------------------------------------------------------------------
 * Foreground popup banners + repeating 30s sound alerts work immediately with
 * zero extra setup. To receive background Web Push notifications on a locked
 * phone or closed tab, complete these 3 steps once in Firebase Console:
 *
 * 1. Open Firebase Console -> Project "serious-box-rvxch" -> Project Settings
 *    -> Cloud Messaging -> Web configuration -> Web Push certificates.
 * 2. Generate a key pair, copy the public key, and set it as:
 *      VITE_FIREBASE_VAPID_KEY="<your-public-vapid-key>"
 *    in your environment / deployment secrets.
 * 3. Deploy a Cloud Function (or backend worker using firebase-admin) watching
 *    Firestore collection `/pushEvents/{eventId}`:
 *
 *    Example Cloud Function (Node.js):
 *    ```js
 *    const { onDocumentCreated } = require('firebase-functions/v2/firestore');
 *    const { getFirestore } = require('firebase-admin/firestore');
 *    const { getMessaging } = require('firebase-admin/messaging');
 *
 *    exports.sendBookingPush = onDocumentCreated(
 *      { document: 'pushEvents/{eventId}', database: 'ai-studio-khelzone-2ce8c8dd-85e7-437d-8c0b-524f4fc58b78' },
 *      async (event) => {
 *        const data = event.data?.data();
 *        if (!data?.cafeOwnerId) return;
 *        const userSnap = await getFirestore().doc(`users/${data.cafeOwnerId}`).get();
 *        const tokens = userSnap.data()?.fcmTokens || [];
 *        if (tokens.length === 0) return;
 *        await getMessaging().sendEachForMulticast({
 *          tokens,
 *          notification: { title: data.title, body: data.body },
 *          data: { bookingId: data.bookingId || '', type: data.type || 'booking_created' },
 *        });
 *      }
 *    );
 *    ```
 *
 * All device FCM tokens are automatically saved to `/users/{ownerUid}.fcmTokens`.
 * ---------------------------------------------------------------------------
 */

import { getToken, onMessage, type Unsubscribe } from 'firebase/messaging';
import { getMessagingInstance } from './firebase';

export type PushStatus =
  | 'unsupported'
  | 'missing_vapid'
  | 'default'
  | 'granted'
  | 'denied';

export function getNotificationPermissionState(): PushStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  return 'default';
}

export function isVapidConfigured(): boolean {
  const key = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  return Boolean(key && key !== 'MY_FCM_WEB_PUSH_VAPID_KEY');
}

/**
 * Plays a clear, crisp 3-note gaming cafe chime for incoming bookings.
 * Separate from the session time-over beep so the counter immediately recognises it.
 */
export function playNewBookingChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [
      { freq: 660, start: 0, dur: 0.14 },
      { freq: 880, start: 0.16, dur: 0.14 },
      { freq: 1175, start: 0.32, dur: 0.28 },
    ];
    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.24, ctx.currentTime + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur + 0.02);
    });
  } catch {
    // Browser autoplay policy may block audio before first user gesture.
  }
}

/**
 * Shows a native browser/PWA notification (works even offline when permission is granted).
 */
export async function showBrowserNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: tag || `havoc-${Date.now()}`,
        });
        return true;
      }
    }
    new Notification(title, { body, icon: '/pwa-192x192.png', tag });
    return true;
  } catch {
    try {
      new Notification(title, { body, icon: '/pwa-192x192.png', tag });
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Requests browser notification permission, registers the isolated FCM service worker,
 * and returns the device's FCM Web Push token (if VITE_FIREBASE_VAPID_KEY is configured).
 */
export async function requestPushToken(): Promise<{
  status: PushStatus;
  token?: string;
  message: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { status: 'unsupported', message: 'Notifications are not supported in this browser.' };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission === 'denied') {
    return {
      status: 'denied',
      message: 'Notifications are blocked. Enable them in your browser site settings.',
    };
  }
  if (permission !== 'granted') {
    return { status: 'default', message: 'Notification permission was not granted.' };
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
  if (!vapidKey || vapidKey === 'MY_FCM_WEB_PUSH_VAPID_KEY') {
    return {
      status: 'missing_vapid',
      message:
        'Browser alerts are ON. Add VITE_FIREBASE_VAPID_KEY from Firebase Cloud Messaging to enable background push when the tab is closed.',
    };
  }

  try {
    const messaging = await getMessagingInstance();
    if (!messaging) {
      return {
        status: 'granted',
        message: 'Browser alerts are ON. Background push is not supported on this device.',
      };
    }

    let swRegistration: ServiceWorkerRegistration | undefined;
    if ('serviceWorker' in navigator) {
      // Dedicated scope avoids conflict with vite-plugin-pwa's Workbox service worker at `/`.
      swRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
        scope: '/firebase-cloud-messaging-push-scope',
      });
    }

    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    });

    if (token) {
      return {
        status: 'granted',
        token,
        message: 'Push notifications are ON on this device.',
      };
    }
    return {
      status: 'granted',
      message: 'Permission granted, waiting for push token registration.',
    };
  } catch (err) {
    console.warn('FCM token request failed:', err);
    return {
      status: 'granted',
      message:
        'Browser alerts are ON. Check your Firebase VAPID key to enable background push.',
    };
  }
}

export async function listenToForegroundPushMessages(
  onPayload: (title: string, body: string, data?: Record<string, string>) => void
): Promise<Unsubscribe | null> {
  try {
    const messaging = await getMessagingInstance();
    if (!messaging) return null;
    return onMessage(messaging, (payload) => {
      const title = payload.notification?.title || payload.data?.title || 'HAVOC — New Booking';
      const body = payload.notification?.body || payload.data?.body || 'Open HAVOC to view details.';
      onPayload(title, body, payload.data as Record<string, string> | undefined);
    });
  } catch {
    return null;
  }
}
