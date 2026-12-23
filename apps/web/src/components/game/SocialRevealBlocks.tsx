import { CheckCircle2, Coins, Dices, Disc3, Flame, Music, Star, Swords, Trophy, User, Wine } from 'lucide-react';
import { SONG_RATING_MAX, SONG_RATING_MIN, type RoundRevealState } from '@regele/shared';
import { PlayerAvatar } from '../PlayerAvatar.js';

interface SocialRevealBlocksProps {
  reveal: RoundRevealState;
  isPartyDrink?: boolean;
}

export function SocialRevealBlocks({ reveal, isPartyDrink = false }: SocialRevealBlocksProps) {
  if (reveal.bluffReveal) {
    const { kind, realText, entries } = reveal.bluffReveal;
    return (
      <div className="card-royal-glow mb-2.5 rounded-3xl p-3">
        {/* Compact integrated header with song info so we don't stack a separate Song Card */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-extrabold text-[#FCE38A]/90">
            {kind === 'title' ? (
              <User className="h-3.5 w-3.5 shrink-0 text-[#F5C542]" />
            ) : (
              <Music className="h-3.5 w-3.5 shrink-0 text-[#F5C542]" />
            )}
            <span className="truncate">
              {kind === 'title' ? reveal.artistDisplay : `${reveal.songTitle} · ${reveal.artistDisplay}`}
            </span>
          </span>
          <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-wider text-[#C8B998]/65">
            {kind === 'lyric' ? 'Vers fals' : 'Titlu fals'}
          </span>
        </div>

        <div className="space-y-1.5">
          {entries.length === 0 ? (
            <div className="rounded-xl border border-[#F5C542]/55 bg-[#F5C542]/14 px-3 py-2 text-center text-sm font-black text-gold-24k">
              {kind === 'lyric' ? `„${realText}”` : realText}
            </div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.optionId}
                className={`rounded-xl border px-2.5 py-1.5 ${
                  entry.isReal
                    ? 'border-[#F5C542]/65 bg-[#F5C542]/14'
                    : entry.voters.length > 0
                      ? 'border-fuchsia-400/40 bg-fuchsia-950/30'
                      : 'border-white/8 bg-black/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`min-w-0 text-xs font-extrabold leading-snug ${
                      entry.isReal ? 'text-[#FFF4C2]' : 'text-[#FBF7EE]'
                    }`}
                  >
                    {kind === 'lyric' ? `„${entry.text}”` : entry.text}
                  </span>
                  {entry.isReal ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      Real
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-[#C8B998]/80">
                      {entry.authorAvatar && (
                        <PlayerAvatar
                          avatar={entry.authorAvatar}
                          size={14}
                          ringClassName="border-white/20"
                        />
                      )}
                      {entry.authorName}
                    </span>
                  )}
                </div>

                {entry.voters.length > 0 && (
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {entry.voters.map((v) => (
                      <span
                        key={v.playerId}
                        className={`inline-flex items-center gap-1 rounded-full py-0.5 pl-0.5 pr-1.5 text-[10px] font-bold ${
                          entry.isReal
                            ? 'bg-emerald-950/75 text-emerald-200'
                            : 'bg-fuchsia-950/75 text-fuchsia-100'
                        }`}
                      >
                        <PlayerAvatar avatar={v.avatar} size={14} ringClassName="border-white/25" />
                        {v.playerName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (reveal.rouletteReveal) {
    const r = reveal.rouletteReveal;
    const isPoints = r.mode === 'points';
    return (
      <div className="card-royal-glow mb-2.5 rounded-3xl p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#E6D5A9]/80">
            <Dices className="h-3.5 w-3.5 text-[#F5C542]" />
            Ruleta Norocului
          </span>
          {r.samePerson && (
            <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-200">
              Același norocos!
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center gap-2 rounded-2xl border border-[#F5C542]/45 bg-[#F5C542]/12 px-2.5 py-2">
            <PlayerAvatar avatar={r.giverAvatar} size={28} ringClassName="border-[#F5C542]/60" />
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold text-[#FFF4C2]">{r.giverName}</div>
              <div className="text-[11px] font-bold text-[#FCE38A]/85">
                {isPoints
                  ? `+${r.winPoints ?? 500} pct`
                  : `Dă ${r.giveSips} ${r.giveSips === 1 ? 'gură' : 'guri'}`}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-rose-400/45 bg-rose-950/40 px-2.5 py-2">
            <PlayerAvatar avatar={r.drinkerAvatar} size={28} ringClassName="border-rose-400/60" />
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold text-rose-100">{r.drinkerName}</div>
              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-200/90">
                {isPoints ? <Coins className="h-3 w-3" /> : <Wine className="h-3 w-3" />}
                {isPoints ? `−${r.losePoints ?? 400} pct` : `Bea ${r.drinkSips} guri`}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (reveal.artistUniqueReveal) {
    const { artistName, entries } = reveal.artistUniqueReveal;
    // Group entries by song title so each song appears ONCE with all players who chose it underneath!
    const songGroups: Array<{
      songTitle: string;
      isDuplicate: boolean;
      players: typeof entries;
    }> = [];
    const byTitle = new Map<string, (typeof songGroups)[number]>();
    const missingPlayers: typeof entries = [];

    for (const entry of entries) {
      if (!entry.songTitle) {
        missingPlayers.push(entry);
        continue;
      }
      const key = entry.songTitle.toLowerCase();
      let grp = byTitle.get(key);
      if (!grp) {
        grp = { songTitle: entry.songTitle, isDuplicate: entry.duplicateCount >= 2, players: [] };
        byTitle.set(key, grp);
        songGroups.push(grp);
      }
      grp.players.push(entry);
      if (grp.players.length >= 2) grp.isDuplicate = true;
    }

    return (
      <div className="card-royal-glow mb-2.5 rounded-3xl p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#E6D5A9]/80">
            <Flame className="h-3.5 w-3.5 text-[#F5C542]" />
            Numește o manea
          </span>
          <span className="font-royal text-sm font-black text-gold-24k">{artistName}</span>
        </div>

        <div className="space-y-1.5">
          {songGroups.map((grp) => (
            <div
              key={grp.songTitle}
              className={`rounded-xl border px-2.5 py-1.5 ${
                grp.isDuplicate
                  ? 'border-rose-400/50 bg-rose-950/38'
                  : 'border-emerald-400/35 bg-emerald-950/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`min-w-0 text-xs sm:text-sm font-extrabold leading-snug ${
                    grp.isDuplicate ? 'text-rose-200' : 'text-[#FBF7EE]'
                  }`}
                >
                  {grp.songTitle}
                </span>
                {grp.isDuplicate && (
                  <span className="shrink-0 rounded-full bg-rose-500/25 px-2 py-0.5 text-[10px] font-black text-rose-200">
                    ×{grp.players.length}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {grp.players.map((p) => (
                  <span
                    key={p.playerId}
                    className={`inline-flex items-center gap-1 rounded-full py-0.5 pl-0.5 pr-1.5 text-[10px] font-bold ${
                      grp.isDuplicate
                        ? 'bg-rose-950/80 text-rose-100'
                        : 'bg-emerald-950/75 text-emerald-200'
                    }`}
                  >
                    <PlayerAvatar avatar={p.avatar} size={14} ringClassName="border-white/25" />
                    {p.playerName}
                    {p.godfatherVote && (
                      <span className="font-black text-[#FCE38A]">×2</span>
                    )}
                    {!isPartyDrink && p.pointsEarned > 0 && (
                      <span className="text-[#FCE38A]">+{p.pointsEarned}</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          ))}

          {missingPlayers.length > 0 && (
            <div className="rounded-xl border border-white/8 bg-black/25 px-2.5 py-1.5">
              <div className="text-[11px] font-bold text-[#C8B998]/60">Fără piesă</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {missingPlayers.map((p) => (
                  <span
                    key={p.playerId}
                    className="inline-flex items-center gap-1 rounded-full bg-black/45 py-0.5 pl-0.5 pr-1.5 text-[10px] font-bold text-[#C8B998]/80"
                  >
                    <PlayerAvatar avatar={p.avatar} size={14} ringClassName="border-white/20" />
                    {p.playerName}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (reveal.duelReveal) {
    const { trackA, trackB, winner, votesA, votesB } = reveal.duelReveal;
    const weightA = votesA.reduce((sum, v) => sum + (v.doubleVote ? 2 : 1), 0);
    const weightB = votesB.reduce((sum, v) => sum + (v.doubleVote ? 2 : 1), 0);
    const total = weightA + weightB;
    const pctA = total > 0 ? Math.round((weightA / total) * 100) : 50;
    const pctB = total > 0 ? 100 - pctA : 50;
    const sides = [
      { key: 'A' as const, track: trackA, votes: votesA, weight: weightA, pct: pctA },
      { key: 'B' as const, track: trackB, votes: votesB, weight: weightB, pct: pctB },
    ];

    return (
      <div className="card-royal-glow mb-2.5 rounded-3xl p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#E6D5A9]/80">
            <Swords className="h-3.5 w-3.5 text-[#F5C542]" />
            Duelul Manelelor
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider ${
              winner === 'tie'
                ? 'bg-rose-500/20 text-rose-200'
                : 'bg-[#F5C542]/22 text-[#FCE38A]'
            }`}
          >
            {winner === 'tie' ? 'Egalitate!' : `Câștigă ${winner}`}
          </span>
        </div>

        {/* Visual Split Bar */}
        <div className="mb-2.5 flex h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            style={{ width: `${pctA}%` }}
            className={`h-full transition-all ${
              winner === 'A' ? 'bg-gradient-to-r from-[#C98A12] to-[#FCE38A]' : 'bg-white/25'
            }`}
          />
          <div
            style={{ width: `${pctB}%` }}
            className={`h-full transition-all ${
              winner === 'B' ? 'bg-gradient-to-r from-[#FCE38A] to-[#C98A12]' : 'bg-white/15'
            }`}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          {sides.map(({ key, track, votes, weight, pct }) => {
            const isWin = winner === key;
            return (
              <div
                key={key}
                className={`rounded-2xl border p-2 ${
                  isWin
                    ? 'border-[#F5C542]/65 bg-[#F5C542]/14'
                    : 'border-white/10 bg-black/35 opacity-80'
                }`}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-black ${
                      isWin ? 'text-[#FCE38A]' : 'text-[#C8B998]/75'
                    }`}
                  >
                    {isWin && <Trophy className="h-3.5 w-3.5 text-[#F5C542]" />}
                    {key} · {pct}%
                  </span>
                  <span className="text-[11px] font-bold text-[#C8B998]/75 tabular-nums">
                    {weight}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {track.coverUrl ? (
                    <img
                      src={track.coverUrl}
                      alt={track.title}
                      className="h-9 w-9 shrink-0 rounded-lg border border-white/15 object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#F5C542]/30 bg-black/50">
                      <Disc3 className="h-4 w-4 text-[#F5C542]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-[#FBF7EE]">
                      {track.title}
                    </div>
                    <div className="truncate text-[10px] font-semibold text-[#FCE38A]/80">
                      {track.artistDisplay}
                    </div>
                  </div>
                </div>

                {votes.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {votes.map((v) => (
                      <span
                        key={v.playerId}
                        className="inline-flex items-center gap-1 rounded-full bg-black/45 py-0.5 pl-0.5 pr-1.5 text-[10px] font-bold text-[#FBF7EE]"
                      >
                        <PlayerAvatar avatar={v.avatar} size={14} ringClassName="border-white/25" />
                        {v.playerName}
                        {v.doubleVote && (
                          <span className="font-black text-[#FCE38A]">×2</span>
                        )}
                        {!isPartyDrink && v.pointsEarned > 0 && (
                          <span className="text-emerald-300">+{v.pointsEarned}</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (reveal.ratingReveal) {
    const { average, ratings } = reveal.ratingReveal;
    const span = SONG_RATING_MAX - SONG_RATING_MIN;
    const pctOf = (val: number) =>
      Math.max(0, Math.min(100, ((val - SONG_RATING_MIN) / span) * 100));

    return (
      <div className="card-royal mb-2.5 rounded-3xl p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#E6D5A9]/80">
            <Star className="h-3.5 w-3.5 text-[#F5C542]" />
            Media mesei
          </span>
          <span className="font-royal text-xl font-black tracking-wider text-gold-24k tabular-nums">
            {average.toFixed(1)}
            <span className="ml-0.5 text-xs font-bold text-[#C8B998]/60">/10</span>
          </span>
        </div>

        {/* Mini Visual 1–10 Scale with Golden Average Pin + Player Rating Dots */}
        <div className="mb-1 px-1">
          <div className="relative flex h-5 items-center">
            <div className="h-1.5 w-full rounded-full bg-white/12" />
            {ratings.map((r) => (
              <span
                key={r.playerId}
                style={{ left: `${pctOf(r.rating)}%` }}
                className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/80 ${
                  Math.abs(r.diff) <= 0.6
                    ? 'bg-emerald-300 shadow-[0_0_8px_#34d399]'
                    : Math.abs(r.diff) <= 1.8
                      ? 'bg-[#FCE38A]'
                      : 'bg-rose-400/85'
                }`}
              />
            ))}
            <span
              style={{ left: `${pctOf(average)}%` }}
              className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#FFF4C2] bg-[#F5C542] shadow-[0_0_12px_rgba(245,197,66,0.85)]"
            />
          </div>
          <div className="flex justify-between text-[10px] font-bold text-[#C8B998]/55 tabular-nums">
            <span>1</span>
            <span>5</span>
            <span>10</span>
          </div>
        </div>

        {/* In Fără alcool (points) mode, show per-player rating & points breakdown */}
        {!isPartyDrink && ratings.length > 0 && (
          <div className="mt-2 space-y-1.5">
            {ratings.map((r) => {
              const absDiff = Math.abs(r.diff);
              return (
                <div
                  key={r.playerId}
                  className={`flex items-center justify-between rounded-2xl border px-3 py-1.5 ${
                    absDiff <= 0.6
                      ? 'border-emerald-400/45 bg-emerald-950/35'
                      : absDiff <= 1.8
                        ? 'border-[#F5C542]/35 bg-[#F5C542]/10'
                        : 'border-white/8 bg-black/25'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <PlayerAvatar avatar={r.avatar} size={24} ringClassName="border-white/25" />
                    <span className="truncate text-xs sm:text-sm font-bold text-[#FBF7EE]">
                      {r.playerName}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span className="text-sm font-black text-[#FCE38A]">
                      {r.rating}/10
                      {r.doubleWeight && (
                        <span className="ml-1 text-[10px] font-black text-[#F5C542]">×2</span>
                      )}
                    </span>
                    {r.pointsEarned > 0 && (
                      <span className="text-xs font-extrabold text-emerald-300">
                        +{r.pointsEarned}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return null;
}
