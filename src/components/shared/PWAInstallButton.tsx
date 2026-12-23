import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PWAInstallButtonProps {
  compact?: boolean;
  showAlertHint?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  showAlertHint = false,
  className = '',
}) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent;
    setIsIOS(/iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream);

    const handlePrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (isInstalled) return null;
  const canPrompt = Boolean(deferredPrompt);

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } else if (isIOS) {
      setShowIOSGuide((v) => !v);
    }
  };

  if (!canPrompt && !isIOS && !showAlertHint) return null;

  return (
    <div className={className}>
      {compact ? (
        canPrompt || isIOS ? (
          <button
            type="button"
            onClick={() => void handleClick()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#FF8A00]/40 bg-[#FF8A00]/10 px-3 py-1.5 text-xs font-semibold text-[#FFB25A] transition hover:bg-[#FF8A00]/20"
          >
            <Download className="h-3.5 w-3.5" />
            Install HAVOC
          </button>
        ) : null
      ) : (
        <div className="rounded-xl border border-[#FF8A00]/30 bg-[#14110E] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FF8A00]/15 text-[#FF8A00]">
                <Smartphone className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  Add HAVOC to your home screen to get alerts
                </p>
                <p className="text-xs text-[#A3A3A3]">
                  Faster counter launch, offline billing protection, and instant booking alerts on your phone.
                </p>
              </div>
            </div>
            {(canPrompt || isIOS) && (
              <button
                type="button"
                onClick={() => void handleClick()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-3.5 py-2 text-xs font-bold text-[#0A0A0A] transition hover:brightness-110"
              >
                <Download className="h-3.5 w-3.5" />
                {isIOS && !canPrompt ? 'How to Install' : 'Install App'}
              </button>
            )}
          </div>
          {showIOSGuide && (
            <div className="mt-3 flex items-start justify-between gap-2 rounded-lg border border-white/10 bg-[#0A0A0A] p-3 text-xs text-[#D4D4D4]">
              <p className="flex items-center gap-1.5 leading-relaxed">
                Tap <Share className="inline h-3.5 w-3.5 text-[#FF8A00]" /> <strong className="text-white">Share</strong> in Safari, then choose <strong className="text-white">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="text-[#888888] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
