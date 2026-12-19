import React, { useState, useRef, useEffect, useMemo } from 'react';
import { X, MessageCircle, CheckCircle2, Clock, Upload, XCircle, AlertCircle, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Booking, Cafe, StationFoodItem, StationType } from '../../types';
import {
  addDaysISO,
  buildWhatsAppLink,
  compressImageFile,
  doesBookingOverlap,
  formatChargeUnitSuffix,
  formatHoldRemaining,
  formatHourLabel,
  formatINR,
  getEffectiveRateDetails,
  getISTNowParts,
  getStationTypeKey,
  getWorkingSlotStartHours,
  isBookingBlockingSlot,
  isTableStationType,
  validateBookingSlotTime,
} from '../../services/integrations';
import { UpiQrCard } from '../shared/UpiQrCard';

interface BookingFlowModalProps {
  cafe: Cafe;
  open: boolean;
  onClose: () => void;
}

interface TypeOption {
  key: string;
  type: StationType;
  customTypeName?: string;
  isTable: boolean;
  maxPlayersPerTable: number;
}

export const BookingFlowModal: React.FC<BookingFlowModalProps> = ({ cafe, open, onClose }) => {
  const { db, user, createBooking, attachPaymentScreenshot, saveUserPhone, openAuthModal, pushToast } = useApp();
  const cafeStations = db.stations.filter((s) => s.cafeId === cafe.id);

  const availableTypeOptions = useMemo<TypeOption[]>(() => {
    const map = new Map<string, TypeOption>();
    cafeStations.forEach((s) => {
      const key = getStationTypeKey(s.type, s.customTypeName);
      const existing = map.get(key);
      const maxP = s.playersPerTable || (isTableStationType(s.type) ? 4 : 1);
      if (!existing) {
        map.set(key, {
          key,
          type: s.type,
          customTypeName: s.type === 'Other' ? s.customTypeName?.trim() || undefined : undefined,
          isTable: isTableStationType(s.type),
          maxPlayersPerTable: maxP,
        });
      } else if (maxP > existing.maxPlayersPerTable) {
        existing.maxPlayersPerTable = maxP;
      }
    });
    return Array.from(map.values());
  }, [cafeStations]);

  const cafeMenu = db.menuItems.filter((m) => m.cafeId === cafe.id);

  // Real IST clock — refreshed every time popup opens and every 60s while open
  const [clockNow, setClockNow] = useState<number>(() => Date.now());
  const istNow = useMemo(() => getISTNowParts(clockNow), [clockNow]);
  const todayIST = istNow.dateISO;
  const tomorrowIST = useMemo(() => addDaysISO(todayIST, 1), [todayIST]);

  const [date, setDate] = useState<string>(() => getISTNowParts().dateISO);
  const [stationTypeKey, setStationTypeKey] = useState<string>(availableTypeOptions[0]?.key || 'PC');
  const [startHour, setStartHour] = useState<number | null>(null);
  const [seats, setSeats] = useState<number>(1);
  const [playersCount, setPlayersCount] = useState<string>('');
  const [durationHours, setDurationHours] = useState<number>(2);
  const [gameName, setGameName] = useState<string>('');
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [preOrder, setPreOrder] = useState<Record<string, number>>({});
  const [createdBookingId, setCreatedBookingId] = useState<string | null>(null);
  const [closedTodayNotice, setClosedTodayNotice] = useState<boolean>(false);
  const [slotError, setSlotError] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user?.name && !customerName) setCustomerName(user.name);
    if (user?.phone && !customerPhone) setCustomerPhone(user.phone);
  }, [user?.name, user?.phone]);

  // Refresh real device IST time on open & every 60 seconds while open
  useEffect(() => {
    if (!open) return;
    const refresh = () => setClockNow(Date.now());
    refresh();
    const id = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(id);
  }, [open]);

  // Keep date >= todayIST and auto-switch to tomorrow if cafe is closed for the rest of today
  useEffect(() => {
    if (!open) return;
    const freshNow = Date.now();
    const freshIST = getISTNowParts(freshNow);
    const todaySlots = getWorkingSlotStartHours(cafe.workingHours, durationHours);
    const hasBookableToday = todaySlots.some(
      (h) =>
        validateBookingSlotTime({
          workingHours: cafe.workingHours,
          dateISO: freshIST.dateISO,
          startHour: h,
          durationHours,
          nowMs: freshNow,
        }).ok
    );

    if (date < freshIST.dateISO) {
      if (hasBookableToday) {
        setDate(freshIST.dateISO);
        setClosedTodayNotice(false);
      } else {
        setDate(addDaysISO(freshIST.dateISO, 1));
        setClosedTodayNotice(true);
      }
      return;
    }

    if (date === freshIST.dateISO && !hasBookableToday) {
      setDate(addDaysISO(freshIST.dateISO, 1));
      setClosedTodayNotice(true);
    }
  }, [open, date, cafe.workingHours, durationHours, clockNow]);

  const activeOption: TypeOption =
    availableTypeOptions.find((o) => o.key === stationTypeKey) ||
    availableTypeOptions[0] || {
      key: 'PC',
      type: 'PC',
      isTable: false,
      maxPlayersPerTable: 1,
    };

  const activeTypeKey = activeOption.key;
  const activeType = activeOption.type;
  const isTable = activeOption.isTable;
  const unitNoun = isTable ? 'table' : 'seat';
  const unitNounPlural = isTable ? 'tables' : 'seats';
  const maxPlayersAllowed = activeOption.maxPlayersPerTable * seats;

  // Only slots inside cafe's working hours where chosen duration stays within closing time
  const slotHours = useMemo(
    () => getWorkingSlotStartHours(cafe.workingHours, durationHours),
    [cafe.workingHours, durationHours]
  );

  // Live availability checking confirmed, arrived, active 30m pending holds (both bookings & public slotHolds), and maintenance
  const getFreeStationsForSlot = (targetDate: string, hr: number, dur: number, tpKey: string, checkNowMs: number) => {
    const stationsOfType = cafeStations.filter((s) => getStationTypeKey(s.type, s.customTypeName) === tpKey);
    return stationsOfType.filter((st) => {
      if (st.status === 'maintenance' && targetDate === getISTNowParts(checkNowMs).dateISO) return false;
      const bookingConflict = db.bookings.some(
        (b) =>
          b.cafeId === cafe.id &&
          b.stationIds.includes(st.id) &&
          isBookingBlockingSlot(b, checkNowMs) &&
          doesBookingOverlap(b, targetDate, hr, dur)
      );
      const holdConflict = db.slotHolds.some(
        (h) =>
          h.cafeId === cafe.id &&
          h.stationIds.includes(st.id) &&
          isBookingBlockingSlot(h as unknown as Booking, checkNowMs) &&
          doesBookingOverlap(h as unknown as Booking, targetDate, hr, dur)
      );
      return !bookingConflict && !holdConflict;
    });
  };

  // Auto-select first valid & available slot whenever current startHour is missing/invalid
  useEffect(() => {
    if (!open || createdBookingId) return;
    const checkValid = (h: number | null) => {
      if (h === null || !slotHours.includes(h)) return false;
      const timeOk = validateBookingSlotTime({
        workingHours: cafe.workingHours,
        dateISO: date,
        startHour: h,
        durationHours,
        nowMs: clockNow,
      }).ok;
      if (!timeOk) return false;
      return getFreeStationsForSlot(date, h, durationHours, activeTypeKey, clockNow).length >= seats;
    };

    if (!checkValid(startHour)) {
      const firstValid = slotHours.find((h) => checkValid(h)) ?? null;
      setStartHour(firstValid);
    }
  }, [open, createdBookingId, slotHours, date, durationHours, activeTypeKey, seats, clockNow, db.bookings, startHour, cafe.workingHours]);

  if (!open) return null;

  const selectedFreeStations =
    startHour !== null ? getFreeStationsForSlot(date, startHour, durationHours, activeTypeKey, clockNow) : [];
  const selectedTimeCheck =
    startHour !== null
      ? validateBookingSlotTime({
          workingHours: cafe.workingHours,
          dateISO: date,
          startHour,
          durationHours,
          nowMs: clockNow,
        })
      : { ok: false as const };

  const rateDetails =
    startHour !== null
      ? getEffectiveRateDetails(cafe, activeType, date, startHour, activeOption.customTypeName)
      : { rate: 0, label: 'Unset', chargeUnit: 'per_hour' as const, framePrice: undefined };

  const { rate, label: rateLabel, chargeUnit, framePrice } = rateDetails;
  const effectiveUnitRate = chargeUnit === 'per_frame' ? framePrice ?? rate : rate;
  const unitSuffix = formatChargeUnitSuffix(chargeUnit);

  const preOrderItems: StationFoodItem[] = Object.entries(preOrder)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => {
      const m = cafeMenu.find((item) => item.id === id);
      if (!m) return null;
      return { itemId: id, name: m.name, qty, price: m.price };
    })
    .filter((x): x is StationFoodItem => Boolean(x));
  const foodTotal = preOrderItems.reduce((s, i) => s + i.price * i.qty, 0);

  const gamingTotal =
    chargeUnit === 'per_frame'
      ? effectiveUnitRate * seats
      : chargeUnit === 'per_minute'
      ? rate * durationHours * 60 * seats
      : rate * seats * durationHours;

  const totalAmount = Math.round(gamingTotal + foodTotal);

  const createdBooking: Booking | undefined = createdBookingId
    ? db.bookings.find((b) => b.id === createdBookingId)
    : undefined;

  const handleDateChange = (nextDate: string) => {
    setSlotError('');
    const freshIST = getISTNowParts(Date.now());
    if (!nextDate || nextDate < freshIST.dateISO) {
      setDate(freshIST.dateISO);
      setSlotError('Cannot select a past date.');
      return;
    }
    if (nextDate === freshIST.dateISO) {
      const todaySlots = getWorkingSlotStartHours(cafe.workingHours, durationHours);
      const hasOpen = todaySlots.some(
        (h) =>
          validateBookingSlotTime({
            workingHours: cafe.workingHours,
            dateISO: freshIST.dateISO,
            startHour: h,
            durationHours,
            nowMs: Date.now(),
          }).ok
      );
      if (!hasOpen) {
        setClosedTodayNotice(true);
        setDate(addDaysISO(freshIST.dateISO, 1));
        return;
      }
      setClosedTodayNotice(false);
    } else {
      setClosedTodayNotice(false);
    }
    setDate(nextDate);
  };

  const handleConfirmSlot = (e: React.FormEvent) => {
    e.preventDefault();
    setSlotError('');

    // Real-time re-check against device IST clock at the moment "Reserve & Pay" is pressed
    const freshNow = Date.now();
    setClockNow(freshNow);

    if (startHour === null) {
      setSlotError('Please select an available time slot.');
      return;
    }

    const timeCheck = validateBookingSlotTime({
      workingHours: cafe.workingHours,
      dateISO: date,
      startHour,
      durationHours,
      nowMs: freshNow,
    });
    if (!timeCheck.ok) {
      const msg =
        timeCheck.reason === 'past_date'
          ? 'Cannot book a date in the past.'
          : timeCheck.reason === 'passed'
          ? 'This slot has already passed. Pick a later time.'
          : timeCheck.reason === 'within_lead'
          ? 'This slot starts within 15 minutes. Pick a later slot so you have time to reach.'
          : timeCheck.reason === 'exceeds_closing'
          ? 'Selected duration runs past closing time. Pick an earlier slot or shorter duration.'
          : 'Selected slot is outside working hours.';
      setSlotError(msg);
      pushToast(msg, 'danger');
      return;
    }

    const freshFree = getFreeStationsForSlot(date, startHour, durationHours, activeTypeKey, freshNow);
    if (freshFree.length < seats) {
      const msg = `Only ${freshFree.length} ${activeTypeKey} ${unitNoun}(s) free in this slot now. Please choose another slot.`;
      setSlotError(msg);
      pushToast(msg, 'danger');
      return;
    }

    if (!user) {
      pushToast('Please continue with Google to complete your booking.', 'warning');
      openAuthModal('player');
      return;
    }

    const cleanedPhone = customerPhone.replace(/\D/g, '').slice(-10);
    if (!customerName.trim() || cleanedPhone.length < 10) {
      setSlotError('Enter your name and a valid 10-digit phone number (needed for cafe contact & WhatsApp updates).');
      return;
    }

    const parsedPlayers = isTable && playersCount.trim() ? Number(playersCount) : undefined;
    if (parsedPlayers !== undefined && (!Number.isFinite(parsedPlayers) || parsedPlayers < 1 || parsedPlayers > maxPlayersAllowed)) {
      setSlotError(`Enter between 1 and ${maxPlayersAllowed} players for ${seats} ${seats > 1 ? unitNounPlural : unitNoun}.`);
      return;
    }

    void saveUserPhone(cleanedPhone);

    const assignedIds = freshFree.slice(0, seats).map((s) => s.id);
    const created = createBooking({
      cafeId: cafe.id,
      cafeOwnerId: cafe.ownerId,
      userId: user.id,
      customerEmail: user.email || undefined,
      customerName: customerName.trim(),
      customerPhone: cleanedPhone,
      stationType: activeType,
      customStationType: activeOption.customTypeName,
      stationIds: assignedIds,
      seats,
      playersCount: parsedPlayers,
      date,
      startHour,
      durationHours,
      chargeUnit,
      framePrice: chargeUnit === 'per_frame' ? effectiveUnitRate : undefined,
      gameName: !isTable && gameName ? gameName : undefined,
      totalAmount,
      paidFullAmount: totalAmount,
      paymentMode: 'UPI',
      status: 'pending_payment',
      source: 'online',
      preOrderItems,
    });

    if (!created) {
      setSlotError('Could not reserve this slot. It may have just passed or been taken.');
      return;
    }
    setCreatedBookingId(created.id);
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !createdBooking) return;
    setUploading(true);
    try {
      const compressed = await compressImageFile(file, 900, 0.72);
      attachPaymentScreenshot(createdBooking.id, compressed);
    } catch {
      pushToast('Could not read image file. Please try another screenshot.', 'warning');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const createdTypeLabel = createdBooking
    ? getStationTypeKey(createdBooking.stationType, createdBooking.customStationType)
    : '';
  const createdUnitLabel =
    createdBooking && isTableStationType(createdBooking.stationType)
      ? createdBooking.seats > 1
        ? 'tables'
        : 'table'
      : createdBooking && createdBooking.seats > 1
      ? 'seats'
      : 'seat';

  const squadInviteMsg = createdBooking
    ? `Squad up! I booked ${createdBooking.seats} ${createdTypeLabel} ${createdUnitLabel} at ${cafe.name} (${cafe.area}).\nBooking ID: ${createdBooking.id}\nWhen: ${createdBooking.date} at ${formatHourLabel(
        createdBooking.startHour
      )} for ${createdBooking.durationHours}h.${cafe.mapLink ? `\nMap: ${cafe.mapLink}` : ''}`
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-2xl border border-[#262626] bg-[#121212] p-5 sm:p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-xl font-bold text-[#FFFFFF]">
              {createdBooking ? `Booking ${createdBooking.id}` : `Book at ${cafe.name}`}
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-0.5">
              {createdBooking
                ? 'Pay the full booking amount via UPI with your Booking ID in the note, then upload the screenshot'
                : `${cafe.workingHours} · IST time ${formatHourLabel(istNow.hour + istNow.minute / 60)}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreatedBookingId(null);
              setSlotError('');
              onClose();
            }}
            className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdBooking ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#6B7280]">Booking Status (updates live)</p>
                <p
                  className={`inline-flex items-center gap-1.5 text-sm font-bold mt-1 ${
                    createdBooking.status === 'confirmed' || createdBooking.status === 'arrived'
                      ? 'text-[#10B981]'
                      : createdBooking.status === 'refunded'
                      ? 'text-[#A78BFA]'
                      : createdBooking.status === 'rejected' || createdBooking.status === 'cancelled'
                      ? 'text-[#EF4444]'
                      : 'text-[#F59E0B]'
                  }`}
                >
                  {createdBooking.status === 'confirmed' || createdBooking.status === 'arrived' ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : createdBooking.status === 'rejected' || createdBooking.status === 'cancelled' ? (
                    <XCircle className="w-4 h-4" />
                  ) : (
                    <Clock className="w-4 h-4" />
                  )}
                  {createdBooking.status === 'pending_payment'
                    ? `Pending payment check (${formatHoldRemaining(createdBooking, clockNow)} hold)`
                    : createdBooking.status === 'confirmed'
                    ? 'Confirmed'
                    : createdBooking.status === 'arrived'
                    ? 'Arrived (Session live)'
                    : createdBooking.status === 'rejected'
                    ? 'Rejected'
                    : createdBooking.status === 'refunded'
                    ? 'Refunded'
                    : createdBooking.status}
                </p>
              </div>
              <span className="font-mono font-bold text-lg text-[#FF8A00]">{createdBooking.id}</span>
            </div>

            <UpiQrCard
              upiId={cafe.upiId}
              payeeName={cafe.name}
              amount={createdBooking.totalAmount}
              note={createdBooking.id}
              qrImage={cafe.paymentQrImage}
              label="Full amount to pay via UPI"
            />

            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Your {createdUnitLabel} {createdBooking.seats > 1 ? 'are' : 'is'} temporarily held for{' '}
              <strong>30 minutes</strong> while payment is checked. Write{' '}
              <strong className="font-mono text-[#FFFFFF]">{createdBooking.id}</strong> in your UPI payment note, then
              upload the screenshot below. The owner will verify payment in their bank/UPI app before confirming.
            </p>

            {cafe.cancellationPolicy?.trim() && (
              <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[#9CA3AF]">
                <ShieldCheck className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#FFFFFF]">Cancellation & refund policy: </span>
                  {cafe.cancellationPolicy}
                </div>
              </div>
            )}

            {/* Payment Screenshot Upload */}
            <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleScreenshotUpload}
                className="hidden"
              />
              {createdBooking.paymentScreenshot ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#10B981] font-semibold">Screenshot uploaded</span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[#22D3EE] hover:underline cursor-pointer"
                    >
                      Replace image
                    </button>
                  </div>
                  <img
                    src={createdBooking.paymentScreenshot}
                    alt="Uploaded payment proof"
                    className="w-full max-h-60 object-contain rounded-lg border border-[#262626] bg-[#121212]"
                  />
                  <p className="text-[11px] text-[#6B7280]">
                    Status stays <span className="text-[#F59E0B] font-semibold">Pending payment check</span> until the
                    owner confirms receipt in their bank/UPI app.
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-dashed border-[#FF8A00]/60 bg-[#121212] text-[#FF8A00] text-xs font-bold hover:bg-[#1A1A1A] cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" />
                  {uploading ? 'Compressing screenshot...' : 'Upload payment screenshot'}
                </button>
              )}
            </div>

            {/* Squad Invite Share on WhatsApp */}
            <div className="pt-2 border-t border-[#262626] flex flex-col sm:flex-row gap-2">
              <a
                href={buildWhatsAppLink('', squadInviteMsg)}
                target="_blank"
                rel="noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#10B981] text-[#0A0A0A] text-xs font-bold hover:brightness-95"
              >
                <MessageCircle className="w-4 h-4" /> Invite Squad on WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  setCreatedBookingId(null);
                  setSlotError('');
                  onClose();
                }}
                className="py-2.5 px-4 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs font-semibold text-[#FFFFFF] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : availableTypeOptions.length === 0 ? (
          <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-8 text-center text-xs text-[#9CA3AF]">
            This cafe has not added any stations yet.
          </div>
        ) : (
          <form onSubmit={handleConfirmSlot} className="space-y-4">
            {closedTodayNotice && (
              <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 flex items-start gap-2.5 text-xs text-[#FDE68A]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" />
                <span>
                  Cafe is closed for today. Pick another date.{' '}
                  {date === tomorrowIST && <strong className="text-[#FFFFFF]">(Showing tomorrow: {tomorrowIST})</strong>}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Date</label>
                <input
                  type="date"
                  value={date}
                  min={todayIST}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Station Type</label>
                <select
                  value={activeTypeKey}
                  onChange={(e) => {
                    setSlotError('');
                    setStationTypeKey(e.target.value);
                    setPlayersCount('');
                    setGameName('');
                  }}
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                >
                  {availableTypeOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.key}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className={`grid gap-3 ${isTable ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`}>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">
                  {isTable ? 'Tables' : 'Seats Together (1–10 squad)'}
                </label>
                <select
                  value={seats}
                  onChange={(e) => {
                    setSlotError('');
                    setSeats(Number(e.target.value));
                  }}
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <option key={n} value={n}>
                      {n} {n > 1 ? unitNounPlural : unitNoun}
                    </option>
                  ))}
                </select>
              </div>
              {isTable && (
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1">
                    Players (optional, max {maxPlayersAllowed})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={maxPlayersAllowed}
                    value={playersCount}
                    onChange={(e) => setPlayersCount(e.target.value)}
                    placeholder={`Up to ${maxPlayersAllowed}`}
                    className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Duration</label>
                <select
                  value={durationHours}
                  onChange={(e) => {
                    setSlotError('');
                    setDurationHours(Number(e.target.value));
                  }}
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
                >
                  {[1, 2, 3, 4, 5].map((d) => (
                    <option key={d} value={d}>
                      {d} hour{d > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Free Time Slots (Real IST time + working hours) */}
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1.5">
                Pick Free Time Slot{' '}
                {startHour !== null && selectedTimeCheck.ok
                  ? `(${selectedFreeStations.length} ${activeTypeKey} ${
                      selectedFreeStations.length === 1 ? unitNoun : unitNounPlural
                    } free at ${formatHourLabel(startHour)})`
                  : ''}
              </label>
              {slotHours.length === 0 ? (
                <div className="rounded-lg border border-[#262626] bg-[#0A0A0A] p-4 text-xs text-[#9CA3AF] text-center">
                  No slots fit {durationHours}h within the cafe&apos;s working hours ({cafe.workingHours}).
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-52 overflow-y-auto pr-1">
                  {slotHours.map((h) => {
                    const timeStatus = validateBookingSlotTime({
                      workingHours: cafe.workingHours,
                      dateISO: date,
                      startHour: h,
                      durationHours,
                      nowMs: clockNow,
                    });
                    const freeCount = getFreeStationsForSlot(date, h, durationHours, activeTypeKey, clockNow).length;
                    const isPassed = !timeStatus.ok && timeStatus.reason === 'passed';
                    const isSoon = !timeStatus.ok && timeStatus.reason === 'within_lead';
                    const canBook = timeStatus.ok && freeCount >= seats;
                    const selected = startHour === h && canBook;

                    return (
                      <button
                        key={h}
                        type="button"
                        disabled={!canBook}
                        onClick={() => {
                          setSlotError('');
                          setStartHour(h);
                        }}
                        className={`py-2 px-1.5 rounded-lg border text-[11px] font-mono cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                          selected
                            ? 'border-[#FF8A00] bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold'
                            : isPassed || isSoon
                            ? 'border-[#262626] bg-[#0A0A0A]/60 text-[#6B7280]'
                            : 'border-[#262626] bg-[#0A0A0A] text-[#FFFFFF] hover:border-[#FF8A00]/60'
                        }`}
                      >
                        <div>{formatHourLabel(h)}</div>
                        <div className={`text-[9px] mt-0.5 ${selected ? 'text-[#0A0A0A]/80' : isPassed ? 'text-[#EF4444]/80' : isSoon ? 'text-[#F59E0B]/80' : 'text-[#6B7280]'}`}>
                          {isPassed ? 'Passed' : isSoon ? 'Too soon' : freeCount === 0 ? 'Booked' : `${freeCount} free`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {slotError && (
              <div className="rounded-lg border border-[#EF4444]/50 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">
                {slotError}
              </div>
            )}

            {/* Optional Game Picker (hidden for Snooker & Pool tables) */}
            {!isTable && cafe.games.length > 0 && (
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Game (optional)</label>
                <select
                  value={gameName}
                  onChange={(e) => setGameName(e.target.value)}
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                >
                  <option value="">Choose later at cafe</option>
                  {cafe.games.map((g) => (
                    <option key={g.id} value={g.name}>
                      {g.name} ({g.platform})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Player Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Your name"
                className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                required
              />
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="10-digit phone"
                className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
                required
              />
            </div>

            {/* Optional Food Pre-order */}
            {cafeMenu.length > 0 && (
              <div>
                <p className="text-xs text-[#9CA3AF] mb-1.5">Optional Food Pre-Order</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-32 overflow-y-auto pr-1">
                  {cafeMenu.slice(0, 6).map((item) => {
                    const qty = preOrder[item.id] || 0;
                    return (
                      <div key={item.id} className="flex items-center justify-between rounded-lg border border-[#262626] bg-[#0A0A0A] px-2.5 py-2 text-xs">
                        <div className="min-w-0">
                          <p className="text-[#FFFFFF] truncate">{item.name}</p>
                          <p className="text-[11px] font-mono text-[#6B7280]">{formatINR(item.price)}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreOrder({ ...preOrder, [item.id]: Math.max(0, qty - 1) })}
                            className="w-6 h-6 rounded border border-[#262626] text-[#FFFFFF] cursor-pointer"
                          >
                            −
                          </button>
                          <span className="font-mono w-4 text-center">{qty}</span>
                          <button
                            type="button"
                            onClick={() => setPreOrder({ ...preOrder, [item.id]: qty + 1 })}
                            className="w-6 h-6 rounded bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cancellation Policy before payment */}
            {cafe.cancellationPolicy?.trim() && (
              <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#9CA3AF]">
                <ShieldCheck className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#FFFFFF]">Cancellation & refund policy</p>
                  <p className="text-[11px] mt-0.5 leading-relaxed">{cafe.cancellationPolicy}</p>
                </div>
              </div>
            )}

            {/* Summary */}
            <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-[#9CA3AF]">
                <span>
                  {chargeUnit === 'per_frame'
                    ? `${seats} ${seats > 1 ? unitNounPlural : unitNoun} × ${activeTypeKey} (${rateLabel} ${formatINR(effectiveUnitRate)}${unitSuffix})`
                    : `${seats} × ${activeTypeKey} × ${durationHours}h (${rateLabel} ${formatINR(effectiveUnitRate)}${unitSuffix})`}
                </span>
                <span className="font-mono text-[#FFFFFF]">{formatINR(gamingTotal)}</span>
              </div>
              {foodTotal > 0 && (
                <div className="flex justify-between text-[#9CA3AF]">
                  <span>Food Pre-Order</span>
                  <span className="font-mono text-[#FFFFFF]">{formatINR(foodTotal)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#262626] font-bold text-sm text-[#FFFFFF]">
                <span>Full Booking Total</span>
                <span className="font-mono text-[#FF8A00]">{formatINR(totalAmount)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={startHour === null || !selectedTimeCheck.ok || selectedFreeStations.length < seats}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold text-sm hover:brightness-95 disabled:opacity-40 cursor-pointer"
            >
              {startHour === null || !selectedTimeCheck.ok
                ? 'Select an available time slot'
                : selectedFreeStations.length < seats
                ? `Only ${selectedFreeStations.length} ${unitNoun}(s) free in this slot`
                : `Reserve & Pay ${formatINR(totalAmount)}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

