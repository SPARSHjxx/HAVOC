import React, { useState } from 'react';
import { Bell, BellRing, CheckCircle2, Info, Send, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PWAInstallButton } from '../shared/PWAInstallButton';

export const NotificationSettingsView: React.FC = () => {
  const {
    soundAlertsEnabled,
    pushAlertsEnabled,
    pushStatus,
    vapidConfigured,
    enablePushNotifications,
    toggleSoundAlerts,
    togglePushAlerts,
    sendTestNotification,
    user,
  } = useApp();
  const [enabling, setEnabling] = useState(false);

  const deviceOn = pushStatus === 'granted' && pushAlertsEnabled;
  const statusLabel =
    pushStatus === 'denied'
      ? 'Notifications: BLOCKED in browser settings'
      : pushStatus === 'unsupported'
      ? 'Notifications: Not supported on this browser'
      : deviceOn
      ? 'Notifications: ON on this device'
      : 'Notifications: OFF on this device';

  const handleEnable = async () => {
    setEnabling(true);
    try {
      await enablePushNotifications();
    } finally {
      setEnabling(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="font-['Bricolage_Grotesque'] text-2xl font-bold text-white">
          Notification Settings
        </h2>
        <p className="mt-1 text-sm text-[#A3A3A3]">
          Control instant sound chimes and Web Push alerts when new bookings, payment screenshots, or cancellations arrive.
        </p>
      </div>

      {/* Status Card */}
      <div className="rounded-2xl border border-white/10 bg-[#121212] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                deviceOn ? 'bg-emerald-500/15 text-emerald-400' : 'bg-[#FF8A00]/15 text-[#FF8A00]'
              }`}
            >
              {deviceOn ? <CheckCircle2 className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
            </div>
            <div>
              <p className="text-sm font-bold text-white">{statusLabel}</p>
              <p className="text-xs text-[#A3A3A3]">
                {user?.fcmTokens?.length
                  ? `${user.fcmTokens.length} device token(s) registered to your owner account.`
                  : 'Click "Turn on notifications" to receive alerts on this device.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pushStatus !== 'granted' && (
              <button
                type="button"
                disabled={enabling || pushStatus === 'denied'}
                onClick={() => void handleEnable()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-4 py-2 text-xs font-bold text-[#0A0A0A] transition hover:brightness-110 disabled:opacity-50"
              >
                <BellRing className="h-4 w-4" />
                {enabling ? 'Enabling...' : 'Turn on notifications'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void sendTestNotification()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
            >
              <Send className="h-3.5 w-3.5 text-[#FF8A00]" />
              Test notification
            </button>
          </div>
        </div>
      </div>

      {/* Sound & Push Toggles */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#121212] p-5">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[#FF8A00]">
              {soundAlertsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-[#888888]" />}
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Sound alerts (repeats every 30 seconds)</p>
              <p className="text-xs text-[#A3A3A3]">
                Plays a clear chime every 30 seconds when a new booking arrives until you open it.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void toggleSoundAlerts(!soundAlertsEnabled)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${
              soundAlertsEnabled ? 'bg-[#FF8A00]' : 'bg-white/15'
            }`}
            aria-label="Toggle sound alerts"
          >
            <span
              className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                soundAlertsEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 pt-1">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[#FF8A00]">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Push alerts (new booking, payment screenshot, cancellation)</p>
              <p className="text-xs text-[#A3A3A3]">
                Delivers system notifications via Firebase Cloud Messaging even when the tab is minimized.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void togglePushAlerts(!pushAlertsEnabled)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${
              pushAlertsEnabled ? 'bg-[#FF8A00]' : 'bg-white/15'
            }`}
            aria-label="Toggle push alerts"
          >
            <span
              className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                pushAlertsEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* PWA Install hint for phone */}
      <PWAInstallButton showAlertHint />

      {/* Firebase Cloud Messaging Admin Setup Note */}
      <div className="rounded-2xl border border-sky-500/25 bg-sky-950/20 p-4 text-xs text-sky-100">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
          <div className="space-y-1.5 leading-relaxed">
            <p className="font-semibold text-white">
              Background Web Push Setup {vapidConfigured ? '(VAPID key detected)' : '(needs Firebase Cloud Messaging key)'}
            </p>
            <p className="text-sky-200/80">
              In-app banners, repeating 30-second chimes, and open-tab alerts work automatically right now. For alerts when the browser is closed on your phone, generate a Web Push certificate in Firebase Console → Cloud Messaging, set <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-[11px]">VITE_FIREBASE_VAPID_KEY</code>, and attach a Cloud Function to the <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-[11px]">/pushEvents</code> collection.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
