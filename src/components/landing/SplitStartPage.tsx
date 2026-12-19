import React from 'react';
import { ArrowRight, Gamepad2, LayoutDashboard } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { ASSETS } from '../../data/assets';
import { ImageWithFallback } from '../shared/ImageWithFallback';

export const SplitStartPage: React.FC = () => {
  const { lang, setLang, selectEntryChoice } = useApp();

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white flex flex-col">
      {/* Minimal Top Bar */}
      <header className="h-16 px-6 border-b border-[#262626] bg-[#0A0A0A]/95 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/havoc-logo.png" alt="HAVOC" className="h-9 w-auto object-contain" />
        </div>
        <button
          type="button"
          onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
          className="px-3 py-1.5 rounded-lg border border-[#262626] bg-[#121212] text-xs font-medium text-[#9CA3AF] hover:text-white cursor-pointer"
        >
          {lang === 'en' ? 'हिन्दी' : 'English'}
        </button>
      </header>

      {/* Split Screen Choices */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-10">
        <div className="text-center mb-10">
          <img
            src="/havoc-logo.png"
            alt="HAVOC"
            className="h-16 sm:h-20 w-auto object-contain mx-auto mb-3"
          />
          <p className="text-sm sm:text-base font-medium tracking-[0.18em] uppercase havoc-gradient-text">
            {t(lang, 'tagline')}
          </p>
        </div>

        <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Player Choice */}
          <button
            type="button"
            onClick={() => selectEntryChoice('players')}
            className="group relative overflow-hidden rounded-2xl border border-[#262626] bg-[#121212] text-left min-h-[300px] sm:min-h-[340px] flex flex-col justify-end p-8 hover:border-[#FF8A00] transition-all cursor-pointer"
          >
            <div className="absolute inset-0">
              <ImageWithFallback
                src={ASSETS.ps5Booth}
                alt="Players gaming lounge"
                className="w-full h-full object-cover opacity-35 group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/75 to-transparent" />
            </div>
            <div className="relative space-y-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] flex items-center justify-center">
                <Gamepad2 className="w-6 h-6 text-white" />
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                {t(lang, 'imPlayer')}
              </h2>
              <p className="text-sm text-[#A1A1AA] max-w-sm">
                Find gaming cafes near you, check live free seats, book with your squad, and play.
              </p>
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#FF8A00] pt-1">
                Explore Player Portal <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </div>
          </button>

          {/* Owner Choice */}
          <button
            type="button"
            onClick={() => selectEntryChoice('owners')}
            className="group relative overflow-hidden rounded-2xl border border-[#262626] bg-[#121212] text-left min-h-[300px] sm:min-h-[340px] flex flex-col justify-end p-8 hover:border-[#F73B00] transition-all cursor-pointer"
          >
            <div className="absolute inset-0">
              <ImageWithFallback
                src={ASSETS.pcArena}
                alt="Gaming cafe PC counter"
                className="w-full h-full object-cover opacity-35 group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/75 to-transparent" />
            </div>
            <div className="relative space-y-3">
              <div className="w-12 h-12 rounded-xl bg-[#1A1A1A] border border-[#FF8A00]/60 flex items-center justify-center">
                <LayoutDashboard className="w-6 h-6 text-[#FF8A00]" />
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                {t(lang, 'iOwnCafe')}
              </h2>
              <p className="text-sm text-[#A1A1AA] max-w-sm">
                Fill more seats with online bookings, live timers, customer lists, offers, and reports.
              </p>
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#FF8A00] pt-1">
                Open Owner Desk <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </div>
          </button>
        </div>
      </main>

      <footer className="py-5 text-center text-xs text-[#71717A] border-t border-[#262626]">
        © 2026 HAVOC · Book. Play. Dominate.
      </footer>
    </div>
  );
};
