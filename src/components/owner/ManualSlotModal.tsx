import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PaymentMode } from '../../types';
import {
  formatChargeUnitSuffix,
  formatHourLabel,
  formatINR,
  getEffectiveRateDetails,
  getISTNowParts,
  getStationTypeKey,
  getTodayISO,
  getWorkingSlotStartHours,
  isTableStationType,
} from '../../services/integrations';

interface ManualSlotModalProps {
  open: boolean;
  onClose: () => void;
  defaultStationId?: string;
}

export const ManualSlotModal: React.FC<ManualSlotModalProps> = ({ open, onClose, defaultStationId }) => {
  const { db, activeCafe, createBooking } = useApp();
  const cafeStations = activeCafe ? db.stations.filter((s) => s.cafeId === activeCafe.id) : [];

  const [mode, setMode] = useState<'walkin' | 'blocked'>('walkin');
  const [stationId, setStationId] = useState(defaultStationId || cafeStations[0]?.id || '');
  const [date, setDate] = useState(getTodayISO());
  const [startHour, setStartHour] = useState<number>(10);
  const [durationHours, setDurationHours] = useState(2);
  const [playersCount, setPlayersCount] = useState(2);
  const [gameName, setGameName] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open || !activeCafe) return;
    if (defaultStationId) setStationId(defaultStationId);
    const ist = getISTNowParts();
    setDate(ist.dateISO);
    const slots = getWorkingSlotStartHours(activeCafe.workingHours, durationHours);
    const upcoming = slots.find((s) => Math.round(s * 60) >= ist.minutesFromMidnight) ?? slots[0] ?? ist.hour;
    setStartHour(upcoming);
  }, [open, activeCafe, defaultStationId]);

  if (!open || !activeCafe) return null;

  const todayISO = getTodayISO();
  const slotHours = getWorkingSlotStartHours(activeCafe.workingHours, durationHours);
  const selectedStation = cafeStations.find((s) => s.id === stationId) || cafeStations[0];
  const isTable = selectedStation ? isTableStationType(selectedStation.type) : false;
  const rateDetails = selectedStation
    ? getEffectiveRateDetails(activeCafe, selectedStation.type, date, startHour, selectedStation.customTypeName)
    : { rate: 0, label: 'Unset', chargeUnit: 'per_hour' as const, framePrice: undefined };

  const totalAmount =
    mode === 'blocked'
      ? 0
      : rateDetails.chargeUnit === 'per_frame'
      ? Math.round(rateDetails.framePrice || rateDetails.rate)
      : rateDetails.chargeUnit === 'per_minute'
      ? Math.round(rateDetails.rate * durationHours * 60)
      : Math.round(rateDetails.rate * durationHours);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStation) return;
    const paidFull = mode === 'blocked' || paymentMode === 'Unpaid' ? 0 : totalAmount;
    const created = createBooking(
      {
        cafeId: activeCafe.id,
        customerName: mode === 'blocked' ? customerName || 'Maintenance / Private Block' : customerName || 'Walk-in Player',
        customerPhone: mode === 'blocked' ? '' : customerPhone,
        stationType: selectedStation.type,
        customStationType: selectedStation.type === 'Other' ? selectedStation.customTypeName : undefined,
        stationIds: [selectedStation.id],
        seats: 1,
        playersCount: isTable ? Math.min(playersCount, selectedStation.playersPerTable || 4) : undefined,
        date,
        startHour,
        durationHours,
        chargeUnit: rateDetails.chargeUnit,
        framePrice: rateDetails.framePrice,
        gameName: mode === 'walkin' && !isTable && gameName ? gameName : undefined,
        totalAmount,
        paidFullAmount: paidFull,
        paymentMode: mode === 'blocked' ? 'Unpaid' : paymentMode,
        status: 'confirmed',
        source: mode === 'blocked' ? 'blocked' : 'manual',
        preOrderItems: [],
        notes,
      },
      { skipTimeValidation: true }
    );
    if (!created) return;
    setCustomerName('');
    setCustomerPhone('');
    setGameName('');
    setNotes('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-[#262626] bg-[#121212] p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-xl font-bold text-[#FFFFFF]">Manual Walk-In or Block Slot</h2>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Shows as Booked with the customer name, blocks the slot online, and can be started with &ldquo;Start session&rdquo;.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0A0A0A] border border-[#262626] mb-5">
          <button
            type="button"
            onClick={() => setMode('walkin')}
            className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              mode === 'walkin' ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF] hover:text-[#FFFFFF]'
            }`}
          >
            Walk-In / Phone Booking
          </button>
          <button
            type="button"
            onClick={() => setMode('blocked')}
            className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              mode === 'blocked' ? 'bg-[#EF4444] text-white' : 'text-[#9CA3AF] hover:text-[#FFFFFF]'
            }`}
          >
            Block for Maintenance / Private
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Station</label>
              <select
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
              >
                {cafeStations.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label || st.code} · {getStationTypeKey(st.type, st.customTypeName)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Date</label>
              <input
                type="date"
                value={date}
                min={todayISO}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Start Time</label>
              <select
                value={startHour}
                onChange={(e) => setStartHour(Number(e.target.value))}
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm font-mono text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
              >
                {(slotHours.length ? slotHours : [startHour]).map((h) => (
                  <option key={h} value={h}>
                    {formatHourLabel(h)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Duration (Hours)</label>
              <select
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm font-mono text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
              >
                {[1, 1.5, 2, 3, 4, 5].map((d) => (
                  <option key={d} value={d}>
                    {d} hr{d > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#9CA3AF] mb-1">
              {mode === 'blocked' ? 'Block Reason / Label' : 'Customer Name'}
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={mode === 'blocked' ? 'e.g., GPU upgrade / Private squad' : 'Enter customer name'}
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
              required
            />
          </div>

          {mode === 'walkin' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9CA3AF] mb-1">Phone (optional)</label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit phone"
                    className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm font-mono text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
                  />
                </div>
                {isTable ? (
                  <div>
                    <label className="block text-xs text-[#9CA3AF] mb-1">
                      Players (optional, max {selectedStation?.playersPerTable || 4})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={selectedStation?.playersPerTable || 4}
                      value={playersCount}
                      onChange={(e) => setPlayersCount(Math.max(1, Number(e.target.value)))}
                      className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm font-mono text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
                    />
                  </div>
                ) : activeCafe.games.length > 0 ? (
                  <div>
                    <label className="block text-xs text-[#9CA3AF] mb-1">Game (optional)</label>
                    <select
                      value={gameName}
                      onChange={(e) => setGameName(e.target.value)}
                      className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
                    >
                      <option value="">Choose later</option>
                      {activeCafe.games.map((g) => (
                        <option key={g.id} value={g.name}>
                          {g.name} ({g.platform})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Payment Status / Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
                >
                  <option value="Cash">Paid in full — Cash</option>
                  <option value="UPI">Paid in full — UPI</option>
                  <option value="Card">Paid in full — Card</option>
                  <option value="Unpaid">Unpaid (collect at counter)</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs text-[#9CA3AF] mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes for the counter team"
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
            />
          </div>

          {mode === 'walkin' && (
            <div className="flex items-center justify-between rounded-lg border border-[#262626] bg-[#0A0A0A] px-4 py-3">
              <span className="text-xs text-[#9CA3AF]">
                Full bill ({rateDetails.label} · {formatINR(rateDetails.chargeUnit === 'per_frame' ? (rateDetails.framePrice || rateDetails.rate) : rateDetails.rate)}{formatChargeUnitSuffix(rateDetails.chargeUnit)})
              </span>
              <span className="font-mono font-bold tabular-nums text-base text-[#FF8A00]">
                {formatINR(totalAmount)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#262626] bg-[#1A1A1A] text-[#FFFFFF] hover:bg-[#262626] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white hover:brightness-95 cursor-pointer"
            >
              {mode === 'blocked' ? 'Block Slot Now' : 'Save & Book Slot'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
