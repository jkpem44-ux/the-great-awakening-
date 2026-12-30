import { useEffect, useState } from 'react';
import { CloudUpload, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { getSyncQueueCount, subscribeSyncQueueCount } from '../utils/syncQueue';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const [queueCount, setQueueCount] = useState<number>(() => getSyncQueueCount());

  useEffect(() => {
    return subscribeSyncQueueCount(setQueueCount);
  }, []);

  if (isOnline && queueCount === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 max-w-[calc(100vw-1.5rem)] px-3.5 py-2 text-xs font-medium bg-[#0C0B08] border border-[#D4AF37]/60 text-[#F5E7BA] shadow-2xl rounded-full"
    >
      {!isOnline ? (
        <>
          <WifiOff className="w-3.5 h-3.5 text-[#EED486] shrink-0" />
          <span className="truncate">
            Offline · Bible &amp; notes ready
            {queueCount > 0 ? ` · ${queueCount} waiting to sync` : ''}
          </span>
        </>
      ) : (
        <>
          <CloudUpload className="w-3.5 h-3.5 text-[#EED486] shrink-0" />
          <span className="truncate">
            {queueCount} item{queueCount === 1 ? '' : 's'} waiting to sync
          </span>
        </>
      )}
    </div>
  );
}
