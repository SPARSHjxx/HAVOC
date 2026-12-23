import React, { useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Plus,
  ArrowLeftRight,
  MessageCircle,
  QrCode,
  Volume2,
  VolumeX,
  Wrench,
  FastForward,
  Utensils,
  X,
  AlertTriangle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '../../context/AppContext';
import { BillingMode, BillingUnit, Booking, Station } from '../../types';
import {
  buildWhatsAppLink,
  formatChargeUnitSuffix,
  formatDuration,
  formatHourLabel,
  formatINR,
  getEffectiveRateDetails,
  getISTNowParts,
  getStationTypeKey,
  isTableStationType,
} from '../../services/integrations';

interface LiveStationGridProps {
  onOpenWalkIn: (stationId?: string) => void;
  onSendToBilling: (stationId: string) => void;
  onManageStations?: () => void;
}

export const LiveStationGrid: React.FC<LiveStationGridProps> = ({
  onOpenWalkIn,
  onSendToBilling,
  onManageStations,
}) => {
  const {
    db,
    now,
    activeCafe,
    soundMuted,
    setSoundMuted,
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
    startSessionFromBooking,
    updateBookingStatus,
    reassignBookingStation,
    pushToast,
  } = useApp();

  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [startTarget, setStartTarget] = useState<Station | null>(null);
  const [moveTarget, setMoveTarget] = useState<Station | null>(null);
  const [qrTarget, setQrTarget] = useState<Station | null>(null);
  const [foodTarget, setFoodTarget] = useState<Station | null>(null);
  const [moveBookingTarget, setMoveBookingTarget] = useState<Booking | null>(null);

  // Start modal state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [playersCount, setPlayersCount] = useState(2);
  const [billingMode, setBillingMode] = useState<BillingMode>('prepaid');
  const [billingUnit, setBillingUnit] = useState<BillingUnit>('hourly');
  const [prepaidMinutes, setPrepaidMinutes] = useState(60);

  const cafeStations = activeCafe ? db.stations.filter((s) => s.cafeId === activeCafe.id) : [];
  const availableTypeKeys = Array.from(new Set(cafeStations.map((s) => getStationTypeKey(s.type, s.customTypeName))));
  const filtered =
    typeFilter === 'ALL'
      ? cafeStations
      : cafeStations.filter((s) => getStationTypeKey(s.type, s.customTypeName) === typeFilter);
  const freeStations = cafeStations.filter(
    (s) => !s.session && s.status !== 'running' && s.status !== 'paused' && s.status !== 'maintenance'
  );
  const menu = activeCafe ? db.menuItems.filter((m) => m.cafeId === activeCafe.id) : [];

  if (!activeCafe) return null;

  const istNow = getISTNowParts(now);
  const todayConfirmedBookings = db.bookings.filter(
    (b) =>
      b.cafeId === activeCafe.id &&
      b.date === istNow.dateISO &&
      b.status === 'confirmed' &&
      b.source !== 'blocked'
  );
  const getConfirmedBookingForStation = (stId: string) =>
    todayConfirmedBookings
      .filter((b) => b.stationIds.includes(stId))
      .sort((a, b) => a.startHour - b.startHour)[0];

  const getTimerStats = (st: Station) => {
    if (!st.session) return null;
    const effectiveNow = st.status === 'paused' && st.session.pausedAt ? st.session.pausedAt : now;
    const elapsedMs = Math.max(0, effectiveNow - st.session.startedAt - st.session.totalPausedMs);
    const elapsedMin = elapsedMs / 60000;
    const plannedEnd =
      st.session.plannedEndAt ??
      st.session.startedAt + st.session.totalPausedMs + st.session.prepaidMinutes * 60 * 1000;
    const remainingMs = st.session.billingMode === 'prepaid' ? plannedEnd - effectiveNow : null;
    const remainingMin = remainingMs !== null ? remainingMs / 60000 : null;
    const isTimeUp = remainingMs !== null && remainingMs <= 0 && st.status === 'running';
    const isWarn5 = remainingMin !== null && remainingMin > 0 && remainingMin <= 5 && st.status === 'running';
    const isWarn10 = remainingMin !== null && remainingMin > 5 && remainingMin <= 10 && st.status === 'running';

    const unit = st.session.chargeUnit || (st.session.billingUnit === 'per_minute' ? 'per_minute' : 'per_hour');
    const gamingCharge =
      unit === 'per_frame'
        ? (st.session.framesPlayed || 1) * (st.session.framePrice || st.session.hourlyRate)
        : unit === 'per_minute'
        ? st.session.billingMode === 'prepaid'
          ? Math.max(st.session.prepaidMinutes, elapsedMin) * st.session.hourlyRate
          : elapsedMin * st.session.hourlyRate
        : st.session.billingMode === 'prepaid'
        ? (st.session.prepaidMinutes / 60) * st.session.hourlyRate
        : Math.max(0.5, Math.ceil(elapsedMin / 30) * 0.5) * st.session.hourlyRate;
    const foodCharge = st.session.foodItems.reduce((sum, i) => sum + i.price * i.qty, 0);

    return { elapsedMs, remainingMs, isTimeUp, isWarn5, isWarn10, gamingCharge, foodCharge, unit };
  };

  const handleOpenStart = (st: Station) => {
    const rateInfo = getEffectiveRateDetails(activeCafe, st.type, istNow.dateISO, istNow.hour, st.customTypeName);
    setStartTarget(st);
    setCustomerName('');
    setCustomerPhone('');
    setPlayersCount(Math.min(2, st.playersPerTable || 4));
    setBillingMode(rateInfo.chargeUnit === 'per_frame' ? 'open' : 'prepaid');
    setBillingUnit(rateInfo.chargeUnit === 'per_minute' ? 'per_minute' : 'hourly');
    setPrepaidMinutes(60);
  };

  const handleConfirmStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startTarget) return;
    const rateInfo = getEffectiveRateDetails(
      activeCafe,
      startTarget.type,
      istNow.dateISO,
      istNow.hour,
      startTarget.customTypeName
    );
    startStation(startTarget.id, {
      customerName: customerName.trim() || 'Walk-in Player',
      customerPhone: customerPhone.trim() || undefined,
      billingMode,
      billingUnit,
      chargeUnit: rateInfo.chargeUnit,
      framePrice: rateInfo.framePrice,
      playersCount: isTableStationType(startTarget.type) ? playersCount : undefined,
      prepaidMinutes,
    });
    setStartTarget(null);
  };

  const counts = {
    free: cafeStations.filter((s) => s.status === 'free').length,
    running: cafeStations.filter((s) => s.status === 'running').length,
    paused: cafeStations.filter((s) => s.status === 'paused').length,
    booked: cafeStations.filter((s) => s.status === 'booked').length,
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">Live Station Counter Grid</h1>
          <p className="text-xs text-[#9CA3AF] mt-1 tabular-nums">
            {counts.running} running · {counts.free} free · {counts.paused} paused · {counts.booked} booked
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#121212] border border-[#262626]">
            {['ALL', ...availableTypeKeys].map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setTypeFilter(tp)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  typeFilter === tp ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF] hover:text-[#FFFFFF]'
                }`}
              >
                {tp === 'ALL' ? 'All' : tp}
              </button>
            ))}
          </div>
          {onManageStations && (
            <button
              type="button"
              onClick={onManageStations}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#262626] bg-[#121212] text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer whitespace-nowrap"
            >
              Manage Stations
            </button>
          )}
          <button
            type="button"
            onClick={() => setSoundMuted(!soundMuted)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#262626] bg-[#121212] text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer whitespace-nowrap"
          >
            {soundMuted ? <VolumeX className="w-3.5 h-3.5 text-[#EF4444]" /> : <Volume2 className="w-3.5 h-3.5 text-[#FF8A00]" />}
            {soundMuted ? 'Alerts Muted' : 'Sound On'}
          </button>
          <button
            type="button"
            onClick={() => onOpenWalkIn()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white hover:brightness-95 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Walk-In / Block
          </button>
        </div>
      </div>

      {/* Station Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#262626] bg-[#121212] py-14 text-center text-sm text-[#9CA3AF]">
          No stations added yet. Add stations from Manage Stations.
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
        {filtered.map((st) => {
          const stats = getTimerStats(st);
          const isTimeUp = Boolean(stats?.isTimeUp);
          const isWarn = Boolean(stats?.isWarn5 || stats?.isWarn10);
          const bookedToday = getConfirmedBookingForStation(st.id);
          const hasOccupiedConflict = Boolean(
            st.session &&
              bookedToday &&
              istNow.minutesFromMidnight >= Math.round(bookedToday.startHour * 60) - 5 &&
              istNow.minutesFromMidnight < Math.round((bookedToday.startHour + bookedToday.durationHours) * 60)
          );

          const cardBorder = isTimeUp
            ? 'animate-timeup border-[#EF4444]'
            : isWarn
            ? 'border-[#F59E0B] bg-[#121212]'
            : st.status === 'running'
            ? 'border-[#FF8A00]/60 bg-[#121212]'
            : st.status === 'paused'
            ? 'border-[#F59E0B]/50 bg-[#121212]'
            : st.status === 'booked'
            ? 'border-[#22D3EE]/50 bg-[#121212]'
            : st.status === 'maintenance'
            ? 'border-[#EF4444]/40 bg-[#121212]/70'
            : 'border-[#262626] bg-[#121212]';

          const statusTextColor = isTimeUp
            ? 'text-[#EF4444]'
            : st.status === 'running'
            ? 'text-[#FF8A00]'
            : st.status === 'paused'
            ? 'text-[#F59E0B]'
            : st.status === 'booked'
            ? 'text-[#22D3EE]'
            : st.status === 'maintenance'
            ? 'text-[#EF4444]'
            : 'text-[#10B981]';

          const waMessage = st.session
            ? `Hi ${st.session.customerName}, your gaming time on ${st.code} at ${activeCafe.name} is over. Want to extend? Reply YES.`
            : '';

          return (
            <div key={st.id} className={`rounded-xl border ${cardBorder} p-4 flex flex-col justify-between gap-3 transition-colors`}>
              {/* Top Row */}
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display font-bold text-base text-[#FFFFFF]">{st.label || st.code}</h3>
                      <span className="text-xs text-[#6B7280]">{getStationTypeKey(st.type, st.customTypeName)}</span>
                    </div>
                    <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
                      {(() => {
                        const r = getEffectiveRateDetails(activeCafe, st.type, istNow.dateISO, istNow.hour, st.customTypeName);
                        const val = r.chargeUnit === 'per_frame' ? (r.framePrice || r.rate) : r.rate;
                        return `${formatINR(val || st.hourlyRate)}${formatChargeUnitSuffix(r.chargeUnit)}`;
                      })()}
                      {isTableStationType(st.type) ? ` · Table (up to ${st.playersPerTable || 4}p)` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold capitalize ${statusTextColor}`}>
                      {isTimeUp ? "Time's Up!" : st.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQrTarget(st)}
                      title="Seat QR food order code"
                      className="p-1.5 rounded-md border border-[#262626] text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Alert Banner inside card */}
                {isTimeUp && st.session && (
                  <div className="mt-3 rounded-lg bg-[#EF4444]/20 border border-[#EF4444]/60 px-3 py-2 text-xs text-[#FECACA] space-y-2">
                    <p className="font-bold">TIME'S UP — Session ended</p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => extendStation(st.id, 30)}
                        className="px-2.5 py-1 rounded bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold text-[11px] cursor-pointer"
                      >
                        +30 min
                      </button>
                      {st.session.customerPhone && (
                        <a
                          href={buildWhatsAppLink(st.session.customerPhone, waMessage)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#10B981] text-[#0A0A0A] font-bold text-[11px]"
                        >
                          <MessageCircle className="w-3 h-3" />
                          Notify WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {!isTimeUp && isWarn && st.session && (
                  <div className="mt-3 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/50 px-3 py-2 text-xs text-[#FDE68A] flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {stats?.isWarn5 ? 'Under 5 mins left!' : 'Under 10 mins left'}
                    </span>
                    <button
                      type="button"
                      onClick={() => extendStation(st.id, 30)}
                      className="px-2 py-1 rounded bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold text-[11px] whitespace-nowrap cursor-pointer"
                    >
                      Extend +30m
                    </button>
                  </div>
                )}

                {/* Player Extend Request */}
                {st.session?.extendRequestedMinutes && (
                  <div className="mt-2 rounded-lg bg-[#22D3EE]/10 border border-[#22D3EE]/40 px-3 py-1.5 text-[11px] text-[#CFFAFE] flex items-center justify-between">
                    <span>Player asked +{st.session.extendRequestedMinutes}m</span>
                    <button
                      type="button"
                      onClick={() => extendStation(st.id, st.session!.extendRequestedMinutes!)}
                      className="font-bold underline cursor-pointer"
                    >
                      Approve
                    </button>
                  </div>
                )}

                {/* Conflict warning when occupied station's booked time begins */}
                {hasOccupiedConflict && bookedToday && (
                  <div className="mt-3 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/60 px-3 py-2 text-xs text-[#FDE68A] space-y-1.5">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                      Booked slot started for {bookedToday.customerName} ({formatHourLabel(bookedToday.startHour)})
                    </p>
                    <button
                      type="button"
                      onClick={() => setMoveBookingTarget(bookedToday)}
                      className="px-2.5 py-1 rounded bg-[#F59E0B] text-[#0A0A0A] font-bold text-[11px] cursor-pointer"
                    >
                      Move to Free Station
                    </button>
                  </div>
                )}

                {/* Active Session Body */}
                {st.session && stats ? (
                  <div className="mt-3 pt-3 border-t border-[#262626] space-y-2.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold text-[#FFFFFF] truncate block">{st.session.customerName}</span>
                        {(st.session.gameName || st.session.bookingId) && (
                          <span className="text-[10px] text-[#22D3EE] truncate block">
                            {[st.session.bookingId, st.session.gameName].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                      <span className="text-[#6B7280] text-[11px] shrink-0">
                        {st.session.billingMode === 'prepaid' ? `${st.session.prepaidMinutes}m prepaid` : 'Open play'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-[#0A0A0A] px-2.5 py-2 border border-[#262626]">
                        <p className="text-[10px] text-[#6B7280]">Elapsed</p>
                        <p className="font-mono font-bold tabular-nums text-[#FFFFFF] text-sm">
                          {formatDuration(stats.elapsedMs)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#0A0A0A] px-2.5 py-2 border border-[#262626]">
                        <p className="text-[10px] text-[#6B7280]">
                          {stats.remainingMs !== null ? 'Remaining' : 'Running bill'}
                        </p>
                        <p
                          className={`font-mono font-bold tabular-nums text-sm ${
                            isTimeUp ? 'text-[#EF4444]' : isWarn ? 'text-[#F59E0B]' : 'text-[#FF8A00]'
                          }`}
                        >
                          {stats.remainingMs !== null
                            ? stats.remainingMs <= 0
                              ? '00:00'
                              : formatDuration(stats.remainingMs)
                            : formatINR(stats.gamingCharge + stats.foodCharge)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#9CA3AF] tabular-nums">
                      <span>Game {formatINR(stats.gamingCharge)} · Food {formatINR(stats.foodCharge)}</span>
                      <span className="font-mono font-semibold text-[#FFFFFF]">
                        {formatINR(stats.gamingCharge + stats.foodCharge)}
                      </span>
                    </div>

                    {st.session.paidInFull && st.session.paidInFull > 0 ? (
                      <p className="text-[11px] font-semibold text-[#10B981]">
                        Paid in full: {formatINR(st.session.paidInFull)}
                      </p>
                    ) : null}

                    {stats.unit === 'per_frame' && (
                      <div className="flex items-center justify-between rounded-lg border border-[#262626] bg-[#0A0A0A] px-2.5 py-1.5 text-xs">
                        <span className="text-[#9CA3AF]">
                          Frames played: <strong className="text-white font-mono">{st.session.framesPlayed || 1}</strong>
                        </span>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => incrementStationFrame(st.id, -1)}
                            className="w-6 h-6 rounded border border-[#262626] bg-[#1A1A1A] text-white font-bold cursor-pointer"
                          >
                            −
                          </button>
                          <button
                            type="button"
                            onClick={() => incrementStationFrame(st.id, 1)}
                            className="w-6 h-6 rounded bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Demo Alert Tester (fast-forward timer) */}
                    {st.session.billingMode === 'prepaid' && (
                      <div className="flex items-center gap-1 text-[10px] text-[#6B7280]">
                        <FastForward className="w-3 h-3" />
                        <span>Test alerts:</span>
                        <button
                          type="button"
                          onClick={() => fastForwardStation(st.id, 4.9)}
                          className="hover:text-[#F59E0B] underline cursor-pointer"
                        >
                          5m left
                        </button>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => fastForwardStation(st.id, -0.05)}
                          className="hover:text-[#EF4444] underline cursor-pointer"
                        >
                          Time's up
                        </button>
                      </div>
                    )}
                  </div>
                ) : bookedToday && st.status !== 'maintenance' ? (
                  <div className="mt-3 pt-3 border-t border-[#262626] rounded-lg bg-[#22D3EE]/10 border border-[#22D3EE]/35 p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#22D3EE]">Booked</span>
                      <span className="font-mono text-[10px] text-[#9CA3AF]">{bookedToday.id}</span>
                    </div>
                    <p className="font-semibold text-[#FFFFFF] truncate">{bookedToday.customerName}</p>
                    <p className="font-mono text-[11px] text-[#D1D5DB]">
                      {formatHourLabel(bookedToday.startHour)} · {bookedToday.durationHours}h
                      {bookedToday.gameName ? ` · ${bookedToday.gameName}` : ''}
                    </p>
                    <p className="text-[10px] text-[#10B981] font-mono">
                      {bookedToday.paymentMode === 'Unpaid' ? 'Unpaid (walk-in)' : `Paid in full: ${formatINR(bookedToday.totalAmount)}`}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 pt-3 border-t border-[#262626] text-xs text-[#6B7280] min-h-[82px]">
                    <p className="truncate">{st.notes || st.specs}</p>
                    {st.nextBookingText && (
                      <p className="mt-2 text-[#22D3EE] font-medium">Next: {st.nextBookingText}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Action Controls */}
              {st.session ? (
                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-[#262626]">
                  {st.status === 'running' ? (
                    <button
                      type="button"
                      onClick={() => pauseStation(st.id)}
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-[#FFFFFF] hover:border-[#F59E0B] cursor-pointer"
                    >
                      <Pause className="w-3 h-3" /> Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => resumeStation(st.id)}
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-[#FF8A00] hover:border-[#FF8A00] cursor-pointer"
                    >
                      <Play className="w-3 h-3" /> Resume
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => extendStation(st.id, 30)}
                    className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> 30m
                  </button>
                  <button
                    type="button"
                    onClick={() => setFoodTarget(st)}
                    className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-[#FFFFFF] hover:border-[#22D3EE] cursor-pointer"
                  >
                    <Utensils className="w-3 h-3" /> Food
                  </button>
                  <button
                    type="button"
                    onClick={() => setMoveTarget(st)}
                    className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3 h-3" /> Move
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendToBilling(st.id)}
                    className="col-span-1 inline-flex items-center justify-center py-1.5 px-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
                  >
                    Bill
                  </button>
                  <button
                    type="button"
                    onClick={() => stopStation(st.id)}
                    className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-[#EF4444]/40 text-xs text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                  >
                    <Square className="w-3 h-3" /> Stop
                  </button>
                </div>
              ) : bookedToday && st.status !== 'maintenance' ? (
                <div className="flex items-center gap-2 pt-2 border-t border-[#262626]">
                  <button
                    type="button"
                    onClick={() => startSessionFromBooking(bookedToday.id, st.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" /> Start session
                  </button>
                  <button
                    type="button"
                    onClick={() => updateBookingStatus(bookedToday.id, 'no_show')}
                    className="px-2.5 py-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-[#9CA3AF] hover:text-[#EF4444] cursor-pointer"
                  >
                    No-show
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 pt-2 border-t border-[#262626]">
                  <button
                    type="button"
                    disabled={st.status === 'maintenance'}
                    onClick={() => handleOpenStart(st)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold hover:brightness-95 disabled:opacity-40 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" /> Start Session
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleStationMaintenance(st.id)}
                    title={st.status === 'maintenance' ? 'Mark Free' : 'Set Maintenance'}
                    className="p-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}

      {/* Start Session Modal */}
      {startTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#121212] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#FFFFFF]">Start {startTarget.code}</h2>
              <button type="button" onClick={() => setStartTarget(null)} className="text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmStart} className="space-y-4">
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Customer Name</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g., Arjun Mehta"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Phone (optional — for WhatsApp Time's Up alert)</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="Leave empty for walk-in by name"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm font-mono text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
                />
              </div>
              {isTableStationType(startTarget.type) && (
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1">
                    Players at table (optional, max {startTarget.playersPerTable || 4})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={startTarget.playersPerTable || 4}
                    value={playersCount}
                    onChange={(e) => setPlayersCount(Math.max(1, Number(e.target.value)))}
                    className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm font-mono text-[#FFFFFF]"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1">Timer Type</label>
                  <select
                    value={billingMode}
                    onChange={(e) => setBillingMode(e.target.value as BillingMode)}
                    className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
                  >
                    <option value="prepaid">Prepaid Time</option>
                    <option value="open">Open Play</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1">Billing Unit</label>
                  <select
                    value={billingUnit}
                    onChange={(e) => setBillingUnit(e.target.value as BillingUnit)}
                    className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
                  >
                    <option value="hourly">Per Hour</option>
                    <option value="per_minute">Per Minute</option>
                  </select>
                </div>
              </div>
              {billingMode === 'prepaid' && (
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1">Prepaid Duration</label>
                  <div className="grid grid-cols-4 gap-2">
                    {[30, 60, 120, 180].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPrepaidMinutes(m)}
                        className={`py-2 text-xs font-mono font-semibold rounded-lg border cursor-pointer ${
                          prepaidMinutes === m
                            ? 'border-[#FF8A00] bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white'
                            : 'border-[#262626] bg-[#0A0A0A] text-[#FFFFFF]'
                        }`}
                      >
                        {m >= 60 ? `${m / 60}h` : `${m}m`}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold text-sm hover:brightness-95 cursor-pointer"
              >
                Start Timer
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Move Station Modal */}
      {moveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#262626] bg-[#121212] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#FFFFFF]">Move {moveTarget.code}</h2>
              <button type="button" onClick={() => setMoveTarget(null)} className="text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {freeStations.length === 0 ? (
              <p className="text-sm text-[#9CA3AF]">No free stations available right now.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {freeStations.map((fs) => (
                  <button
                    key={fs.id}
                    type="button"
                    onClick={() => {
                      moveStation(moveTarget.id, fs.id);
                      setMoveTarget(null);
                    }}
                    className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-left hover:border-[#FF8A00] cursor-pointer"
                  >
                    <p className="font-mono font-bold text-xs text-[#FFFFFF]">{fs.code}</p>
                    <p className="text-[11px] text-[#6B7280]">{fs.type} · {formatINR(fs.hourlyRate)}/hr</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Food Add Modal */}
      {foodTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#121212] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#FFFFFF]">Add Food to {foodTarget.code}</h2>
              <button type="button" onClick={() => setFoodTarget(null)} className="text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-[#262626] max-h-80 overflow-y-auto">
              {menu.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#FFFFFF]">{item.name}</p>
                    <p className="text-xs text-[#6B7280]">
                      {item.category} · {formatINR(item.price)} · Stock: {item.stock}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={item.stock === 0}
                    onClick={() => addFoodToStation(foodTarget.id, item, 1)}
                    className="px-3 py-1.5 text-xs font-bold rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white disabled:opacity-40 cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Station QR Modal */}
      {qrTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#262626] bg-[#121212] p-6 text-center">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#FFFFFF]">Seat QR · {qrTarget.code}</h2>
              <button type="button" onClick={() => setQrTarget(null)} className="text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white p-4 rounded-xl inline-block">
              <QRCodeSVG value={`https://havoc.in/seat/${activeCafe.slug}/${qrTarget.code}`} size={160} />
            </div>
            <p className="text-xs text-[#9CA3AF] mt-4">
              Players scan this QR at {qrTarget.code} to order food from their seat, chat with the counter, and track their live timer.
            </p>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`https://havoc.in/seat/${activeCafe.slug}/${qrTarget.code}`);
                pushToast('Seat QR link copied', 'success');
              }}
              className="mt-4 w-full py-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs font-semibold text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer"
            >
              Copy Seat Link
            </button>
          </div>
        </div>
      )}

      {/* Move Conflicting Booking Modal */}
      {moveBookingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#262626] bg-[#121212] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#FFFFFF]">Move {moveBookingTarget.customerName}</h2>
              <button type="button" onClick={() => setMoveBookingTarget(null)} className="text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {freeStations.length === 0 ? (
              <p className="text-xs text-[#EF4444]">No free stations available right now.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {freeStations.map((fs) => (
                  <button
                    key={fs.id}
                    type="button"
                    onClick={() => {
                      const ok = reassignBookingStation(moveBookingTarget.id, moveBookingTarget.stationIds[0], fs.id);
                      if (ok) startSessionFromBooking(moveBookingTarget.id, fs.id);
                      setMoveBookingTarget(null);
                    }}
                    className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-left hover:border-[#FF8A00] cursor-pointer"
                  >
                    <p className="font-mono font-bold text-xs text-[#FFFFFF]">{fs.code}</p>
                    <p className="text-[11px] text-[#6B7280]">{fs.type}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
