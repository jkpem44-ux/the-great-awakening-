import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[74px] md:bottom-4 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#0C0B08] border border-[#D4AF37]/60 text-[#F5E7BA] shadow-2xl whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#EED486] shrink-0" />
      <span>Offline · Daily Scripture, Bible &amp; reminders remain ready</span>
    </div>
  );
}
