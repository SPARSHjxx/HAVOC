import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  MessageCircle,
  Plus,
  Printer,
  Rocket,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '../../context/AppContext';
import { GamePlatform, StationType } from '../../types';
import {
  STANDARD_STATION_TYPES,
  buildWhatsAppLink,
  compressImageFile,
  getStationTypeKey,
  isTableStationType,
} from '../../services/integrations';
import { SlotRatesEditor } from './SlotRatesEditor';
import { UpiQrCard } from '../shared/UpiQrCard';
import { PWAInstallButton } from '../shared/PWAInstallButton';
import { CafeLocationPicker } from '../shared/GoogleMapComponents';

interface OwnerOnboardingViewProps {
  onPublished: () => void;
  onDefer?: () => void;
}

const STEP_COPY = {
  en: [
    {
      id: 1,
      title: 'Cafe Info',
      heading: 'Tell players about your cafe',
      help: 'Add your cafe name, logo, photos, address, and opening hours.',
      example: 'Example: Pixel Arena, Indiranagar, Bengaluru · 10:00 AM – 11:00 PM',
    },
    {
      id: 2,
      title: 'Stations',
      heading: 'Add your PCs, consoles, or tables',
      help: 'Choose a type, how many you have, and a short name prefix to add them all in one click.',
      example: 'Example: PC, 10 stations, prefix "PC" creates PC-01 to PC-10.',
    },
    {
      id: 3,
      title: 'Rates',
      heading: 'Set your prices by time slot',
      help: 'Set how much players pay per hour, per minute, or per frame for each station type.',
      example: 'Example: PC Mon–Fri 10 AM–4 PM = ₹50/hr, 4 PM–11 PM = ₹80/hr.',
    },
    {
      id: 4,
      title: 'Games',
      heading: 'List your popular games',
      help: 'Players search cafes by their favourite games before booking.',
      example: 'Example: Valorant, CS2, GTA V, EA FC 25, Tekken 8.',
    },
    {
      id: 5,
      title: 'Payment QR',
      heading: 'Upload your UPI QR & ID',
      help: 'Players pay the full booking amount straight to your bank/UPI app.',
      example: 'Example: yourcafe@okhdfcbank + your PhonePe / GPay QR photo.',
    },
    {
      id: 6,
      title: 'Publish',
      heading: 'Add Google review link & go live',
      help: 'Paste your optional Google Maps review link so players can review you after playing.',
      example: 'Example: https://g.page/r/your-cafe/review',
    },
  ],
  hi: [
    {
      id: 1,
      title: 'कैफे जानकारी',
      heading: 'अपने कैफे के बारे में बताएं',
      help: 'कैफे का नाम, लोगो, फोटो, पता और खुलने का समय जोड़ें।',
      example: 'उदाहरण: Pixel Arena, इंदिरानगर, बेंगलुरु · सुबह 10:00 – रात 11:00',
    },
    {
      id: 2,
      title: 'स्टेशन',
      heading: 'अपने PC, कंसोल या टेबल जोड़ें',
      help: 'टाइप चुनें, कितनी संख्या है लिखें और एक क्लिक में सभी स्टेशन जोड़ें।',
      example: 'उदाहरण: PC, संख्या 10, प्रीफ़िक्स "PC" से PC-01 से PC-10 बन जाएंगे।',
    },
    {
      id: 3,
      title: 'रेट',
      heading: 'हर टाइम स्लॉट का रेट तय करें',
      help: 'हर स्टेशन टाइप के लिए प्रति घंटा, प्रति मिनट या प्रति फ्रेम रेट लिखें।',
      example: 'उदाहरण: PC सोम–शुक्र सुबह 10–4 = ₹50/घंटा, शाम 4–11 = ₹80/घंटा।',
    },
    {
      id: 4,
      title: 'गेम्स',
      heading: 'अपने लोकप्रिय गेम्स जोड़ें',
      help: 'बुकिंग से पहले खिलाड़ी अपने पसंदीदा गेम्स देखकर कैफे चुनते हैं।',
      example: 'उदाहरण: Valorant, CS2, GTA V, EA FC 25, Tekken 8।',
    },
    {
      id: 5,
      title: 'पेमेंट QR',
      heading: 'अपना UPI QR और ID अपलोड करें',
      help: 'खिलाड़ी बुकिंग की पूरी रकम सीधे आपके UPI / बैंक में भेजते हैं।',
      example: 'उदाहरण: yourcafe@okhdfcbank + PhonePe / GPay QR फोटो।',
    },
    {
      id: 6,
      title: 'पब्लिश करें',
      heading: 'Google रिव्यू लिंक जोड़ें और लाइव हों',
      help: 'वैकल्पिक Google Maps रिव्यू लिंक जोड़ें ताकि खेलने के बाद खिलाड़ी रिव्यू दे सकें।',
      example: 'उदाहरण: https://g.page/r/your-cafe/review',
    },
  ],
};

