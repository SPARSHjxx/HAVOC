/* eslint-disable no-undef */
/**
 * Firebase Cloud Messaging (FCM) background service worker for HAVOC.
 *
 * SETUP REQUIRED IN FIREBASE CONSOLE FOR BACKGROUND WEB PUSH:
 * 1. Open Firebase Console -> Project "serious-box-rvxch" -> Project Settings -> Cloud Messaging.
 * 2. Under "Web configuration" -> "Web Push certificates", click "Generate key pair".
 * 3. Copy the public VAPID key and set it as VITE_FIREBASE_VAPID_KEY in your environment variables.
 * 4. Deploy a backend trigger (Firebase Cloud Function onCreate on `/pushEvents/{eventId}`)
 *    that reads the owner's `fcmTokens` from `/users/{cafeOwnerId}` and calls
 *    `admin.messaging().sendEachForMulticast(...)` with the event title/body/data.
 *    (See `src/services/pushNotifications.ts` for a ready-to-copy Cloud Function example.)
 */

importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging-compat.js');

const firebaseConfig = {
  apiKey: 'AIzaSyDT5NWIKrcfsrChGg5lQim5arBTkvdOL60',
  authDomain: 'serious-box-rvxch.firebaseapp.com',
  projectId: 'serious-box-rvxch',
  storageBucket: 'serious-box-rvxch.firebasestorage.app',
  messagingSenderId: '393798420383',
  appId: '1:393798420383:web:255f851cd87912fe8ddfaa',
};

if (typeof firebase !== 'undefined' && firebase.initializeApp) {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const title = payload.notification?.title || payload.data?.title || 'HAVOC — New Booking Alert';
    const body = payload.notification?.body || payload.data?.body || 'Open HAVOC to view the booking.';
    const bookingId = payload.data?.bookingId || '';

    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: bookingId ? `havoc-booking-${bookingId}` : 'havoc-booking-alert',
      renotify: true,
      data: {
        url: '/',
        bookingId,
      },
    });
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    }),
  );
});
