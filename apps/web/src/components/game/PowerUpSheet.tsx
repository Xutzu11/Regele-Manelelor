import { AnimatePresence, motion } from 'framer-motion';
import {
  Coins,
  Crosshair,
  Eye,
  Handshake,
  Lightbulb,
  ListChecks,
  Lock,
  Megaphone,
  Scale,
  Sparkles,
  Wine,
  X,
} from 'lucide-react';
import {
  getRoundSabotageProfile,
  isSocialRoundType,
  type GameMode,
  type PowerUpType,
  type PublicPlayer,
  type RoundType,
} from '@regele/shared';
import { PlayerAvatar } from '../PlayerAvatar.js';
import { SABOTAGE_META, type SabotageType } from './gameConstants.js';

interface PowerUpSheetProps {
  open: boolean;
  tokensLeft: number;
  gameMode: GameMode;
  partyDrinking?: boolean;
  roundType: RoundType;
  targetPickerType: SabotageType | null;
  targetableRivals: PublicPlayer[];
  partyAllRivals?: PublicPlayer[];
  leaderScore: number;
  nowMs: number;
  onClose: () => void;
  onSelectTargetPicker: (type: SabotageType | null) => void;
  onUsePowerUp: (type: PowerUpType, targetPlayerId?: string) => void;
}

