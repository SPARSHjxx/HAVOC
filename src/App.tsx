import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { SplitStartPage } from './components/landing/SplitStartPage';
import { PlayersLandingPage } from './components/landing/PlayersLandingPage';
import { OwnersLandingPage } from './components/landing/OwnersLandingPage';
import { OwnerLayout } from './components/owner/OwnerLayout';
import { PublicLayout } from './components/public/PublicLayout';
import { AuthModal } from './components/shared/AuthModal';
import { ToastHost } from './components/shared/ToastHost';
import { OfflineSyncBanner } from './components/shared/OfflineSyncBanner';

const AppShell: React.FC = () => {
  const { area, user, authReady } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center gap-4">
        <img src="/havoc-logo.png" alt="HAVOC" className="h-12 w-auto object-contain animate-pulse" />
        <p className="text-xs tracking-[0.2em] uppercase text-[#9CA3AF]">Book. Play. Dominate.</p>
      </div>
    );
  }

  // Enforce strict role separation on render
  const effectiveArea =
    user?.roleConfirmed
      ? user.role === 'player'
        ? area === 'owner' || area === 'owners'
          ? 'public'
          : area
        : area === 'public' || area === 'players'
        ? 'owner'
        : area
      : area;

  return (
    <>
      {effectiveArea !== 'owner' && <OfflineSyncBanner />}
      {effectiveArea === 'landing' && <SplitStartPage />}
      {effectiveArea === 'players' && <PlayersLandingPage />}
      {effectiveArea === 'owners' && <OwnersLandingPage />}
      {effectiveArea === 'owner' && <OwnerLayout />}
      {effectiveArea === 'public' && <PublicLayout />}
      <AuthModal />
      <ToastHost />
    </>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
