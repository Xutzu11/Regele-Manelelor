import type {
  PartyCupState,
  PartyOutcomeKind,
  PartyPodiumPlayer,
  PartyPodiumSummary,
  PartyRevealPhase,
  PartyRevealState,
  PartyRoundPlayerSips,
  PodiumAward,
  PowerUpType,
  RoundType,
} from '@regele/shared';
import type { InternalPlayer } from './roomTypes.js';

export const PARTY_DRINK_POWERUPS: ReadonlySet<PowerUpType> = new Set([
  'mirror',
  'buddy',
  'target',
  'freeze',
  'godfather_vote',
]);

export interface PartyPlayerStats {
  selfSips: number;
  giftedSips: number;
  rouletteSips: number;
  mistakeRounds: number;
  sipsGiven: number;
  cupPours: number;
  passCount: number;
  givenByTarget: Map<string, number>;
}

export interface PendingSipGift {
  giverId: string;
  targetId: string;
  sips: number;
}

export interface PartyRoundTracker {
  phase: PartyRevealPhase;
  isGoldenRound: boolean;
  mirrorActive: Set<string>;
  buddyLinks: Map<string, string>; // casterId -> buddyId
  targetMarks: Map<string, string[]>; // targetId -> casterNames (N casters -> total x(N+1) sips!)
  pendingGifts: PendingSipGift[];
  entries: Map<string, PartyRoundPlayerSips>;
  pouredByName: string | null;
}

export interface PartySessionState {
  cupPours: number;
  targetPours: number;
  lastPourByName: string | null;
  stats: Map<string, PartyPlayerStats>;
  round: PartyRoundTracker | null;
}

function emptyStats(): PartyPlayerStats {
  return {
    selfSips: 0,
    giftedSips: 0,
    rouletteSips: 0,
    mistakeRounds: 0,
    sipsGiven: 0,
    cupPours: 0,
    passCount: 0,
    givenByTarget: new Map(),
  };
}

export function formatSipLabel(n: number): string {
  return n === 1 ? '1 gură' : `${n} guri`;
}

export function createPartySession(
  players: Iterable<InternalPlayer>,
  roundsCount: number
): PartySessionState {
  const stats = new Map<string, PartyPlayerStats>();
  for (const p of players) {
    stats.set(p.id, emptyStats());
  }
  return {
    cupPours: 0,
    targetPours: Math.max(4, Math.min(10, Math.round(roundsCount * 0.85))),
    lastPourByName: null,
    stats,
    round: null,
  };
}

export function ensurePartyPlayerStats(
  session: PartySessionState,
  playerId: string
): PartyPlayerStats {
  let s = session.stats.get(playerId);
  if (!s) {
    s = emptyStats();
    session.stats.set(playerId, s);
  }
  return s;
}

export function getPartyCupState(session: PartySessionState): PartyCupState {
  const fillPct = Math.min(
    100,
    Math.round((session.cupPours / Math.max(1, session.targetPours)) * 100)
  );
  return {
    pours: session.cupPours,
    targetPours: session.targetPours,
    fillPct,
    lastPourByName: session.lastPourByName,
  };
}

export function getPartyPlayerTotals(
  session: PartySessionState,
  playerId: string
): { partySipsTaken: number; partySipsGiven: number; partyCupPours: number } {
  const s = session.stats.get(playerId);
  if (!s) return { partySipsTaken: 0, partySipsGiven: 0, partyCupPours: 0 };
  return {
    partySipsTaken: s.selfSips + s.giftedSips,
    partySipsGiven: s.sipsGiven,
    partyCupPours: s.cupPours,
  };
}

export function startPartyRoundTracker(session: PartySessionState): PartyRoundTracker {
  const tracker: PartyRoundTracker = {
    phase: 'distributing',
    isGoldenRound: false,
    mirrorActive: new Set(),
    buddyLinks: new Map(),
    targetMarks: new Map(),
    pendingGifts: [],
    entries: new Map(),
    pouredByName: null,
  };
  session.round = tracker;
  return tracker;
}

