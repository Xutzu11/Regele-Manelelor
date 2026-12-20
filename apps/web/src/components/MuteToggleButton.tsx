import type { ReactNode } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

interface MuteToggleButtonProps {
  muted: boolean;
  onToggle: () => void;
  active?: boolean;
  rightClassName?: string;
  leading?: ReactNode;
}

/**
 * Shared top-right absolute Mute/Unmute button aligned next to ReportProblemButton
 * so neither button ever follows scroll across any screen.
 */
export function MuteToggleButton({
  muted,
  onToggle,
  active = true,
  rightClassName = 'right-14',
  leading,
}: MuteToggleButtonProps) {
  return (
    <div
      className={`absolute top-safe-3 z-50 flex items-center gap-2 transition-[right] duration-150 ${rightClassName}`}
    >
      {leading}
      <button
        type="button"
        onClick={onToggle}
        aria-label={muted ? 'Pornește sunetul' : 'Oprește sunetul'}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F5C542]/35 bg-[#160D28]/90 text-[#FCE38A] shadow-lg backdrop-blur-md active:scale-95"
      >
        {muted ? (
          <VolumeX className="h-4 w-4 text-rose-400" />
        ) : (
          <Volume2 className={`h-4 w-4 ${active ? 'text-[#F5C542]' : 'text-[#E6D5A9]/70'}`} />
        )}
      </button>
    </div>
  );
}