export const OwnerOnboardingView: React.FC<OwnerOnboardingViewProps> = ({ onPublished, onDefer }) => {
  const {
    db,
    lang,
    setLang,
    activeCafe,
    saveOwnerCafeBasics,
    saveOnboardingProgress,
    updateCafeSetup,
    addStationsBulk,
    deleteStation,
    addGame,
    deleteGame,
    publishCafe,
    enablePushNotifications,
    pushStatus,
    pushToast,
  } = useApp();

  const steps = STEP_COPY[lang];
  const isHi = lang === 'hi';

  const [step, setStep] = useState<number>(() =>
    Math.max(1, Math.min(6, activeCafe?.onboardingStep || 1))
  );
  const [liveScreen, setLiveScreen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);

  // Step 1: Basics
  const [name, setName] = useState(activeCafe?.name || '');
  const [tagline, setTagline] = useState(activeCafe?.tagline || '');
  const [logoImage, setLogoImage] = useState(activeCafe?.logoImage || '');
  const [photos, setPhotos] = useState<string[]>(activeCafe?.photos || []);
  const [address, setAddress] = useState(activeCafe?.address || '');
  const [area, setArea] = useState(activeCafe?.area || '');
  const [city, setCity] = useState(activeCafe?.city || '');
  const [lat, setLat] = useState<number | undefined>(activeCafe?.lat);
  const [lng, setLng] = useState<number | undefined>(activeCafe?.lng);
  const [mapLink, setMapLink] = useState(activeCafe?.mapLink || '');
  const [workingHours, setWorkingHours] = useState(activeCafe?.workingHours || '10:00 AM – 11:00 PM');

  // Step 2: Bulk add stations
  const [stType, setStType] = useState<StationType>('PC');
  const [stCustomType, setStCustomType] = useState('');
  const [stCount, setStCount] = useState(5);
  const [stPrefix, setStPrefix] = useState('PC');
  const [stPlayersPerTable, setStPlayersPerTable] = useState(4);
  const [stSpecs, setStSpecs] = useState('');

  // Step 4: Add game
  const [gmName, setGmName] = useState('');
  const [gmPlatform, setGmPlatform] = useState<GamePlatform>('PC');
  const [gmCover, setGmCover] = useState('');

  // Step 5 & 6: Payment, Google review link & policy
  const [upiId, setUpiId] = useState(activeCafe?.upiId || '');
  const [paymentQrImage, setPaymentQrImage] = useState(activeCafe?.paymentQrImage || '');
  const [googleReviewLink, setGoogleReviewLink] = useState(activeCafe?.googleReviewLink || '');
  const [cancellationPolicy, setCancellationPolicy] = useState(
    activeCafe?.cancellationPolicy || 'Cancel at least 2 hours before the slot for a refund.'
  );

  const cafeStations = activeCafe ? db.stations.filter((s) => s.cafeId === activeCafe.id) : [];

  const checklist = [
    { done: Boolean(activeCafe?.name && activeCafe?.city && activeCafe?.area), label: isHi ? 'कैफे जानकारी व पता' : 'Cafe info & address' },
    { done: cafeStations.length > 0, label: isHi ? 'कम से कम 1 स्टेशन' : 'At least 1 station' },
    { done: Boolean(activeCafe && activeCafe.slotRates.length > 0), label: isHi ? 'स्लॉट रेट सेट हैं' : 'Slot rates set' },
    { done: Boolean(activeCafe && activeCafe.games.length > 0), label: isHi ? 'गेम्स जोड़े गए' : 'Games added' },
    { done: Boolean(activeCafe?.upiId || activeCafe?.paymentQrImage), label: isHi ? 'पेमेंट QR या UPI ID' : 'Payment QR or UPI ID' },
    { done: Boolean(cancellationPolicy.trim()), label: isHi ? 'पब्लिश के लिए तैयार' : 'Ready to publish' },
  ];
  const allReady = checklist.every((c) => c.done);
  const currentMeta = steps[step - 1];
  const progressPct = Math.round((step / 6) * 100);

  const goToStep = (next: number) => {
    const clamped = Math.max(1, Math.min(6, next));
    setStep(clamped);
    if (activeCafe) {
      saveOnboardingProgress(clamped, false);
    }
  };

  const handleSaveAndLater = () => {
    if (step === 1 && name.trim() && area.trim() && city.trim()) {
      saveOwnerCafeBasics({
        name: name.trim(),
        tagline: tagline.trim(),
        logoImage: logoImage || undefined,
        photos,
        address: address.trim(),
        area: area.trim(),
        city: city.trim(),
        lat,
        lng,
        mapLink: mapLink.trim() || undefined,
        workingHours: workingHours.trim() || '10:00 AM – 11:00 PM',
        onboardingStep: step,
        onboardingDeferred: true,
      });
    } else if (activeCafe) {
      updateCafeSetup({
        upiId: upiId.trim() || activeCafe.upiId,
        paymentQrImage: paymentQrImage || activeCafe.paymentQrImage,
        googleReviewLink: googleReviewLink.trim() || activeCafe.googleReviewLink,
        cancellationPolicy: cancellationPolicy.trim(),
        onboardingStep: step,
        onboardingDeferred: true,
      });
    } else {
      pushToast(
        isHi ? 'आगे बढ़ने से पहले कम से कम कैफे नाम, एरिया और शहर भरें।' : 'Enter cafe name, area, and city first so we can save your progress.',
        'warning'
      );
      return;
    }
    if (onDefer) {
      onDefer();
    } else {
      onPublished();
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setLogoImage(await compressImageFile(file, 320, 0.78));
    } catch {
      pushToast('Invalid image file', 'danger');
    }
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      const compressed = await Promise.all(files.slice(0, 4).map((f) => compressImageFile(f, 800, 0.68)));
      setPhotos((prev) => [...prev, ...compressed].slice(0, 6));
    } catch {
      pushToast('Could not process photo', 'danger');
    }
  };

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const img = await compressImageFile(file, 640, 0.85);
      setPaymentQrImage(img);
      if (activeCafe) updateCafeSetup({ paymentQrImage: img });
    } catch {
      pushToast('Could not process QR image', 'danger');
    }
  };

  const handleUploadGameCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setGmCover(await compressImageFile(file, 480, 0.7));
    } catch {
      pushToast('Could not process cover image', 'danger');
    }
  };

  const handleSaveBasicsAndNext = () => {
    if (!name.trim() || !area.trim() || !city.trim()) {
      pushToast(
        isHi ? 'कृपया कैफे नाम, एरिया और शहर भरें' : 'Please enter cafe name, area, and city',
        'warning'
      );
      return;
    }
    saveOwnerCafeBasics({
      name: name.trim(),
      tagline: tagline.trim(),
      logoImage: logoImage || undefined,
      photos,
      address: address.trim(),
      area: area.trim(),
      city: city.trim(),
      lat,
      lng,
      mapLink: mapLink.trim() || undefined,
      workingHours: workingHours.trim() || '10:00 AM – 11:00 PM',
      onboardingStep: 2,
      onboardingDeferred: false,
    });
    setStep(2);
  };

  const handleBulkAdd = () => {
    if (!activeCafe) return;
    if (stType === 'Other' && !stCustomType.trim()) {
      pushToast(isHi ? 'Other के लिए कस्टम नाम लिखें' : 'Enter a custom type name for Other', 'warning');
      return;
    }
    addStationsBulk({
      type: stType,
      customTypeName: stType === 'Other' ? stCustomType.trim() : undefined,
      count: Math.max(1, Math.min(50, stCount || 1)),
      prefix: stPrefix.trim() || stType,
      notes: stSpecs.trim() || undefined,
      playersPerTable: isTableStationType(stType) ? stPlayersPerTable : undefined,
    });
  };

  const handleSavePaymentAndNext = () => {
    if (!upiId.trim() && !paymentQrImage) {
      pushToast(
        isHi ? 'कृपया पेमेंट QR अपलोड करें या UPI ID लिखें' : 'Upload your payment QR code or enter your UPI ID',
        'warning'
      );
      return;
    }
    updateCafeSetup({
      upiId: upiId.trim(),
      paymentQrImage: paymentQrImage || undefined,
      onboardingStep: 6,
    });
    setStep(6);
  };

  const handlePublish = () => {
    if (!activeCafe) return;
    updateCafeSetup({
      upiId: upiId.trim(),
      paymentQrImage: paymentQrImage || undefined,
      googleReviewLink: googleReviewLink.trim() || undefined,
      cancellationPolicy: cancellationPolicy.trim(),
      onboardingStep: 6,
      onboardingDeferred: false,
    });
    publishCafe(activeCafe.id);
    setLiveScreen(true);
  };

  const handleEnablePush = async () => {
    setEnablingPush(true);
    try {
      await enablePushNotifications();
    } finally {
      setEnablingPush(false);
    }
  };

  // --- "You're live!" Celebration Screen ---
  if (liveScreen && activeCafe) {
    const shareUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://havoc.in'}/players?cafe=${activeCafe.slug}`;
    const waShareText = isHi
      ? `अब हम HAVOC पर लाइव हैं! ${activeCafe.name} में अपनी सीट ऑनलाइन बुक करें: ${shareUrl}`
      : `We're live on HAVOC! Book your seat at ${activeCafe.name} online: ${shareUrl}`;

    return (
      <div className="mx-auto max-w-2xl py-6 space-y-6">
        <div className="rounded-2xl border border-[#10B981]/40 bg-[#121212] p-6 sm:p-8 text-center space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#10B981]/15 text-[#10B981]">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold text-white">
              {isHi ? 'आपका कैफे लाइव है!' : "You're live!"}
            </h1>
            <p className="mt-2 text-sm text-[#A3A3A3]">
              {isHi
                ? `${activeCafe.name} अब खिलाड़ियों के लिए बुकिंग के लिए तैयार है।`
                : `${activeCafe.name} is now live on HAVOC and ready to take bookings.`}
            </p>
          </div>

          {/* Printable QR Code */}
          <div className="mx-auto inline-flex flex-col items-center gap-2 rounded-2xl border border-[#262626] bg-white p-5 print-card">
            <QRCodeSVG value={shareUrl} size={160} />
            <p className="text-xs font-bold text-[#0A0A0A]">{activeCafe.name}</p>
            <p className="text-[10px] text-[#52525B]">Scan to book seats on HAVOC</p>
          </div>

          {/* Shareable Link */}
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#262626] bg-[#0A0A0A] px-3 py-2.5">
            <span className="font-mono text-xs text-[#D4D4D8] truncate max-w-[260px] sm:max-w-[340px]">
              {shareUrl}
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(shareUrl);
                setCopiedLink(true);
                pushToast(isHi ? 'लिंक कॉपी हो गया' : 'Cafe link copied', 'success');
                setTimeout(() => setCopiedLink(false), 2000);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-[#FF8A00] hover:bg-white/15 cursor-pointer"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedLink ? (isHi ? 'कॉपी हुआ' : 'Copied') : isHi ? 'कॉपी' : 'Copy'}
            </button>
          </div>

          {/* Action buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#262626] bg-[#1A1A1A] px-4 py-3 text-sm font-semibold text-white hover:border-[#FF8A00] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              {isHi ? 'QR प्रिंट करें' : 'Print QR Code'}
            </button>
            <a
              href={buildWhatsAppLink('', waShareText)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-3 text-sm font-bold text-[#0A0A0A] hover:brightness-95"
            >
              <MessageCircle className="h-4 w-4" />
              {isHi ? 'WhatsApp पर शेयर करें' : 'Share on WhatsApp'}
            </a>
          </div>
        </div>

        {/* Post-setup Push Notification Permission Prompt */}
        <div className="rounded-2xl border border-[#FF8A00]/40 bg-[#14110E] p-5 space-y-3 no-print">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF8A00]/15 text-[#FF8A00]">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                {isHi ? 'नई बुकिंग का अलर्ट चालू करें' : 'Turn on new booking alerts'}
              </h2>
              <p className="mt-1 text-xs text-[#A3A3A3]">
                {isHi
                  ? 'जब भी कोई खिलाड़ी बुकिंग करेगा, पेमेंट स्क्रीनशॉट भेजेगा या बुकिंग रद्द करेगा, आपके फोन पर तुरंत नोटिफिकेशन आएगा।'
                  : 'Get instant alerts on your phone whenever a player books a seat, uploads a payment screenshot, or cancels a booking.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={enablingPush || pushStatus === 'granted'}
              onClick={() => void handleEnablePush()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-4 py-2.5 text-xs font-bold text-[#0A0A0A] hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              <BellRing className="h-4 w-4" />
              {pushStatus === 'granted'
                ? isHi
                  ? 'अलर्ट चालू हैं ✓'
                  : 'Notifications ON ✓'
                : enablingPush
                ? isHi
                  ? 'चालू हो रहा है...'
                  : 'Enabling...'
                : isHi
                ? 'नोटिफिकेशन चालू करें'
                : 'Enable Notifications'}
            </button>
          </div>
          <PWAInstallButton showAlertHint />
        </div>

        <button
          type="button"
          onClick={onPublished}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] py-3.5 text-sm font-bold text-white hover:brightness-105 cursor-pointer no-print"
        >
          {isHi ? 'डैशबोर्ड पर जाएं' : 'Go to Owner Dashboard'}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 py-4">
      {/* Header + Language Toggle */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {isHi ? 'अपना कैफे सेटअप करें' : 'Open your cafe'}
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1">
            {isHi
              ? 'आसान 6 स्टेप्स में अपना कैफे ऑनलाइन लाएं।'
              : 'Follow 6 quick steps to get your cafe live on HAVOC.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLang(isHi ? 'en' : 'hi')}
            className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#FF8A00] cursor-pointer"
          >
            {isHi ? 'English' : 'हिन्दी'}
          </button>
          <button
            type="button"
            onClick={handleSaveAndLater}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#262626] bg-[#121212] px-3 py-1.5 text-xs font-medium text-[#D4D4D8] hover:border-[#FF8A00] hover:text-white cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            {isHi ? 'सेव करें व बाद में जारी रखें' : 'Save and continue later'}
          </button>
        </div>
      </div>

      {/* Step X of 6 Progress Bar */}
      <div className="rounded-2xl border border-[#262626] bg-[#121212] p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-white">
            {isHi ? `स्टेप ${step} / 6 — ${currentMeta.title}` : `Step ${step} of 6 — ${currentMeta.title}`}
          </span>
          <span className="font-mono font-semibold text-[#FF8A00]">{progressPct}%</span>
        </div>
        <div className="h-2.5 rounded-full bg-[#0A0A0A] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#FF8A00] to-[#F73B00] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Main Step Card */}
      <div className="rounded-2xl border border-[#262626] bg-[#121212] p-5 sm:p-7 space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-white">{currentMeta.heading}</h2>
          <p className="text-sm text-[#D4D4D8]">{currentMeta.help}</p>
          <p className="text-xs text-[#9CA3AF]">{currentMeta.example}</p>
        </div>

        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'कैफे का नाम *' : 'Cafe Name *'}</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Pixel Arena Gaming Lounge"
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'खुलने का समय *' : 'Working Hours *'}</label>
                <input
                  type="text"
                  value={workingHours}
                  onChange={(e) => setWorkingHours(e.target.value)}
                  placeholder="10:00 AM – 11:00 PM"
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'छोटा परिचय' : 'Short Tagline (optional)'}</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="RTX PC rigs, PS5 lounges & chill cafe snacks"
                className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'एरिया *' : 'Area *'}</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Indiranagar"
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'शहर *' : 'City *'}</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Bengaluru"
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'पूरा पता' : 'Full Address'}</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, Landmark"
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white"
                />
              </div>
            </div>

            <CafeLocationPicker
              lat={lat}
              lng={lng}
              mapLink={mapLink}
              cityHint={city}
              areaHint={area}
              cafeName={name}
              isHi={isHi}
              onChange={(next) => {
                setLat(next.lat);
                setLng(next.lng);
                if (next.mapLink !== undefined) setMapLink(next.mapLink);
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-3">
                <p className="text-xs font-semibold text-white">{isHi ? 'कैफे लोगो' : 'Cafe Logo'}</p>
                <div className="flex items-center gap-3">
                  {logoImage ? (
                    <img src={logoImage} alt="Cafe logo" className="w-14 h-14 rounded-xl object-cover border border-[#262626]" />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center font-mono font-bold text-[#9CA3AF]">
                      {name ? name.slice(0, 2).toUpperCase() : 'HV'}
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-white hover:border-[#FF8A00] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> {isHi ? 'लोगो अपलोड करें' : 'Upload Logo'}
                    <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-white">
                    {isHi ? `कैफे फोटो (${photos.length}/6)` : `Cafe Photos (${photos.length}/6)`}
                  </p>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-white hover:border-[#FF8A00] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> {isHi ? 'फोटो जोड़ें' : 'Add Photos'}
                    <input type="file" accept="image/*" multiple onChange={handleUploadPhoto} className="hidden" />
                  </label>
                </div>
                {photos.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto">
                    {photos.map((p, idx) => (
                      <div key={idx} className="relative shrink-0">
                        <img src={p} alt={`Photo ${idx + 1}`} className="w-16 h-12 rounded-md object-cover border border-[#262626]" />
                        <button
                          type="button"
                          onClick={() => setPhotos(photos.filter((_, i) => i !== idx))}
                          className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#EF4444] text-white text-[10px] leading-none cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleSaveBasicsAndNext}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-sm font-bold hover:brightness-105 cursor-pointer"
              >
                {isHi ? 'सेव करें व आगे बढ़ें' : 'Save & Next'} <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: BULK ADD STATIONS */}
        {step === 2 && activeCafe && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'स्टेशन टाइप' : 'Type'}</label>
                <select
                  value={stType}
                  onChange={(e) => {
                    const tp = e.target.value as StationType;
                    setStType(tp);
                    setStPrefix(tp === 'Snooker' ? 'SNK' : tp === 'Pool' ? 'POOL' : tp === 'Xbox' ? 'XBX' : tp === 'Other' ? 'OTH' : tp);
                  }}
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-sm text-white"
                >
                  {STANDARD_STATION_TYPES.map((tp) => (
                    <option key={tp} value={tp}>
                      {tp}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'कितने स्टेशन?' : 'How many?'}</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={stCount}
                  onChange={(e) => setStCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-sm font-mono text-white"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'नाम प्रीफ़िक्स' : 'Name prefix'}</label>
                <input
                  type="text"
                  value={stPrefix}
                  onChange={(e) => setStPrefix(e.target.value)}
                  placeholder="PC"
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-sm font-mono text-white"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={handleBulkAdd}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-sm font-bold cursor-pointer"
                >
                  <Layers className="w-4 h-4" />
                  {isHi ? `${stCount} जोड़ें` : `Add ${stCount}`}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {stType === 'Other' && (
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'कस्टम टाइप नाम *' : 'Custom Type Name *'}</label>
                  <input
                    type="text"
                    value={stCustomType}
                    onChange={(e) => setStCustomType(e.target.value)}
                    placeholder="VR, Racing Simulator"
                    className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-white"
                  />
                </div>
              )}
              {isTableStationType(stType) && (
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'प्रति टेबल अधिकतम खिलाड़ी' : 'Max players per table'}</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={stPlayersPerTable}
                    onChange={(e) => setStPlayersPerTable(Math.max(1, Number(e.target.value)))}
                    className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'स्पेक्स / नोट्स (वैकल्पिक)' : 'Specs / Notes (optional)'}</label>
                <input
                  type="text"
                  value={stSpecs}
                  onChange={(e) => setStSpecs(e.target.value)}
                  placeholder="RTX 4060, 240Hz"
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {cafeStations.length === 0 ? (
              <p className="text-xs text-[#9CA3AF] rounded-xl border border-[#262626] bg-[#0A0A0A] p-6 text-center">
                {isHi ? 'अभी कोई स्टेशन नहीं जोड़ा गया।' : 'No stations added yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-56 overflow-y-auto pr-1">
                {cafeStations.map((st) => (
                  <div
                    key={st.id}
                    className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-white truncate">{st.code}</p>
                      <p className="text-[11px] text-[#9CA3AF] truncate">
                        {getStationTypeKey(st.type, st.customTypeName)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteStation(st.id)}
                      className="text-[#6B7280] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#262626] text-sm font-semibold text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> {isHi ? 'पीछे' : 'Back'}
              </button>
              <button
                type="button"
                onClick={() => goToStep(3)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-sm font-bold cursor-pointer"
              >
                {isHi ? 'आगे: रेट सेट करें' : 'Next: Rates'} <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && activeCafe && (
          <div className="space-y-4">
            <SlotRatesEditor />
            <div className="flex justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#262626] text-sm font-semibold text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> {isHi ? 'पीछे' : 'Back'}
              </button>
              <button
                type="button"
                onClick={() => goToStep(4)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-sm font-bold cursor-pointer"
              >
                {isHi ? 'आगे: गेम्स जोड़ें' : 'Next: Games'} <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4 */}
        {step === 4 && activeCafe && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'गेम का नाम' : 'Game Name'}</label>
                <input
                  type="text"
                  value={gmName}
                  onChange={(e) => setGmName(e.target.value)}
                  placeholder="Valorant, CS2, EA FC 25"
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-sm text-white"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'प्लेटफॉर्म' : 'Platform'}</label>
                <select
                  value={gmPlatform}
                  onChange={(e) => setGmPlatform(e.target.value as GamePlatform)}
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-sm text-white"
                >
                  <option value="PC">PC</option>
                  <option value="PS5">PS5</option>
                  <option value="Xbox">Xbox</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="w-full inline-flex items-center justify-center gap-1 px-2 py-2.5 rounded-xl border border-[#262626] bg-[#0A0A0A] text-xs text-[#D1D5DB] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> {gmCover ? 'Set' : isHi ? 'कवर' : 'Cover'}
                  <input type="file" accept="image/*" onChange={handleUploadGameCover} className="hidden" />
                </label>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!gmName.trim()) return;
                    addGame({ name: gmName.trim(), platform: gmPlatform, coverImage: gmCover || undefined });
                    setGmName('');
                    setGmCover('');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-sm font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> {isHi ? 'जोड़ें' : 'Add'}
                </button>
              </div>
            </div>

            {activeCafe.games.length === 0 ? (
              <p className="text-xs text-[#9CA3AF] rounded-xl border border-[#262626] bg-[#0A0A0A] p-6 text-center">
                {isHi ? 'अभी कोई गेम नहीं जोड़ा गया।' : 'No games added yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {activeCafe.games.map((g) => (
                  <div key={g.id} className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {g.coverImage && <img src={g.coverImage} alt={g.name} className="w-8 h-8 rounded object-cover" />}
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{g.name}</p>
                        <p className="text-[11px] text-[#22D3EE]">{g.platform}</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => deleteGame(g.id)} className="text-[#6B7280] hover:text-[#EF4444] cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => goToStep(3)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#262626] text-sm font-semibold text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> {isHi ? 'पीछे' : 'Back'}
              </button>
              <button
                type="button"
                onClick={() => goToStep(5)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-sm font-bold cursor-pointer"
              >
                {isHi ? 'आगे: पेमेंट QR' : 'Next: Payment QR'} <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 5 */}
        {step === 5 && activeCafe && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">{isHi ? 'आपकी UPI ID' : 'Your UPI ID'}</label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourcafe@okhdfcbank"
                  className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 text-sm font-mono text-white"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#262626] bg-[#0A0A0A] text-xs font-semibold text-white hover:border-[#FF8A00] cursor-pointer">
                  <Upload className="w-4 h-4" />{' '}
                  {paymentQrImage
                    ? isHi
                      ? 'QR बदलें'
                      : 'Replace QR Image'
                    : isHi
                    ? 'पेमेंट QR अपलोड करें'
                    : 'Upload Payment QR Image'}
                  <input type="file" accept="image/*" onChange={handleUploadQr} className="hidden" />
                </label>
                {paymentQrImage && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentQrImage('');
                      updateCafeSetup({ paymentQrImage: undefined });
                    }}
                    className="text-xs text-[#EF4444] hover:underline cursor-pointer"
                  >
                    {isHi ? 'हटाएं' : 'Remove'}
                  </button>
                )}
              </div>
            </div>

            <UpiQrCard
              upiId={upiId}
              payeeName={activeCafe.name}
              amount={activeCafe.slotRates[0]?.hourlyRate || 100}
              note="BK-XXXX"
              qrImage={paymentQrImage || undefined}
              label={isHi ? 'सैंपल बुकिंग पेमेंट प्रीव्यू' : 'Sample full booking payment preview'}
            />

            <div className="flex justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => goToStep(4)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#262626] text-sm font-semibold text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> {isHi ? 'पीछे' : 'Back'}
              </button>
              <button
                type="button"
                onClick={handleSavePaymentAndNext}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-sm font-bold cursor-pointer"
              >
                {isHi ? 'आगे: पब्लिश करें' : 'Next: Publish'} <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 6 */}
        {step === 6 && activeCafe && (
          <div className="space-y-5">
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">
                {isHi ? 'Google Maps रिव्यू लिंक (वैकल्पिक)' : 'Google Maps Review Link (optional)'}
              </label>
              <input
                type="url"
                value={googleReviewLink}
                onChange={(e) => {
                  const val = e.target.value;
                  setGoogleReviewLink(val);
                  updateCafeSetup({ googleReviewLink: val.trim() || undefined });
                }}
                placeholder="https://g.page/r/your-cafe/review"
                className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white"
              />
              <p className="text-xs text-[#6B7280] mt-1">
                {isHi
                  ? 'यह लिंक सेशन पूरा होने के बाद खिलाड़ी को दिखाया जाता है और WhatsApp से भेजने के काम आता है।'
                  : 'Shown to players after a session ends and used in your WhatsApp review reminder button.'}
              </p>
            </div>

            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">
                {isHi ? 'कैंसिलेशन व रिफंड पॉलिसी' : 'Cancellation & Refund Policy'}
              </label>
              <textarea
                rows={2}
                value={cancellationPolicy}
                onChange={(e) => {
                  const val = e.target.value;
                  setCancellationPolicy(val);
                  updateCafeSetup({ cancellationPolicy: val });
                }}
                placeholder="Cancel at least 2 hours before the slot for a refund."
                className="w-full rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-2 text-xs">
              <p className="font-semibold text-white mb-2">
                {isHi ? 'लाइव होने से पहले चेकलिस्ट' : 'Checklist before going live'}
              </p>
              {checklist.map((item) => (
                <div key={item.label} className="flex items-center gap-2">
                  <span className={item.done ? 'text-[#10B981]' : 'text-[#F59E0B]'}>
                    {item.done ? '✓' : '○'}
                  </span>
                  <span className={item.done ? 'text-white' : 'text-[#9CA3AF]'}>{item.label}</span>
                </div>
              ))}
            </div>

            <div className="flex justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => goToStep(5)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#262626] text-sm font-semibold text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> {isHi ? 'पीछे' : 'Back'}
              </button>
              <button
                type="button"
                disabled={!allReady}
                onClick={handlePublish}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-sm font-bold hover:brightness-105 disabled:opacity-40 cursor-pointer"
              >
                <Rocket className="w-4 h-4" /> {isHi ? 'कैफे पब्लिश करें' : 'Publish cafe'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
