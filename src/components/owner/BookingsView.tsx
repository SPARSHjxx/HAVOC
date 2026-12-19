import React, { useState } from 'react';
import {
  Calendar,
  List,
  Plus,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Image as ImageIcon,
  X,
  Play,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Booking, BookingStatus } from '../../types';
import {
  formatHoldRemaining,
  formatHourLabel,
  formatINR,
  getStationTypeKey,
  getTodayISO,
  isBookingBlockingSlot,
  isTableStationType,
  parseWorkingHours,
} from '../../services/integrations';

interface BookingsViewProps {
  onOpenWalkIn: () => void;
  onSessionStarted?: (stationId: string) => void;
}

export const BookingsView: React.FC<BookingsViewProps> = ({ onOpenWalkIn, onSessionStarted }) => {
  const { db, now, activeCafe, updateBookingStatus, startSessionFromBooking, reassignBookingStation } = useApp();
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [previewProof, setPreviewProof] = useState<{ bookingId: string; src: string } | null>(null);
  const [moveBookingTarget, setMoveBookingTarget] = useState<Booking | null>(null);

  if (!activeCafe) return null;

  const cafeBookings = db.bookings.filter((b) => b.cafeId === activeCafe.id);
  const filtered = cafeBookings.filter((b) => (statusFilter === 'all' ? true : b.status === statusFilter));
  const pendingCount = cafeBookings.filter((b) => b.status === 'pending_payment').length;
  const cafeStations = db.stations.filter((s) => s.cafeId === activeCafe.id);
  const freeStations = cafeStations.filter(
    (s) => !s.session && s.status !== 'running' && s.status !== 'paused' && s.status !== 'maintenance'
  );

  // Calendar hour columns derived from cafe's actual working hours (including overnight hours if configured)
  const { openMinutes, closeMinutes } = parseWorkingHours(activeCafe.workingHours);
  const calendarHours: number[] = [];
  for (let h = Math.floor(openMinutes / 60); h < Math.ceil(closeMinutes / 60); h += 1) {
    calendarHours.push(h);
  }

  const labelMap: Record<BookingStatus, { text: string; cls: string }> = {
    pending_payment: { text: 'Pending payment check', cls: 'text-[#F59E0B]' },
    confirmed: { text: 'Booked', cls: 'text-[#10B981]' },
    rejected: { text: 'Rejected', cls: 'text-[#EF4444]' },
    arrived: { text: 'Arrived', cls: 'text-[#22D3EE]' },
    completed: { text: 'Completed', cls: 'text-[#9CA3AF]' },
    no_show: { text: 'No-show', cls: 'text-[#EF4444]' },
    cancelled: { text: 'Cancelled', cls: 'text-[#6B7280]' },
    refunded: { text: 'Refunded', cls: 'text-[#A78BFA]' },
  };

  const getStationCodes = (ids: string[]) =>
    ids
      .map((id) => cafeStations.find((s) => s.id === id)?.code)
      .filter(Boolean)
      .join(', ') || 'Unassigned';

  const isBookingStationOccupied = (bk: Booking) => {
    const st = cafeStations.find((s) => s.id === bk.stationIds[0]);
    return Boolean(st && (st.session || st.status === 'running' || st.status === 'paused' || st.status === 'maintenance'));
  };

  const handleStartFromBooking = (bk: Booking) => {
    if (isBookingStationOccupied(bk)) {
      setMoveBookingTarget(bk);
      return;
    }
    const res = startSessionFromBooking(bk.id);
    if (res.ok && res.stationId && onSessionStarted) {
      onSessionStarted(res.stationId);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">Bookings Management</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Online and manual walk-in bookings on one timeline. Pending holds expire after 30 minutes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121212] border border-[#262626]">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                viewMode === 'list' ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF] hover:text-[#FFFFFF]'
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                viewMode === 'calendar' ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF] hover:text-[#FFFFFF]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" /> Calendar
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenWalkIn}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white hover:brightness-95 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Manual / Walk-In
          </button>
        </div>
      </div>

      {pendingCount > 0 && (
        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/5 px-4 py-3 flex items-start gap-3 text-xs text-[#FDE68A]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" />
          <p className="leading-relaxed">
            <strong>{pendingCount} online booking{pendingCount > 1 ? 's' : ''} awaiting manual UPI check:</strong>{' '}
            Slots are temporarily held for 30 minutes. Check your own UPI/bank app for the exact Booking ID before
            clicking <strong>Confirm Payment</strong> or <strong>Reject</strong>.
          </p>
        </div>
      )}

      {viewMode === 'list' ? (
        <>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#121212] border border-[#262626] w-fit">
            {(['all', 'pending_payment', 'confirmed', 'arrived', 'completed', 'rejected', 'no_show', 'cancelled', 'refunded'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  statusFilter === s ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'text-[#6B7280] hover:text-[#FFFFFF]'
                }`}
              >
                {s === 'all' ? 'All' : labelMap[s].text}
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#6B7280] border-b border-[#262626]">
                    <th className="px-4 py-3 font-medium">Booking ID</th>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium">Station / Time</th>
                    <th className="px-4 py-3 font-medium">Proof</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-sm text-[#9CA3AF]">
                        No bookings yet.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((bk) => {
                      const occupied = bk.status === 'confirmed' && bk.source !== 'blocked' && isBookingStationOccupied(bk);
                      return (
                        <tr key={bk.id} className="hover:bg-[#1A1A1A]/50">
                          <td className="px-4 py-3.5 font-mono font-semibold text-xs text-[#FFFFFF] whitespace-nowrap">
                            {bk.id}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="text-xs font-medium text-[#FFFFFF]">{bk.customerName}</p>
                            {bk.customerPhone && (
                              <p className="text-[11px] font-mono text-[#6B7280]">+91 {bk.customerPhone}</p>
                            )}
                            {bk.gameName && <p className="text-[11px] text-[#22D3EE]">{bk.gameName}</p>}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#9CA3AF] whitespace-nowrap">
                            <p className="text-[#FFFFFF] font-medium">
                              {getStationCodes(bk.stationIds)} · {getStationTypeKey(bk.stationType, bk.customStationType)}
                              {isTableStationType(bk.stationType) && bk.playersCount ? ` (${bk.playersCount}p)` : ''} · {bk.source}
                            </p>
                            <p className="font-mono text-[11px] text-[#6B7280]">
                              {bk.date} · {formatHourLabel(bk.startHour)} ({bk.durationHours}h)
                            </p>
                            {occupied && (
                              <p className="inline-flex items-center gap-1 text-[11px] text-[#F59E0B] mt-0.5">
                                <AlertTriangle className="w-3 h-3" /> Station occupied — move to start
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            {bk.paymentScreenshot ? (
                              <button
                                type="button"
                                onClick={() => setPreviewProof({ bookingId: bk.id, src: bk.paymentScreenshot! })}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#22D3EE]/50 bg-[#22D3EE]/10 text-[#22D3EE] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                <ImageIcon className="w-3.5 h-3.5" /> View screenshot
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#6B7280]">None</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums text-xs">
                            <p className="text-[#FFFFFF] font-semibold">{formatINR(bk.totalAmount)}</p>
                            {bk.source !== 'blocked' && (
                              <p className={`text-[11px] ${bk.status === 'refunded' ? 'text-[#A78BFA]' : bk.status === 'pending_payment' ? 'text-[#F59E0B]' : 'text-[#10B981]'}`}>
                                {bk.status === 'refunded'
                                  ? 'Refunded'
                                  : bk.status === 'pending_payment'
                                  ? 'Full payment pending'
                                  : bk.paymentMode === 'Unpaid'
                                  ? 'Unpaid'
                                  : 'Paid in full'}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs font-medium whitespace-nowrap">
                            <span className={labelMap[bk.status].cls}>{labelMap[bk.status].text}</span>
                            {bk.status === 'pending_payment' && (
                              <p className="font-mono text-[10px] text-[#F59E0B]/80 mt-0.5">
                                Hold: {formatHoldRemaining(bk, now)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            {bk.status === 'pending_payment' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => updateBookingStatus(bk.id, 'confirmed')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#10B981] text-[#0A0A0A] text-xs font-bold hover:brightness-95 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Payment
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateBookingStatus(bk.id, 'rejected')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EF4444]/40 text-[#EF4444] text-xs font-semibold hover:bg-[#EF4444]/10 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" /> Reject
                                </button>
                              </div>
                            ) : bk.status === 'confirmed' && bk.source !== 'blocked' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleStartFromBooking(bk)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
                                >
                                  <Play className="w-3 h-3" /> {occupied ? 'Move & Start' : 'Start session'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateBookingStatus(bk.id, 'no_show')}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-[#9CA3AF] hover:text-[#EF4444] cursor-pointer"
                                >
                                  No-show
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateBookingStatus(bk.id, 'refunded')}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#A78BFA]/40 bg-[#A78BFA]/10 text-xs text-[#A78BFA] hover:bg-[#A78BFA]/20 cursor-pointer"
                                >
                                  Mark Refunded
                                </button>
                              </div>
                            ) : bk.status === 'confirmed' && bk.source === 'blocked' ? (
                              <button
                                type="button"
                                onClick={() => updateBookingStatus(bk.id, 'cancelled')}
                                className="px-2.5 py-1.5 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-[#9CA3AF] hover:text-[#EF4444] cursor-pointer"
                              >
                                Release block
                              </button>
                            ) : bk.status === 'arrived' ? (
                              <button
                                type="button"
                                onClick={() => updateBookingStatus(bk.id, 'completed')}
                                className="px-2.5 py-1.5 rounded-lg bg-[#22D3EE] text-[#0A0A0A] text-xs font-bold cursor-pointer"
                              >
                                Complete
                              </button>
                            ) : (bk.status === 'rejected' || bk.status === 'cancelled' || bk.status === 'no_show') && bk.source !== 'blocked' ? (
                              <button
                                type="button"
                                onClick={() => updateBookingStatus(bk.id, 'refunded')}
                                className="px-2.5 py-1.5 rounded-lg border border-[#A78BFA]/40 bg-[#A78BFA]/10 text-xs text-[#A78BFA] hover:bg-[#A78BFA]/20 cursor-pointer"
                              >
                                Mark Refunded
                              </button>
                            ) : (
                              <span className="text-xs text-[#6B7280]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-1.5 text-xs text-[#FFFFFF]"
            />
            <span className="text-xs text-[#9CA3AF]">
              Cyan = Booked Online · Lime = Booked Manual · Red = Blocked · Amber = Pending Check (30m hold)
            </span>
          </div>
          {cafeStations.length === 0 ? (
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-10 text-center text-sm text-[#9CA3AF]">
              No stations added yet.
            </div>
          ) : (
            <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[900px]">
                <thead>
                  <tr className="border-b border-[#262626] text-[#6B7280]">
                    <th className="p-2.5 text-left font-medium w-24 sticky left-0 bg-[#121212]">Station</th>
                    {calendarHours.map((h) => (
                      <th key={h} className="p-2 text-center font-mono font-medium whitespace-nowrap">
                        {formatHourLabel(h).replace(':00 ', '')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]">
                  {cafeStations.map((st) => (
                    <tr key={st.id}>
                      <td className="p-2.5 font-mono font-semibold text-[#FFFFFF] sticky left-0 bg-[#121212] border-r border-[#262626]">
                        {st.code}
                      </td>
                      {calendarHours.map((h) => {
                        const hit = cafeBookings.find(
                          (b) =>
                            b.date === selectedDate &&
                            isBookingBlockingSlot(b, now) &&
                            b.stationIds.includes(st.id) &&
                            h < b.startHour + b.durationHours &&
                            h + 1 > b.startHour
                        );
                        if (!hit) {
                          return (
                            <td key={h} className="p-1 border-r border-[#262626]/40 text-center text-[#363C50]">
                              ·
                            </td>
                          );
                        }
                        const bg =
                          hit.source === 'blocked'
                            ? 'bg-[#EF4444]/25 text-[#FCA5A5]'
                            : hit.status === 'pending_payment'
                            ? 'bg-[#F59E0B]/25 text-[#FDE68A]'
                            : hit.source === 'manual'
                            ? 'bg-[#FF8A00]/20 text-[#FF8A00]'
                            : 'bg-[#22D3EE]/20 text-[#22D3EE]';
                        const isStartCell = h === Math.floor(hit.startHour);
                        return (
                          <td
                            key={h}
                            className={`p-1.5 border-r border-[#262626]/40 ${bg}`}
                            title={`${labelMap[hit.status].text} · ${hit.customerName} (${hit.id})`}
                          >
                            <div className="truncate font-semibold text-[10px] leading-tight max-w-[92px]">
                              {isStartCell ? hit.customerName : '—'}
                            </div>
                            {isStartCell && (
                              <div className="truncate font-mono text-[9px] opacity-80">
                                {labelMap[hit.status].text}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Move Occupied Booking Modal */}
      {moveBookingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-base text-[#FFFFFF] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#F59E0B]" /> Booked Station Occupied
                </h2>
                <p className="text-xs text-[#9CA3AF] mt-1">
                  <strong>{getStationCodes(moveBookingTarget.stationIds)}</strong> is still running/busy. Pick a free
                  station to move <strong>{moveBookingTarget.customerName}</strong> ({moveBookingTarget.id}) and start
                  their session:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoveBookingTarget(null)}
                className="p-1 text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {freeStations.length === 0 ? (
              <p className="text-xs text-[#EF4444] rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 p-3">
                No free stations available right now. Clear a station first.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {freeStations.map((fs) => (
                  <button
                    key={fs.id}
                    type="button"
                    onClick={() => {
                      const moved = reassignBookingStation(
                        moveBookingTarget.id,
                        moveBookingTarget.stationIds[0],
                        fs.id
                      );
                      if (moved) {
                        const res = startSessionFromBooking(moveBookingTarget.id, fs.id);
                        setMoveBookingTarget(null);
                        if (res.ok && res.stationId && onSessionStarted) {
                          onSessionStarted(res.stationId);
                        }
                      }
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

      {/* Payment Screenshot Modal */}
      {previewProof && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base text-[#FFFFFF]">
                Payment Proof · <span className="font-mono text-[#FF8A00]">{previewProof.bookingId}</span>
              </h2>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="p-1 text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewProof.src}
              alt={`Payment screenshot for ${previewProof.bookingId}`}
              className="w-full max-h-[60vh] object-contain rounded-lg border border-[#262626] bg-[#0A0A0A]"
            />
            <p className="text-xs text-[#F59E0B]">
              Do not rely only on the screenshot. Open your bank/UPI app, verify Booking ID{' '}
              <span className="font-mono font-bold">{previewProof.bookingId}</span>, then confirm or reject.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  updateBookingStatus(previewProof.bookingId, 'confirmed');
                  setPreviewProof(null);
                }}
                className="flex-1 py-2 rounded-lg bg-[#10B981] text-[#0A0A0A] text-xs font-bold cursor-pointer"
              >
                Confirm Payment
              </button>
              <button
                type="button"
                onClick={() => {
                  updateBookingStatus(previewProof.bookingId, 'rejected');
                  setPreviewProof(null);
                }}
                className="flex-1 py-2 rounded-lg border border-[#EF4444]/40 text-[#EF4444] text-xs font-bold cursor-pointer"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