function buildRevealSnapshot(session: PartySessionState): PartyRevealState {
  const round = session.round!;
  const players = Array.from(round.entries.values()).sort((a, b) => {
    if (a.pouredCup !== b.pouredCup) return a.pouredCup ? -1 : 1;
    if (a.sipsToGiveTotal !== b.sipsToGiveTotal) return b.sipsToGiveTotal - a.sipsToGiveTotal;
    if (a.totalDrinkThisRound !== b.totalDrinkThisRound) {
      return b.totalDrinkThisRound - a.totalDrinkThisRound;
    }
    return a.playerName.localeCompare(b.playerName, 'ro');
  });

  return {
    phase: round.phase,
    cup: getPartyCupState(session),
    pouredByName: round.pouredByName,
    players,
    allDistributed: round.phase === 'revealed',
    isGoldenRound: round.isGoldenRound || undefined,
  };
}

function addEntrySelfSips(
  session: PartySessionState,
  entry: PartyRoundPlayerSips,
  sips: number
) {
  if (sips <= 0) return;
  const st = ensurePartyPlayerStats(session, entry.playerId);
  entry.selfSips += sips;
  entry.totalDrinkThisRound = entry.selfSips + entry.giftedSips;
  st.selfSips += sips;
  entry.totalSipsTaken = st.selfSips + st.giftedSips;
}

function addEntryGiftedSips(
  session: PartySessionState,
  entry: PartyRoundPlayerSips,
  sips: number,
  fromName: string,
  flags?: { mirrored?: boolean; viaBuddy?: boolean; viaTarget?: boolean }
) {
  if (sips <= 0) return;
  const st = ensurePartyPlayerStats(session, entry.playerId);
  entry.giftedSips += sips;
  entry.totalDrinkThisRound = entry.selfSips + entry.giftedSips;
  const isMirrored = Boolean(flags?.mirrored);
  const isViaBuddy = Boolean(flags?.viaBuddy);
  const isViaTarget = Boolean(flags?.viaTarget);
  const existing = entry.receivedFrom.find(
    (n) =>
      n.fromName === fromName &&
      Boolean(n.mirrored) === isMirrored &&
      Boolean(n.viaBuddy) === isViaBuddy &&
      Boolean(n.viaTarget) === isViaTarget
  );
  if (existing) {
    existing.sips += sips;
  } else {
    entry.receivedFrom.push({
      fromName,
      sips,
      mirrored: isMirrored || undefined,
      viaBuddy: isViaBuddy || undefined,
      viaTarget: isViaTarget || undefined,
    });
  }
  st.giftedSips += sips;
  entry.totalSipsTaken = st.selfSips + st.giftedSips;
}

/**
 * Step B — Simultaneous settlement of all buffered gifts + secret Deochi, Țintă Vie, and Frăție!
 */
export function finalizePartyRoundReveal(session: PartySessionState): PartyRevealState {
  const round = session.round!;
  if (round.phase === 'revealed') {
    return buildRevealSnapshot(session);
  }

  // Clear any remaining undistributed sips (e.g. if Host held "Sari peste guri")
  for (const entry of round.entries.values()) {
    entry.sipsRemainingToGive = 0;
  }

  // 1. Apply all buffered gifts (Deochi bounces incoming gifts right back to the giver!)
  for (const gift of round.pendingGifts) {
    const giverEntry = round.entries.get(gift.giverId);
    const targetEntry = round.entries.get(gift.targetId);
    if (!giverEntry || !targetEntry) continue;

    if (round.mirrorActive.has(gift.targetId)) {
      addEntryGiftedSips(session, giverEntry, gift.sips, targetEntry.playerName, {
        mirrored: true,
      });
    } else {
      addEntryGiftedSips(session, targetEntry, gift.sips, giverEntry.playerName);
      const giverStats = ensurePartyPlayerStats(session, gift.giverId);
      giverStats.sipsGiven += gift.sips;
      giverEntry.totalSipsGiven = giverStats.sipsGiven;
      giverStats.givenByTarget.set(
        gift.targetId,
        (giverStats.givenByTarget.get(gift.targetId) ?? 0) + gift.sips
      );
    }
  }
  round.pendingGifts = [];

  // 2. Apply Țintă Vie: N casters marking the same rival yield exact x(N+1) sips (snapshot baseTotal once)!
  for (const [targetId, casterNames] of round.targetMarks.entries()) {
    const targetEntry = round.entries.get(targetId);
    if (!targetEntry || casterNames.length === 0) continue;
    const baseTotal = targetEntry.selfSips + targetEntry.giftedSips;
    if (baseTotal > 0) {
      for (const casterName of casterNames) {
        addEntryGiftedSips(session, targetEntry, baseTotal, casterName, { viaTarget: true });
      }
    }
  }

  // 3. Apply Frăție: snapshot totals first (prevents A<->B cycle loops), then buddy shares all caster sips!
  const preBuddyTotals = new Map<string, number>();
  for (const entry of round.entries.values()) {
    preBuddyTotals.set(entry.playerId, entry.selfSips + entry.giftedSips);
  }
  for (const [casterId, buddyId] of round.buddyLinks.entries()) {
    const casterEntry = round.entries.get(casterId);
    const buddyEntry = round.entries.get(buddyId);
    const casterDrink = preBuddyTotals.get(casterId) ?? 0;
    if (casterEntry && buddyEntry && casterId !== buddyId && casterDrink > 0) {
      addEntryGiftedSips(session, buddyEntry, casterDrink, casterEntry.playerName, {
        viaBuddy: true,
      });
    }
  }

  round.phase = 'revealed';
  return buildRevealSnapshot(session);
}

