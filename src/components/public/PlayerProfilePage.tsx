import React, { useState } from 'react';
import { Star, MessageCircle, Megaphone, Users, LogOut, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Cafe } from '../../types';
import { buildWhatsAppLink, formatHourLabel, getStationTypeKey, isTableStationType } from '../../services/integrations';
import { ImageWithFallback } from '../shared/ImageWithFallback';

interface PlayerProfilePageProps {
  mode: 'following' | 'bookings' | 'profile';
  onSelectCafe: (cafe: Cafe) => void;
}

export const PlayerProfilePage: React.FC<PlayerProfilePageProps> = ({ mode, onSelectCafe }) => {
  const { db, user, toggleFollowCafe, getCafeFollowerCount, logout, deleteAccount, openAuthModal, pushToast } = useApp();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const currentUserId = user?.id || '';

  const followedCafes = db.cafes.filter((c) => c.isPublished && db.followedCafeIds.includes(c.id));
  const followedAnnouncements = db.announcements.filter((a) => db.followedCafeIds.includes(a.cafeId));
  const followedOffers = db.offers.filter((o) => o.active && db.followedCafeIds.includes(o.cafeId));

  const myBookings = db.bookings.filter(
    (b) => (currentUserId && b.userId === currentUserId) || (user?.phone && b.customerPhone === user.phone)
  );
  const myReviews = currentUserId ? db.reviews.filter((r) => r.userId === currentUserId) : [];

  const handleDeleteAccount = async () => {
    setDeleting(true);
    const res = await deleteAccount();
    setDeleting(false);
    if (!res.ok) {
      pushToast(res.error || 'Could not delete account.', 'danger');
    }
    setConfirmDelete(false);
  };

  if (mode === 'following') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Following</h1>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Offers and updates from cafes you follow arrive here and in your notifications.
          </p>
        </div>

        {followedCafes.length === 0 ? (
          <div className="rounded-2xl border border-[#262626] bg-[#121212] p-12 text-center text-sm text-[#A1A1AA]">
            You aren&apos;t following any cafes yet. Tap Follow on any cafe card to get offer alerts.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {followedCafes.map((cafe) => (
                <div key={cafe.id} className="rounded-2xl border border-[#262626] bg-[#121212] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onSelectCafe(cafe)}
                    className="block w-full aspect-[16/9] overflow-hidden cursor-pointer border-b border-[#262626] bg-[#0A0A0A]"
                  >
                    {cafe.photos[0] ? (
                      <ImageWithFallback src={cafe.photos[0]} alt={cafe.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-mono font-bold text-[#71717A]">
                        {cafe.logoText}
                      </div>
                    )}
                  </button>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectCafe(cafe)}
                        className="font-display font-bold text-base text-white hover:text-[#FF8A00] truncate cursor-pointer"
                      >
                        {cafe.name}
                      </button>
                      <p className="text-xs text-[#71717A] truncate">
                        {cafe.area}, {cafe.city} · {getCafeFollowerCount(cafe.id)} follower
                        {getCafeFollowerCount(cafe.id) === 1 ? '' : 's'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFollowCafe(cafe.id)}
                      className="px-3 py-1.5 rounded-lg border border-[#FF8A00]/50 text-xs font-semibold text-[#FF8A00] shrink-0 cursor-pointer"
                    >
                      Unfollow
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-3">
                <h2 className="font-semibold text-sm text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#FF8A00]" /> Active Offers From Followed Cafes
                </h2>
                {followedOffers.length === 0 ? (
                  <p className="text-xs text-[#71717A]">No active offers from cafes you follow yet.</p>
                ) : (
                  followedOffers.map((o) => {
                    const cafe = db.cafes.find((c) => c.id === o.cafeId);
                    return (
                      <div key={o.id} className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-3.5 text-xs">
                        <div className="flex justify-between">
                          <span className="font-bold text-white">{cafe?.name} · {o.title}</span>
                          <span className="font-mono text-[#FF8A00] font-bold">{o.code}</span>
                        </div>
                        <p className="text-[#A1A1AA] mt-1">{o.description}</p>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-3">
                <h2 className="font-semibold text-sm text-white flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#FF8A00]" /> Announcements
                </h2>
                {followedAnnouncements.length === 0 ? (
                  <p className="text-xs text-[#71717A]">No announcements yet.</p>
                ) : (
                  followedAnnouncements.map((a) => {
                    const cafe = db.cafes.find((c) => c.id === a.cafeId);
                    return (
                      <div key={a.id} className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-3.5 text-xs">
                        <p className="text-[11px] text-[#FF8A00]">{cafe?.name} · {a.category}</p>
                        <p className="font-semibold text-white mt-0.5">{a.title}</p>
                        <p className="text-[#A1A1AA] mt-1">{a.body}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  const BookingsHistoryBlock = (
    <div className="rounded-2xl border border-[#262626] bg-[#121212] overflow-hidden">
      <div className="px-5 py-4 border-b border-[#262626] text-sm font-semibold text-white">
        My Bookings
      </div>
      <div className="divide-y divide-[#262626]">
        {myBookings.length === 0 ? (
          <p className="p-8 text-center text-xs text-[#71717A]">No bookings yet.</p>
        ) : (
          myBookings.map((bk) => {
            const cafe = db.cafes.find((c) => c.id === bk.cafeId);
            const typeLabel = getStationTypeKey(bk.stationType, bk.customStationType);
            const unitLabel = isTableStationType(bk.stationType)
              ? bk.seats > 1
                ? 'tables'
                : 'table'
              : bk.seats > 1
              ? 'seats'
              : 'seat';
            const inviteMsg = `HAVOC squad invite: ${bk.seats} ${typeLabel} ${unitLabel} at ${cafe?.name || 'Cafe'} on ${bk.date} at ${formatHourLabel(
              bk.startHour
            )}. Booking ID: ${bk.id}`;
            return (
              <div key={bk.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-white">
                    {cafe?.name || 'Cafe'} <span className="font-mono text-[#A1A1AA] ml-1">{bk.id}</span>
                  </p>
                  <p className="text-[#A1A1AA] mt-0.5 font-mono">
                    {bk.date} · {formatHourLabel(bk.startHour)} · {bk.seats} {typeLabel} {unitLabel} · {bk.durationHours}h
                    {bk.playersCount ? ` · ${bk.playersCount} players` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`font-semibold ${
                      bk.status === 'pending_payment'
                        ? 'text-[#F59E0B]'
                        : bk.status === 'confirmed' || bk.status === 'completed' || bk.status === 'arrived'
                        ? 'text-[#10B981]'
                        : bk.status === 'refunded'
                        ? 'text-[#A78BFA]'
                        : bk.status === 'rejected' || bk.status === 'cancelled'
                        ? 'text-[#EF4444]'
                        : 'text-[#A1A1AA]'
                    }`}
                  >
                    {bk.status === 'pending_payment'
                      ? 'Pending payment check'
                      : bk.status === 'confirmed'
                      ? 'Confirmed'
                      : bk.status === 'rejected'
                      ? 'Rejected'
                      : bk.status === 'refunded'
                      ? 'Refunded'
                      : bk.status}
                  </span>
                  <a
                    href={buildWhatsAppLink('', inviteMsg)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#262626] bg-[#1A1A1A] text-[#10B981] font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Invite
                  </a>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (mode === 'bookings') {
    return BookingsHistoryBlock;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#262626] bg-[#121212] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {user?.photoURL ? (
            <img src={user.photoURL} alt={user.name} className="w-12 h-12 rounded-full object-cover border border-[#262626]" />
          ) : (
            <div className="w-12 h-12 rounded-full bg-gradient-to-r from-[#FF8A00] to-[#F73B00] flex items-center justify-center font-bold text-white">
              {(user?.name || 'GP').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="font-display text-2xl font-bold text-white">{user?.name || 'Guest Player'}</h1>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              {user ? (
                <>
                  {user.email}
                  {user.phone ? ` · +91 ${user.phone}` : ' · Phone saved on first booking'}
                </>
              ) : (
                'Sign in with Google to sync bookings, follows, and profile.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs font-semibold text-white hover:border-[#FF8A00] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Log out
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs font-semibold text-[#FCA5A5] hover:bg-[#EF4444]/20 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete account
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('player')}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-xs font-bold text-white cursor-pointer"
            >
              Continue with Google
            </button>
          )}
        </div>
      </div>

      {confirmDelete && (
        <div className="rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#FCA5A5]">
            <p className="font-bold text-white">Delete your HAVOC account and data?</p>
            <p className="mt-0.5">This permanently removes your profile, follows, reviews, and notifications from HAVOC.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-3 py-1.5 rounded-lg border border-[#262626] bg-[#121212] text-xs text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteAccount()}
              className="px-3 py-1.5 rounded-lg bg-[#EF4444] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Confirm delete'}
            </button>
          </div>
        </div>
      )}

      {BookingsHistoryBlock}

      {/* Reviews Written */}
      <div className="rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-3">
        <h2 className="font-semibold text-sm text-white">Reviews You Wrote</h2>
        {myReviews.length === 0 ? (
          <p className="text-xs text-[#71717A]">No reviews written yet.</p>
        ) : (
          myReviews.map((r) => {
            const cafe = db.cafes.find((c) => c.id === r.cafeId);
            return (
              <div key={r.id} className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{cafe?.name}</span>
                  <span className="inline-flex items-center gap-1 text-[#FF8A00] font-mono">
                    <Star className="w-3 h-3 fill-[#FF8A00]" /> {r.rating}
                  </span>
                </div>
                <p className="text-[#D4D4D8] mt-1">{r.comment}</p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
