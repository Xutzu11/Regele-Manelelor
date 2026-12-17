import { Crown } from 'lucide-react';

interface GoldCrownLogoProps {
  compact?: boolean;
}

export function GoldCrownLogo({ compact = false }: GoldCrownLogoProps) {
  if (compact) {
    return (
      <div className="flex items-center gap-2 select-none">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#FCE38A] via-[#F5C542] to-[#B87D14] shadow-md shadow-[#F5C542]/25">
          <Crown className="h-4.5 w-4.5 text-[#140B02]" strokeWidth={2.5} />
        </div>
        <span className="font-royal text-sm font-bold tracking-wider text-gold-24k">
          REGELE MANELELOR
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center select-none">
      <div className="relative mb-3">
        <div className="absolute -inset-3 rounded-full bg-[#F5C542]/20 blur-xl" />
        <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-[#FCE38A]/60 bg-gradient-to-br from-[#FCE38A] via-[#F5C542] to-[#A66E0E] shadow-xl shadow-[#F5C542]/30">
          <Crown className="h-9 w-9 text-[#160C02]" strokeWidth={2.3} />
        </div>
      </div>
      <h1 className="font-royal text-3xl sm:text-4xl font-extrabold tracking-[0.12em] text-gold-24k drop-shadow-[0_4px_24px_rgba(245,197,66,0.28)]">
        REGELE MANELELOR
      </h1>
      <p className="mt-1.5 text-xs sm:text-sm font-medium tracking-widest uppercase text-[#E6D5A9]/75">
        Ghicește piesa · Ia coroana
      </p>
    </div>
  );
}
