import React from 'react';
import { BellRing, ExternalLink, Volume2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatHourLabel } from '../../services/integrations';

interface NewBookingAlertBannerProps {
  onViewBooking: () => void;
}

export const NewBookingAlertBanner: React.FC<NewBookingAlertBannerProps> = ({ onViewBooking }) => {
  const { pendingBookingAlert, dismissBookingAlert, soundAlertsEnabled } = useApp();

  if (!pendingBookingAlert) return null;

  const stationLabel =
    pendingBookingAlert.customStationType ||
    pendingBookingAlert.stationType ||
    'Station';
  const timeLabel = `${pendingBookingAlert.date} · ${formatHourLabel(pendingBookingAlert.startHour)}`;

  const handleOpen = () => {
    dismissBookingAlert(pendingBookingAlert.id);
    onViewBooking();
  };

  return (
    <div className="fixed left-1/2 top-4 z-[70] w-[calc(100%-24px)] max-w-xl -translate-x-1/2 animate-bounce-once">
      <div className="rounded-2xl border-2 border-[#FF8A00] bg-[#16100A]/95 p-4 shadow-[0_12px_40px_rgba(255,138,0,0.35)] backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF8A00] to-[#F73B00] text-[#0A0A0A]">
              <BellRing className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">
                New booking from {pendingBookingAlert.customerName}: {stationLabel}, {timeLabel}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#FFB25A]">
                <Volume2 className="h-3.5 w-3.5" />
                {soundAlertsEnabled
                  ? 'Alert chime repeats every 30s until you open this booking.'
                  : 'Sound muted — click View booking to check payment.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dismissBookingAlert(pendingBookingAlert.id)}
            className="rounded-lg p-1 text-[#A3A3A3] transition hover:bg-white/10 hover:text-white"
            aria-label="Dismiss booking alert"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => dismissBookingAlert(pendingBookingAlert.id)}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#D4D4D4] hover:bg-white/10"
          >
            Dismiss
          </button>
          <button
            type="button"
            onClick={handleOpen}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-4 py-2 text-xs font-bold text-[#0A0A0A] transition hover:brightness-110"
          >
            View booking
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