/**
 * Step A — Computes exact round outcomes per roundType.
 * If anyone earned sips to distribute, enters secret 'distributing' phase;
 * otherwise settles secret abilities immediately into 'revealed'.
 */
export function resolvePartyRound(
  session: PartySessionState,
  params: {
    roundType: RoundType;
    players: InternalPlayer[];
    actualYear: number | null;
    isGoldenRound?: boolean;
    lyricAiScores?: Map<string, number>;
    rouletteOutcome?: { giverId: string; drinkerId: string; giveSips: number; drinkSips: number };
    bluffOutcome?: { realOptionId: string; fooledByAuthor: Map<string, number> };
  }
): PartyRevealState {
  const {
    roundType,
    players,
    actualYear,
    isGoldenRound = false,
    lyricAiScores,
    rouletteOutcome,
    bluffOutcome,
  } = params;
  const round = session.round ?? startPartyRoundTracker(session);
  round.phase = 'distributing';
  round.isGoldenRound = isGoldenRound;
  round.pendingGifts = [];
  round.entries.clear();
  round.pouredByName = null;

  const sipMult = isGoldenRound ? 2 : 1;
  const canDistributeToOthers = players.filter((p) => p.isConnected).length >= 2;

  for (const p of players) {
    const st = ensurePartyPlayerStats(session, p.id);
    round.entries.set(p.id, {
      playerId: p.id,
      playerName: p.name,
      avatar: p.avatar,
      selfSips: 0,
      giftedSips: 0,
      totalDrinkThisRound: 0,
      sipsToGiveTotal: 0,
      sipsRemainingToGive: 0,
      pouredCup: false,
      reason: '',
      receivedFrom: [],
      totalSipsTaken: st.selfSips + st.giftedSips,
      totalSipsGiven: st.sipsGiven,
      godfatherVote: p.godfatherVoteActive || undefined,
    });
  }

  const recordCupPour = (winner: InternalPlayer) => {
    const entry = round.entries.get(winner.id);
    if (!entry) return;
    const st = ensurePartyPlayerStats(session, winner.id);
    entry.pouredCup = true;
    st.cupPours += 1;
    session.cupPours += 1;
    session.lastPourByName = winner.name;
    round.pouredByName = winner.name;
  };

  const awardSipsToGive = (
    player: InternalPlayer,
    sips: number,
    outcome: PartyOutcomeKind,
    reason = ''
  ) => {
    const entry = round.entries.get(player.id);
    if (!entry) return;
    const total = canDistributeToOthers ? sips * sipMult : 0;
    entry.sipsToGiveTotal = total;
    entry.sipsRemainingToGive = total;
    entry.outcome = outcome;
    entry.reason = reason;
  };

  const applySelfSips = (
    player: InternalPlayer,
    sips: number,
    outcome: PartyOutcomeKind,
    reason = '',
    opts?: { isRoulette?: boolean }
  ) => {
    const entry = round.entries.get(player.id);
    if (!entry) return;
    const finalSips = sips * sipMult;
    addEntrySelfSips(session, entry, finalSips);
    const st = ensurePartyPlayerStats(session, player.id);
    if (opts?.isRoulette) {
      st.rouletteSips += finalSips;
    } else if (finalSips > 0) {
      st.mistakeRounds += 1;
    }
    entry.outcome = outcome;
    entry.reason = reason;
  };

  const setNeutralOutcome = (
    player: InternalPlayer,
    outcome: PartyOutcomeKind,
    reason = ''
  ) => {
    const entry = round.entries.get(player.id);
    if (!entry) return;
    entry.outcome = outcome;
    entry.reason = reason;
  };

  if (roundType === 'bluff_lyric' || roundType === 'bluff_title') {
    if (!bluffOutcome) {
      // 0 players wrote a bluff before timer expired -> everyone drinks 1 sip cleanly
      for (const p of players) {
        applySelfSips(p, 1, 'timeout');
      }
    } else {
      const correctVoters = players
        .filter((p) => p.chosenOption === bluffOutcome.realOptionId)
        .sort((a, b) => (a.lastRoundTimeMs ?? 999_999) - (b.lastRoundTimeMs ?? 999_999));
      const fastestCorrectId = correctVoters[0]?.id ?? null;

      for (const p of players) {
        const isCorrect = p.chosenOption === bluffOutcome.realOptionId;
        const fooled = bluffOutcome.fooledByAuthor.get(p.id) ?? 0;

        let sipsToGive = 0;
        let voteOutcome: PartyOutcomeKind = p.chosenOption ? 'wrong' : 'timeout';

        if (isCorrect) {
          if (p.id === fastestCorrectId) {
            recordCupPour(p);
            sipsToGive += 2;
            voteOutcome = 'fastest';
          } else {
            sipsToGive += 1;
            voteOutcome = 'correct';
          }
        } else {
          applySelfSips(p, 1, voteOutcome);
        }

        if (fooled > 0) {
          sipsToGive += fooled;
        }

        // Vot de Naș doubles earned sips to give on Bluff!
        if (p.godfatherVoteActive && sipsToGive > 0) {
          sipsToGive *= 2;
        }

        if (sipsToGive > 0) {
          awardSipsToGive(p, sipsToGive, voteOutcome);
        }
      }
    }
  } else if (roundType === 'party_roulette' && rouletteOutcome) {
    const giver = players.find((p) => p.id === rouletteOutcome.giverId);
    const drinker = players.find((p) => p.id === rouletteOutcome.drinkerId);
    const samePerson = Boolean(giver && drinker && giver.id === drinker.id);
    if (giver && rouletteOutcome.giveSips > 0) {
      awardSipsToGive(giver, rouletteOutcome.giveSips, samePerson ? 'neutral' : 'fastest');
    }
    if (drinker && rouletteOutcome.drinkSips > 0) {
      applySelfSips(drinker, rouletteOutcome.drinkSips, samePerson ? 'neutral' : 'wrong', '', {
        isRoulette: true,
      });
    }
  } else if (roundType === 'artist_unique_song') {
    const groups = new Map<string, InternalPlayer[]>();
    for (const p of players) {
      if (!p.submittedUniqueSong) continue;
      const key = p.submittedUniqueSong.canonicalKey;
      const list = groups.get(key) ?? [];
      list.push(p);
      groups.set(key, list);
    }

    const uniqueWinners: InternalPlayer[] = [];
    for (const group of groups.values()) {
      if (group.length === 1) {
        uniqueWinners.push(group[0]);
      } else {
        // Duplicate collision: every player who picked the same song drinks K sips (K = group size)!
        const k = group.length;
        for (const p of group) {
          applySelfSips(p, k, 'wrong');
        }
      }
    }

    uniqueWinners.sort(
      (a, b) => (a.lastRoundTimeMs ?? 999_999) - (b.lastRoundTimeMs ?? 999_999)
    );
    uniqueWinners.forEach((p, idx) => {
      const mult = p.godfatherVoteActive ? 2 : 1;
      if (idx === 0) {
        recordCupPour(p);
        awardSipsToGive(p, 2 * mult, 'fastest');
      } else {
        awardSipsToGive(p, 1 * mult, 'correct');
      }
    });

    for (const p of players) {
      if (!p.submittedUniqueSong) {
        if (p.gaveUpCurrent) {
          ensurePartyPlayerStats(session, p.id).passCount += 1;
        }
        applySelfSips(p, 3, p.gaveUpCurrent ? 'pass' : 'timeout');
      }
    }
  } else if (roundType === 'song_duel') {
    const votesA = players
      .filter((p) => p.chosenOption === 'A')
      .sort((a, b) => (a.lastRoundTimeMs ?? 999_999) - (b.lastRoundTimeMs ?? 999_999));
    const votesB = players
      .filter((p) => p.chosenOption === 'B')
      .sort((a, b) => (a.lastRoundTimeMs ?? 999_999) - (b.lastRoundTimeMs ?? 999_999));
    const weightA = votesA.reduce((sum, p) => sum + (p.godfatherVoteActive ? 2 : 1), 0);
    const weightB = votesB.reduce((sum, p) => sum + (p.godfatherVoteActive ? 2 : 1), 0);

    if (weightA === weightB) {
      // Exact tie -> whole table drinks 1 sip, nobody pours
      for (const p of players) {
        const picked = p.chosenOption === 'A' || p.chosenOption === 'B' ? p.chosenOption : '';
        applySelfSips(p, 1, picked ? 'wrong' : 'timeout', picked);
      }
    } else {
      const winnerSide = weightA > weightB ? 'A' : 'B';
      const majority = winnerSide === 'A' ? votesA : votesB;
      const minority = winnerSide === 'A' ? votesB : votesA;

      majority.forEach((p, idx) => {
        if (idx === 0) {
          recordCupPour(p);
          awardSipsToGive(p, 2, 'fastest', winnerSide);
        } else {
          awardSipsToGive(p, 1, 'correct', winnerSide);
        }
      });

      const minoritySide = winnerSide === 'A' ? 'B' : 'A';
      for (const p of minority) {
        applySelfSips(p, 1, 'wrong', minoritySide);
      }

      for (const p of players) {
        if (p.chosenOption !== 'A' && p.chosenOption !== 'B') {
          applySelfSips(p, 2, 'timeout');
        }
      }
    }
  } else if (roundType === 'song_rating') {
    const submitted = players
      .filter((p) => p.submittedRating !== null)
      .map((p) => ({
        player: p,
        rating: p.submittedRating!,
        weight: p.godfatherVoteActive ? 2 : 1,
        timeMs: p.lastRoundTimeMs ?? 999_999,
      }));

    if (submitted.length > 0) {
      const totalWeight = submitted.reduce((sum, item) => sum + item.weight, 0);
      const avgExact =
        submitted.reduce((sum, item) => sum + item.rating * item.weight, 0) /
        Math.max(1, totalWeight);
      const ranked = submitted
        .map((item) => ({ ...item, diff: Math.abs(item.rating - avgExact) }))
        .sort((a, b) => a.diff - b.diff || a.timeMs - b.timeMs);

      const minDiff = ranked[0].diff;
      const maxDiff = ranked[ranked.length - 1].diff;

      // Closest to table average pours into King's Cup & gives 2 sips
      recordCupPour(ranked[0].player);
      awardSipsToGive(ranked[0].player, 2, 'fastest', `${ranked[0].rating}/10`);

      for (let i = 1; i < ranked.length; i++) {
        const item = ranked[i];
        const label = `${item.rating}/10`;
        if (item.diff <= minDiff + 0.001) {
          awardSipsToGive(item.player, 1, 'correct', label);
        } else if (maxDiff - minDiff > 0.5 && Math.abs(item.diff - maxDiff) <= 0.001) {
          applySelfSips(item.player, 2, 'wrong', label);
        } else {
          setNeutralOutcome(item.player, 'neutral', label);
        }
      }
    }

    for (const p of players) {
      if (p.submittedRating === null) {
        applySelfSips(p, 2, 'timeout');
      }
    }
  } else if (roundType === 'year_slider' && actualYear !== null) {
    const submitted = players
      .filter((p) => p.submittedYear !== null)
      .map((p) => ({
        player: p,
        diff: Math.abs(p.submittedYear! - actualYear),
        timeMs: p.lastRoundTimeMs ?? 999_999,
      }))
      .sort((a, b) => a.diff - b.diff || a.timeMs - b.timeMs);

    if (submitted.length > 0) {
      const minDiff = submitted[0].diff;
      const maxDiff = submitted[submitted.length - 1].diff;
      const winner = submitted[0];
      recordCupPour(winner.player);
      awardSipsToGive(
        winner.player,
        minDiff === 0 ? 3 : 2,
        'fastest',
        String(winner.player.submittedYear)
      );

      for (let i = 1; i < submitted.length; i++) {
        const item = submitted[i];
        const yearStr = String(item.player.submittedYear);
        if (item.diff === minDiff) {
          awardSipsToGive(item.player, 2, 'correct', yearStr);
        } else if (item.diff <= 1) {
          awardSipsToGive(item.player, 1, 'correct', yearStr);
        } else if (item.diff === maxDiff && maxDiff > minDiff) {
          applySelfSips(item.player, maxDiff >= 6 ? 3 : 2, 'wrong', yearStr);
        } else if (item.diff <= 3) {
          setNeutralOutcome(item.player, 'neutral', yearStr);
        } else if (item.diff <= 5) {
          applySelfSips(item.player, 1, 'wrong', yearStr);
        } else {
          applySelfSips(item.player, 2, 'wrong', yearStr);
        }
      }
    }

    for (const p of players) {
      if (p.submittedYear === null) {
        applySelfSips(p, 2, 'timeout');
      }
    }
  } else if (roundType === 'lyric_complete') {
    const scored = players.map((p) => ({
      player: p,
      aiScore: lyricAiScores?.get(p.id) ?? 0,
      timeMs: p.lastRoundTimeMs ?? 999_999,
    }));
    const bestScore = scored.reduce((m, x) => Math.max(m, x.aiScore), 0);

    if (bestScore < 30) {
      for (const { player, aiScore } of scored) {
        applySelfSips(
          player,
          1,
          player.gaveUpCurrent ? 'pass' : 'wrong',
          player.gaveUpCurrent ? '' : `${aiScore}%`
        );
      }
    } else {
      const ranked = [...scored].sort((a, b) => b.aiScore - a.aiScore || a.timeMs - b.timeMs);
      const top = ranked[0];
      if (top.aiScore >= 40) {
        recordCupPour(top.player);
        awardSipsToGive(top.player, 3, 'fastest', `${top.aiScore}%`);
      }

      if (ranked.length >= 4 && ranked[1].aiScore >= 50) {
        awardSipsToGive(ranked[1].player, 1, 'correct', `${ranked[1].aiScore}%`);
      }

      const activeNonPass = ranked.filter((r) => !r.player.gaveUpCurrent);
      const worstScore =
        activeNonPass.length >= 2 ? activeNonPass[activeNonPass.length - 1].aiScore : -1;

      for (const r of ranked) {
        const entry = round.entries.get(r.player.id)!;
        if (entry.sipsToGiveTotal > 0 || entry.pouredCup) continue;
        if (r.player.gaveUpCurrent) {
          ensurePartyPlayerStats(session, r.player.id).passCount += 1;
          applySelfSips(r.player, 1, 'pass');
        } else if (r.aiScore === 0) {
          applySelfSips(r.player, 2, 'wrong', '0%');
        } else if (
          r.aiScore < 25 ||
          (worstScore >= 0 && r.aiScore === worstScore && r.aiScore < 65)
        ) {
          applySelfSips(r.player, 1, 'wrong', `${r.aiScore}%`);
        } else {
          setNeutralOutcome(r.player, 'neutral', `${r.aiScore}%`);
        }
      }
    }
  } else {
    // song_classic, artist_classic, song_options, artist_options, true_false, flash_options
    const isTypingRound = roundType === 'song_classic' || roundType === 'artist_classic';
    const isTrueFalse = roundType === 'true_false';
    const wrongSips = isTypingRound ? 1 : 2;
    const passSips = isTrueFalse ? 0 : 1;

    const winners = players
      .filter((p) => p.hasGuessedCurrent)
      .sort((a, b) => (a.lastRoundTimeMs ?? 999_999) - (b.lastRoundTimeMs ?? 999_999));

    winners.forEach((w, idx) => {
      if (idx === 0) {
        recordCupPour(w);
        awardSipsToGive(w, 2, 'fastest');
      } else {
        awardSipsToGive(w, 1, 'correct');
      }
    });

    for (const p of players) {
      if (p.hasGuessedCurrent) continue;
      if (p.gaveUpCurrent) {
        ensurePartyPlayerStats(session, p.id).passCount += 1;
        if (passSips > 0) {
          applySelfSips(p, passSips, 'pass');
        } else {
          setNeutralOutcome(p, 'pass');
        }
      } else {
        applySelfSips(p, wrongSips, p.chosenOption ? 'wrong' : 'timeout');
      }
    }
  }

  // If nobody has sips to distribute, reveal everything immediately (skip Step A!)
  const hasPendingGivers = Array.from(round.entries.values()).some(
    (e) => e.sipsRemainingToGive > 0
  );
  if (!hasPendingGivers) {
    return finalizePartyRoundReveal(session);
  }

  return buildRevealSnapshot(session);
}

