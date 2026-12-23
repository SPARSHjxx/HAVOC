import React from 'react';
import { ArrowRight, AlertTriangle, Plus, Rocket, Check } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatINR, formatHourLabel } from '../../services/integrations';

interface OwnerHomeProps {
  onNavigate: (tab: string) => void;
  onOpenWalkIn: () => void;
  onResumeSetup?: () => void;
}

export const OwnerHome: React.FC<OwnerHomeProps> = ({ onNavigate, onOpenWalkIn, onResumeSetup }) => {
  const { db, activeCafe, publishCafe, getCafeFollowerCount } = useApp();
  if (!activeCafe) return null;

  const stations = db.stations.filter((s) => s.cafeId === activeCafe.id);
  const running = stations.filter((s) => s.status === 'running' || s.status === 'paused');
  const free = stations.filter((s) => s.status === 'free');
  const booked = stations.filter((s) => s.status === 'booked');
  const maintenance = stations.filter((s) => s.status === 'maintenance');

  const latestDay = db.dailyMetrics[db.dailyMetrics.length - 1];
  const todayRevenue = (latestDay?.gamingRevenue || 0) + (latestDay?.foodRevenue || 0);
  const pendingBookings = db.bookings.filter((b) => b.cafeId === activeCafe.id && b.status === 'pending_payment');
  const upcomingBookings = db.bookings.filter(
    (b) => b.cafeId === activeCafe.id && (b.status === 'confirmed' || b.status === 'pending_payment')
  );
  const lowStock = db.menuItems.filter((m) => m.cafeId === activeCafe.id && m.stock <= m.lowStockThreshold);
  const pendingOrders = db.foodOrders.filter((o) => o.cafeId === activeCafe.id && o.status === 'preparing');
  const topFood = [...db.menuItems]
    .filter((m) => m.cafeId === activeCafe.id)
    .sort((a, b) => b.soldCount - a.soldCount)
    .slice(0, 4);

  const extendRequests = stations.filter((s) => s.session?.extendRequestedMinutes);

  // Setup checklist shown until published and complete
  const checklist = [
    { done: Boolean(activeCafe.name && activeCafe.area && activeCafe.city), label: 'Cafe info & address', tab: 'setup' },
    { done: stations.length > 0, label: 'Stations added', tab: 'stations' },
    { done: activeCafe.slotRates.length > 0, label: 'Slot rates configured', tab: 'setup' },
    { done: activeCafe.games.length > 0, label: 'Games added', tab: 'games' },
    { done: Boolean(activeCafe.upiId || activeCafe.paymentQrImage), label: 'Payment QR / UPI ID', tab: 'setup' },
    { done: activeCafe.isPublished, label: 'Cafe published', tab: 'setup' },
  ];
  const doneCount = checklist.filter((c) => c.done).length;
  const showChecklist = !activeCafe.isPublished || doneCount < checklist.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#9CA3AF]">
            {activeCafe.area}, {activeCafe.city} · {activeCafe.workingHours}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF] mt-1">
            {activeCafe.name} Overview
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenWalkIn}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white hover:brightness-95 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Walk-In
          </button>
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[#262626] bg-[#121212] text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer whitespace-nowrap"
          >
            Open Live Grid
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Setup Checklist / Progress Bar */}
      {showChecklist && (
        <div className="rounded-xl border border-[#22D3EE]/40 bg-[#121212] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#FFFFFF]">Cafe Setup Checklist</h2>
              <p className="text-xs text-[#9CA3AF] mt-0.5">
                {doneCount} of {checklist.length} completed
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onResumeSetup && (
                <button
                  type="button"
                  onClick={onResumeSetup}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#22D3EE]/50 bg-[#22D3EE]/10 text-[#22D3EE] text-xs font-semibold hover:bg-[#22D3EE]/20 cursor-pointer"
                >
                  Resume setup guide ({activeCafe.onboardingStep ? `Step ${activeCafe.onboardingStep} of 6` : 'Continue'})
                </button>
              )}
              {!activeCafe.isPublished && doneCount >= 5 && (
                <button
                  type="button"
                  onClick={() => publishCafe(activeCafe.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
                >
                  <Rocket className="w-3.5 h-3.5" /> Publish cafe
                </button>
              )}
            </div>
          </div>
          <div className="h-2 rounded-full bg-[#0A0A0A] overflow-hidden">
            <div
              className="h-full bg-[#22D3EE] transition-all"
              style={{ width: `${(doneCount / checklist.length) * 100}%` }}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
            {checklist.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className="flex items-center gap-1.5 rounded-lg border border-[#262626] bg-[#0A0A0A] px-2.5 py-2 text-left hover:border-[#FF8A00] cursor-pointer"
              >
                {item.done ? (
                  <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                ) : (
                  <span className="w-3.5 h-3.5 text-center text-[#F59E0B] shrink-0">○</span>
                )}
                <span className={`truncate ${item.done ? 'text-[#FFFFFF]' : 'text-[#9CA3AF]'}`}>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-5">
          <p className="text-xs text-[#9CA3AF]">Today's Revenue</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#FF8A00] mt-2">
            {formatINR(todayRevenue)}
          </p>
          <p className="text-xs text-[#6B7280] mt-1.5 tabular-nums">
            Gaming {formatINR(latestDay?.gamingRevenue || 0)} · Food {formatINR(latestDay?.foodRevenue || 0)}
          </p>
        </div>
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-5">
          <p className="text-xs text-[#9CA3AF]">Active Sessions</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#FFFFFF] mt-2">
            {running.length} <span className="text-sm font-normal text-[#6B7280]">/ {stations.length}</span>
          </p>
          <p className="text-xs text-[#6B7280] mt-1.5 tabular-nums">
            {free.length} free · {booked.length} booked · {maintenance.length} maint.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('followers')}
          className="text-left rounded-xl border border-[#262626] bg-[#121212] p-5 hover:border-[#22D3EE]/50 transition-colors cursor-pointer"
        >
          <p className="text-xs text-[#9CA3AF]">Followers</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#22D3EE] mt-2">
            {getCafeFollowerCount(activeCafe.id)}
          </p>
          <p className="text-xs text-[#6B7280] mt-1.5">
            {activeCafe.isPublished ? 'View followers list' : 'Publish to gain followers'}
          </p>
        </button>
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-5">
          <p className="text-xs text-[#9CA3AF]">Average Rating</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#FFFFFF] mt-2">
            {activeCafe.rating.toFixed(1)} <span className="text-sm font-normal text-[#6B7280]">/ 5.0</span>
          </p>
          <p className="text-xs text-[#6B7280] mt-1.5 tabular-nums">
            {activeCafe.reviewCount} reviews · {activeCafe.reviewLinksSentCount || 0} Google links sent
          </p>
        </div>
      </div>

      {/* Actionable Alerts */}
      {(pendingBookings.length > 0 || lowStock.length > 0 || pendingOrders.length > 0 || extendRequests.length > 0) && (
        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/5 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F59E0B] mb-3">
            <AlertTriangle className="w-4 h-4" />
            <span>Action needed at counter</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {pendingBookings.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('bookings')}
                className="text-left rounded-lg border border-[#262626] bg-[#121212] p-3 hover:border-[#F59E0B] cursor-pointer"
              >
                <p className="font-semibold text-[#FFFFFF]">
                  {pendingBookings.length} booking{pendingBookings.length > 1 ? 's' : ''} pending UPI check
                </p>
                <p className="text-[#9CA3AF] mt-1">Verify Booking ID in bank/UPI app & confirm.</p>
              </button>
            )}
            {pendingOrders.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('food')}
                className="text-left rounded-lg border border-[#262626] bg-[#121212] p-3 hover:border-[#F59E0B] cursor-pointer"
              >
                <p className="font-semibold text-[#FFFFFF]">
                  {pendingOrders.length} seat food order{pendingOrders.length > 1 ? 's' : ''} preparing
                </p>
                <p className="text-[#9CA3AF] mt-1">Tap to mark delivered on Food POS screen.</p>
              </button>
            )}
            {lowStock.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('food')}
                className="text-left rounded-lg border border-[#262626] bg-[#121212] p-3 hover:border-[#F59E0B] cursor-pointer"
              >
                <p className="font-semibold text-[#FFFFFF]">{lowStock.length} low-stock menu items</p>
                <p className="text-[#9CA3AF] mt-1 truncate">{lowStock.map((m) => `${m.name} (${m.stock})`).join(' · ')}</p>
              </button>
            )}
            {extendRequests.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onNavigate('live')}
                className="text-left rounded-lg border border-[#262626] bg-[#121212] p-3 hover:border-[#FF8A00] cursor-pointer"
              >
                <p className="font-semibold text-[#FFFFFF]">
                  {s.code} asked to extend +{s.session?.extendRequestedMinutes}m
                </p>
                <p className="text-[#9CA3AF] mt-1">{s.session?.customerName} waiting for counter approval.</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lower Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-[#262626] bg-[#121212] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#262626] flex items-center justify-between">
            <h2 className="font-semibold text-sm text-[#FFFFFF]">Upcoming Bookings</h2>
            <button type="button" onClick={() => onNavigate('bookings')} className="text-xs text-[#FF8A00] hover:underline cursor-pointer">
              View all
            </button>
          </div>
          {upcomingBookings.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#9CA3AF]">No bookings yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#6B7280] border-b border-[#262626]">
                    <th className="px-5 py-3 font-medium">Booking</th>
                    <th className="px-3 py-3 font-medium">Player</th>
                    <th className="px-3 py-3 font-medium">Slot</th>
                    <th className="px-5 py-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]">
                  {upcomingBookings.slice(0, 5).map((bk) => (
                    <tr key={bk.id} className="hover:bg-[#1A1A1A]/50">
                      <td className="px-5 py-3 font-mono text-xs text-[#FFFFFF]">{bk.id}</td>
                      <td className="px-3 py-3">
                        <p className="text-xs font-medium text-[#FFFFFF]">{bk.customerName}</p>
                        <p className="text-[11px] text-[#6B7280]">
                          {bk.stationType} × {bk.seats} · {bk.source}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs text-[#9CA3AF] font-mono tabular-nums whitespace-nowrap">
                        {formatHourLabel(bk.startHour)} ({bk.durationHours}h)
                      </td>
                      <td className="px-5 py-3 text-right text-xs whitespace-nowrap">
                        <span
                          className={
                            bk.status === 'pending_payment'
                              ? 'text-[#F59E0B] font-medium'
                              : bk.source === 'blocked'
                              ? 'text-[#EF4444] font-medium'
                              : 'text-[#10B981] font-medium'
                          }
                        >
                          {bk.status === 'pending_payment' ? 'Pending check' : bk.source === 'blocked' ? 'Blocked' : 'Confirmed'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-[#262626] bg-[#121212] p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-sm text-[#FFFFFF]">Top-Selling Food & Drinks</h2>
              <button type="button" onClick={() => onNavigate('food')} className="text-xs text-[#FF8A00] hover:underline cursor-pointer">
                Manage menu
              </button>
            </div>
            {topFood.length === 0 ? (
              <p className="text-xs text-[#9CA3AF]">No menu items yet.</p>
            ) : (
              <div className="space-y-3">
                {topFood.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#FFFFFF] truncate">{item.name}</p>
                      <p className="text-[#6B7280]">{item.category} · {formatINR(item.price)}</p>
                    </div>
                    <span className="font-mono tabular-nums text-[#FFFFFF] shrink-0">{item.soldCount} sold</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#262626] bg-[#121212] p-5">
            <p className="text-xs text-[#9CA3AF]">Extra Revenue Brought by HAVOC</p>
            <p className="font-mono tabular-nums text-2xl font-bold text-[#22D3EE] mt-2">
              {formatINR(
                activeCafe.extraAppRevenue +
                  activeCafe.extraOfferRevenue +
                  activeCafe.extraFollowerRevenue +
                  activeCafe.extraComboRevenue
              )}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('growth')}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A00] hover:underline cursor-pointer"
            >
              Open Income Growth Tools <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
