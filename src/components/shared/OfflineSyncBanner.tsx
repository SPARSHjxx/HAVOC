import React from 'react';
import { CheckCircle2, CloudOff, RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const OfflineSyncBanner: React.FC = () => {
  const { isOnline, syncStatus, pendingSyncCount } = useApp();

  if (isOnline && syncStatus === 'idle' && pendingSyncCount === 0) {
    return null;
  }

  if (!isOnline || syncStatus === 'offline') {
    return (
      <div className="flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-950/90 px-4 py-2 text-xs font-semibold text-amber-200 backdrop-blur">
        <CloudOff className="h-4 w-4 shrink-0 text-amber-400" />
        <span>
          Offline: your work is saved on this device
          {pendingSyncCount > 0 ? ` (${pendingSyncCount} pending sync)` : ''}
        </span>
      </div>
    );
  }

  if (syncStatus === 'syncing') {
    return (
      <div className="flex items-center justify-center gap-2 border-b border-sky-500/30 bg-sky-950/90 px-4 py-2 text-xs font-semibold text-sky-200 backdrop-blur">
        <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-400" />
        <span>Syncing...</span>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-2 border-b border-emerald-500/30 bg-emerald-950/90 px-4 py-1.5 text-xs font-semibold text-emerald-200 backdrop-blur">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
      <span>All synced</span>
    </div>
  );
};
