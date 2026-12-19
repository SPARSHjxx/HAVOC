import React, { useMemo } from 'react';
import { Heart, UserPlus, Calendar, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const FollowersView: React.FC = () => {
  const { activeCafe, db, getCafeFollowerCount } = useApp();
  const [query, setQuery] = React.useState('');

  const cafeFollowers = useMemo(() => {
    if (!activeCafe) return [];
    const byUserId = new Map<string, { id: string; userId: string; playerName: string; createdAt: number }>();

    db.followers
      .filter((f) => f.cafeId === activeCafe.id)
      .forEach((f) => {
        byUserId.set(f.userId, {
          id: f.id,
          userId: f.userId,
          playerName: f.playerName || 'Player',
          createdAt: f.createdAt || 0,
        });
      });

    // Fallback in case a followerRef exists before profile sync finishes
    db.followerRefs
      .filter((r) => r.cafeId === activeCafe.id)
      .forEach((r) => {
        if (!byUserId.has(r.userId)) {
          byUserId.set(r.userId, {
            id: `${r.cafeId}_${r.userId}`,
            userId: r.userId,
            playerName: 'Player',
            createdAt: r.createdAt || 0,
          });
        }
      });

    return Array.from(byUserId.values()).sort((a, b) => b.createdAt - a.createdAt);
  }, [activeCafe, db.followerRefs, db.followers]);

  const totalCount = activeCafe ? getCafeFollowerCount(activeCafe.id) : 0;

  const newThisWeek = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return cafeFollowers.filter((f) => f.createdAt >= sevenDaysAgo).length;
  }, [cafeFollowers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cafeFollowers;
    return cafeFollowers.filter((f) => f.playerName.toLowerCase().includes(q));
  }, [cafeFollowers, query]);

  if (!activeCafe) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Followers</h1>
        <p className="text-sm text-[#9CA3AF] mt-0.5">
          Players following <span className="text-white font-medium">{activeCafe.name}</span> automatically receive your offers and announcements.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[#9CA3AF]">Total Followers</p>
            <p className="text-3xl font-bold font-mono tabular-nums text-white mt-1">{totalCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#FF8A00]/15 flex items-center justify-center">
            <Heart className="w-5 h-5 text-[#FF8A00]" />
          </div>
        </div>
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[#9CA3AF]">New This Week (7 days)</p>
            <p className="text-3xl font-bold font-mono tabular-nums text-[#4ADE80] mt-1">{newThisWeek}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#4ADE80]/15 flex items-center justify-center">
            <UserPlus className="w-5 h-5 text-[#4ADE80]" />
          </div>
        </div>
      </div>

      {/* Search & Follower List */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-hidden">
        <div className="p-4 border-b border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white">Follower List ({filtered.length})</h2>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search follower name..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#0A0A0A] border border-[#262626] text-xs text-white focus:border-[#FF8A00] outline-none"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-2">
            <Heart className="w-8 h-8 text-[#6B7280] mx-auto" />
            <p className="text-sm font-semibold text-white">
              {cafeFollowers.length === 0 ? 'No followers yet' : 'No matching followers'}
            </p>
            <p className="text-xs text-[#9CA3AF]">
              {cafeFollowers.length === 0
                ? 'When players tap Follow on your cafe profile or Explore card, they will appear here.'
                : 'Try a different search term.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#262626] bg-[#0A0A0A] text-xs font-semibold text-[#9CA3AF]">
                  <th className="py-3 px-4">Player Name</th>
                  <th className="py-3 px-4">Followed On</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {filtered.map((f) => {
                  const isNew = f.createdAt >= Date.now() - 7 * 24 * 60 * 60 * 1000;
                  return (
                    <tr key={f.id} className="hover:bg-[#1A1A1A]/40">
                      <td className="py-3 px-4 font-medium text-white">{f.playerName}</td>
                      <td className="py-3 px-4 text-xs text-[#9CA3AF]">
                        <span className="inline-flex items-center gap-1.5 font-mono">
                          <Calendar className="w-3.5 h-3.5 text-[#6B7280]" />
                          {f.createdAt
                            ? new Date(f.createdAt).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className={`text-xs font-semibold ${isNew ? 'text-[#4ADE80]' : 'text-[#9CA3AF]'}`}>
                          {isNew ? 'New this week' : 'Following'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