/**
 * Secretly buffers a winner's sip allocations during Step A ('distributing').
 * As soon as ALL winners finish submitting, auto-settles into Step B ('revealed') simultaneously!
 */
export function distributePartySips(
  session: PartySessionState,
  giverId: string,
  allocations: Array<{ targetPlayerId: string; sips: number }>
): { ok: true; reveal: PartyRevealState } | { ok: false; error: string } {
  const round = session.round;
  if (!round || round.phase !== 'distributing') {
    return { ok: false, error: 'Gurile au fost deja dezvăluite.' };
  }

  const giverEntry = round.entries.get(giverId);
  if (!giverEntry || giverEntry.sipsRemainingToGive <= 0) {
    return { ok: false, error: 'Nu mai ai guri de împărțit în runda asta.' };
  }

  const merged = new Map<string, number>();
  let totalRequested = 0;
  for (const a of allocations) {
    if (a.targetPlayerId === giverId) {
      return { ok: false, error: 'Nu îți poți da guri singur!' };
    }
    if (!round.entries.has(a.targetPlayerId)) {
      return { ok: false, error: 'Jucător țintă invalid.' };
    }
    const prev = merged.get(a.targetPlayerId) ?? 0;
    merged.set(a.targetPlayerId, prev + a.sips);
    totalRequested += a.sips;
  }

  if (totalRequested <= 0 || totalRequested > giverEntry.sipsRemainingToGive) {
    return {
      ok: false,
      error: `Poți distribui maxim ${formatSipLabel(giverEntry.sipsRemainingToGive)}.`,
    };
  }

  for (const [targetId, sips] of merged.entries()) {
    round.pendingGifts.push({ giverId, targetId, sips });
  }
  giverEntry.sipsRemainingToGive = Math.max(0, giverEntry.sipsRemainingToGive - totalRequested);

  const anyStillPending = Array.from(round.entries.values()).some(
    (e) => e.sipsRemainingToGive > 0
  );
  if (!anyStillPending) {
    return { ok: true, reveal: finalizePartyRoundReveal(session) };
  }

  return { ok: true, reveal: buildRevealSnapshot(session) };
}

