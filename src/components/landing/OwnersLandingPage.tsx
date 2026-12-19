import React from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  Megaphone,
  Monitor,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { ASSETS } from '../../data/assets';
import { ImageWithFallback } from '../shared/ImageWithFallback';

export const OwnersLandingPage: React.FC = () => {
  const { lang, setLang, setArea, signInWithGoogle, authLoading } = useApp();

  const benefits = [
    {
      icon: CalendarClock,
      title: 'Online bookings',
      desc: 'Take real-time IST slot bookings with your own UPI QR and manual payment screenshot verification.',
    },
    {
      icon: Monitor,
      title: 'Live stations & timers',
      desc: 'Track free, running, paused, and booked stations with automatic 10m, 5m, and Time’s Up alerts.',
    },
    {
      icon: Users,
      title: 'Automatic customer list',
      desc: 'Every session and bill automatically logs visits, hours, spend, favourite games, and inactive alerts.',
    },
    {
      icon: Megaphone,
      title: 'Offers to followers',
      desc: 'Fill off-peak hours by pushing time-limited discounts and announcements straight to your followers.',
    },
    {
      icon: BarChart3,
      title: 'Profit & loss reports',
      desc: 'See gaming vs food revenue, expenses, busiest hours, and export clean reports anytime.',
    },
  ];

  const setupSteps = [
    { num: '01', title: 'Cafe details & photos', desc: 'Add your cafe name, address, working hours, logo, and photos.' },
    { num: '02', title: 'Stations & slot rates', desc: 'Add PC, PS5, Xbox, Snooker, Pool, or custom stations and set slot rates.' },
    { num: '03', title: 'Installed games', desc: 'List your games so nearby players can discover you by title.' },
    { num: '04', title: 'UPI QR & publish', desc: 'Upload your UPI QR, set your cancellation policy, and go live on HAVOC.' },
  ];

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white flex flex-col">
      {/* Owner Navigation */}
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

          <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-[#A1A1AA]">
            {['Dashboard', 'Stations', 'Bookings', 'Customers', 'Offers', 'Reports', 'Settings'].map((label) => (
              <a
                key={label}
                href="#benefits"
                className="hover:text-white transition-colors whitespace-nowrap"
              >
                {label}
              </a>
            ))}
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
              onClick={() => void signInWithGoogle('owner')}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white hover:brightness-110 transition-all whitespace-nowrap cursor-pointer"
            >
              Start your cafe with Google
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Business-focused Split Hero */}
        <section className="border-b border-[#262626] bg-[#0A0A0A]">
          <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-bold tracking-[0.2em] uppercase havoc-gradient-text">
                HAVOC for Cafe Owners · {t(lang, 'tagline')}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold leading-[1.06] text-white [text-wrap:balance]">
                {t(lang, 'ownerHeroTitle')}
              </h1>
              <p className="text-base text-[#A1A1AA] leading-relaxed max-w-xl">
                {t(lang, 'ownerHeroSubtitle')}
              </p>

              <div className="pt-2 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void signInWithGoogle('owner')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-6 py-3.5 text-sm font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
                >
                  Start your cafe with Google <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setArea('players')}
                  className="inline-flex items-center justify-center rounded-xl border border-[#262626] bg-[#121212] px-5 py-3.5 text-sm font-medium text-[#A1A1AA] hover:text-white cursor-pointer"
                >
                  Looking to play?
                </button>
              </div>
              <p className="text-[11px] text-[#71717A]">
                Zero commissions on counter billing · Keep 100% of your UPI booking payments directly in your bank app.
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-[#262626] bg-[#121212] overflow-hidden shadow-2xl">
                <ImageWithFallback
                  src={ASSETS.pcArena}
                  alt="Esports PC arena managed with HAVOC"
                  className="w-full aspect-[16/10] object-cover"
                />
                <div className="grid grid-cols-3 divide-x divide-[#262626] border-t border-[#262626] text-center py-4 px-3">
                  <div>
                    <p className="text-xs font-bold text-white">Live Grid</p>
                    <p className="text-[11px] text-[#A1A1AA]">Timers & alerts</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">Direct UPI</p>
                    <p className="text-[11px] text-[#A1A1AA]">No middleman</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">Auto CRM</p>
                    <p className="text-[11px] text-[#A1A1AA]">Per-cafe isolated</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Benefits Grid */}
        <section id="benefits" className="max-w-7xl mx-auto px-6 py-16">
          <div className="max-w-xl mb-10">
            <h2 className="font-display text-3xl font-bold text-white">Built to run your entire counter</h2>
            <p className="text-sm text-[#A1A1AA] mt-2">
              Everything your staff needs from the first walk-in of the day to closing cash shift reconciliation.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {benefits.map((b) => {
              const Icon = b.icon;
              return (
                <div key={b.title} className="rounded-2xl border border-[#262626] bg-[#121212] p-6">
                  <div className="w-10 h-10 rounded-lg bg-[#FF8A00]/15 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5 text-[#FF8A00]" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">{b.title}</h3>
                  <p className="text-xs text-[#A1A1AA] mt-1.5 leading-relaxed">{b.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Setup Steps */}
        <section className="border-t border-[#262626] bg-[#121212] py-16">
          <div className="max-w-7xl mx-auto px-6">
            <h2 className="font-display text-2xl font-bold text-white mb-8">How it works</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {setupSteps.map((s) => (
                <div key={s.num} className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-5">
                  <span className="font-mono text-xs font-bold havoc-gradient-text">{s.num}</span>
                  <h3 className="font-display text-base font-bold text-white mt-2">{s.title}</h3>
                  <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-10 text-center">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signInWithGoogle('owner')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-7 py-3.5 text-sm font-bold text-white hover:brightness-110 cursor-pointer"
              >
                Start your cafe with Google <ArrowRight className="w-4 h-4" />
              </button>
            </div>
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
            <button type="button" onClick={() => setArea('landing')} className="hover:text-white cursor-pointer">
              Switch Role
            </button>
            <button type="button" onClick={() => setArea('players')} className="hover:text-white cursor-pointer">
              For Players
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
