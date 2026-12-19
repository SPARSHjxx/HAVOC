import React, { useState } from 'react';
import { Plus, Trash2, Pencil, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ChargeUnit, RateSlot, StationType } from '../../types';
import {
  STANDARD_STATION_TYPES,
  formatChargeUnitSuffix,
  formatDaysShort,
  formatHourLabel,
  formatINR,
  getStationTypeKey,
} from '../../services/integrations';

const DAY_BUTTONS = [
  { label: 'M', val: 1 },
  { label: 'T', val: 2 },
  { label: 'W', val: 3 },
  { label: 'T', val: 4 },
  { label: 'F', val: 5 },
  { label: 'S', val: 6 },
  { label: 'S', val: 0 },
];

export const SlotRatesEditor: React.FC = () => {
  const { activeCafe, addRateSlot, updateRateSlot, deleteRateSlot } = useApp();
  const [editing, setEditing] = useState<RateSlot | null>(null);
  const [stationType, setStationType] = useState<StationType>('PC');
  const [customTypeName, setCustomTypeName] = useState('');
  const [chargeUnit, setChargeUnit] = useState<ChargeUnit>('per_hour');
  const [label, setLabel] = useState('Weekday Daytime');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [startHour, setStartHour] = useState(10);
  const [endHour, setEndHour] = useState(16);
  const [hourlyRate, setHourlyRate] = useState(50);

  if (!activeCafe) return null;

  const toggleDay = (d: number) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const resetForm = () => {
    setEditing(null);
    setStationType('PC');
    setCustomTypeName('');
    setChargeUnit('per_hour');
    setLabel('Weekday Daytime');
    setDays([1, 2, 3, 4, 5]);
    setStartHour(10);
    setEndHour(16);
    setHourlyRate(50);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (days.length === 0 || endHour <= startHour || hourlyRate <= 0) return;
    if (stationType === 'Other' && !customTypeName.trim()) return;
    const typeLabel = getStationTypeKey(stationType, customTypeName);
    const payload = {
      stationType,
      customTypeName: stationType === 'Other' ? customTypeName.trim() : undefined,
      chargeUnit,
      label: label.trim() || `${typeLabel} Slot`,
      days,
      startHour,
      endHour,
      hourlyRate,
      framePrice: chargeUnit === 'per_frame' ? hourlyRate : undefined,
    };
    if (editing) {
      updateRateSlot({ ...payload, id: editing.id });
    } else {
      addRateSlot(payload);
    }
    resetForm();
  };

  const startEdit = (slot: RateSlot) => {
    setEditing(slot);
    setStationType(slot.stationType);
    setCustomTypeName(slot.customTypeName || '');
    setChargeUnit(slot.chargeUnit || 'per_hour');
    setLabel(slot.label);
    setDays(slot.days);
    setStartHour(slot.startHour);
    setEndHour(slot.endHour);
    setHourlyRate(slot.chargeUnit === 'per_frame' ? (slot.framePrice || slot.hourlyRate) : slot.hourlyRate);
  };

  const rateInputLabel =
    chargeUnit === 'per_minute'
      ? 'Rate (₹/minute)'
      : chargeUnit === 'per_frame'
      ? 'Price per frame (₹)'
      : 'Rate (₹/hour)';

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[#FFFFFF]">
            {editing ? `Edit rate slot: ${editing.label}` : 'Add a time-slot rate'}
          </p>
          {editing && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-[#9CA3AF] hover:text-[#FFFFFF] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-3">
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Station Type</label>
            <select
              value={stationType}
              onChange={(e) => setStationType(e.target.value as StationType)}
              className="w-full rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs text-[#FFFFFF]"
            >
              {STANDARD_STATION_TYPES.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>
          </div>
          {stationType === 'Other' && (
            <div className="sm:col-span-3">
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Custom Type Name</label>
              <input
                type="text"
                value={customTypeName}
                onChange={(e) => setCustomTypeName(e.target.value)}
                placeholder="e.g., VR, Racing Sim"
                className="w-full rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs text-[#FFFFFF]"
                required
              />
            </div>
          )}
          <div className={stationType === 'Other' ? 'sm:col-span-3' : 'sm:col-span-3'}>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Charge By</label>
            <select
              value={chargeUnit}
              onChange={(e) => setChargeUnit(e.target.value as ChargeUnit)}
              className="w-full rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs text-[#FFFFFF]"
            >
              <option value="per_hour">Per hour</option>
              <option value="per_minute">Per minute</option>
              <option value="per_frame">Per frame / game</option>
            </select>
          </div>
          <div className={stationType === 'Other' ? 'sm:col-span-3' : 'sm:col-span-3'}>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Label</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Evening Peak"
              className="w-full rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs text-[#FFFFFF]"
              required
            />
          </div>
          <div className={stationType === 'Other' ? 'sm:col-span-12' : 'sm:col-span-3'}>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">{rateInputLabel}</label>
            <input
              type="number"
              min={1}
              step={chargeUnit === 'per_minute' ? '0.5' : '1'}
              value={hourlyRate}
              onChange={(e) => setHourlyRate(Math.max(0.5, Number(e.target.value)))}
              className="w-full rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
              required
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Days</label>
            <div className="flex items-center gap-1">
              {DAY_BUTTONS.map((d) => (
                <button
                  key={d.val}
                  type="button"
                  onClick={() => toggleDay(d.val)}
                  className={`w-8 h-8 rounded-md text-xs font-semibold border cursor-pointer ${
                    days.includes(d.val)
                      ? 'border-[#FF8A00] bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white'
                      : 'border-[#262626] bg-[#121212] text-[#9CA3AF]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setDays([1, 2, 3, 4, 5])}
                className="ml-2 text-[11px] text-[#9CA3AF] hover:text-[#FFFFFF] underline cursor-pointer"
              >
                Mon–Fri
              </button>
              <button
                type="button"
                onClick={() => setDays([0, 6])}
                className="text-[11px] text-[#9CA3AF] hover:text-[#FFFFFF] underline cursor-pointer"
              >
                Sat–Sun
              </button>
            </div>
          </div>

          <div className="flex items-end gap-2">
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">From</label>
              <select
                value={startHour}
                onChange={(e) => setStartHour(Number(e.target.value))}
                className="rounded-lg border border-[#262626] bg-[#121212] px-2.5 py-2 text-xs font-mono text-[#FFFFFF]"
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {formatHourLabel(h)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">To</label>
              <select
                value={endHour}
                onChange={(e) => setEndHour(Number(e.target.value))}
                className="rounded-lg border border-[#262626] bg-[#121212] px-2.5 py-2 text-xs font-mono text-[#FFFFFF]"
              >
                {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
                  <option key={h} value={h}>
                    {h === 24 ? '12:00 AM' : formatHourLabel(h)}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={days.length === 0 || endHour <= startHour || (stationType === 'Other' && !customTypeName.trim())}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> {editing ? 'Update' : 'Add Slot'}
            </button>
          </div>
        </div>
      </form>

      {activeCafe.slotRates.length === 0 ? (
        <div className="rounded-lg border border-[#262626] bg-[#0A0A0A] p-6 text-center text-xs text-[#9CA3AF]">
          No rate slots added yet. Example: PC · Mon–Fri · 10:00 AM–4:00 PM = ₹50/hr, or Snooker · ₹150/frame.
        </div>
      ) : (
        <div className="divide-y divide-[#262626] rounded-xl border border-[#262626] bg-[#0A0A0A]">
          {activeCafe.slotRates.map((slot) => {
            const typeDisplay = getStationTypeKey(slot.stationType, slot.customTypeName);
            const displayAmount = slot.chargeUnit === 'per_frame' ? (slot.framePrice || slot.hourlyRate) : slot.hourlyRate;
            return (
              <div key={slot.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#FFFFFF]">
                    {typeDisplay} · {slot.label}
                  </p>
                  <p className="text-[#9CA3AF] font-mono text-[11px] mt-0.5">
                    {formatDaysShort(slot.days)} · {formatHourLabel(slot.startHour)} –{' '}
                    {slot.endHour === 24 ? '12:00 AM' : formatHourLabel(slot.endHour)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-sm text-[#FF8A00] tabular-nums">
                    {formatINR(displayAmount)}{formatChargeUnitSuffix(slot.chargeUnit)}
                  </span>
                  <button
                    type="button"
                    onClick={() => startEdit(slot)}
                    className="p-1.5 rounded border border-[#262626] text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer"
                    aria-label="Edit rate slot"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRateSlot(slot.id)}
                    className="p-1.5 rounded border border-[#262626] text-[#9CA3AF] hover:text-[#EF4444] cursor-pointer"
                    aria-label="Delete rate slot"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
