import React, { useState, useMemo } from 'react';
import { Search, Star, Users, MapPin, SlidersHorizontal, Gamepad2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Cafe } from '../../types';
import { ImageWithFallback } from '../shared/ImageWithFallback';
import { formatINR, getMinCafeRate, getStationTypeKey } from '../../services/integrations';

interface ExplorePageProps {
  onSelectCafe: (cafe: Cafe) => void;
}

export const ExplorePage: React.FC<ExplorePageProps> = ({ onSelectCafe }) => {
  const { db, publishedCafes, toggleFollowCafe, getCafeFollowerCount } = useApp();
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('All');
  const [stationType, setStationType] = useState<string>('All');
  const [gameFilter, setGameFilter] = useState('All');
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [seatsNowOnly, setSeatsNowOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState(500);
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState<'nearest' | 'rated' | 'cheapest' | 'followed'>('nearest');
  const [showFilters, setShowFilters] = useState(false);

  const cities = ['All', ...Array.from(new Set(publishedCafes.map((c) => c.city).filter(Boolean)))];
  const allGames = [
    'All',
    ...Array.from(new Set(publishedCafes.flatMap((c) => c.games.map((g) => g.name)).filter(Boolean))),
  ];

  const typeFilterOptions = useMemo(() => {
    const base = ['All', 'PC', 'PS5', 'Xbox', 'Snooker', 'Pool'];
    const customTypes = new Set<string>();
    publishedCafes.forEach((c) => {
      db.stations
        .filter((s) => s.cafeId === c.id && s.type === 'Other' && s.customTypeName?.trim())
        .forEach((s) => customTypes.add(s.customTypeName!.trim()));
      c.slotRates
        .filter((r) => r.stationType === 'Other' && r.customTypeName?.trim())
        .forEach((r) => customTypes.add(r.customTypeName!.trim()));
    });
    return [...base, ...Array.from(customTypes)];
  }, [publishedCafes, db.stations]);

  const getCafeAvailability = (cafeId: string) => {
    const sts = db.stations.filter((s) => s.cafeId === cafeId);
    const free = sts.filter((s) => s.status === 'free').length;
    const types = Array.from(new Set(sts.map((s) => getStationTypeKey(s.type, s.customTypeName))));
    return { free, total: sts.length, types };
  };

  const results = useMemo(() => {
    const list = publishedCafes.filter((c) => {
      const avail = getCafeAvailability(c.id);
      const minRate = getMinCafeRate(c);
      const gameNames = c.games.map((g) => g.name);
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.area.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        gameNames.some((g) => g.toLowerCase().includes(q));
      const matchesCity = city === 'All' || c.city === city;
      const matchesType =
        stationType === 'All' ||
        avail.types.includes(stationType) ||
        c.slotRates.some((r) => getStationTypeKey(r.stationType, r.customTypeName) === stationType);
      const matchesGame = gameFilter === 'All' || gameNames.includes(gameFilter);
      const matchesOpen = !openNowOnly || c.isOpenNow;
      const matchesSeats = !seatsNowOnly || avail.free > 0;
      const matchesPrice = minRate.amount <= maxPrice;
      const matchesRating = minRating === 0 || c.rating >= minRating;
      return (
        matchesSearch &&
        matchesCity &&
        matchesType &&
        matchesGame &&
        matchesOpen &&
        matchesSeats &&
        matchesPrice &&
        matchesRating
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'rated') return b.rating - a.rating;
      if (sortBy === 'cheapest') return getMinCafeRate(a).amount - getMinCafeRate(b).amount;
      if (sortBy === 'followed') return getCafeFollowerCount(b.id) - getCafeFollowerCount(a.id);
      return a.distanceKm - b.distanceKm;
    });
  }, [
    publishedCafes,
    db.stations,
    db.followers,
    db.followerRefs,
    getCafeFollowerCount,
    search,
    city,
    stationType,
    gameFilter,
    openNowOnly,
    seatsNowOnly,
    maxPrice,
    minRating,
    sortBy,
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF]">Explore Gaming Cafes</h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Find PC arenas, PS5 booths, Xbox pods & snooker lounges with live seat availability.
        </p>
      </div>

      {/* Search + Sort Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search cafe, area, city, or game..."
            className="w-full rounded-xl border border-[#262626] bg-[#121212] pl-10 pr-4 py-2.5 text-sm text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
          />
        </div>
        <div className="flex gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-xl border border-[#262626] bg-[#121212] px-3 py-2.5 text-xs font-medium text-[#FFFFFF]"
          >
            <option value="nearest">Nearest</option>
            <option value="rated">Top Rated</option>
            <option value="cheapest">Cheapest</option>
            <option value="followed">Most Followed</option>
          </select>
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              showFilters ? 'border-[#FF8A00] text-[#FF8A00] bg-[#121212]' : 'border-[#262626] bg-[#121212] text-[#FFFFFF]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
          </button>
        </div>
      </div>

      {/* Quick Station Type & Game Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121212] border border-[#262626] overflow-x-auto">
          {typeFilterOptions.map((tp) => (
            <button
              key={tp}
              type="button"
              onClick={() => setStationType(tp)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                stationType === tp ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF] hover:text-[#FFFFFF]'
              }`}
            >
              {tp}
            </button>
          ))}
        </div>
        {allGames.length > 1 && (
          <select
            value={gameFilter}
            onChange={(e) => setGameFilter(e.target.value)}
            className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs text-[#FFFFFF]"
            aria-label="Filter by game"
          >
            {allGames.map((g) => (
              <option key={g} value={g}>
                {g === 'All' ? 'All games' : g}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={() => setOpenNowOnly(!openNowOnly)}
          className={`px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
            openNowOnly ? 'border-[#10B981] bg-[#10B981]/10 text-[#10B981]' : 'border-[#262626] bg-[#121212] text-[#9CA3AF]'
          }`}
        >
          Open now
        </button>
        <button
          type="button"
          onClick={() => setSeatsNowOnly(!seatsNowOnly)}
          className={`px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
            seatsNowOnly ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-[#22D3EE]' : 'border-[#262626] bg-[#121212] text-[#9CA3AF]'
          }`}
        >
          Seats available now
        </button>
      </div>

      {/* Expandable Filters */}
      {showFilters && (
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block text-[#9CA3AF] mb-1">City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-[#FFFFFF]"
            >
              {cities.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[#9CA3AF] mb-1">Game</label>
            <select
              value={gameFilter}
              onChange={(e) => setGameFilter(e.target.value)}
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-[#FFFFFF]"
            >
              {allGames.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[#9CA3AF] mb-1">Max Price/hr: {formatINR(maxPrice)}</label>
            <input
              type="range"
              min={50}
              max={500}
              step={10}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-[#FF8A00]"
            />
          </div>
          <div>
            <label className="block text-[#9CA3AF] mb-1">Minimum Rating</label>
            <select
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-[#FFFFFF]"
            >
              <option value={0}>Any rating</option>
              <option value={4}>4.0+ stars</option>
              <option value={4.5}>4.5+ stars</option>
            </select>
          </div>
        </div>
      )}

      {/* Results Grid */}
      {publishedCafes.length === 0 ? (
        <div className="rounded-2xl border border-[#262626] bg-[#121212] py-16 px-6 text-center space-y-2">
          <Gamepad2 className="w-8 h-8 text-[#6B7280] mx-auto" />
          <h2 className="font-display text-lg font-bold text-[#FFFFFF]">No cafes yet</h2>
          <p className="text-xs text-[#9CA3AF] max-w-md mx-auto">
            Cafes appear here as soon as an owner completes setup and presses &ldquo;Publish cafe&rdquo;.
          </p>
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-xl border border-[#262626] bg-[#121212] py-16 text-center text-sm text-[#9CA3AF]">
          No gaming cafes match these filters. Try resetting your search or widening price range.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {results.map((cafe) => {
            const avail = getCafeAvailability(cafe.id);
            const minRate = getMinCafeRate(cafe);
            const followerCount = getCafeFollowerCount(cafe.id);
            const isFollowing = db.followedCafeIds.includes(cafe.id);
            const hasOffer = db.offers.some((o) => o.cafeId === cafe.id && o.active);
            const coverPhoto = cafe.photos[0];

            return (
              <div
                key={cafe.id}
                className="rounded-2xl border border-[#262626] bg-[#121212] overflow-hidden flex flex-col hover:border-[#363C50] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectCafe(cafe)}
                  className="block w-full aspect-[4/3] overflow-hidden text-left cursor-pointer border-b border-[#262626] bg-[#0A0A0A]"
                >
                  {coverPhoto ? (
                    <ImageWithFallback
                      src={coverPhoto}
                      alt={`${cafe.name} in ${cafe.area}, ${cafe.city}`}
                      className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#6B7280]">
                      {cafe.logoImage ? (
                        <img src={cafe.logoImage} alt={cafe.name} className="w-20 h-20 object-contain rounded-xl" />
                      ) : (
                        <span className="font-mono text-2xl font-bold">{cafe.logoText}</span>
                      )}
                    </div>
                  )}
                </button>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCafe(cafe)}
                        className="font-display font-bold text-lg text-[#FFFFFF] hover:text-[#FF8A00] text-left cursor-pointer"
                      >
                        {cafe.name}
                      </button>
                      <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#F59E0B] shrink-0">
                        <Star className="w-3.5 h-3.5 fill-[#F59E0B]" />
                        {cafe.rating > 0 ? cafe.rating.toFixed(1) : 'New'}
                      </span>
                    </div>

                    <p className="text-xs text-[#9CA3AF] mt-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      {cafe.area}, {cafe.city}
                    </p>

                    <p className="text-xs text-[#6B7280] mt-2">
                      {avail.types.length > 0 ? avail.types.join(' · ') : 'Stations setup'}
                      {hasOffer ? ' · Active offer' : ''}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#262626] space-y-3">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-mono font-semibold text-[#FFFFFF]">
                        {minRate.amount > 0 ? `From ${formatINR(minRate.amount)}${minRate.suffix}` : 'Rates on profile'}
                      </span>
                      <span className={avail.free > 0 ? 'text-[#10B981] font-medium' : 'text-[#EF4444] font-medium'}>
                        {avail.free}/{avail.total} free
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCafe(cafe)}
                        className="flex-1 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
                      >
                        View & Book
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFollowCafe(cafe.id)}
                        className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                          isFollowing
                            ? 'border-[#22D3EE]/60 bg-[#22D3EE]/10 text-[#22D3EE]'
                            : 'border-[#262626] bg-[#1A1A1A] text-[#FFFFFF] hover:border-[#22D3EE]'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        {isFollowing ? `Following · ${followerCount}` : `Follow · ${followerCount}`}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
