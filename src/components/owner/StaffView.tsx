import React, { useState } from 'react';
import { Plus, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../services/integrations';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const StaffView: React.FC = () => {
  const { db, activeCafe, addStaffMember, toggleStaffAttendance, updateStaffPay, openCashShift, closeCashShift } = useApp();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'Manager' | 'Counter Staff' | 'Technician'>('Counter Staff');
  const [salary, setSalary] = useState(18000);

  const [openingCash, setOpeningCash] = useState(0);
  const [shiftStaff, setShiftStaff] = useState('');
  const [countedCashInput, setCountedCashInput] = useState<number>(0);

  if (!activeCafe) return null;

  const staff = db.staff.filter((s) => s.cafeId === activeCafe.id);
  const shifts = db.shifts.filter((s) => s.cafeId === activeCafe.id);
  const openShift = shifts.find((s) => s.status === 'open');
  const selectedShiftStaff = shiftStaff || staff[0]?.name || 'Owner';

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addStaffMember({ name: name.trim(), phone, role, monthlySalary: salary });
    setName('');
    setPhone('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">Staff, Roster & Cash Shifts</h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Attendance, weekly shifts, pay tracking, and counter cash open/close with mismatch alerts.
        </p>
      </div>

      {/* Cash Shift Reconciliation Panel */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-semibold text-sm text-[#FFFFFF]">Counter Cash Shift</h2>
          <span className={`text-xs font-semibold ${openShift ? 'text-[#10B981]' : 'text-[#9CA3AF]'}`}>
            {openShift ? `Open · ${openShift.staffName}` : 'No active shift'}
          </span>
        </div>

        {openShift ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="rounded-lg bg-[#0A0A0A] border border-[#262626] p-3">
              <p className="text-[11px] text-[#6B7280]">Opening Float</p>
              <p className="font-mono font-bold tabular-nums text-base text-[#FFFFFF] mt-0.5">
                {formatINR(openShift.openingCash)}
              </p>
            </div>
            <div className="rounded-lg bg-[#0A0A0A] border border-[#262626] p-3">
              <p className="text-[11px] text-[#6B7280]">Expected Cash</p>
              <p className="font-mono font-bold tabular-nums text-base text-[#FF8A00] mt-0.5">
                {formatINR(openShift.expectedCash)}
              </p>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Actual Counted Cash (₹)</label>
              <input
                type="number"
                value={countedCashInput}
                onChange={(e) => setCountedCashInput(Number(e.target.value))}
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm font-mono text-[#FFFFFF]"
              />
            </div>
            <button
              type="button"
              onClick={() => closeCashShift(openShift.id, countedCashInput)}
              className="py-2.5 px-4 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
            >
              Close & Verify Cash
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1">
              <label className="block text-xs text-[#9CA3AF] mb-1">Staff on Counter</label>
              <select
                value={selectedShiftStaff}
                onChange={(e) => setShiftStaff(e.target.value)}
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
              >
                <option value="Owner">Owner</option>
                {staff.map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Opening Cash (₹)</label>
              <input
                type="number"
                value={openingCash}
                onChange={(e) => setOpeningCash(Number(e.target.value))}
                className="w-40 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
              />
            </div>
            <button
              type="button"
              onClick={() => openCashShift(selectedShiftStaff, openingCash)}
              className="py-2 px-4 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
            >
              Open New Shift
            </button>
          </div>
        )}

        {/* Shift History with Mismatch Alert */}
        <div className="pt-3 border-t border-[#262626] space-y-2">
          {shifts.filter((s) => s.status === 'closed').map((sh) => {
            const hasMismatch = (sh.mismatch || 0) !== 0;
            return (
              <div
                key={sh.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                  hasMismatch ? 'border-[#EF4444]/40 bg-[#EF4444]/5' : 'border-[#262626] bg-[#0A0A0A]'
                }`}
              >
                <div className="flex items-center gap-2">
                  {hasMismatch ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#EF4444]" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                  )}
                  <span className="font-medium text-[#FFFFFF]">{sh.staffName}</span>
                  <span className="text-[#6B7280]">{sh.closedAt}</span>
                </div>
                <span className="font-mono tabular-nums text-[#9CA3AF]">
                  Expected {formatINR(sh.expectedCash)} · Counted {formatINR(sh.countedCash || 0)}{' '}
                  <strong className={hasMismatch ? 'text-[#EF4444]' : 'text-[#10B981]'}>
                    ({hasMismatch ? `${formatINR(sh.mismatch || 0)} mismatch` : 'Matched'})
                  </strong>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Staff Member */}
      <form onSubmit={handleAddStaff} className="rounded-xl border border-[#262626] bg-[#121212] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Staff full name"
          className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
          required
        />
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
          placeholder="Phone"
          className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as 'Manager' | 'Counter Staff' | 'Technician')}
          className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
        >
          <option value="Counter Staff">Counter Staff</option>
          <option value="Manager">Manager</option>
          <option value="Technician">Technician</option>
        </select>
        <input
          type="number"
          value={salary}
          onChange={(e) => setSalary(Number(e.target.value))}
          placeholder="Monthly salary"
          className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Staff
        </button>
      </form>

      {/* Staff Attendance & Pay Table */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[#6B7280] border-b border-[#262626]">
                <th className="px-4 py-3 font-medium">Staff</th>
                <th className="px-4 py-3 font-medium">Attendance</th>
                <th className="px-4 py-3 font-medium text-right">Monthly Pay</th>
                <th className="px-4 py-3 font-medium text-right">Paid</th>
                <th className="px-4 py-3 font-medium text-right">Quick Pay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262626]">
              {staff.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#6B7280]">
                    No staff added yet.
                  </td>
                </tr>
              ) : (
                staff.map((m) => (
                  <tr key={m.id} className="hover:bg-[#1A1A1A]/50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#FFFFFF]">{m.name}</p>
                      <p className="text-[#6B7280]">
                        {m.role} · +91 {m.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleStaffAttendance(m.id)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                          m.presentToday
                            ? 'border-[#10B981]/50 bg-[#10B981]/10 text-[#10B981]'
                            : 'border-[#262626] bg-[#0A0A0A] text-[#9CA3AF]'
                        }`}
                      >
                        {m.presentToday ? 'Present Today' : 'Absent / Off'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#FFFFFF]">
                      {formatINR(m.monthlySalary)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#FF8A00]">
                      {formatINR(m.paidThisMonth)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => updateStaffPay(m.id, 3000)}
                        className="px-2.5 py-1 rounded border border-[#262626] bg-[#1A1A1A] text-[11px] text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer"
                      >
                        Record +₹3,000
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Weekly Roster */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-x-auto">
        <div className="px-4 py-3 border-b border-[#262626] text-xs font-semibold text-[#FFFFFF]">
          Weekly Shift Roster
        </div>
        <table className="w-full text-xs min-w-[640px]">
          <thead>
            <tr className="text-[#6B7280] border-b border-[#262626]">
              <th className="px-4 py-2.5 text-left font-medium">Name</th>
              {DAYS.map((d) => (
                <th key={d} className="px-2 py-2.5 font-medium text-center">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#262626]">
            {staff.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-xs text-[#6B7280]">
                  Add staff to manage the weekly roster.
                </td>
              </tr>
            ) : (
              staff.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-2.5 font-medium text-[#FFFFFF]">{m.name}</td>
                  {DAYS.map((d) => (
                    <td
                      key={d}
                      className={`px-2 py-2.5 text-center font-mono text-[11px] ${
                        m.roster[d] === 'Off' ? 'text-[#6B7280]' : 'text-[#D1D5DB]'
                      }`}
                    >
                      {m.roster[d] || '—'}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
