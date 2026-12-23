import React, { useState } from 'react';
import {
  LayoutDashboard,
  Monitor,
  CalendarClock,
  Receipt,
  Utensils,
  Gamepad2,
  TrendingUp,
  BarChart3,
  Wallet,
  Users,
  UserCog,
  Settings,
  Bell,
  Menu,
  X,
  LogOut,
  Layers,
  Heart,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n/translations';
import { NotificationDrawer } from '../shared/NotificationDrawer';
import { OfflineSyncBanner } from '../shared/OfflineSyncBanner';
import { PWAInstallButton } from '../shared/PWAInstallButton';
import { NewBookingAlertBanner } from './NewBookingAlertBanner';
import { NotificationSettingsView } from './NotificationSettingsView';
import { OwnerOnboardingView } from './OwnerOnboardingView';
import { OwnerHome } from './OwnerHome';
import { LiveStationGrid } from './LiveStationGrid';
import { BookingsView } from './BookingsView';
import { BillingPosView } from './BillingPosView';
import { FoodPosView } from './FoodPosView';
import { GamesView } from './GamesView';
import { IncomeGrowthView } from './IncomeGrowthView';
import { ReportsAnalyticsView } from './ReportsAnalyticsView';
import { ExpensesView } from './ExpensesView';
import { CustomersView } from './CustomersView';
import { StaffView } from './StaffView';
import { CafeSetupView } from './CafeSetupView';
import { StationsManagerView } from './StationsManagerView';
import { FollowersView } from './FollowersView';
import { ManualSlotModal } from './ManualSlotModal';

export const OwnerLayout: React.FC = () => {
  const { db, lang, setLang, setArea, user, activeCafe, openAuthModal, logout } = useApp();
  const [tab, setTab] = useState<string>('home');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInStation, setWalkInStation] = useState<string | undefined>(undefined);
  const [billingStationId, setBillingStationId] = useState<string | null>(null);
  const [showWizardOverride, setShowWizardOverride] = useState(false);

  const isStaff = user?.role === 'staff';
  const cafeStations = activeCafe ? db.stations.filter((s) => s.cafeId === activeCafe.id) : [];

  const isSetupIncomplete =
    !activeCafe ||
    (!activeCafe.isPublished &&
      (cafeStations.length === 0 ||
        activeCafe.slotRates.length === 0 ||
        activeCafe.games.length === 0 ||
        (!activeCafe.upiId && !activeCafe.paymentQrImage)));

  // Show setup wizard on first login until complete, OR when owner clicks Resume Setup Guide.
  // Respects "Save and continue later" (`onboardingDeferred`) so owner can use dashboard + checklist.
  const needsOnboarding =
    !isStaff &&
    (showWizardOverride || (isSetupIncomplete && !activeCafe?.onboardingDeferred));

  const unreadCount = db.notifications.filter(
    (n) => !n.read && (n.target === 'owner' || n.target === 'staff' || n.target === 'all')
  ).length;
  const pendingBookings = activeCafe
    ? db.bookings.filter((b) => b.cafeId === activeCafe.id && b.status === 'pending_payment').length
    : 0;

  const navItems = [
    { id: 'home', label: t(lang, 'ownerHome'), icon: LayoutDashboard },
    { id: 'live', label: t(lang, 'ownerLiveGrid'), icon: Monitor },
    ...(!isStaff ? [{ id: 'stations', label: t(lang, 'ownerStationsManage'), icon: Layers }] : []),
    { id: 'bookings', label: t(lang, 'ownerBookings'), icon: CalendarClock, badge: pendingBookings || undefined },
    { id: 'customers', label: t(lang, 'ownerCustomers'), icon: Users },
    ...(!isStaff
      ? [
          { id: 'followers', label: t(lang, 'ownerFollowers'), icon: Heart },
          { id: 'growth', label: t(lang, 'ownerGrowth'), icon: TrendingUp },
          { id: 'reports', label: t(lang, 'ownerReports'), icon: BarChart3 },
          { id: 'setup', label: t(lang, 'ownerSetup'), icon: Settings },
          { id: 'notifications', label: lang === 'hi' ? 'अलर्ट सेटिंग्स' : 'Alerts & Push', icon: Bell },
        ]
      : []),
    { id: 'billing', label: t(lang, 'ownerBilling'), icon: Receipt },
    { id: 'food', label: t(lang, 'ownerFood'), icon: Utensils },
    { id: 'games', label: t(lang, 'ownerGames'), icon: Gamepad2 },
    ...(!isStaff
      ? [
          { id: 'expenses', label: t(lang, 'ownerExpenses'), icon: Wallet },
          { id: 'staff', label: t(lang, 'ownerStaff'), icon: UserCog },
        ]
      : []),
  ];

  const handleOpenWalkIn = (stId?: string) => {
    setWalkInStation(stId);
    setWalkInOpen(true);
  };

  const handleSendToBilling = (stId: string) => {
    setBillingStationId(stId);
    setTab('billing');
  };

  if (needsOnboarding && !isStaff) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] text-white flex flex-col">
        <header className="sticky top-0 z-20 h-16 px-4 lg:px-6 border-b border-[#262626] bg-[#0A0A0A]/92 backdrop-blur-md flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setArea(user ? 'owner' : 'owners')}
            className="flex items-center cursor-pointer"
            aria-label="HAVOC home"
          >
            <img src="/havoc-logo.png" alt="HAVOC" className="h-9 w-auto object-contain" />
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#262626] bg-[#121212] text-[#A1A1AA] hover:text-white cursor-pointer"
            >
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#262626] bg-[#121212] text-[#A1A1AA] hover:text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> {t(lang, 'signOut')}
            </button>
          </div>
        </header>
        <OfflineSyncBanner />
        <main className="flex-1 px-4 lg:px-6 pb-12">
          <OwnerOnboardingView
            onPublished={() => {
              setShowWizardOverride(false);
              setTab('home');
            }}
            onDefer={() => {
              setShowWizardOverride(false);
              setTab('home');
            }}
          />
        </main>
      </div>
    );
  }

  const renderContent = () => {
    if (!activeCafe) {
      return (
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-12 text-center text-sm text-[#A1A1AA]">
          No cafe has been opened yet. Complete "Open your cafe" to get started.
        </div>
      );
    }
    switch (tab) {
      case 'home':
        return (
          <OwnerHome
            onNavigate={setTab}
            onOpenWalkIn={() => handleOpenWalkIn()}
            onResumeSetup={() => setShowWizardOverride(true)}
          />
        );
      case 'live':
        return (
          <LiveStationGrid
            onOpenWalkIn={handleOpenWalkIn}
            onSendToBilling={handleSendToBilling}
            onManageStations={() => setTab('stations')}
          />
        );
      case 'stations':
        return <StationsManagerView onNavigate={setTab} />;
      case 'followers':
        return <FollowersView />;
      case 'bookings':
        return <BookingsView onOpenWalkIn={() => handleOpenWalkIn()} onSessionStarted={() => setTab('live')} />;
      case 'billing':
        return <BillingPosView initialStationId={billingStationId} />;
      case 'food':
        return <FoodPosView />;
      case 'games':
        return <GamesView />;
      case 'growth':
        return <IncomeGrowthView />;
      case 'reports':
        return <ReportsAnalyticsView />;
      case 'expenses':
        return <ExpensesView />;
      case 'customers':
        return <CustomersView />;
      case 'staff':
        return <StaffView />;
      case 'setup':
        return <CafeSetupView onNavigate={setTab} />;
      case 'notifications':
        return <NotificationSettingsView />;
      default:
        return (
          <OwnerHome
            onNavigate={setTab}
            onOpenWalkIn={() => handleOpenWalkIn()}
            onResumeSetup={() => setShowWizardOverride(true)}
          />
        );
    }
  };

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center gap-3 border-b border-[#262626]">
        <button
          type="button"
          onClick={() => setTab('home')}
          className="flex items-center cursor-pointer"
          aria-label="HAVOC Dashboard"
        >
          <img src="/havoc-logo.png" alt="HAVOC" className="h-9 w-auto object-contain" />
        </button>
      </div>

      {activeCafe && (
        <div className="px-4 py-3 border-b border-[#262626]">
          <div className="flex items-center gap-2.5">
            {activeCafe.logoImage ? (
              <img
                src={activeCafe.logoImage}
                alt={activeCafe.name}
                className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[#262626]"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center font-mono font-bold text-xs text-white shrink-0 bg-gradient-to-r from-[#FF8A00] to-[#F73B00]"
              >
                {activeCafe.logoText}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{activeCafe.name}</p>
              <p className="text-[11px] text-[#71717A] truncate">
                {activeCafe.isPublished ? 'Published' : 'Draft'} · {isStaff ? 'Staff' : 'Owner'}
              </p>
            </div>
          </div>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold'
                  : 'text-[#A1A1AA] hover:bg-[#1A1A1A] hover:text-white'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </span>
              {item.badge && (
                <span className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${active ? 'bg-[#0A0A0A] text-[#FF8A00]' : 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white'}`}>
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#262626] space-y-1 text-xs">
        <button
          type="button"
          onClick={() => void logout()}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#A1A1AA] hover:bg-[#1A1A1A] hover:text-white cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> {t(lang, 'signOut')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white flex">
      <aside className="hidden lg:block w-60 shrink-0 border-r border-[#262626] bg-[#121212] sticky top-0 h-screen no-print">
        {SidebarContent}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-black/75">
          <div className="w-64 bg-[#121212] border-r border-[#262626] h-full relative">
            <button type="button" onClick={() => setMobileNavOpen(false)} className="absolute right-3 top-4 p-1 text-[#A1A1AA]">
              <X className="w-5 h-5" />
            </button>
            {SidebarContent}
          </div>
          <div className="flex-1" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 px-4 lg:px-6 border-b border-[#262626] bg-[#0A0A0A]/92 backdrop-blur-md flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#262626] text-white"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-xs text-[#71717A] truncate">
              {activeCafe?.name || 'Owner'} / <span className="text-white font-medium capitalize">{tab}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#262626] bg-[#121212] text-[#A1A1AA] hover:text-white cursor-pointer whitespace-nowrap"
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
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#F73B00] text-[10px] font-bold flex items-center justify-center text-white">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => (user ? void logout() : openAuthModal('owner'))}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#262626] bg-[#121212] text-white hover:border-[#FF8A00] cursor-pointer whitespace-nowrap"
            >
              {user ? `${user.name.split(' ')[0]} · Log out` : 'Sign in'}
            </button>
          </div>
        </header>

        <OfflineSyncBanner />
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-4">
          <div className="sm:hidden">
            <PWAInstallButton compact />
          </div>
          {renderContent()}
        </main>
      </div>

      <NewBookingAlertBanner onViewBooking={() => setTab('bookings')} />
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} scope="owner" />
      <ManualSlotModal open={walkInOpen} onClose={() => setWalkInOpen(false)} defaultStationId={walkInStation} />
    </div>
  );
};
