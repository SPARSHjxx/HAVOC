import React, { useState, useEffect } from 'react';
import { X, Gamepad2, LayoutDashboard, ShieldCheck, Loader2, AlertTriangle, Copy, Check, ExternalLink } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    closeAuthModal,
    authDefaultRole,
    user,
    pendingRoleSelection,
    authLoading,
    authError,
    authErrorCode,
    clearAuthError,
    signInWithGoogle,
    signInWithGoogleRedirect,
    confirmUserRole,
    logout,
    pushToast,
  } = useApp();

  const [copiedUrl, setCopiedUrl] = useState(false);

  const [selectedRole, setSelectedRole] = useState<'player' | 'owner'>(
    authDefaultRole === 'owner' ? 'owner' : 'player'
  );

  useEffect(() => {
    setSelectedRole(authDefaultRole === 'owner' ? 'owner' : 'player');
    if (authModalOpen) clearAuthError();
  }, [authDefaultRole, authModalOpen, clearAuthError]);

  if (!authModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#121212] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex flex-col gap-2">
            <img
              src="/havoc-logo.png"
              alt="HAVOC"
              className="h-9 w-auto object-contain object-left"
            />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                {pendingRoleSelection ? 'Choose your account type' : 'Sign in to HAVOC'}
              </h2>
              <p className="text-xs text-[#9CA3AF] mt-1">
                {pendingRoleSelection
                  ? `Welcome ${user?.name || ''}! Confirm how you want to use HAVOC.`
                  : 'One-tap Google sign-in. Your bookings, cafes, and data stay synced across devices.'}
              </p>
            </div>
          </div>
          {!pendingRoleSelection && (
            <button
              type="button"
              onClick={closeAuthModal}
              className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-[#1A1A1A] cursor-pointer"
              aria-label="Close sign in"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Role Selector */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          <button
            type="button"
            onClick={() => setSelectedRole('player')}
            className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
              selectedRole === 'player'
                ? 'border-[#FF8A00] bg-[#FF8A00]/10 text-white'
                : 'border-[#262626] bg-[#0A0A0A] text-[#9CA3AF] hover:border-[#3F3F46]'
            }`}
          >
            <Gamepad2 className={`w-5 h-5 mb-2 ${selectedRole === 'player' ? 'text-[#FF8A00]' : 'text-[#9CA3AF]'}`} />
            <p className="text-sm font-bold text-white">Player</p>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5">Find, book & play at cafes</p>
          </button>

          <button
            type="button"
            onClick={() => setSelectedRole('owner')}
            className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
              selectedRole === 'owner'
                ? 'border-[#FF8A00] bg-[#FF8A00]/10 text-white'
                : 'border-[#262626] bg-[#0A0A0A] text-[#9CA3AF] hover:border-[#3F3F46]'
            }`}
          >
            <LayoutDashboard className={`w-5 h-5 mb-2 ${selectedRole === 'owner' ? 'text-[#FF8A00]' : 'text-[#9CA3AF]'}`} />
            <p className="text-sm font-bold text-white">Cafe Owner</p>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5">Manage stations & grow revenue</p>
          </button>
        </div>

        {pendingRoleSelection && user ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-3 flex items-center gap-3">
              {user.photoURL ? (
                <img src={user.photoURL} alt={user.name} className="w-9 h-9 rounded-full object-cover" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-gradient-to-r from-[#FF8A00] to-[#F73B00] flex items-center justify-center text-xs font-bold text-white">
                  {user.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                <p className="text-[11px] text-[#9CA3AF] truncate">{user.email}</p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-[#262626] bg-[#0A0A0A] p-3 text-[11px] text-[#9CA3AF]">
              <ShieldCheck className="w-4 h-4 text-[#FF8A00] shrink-0 mt-0.5" />
              <span>Your name, email and phone are shared with the cafes you book at.</span>
            </div>

            <button
              type="button"
              disabled={authLoading}
              onClick={() => void confirmUserRole(selectedRole)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-4 py-3 text-sm font-bold text-white hover:brightness-110 transition-all cursor-pointer disabled:opacity-50"
            >
              {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              Continue as {selectedRole === 'owner' ? 'Cafe Owner' : 'Player'}
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="w-full text-center text-xs text-[#9CA3AF] hover:text-white cursor-pointer"
            >
              Use a different Google account
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {authError && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-100 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{authError}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {authErrorCode === 'in_app_browser' ? (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(window.location.href);
                        setCopiedUrl(true);
                        pushToast('Link copied! Paste it in Chrome or Safari.', 'success');
                        setTimeout(() => setCopiedUrl(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-[#0A0A0A] cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedUrl ? 'Copied' : 'Copy link for Chrome/Safari'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => void signInWithGoogleRedirect(selectedRole)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-400/10 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/20 cursor-pointer disabled:opacity-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Sign in without popup
                    </button>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogle(selectedRole)}
              className="w-full inline-flex items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-4 py-3 text-sm font-bold text-white hover:brightness-110 transition-all cursor-pointer disabled:opacity-50"
            >
              {authLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1H12v2.9h5.35c-.25 1.5-1.75 4.4-5.35 4.4-3.22 0-5.85-2.67-5.85-5.95S8.78 6.5 12 6.5c1.83 0 3.06.78 3.76 1.45l2.56-2.46C16.68 3.96 14.54 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.2 0 8.65-3.65 8.65-8.8 0-.59-.07-1.04-.3-1.1z"
                  />
                </svg>
              )}
              {selectedRole === 'owner' ? 'Start your cafe with Google' : 'Continue with Google'}
            </button>

            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogleRedirect(selectedRole)}
              className="w-full text-center text-[11px] font-medium text-[#9CA3AF] hover:text-white cursor-pointer disabled:opacity-50"
            >
              Popup not opening on phone? Tap here to sign in directly
            </button>

            <p className="text-[11px] text-center text-[#9CA3AF] leading-relaxed">
              Your name, email and phone are shared with the cafes you book at.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