export function PowerUpSheet({
  open,
  tokensLeft,
  gameMode,
  partyDrinking = true,
  roundType,
  targetPickerType,
  targetableRivals,
  partyAllRivals,
  leaderScore,
  nowMs,
  onClose,
  onSelectTargetPicker,
  onUsePowerUp,
}: PowerUpSheetProps) {
  const isPartyDrink = gameMode === 'party' && partyDrinking;
  const isSocial = isSocialRoundType(roundType);
  const isPartyFreezeBlocked =
    isPartyDrink && (roundType === 'flash_options' || roundType === 'lyric_complete');
  const godfatherHint =
    roundType === 'song_rating'
      ? 'Nota ta contează ×2'
      : roundType === 'song_duel'
        ? 'Votul tău contează ×2'
        : isPartyDrink
          ? 'Dublează gurile câștigate'
          : 'Dublează punctele câștigate';
  const sabotage = getRoundSabotageProfile(roundType);
  const freezeSec = Math.round(sabotage.freezeMs / 1000);
  const hangoverSec = Math.round(sabotage.hangoverMs / 1000);
  const partySecretRivals = partyAllRivals ?? targetableRivals;
  const pickerRivals =
    targetPickerType === 'buddy' || targetPickerType === 'target'
      ? partySecretRivals
      : targetableRivals;
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 px-3 pt-3 pb-safe-3 backdrop-blur-sm"
        >
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="card-royal-glow w-full max-w-md rounded-3xl p-4"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#F5C542]" />
                <h3 className="font-royal text-sm font-extrabold tracking-wider text-gold-24k">
                  {targetPickerType
                    ? SABOTAGE_META[targetPickerType].pickerTitle
                    : `${tokensLeft} ${tokensLeft === 1 ? 'ȘMECHERIE' : 'ȘMECHERII'}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1 text-[#C8B998] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {targetPickerType ? (
              <div
                data-allow-scroll="true"
                className="max-h-[62dvh] space-y-2 overflow-y-auto overscroll-contain pr-0.5"
              >
                {pickerRivals.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#C8B998]">
                    Nu există adversari eligibili în acest moment.
                  </p>
                ) : (
                  pickerRivals.map((rival) => {
                    const meta = SABOTAGE_META[targetPickerType];
                    const rivalFrozenSec =
                      rival.frozenUntil && rival.frozenUntil > nowMs
                        ? Math.ceil((rival.frozenUntil - nowMs) / 1000)
                        : 0;
                    const rivalHungoverSec =
                      rival.hangoverUntil && rival.hangoverUntil > nowMs
                        ? Math.ceil((rival.hangoverUntil - nowMs) / 1000)
                        : 0;
                    return (
                      <button
                        key={rival.id}
                        type="button"
                        onClick={() => {
                          onUsePowerUp(targetPickerType, rival.id);
                          onClose();
                          onSelectTargetPicker(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition-all active:scale-98 ${meta.accentBorder} ${meta.accentBg}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <PlayerAvatar
                            avatar={rival.avatar}
                            size={36}
                            crown={leaderScore > 0 && rival.score === leaderScore}
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-[#FBF7EE]">{rival.name}</span>
                              {leaderScore > 0 && rival.score === leaderScore && (
                                <span className="inline-flex items-center rounded-full bg-[#F5C542]/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#FCE38A]">
                                  #1
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-[#D8C9A4]/80">
                              <span>
                                {isPartyDrink
                                  ? `${rival.partySipsTaken ?? 0} guri`
                                  : `${rival.score.toLocaleString('ro-RO')} pct`}
                              </span>
                              {rivalFrozenSec > 0 && (
                                <span className="font-bold text-slate-300">
                                  · Sechestru {rivalFrozenSec}s
                                </span>
                              )}
                              {rivalHungoverSec > 0 && (
                                <span className="font-bold text-purple-300">
                                  · Mahmur {rivalHungoverSec}s
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-extrabold ${meta.accentPill}`}
                        >
                          {meta.ctaLabel}
                        </span>
                      </button>
                    );
                  })
                )}
                <button
                  type="button"
                  onClick={() => onSelectTargetPicker(null)}
                  className="mt-1 w-full rounded-xl border border-white/10 py-2 text-xs font-bold text-[#C8B998]"
                >
                  ← Înapoi
                </button>
              </div>
            ) : isPartyDrink ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onUsePowerUp('mirror');
                    onClose();
                  }}
                  className="flex flex-col items-start rounded-2xl border border-cyan-400/40 bg-cyan-950/35 p-3.5 text-left transition-all hover:border-cyan-300 active:scale-95"
                >
                  <Eye className="mb-1.5 h-5 w-5 text-cyan-300" />
                  <span className="text-sm font-extrabold text-[#FBF7EE]">Deochi</span>
                  <span className="mt-0.5 text-[11px] text-[#C8B998]">
                    Întoarce gurile primite
                  </span>
                </button>

                <button
                  type="button"
                  disabled={partySecretRivals.length === 0}
                  onClick={() => onSelectTargetPicker('buddy')}
                  className="flex flex-col items-start rounded-2xl border border-amber-400/40 bg-amber-950/35 p-3.5 text-left transition-all hover:border-amber-300 disabled:opacity-40 active:scale-95"
                >
                  <Handshake className="mb-1.5 h-5 w-5 text-amber-300" />
                  <span className="text-sm font-extrabold text-[#FBF7EE]">Frăție</span>
                  <span className="mt-0.5 text-[11px] text-[#C8B998]">
                    Când bei tu, bea și el
                  </span>
                </button>

                <button
                  type="button"
                  disabled={partySecretRivals.length === 0}
                  onClick={() => onSelectTargetPicker('target')}
                  className="flex flex-col items-start rounded-2xl border border-rose-400/40 bg-rose-950/35 p-3.5 text-left transition-all hover:border-rose-300 disabled:opacity-40 active:scale-95"
                >
                  <Crosshair className="mb-1.5 h-5 w-5 text-rose-300" />
                  <span className="text-sm font-extrabold text-[#FBF7EE]">Țintă Vie</span>
                  <span className="mt-0.5 text-[11px] text-[#C8B998]">
                    Dublează gurile unui rival
                  </span>
                </button>

                {isSocial ? (
                  <button
                    type="button"
                    onClick={() => {
                      onUsePowerUp('godfather_vote');
                      onClose();
                    }}
                    className="flex flex-col items-start rounded-2xl border border-[#F5C542]/45 bg-[#F5C542]/14 p-3.5 text-left transition-all hover:border-[#F5C542] active:scale-95"
                  >
                    <Scale className="mb-1.5 h-5 w-5 text-[#FCE38A]" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Vot de Naș</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">{godfatherHint}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isPartyFreezeBlocked || targetableRivals.length === 0}
                    onClick={() => onSelectTargetPicker('freeze')}
                    className="flex flex-col items-start rounded-2xl border border-slate-400/40 bg-slate-900/55 p-3.5 text-left transition-all hover:border-slate-300 disabled:opacity-40 active:scale-95"
                  >
                    <Lock className="mb-1.5 h-5 w-5 text-slate-200" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Sechestru</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      {isPartyFreezeBlocked
                        ? 'Indisponibil în această rundă'
                        : `Blochează un rival ${freezeSec}s`}
                    </span>
                  </button>
                )}
              </div>
            ) : gameMode === 'chaotic' || gameMode === 'party' ? (
              <div className="grid grid-cols-2 gap-2.5">
                {gameMode === 'party' && isSocial ? (
                  <button
                    type="button"
                    onClick={() => {
                      onUsePowerUp('godfather_vote');
                      onClose();
                    }}
                    className="flex flex-col items-start rounded-2xl border border-[#F5C542]/45 bg-[#F5C542]/14 p-3.5 text-left transition-all hover:border-[#F5C542] active:scale-95"
                  >
                    <Scale className="mb-1.5 h-5 w-5 text-[#FCE38A]" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Vot de Naș</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">{godfatherHint}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSocial || targetableRivals.length === 0}
                    onClick={() => onSelectTargetPicker('freeze')}
                    className="flex flex-col items-start rounded-2xl border border-slate-400/40 bg-slate-900/55 p-3.5 text-left transition-all hover:border-slate-300 disabled:opacity-40 active:scale-95"
                  >
                    <Lock className="mb-1.5 h-5 w-5 text-slate-200" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Sechestru</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      {isSocial
                        ? 'Indisponibil în această rundă'
                        : `Blochează un rival ${freezeSec}s`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={targetableRivals.length === 0}
                  onClick={() => onSelectTargetPicker('hangover')}
                  className="flex flex-col items-start rounded-2xl border border-purple-400/35 bg-purple-950/35 p-3.5 text-left transition-all hover:border-purple-300 disabled:opacity-40 active:scale-95"
                >
                  <Wine className="mb-1.5 h-5 w-5 text-purple-300" />
                  <span className="text-sm font-extrabold text-[#FBF7EE]">Mahmureală</span>
                  <span className="mt-0.5 text-[11px] text-[#C8B998]">
                    Încețoșează ecranul {hangoverSec}s
                  </span>
                </button>

                <button
                  type="button"
                  disabled={targetableRivals.length === 0}
                  onClick={() => onSelectTargetPicker('tax')}
                  className="flex flex-col items-start rounded-2xl border border-[#F5C542]/40 bg-[#F5C542]/12 p-3.5 text-left transition-all hover:border-[#F5C542] disabled:opacity-40 active:scale-95"
                >
                  <Coins className="mb-1.5 h-5 w-5 text-[#F5C542]" />
                  <span className="text-sm font-extrabold text-[#FBF7EE]">Taxă de Rege</span>
                  <span className="mt-0.5 text-[11px] text-[#C8B998]">
                    Iei punctele rivalului
                  </span>
                </button>

                <button
                  type="button"
                  disabled={targetableRivals.length === 0}
                  onClick={() => onSelectTargetPicker('spam')}
                  className="flex flex-col items-start rounded-2xl border border-rose-400/40 bg-rose-950/35 p-3.5 text-left transition-all hover:border-rose-300 disabled:opacity-40 active:scale-95"
                >
                  <Megaphone className="mb-1.5 h-5 w-5 text-rose-300" />
                  <span className="text-sm font-extrabold text-[#FBF7EE]">Fără Număr!</span>
                  <span className="mt-0.5 text-[11px] text-[#C8B998]">
                    Dedicații spam pe ecran
                  </span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onUsePowerUp('options');
                    onClose();
                  }}
                  className="flex flex-col items-start rounded-2xl border border-fuchsia-400/35 bg-fuchsia-950/35 p-3.5 text-left transition-all hover:border-fuchsia-300 active:scale-95"
                >
                  <ListChecks className="mb-1.5 h-5 w-5 text-fuchsia-300" />
                  <span className="text-sm font-extrabold text-[#FBF7EE]">Patru Ași</span>
                  <span className="mt-0.5 text-[11px] text-[#C8B998]">Alegi din 4 titluri</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onUsePowerUp('hint');
                    onClose();
                  }}
                  className="flex flex-col items-start rounded-2xl border border-amber-400/35 bg-amber-950/35 p-3.5 text-left transition-all hover:border-amber-300 active:scale-95"
                >
                  <Lightbulb className="mb-1.5 h-5 w-5 text-amber-300" />
                  <span className="text-sm font-extrabold text-[#FBF7EE]">La Ureche</span>
                  <span className="mt-0.5 text-[11px] text-[#C8B998]">
                    Șoptește litere din titlu
                  </span>
                </button>

                <button
                  type="button"
                  disabled={targetableRivals.length === 0}
                  onClick={() => onSelectTargetPicker('freeze')}
                  className="flex flex-col items-start rounded-2xl border border-slate-400/40 bg-slate-900/55 p-3.5 text-left transition-all hover:border-slate-300 disabled:opacity-40 active:scale-95"
                >
                  <Lock className="mb-1.5 h-5 w-5 text-slate-200" />
                  <span className="text-sm font-extrabold text-[#FBF7EE]">Sechestru</span>
                  <span className="mt-0.5 text-[11px] text-[#C8B998]">
                    Blochează un rival 10s
                  </span>
                </button>

                <button
                  type="button"
                  disabled={targetableRivals.length === 0}
                  onClick={() => onSelectTargetPicker('tax')}
                  className="flex flex-col items-start rounded-2xl border border-[#F5C542]/40 bg-[#F5C542]/12 p-3.5 text-left transition-all hover:border-[#F5C542] disabled:opacity-40 active:scale-95"
                >
                  <Coins className="mb-1.5 h-5 w-5 text-[#F5C542]" />
                  <span className="text-sm font-extrabold text-[#FBF7EE]">Taxă de Rege</span>
                  <span className="mt-0.5 text-[11px] text-[#C8B998]">
                    Iei punctele rivalului
                  </span>
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
