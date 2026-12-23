import React, { useState } from 'react';
import { Bell, Send, Plus, Utensils, Clock, Star, ExternalLink, CheckCircle2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatDuration, formatHourLabel, formatINR, requestBrowserNotificationPermission } from '../../services/integrations';
import { StationFoodItem } from '../../types';

export const MySessionPage: React.FC = () => {
  const {
    db,
    now,
    activePlayerStationId,
    setActivePlayerStationId,
    createSeatOrder,
    sendStationMessage,
    requestExtendFromPlayer,
    lastPaidSession,
    clearLastPaidSession,
    rateHavocApp,
    pushToast,
  } = useApp();

  const runningStations = db.stations.filter((s) => s.session);
  const station =
    db.stations.find((s) => s.id === activePlayerStationId && s.session) || runningStations[0];

  const [cart, setCart] = useState<Record<string, number>>({});
  const [chatText, setChatText] = useState('');
  const [havocStars, setHavocStars] = useState<number>(lastPaidSession?.havocRating || 0);
  const [havocFeedback, setHavocFeedback] = useState<string>(lastPaidSession?.havocFeedback || '');
  const [ratingSaved, setRatingSaved] = useState<boolean>(Boolean(lastPaidSession?.havocRating));

  if (!station || !station.session) {
    const confirmedUpcoming = db.bookings.filter((b) => b.status === 'confirmed' && b.source !== 'blocked');
    const summaryCafe = lastPaidSession ? db.cafes.find((c) => c.id === lastPaidSession.cafeId) : undefined;
    const googleReviewUrl = lastPaidSession?.cafeGoogleReviewLink || summaryCafe?.googleReviewLink;

    return (
      <div className="space-y-4">
        {/* Post-session Thank You Screen (Google Review button shown to EVERY player regardless of star rating) */}
        {lastPaidSession && (
          <div className="rounded-2xl border border-[#10B981]/40 bg-[#121212] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#10B981]/15 text-[#10B981]">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Thanks for playing at {lastPaidSession.cafeName}!
                  </h2>
                  <p className="text-xs text-[#9CA3AF] mt-0.5">
                    Bill {lastPaidSession.billId} · {lastPaidSession.stationCode} · {formatINR(lastPaidSession.total)} paid
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearLastPaidSession}
                className="rounded-lg p-1.5 text-[#71717A] hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Dismiss thank-you card"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* (a) Quick in-app rating for HAVOC */}
            <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-3">
              <p className="text-xs font-semibold text-white">Quick rating for HAVOC</p>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setHavocStars(n)}
                    className="p-1 cursor-pointer transition-transform hover:scale-110"
                    aria-label={`Rate ${n} stars`}
                  >
                    <Star
                      className={`h-7 w-7 ${
                        n <= havocStars ? 'fill-[#FF8A00] text-[#FF8A00]' : 'text-[#52525B]'
                      }`}
                    />
                  </button>
                ))}
              </div>
              {!ratingSaved ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={havocFeedback}
                    onChange={(e) => setHavocFeedback(e.target.value)}
                    placeholder="Optional note about the app..."
                    className="flex-1 rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={havocStars < 1}
                    onClick={async () => {
                      await rateHavocApp(havocStars, havocFeedback);
                      setRatingSaved(true);
                    }}
                    className="rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-4 py-2 text-xs font-bold text-[#0A0A0A] disabled:opacity-40 cursor-pointer"
                  >
                    Submit rating
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#10B981]">Thank you for rating HAVOC ({havocStars}/5)!</p>
              )}
            </div>

            {/* (b) "Review us on Google" — ALWAYS shown to every player regardless of rating */}
            {googleReviewUrl && (
              <a
                href={googleReviewUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#22D3EE]/50 bg-[#22D3EE]/10 px-5 py-3 text-sm font-bold text-[#22D3EE] transition hover:bg-[#22D3EE]/20"
              >
                Review us on Google
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>
        )}

        <div className="rounded-2xl border border-[#262626] bg-[#121212] p-10 text-center space-y-2">
          <Clock className="w-8 h-8 text-[#6B7280] mx-auto" />
          <h2 className="font-display text-xl font-bold text-[#FFFFFF]">No Active Seat Session</h2>
          <p className="text-xs text-[#9CA3AF]">
            When the cafe starts your session from your booking, your live countdown, food ordering, and seat chat will appear here.
          </p>
        </div>
        {confirmedUpcoming.length > 0 && (
          <div className="rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-3">
            <h3 className="font-semibold text-sm text-[#FFFFFF]">Booked Upcoming Sessions</h3>
            <div className="divide-y divide-[#262626]">
              {confirmedUpcoming.map((bk) => {
                const bkCafe = db.cafes.find((c) => c.id === bk.cafeId);
                return (
                  <div key={bk.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#FFFFFF]">
                        {bk.customerName} · <span className="font-mono text-[#22D3EE]">{bk.id}</span>
                      </p>
                      <p className="text-[#9CA3AF] font-mono mt-0.5">
                        {bkCafe?.name || 'Cafe'} · {bk.date} at {formatHourLabel(bk.startHour)} ({bk.durationHours}h)
                        {bk.gameName ? ` · ${bk.gameName}` : ''}
                      </p>
                    </div>
                    <span className="font-semibold text-[#10B981]">Booked</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  const cafe = db.cafes.find((c) => c.id === station.cafeId);
  const menu = db.menuItems.filter((m) => m.cafeId === station.cafeId);
  const msgs = db.messages.filter((m) => m.stationId === station.id);
  const effectiveNow = station.status === 'paused' && station.session.pausedAt ? station.session.pausedAt : now;
  const elapsedMs = Math.max(0, effectiveNow - station.session.startedAt - station.session.totalPausedMs);
  const plannedEnd =
    station.session.plannedEndAt ??
    station.session.startedAt + station.session.totalPausedMs + station.session.prepaidMinutes * 60 * 1000;
  const remainingMs = station.session.billingMode === 'prepaid' ? plannedEnd - effectiveNow : null;
  const isTimeUp = remainingMs !== null && remainingMs <= 0;
  const isWarn = remainingMs !== null && remainingMs > 0 && remainingMs <= 10 * 60 * 1000;

  const chargeUnit = station.session.chargeUnit || 'per_hour';
  const elapsedMinutes = elapsedMs / 60000;
  const paidInFull = station.session.paidInFull || 0;
  const prepaidMinutesBooked = station.session.prepaidMinutesBooked || 0;
  const prepaidFoodTotal = station.session.prepaidFoodTotal || 0;
  const framesPlayed = station.session.framesPlayed || 1;
  const framePrice = station.session.framePrice || station.session.hourlyRate;

  const gamingCharge =
    chargeUnit === 'per_frame'
      ? framesPlayed * framePrice
      : chargeUnit === 'per_minute'
      ? (station.session.billingMode === 'prepaid' ? station.session.prepaidMinutes : elapsedMinutes) *
        station.session.hourlyRate
      : station.session.billingMode === 'prepaid'
      ? (station.session.prepaidMinutes / 60) * station.session.hourlyRate
      : (elapsedMs / 3600000) * station.session.hourlyRate;
  const foodCharge = station.session.foodItems.reduce((sum, i) => sum + i.price * i.qty, 0);

  const extraMinutes =
    paidInFull > 0 && chargeUnit !== 'per_frame' ? Math.max(0, elapsedMinutes - prepaidMinutesBooked) : 0;
  const extraGamingCharge =
    paidInFull > 0
      ? chargeUnit === 'per_frame'
        ? Math.max(0, framesPlayed - 1) * framePrice
        : chargeUnit === 'per_minute'
        ? extraMinutes * station.session.hourlyRate
        : (extraMinutes / 60) * station.session.hourlyRate
      : 0;
  const extraFoodCharge = paidInFull > 0 ? Math.max(0, foodCharge - prepaidFoodTotal) : 0;
  const extrasDue = paidInFull > 0 ? extraGamingCharge + extraFoodCharge : gamingCharge + foodCharge;

  const cartItems: StationFoodItem[] = Object.entries(cart)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => {
      const m = menu.find((x) => x.id === id)!;
      return { itemId: id, name: m.name, qty, price: m.price };
    })
    .filter(Boolean);
  const cartTotal = cartItems.reduce((s, i) => s + i.price * i.qty, 0);

  const handleOrder = () => {
    if (cartItems.length === 0) return;
    createSeatOrder(station.id, cartItems, station.session!.customerName);
    setCart({});
  };

  const handleChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    sendStationMessage(station.id, 'player', chatText);
    setChatText('');
  };

  const linkedBooking = station.session.bookingId
    ? db.bookings.find((b) => b.id === station.session?.bookingId)
    : undefined;
  const runningTotal = gamingCharge + foodCharge;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">My Live Session</h1>
          <p className="text-xs text-[#9CA3AF] mt-0.5">
            {cafe?.name || 'Cafe'} · Seat <span className="font-mono font-bold text-[#FF8A00]">{station.code}</span> ·{' '}
            <span className="text-[#FFFFFF] font-medium">{station.session.customerName}</span>
            {linkedBooking ? (
              <span className="text-[#22D3EE] font-mono">
                {' '}· {linkedBooking.id} ({linkedBooking.status === 'arrived' ? 'Arrived' : linkedBooking.status})
              </span>
            ) : null}
            {station.session.gameName ? ` · ${station.session.gameName}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={station.id}
            onChange={(e) => setActivePlayerStationId(e.target.value)}
            className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-1.5 text-xs font-mono text-[#FFFFFF]"
          >
            {runningStations.map((s) => (
              <option key={s.id} value={s.id}>
                Seat: {s.code} ({s.session?.customerName})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={async () => {
              const ok = await requestBrowserNotificationPermission();
              pushToast(
                ok ? 'Browser time-over alerts enabled' : 'Notifications unavailable in this browser context',
                ok ? 'success' : 'warning'
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#262626] bg-[#121212] text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" /> Alerts
          </button>
        </div>
      </div>

      {/* Live Countdown & Running Bill */}
      <div
        className={`rounded-2xl border p-6 grid grid-cols-1 md:grid-cols-3 gap-5 items-center ${
          isTimeUp
            ? 'animate-timeup border-[#EF4444]'
            : isWarn
            ? 'border-[#F59E0B] bg-[#121212]'
            : 'border-[#262626] bg-[#121212]'
        }`}
      >
        <div>
          <p className="text-xs text-[#9CA3AF]">
            {remainingMs !== null ? (isTimeUp ? "Time's Up!" : 'Time Remaining') : 'Elapsed (Open Play)'}
          </p>
          <p
            className={`font-mono font-bold tabular-nums text-4xl sm:text-5xl mt-1 ${
              isTimeUp ? 'text-[#EF4444]' : isWarn ? 'text-[#F59E0B]' : 'text-[#FF8A00]'
            }`}
          >
            {remainingMs !== null ? (remainingMs <= 0 ? '00:00' : formatDuration(remainingMs)) : formatDuration(elapsedMs)}
          </p>
          <p className="text-xs text-[#6B7280] mt-1 font-mono">
            Elapsed {formatDuration(elapsedMs)} · Status: {station.status}
          </p>
        </div>

        <div className="space-y-1.5 text-xs tabular-nums">
          <div className="flex justify-between text-[#9CA3AF]">
            <span>
              {chargeUnit === 'per_frame'
                ? `Gaming (${framesPlayed} frame${framesPlayed === 1 ? '' : 's'} × ${formatINR(framePrice)})`
                : `Gaming (${formatINR(station.session.hourlyRate)}${chargeUnit === 'per_minute' ? '/min' : '/hr'})`}
            </span>
            <span className="font-mono text-[#FFFFFF]">{formatINR(gamingCharge)}</span>
          </div>
          <div className="flex justify-between text-[#9CA3AF]">
            <span>Food & Drinks ({station.session.foodItems.length} items)</span>
            <span className="font-mono text-[#FFFFFF]">{formatINR(foodCharge)}</span>
          </div>
          {paidInFull > 0 ? (
            <>
              <div className="flex justify-between pt-2 border-t border-[#262626] text-[#10B981] font-semibold">
                <span>Paid in full</span>
                <span className="font-mono">{formatINR(paidInFull)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#FF8A00]">
                <span>Extras due</span>
                <span className="font-mono">{formatINR(extrasDue)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between pt-2 border-t border-[#262626] text-sm font-bold text-[#FFFFFF]">
              <span>Current Total</span>
              <span className="font-mono">{formatINR(runningTotal)}</span>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => requestExtendFromPlayer(station.id, 30)}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Request +30 Mins
          </button>
          <button
            type="button"
            onClick={() => requestExtendFromPlayer(station.id, 60)}
            className="w-full py-2 rounded-xl border border-[#262626] bg-[#1A1A1A] text-xs font-semibold text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer"
          >
            Request +1 Hour
          </button>
        </div>
      </div>

      {/* Seat Food Order + Counter Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Order Food to Seat */}
        <div className="lg:col-span-7 rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm text-[#FFFFFF] flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#FF8A00]" /> Order Food to {station.code}
            </h2>
            {cartTotal > 0 && (
              <button
                type="button"
                onClick={handleOrder}
                className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
              >
                Place Order ({formatINR(cartTotal)})
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {menu.map((item) => {
              const qty = cart[item.id] || 0;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#FFFFFF] truncate">{item.name}</p>
                    <p className="text-[11px] font-mono text-[#6B7280]">{formatINR(item.price)} · {item.category}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {qty > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setCart({ ...cart, [item.id]: qty - 1 })}
                          className="w-7 h-7 rounded-md border border-[#262626] text-xs text-[#FFFFFF] cursor-pointer"
                        >
                          −
                        </button>
                        <span className="font-mono text-xs w-4 text-center">{qty}</span>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={item.stock === 0}
                      onClick={() => setCart({ ...cart, [item.id]: qty + 1 })}
                      className="w-7 h-7 rounded-md bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chat with Counter */}
        <div className="lg:col-span-5 rounded-2xl border border-[#262626] bg-[#121212] flex flex-col h-[390px]">
          <div className="px-4 py-3 border-b border-[#262626] text-sm font-semibold text-[#FFFFFF]">
            Chat with Counter
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {msgs.length === 0 ? (
              <p className="text-xs text-[#6B7280] text-center py-6">
                Ask for chilled water, extra controller, or time extension.
              </p>
            ) : (
              msgs.map((msg) => (
                <div
                  key={msg.id}
                  className={`max-w-[85%] rounded-lg px-3 py-2 text-xs ${
                    msg.sender === 'player'
                      ? 'ml-auto bg-[#22D3EE] text-[#0A0A0A] font-medium'
                      : 'bg-[#1A1A1A] border border-[#262626] text-[#FFFFFF]'
                  }`}
                >
                  <p>{msg.text}</p>
                  <p className={`text-[10px] mt-1 font-mono ${msg.sender === 'player' ? 'text-[#0A0A0A]/70' : 'text-[#6B7280]'}`}>
                    {msg.sender === 'player' ? 'You' : 'Counter'} ·{' '}
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              ))
            )}
          </div>
          <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto">
            {['Need water', 'Extend 30 mins', 'Extra controller'].map((quick) => (
              <button
                key={quick}
                type="button"
                onClick={() => sendStationMessage(station.id, 'player', quick)}
                className="px-2.5 py-1 rounded-md border border-[#262626] bg-[#0A0A0A] text-[11px] text-[#9CA3AF] hover:text-[#FFFFFF] whitespace-nowrap cursor-pointer"
              >
                {quick}
              </button>
            ))}
          </div>
          <form onSubmit={handleChat} className="p-3 border-t border-[#262626] flex gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Message the counter..."
              className="flex-1 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white cursor-pointer"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
