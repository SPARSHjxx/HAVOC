import React, { useState, useEffect } from 'react';
import { Printer, MessageCircle, Plus, CheckCircle2, Star } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PaymentMode } from '../../types';
import { buildWhatsAppLink, formatINR } from '../../services/integrations';

interface BillingPosViewProps {
  initialStationId?: string | null;
}

export const BillingPosView: React.FC<BillingPosViewProps> = ({ initialStationId }) => {
  const {
    db,
    now,
    activeCafe,
    createBill,
    canSendReviewReminder,
    markReviewReminderSent,
  } = useApp();
  if (!activeCafe) return null;

  const activeStations = db.stations.filter((s) => s.cafeId === activeCafe.id && s.session);
  const [selectedStationId, setSelectedStationId] = useState<string>(initialStationId || activeStations[0]?.id || '');
  const [discount, setDiscount] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [lastBillId, setLastBillId] = useState<string | null>(null);

  useEffect(() => {
    if (initialStationId) setSelectedStationId(initialStationId);
  }, [initialStationId]);

  const station = activeStations.find((s) => s.id === selectedStationId);
  const cafeBills = db.bills.filter((b) => b.cafeId === activeCafe.id);

  let gamingCharge = 0;
  let foodCharge = 0;
  let extraGamingCharge = 0;
  let extraFoodCharge = 0;
  const paidInFull = station?.session?.paidInFull || 0;

  if (station?.session) {
    const sess = station.session;
    const effectiveNow = station.status === 'paused' && sess.pausedAt ? sess.pausedAt : now;
    const elapsedMin = Math.max(0, effectiveNow - sess.startedAt - sess.totalPausedMs) / 60000;
    const unit = sess.chargeUnit || (sess.billingUnit === 'per_minute' ? 'per_minute' : 'per_hour');
    const framePrice = sess.framePrice || sess.hourlyRate;
    const frames = sess.framesPlayed || 1;

    if (unit === 'per_frame') {
      gamingCharge = Math.round(frames * framePrice);
    } else if (unit === 'per_minute') {
      gamingCharge =
        sess.billingMode === 'prepaid'
          ? Math.round(Math.max(sess.prepaidMinutes, elapsedMin) * sess.hourlyRate)
          : Math.round(elapsedMin * sess.hourlyRate);
    } else {
      gamingCharge =
        sess.billingMode === 'prepaid'
          ? Math.round((Math.max(sess.prepaidMinutes, elapsedMin) / 60) * sess.hourlyRate)
          : Math.round((elapsedMin / 60) * sess.hourlyRate);
    }
    foodCharge = sess.foodItems.reduce((sum, i) => sum + i.price * i.qty, 0);

    if (paidInFull > 0) {
      const bookedMin = sess.prepaidMinutesBooked ?? sess.prepaidMinutes;
      const extraMin = Math.max(0, Math.max(elapsedMin, sess.prepaidMinutes) - bookedMin);
      extraGamingCharge =
        unit === 'per_frame'
          ? Math.round(Math.max(0, frames - 1) * framePrice)
          : unit === 'per_minute'
          ? Math.round(extraMin * sess.hourlyRate)
          : Math.round((extraMin / 60) * sess.hourlyRate);
      extraFoodCharge = Math.max(0, foodCharge - (sess.prepaidFoodTotal || 0));
    }
  }

  const subtotal = paidInFull > 0 ? extraGamingCharge + extraFoodCharge : gamingCharge + foodCharge;
  const extrasDue = Math.max(0, subtotal - discount);
  const total = paidInFull > 0 ? paidInFull + extrasDue : extrasDue;

  const handleGenerate = () => {
    if (!station?.session) return;
    const rec = createBill(
      {
        cafeId: activeCafe.id,
        stationCode: station.code,
        bookingId: station.session.bookingId,
        customerName: station.session.customerName,
        customerPhone: station.session.customerPhone,
        gamingCharge: paidInFull > 0 ? extraGamingCharge : gamingCharge,
        foodCharge: paidInFull > 0 ? extraFoodCharge : foodCharge,
        foodItems: station.session.foodItems,
        discount,
        subtotal,
        paidInFull,
        extrasDue,
        total,
        paymentMode,
      },
      station.id
    );
    setLastBillId(rec.id);
    setSelectedStationId('');
    setDiscount(0);
  };

  const previewBill = cafeBills.find((b) => b.id === lastBillId) || cafeBills[0];
  const previewPaidInFull = previewBill?.paidInFull || 0;
  const previewExtrasDue =
    previewBill?.extrasDue !== undefined
      ? previewBill.extrasDue
      : previewBill
      ? Math.max(0, previewBill.total - previewPaidInFull)
      : 0;

  const shareText = previewBill
    ? `HAVOC Bill ${previewBill.id} from ${activeCafe.name}\nCustomer: ${previewBill.customerName}${
        previewBill.bookingId ? `\nBooking: ${previewBill.bookingId}` : ''
      }${
        previewPaidInFull > 0
          ? `\nPaid in full online: ${formatINR(previewPaidInFull)}\nExtra gaming: ${formatINR(
              previewBill.gamingCharge
            )} | Extra food: ${formatINR(previewBill.foodCharge)}\nDiscount: ${formatINR(
              previewBill.discount
            )}\nExtras paid at counter (${previewBill.paymentMode}): ${formatINR(previewExtrasDue)}`
          : `\nGaming: ${formatINR(previewBill.gamingCharge)} | Food: ${formatINR(
              previewBill.foodCharge
            )}\nSubtotal: ${formatINR(previewBill.subtotal)}\nDiscount: ${formatINR(
              previewBill.discount
            )}\nTotal Paid (${previewBill.paymentMode}): ${formatINR(previewBill.total)}`
      }\n— Powered by HAVOC`
    : '';

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="font-display text-2xl font-bold text-white">Billing & POS</h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Simple billing combining gaming time and food/drinks with discount, payment mode, printable bill, and WhatsApp share.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Checkout Builder */}
        <div className="lg:col-span-6 rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-5 no-print">
          <div>
            <label className="block text-xs font-medium text-[#9CA3AF] mb-1.5">Select Active Station to Bill</label>
            <select
              value={selectedStationId}
              onChange={(e) => setSelectedStationId(e.target.value)}
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-sm text-white focus:border-[#FF8A00] focus:outline-none"
            >
              <option value="">Choose an active station...</option>
              {activeStations.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.code} — {st.session?.customerName} ({st.session?.foodItems.length || 0} food items)
                </option>
              ))}
            </select>
          </div>

          {station?.session ? (
            <>
              <div className="rounded-lg border border-[#262626] bg-[#0A0A0A] divide-y divide-[#262626] text-xs">
                {paidInFull > 0 && (
                  <div className="px-4 py-3 flex items-center justify-between bg-[#10B981]/10">
                    <div>
                      <p className="font-semibold text-[#10B981]">
                        Paid in full: {formatINR(paidInFull)}
                      </p>
                      <p className="text-[#9CA3AF]">
                        Booking {station.session.bookingId || ''} — only extras added during session are billed below.
                      </p>
                    </div>
                  </div>
                )}
                <div className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-white">
                      {paidInFull > 0 ? `Extra Gaming (${station.code})` : `Gaming Time (${station.code})`}
                    </p>
                    <p className="text-[#71717A]">
                      {station.session.chargeUnit === 'per_frame'
                        ? `${station.session.framesPlayed || 1} frame(s) × ${formatINR(station.session.framePrice || station.session.hourlyRate)}`
                        : station.session.billingMode === 'prepaid'
                        ? `${station.session.prepaidMinutes} mins prepaid`
                        : 'Open play calculated live'}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-white font-semibold">
                    {formatINR(paidInFull > 0 ? extraGamingCharge : gamingCharge)}
                  </span>
                </div>
                {station.session.foodItems.map((fi) => (
                  <div key={fi.itemId} className="px-4 py-2.5 flex items-center justify-between">
                    <span className="text-[#D4D4D8]">
                      {fi.qty}× {fi.name}
                    </span>
                    <span className="font-mono tabular-nums text-white">{formatINR(fi.price * fi.qty)}</span>
                  </div>
                ))}
                {station.session.foodItems.length === 0 && (
                  <div className="px-4 py-2.5 text-[#71717A]">No food/drinks added to this session.</div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1">Discount on {paidInFull > 0 ? 'extras' : 'bill'} (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                    className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-[#262626] space-y-1.5 text-xs tabular-nums">
                {paidInFull > 0 && (
                  <div className="flex justify-between text-[#10B981] font-semibold">
                    <span>Paid in full: {formatINR(paidInFull)}</span>
                    <span className="font-mono">Online</span>
                  </div>
                )}
                <div className="flex justify-between text-[#9CA3AF]">
                  <span>{paidInFull > 0 ? 'Extras subtotal' : 'Subtotal'}</span>
                  <span className="font-mono">{formatINR(subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#9CA3AF]">
                  <span>Discount</span>
                  <span className="font-mono">-{formatINR(discount)}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-white pt-1 border-t border-[#262626]/60">
                  <span>{paidInFull > 0 ? 'Extras to pay at counter' : 'Total to pay'}</span>
                  <span className="font-mono text-[#FF8A00]">{formatINR(extrasDue)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerate}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold text-sm hover:brightness-110 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Settle Bill & Clear Station
              </button>
            </>
          ) : (
            <div className="py-10 text-center text-sm text-[#71717A]">
              {activeStations.length === 0
                ? 'No active sessions right now. Start a station from Live Stations to generate a bill.'
                : 'Select an active station above to generate a bill.'}
            </div>
          )}
        </div>

        {/* Printable Bill Preview */}
        <div className="lg:col-span-6 space-y-4">
          {previewBill ? (
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-6 print-card space-y-4">
              <div className="flex items-start justify-between border-b border-[#262626] pb-4 gap-4">
                <div className="space-y-2">
                  <div className="inline-block bg-[#0A0A0A] px-2.5 py-1.5 rounded-lg border border-[#262626]">
                    <img src="/havoc-logo.png" alt="HAVOC" className="h-7 w-auto object-contain" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-white">{activeCafe.name}</h2>
                    <p className="text-xs text-[#9CA3AF] mt-0.5">{activeCafe.address}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#71717A]">Bill Receipt</p>
                  <p className="font-mono font-bold text-sm text-[#FF8A00]">{previewBill.id}</p>
                  <p className="text-[11px] font-mono text-[#9CA3AF]">
                    {new Date(previewBill.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="flex justify-between text-xs">
                <div>
                  <p className="text-[#6B7280]">Customer</p>
                  <p className="font-semibold text-[#FFFFFF]">{previewBill.customerName}</p>
                  {previewBill.customerPhone && (
                    <p className="font-mono text-[#9CA3AF]">+91 {previewBill.customerPhone}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[#6B7280]">Station & Mode</p>
                  <p className="font-semibold text-[#FFFFFF]">
                    {previewBill.stationCode} · {previewBill.paymentMode}
                  </p>
                </div>
              </div>

              <div className="border-t border-b border-[#262626] py-3 space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span>Gaming Time</span>
                  <span className="font-mono">{formatINR(previewBill.gamingCharge)}</span>
                </div>
                {previewBill.foodItems.map((fi) => (
                  <div key={fi.itemId} className="flex justify-between text-[#D1D5DB]">
                    <span>
                      {fi.qty}× {fi.name}
                    </span>
                    <span className="font-mono">{formatINR(fi.price * fi.qty)}</span>
                  </div>
                ))}
                {previewBill.foodItems.length === 0 && previewBill.foodCharge > 0 && (
                  <div className="flex justify-between">
                    <span>Food & Drinks</span>
                    <span className="font-mono">{formatINR(previewBill.foodCharge)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#9CA3AF] pt-1 border-t border-[#262626]/60">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatINR(previewBill.subtotal)}</span>
                </div>
                {previewBill.discount > 0 && (
                  <div className="flex justify-between text-[#10B981]">
                    <span>Discount</span>
                    <span className="font-mono">-{formatINR(previewBill.discount)}</span>
                  </div>
                )}
                {previewPaidInFull > 0 && (
                  <>
                    <div className="flex justify-between text-[#10B981] font-semibold">
                      <span>Paid in full: {formatINR(previewPaidInFull)}</span>
                      <span className="font-mono">{previewBill.bookingId || 'Online'}</span>
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-between items-center">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#10B981]">
                  <CheckCircle2 className="w-4 h-4" /> Paid via {previewBill.paymentMode}
                </span>
                <div className="text-right">
                  <p className="text-[11px] text-[#6B7280]">{previewPaidInFull > 0 ? 'Extras Paid' : 'Total'}</p>
                  <p className="font-mono font-bold text-xl text-[#FFFFFF] tabular-nums">
                    {formatINR(previewPaidInFull > 0 ? previewExtrasDue : previewBill.total)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-3 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#262626] bg-[#1A1A1A] text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Bill
                </button>
                <a
                  href={buildWhatsAppLink(previewBill.customerPhone || '', shareText)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-[#10B981] text-[#0A0A0A] hover:brightness-95"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Share Bill
                </a>
              </div>

              {activeCafe.googleReviewLink && (() => {
                const eligible = canSendReviewReminder(
                  activeCafe.id,
                  previewBill.customerPhone,
                  previewBill.customerId
                );
                const reviewMsg = `Thanks for playing at ${activeCafe.name}! If you enjoyed it, a Google review helps us a lot: ${activeCafe.googleReviewLink}`;
                const waReviewHref = buildWhatsAppLink(previewBill.customerPhone || '', reviewMsg);
                return (
                  <div className="pt-2 border-t border-[#262626]/70 flex flex-wrap items-center justify-between gap-2 no-print">
                    <span className="text-[11px] text-[#9CA3AF]">
                      Google review links sent: <strong className="font-mono text-white">{activeCafe.reviewLinksSentCount || 0}</strong>
                    </span>
                    {eligible ? (
                      <a
                        href={waReviewHref}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() =>
                          markReviewReminderSent(
                            activeCafe.id,
                            previewBill.id,
                            previewBill.customerPhone,
                            previewBill.customerId
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#FF8A00]/50 bg-[#FF8A00]/10 text-xs font-bold text-[#FFB25A] hover:bg-[#FF8A00]/20"
                      >
                        <Star className="w-3.5 h-3.5" /> Send review link on WhatsApp
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 text-[11px] text-[#9CA3AF]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" /> Review link sent this week
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-10 text-center text-sm text-[#6B7280]">
              No bills generated yet.
            </div>
          )}

          {cafeBills.length > 0 && (
            <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-hidden no-print">
              <div className="px-4 py-3 border-b border-[#262626] text-xs font-semibold text-[#FFFFFF]">
                Recent Bills
              </div>
              <div className="divide-y divide-[#262626]">
                {cafeBills.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setLastBillId(b.id)}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs hover:bg-[#1A1A1A]/60 cursor-pointer text-left"
                  >
                    <div>
                      <p className="font-mono font-semibold text-[#FFFFFF]">
                        {b.id} · {b.stationCode}
                      </p>
                      <p className="text-[#6B7280]">
                        {b.customerName} · {b.paymentMode}
                      </p>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-[#FFFFFF]">{formatINR(b.total)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
