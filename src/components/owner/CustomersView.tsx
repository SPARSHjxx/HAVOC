import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Gamepad2,
  Mail,
  Phone,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { computeDaysInactive, formatINR } from '../../services/integrations';

type SortKey = 'visits' | 'spend' | 'lastVisit';

export const CustomersView: React.FC = () => {
  const { db, activeCafe, topUpCustomerCredit, addCustomer } = useApp();
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [inactiveOnly, setInactiveOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('lastVisit');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [topUpId, setTopUpId] = useState<string | null>(null);
  const [topUpAmt, setTopUpAmt] = useState(500);

  if (!activeCafe) return null;

  // STRICT cafe isolation: ONLY customers belonging to activeCafe.id
  const cafeCustomers = useMemo(
    () =>
      db.customers
        .filter((c) => c.cafeId === activeCafe.id)
        .map((c) => ({
          ...c,
          daysInactive: computeDaysInactive(c.lastVisit),
          pastSessions: Array.isArray(c.pastSessions) ? c.pastSessions : [],
          favouriteGames: Array.isArray(c.favouriteGames) ? c.favouriteGames : [],
          totalHoursPlayed: c.totalHoursPlayed || 0,
          gamingSpend: c.gamingSpend || 0,
          foodSpend: c.foodSpend || 0,
        })),
    [db.customers, activeCafe.id]
  );

  const inactiveCount = useMemo(
    () => cafeCustomers.filter((c) => c.daysInactive >= 10).length,
    [cafeCustomers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cafeCustomers
      .filter((c) => {
        const matchText =
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          (c.email || '').toLowerCase().includes(q) ||
          c.favouriteGames.some((g) => g.toLowerCase().includes(q));
        const matchTier = tierFilter === 'all' || c.tier === tierFilter;
        const matchInactive = !inactiveOnly || c.daysInactive >= 10;
        return matchText && matchTier && matchInactive;
      })
      .sort((a, b) => {
        if (sortBy === 'visits') return b.visits - a.visits;
        if (sortBy === 'spend') return b.totalSpend - a.totalSpend;
        return (b.lastVisit || '').localeCompare(a.lastVisit || '');
      });
  }, [cafeCustomers, search, tierFilter, inactiveOnly, sortBy]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addCustomer(newName.trim(), newPhone, newEmail);
    setNewName('');
    setNewPhone('');
    setNewEmail('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Customers</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Auto-created from every online booking, manual slot, and walk-in session at {activeCafe.name}. Matched by Google account first, then phone number.
          </p>
        </div>
        <span className="font-mono text-xs text-[#9CA3AF] whitespace-nowrap">
          {cafeCustomers.length} customers · {inactiveCount} inactive 10+ days
        </span>
      </div>

      {/* Manual Quick Add (phone optional for walk-ins) */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-[#262626] bg-[#121212] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3"
      >
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Customer name (required)"
          className="sm:col-span-4 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-white focus:border-[#FF8A00] focus:outline-none"
          required
        />
        <input
          type="tel"
          value={newPhone}
          onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
          placeholder="Phone (optional)"
          className="sm:col-span-3 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-white focus:border-[#FF8A00] focus:outline-none"
        />
        <input
          type="email"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          placeholder="Email (optional)"
          className="sm:col-span-3 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-white focus:border-[#FF8A00] focus:outline-none"
        />
        <button
          type="submit"
          className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer whitespace-nowrap hover:brightness-110"
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </form>

      {/* Search, Sort & Filters */}
      <div className="flex flex-col lg:flex-row gap-3 justify-between">
        <div className="flex flex-col sm:flex-row gap-2 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email, game..."
              className="w-full rounded-lg border border-[#262626] bg-[#121212] pl-9 pr-3 py-2 text-xs text-white focus:border-[#FF8A00] focus:outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs text-white focus:border-[#FF8A00] focus:outline-none"
            aria-label="Sort customers"
          >
            <option value="lastVisit">Sort: Last visit</option>
            <option value="visits">Sort: Most visits</option>
            <option value="spend">Sort: Highest spend</option>
          </select>

          <button
            type="button"
            onClick={() => setInactiveOnly((v) => !v)}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              inactiveOnly
                ? 'border-[#F73B00] bg-[#F73B00]/15 text-[#FF8A00]'
                : 'border-[#262626] bg-[#121212] text-[#9CA3AF] hover:text-white'
            }`}
          >
            Inactive for 10+ days ({inactiveCount})
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121212] border border-[#262626] w-fit overflow-x-auto">
          {['all', 'Platinum', 'Gold', 'Silver', 'Bronze'].map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setTierFilter(tier)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tierFilter === tier ? 'bg-[#1A1A1A] text-white' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              {tier === 'all' ? 'All' : tier}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[#9CA3AF] border-b border-[#262626]">
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Tier</th>
                <th className="px-4 py-3 font-medium text-right">Visits</th>
                <th className="px-4 py-3 font-medium text-right">Hours</th>
                <th className="px-4 py-3 font-medium text-right">Total Spend</th>
                <th className="px-4 py-3 font-medium text-right">Credit</th>
                <th className="px-4 py-3 font-medium text-right">Last Visit</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262626] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-xs text-[#9CA3AF]">
                    {inactiveOnly
                      ? 'No customers inactive for 10+ days.'
                      : 'No customers yet. Start a session or add a walk-in to build your cafe customer list automatically.'}
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const isOpen = expandedId === c.id;
                  return (
                    <React.Fragment key={c.id}>
                      <tr className="hover:bg-[#1A1A1A]/60">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : c.id)}
                            className="flex items-start gap-2 text-left cursor-pointer"
                          >
                            <span className="mt-0.5 text-[#9CA3AF]">
                              {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </span>
                            <div>
                              <p className="font-semibold text-white">
                                {c.name}{' '}
                                {c.daysInactive >= 10 && (
                                  <span className="ml-1.5 text-[10px] font-medium text-[#FF8A00]">
                                    · {c.daysInactive}d ago
                                  </span>
                                )}
                              </p>
                              <p className="font-mono text-[11px] text-[#9CA3AF]">
                                {c.phone ? `+91 ${c.phone}` : 'Walk-in (no phone)'}
                                {c.email ? ` · ${c.email}` : ''}
                              </p>
                            </div>
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              c.tier === 'Platinum'
                                ? 'text-[#FF8A00] font-bold'
                                : c.tier === 'Gold'
                                ? 'text-[#F59E0B] font-semibold'
                                : c.tier === 'Silver'
                                ? 'text-white font-medium'
                                : 'text-[#9CA3AF]'
                            }
                          >
                            {c.tier}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-white">{c.visits}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9CA3AF]">
                          {c.totalHoursPlayed.toFixed(1)}h
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-white font-semibold">
                          {formatINR(c.totalSpend)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#10B981]">
                          {formatINR(c.creditBalance)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#9CA3AF] whitespace-nowrap">
                          {c.lastVisit}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {topUpId === c.id ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={50}
                                value={topUpAmt}
                                onChange={(e) => setTopUpAmt(Number(e.target.value))}
                                className="w-16 rounded border border-[#262626] bg-[#0A0A0A] px-1.5 py-1 text-[11px] font-mono text-white"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  topUpCustomerCredit(c.id, topUpAmt);
                                  setTopUpId(null);
                                }}
                                className="px-2 py-1 rounded bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-[11px] font-bold cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setTopUpId(c.id);
                                setTopUpAmt(500);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#262626] bg-[#1A1A1A] text-[11px] text-white hover:border-[#FF8A00] cursor-pointer"
                            >
                              <Wallet className="w-3 h-3" /> Credit
                            </button>
                          )}
                        </td>
                      </tr>

                      {isOpen && (
                        <tr className="bg-[#0A0A0A]">
                          <td colSpan={8} className="px-6 py-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                              <div className="space-y-1.5">
                                <p className="text-[11px] uppercase tracking-wider text-[#9CA3AF]">Contact & Dates</p>
                                <p className="flex items-center gap-1.5 text-white">
                                  <Phone className="w-3.5 h-3.5 text-[#FF8A00]" />
                                  {c.phone ? `+91 ${c.phone}` : 'No phone recorded'}
                                </p>
                                <p className="flex items-center gap-1.5 text-white">
                                  <Mail className="w-3.5 h-3.5 text-[#FF8A00]" />
                                  {c.email || 'Not linked to Google'}
                                </p>
                                <p className="flex items-center gap-1.5 text-[#9CA3AF] font-mono">
                                  <Clock className="w-3.5 h-3.5" /> First: {c.firstVisit} · Last: {c.lastVisit}
                                </p>
                              </div>

                              <div className="space-y-1.5">
                                <p className="text-[11px] uppercase tracking-wider text-[#9CA3AF]">Spend Breakdown</p>
                                <p className="text-white font-mono">
                                  Gaming: {formatINR(c.gamingSpend)} · Food: {formatINR(c.foodSpend)}
                                </p>
                                <p className="text-[#FF8A00] font-mono">
                                  Loyalty Points: {c.loyaltyPoints} pts
                                </p>
                                <p className="text-[#9CA3AF] font-mono">
                                  Total Hours Played: {c.totalHoursPlayed.toFixed(1)}h
                                </p>
                              </div>

                              <div className="space-y-1.5">
                                <p className="text-[11px] uppercase tracking-wider text-[#9CA3AF]">Favourite Games</p>
                                {c.favouriteGames.length === 0 ? (
                                  <p className="text-[#9CA3AF]">No games recorded yet</p>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {c.favouriteGames.map((g) => (
                                      <span
                                        key={g}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1A1A1A] border border-[#262626] text-[11px] text-white"
                                      >
                                        <Gamepad2 className="w-3 h-3 text-[#FF8A00]" /> {g}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="border-t border-[#262626] pt-3">
                              <p className="text-[11px] uppercase tracking-wider text-[#9CA3AF] mb-2">
                                Past Sessions & Bills ({c.pastSessions.length})
                              </p>
                              {c.pastSessions.length === 0 ? (
                                <p className="text-xs text-[#9CA3AF]">No session records yet.</p>
                              ) : (
                                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                  {c.pastSessions.map((ps) => (
                                    <div
                                      key={ps.sessionId}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-[11px]"
                                    >
                                      <span className="font-mono text-white">
                                        {ps.date} · {ps.stationCode} · {ps.durationMinutes}m
                                        {ps.gameName ? ` · ${ps.gameName}` : ''}
                                      </span>
                                      <span className="font-mono text-[#9CA3AF]">
                                        {ps.billId ? `${ps.billId} · ` : ''}
                                        {ps.paymentMode ? `${ps.paymentMode} · ` : ''}
                                        <strong className="text-white">{formatINR(ps.total)}</strong> ({ps.status})
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
