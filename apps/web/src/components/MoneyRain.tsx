import { useMemo } from 'react';

interface MoneyRainProps {
  active: boolean;
}

interface BillParticle {
  id: number;
  leftPct: number;
  delaySec: number;
  durationSec: number;
  kind: '500' | '100' | 'coin';
  scale: number;
  tiltDeg: number;
}

export function MoneyRain({ active }: MoneyRainProps) {
  const particles = useMemo<BillParticle[]>(() => {
    const items: BillParticle[] = [];
    for (let i = 0; i < 26; i++) {
      const kind: BillParticle['kind'] = i % 5 === 0 ? 'coin' : i % 2 === 0 ? '500' : '100';
      items.push({
        id: i,
        leftPct: (i * 3.85 + ((i * 17) % 11)) % 96,
        delaySec: ((i * 0.43) % 4.8),
        durationSec: 3.4 + ((i * 7) % 24) / 10,
        kind,
        scale: 0.78 + ((i * 13) % 5) * 0.1,
        tiltDeg: -26 + ((i * 19) % 52),
      });
    }
    return items;
  }, []);

  if (!active) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden select-none"
      aria-hidden="true"
    >
      {particles.map((p) => (
        <div
          key={p.id}
          className="money-drop absolute -top-16"
          style={{
            left: `${p.leftPct}%`,
            animationDelay: `${p.delaySec}s`,
            animationDuration: `${p.durationSec}s`,
          }}
        >
          <div
            className="money-flutter"
            style={{
              transform: `scale(${p.scale}) rotate(${p.tiltDeg}deg)`,
              animationDuration: `${1.8 + (p.id % 4) * 0.4}s`,
            }}
          >
            {p.kind === 'coin' ? (
              <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[#FFF4C2] bg-gradient-to-br from-[#FFF4C2] via-[#F5C542] to-[#B47812] text-[10px] font-black text-[#1B0E02] shadow-[0_0_12px_rgba(245,197,66,0.65)]">
                €
              </div>
            ) : p.kind === '500' ? (
              <div className="flex h-7 w-14 items-center justify-between rounded-md border border-[#F5C542]/80 bg-gradient-to-br from-[#6D28D9] via-[#581C87] to-[#3B0764] px-1.5 shadow-[0_4px_14px_rgba(124,58,237,0.45)]">
                <span className="text-[7px] font-black text-[#FCE38A]/85">€</span>
                <span className="text-[11px] font-black tracking-tight text-[#FCE38A]">500</span>
                <span className="text-[7px] font-black text-[#FCE38A]/85">€</span>
              </div>
            ) : (
              <div className="flex h-7 w-14 items-center justify-between rounded-md border border-[#FCE38A]/75 bg-gradient-to-br from-[#059669] via-[#047857] to-[#064E3B] px-1.5 shadow-[0_4px_14px_rgba(16,185,129,0.4)]">
                <span className="text-[7px] font-black text-[#D1FAE5]/85">€</span>
                <span className="text-[11px] font-black tracking-tight text-[#FEF3C7]">100</span>
                <span className="text-[7px] font-black text-[#D1FAE5]/85">€</span>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
