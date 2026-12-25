import React, { useState } from 'react';
import { ArrowLeft, MapPin, Clock, Star, Share2, Users, ExternalLink, Tag, Gamepad2, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Cafe } from '../../types';
import { ImageWithFallback } from '../shared/ImageWithFallback';
import {
  formatChargeUnitSuffix,
  formatDaysShort,
  formatHourLabel,
  formatINR,
  getStationTypeKey,
  isTableStationType,
} from '../../services/integrations';
import { BookingFlowModal } from './BookingFlowModal';
import { CafeSingleLocationMap } from '../shared/GoogleMapComponents';
import { buildGoogleMapsDirectionsUrl, formatDistanceKm } from '../../services/location';

interface CafeProfilePageProps {
  cafe: Cafe;
  onBack: () => void;
}

export const CafeProfilePage: React.FC<CafeProfilePageProps> = ({ cafe: initialCafe, onBack }) => {
  const {
    db,
    user,
    toggleFollowCafe,
    getCafeFollowerCount,
    submitReview,
    pushToast,
    playerLocation,
    getCafeDistanceKm,
  } = useApp();
  const cafe = db.cafes.find((c) => c.id === initialCafe.id) || initialCafe;
  const followerCount = getCafeFollowerCount(cafe.id);
  const distanceKm = getCafeDistanceKm(cafe);
  const directionsUrl = buildGoogleMapsDirectionsUrl(cafe, playerLocation);

  const [bookingOpen, setBookingOpen] = useState(false);
  const [activePhoto, setActivePhoto] = useState(0);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);

  const isFollowing = db.followedCafeIds.includes(cafe.id);
  const cafeStations = db.stations.filter((s) => s.cafeId === cafe.id);
  const freeNow = cafeStations.filter((s) => s.status === 'free').length;
  const offers = db.offers.filter((o) => o.cafeId === cafe.id && o.active);
  const announcements = db.announcements.filter((a) => a.cafeId === cafe.id);
  const reviews = db.reviews.filter((r) => r.cafeId === cafe.id);

  // Only players with a Confirmed or Completed booking can review
  const currentUserId = user?.id || '';
  const eligibleBooking = currentUserId
    ? db.bookings.find(
        (b) =>
          b.cafeId === cafe.id &&
          (b.userId === currentUserId || (user?.phone && b.customerPhone === user.phone)) &&
          (b.status === 'confirmed' || b.status === 'completed' || b.status === 'arrived')
      )
    : undefined;
  const ownReview = currentUserId ? reviews.find((r) => r.userId === currentUserId) : undefined;

  const handleShare = () => {
    const link = `https://havoc.in/cafe/${cafe.slug}`;
    navigator.clipboard?.writeText(link);
    pushToast('Cafe link copied to clipboard', 'success');
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eligibleBooking || !reviewComment.trim()) return;
    submitReview({
      cafeId: cafe.id,
      bookingId: eligibleBooking.id,
      rating: reviewRating,
      comment: reviewComment.trim(),
      existingReviewId: editingReviewId || undefined,
    });
    setReviewComment('');
    setEditingReviewId(null);
  };

  const ratingBreakdown = [5, 4, 3, 2, 1].map((stars) => {
    const count = reviews.filter((r) => r.rating === stars).length;
    const pct = reviews.length ? Math.round((count / reviews.length) * 100) : 0;
    return { stars, count, pct };
  });

  const mainPhoto = cafe.photos[activePhoto] || cafe.photos[0];

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Explore
      </button>

      {/* Photo Gallery + Header Info */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-2">
          <div className="aspect-[16/10] rounded-2xl overflow-hidden border border-[#262626] bg-[#121212]">
            {mainPhoto ? (
              <ImageWithFallback src={mainPhoto} alt={cafe.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#6B7280]">
                {cafe.logoImage ? (
                  <img src={cafe.logoImage} alt={cafe.name} className="w-24 h-24 object-contain rounded-xl" />
                ) : (
                  <Gamepad2 className="w-12 h-12" />
                )}
              </div>
            )}
          </div>
          {cafe.photos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {cafe.photos.map((photo, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActivePhoto(idx)}
                  className={`w-20 h-14 rounded-lg overflow-hidden border shrink-0 cursor-pointer ${
                    activePhoto === idx ? 'border-[#FF8A00]' : 'border-[#262626] opacity-70'
                  }`}
                >
                  <ImageWithFallback src={photo} alt={`${cafe.name} view ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#262626] bg-[#121212] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              {cafe.logoImage ? (
                <img
                  src={cafe.logoImage}
                  alt={cafe.name}
                  className="w-11 h-11 rounded-xl object-cover border border-[#262626] shrink-0"
                />
              ) : (
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center font-mono font-bold text-sm text-[#0A0A0A] shrink-0"
                  style={{ backgroundColor: cafe.accentColor }}
                >
                  {cafe.logoText}
                </div>
              )}
              <div>
                <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">{cafe.name}</h1>
                <p className="text-xs text-[#9CA3AF]">
                  <Star className="w-3.5 h-3.5 inline text-[#F59E0B] fill-[#F59E0B] mr-1" />
                  {cafe.rating > 0 ? cafe.rating.toFixed(1) : 'New'} ({reviews.length} reviews) · {followerCount}{' '}
                  follower{followerCount === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            {cafe.tagline && <p className="text-sm text-[#D1D5DB] leading-relaxed">{cafe.tagline}</p>}

            <div className="space-y-2 pt-2 text-xs text-[#9CA3AF]">
              <p className="flex items-start gap-2">
                <MapPin className="w-4 h-4 shrink-0 text-[#FF8A00]" />
                <span>
                  {[cafe.address, cafe.area, cafe.city].filter(Boolean).join(', ')}
                  {distanceKm !== null && (
                    <span className="ml-1.5 font-mono font-semibold text-[#22D3EE]">
                      · {formatDistanceKm(distanceKm)}
                    </span>
                  )}
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-[#22D3EE] hover:underline ml-1.5 font-semibold"
                  >
                    Directions <ExternalLink className="w-3 h-3" />
                  </a>
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0 text-[#22D3EE]" />
                <span>
                  {cafe.workingHours} · {cafe.isOpenNow ? 'Open now' : 'Closed'}
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-3.5 flex items-center justify-between">
              <span className="text-xs text-[#9CA3AF]">Live Seat Availability</span>
              <span className="font-mono font-bold text-sm text-[#10B981] tabular-nums">
                {freeNow} of {cafeStations.length} free now
              </span>
            </div>

            {cafe.cancellationPolicy?.trim() && (
              <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#9CA3AF]">
                <ShieldCheck className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#FFFFFF]">Cancellation policy: </span>
                  {cafe.cancellationPolicy}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setBookingOpen(true)}
              disabled={cafeStations.length === 0}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-sm font-bold hover:brightness-95 cursor-pointer disabled:opacity-40"
            >
              Book Now (Up to 10 Squad Seats)
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => toggleFollowCafe(cafe.id)}
                className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isFollowing
                    ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-[#22D3EE]'
                    : 'border-[#262626] bg-[#1A1A1A] text-[#FFFFFF] hover:border-[#22D3EE]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                {isFollowing ? 'Following' : 'Follow'}
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-[#262626] bg-[#1A1A1A] text-xs font-semibold text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" /> Share
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Location & Directions Interactive Map */}
      <CafeSingleLocationMap cafe={cafe} playerLocation={playerLocation} />

      {/* Slot Rates, Hardware Specs & Games */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-5">
          <div>
            <h2 className="font-semibold text-base text-[#FFFFFF]">Slot Rates</h2>
            {cafe.slotRates.length === 0 ? (
              <p className="text-xs text-[#6B7280] mt-2">No rate slots configured yet.</p>
            ) : (
              <div className="divide-y divide-[#262626] mt-2">
                {cafe.slotRates.map((slot) => {
                  const typeLabel = getStationTypeKey(slot.stationType, slot.customTypeName);
                  const displayRate = slot.chargeUnit === 'per_frame' ? slot.framePrice || slot.hourlyRate : slot.hourlyRate;
                  const unitSuffix = formatChargeUnitSuffix(slot.chargeUnit);
                  const matchingTable = isTableStationType(slot.stationType)
                    ? cafeStations.find((s) => getStationTypeKey(s.type, s.customTypeName) === typeLabel && s.playersPerTable)
                    : undefined;
                  return (
                    <div key={slot.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm text-[#FFFFFF]">
                          {typeLabel} · <span className="text-[#9CA3AF] font-normal">{slot.label}</span>
                        </p>
                        <p className="text-xs text-[#6B7280] font-mono mt-0.5">
                          {formatDaysShort(slot.days)} · {formatHourLabel(slot.startHour)} – {formatHourLabel(slot.endHour)}
                          {matchingTable?.playersPerTable ? ` · Up to ${matchingTable.playersPerTable} players/table` : ''}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#FF8A00] tabular-nums shrink-0">
                        {formatINR(displayRate)}{unitSuffix}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {cafe.specsByType && cafe.specsByType.length > 0 && (
            <div className="pt-4 border-t border-[#262626] space-y-2">
              <h3 className="text-xs font-semibold text-[#9CA3AF]">Hardware Specs</h3>
              <div className="space-y-1.5 text-xs">
                {cafe.specsByType.map((sp) => (
                  <p key={`${sp.type}-${sp.customTypeName || ''}`} className="text-[#D1D5DB]">
                    <span className="font-semibold text-[#FFFFFF]">{getStationTypeKey(sp.type, sp.customTypeName)}:</span>{' '}
                    {sp.specs}
                  </p>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#262626]">
            <h3 className="text-sm font-semibold text-[#FFFFFF] mb-3">Games Library ({cafe.games.length})</h3>
            {cafe.games.length === 0 ? (
              <p className="text-xs text-[#6B7280]">No games listed yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {cafe.games.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-xl border border-[#262626] bg-[#0A0A0A] overflow-hidden flex flex-col"
                  >
                    {g.coverImage ? (
                      <img src={g.coverImage} alt={g.name} className="w-full h-24 object-cover" />
                    ) : (
                      <div className="w-full h-24 flex items-center justify-center bg-[#1A1A1A] text-[#6B7280]">
                        <Gamepad2 className="w-6 h-6" />
                      </div>
                    )}
                    <div className="p-2.5">
                      <p className="text-xs font-semibold text-[#FFFFFF] truncate">{g.name}</p>
                      <p className="text-[11px] font-mono text-[#22D3EE] mt-0.5">{g.platform}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Active Offers & Announcements */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-3">
            <h2 className="font-semibold text-base text-[#FFFFFF] flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#FF8A00]" /> Active Offers
            </h2>
            {offers.length === 0 ? (
              <p className="text-xs text-[#6B7280]">No active offers right now. Follow this cafe for alerts!</p>
            ) : (
              offers.map((o) => (
                <div key={o.id} className="rounded-xl border border-[#FF8A00]/30 bg-[#0A0A0A] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#FFFFFF]">{o.title}</p>
                    <span className="font-mono text-xs font-bold text-[#FF8A00]">{o.code}</span>
                  </div>
                  <p className="text-xs text-[#9CA3AF] mt-1">{o.description}</p>
                </div>
              ))
            )}
          </div>

          {announcements.length > 0 && (
            <div className="rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-3">
              <h2 className="font-semibold text-sm text-[#FFFFFF]">Latest Cafe Updates</h2>
              {announcements.slice(0, 2).map((a) => (
                <div key={a.id} className="text-xs border-b last:border-0 border-[#262626] pb-3 last:pb-0">
                  <p className="font-semibold text-[#FFFFFF]">{a.title}</p>
                  <p className="text-[#9CA3AF] mt-1">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Verified Ratings & Reviews */}
      <div className="rounded-2xl border border-[#262626] bg-[#121212] p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-4 text-center md:text-left">
            <h2 className="font-display text-xl font-bold text-[#FFFFFF]">Player Reviews</h2>
            <p className="font-mono text-4xl font-bold text-[#FF8A00] mt-2 tabular-nums">
              {cafe.rating > 0 ? cafe.rating.toFixed(1) : '—'}
            </p>
            <p className="text-xs text-[#6B7280] mt-1">Based on {reviews.length} verified bookings</p>
          </div>
          <div className="md:col-span-8 space-y-1.5 text-xs">
            {ratingBreakdown.map((row) => (
              <div key={row.stars} className="flex items-center gap-3">
                <span className="font-mono w-8 text-[#9CA3AF]">{row.stars}★</span>
                <div className="flex-1 h-2 rounded-full bg-[#0A0A0A] overflow-hidden">
                  <div className="h-full bg-[#F59E0B] rounded-full" style={{ width: `${row.pct}%` }} />
                </div>
                <span className="font-mono w-8 text-right text-[#6B7280] tabular-nums">{row.count}</span>
              </div>
            ))}
          </div>
        </div>

        {eligibleBooking ? (
          <form onSubmit={handleReviewSubmit} className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#FFFFFF]">
                {editingReviewId ? 'Edit your review' : `Write a verified review (Booking ${eligibleBooking.id})`}
              </p>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setReviewRating(n)}
                    className={`text-lg cursor-pointer ${n <= reviewRating ? 'text-[#F59E0B]' : 'text-[#363C50]'}`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share your honest experience with rigs, vibe, and food..."
              className="w-full rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs text-[#FFFFFF]"
              required
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
            >
              {editingReviewId ? 'Update Review' : 'Post Review'}
            </button>
          </form>
        ) : (
          <p className="text-xs text-[#9CA3AF] rounded-lg border border-[#262626] bg-[#0A0A0A] px-4 py-3">
            Only players with a Confirmed or Completed booking at {cafe.name} can leave a rating and review.
          </p>
        )}

        <div className="divide-y divide-[#262626]">
          {reviews.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#6B7280]">No reviews yet.</p>
          ) : (
            reviews.map((rev) => (
              <div key={rev.id} className="py-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#FFFFFF]">
                    {rev.playerName}{' '}
                    <span className="text-xs font-mono text-[#F59E0B] ml-1.5">{'★'.repeat(rev.rating)}</span>
                  </p>
                  <div className="flex items-center gap-3 text-[11px] text-[#6B7280]">
                    <span className="font-mono">{rev.bookingId}</span>
                    {ownReview?.id === rev.id && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReviewId(rev.id);
                          setReviewRating(rev.rating);
                          setReviewComment(rev.comment);
                        }}
                        className="text-[#FF8A00] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-[#D1D5DB] leading-relaxed">{rev.comment}</p>
                {rev.ownerReply && (
                  <div className="mt-2 rounded-lg bg-[#0A0A0A] border border-[#262626] p-3 text-xs">
                    <p className="font-semibold text-[#22D3EE] mb-0.5">Owner reply</p>
                    <p className="text-[#D1D5DB]">{rev.ownerReply}</p>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <BookingFlowModal cafe={cafe} open={bookingOpen} onClose={() => setBookingOpen(false)} />
    </div>
  );
};
