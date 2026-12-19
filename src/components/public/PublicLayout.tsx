import React, { useState } from 'react';
import { Compass, Heart, CalendarClock, User, Bell } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { Cafe } from '../../types';
import { ExplorePage } from './ExplorePage';
import { CafeProfilePage } from './CafeProfilePage';
import { MySessionPage } from './MySessionPage';
import { PlayerProfilePage } from './PlayerProfilePage';
import { NotificationDrawer } from '../shared/NotificationDrawer';

export const PublicLayout: React.FC = () => {
  const { db, lang, setLang, setArea, openAuthModal, user } = useApp();
  const [tab, setTab] = useState<'explore' | 'following' | 'bookings' | 'profile'>('explore');
  const [selectedCafe, setSelectedCafe] = useState<Cafe | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = db.notifications.filter(
    (n) => !n.read && (n.target === 'player' || n.target === 'all') && (!n.userId || n.userId === user?.id)
  ).length;

  const navItems = [
    { id: 'explore', label: t(lang, 'navExplore'), icon: Compass },
    { id: 'following', label: t(lang, 'navFollowing'), icon: Heart },
    { id: 'bookings', label: t(lang, 'navMyBookings'), icon: CalendarClock },
    { id: 'profile', label: t(lang, 'navProfile'), icon: User },
  ] as const;

  const handleSelectCafe = (cafe: Cafe) => {
    setSelectedCafe(cafe);
    setTab('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white flex flex-col pb-16 md:pb-0">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-[#262626] bg-[#0A0A0A]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => {
              setSelectedCafe(null);
              setTab('explore');
              if (!user) setArea('players');
            }}
            className="flex items-center shrink-0 cursor-pointer"
            aria-label="HAVOC home"
          >
            <img src="/havoc-logo.png" alt="HAVOC" className="h-9 w-auto object-contain" />
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setSelectedCafe(null);
                }}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === item.id ? 'text-[#FF8A00] font-semibold' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#262626] bg-[#121212] text-[#A1A1AA] hover:text-white cursor-pointer"
            >
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative p-2 rounded-lg border border-[#262626] bg-[#121212] text-white hover:border-[#FF8A00] cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-[10px] font-bold flex items-center justify-center text-white">
                  {unreadCount}
                </span>
              )}
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setTab('profile');
                  setSelectedCafe(null);
                }}
                className="px-3 py-1.5 text-xs font-bold rounded-lg bg-[#1A1A1A] border border-[#262626] text-white hover:border-[#FF8A00] cursor-pointer whitespace-nowrap"
              >
                {user.name.split(' ')[0]}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('player')}
                className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white cursor-pointer whitespace-nowrap"
              >
                {t(lang, 'signIn')}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {selectedCafe && tab === 'explore' ? (
          <CafeProfilePage cafe={selectedCafe} onBack={() => setSelectedCafe(null)} />
        ) : tab === 'explore' ? (
          <ExplorePage onSelectCafe={handleSelectCafe} />
        ) : tab === 'following' ? (
          <PlayerProfilePage mode="following" onSelectCafe={handleSelectCafe} />
        ) : tab === 'bookings' ? (
          <div className="space-y-8">
            <MySessionPage />
            <PlayerProfilePage mode="bookings" onSelectCafe={handleSelectCafe} />
          </div>
        ) : (
          <PlayerProfilePage mode="profile" onSelectCafe={handleSelectCafe} />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-[#262626] bg-[#121212]/95 backdrop-blur-md grid grid-cols-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setSelectedCafe(null);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active ? 'text-[#FF8A00]' : 'text-[#A1A1AA]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} scope="player" />
    </div>
  );
};