export function buildPartyPodiumSummary(
  session: PartySessionState,
  players: InternalPlayer[]
): PartyPodiumSummary {
  const scored = players
    .map((p) => {
      const st = ensurePartyPlayerStats(session, p.id);
      const sipsTaken = st.selfSips + st.giftedSips;
      // Fair skill-first balance: -2 per lost round (excluding Roulette RNG!), mild -0.25 per gifted/roulette sip
      const balance =
        st.cupPours * 2.5 +
        st.sipsGiven * 1.0 -
        st.mistakeRounds * 2.0 -
        (st.giftedSips + st.rouletteSips) * 0.25 -
        st.passCount * 0.5;
      return { p, st, sipsTaken, balance };
    })
    .sort((a, b) => {
      if (b.balance !== a.balance) return b.balance - a.balance;
      if (a.sipsTaken !== b.sipsTaken) return a.sipsTaken - b.sipsTaken;
      if (b.st.sipsGiven !== a.st.sipsGiven) return b.st.sipsGiven - a.st.sipsGiven;
      return a.p.name.localeCompare(b.p.name, 'ro');
    });

  // With 3+ players, #1 pours one final ceremonial sip into Paharul Regelui.
  // With only 2 players, skip the extra pour and go straight to the final 2 flicker.
  let kingFinalPourByName: string | null = null;
  if (scored.length >= 3) {
    const kingEntry = scored[0];
    kingEntry.st.cupPours += 1;
    session.cupPours += 1;
    session.lastPourByName = kingEntry.p.name;
    kingFinalPourByName = kingEntry.p.name;
  }

  const standings: PartyPodiumPlayer[] = scored.map((entry, idx) => ({
    playerId: entry.p.id,
    playerName: entry.p.name,
    avatar: entry.p.avatar,
    rank: idx + 1,
    sipsTaken: entry.sipsTaken,
    selfSips: entry.st.selfSips,
    giftedSips: entry.st.giftedSips,
    sipsGiven: entry.st.sipsGiven,
    cupPours: entry.st.cupPours,
    passCount: entry.st.passCount,
    drinksKingCup: scored.length >= 2 && idx === scored.length - 1,
  }));

  // Exactly 4 crisp 1-word Party statistics: Buretele, Șoferul, Nașul, Dușmănia
  const awards: PodiumAward[] = [];
  if (scored.length > 0) {
    const mostDrunk = [...scored].sort((a, b) => b.sipsTaken - a.sipsTaken)[0];
    if (mostDrunk.sipsTaken > 0) {
      awards.push({
        icon: 'sponge',
        title: 'Buretele',
        playerName: mostDrunk.p.name,
        avatar: mostDrunk.p.avatar,
        detail: `${formatSipLabel(mostDrunk.sipsTaken)} băute`,
      });
    }

    const driest = [...scored].sort((a, b) => a.sipsTaken - b.sipsTaken)[0];
    if (scored.length >= 2) {
      awards.push({
        icon: 'driver',
        title: 'Șoferul',
        playerName: driest.p.name,
        avatar: driest.p.avatar,
        detail: `${formatSipLabel(driest.sipsTaken)} băute`,
      });
    }

    const topGiver = [...scored].sort((a, b) => b.st.sipsGiven - a.st.sipsGiven)[0];
    if (topGiver.st.sipsGiven > 0) {
      awards.push({
        icon: 'godfather',
        title: 'Nașul',
        playerName: topGiver.p.name,
        avatar: topGiver.p.avatar,
        detail: `${formatSipLabel(topGiver.st.sipsGiven)} date`,
      });
    }

    if (scored.length >= 2) {
      const nameById = new Map(players.map((p) => [p.id, p.name]));
      let bestPair: { giver: InternalPlayer; targetName: string; sips: number } | null = null;
      for (const item of scored) {
        for (const [targetId, sips] of item.st.givenByTarget.entries()) {
          if (sips > 0 && (!bestPair || sips > bestPair.sips)) {
            bestPair = {
              giver: item.p,
              targetName: nameById.get(targetId) ?? 'Rival',
              sips,
            };
          }
        }
      }
      if (bestPair) {
        awards.push({
          icon: 'rivalry',
          title: 'Dușmănia',
          playerName: `${bestPair.giver.name} → ${bestPair.targetName}`,
          avatar: bestPair.giver.avatar,
          detail: `${formatSipLabel(bestPair.sips)} date`,
        });
      }
    }
  }

  return {
    cup: getPartyCupState(session),
    standings,
    awards,
    finaleStage: standings.length >= 2 ? 'ready' : 'verdict',
    kingFinalPourByName,
  };
}
