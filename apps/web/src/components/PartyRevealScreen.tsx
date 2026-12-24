import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Crosshair,
  Disc3,
  Eye,
  Flag,
  Handshake,
  Minus,
  Plus,
  Send,
  Square,
  Star,
  TimerOff,
  Wine,
  X,
  Zap,
} from 'lucide-react';
import type { PartyOutcomeKind, PublicRoomSnapshot } from '@regele/shared';
import { PlayerAvatar } from './PlayerAvatar.js';
import { KingCupGraphic } from './KingCupGraphic.js';
import { SocialRevealBlocks } from './game/SocialRevealBlocks.js';
import { sfx } from '../lib/sfx.js';

interface PartyRevealScreenProps {
  room: PublicRoomSnapshot;
  onDistributeSips: (allocations: Array<{ targetPlayerId: string; sips: number }>) => void;
  onSkipSips: () => void;
  onNextRound: () => void;
  onEndGame: () => void;
}

const HOLD_SKIP_MS = 1000;

function OutcomeBadge({ outcome }: { outcome?: PartyOutcomeKind }) {
  if (!outcome || outcome === 'neutral') return null;
  if (outcome === 'fastest') {
    return (
      <span title="Cel mai rapid / #1" className="inline-flex shrink-0 items-center">
        <Zap className="h-3.5 w-3.5 fill-[#F5C542] text-[#F5C542]" />
      </span>
    );
  }
  if (outcome === 'correct') {
    return (
      <span title="Corect" className="inline-flex shrink-0 items-center">
        <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={3} />
      </span>
    );
  }
  if (outcome === 'wrong') {
    return (
      <span title="Greșit" className="inline-flex shrink-0 items-center">
        <X className="h-3.5 w-3.5 text-rose-400" strokeWidth={3} />
      </span>
    );
  }
  if (outcome === 'timeout') {
    return (
      <span title="Timp expirat" className="inline-flex shrink-0 items-center">
        <TimerOff className="h-3.5 w-3.5 text-rose-400/80" />
      </span>
    );
  }
  if (outcome === 'pass') {
    return (
      <span title="Nu știu" className="inline-flex shrink-0 items-center">
        <Flag className="h-3 w-3 text-[#C8B998]/70" />
      </span>
    );
  }
  return null;
}

