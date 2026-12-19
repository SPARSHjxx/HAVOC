import React, { useState } from 'react';
import { MessageCircle, Megaphone, Tag, Users, Send, CheckCircle2, Plus } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useApp } from '../../context/AppContext';
import {
  STANDARD_STATION_TYPES,
  buildWhatsAppLink,
  formatChargeUnitSuffix,
  formatINR,
  getStationTypeKey,
} from '../../services/integrations';
import { StationType } from '../../types';

export const IncomeGrowthView: React.FC = () => {
  const {
    db,
    activeCafe,
    createOffer,
    toggleOffer,
    createAnnouncement,
    addWaitlistEntry,
    updateWaitlistStatus,
    replyToReview,
    logCampaign,
    getCafeFollowerCount,
  } = useApp();

  const [tab, setTab] = useState<'overview' | 'offers' | 'waitlist' | 'reviews' | 'whatsapp'>('overview');

  // Offer state
  const [offTitle, setOffTitle] = useState('');
  const [offCode, setOffCode] = useState('SLOW30');
  const [offDays, setOffDays] = useState('Tue–Thu');
  const [offTime, setOffTime] = useState('2:00 PM – 5:00 PM');
  const [offDisc, setOffDisc] = useState(20);
  const [offType, setOffType] = useState<StationType>('PC');

  // Announcement state
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annCat, setAnnCat] = useState<'New Game' | 'Setup Upgrade' | 'Weekend Offer' | 'Event'>('New Game');

  // Waitlist state
  const [wlName, setWlName] = useState('');
  const [wlPhone, setWlPhone] = useState('');
  const [wlType, setWlType] = useState<StationType>('PC');
  const [wlSize, setWlSize] = useState(2);

  // Review reply state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // WhatsApp campaign state
  const [campTemplate, setCampTemplate] = useState<'Offer' | 'Re-engagement' | 'Festival'>('Offer');
  const [campAudience, setCampAudience] = useState<'all' | 'inactive' | 'followers'>('inactive');
  const [campMsg, setCampMsg] = useState(
    `Hi! Missing your squad at ${activeCafe?.name || 'our cafe'}. Check out our latest slot deals on HAVOC!`
  );

  if (!activeCafe) return null;

  const followerCount = getCafeFollowerCount(activeCafe.id);
  const cafeOffers = db.offers.filter((o) => o.cafeId === activeCafe.id);
  const cafeAnnouncements = db.announcements.filter((a) => a.cafeId === activeCafe.id);
  const cafeWaitlist = db.waitlist.filter((w) => w.cafeId === activeCafe.id);
  const cafeReviews = db.reviews.filter((r) => r.cafeId === activeCafe.id);
  const cafeCustomers = db.customers.filter((c) => c.cafeId === activeCafe.id);
  const comboItems = db.menuItems.filter((m) => m.cafeId === activeCafe.id && m.isCombo);

  const totalExtra =
    activeCafe.extraAppRevenue +
    activeCafe.extraOfferRevenue +
    activeCafe.extraFollowerRevenue +
    activeCafe.extraComboRevenue;

  const convertedCount = cafeWaitlist.filter((w) => w.status === 'converted').length;
  const topCustomers = [...cafeCustomers].sort((a, b) => b.totalSpend - a.totalSpend).slice(0, 5);
  const audienceList = cafeCustomers.filter((c) => {
    if (campAudience === 'inactive') return c.daysInactive >= 10;
    if (campAudience === 'followers') return c.isFollower;
    return true;
  });

  const handleTemplateChange = (tpl: 'Offer' | 'Re-engagement' | 'Festival') => {
    setCampTemplate(tpl);
    if (tpl === 'Offer') {
      setCampMsg(`Flash deal at ${activeCafe.name}! Tue–Thu 2–5 PM, ₹20 off/hr on PC rigs. Book now on HAVOC with code MIDDAY20.`);
    } else if (tpl === 'Re-engagement') {
      setCampMsg(`Hey gamer! It's been a while since your last session at ${activeCafe.name}. Come back this week and get a free chilled drink on 2+ hour bookings!`);
    } else {
      setCampMsg(`Happy festive season from ${activeCafe.name}! Bring your squad for PS5 OLED & RTX 4070 sessions. Book your slots early on HAVOC.`);
    }
  };

  const handleCreateOffer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offTitle.trim()) return;
    createOffer({
      title: offTitle.trim(),
      code: offCode.trim().toUpperCase(),
      description: `${offDays} ${offTime} · ₹${offDisc} off per hour on ${offType}.`,
      daysLabel: offDays,
      timeWindow: offTime,
      discountPerHour: offDisc,
      stationTypes: [offType],
      active: true,
    });
    setOffTitle('');
  };

  const handlePostAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim()) return;
    createAnnouncement({
      title: annTitle.trim(),
      body: annBody.trim() || 'Check out what is new on our cafe page!',
      category: annCat,
    });
    setAnnTitle('');
    setAnnBody('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">Income Growth Tools</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Fill empty afternoon seats, grow repeat followers, convert waitlists, and measure extra ₹ revenue.
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#121212] border border-[#262626] w-fit">
        {[
          { id: 'overview', label: 'Income & Insights' },
          { id: 'offers', label: 'Offers & Announcements' },
          { id: 'waitlist', label: `Waitlist (${cafeWaitlist.filter((w) => w.status === 'waiting').length})` },
          { id: 'reviews', label: `Reviews (${cafeReviews.length})` },
          { id: 'whatsapp', label: 'WhatsApp Campaigns' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
              tab === item.id ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF] hover:text-[#FFFFFF]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Extra Revenue Brought by the App */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#FF8A00]/40 bg-[#121212] p-5">
              <p className="text-xs text-[#9CA3AF]">Extra Revenue via HAVOC</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#FF8A00] mt-2">{formatINR(totalExtra)}</p>
              <p className="text-[11px] text-[#6B7280] mt-1">This month total attributed</p>
            </div>
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-5">
              <p className="text-xs text-[#9CA3AF]">From Online Bookings</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#FFFFFF] mt-2">{formatINR(activeCafe.extraAppRevenue)}</p>
              <p className="text-[11px] text-[#6B7280] mt-1">Public discovery page</p>
            </div>
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-5">
              <p className="text-xs text-[#9CA3AF]">From Offers & Followers</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#22D3EE] mt-2">
                {formatINR(activeCafe.extraOfferRevenue + activeCafe.extraFollowerRevenue)}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1">Slow-hour deals + posts</p>
            </div>
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-5">
              <p className="text-xs text-[#9CA3AF]">Food Upsell Combos</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#10B981] mt-2">{formatINR(activeCafe.extraComboRevenue)}</p>
              <p className="text-[11px] text-[#6B7280] mt-1">Combo orders added to play</p>
            </div>
          </div>

          {/* Rule-Based AI Insights + Follower Growth Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-4">
              <h2 className="font-semibold text-sm text-[#FFFFFF]">Smart Business Insights</h2>
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-[#262626] bg-[#0A0A0A] p-3.5">
                  <p className="font-semibold text-[#FF8A00]">Slow-hours opportunity detected</p>
                  <p className="text-[#D1D5DB] mt-1 leading-relaxed">
                    Tuesday–Thursday 2:00 PM – 5:00 PM averages only 22–28% occupancy. Running a ₹20/hr off-peak deal lifts empty seats into recurring revenue.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setOffTitle('Afternoon Recovery Deal');
                      setOffDays('Tue–Thu');
                      setOffTime('2:00 PM – 5:00 PM');
                      setOffDisc(25);
                      setTab('offers');
                    }}
                    className="mt-2.5 text-[#FF8A00] font-semibold hover:underline cursor-pointer"
                  >
                    Create offer for this slot →
                  </button>
                </div>

                <div className="rounded-lg border border-[#262626] bg-[#0A0A0A] p-3.5">
                  <p className="font-semibold text-[#22D3EE]">Food upsell suggestion</p>
                  <p className="text-[#D1D5DB] mt-1 leading-relaxed">
                    Your <strong>Gamer Combo</strong> earned {formatINR(comboItems[0]?.comboRevenue || 8360)} extra. Bundle Red Bull + Peri Peri Fries at ₹239 for weekend PS5 squads.
                  </p>
                </div>

                <div className="rounded-lg border border-[#262626] bg-[#0A0A0A] p-3.5">
                  <p className="font-semibold text-[#FFFFFF] mb-2">Top 5 Customers by Spend</p>
                  <div className="space-y-1.5">
                    {topCustomers.map((c, idx) => (
                      <div key={c.id} className="flex justify-between text-[#9CA3AF]">
                        <span>
                          {idx + 1}. <span className="text-[#FFFFFF]">{c.name}</span> ({c.tier})
                        </span>
                        <span className="font-mono tabular-nums text-[#FF8A00]">{formatINR(c.totalSpend)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-[#262626] bg-[#121212] p-5 flex flex-col">
              <h2 className="font-semibold text-sm text-[#FFFFFF] mb-1">Follower Growth Over Time</h2>
              <p className="text-xs text-[#6B7280] mb-4">
                Every new offer and announcement alerts all {followerCount} follower{followerCount === 1 ? '' : 's'}.
              </p>
              <div className="h-60 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={activeCafe.followerHistory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                    <XAxis dataKey="month" stroke="#6B7280" fontSize={11} />
                    <YAxis stroke="#6B7280" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1A1A1A', border: '1px solid #262626', borderRadius: 8, fontSize: 12 }}
                    />
                    <Line type="monotone" dataKey="count" stroke="#22D3EE" strokeWidth={2.5} dot={{ fill: '#22D3EE', r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 pt-3 border-t border-[#262626] flex justify-between text-xs">
                <span className="text-[#9CA3AF]">Time-slot pricing rules active</span>
                <span className="font-mono text-[#FFFFFF]">{activeCafe.slotRates.length} rules</span>
              </div>
            </div>
          </div>

          {/* Slot Pricing Summary */}
          <div className="rounded-xl border border-[#262626] bg-[#121212] p-5">
            <h2 className="font-semibold text-sm text-[#FFFFFF] mb-3">Active Slot Pricing Rules</h2>
            {activeCafe.slotRates.length === 0 ? (
              <p className="text-xs text-[#9CA3AF]">No slot rates configured yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {activeCafe.slotRates.map((rule) => (
                  <div key={rule.id} className="rounded-lg border border-[#262626] bg-[#0A0A0A] p-3.5">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-[#FFFFFF]">
                        {getStationTypeKey(rule.stationType, rule.customTypeName)} · {rule.label}
                      </span>
                      <span className="text-[#FF8A00] font-mono">
                        {formatINR(rule.chargeUnit === 'per_frame' ? (rule.framePrice || rule.hourlyRate) : rule.hourlyRate)}
                        {formatChargeUnitSuffix(rule.chargeUnit)}
                      </span>
                    </div>
                    <p className="text-[#6B7280] mt-1 font-mono">
                      {rule.startHour}:00 – {rule.endHour}:00
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'offers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Create Offer */}
          <div className="lg:col-span-6 space-y-4">
            <form onSubmit={handleCreateOffer} className="rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#FFFFFF]">
                <Tag className="w-4 h-4 text-[#FF8A00]" /> Create Time-Limited Offer
              </div>
              <input
                type="text"
                value={offTitle}
                onChange={(e) => setOffTitle(e.target.value)}
                placeholder="Offer title (e.g., Afternoon PC Power Hour)"
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={offDays}
                  onChange={(e) => setOffDays(e.target.value)}
                  placeholder="Tue–Thu"
                  className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                />
                <input
                  type="text"
                  value={offTime}
                  onChange={(e) => setOffTime(e.target.value)}
                  placeholder="2:00 PM – 5:00 PM"
                  className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="text"
                  value={offCode}
                  onChange={(e) => setOffCode(e.target.value.toUpperCase())}
                  placeholder="CODE"
                  className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
                />
                <input
                  type="number"
                  min={5}
                  value={offDisc}
                  onChange={(e) => setOffDisc(Number(e.target.value))}
                  placeholder="₹ off/hr"
                  className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
                />
                <select
                  value={offType}
                  onChange={(e) => setOffType(e.target.value as StationType)}
                  className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                >
                  {STANDARD_STATION_TYPES.map((tp) => (
                    <option key={tp} value={tp}>
                      {tp}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
              >
                Publish Offer & Notify {followerCount} Follower{followerCount === 1 ? '' : 's'}
              </button>
            </form>

            <div className="space-y-3">
              {cafeOffers.map((off) => (
                <div key={off.id} className="rounded-xl border border-[#262626] bg-[#121212] p-4 flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#FFFFFF]">{off.title}</span>
                      <span className="font-mono text-xs text-[#FF8A00]">{off.code}</span>
                    </div>
                    <p className="text-xs text-[#9CA3AF] mt-1">{off.description}</p>
                    <p className="text-[11px] font-mono text-[#6B7280] mt-2 tabular-nums">
                      {off.redemptions} redemptions · Extra {formatINR(off.extraRevenue)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleOffer(off.id)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold border cursor-pointer shrink-0 ${
                      off.active ? 'border-[#10B981]/50 text-[#10B981]' : 'border-[#262626] text-[#6B7280]'
                    }`}
                  >
                    {off.active ? 'Active' : 'Paused'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Follower Announcements */}
          <div className="lg:col-span-6 space-y-4">
            <form onSubmit={handlePostAnnouncement} className="rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#FFFFFF]">
                <Megaphone className="w-4 h-4 text-[#22D3EE]" /> Post Announcement to Followers
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Headline (e.g., Black Myth Wukong installed)"
                  className="sm:col-span-2 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                  required
                />
                <select
                  value={annCat}
                  onChange={(e) => setAnnCat(e.target.value as typeof annCat)}
                  className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                >
                  <option value="New Game">New Game</option>
                  <option value="Setup Upgrade">Setup Upgrade</option>
                  <option value="Weekend Offer">Weekend Offer</option>
                  <option value="Event">Special Event</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Share details with your followers..."
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#22D3EE] text-[#0A0A0A] text-xs font-bold cursor-pointer"
              >
                Send to All {followerCount} Follower{followerCount === 1 ? '' : 's'}
              </button>
            </form>

            <div className="space-y-3">
              {cafeAnnouncements.map((ann) => (
                <div key={ann.id} className="rounded-xl border border-[#262626] bg-[#121212] p-4">
                  <div className="flex items-center justify-between text-[11px] text-[#6B7280] mb-1">
                    <span className="text-[#22D3EE] font-medium">{ann.category}</span>
                    <span>{new Date(ann.createdAt).toLocaleDateString()}</span>
                  </div>
                  <h3 className="font-semibold text-sm text-[#FFFFFF]">{ann.title}</h3>
                  <p className="text-xs text-[#9CA3AF] mt-1">{ann.body}</p>
                  <p className="text-[11px] font-mono text-[#6B7280] mt-2 tabular-nums">
                    {ann.views} followers saw it · <span className="text-[#FF8A00]">{ann.bookingsAttributed} bookings came after</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'waitlist' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
              <p className="text-xs text-[#9CA3AF]">Customers Saved from Walking Away</p>
              <p className="font-mono text-2xl font-bold text-[#FF8A00] mt-1">{convertedCount}</p>
            </div>
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
              <p className="text-xs text-[#9CA3AF]">Currently Waiting</p>
              <p className="font-mono text-2xl font-bold text-[#F59E0B] mt-1">
                {cafeWaitlist.filter((w) => w.status === 'waiting').length}
              </p>
            </div>
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
              <p className="text-xs text-[#9CA3AF]">Conversion Rate</p>
              <p className="font-mono text-2xl font-bold text-[#10B981] mt-1">
                {cafeWaitlist.length ? Math.round((convertedCount / cafeWaitlist.length) * 100) : 0}%
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!wlName.trim()) return;
              addWaitlistEntry({ customerName: wlName.trim(), customerPhone: wlPhone, stationType: wlType, partySize: wlSize });
              setWlName('');
              setWlPhone('');
            }}
            className="rounded-xl border border-[#262626] bg-[#121212] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3"
          >
            <input
              type="text"
              value={wlName}
              onChange={(e) => setWlName(e.target.value)}
              placeholder="Customer name"
              className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
              required
            />
            <input
              type="tel"
              value={wlPhone}
              onChange={(e) => setWlPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="Phone"
              className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
            />
            <select
              value={wlType}
              onChange={(e) => setWlType(e.target.value as StationType)}
              className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
            >
              {STANDARD_STATION_TYPES.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={10}
              value={wlSize}
              onChange={(e) => setWlSize(Number(e.target.value))}
              className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Waitlist
            </button>
          </form>

          <div className="space-y-2.5">
            {cafeWaitlist.map((w) => (
              <div key={w.id} className="rounded-xl border border-[#262626] bg-[#121212] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#FFFFFF]">
                    {w.customerName} · {w.partySize} {w.stationType} seat{w.partySize > 1 ? 's' : ''}
                  </p>
                  <p className="text-[#6B7280] font-mono mt-0.5">+91 {w.customerPhone || '—'} · {w.status}</p>
                </div>
                {w.status === 'waiting' ? (
                  <div className="flex gap-2">
                    <a
                      href={buildWhatsAppLink(
                        w.customerPhone || '',
                        `Hi ${w.customerName}, your ${w.stationType} seat at ${activeCafe.name} is ready! Please reach within 10 mins.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#262626] bg-[#1A1A1A] text-[#10B981] font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Ping WA
                    </a>
                    <button
                      type="button"
                      onClick={() => updateWaitlistStatus(w.id, 'converted')}
                      className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold cursor-pointer"
                    >
                      Mark Seated
                    </button>
                    <button
                      type="button"
                      onClick={() => updateWaitlistStatus(w.id, 'left')}
                      className="px-3 py-1.5 rounded-lg border border-[#262626] text-[#9CA3AF] cursor-pointer"
                    >
                      Left
                    </button>
                  </div>
                ) : (
                  <span className={`font-semibold capitalize ${w.status === 'converted' ? 'text-[#10B981]' : 'text-[#6B7280]'}`}>
                    {w.status === 'converted' ? 'Saved & Seated' : 'Left'}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="space-y-4">
          {cafeReviews.length === 0 ? (
            <div className="rounded-xl border border-[#262626] bg-[#121212] p-10 text-center text-xs text-[#6B7280]">
              No reviews yet. Verified player reviews appear here after confirmed bookings.
            </div>
          ) : (
            cafeReviews.map((rev) => (
            <div key={rev.id} className="rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-semibold text-sm text-[#FFFFFF]">
                    {rev.playerName}{' '}
                    <span className="font-mono text-xs text-[#F59E0B] ml-1.5">{'★'.repeat(rev.rating)}</span>
                  </p>
                  <p className="text-[11px] text-[#6B7280] font-mono">
                    Verified Booking {rev.bookingId} · {new Date(rev.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <p className="text-xs text-[#D1D5DB] leading-relaxed">{rev.comment}</p>
              {rev.ownerReply ? (
                <div className="rounded-lg bg-[#0A0A0A] border border-[#262626] p-3 text-xs">
                  <p className="text-[#FF8A00] font-semibold mb-1">Owner Reply</p>
                  <p className="text-[#D1D5DB]">{rev.ownerReply}</p>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={replyDrafts[rev.id] || ''}
                    onChange={(e) => setReplyDrafts({ ...replyDrafts, [rev.id]: e.target.value })}
                    placeholder="Write a polite owner reply..."
                    className="flex-1 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = replyDrafts[rev.id]?.trim();
                      if (!val) return;
                      replyToReview(rev.id, val);
                      setReplyDrafts({ ...replyDrafts, [rev.id]: '' });
                    }}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
                  >
                    Reply
                  </button>
                </div>
              )}
            </div>
          ))
          )}
        </div>
      )}

      {tab === 'whatsapp' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-4">
            <h2 className="font-semibold text-sm text-[#FFFFFF]">WhatsApp Campaign Composer</h2>
            <p className="text-xs text-[#9CA3AF]">
              Uses prefilled <span className="font-mono">wa.me</span> links and simulated bulk queueing. Connect WhatsApp Business Cloud API on the backend later for one-click broadcast.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['Offer', 'Re-engagement', 'Festival'] as const).map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => handleTemplateChange(tpl)}
                  className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    campTemplate === tpl
                      ? 'border-[#FF8A00] bg-[#FF8A00]/10 text-[#FF8A00]'
                      : 'border-[#262626] bg-[#0A0A0A] text-[#9CA3AF]'
                  }`}
                >
                  {tpl}
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1.5">Audience Filter</label>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'all', label: `All Customers (${cafeCustomers.length})` },
                  { id: 'inactive', label: `Inactive 10+ Days (${cafeCustomers.filter((c) => c.daysInactive >= 10).length})` },
                  { id: 'followers', label: `Followers (${cafeCustomers.filter((c) => c.isFollower).length})` },
                ].map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setCampAudience(a.id as typeof campAudience)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                      campAudience === a.id
                        ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-[#22D3EE] font-semibold'
                        : 'border-[#262626] bg-[#0A0A0A] text-[#9CA3AF]'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" /> {a.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={4}
              value={campMsg}
              onChange={(e) => setCampMsg(e.target.value)}
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] p-3 text-xs text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  logCampaign({
                    template: campTemplate,
                    audience: `${campAudience} (${audienceList.length} customers)`,
                    recipientsCount: audienceList.length,
                    message: campMsg,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Simulate Bulk Send ({audienceList.length})
              </button>
              <a
                href={buildWhatsAppLink(audienceList[0]?.phone || '', campMsg)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#10B981] text-[#0A0A0A] text-xs font-bold"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Send Sample via wa.me
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-3">
            <h2 className="font-semibold text-sm text-[#FFFFFF]">Recent Campaign Log</h2>
            {db.campaignLogs.map((log) => (
              <div key={log.id} className="rounded-lg border border-[#262626] bg-[#0A0A0A] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#FFFFFF]">{log.template}</span>
                  <span className="inline-flex items-center gap-1 text-[#10B981]">
                    <CheckCircle2 className="w-3 h-3" /> {log.recipientsCount} queued
                  </span>
                </div>
                <p className="text-[#6B7280] mt-1">{log.audience}</p>
                <p className="text-[#9CA3AF] mt-1.5 line-clamp-2">{log.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
