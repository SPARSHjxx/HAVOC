import React, { useMemo, useState } from 'react';
import { ArrowRight, Compass, Heart, MapPin, Search, Star } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { ASSETS } from '../../data/assets';
import { ImageWithFallback } from '../shared/ImageWithFallback';
import { formatINR, getMinCafeRate } from '../../services/integrations';

export const PlayersLandingPage: React.FC = () => {
  const { lang, setLang, setArea, signInWithGoogle, authLoading, publishedCafes, db } = useApp();
  const [cityQuery, setCityQuery] = useState('');

  const topCafes = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    return publishedCafes
      .filter((c) => !q || `${c.city} ${c.area} ${c.name}`.toLowerCase().includes(q))
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 6);
  }, [publishedCafes, cityQuery]);

  const followedCafes = publishedCafes.filter((c) => db.followedCafeIds.includes(c.id));

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white flex flex-col">
      {/* Player Navigation */}
      <header className="sticky top-0 z-30 h-16 border-b border-[#262626] bg-[#0A0A0A]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-full flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setArea('landing')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer"
            aria-label="HAVOC home"
          >
            <img src="/havoc-logo.png" alt="HAVOC" className="h-9 w-auto object-contain" />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A1A1AA]">
            <button type="button" onClick={() => setArea('public')} className="hover:text-white cursor-pointer">
              {t(lang, 'navExplore')}
            </button>
            <button type="button" onClick={() => setArea('public')} className="hover:text-white cursor-pointer">
              {t(lang, 'navFollowing')}
            </button>
            <button type="button" onClick={() => setArea('public')} className="hover:text-white cursor-pointer">
              {t(lang, 'navMyBookings')}
            </button>
            <button type="button" onClick={() => setArea('public')} className="hover:text-white cursor-pointer">
              {t(lang, 'navProfile')}
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#262626] text-[#A1A1AA] hover:text-white cursor-pointer"
            >
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogle('player')}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white hover:brightness-110 transition-all whitespace-nowrap cursor-pointer"
            >
              {t(lang, 'signIn')}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Gamer-focused Hero */}
        <section className="relative overflow-hidden border-b border-[#262626]">
          <div className="absolute inset-0">
            <ImageWithFallback
              src={ASSETS.hero}
              alt="Gaming cafe arena"
              className="w-full h-full object-cover opacity-45"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0A0A0A] via-[#0A0A0A]/85 to-[#0A0A0A]/35" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-transparent to-transparent" />
          </div>

          <div className="relative max-w-7xl mx-auto px-6 py-20 lg:py-28">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.2em] uppercase havoc-gradient-text mb-3">
                HAVOC · {t(lang, 'tagline')}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.05] text-white [text-wrap:balance]">
                {t(lang, 'playerHeroTitle')}
              </h1>
              <p className="mt-4 text-base sm:text-lg text-[#A1A1AA] max-w-xl leading-relaxed">
                {t(lang, 'playerHeroSubtitle')}
              </p>

              {/* Search by City / Area */}
              <div className="mt-8 flex flex-col sm:flex-row gap-3 max-w-xl">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="Search city or area (e.g. Bengaluru, Koramangala)..."
                    className="w-full rounded-xl border border-[#262626] bg-[#121212]/95 pl-10 pr-4 py-3 text-sm text-white focus:border-[#FF8A00] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setArea('public')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-6 py-3 text-sm font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
                >
                  <Compass className="w-4 h-4" /> Explore
                </button>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void signInWithGoogle('player')}
                  className="text-xs font-semibold text-[#FF8A00] hover:underline underline-offset-4 cursor-pointer"
                >
                  Continue with Google to sync bookings & follows
                </button>
                <span className="text-[#3F3F46]">·</span>
                <button
                  type="button"
                  onClick={() => setArea('owners')}
                  className="text-xs text-[#A1A1AA] hover:text-white cursor-pointer"
                >
                  Own a gaming cafe?
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="border-b border-[#262626] bg-[#121212]">
          <div className="max-w-7xl mx-auto px-6 py-12">
            <h2 className="font-display text-2xl font-bold text-white mb-6">How it works</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { step: '01', title: 'Find', desc: 'Filter cafes by city, area, games, and live free seats.' },
                { step: '02', title: 'Book', desc: 'Pick your date, IST slot, squad seats, and pay in full via UPI.' },
                { step: '03', title: 'Play', desc: 'Walk straight to your reserved rig and track your live timer.' },
                { step: '04', title: 'Rate', desc: 'Follow favorite cafes for deals and post verified reviews.' },
              ].map((item) => (
                <div key={item.step} className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-5">
                  <span className="font-mono text-xs font-bold havoc-gradient-text">{item.step}</span>
                  <h3 className="font-display text-lg font-bold text-white mt-2">{item.title}</h3>
                  <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Top-Rated & Nearby Cafes */}
        <section className="max-w-7xl mx-auto px-6 py-14 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Top-rated & nearby cafes</h2>
              <p className="text-xs text-[#A1A1AA] mt-1">Published gaming lounges live on HAVOC right now.</p>
            </div>
            <button
              type="button"
              onClick={() => setArea('public')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FF8A00] hover:underline cursor-pointer"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {topCafes.length === 0 ? (
            <div className="rounded-2xl border border-[#262626] bg-[#121212] p-12 text-center text-sm text-[#A1A1AA]">
              No published cafes yet matching your search. Check back soon as local lounges go live on HAVOC.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {topCafes.map((cafe) => (
                <button
                  key={cafe.id}
                  type="button"
                  onClick={() => setArea('public')}
                  className="rounded-2xl border border-[#262626] bg-[#121212] overflow-hidden text-left hover:border-[#FF8A00] transition-all cursor-pointer"
                >
                  <div className="aspect-[16/9] bg-[#0A0A0A] border-b border-[#262626] overflow-hidden">
                    {cafe.photos[0] ? (
                      <ImageWithFallback src={cafe.photos[0]} alt={cafe.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-mono font-bold text-[#71717A]">
                        {cafe.logoText}
                      </div>
                    )}
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-white truncate">{cafe.name}</h3>
                      <span className="inline-flex items-center gap-1 text-xs font-mono text-[#FF8A00] shrink-0">
                        <Star className="w-3.5 h-3.5 fill-[#FF8A00]" /> {cafe.rating || 'New'}
                      </span>
                    </div>
                    <p className="text-xs text-[#A1A1AA] mt-1 flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {cafe.area}, {cafe.city}
                    </p>
                    <p className="text-xs font-mono text-white mt-3">
                      {cafe.slotRates.length
                        ? (() => {
                            const min = getMinCafeRate(cafe);
                            return `From ${formatINR(min.amount)}${min.suffix}`;
                          })()
                        : 'Check live rates'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Followed Cafes Preview */}
        <section className="max-w-7xl mx-auto px-6 pb-16">
          <div className="rounded-2xl border border-[#262626] bg-[#121212] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Heart className="w-5 h-5 text-[#FF8A00] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg font-bold text-white">Followed cafes ({followedCafes.length})</h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  {followedCafes.length === 0
                    ? 'Sign in with Google and follow cafes to get instant deal alerts and game announcements.'
                    : followedCafes.map((c) => c.name).join(' · ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signInWithGoogle('player')}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-xs font-bold text-white whitespace-nowrap cursor-pointer"
            >
              Continue with Google
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#262626] bg-[#0A0A0A] py-6 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#71717A]">
          <div className="flex items-center gap-3">
            <img src="/havoc-logo.png" alt="HAVOC" className="h-6 w-auto object-contain" />
            <span>© 2026 HAVOC · {t(lang, 'tagline')}</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => setArea('public')} className="hover:text-white cursor-pointer">
              Explore
            </button>
            <button type="button" onClick={() => setArea('owners')} className="hover:text-white cursor-pointer">
              For Cafe Owners
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
