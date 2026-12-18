import { useMemo, useState } from 'react';
import type { DailyLeaderboardEntry, DailyResultPayload } from '@regele/shared';
import { DailyResultView } from './DailyResultView.js';

type PreviewVariant = 'top1' | 'top5' | 'outside' | 'missed';

const BASE_TOP_5: DailyLeaderboardEntry[] = [
  { rank: 1, playerName: 'Alexandru', avatar: 'av1:m:1:14:1:14', timeMs: 1620 },
  { rank: 2, playerName: 'Andreea', avatar: 'av1:f:1:2:7:6', timeMs: 2040 },
  { rank: 3, playerName: 'Mihai', avatar: 'av1:m:2:5:3:11', timeMs: 2430 },
  { rank: 4, playerName: 'Bianca', avatar: 'av1:f:0:7:2:3', timeMs: 3180 },
  { rank: 5, playerName: 'Răzvan', avatar: 'av1:m:3:8:6:5', timeMs: 3890 },
];

function buildMockResult(variant: PreviewVariant): DailyResultPayload {
  const nextResetAt = Date.now() + 3 * 3600_000 + 24 * 60_000 + 18_000;
  const song = {
    title: 'Saint Tropez',
    artistDisplay: 'Florin Salam',
    releaseYear: 2013,
    coverUrl: '/artists/artist-florin-salam.jpg',
  };

  if (variant === 'top1') {
    return {
      dateKey: '2026-12-18',
      dayNumber: 14,
      nextResetAt,
      song,
      attempt: {
        playerName: 'Alexandru',
        avatar: 'av1:m:1:14:1:14',
        guessed: true,
        timeMs: 1620,
        rank: 1,
      },
      stats: {
        totalPlayers: 112,
        guessedCount: 84,
        guessRatePct: 75,
        avgTimeMs: 6420,
      },
      top5: BASE_TOP_5.map((e) => ({ ...e, isCurrentUser: e.rank === 1 })),
    };
  }

  if (variant === 'top5') {
    return {
      dateKey: '2026-12-18',
      dayNumber: 14,
      nextResetAt,
      song,
      attempt: {
        playerName: 'Mihai',
        avatar: 'av1:m:2:5:3:11',
        guessed: true,
        timeMs: 2430,
        rank: 3,
      },
      stats: {
        totalPlayers: 112,
        guessedCount: 84,
        guessRatePct: 75,
        avgTimeMs: 6420,
      },
      top5: BASE_TOP_5.map((e) => ({ ...e, isCurrentUser: e.rank === 3 })),
    };
  }

  if (variant === 'outside') {
    return {
      dateKey: '2026-12-18',
      dayNumber: 14,
      nextResetAt,
      song,
      attempt: {
        playerName: 'Cristi',
        avatar: 'av1:m:1:10:1:7',
        guessed: true,
        timeMs: 11840,
        rank: 14,
      },
      stats: {
        totalPlayers: 112,
        guessedCount: 84,
        guessRatePct: 75,
        avgTimeMs: 6420,
      },
      top5: BASE_TOP_5,
    };
  }

  return {
    dateKey: '2026-12-18',
    dayNumber: 14,
    nextResetAt,
    song,
    attempt: {
      playerName: 'Cristi',
      avatar: 'av1:m:1:10:1:7',
      guessed: false,
      timeMs: null,
      rank: null,
    },
    stats: {
      totalPlayers: 112,
      guessedCount: 84,
      guessRatePct: 75,
      avgTimeMs: 6420,
    },
    top5: BASE_TOP_5,
  };
}

/**
 * DEV-ONLY Preview screen for inspecting Maneaua Zilei with 112 players & Top 5.
 * Never included in production builds (guarded by import.meta.env.DEV in App.tsx).
 */
export function DailyPreviewDev({ onExit }: { onExit: () => void }) {
  const [variant, setVariant] = useState<PreviewVariant>('missed');
  const mockResult = useMemo(() => buildMockResult(variant), [variant]);

  return (
    <div className="bg-royal-velvet min-h-[100dvh] w-full">
      {/* Compact Dev Switcher Strip */}
      <div className="sticky top-0 z-50 border-b border-[#F5C542]/25 bg-[#0D0718]/95 px-3 py-2 backdrop-blur-md">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-[#F5C542]">
            DEV PREVIEW · 112 JUCĂTORI
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'missed', label: 'Neghicită' },
                { id: 'top5', label: 'Top 5 (#3)' },
                { id: 'top1', label: '#1' },
                { id: 'outside', label: '#14' },
              ] as Array<{ id: PreviewVariant; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setVariant(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                  variant === tab.id
                    ? 'bg-[#F5C542] text-[#140B02]'
                    : 'border border-white/10 bg-black/40 text-[#C8B998] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <DailyResultView result={mockResult} onBack={onExit} />
    </div>
  );
}
