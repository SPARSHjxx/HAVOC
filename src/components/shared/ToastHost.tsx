import React from 'react';
import { useApp } from '../../context/AppContext';

export const ToastHost: React.FC = () => {
  const { toasts } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print">
      {toasts.map((item) => {
        const border =
          item.tone === 'success'
            ? 'border-[#10B981]/60'
            : item.tone === 'warning'
            ? 'border-[#F59E0B]/60'
            : item.tone === 'danger'
            ? 'border-[#EF4444]/60'
            : 'border-[#262626]';
        return (
          <div
            key={item.id}
            className={`pointer-events-auto rounded-lg border ${border} bg-[#1A1A1A] px-4 py-3 text-xs font-medium text-[#FFFFFF] shadow-lg`}
          >
            {item.text}
          </div>
        );
      })}
    </div>
  );
};