export function PartyRevealScreen({
  room,
  onDistributeSips,
  onSkipSips,
  onNextRound,
  onEndGame,
}: PartyRevealScreenProps) {
  const reveal = room.reveal;
  const party = reveal?.partyReveal;
  const self = room.players.find((p) => p.id === room.selfPlayerId);
  const isHost = Boolean(self?.isHost);
  const shouldPlayAudio = room.settings.audioMode === 'remote' ? true : isHost;

  const [confirmEnd, setConfirmEnd] = useState(false);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [holdPct, setHoldPct] = useState(0);
  const [revealFlipKey, setRevealFlipKey] = useState(0);

  const holdRafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);
  const holdFiredRef = useRef<boolean>(false);
  const prevRevealPhaseRef = useRef<string | undefined>(undefined);
  const prevRevealRoundRef = useRef<number | undefined>(undefined);

  const cancelHold = useCallback(() => {
    if (holdRafRef.current !== null) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdFiredRef.current = false;
    setHoldPct(0);
  }, []);

  useEffect(() => {
    setDraft({});
    cancelHold();
  }, [reveal?.roundNumber, party?.phase, cancelHold]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [reveal?.roundNumber]);

  // Trigger dramatic simultaneous flip animation + glass-clink cue when Step A -> Step B reveals!
  useEffect(() => {
    const rNum = reveal?.roundNumber;
    const pPhase = party?.phase;
    const isSameRoundFlip =
      prevRevealRoundRef.current === rNum &&
      prevRevealPhaseRef.current === 'distributing' &&
      pPhase === 'revealed';
    const isDirectReveal = prevRevealRoundRef.current !== rNum && pPhase === 'revealed';

    if (isSameRoundFlip || isDirectReveal) {
      setRevealFlipKey((k) => k + 1);
      if (isSameRoundFlip && shouldPlayAudio) {
        sfx.playGlassClink();
      }
    }
    prevRevealRoundRef.current = rNum;
    prevRevealPhaseRef.current = pPhase;
  }, [reveal?.roundNumber, party?.phase, shouldPlayAudio]);

  useEffect(() => cancelHold, [cancelHold]);

  useEffect(() => {
    if (!confirmEnd) return;
    const t = setTimeout(() => setConfirmEnd(false), 3000);
    return () => clearTimeout(t);
  }, [confirmEnd]);

  const startHoldSkip = () => {
    cancelHold();
    holdStartRef.current = performance.now();
    const tick = (now: number) => {
      const pct = Math.min(100, ((now - holdStartRef.current) / HOLD_SKIP_MS) * 100);
      setHoldPct(pct);
      if (pct >= 100) {
        if (!holdFiredRef.current) {
          holdFiredRef.current = true;
          sfx.playTick(false);
          onSkipSips();
        }
        holdRafRef.current = null;
        return;
      }
      holdRafRef.current = requestAnimationFrame(tick);
    };
    holdRafRef.current = requestAnimationFrame(tick);
  };

  const selfEntry = useMemo(
    () => party?.players.find((p) => p.playerId === room.selfPlayerId) ?? null,
    [party, room.selfPlayerId]
  );

  if (!reveal || !party) return null;

  const isDistributing = party.phase === 'distributing';
  const remainingToGive = isDistributing ? (selfEntry?.sipsRemainingToGive ?? 0) : 0;
  const draftSum = Object.values(draft).reduce((s, n) => s + n, 0);
  const leftToAssign = Math.max(0, remainingToGive - draftSum);

  const rivals = party.players.filter((p) => p.playerId !== room.selfPlayerId);
  const pouredThisRound = Boolean(party.pouredByName);

  const adjustDraft = (targetId: string, delta: number) => {
    setDraft((prev) => {
      const current = prev[targetId] ?? 0;
      const next = current + delta;
      if (next < 0) return prev;
      if (delta > 0 && leftToAssign <= 0) return prev;
      const copy = { ...prev };
      if (next === 0) delete copy[targetId];
      else copy[targetId] = next;
      return copy;
    });
  };

  const handleSendSips = () => {
    const allocations = Object.entries(draft)
      .filter(([, sips]) => sips > 0)
      .map(([targetPlayerId, sips]) => ({ targetPlayerId, sips }));
    if (allocations.length === 0) return;
    onDistributeSips(allocations);
    setDraft({});
  };

  const lyricById = new Map(
    (reveal.lyricReveal?.guesses ?? []).map((g) => [g.playerId, g])
  );

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col justify-between px-4 pb-safe-4 pt-safe-3">
      <div>
        {/* Top Bar */}
        <div
          className={`mb-3 flex items-center justify-between gap-2 ${
            room.round?.shouldPlayAudio ? 'pr-24' : 'pr-12'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <span className="flex h-9 items-center rounded-xl border border-[#F5C542]/30 bg-[#F5C542]/10 px-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#FCE38A]">
              Runda {reveal.roundNumber}/{reveal.totalRounds}
            </span>
            {party.isGoldenRound && (
              <span className="chip-secret inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#FCE38A]/65 bg-[#F5C542]/20 px-2 text-xs font-black uppercase tracking-wider text-[#FFF4C2] shadow-[0_0_14px_rgba(245,197,66,0.28)]">
                <Star className="h-3.5 w-3.5 fill-[#FCE38A] text-[#FCE38A]" />
                ×2
              </span>
            )}
          </div>
          {isHost && (
            <button
              type="button"
              onClick={() => {
                if (!confirmEnd) {
                  setConfirmEnd(true);
                  return;
                }
                setConfirmEnd(false);
                onEndGame();
              }}
              className={`flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition-all active:scale-95 ${
                confirmEnd
                  ? 'border-rose-400 bg-rose-600/90 text-white'
                  : 'border-white/12 bg-black/40 text-[#C8B998]/85 hover:border-rose-400/50 hover:text-rose-200'
              }`}
            >
              <Square className="h-3 w-3 fill-current" />
              {confirmEnd ? 'Sigur?' : 'Încheie'}
            </button>
          )}
        </div>

        {/* Continuă Versul Correct Line */}
        {reveal.lyricReveal && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="card-royal-glow mb-3 rounded-3xl border-[#F5C542]/55 px-4 py-3 text-center"
          >
            <p className="text-base sm:text-lg font-black leading-snug text-gold-24k">
              „{reveal.lyricReveal.missingLine}”
            </p>
          </motion.div>
        )}

        {/* Compact Song Reveal Card (hidden on social rounds that embed/replace the song info cleanly) */}
        {!reveal.duelReveal && !reveal.artistUniqueReveal && !reveal.rouletteReveal && !reveal.bluffReveal && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="card-royal mb-2.5 rounded-3xl p-3"
        >
          <div className="flex items-center gap-3.5">
            {reveal.coverUrl ? (
              <img
                src={reveal.coverUrl}
                alt={reveal.songTitle}
                className="h-16 w-16 shrink-0 rounded-2xl border border-[#F5C542]/45 object-cover shadow-md shadow-black/50"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#F5C542]/40 bg-black/50">
                <Disc3 className="h-7 w-7 text-[#F5C542]" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base sm:text-lg font-extrabold text-[#FBF7EE]">
                {reveal.songTitle}
              </h2>
              <p className="truncate text-xs sm:text-sm font-semibold text-[#FCE38A]/90">
                {reveal.artistDisplay}
                {reveal.releaseYear && reveal.roundType !== 'year_slider'
                  ? ` · ${reveal.releaseYear}`
                  : ''}
              </p>
            </div>
            {reveal.roundType === 'year_slider' && reveal.releaseYear && (
              <div className="shrink-0 rounded-2xl border border-[#F5C542]/55 bg-[#F5C542]/18 px-3 py-1.5 text-center shadow-[0_0_16px_rgba(245,197,66,0.18)]">
                <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#E6D5A9]/75">
                  Anul
                </div>
                <div className="font-royal text-lg font-black leading-none text-gold-24k tabular-nums">
                  {reveal.releaseYear}
                </div>
              </div>
            )}
          </div>
        </motion.div>
        )}

        {/* Social Round Reveal Block (Media mesei / Duel / Duplicate / Bluff) */}
        <SocialRevealBlocks reveal={reveal} isPartyDrink={true} />

        {/* King's Cup Animated Card (hidden on Roulette where nobody ever pours into Paharul Regelui) */}
        {!reveal.rouletteReveal && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="card-royal-glow mb-2.5 rounded-3xl border-[#F5C542]/45 px-3.5 py-2.5"
        >
          <div className="flex items-center gap-3.5">
            <KingCupGraphic fillPct={party.cup.fillPct} pouring={pouredThisRound} size="md" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="font-royal text-sm font-black tracking-wider text-gold-24k">
                PAHARUL REGELUI
              </div>
              {party.pouredByName ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-[#E6D5A9]/95">
                    Toarnă o gură:
                  </span>
                  <span className="inline-block rounded-lg border border-[#F5C542]/55 bg-[#F5C542]/20 px-2.5 py-0.5 text-xs sm:text-sm font-extrabold text-[#FFF4C2] shadow-[0_0_12px_rgba(245,197,66,0.16)]">
                    {party.pouredByName}
                  </span>
                </div>
              ) : (
                <p className="text-xs font-semibold text-[#C8B998]/60">
                  Nimeni nu toarnă runda asta!
                </p>
              )}
            </div>
          </div>
        </motion.div>
        )}

        {/* Step A: Secret Interactive Sip Distribution Selector (Unlimited — No Cap!) */}
        {remainingToGive > 0 && rivals.length > 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="card-royal-glow mb-2.5 rounded-3xl border-emerald-400/50 p-2.5"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
              <span className="inline-flex items-center gap-1.5 font-royal text-xs sm:text-sm font-black tracking-wider text-emerald-200">
                <Wine className="h-3.5 w-3.5 text-[#F5C542]" />
                DĂ {remainingToGive} {remainingToGive === 1 ? 'GURĂ' : 'GURI'}
              </span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-200 tabular-nums">
                Rămase: {leftToAssign}
              </span>
            </div>

            <div className="space-y-1">
              {rivals.map((r) => {
                const picked = draft[r.playerId] ?? 0;
                return (
                  <div
                    key={r.playerId}
                    className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 transition-all ${
                      picked > 0
                        ? 'border-[#F5C542]/55 bg-[#F5C542]/14'
                        : 'border-white/10 bg-black/35'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <PlayerAvatar avatar={r.avatar} size={26} ringClassName="border-white/25" />
                      <div className="flex min-w-0 items-baseline gap-1.5">
                        <span className="truncate text-xs sm:text-sm font-bold text-[#FBF7EE]">
                          {r.playerName}
                        </span>
                        <span className="shrink-0 text-[10px] font-semibold text-[#C8B998]/65">
                          · {r.totalSipsTaken} {r.totalSipsTaken === 1 ? 'gură' : 'guri'}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={picked <= 0}
                        onClick={() => adjustDraft(r.playerId, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-black/45 text-[#FCE38A] active:scale-90 disabled:opacity-30"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center text-xs sm:text-sm font-black text-[#FCE38A] tabular-nums">
                        {picked}
                      </span>
                      <button
                        type="button"
                        disabled={leftToAssign <= 0}
                        onClick={() => adjustDraft(r.playerId, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#F5C542]/45 bg-[#F5C542]/20 text-[#FCE38A] active:scale-90 disabled:opacity-30"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={draftSum <= 0}
              onClick={handleSendSips}
              className="btn-gold-24k mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs sm:text-sm font-extrabold uppercase tracking-widest disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              Trimite {draftSum > 0 ? (draftSum === 1 ? '1 gură' : `${draftSum} guri`) : ''}
            </button>
          </motion.div>
        )}

        {/* Table Summary:
            Step A: [Main Card (name, +X, ?)] + [Animated Gold->Green Giver Side Box]
            Step B: Side box collapses smoothly to 0px while main card expands to 100% width with Bea X / Scăpat! */}
        <div className="card-royal rounded-3xl p-2.5">
          <div className="space-y-1">
            {party.players.map((p, idx) => {
              const lyricG = lyricById.get(p.playerId);
              const isSelfRow = p.playerId === room.selfPlayerId;
              const showRedCard = !isDistributing && p.totalDrinkThisRound > 0;
              const showGreenCard = !isDistributing && p.totalDrinkThisRound === 0;
              const showGiverBox = isDistributing && p.sipsToGiveTotal > 0;
              const giverDone = p.sipsRemainingToGive === 0;
              const rowDelay = idx * 0.055;
              const hasSecretEffect =
                !isDistributing &&
                p.receivedFrom.some((n) => n.mirrored || n.viaTarget || n.viaBuddy);
              return (
                <div key={p.playerId} className="flex items-stretch">
                  <motion.div
                    layout
                    initial={{ opacity: 0, x: -6 }}
                    animate={
                      !isDistributing
                        ? {
                            opacity: 1,
                            x: 0,
                            scale: [1, isSelfRow ? 1.022 : 1.01, 1],
                          }
                        : { opacity: 1, x: 0, scale: 1 }
                    }
                    transition={{
                      opacity: { duration: 0.2, delay: idx * 0.03 },
                      x: { duration: 0.2, delay: idx * 0.03 },
                      scale: { duration: 0.42, delay: rowDelay, ease: 'easeOut' },
                      layout: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
                    }}
                    className={`relative min-w-0 flex-1 overflow-hidden rounded-xl border px-2.5 py-1.5 transition-colors duration-400 ${
                      showRedCard
                        ? isSelfRow
                          ? 'border-rose-400/60 bg-rose-950/38 shadow-[0_0_18px_rgba(244,63,94,0.2)]'
                          : 'border-rose-400/35 bg-rose-950/25'
                        : showGreenCard
                          ? isSelfRow
                            ? 'border-emerald-400/55 bg-emerald-950/32 shadow-[0_0_16px_rgba(52,211,153,0.16)]'
                            : 'border-emerald-400/30 bg-emerald-950/20'
                          : 'border-white/10 bg-black/30'
                    }`}
                  >
                    {/* One-shot luminous reveal light sweep across each row on Step A -> Step B */}
                    {!isDistributing && revealFlipKey > 0 && (
                      <div
                        key={`sweep-${revealFlipKey}-${p.playerId}`}
                        aria-hidden="true"
                        style={{
                          animationDelay: `${Math.round(rowDelay * 1000)}ms`,
                          background: showRedCard
                            ? hasSecretEffect
                              ? 'linear-gradient(90deg, transparent, rgba(244,63,94,0.28), rgba(252,227,138,0.24), transparent)'
                              : 'linear-gradient(90deg, transparent, rgba(244,63,94,0.24), transparent)'
                            : 'linear-gradient(90deg, transparent, rgba(52,211,153,0.24), transparent)',
                        }}
                        className="reveal-row-sweep"
                      />
                    )}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <PlayerAvatar
                          avatar={p.avatar}
                          size={28}
                          crown={p.pouredCup}
                          ringClassName={
                            p.pouredCup ? 'border-2 border-[#F5C542]' : 'border-white/20'
                          }
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0">
                            <span className="truncate text-xs sm:text-sm font-bold leading-tight text-[#FBF7EE]">
                              {p.playerName}
                            </span>
                            {p.godfatherVote && (
                              <span
                                title="Vot de Naș"
                                className="chip-secret chip-secret-fratie shrink-0 rounded-full border px-1.5 py-0 text-[9.5px] font-black leading-4"
                              >
                                ×2
                              </span>
                            )}
                            <OutcomeBadge outcome={p.outcome} />
                            {p.reason && (
                              <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0 text-[10.5px] font-extrabold leading-4 text-[#E6D5A9] tabular-nums">
                                {p.reason}
                              </span>
                            )}
                          </div>
                          {lyricG?.guessText && (
                            <p className="mt-0.5 truncate text-[10.5px] italic text-[#FBF7EE]/75">
                              „{lyricG.guessText}”
                            </p>
                          )}
                          {/* Reveal ALL drink chips (+self mistake + gifts + glowing Deochi/Țintă/Frăție) in Step B */}
                          {!isDistributing && (p.selfSips > 0 || p.receivedFrom.length > 0) && (
                            <div className="mt-1 flex flex-wrap gap-1 py-0.5">
                              {p.selfSips > 0 && (
                                <motion.span
                                  initial={{ scale: 0.55, opacity: 0, y: 4 }}
                                  animate={{ scale: 1, opacity: 1, y: 0 }}
                                  transition={{
                                    type: 'spring',
                                    stiffness: 420,
                                    damping: 22,
                                    delay: rowDelay + 0.06,
                                  }}
                                  className="rounded-full border border-rose-400/35 bg-rose-950/50 px-1.5 py-0 text-[10px] font-extrabold leading-4 text-rose-200 tabular-nums"
                                >
                                  +{p.selfSips}
                                </motion.span>
                              )}
                              {p.receivedFrom.map((note, ni) => {
                                const isSecret = Boolean(
                                  note.mirrored || note.viaTarget || note.viaBuddy
                                );
                                const chipClass = note.mirrored
                                  ? 'chip-secret chip-secret-deochi font-extrabold'
                                  : note.viaTarget
                                    ? 'chip-secret chip-secret-tinta font-extrabold'
                                    : note.viaBuddy
                                      ? 'chip-secret chip-secret-fratie font-extrabold'
                                      : 'border-amber-400/30 bg-amber-950/50 text-amber-200 font-bold';
                                return (
                                  <motion.span
                                    key={ni}
                                    initial={{
                                      scale: isSecret ? 0.45 : 0.65,
                                      opacity: 0,
                                      y: 5,
                                    }}
                                    animate={{ scale: 1, opacity: 1, y: 0 }}
                                    transition={{
                                      type: 'spring',
                                      stiffness: isSecret ? 380 : 420,
                                      damping: isSecret ? 18 : 22,
                                      delay: rowDelay + 0.1 + ni * 0.055,
                                    }}
                                    className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0 text-[10px] leading-4 ${chipClass}`}
                                  >
                                    {note.mirrored && (
                                      <Eye className="h-2.5 w-2.5 shrink-0 text-cyan-200" />
                                    )}
                                    {note.viaTarget && (
                                      <Crosshair className="h-2.5 w-2.5 shrink-0 text-rose-200" />
                                    )}
                                    {note.viaBuddy && (
                                      <Handshake className="h-2.5 w-2.5 shrink-0 text-[#FCE38A]" />
                                    )}
                                    <span>
                                      +{note.sips}{' '}
                                      {note.mirrored
                                        ? `Deochi · ${note.fromName}`
                                        : note.viaTarget
                                          ? `Țintă · ${note.fromName}`
                                          : note.viaBuddy
                                            ? `Frăție · ${note.fromName}`
                                            : note.fromName}
                                    </span>
                                  </motion.span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 text-right">
                        <AnimatePresence mode="wait" initial={false}>
                          {isDistributing ? (
                            <motion.span
                              key="hidden-sips"
                              initial={{ scale: 0.85, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={{ scale: 0.45, rotate: -18, opacity: 0 }}
                              transition={{ duration: 0.18 }}
                              className="inline-flex h-6 min-w-[2rem] items-center justify-center rounded-full border border-white/15 bg-white/[0.07] px-2 text-xs font-black text-white/55"
                            >
                              ?
                            </motion.span>
                          ) : (
                            <motion.div
                              key={`revealed-sips-${revealFlipKey}`}
                              initial={{ scale: 0.42, opacity: 0, y: -4 }}
                              animate={{ scale: 1, opacity: 1, y: 0 }}
                              transition={{
                                type: 'spring',
                                stiffness: 420,
                                damping: 18,
                                delay: rowDelay + 0.04,
                              }}
                              className="text-right"
                            >
                              {p.totalDrinkThisRound > 0 ? (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-black tabular-nums ${
                                    hasSecretEffect
                                      ? 'border-rose-400/70 bg-rose-500/28 text-rose-50 shadow-[0_0_14px_rgba(244,63,94,0.35)]'
                                      : 'border-rose-400/45 bg-rose-500/20 text-rose-100'
                                  }`}
                                >
                                  <Wine className="h-2.5 w-2.5 text-rose-300" />
                                  Bea {p.totalDrinkThisRound}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/18 px-2 py-0.5 text-[11px] font-extrabold text-emerald-200 shadow-[0_0_10px_rgba(52,211,153,0.18)]">
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                  Scăpat
                                </span>
                              )}
                              <div className="mt-0.5 text-[9.5px] font-semibold leading-none text-[#E6D5A9]/55 tabular-nums">
                                {p.totalSipsTaken} {p.totalSipsTaken === 1 ? 'gură' : 'guri'}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </motion.div>

                  {/* Animated Side Box: Gold Clock (deciding) -> smooth fade to Green Check -> collapses smoothly into full row! */}
                  <AnimatePresence initial={false}>
                    {showGiverBox && (
                      <motion.div
                        key={`giver-${p.playerId}`}
                        initial={{ width: 0, marginLeft: 0, opacity: 0 }}
                        animate={{ width: 40, marginLeft: 6, opacity: 1 }}
                        exit={{ width: 0, marginLeft: 0, opacity: 0 }}
                        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                        className="shrink-0 overflow-hidden"
                      >
                        <div
                          title={giverDone ? 'A trimis gurile' : 'Împarte gurile...'}
                          className={`flex h-full w-[40px] items-center justify-center rounded-xl border transition-colors duration-500 ${
                            giverDone
                              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                              : 'border-[#F5C542]/60 bg-[#F5C542]/18 text-[#FCE38A]'
                          }`}
                        >
                          <AnimatePresence mode="wait" initial={false}>
                            {giverDone ? (
                              <motion.div
                                key="done"
                                initial={{ scale: 0.6, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.6, opacity: 0 }}
                                transition={{ duration: 0.22 }}
                                className="flex items-center justify-center"
                              >
                                <Check className="h-4 w-4" strokeWidth={2.75} />
                              </motion.div>
                            ) : (
                              <motion.div
                                key="waiting"
                                initial={{ scale: 0.85, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.85, opacity: 0 }}
                                transition={{ duration: 0.16 }}
                                className="flex items-center justify-center"
                              >
                                <Clock className="h-4 w-4 animate-pulse" />
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Host Footer: Hold "Sari peste guri" during Step A -> Normal "Continuă" during Step B */}
      <div className="mt-4">
        {isHost ? (
          isDistributing ? (
            <button
              type="button"
              onPointerDown={startHoldSkip}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              onContextMenu={(e) => e.preventDefault()}
              style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
              className="relative flex w-full select-none touch-none items-center justify-center overflow-hidden rounded-2xl border border-[#F5C542]/45 bg-black/50 py-3.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#FCE38A]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-[#C98A12] via-[#F5C542] to-[#FCE38A]"
                style={{ width: `${holdPct}%` }}
              />
              <span
                className={`relative z-10 inline-flex items-center gap-2 transition-colors ${
                  holdPct > 45 ? 'text-[#160B02]' : 'text-[#FCE38A]'
                }`}
              >
                <ArrowRight className="h-4 w-4" />
                Sari peste guri
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onNextRound}
              className="btn-gold-24k flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold uppercase tracking-widest"
            >
              {reveal.isFinalRound ? (
                <>
                  <Wine className="h-4.5 w-4.5" />
                  Final
                </>
              ) : (
                <>
                  Continuă
                  <ArrowRight className="h-4.5 w-4.5" />
                </>
              )}
            </button>
          )
        ) : (
          <p className="py-2 text-center text-xs font-semibold text-[#C8B998]/70">
            {isDistributing ? 'Se împart gurile...' : 'Gazda continuă runda următoare...'}
          </p>
        )}
      </div>
    </div>
  );
}
