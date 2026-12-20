import type { TaxRevealEvent } from '@regele/shared';
import type { InternalPlayer } from './roomTypes.js';

/**
 * Settles all secret "Taxă de Rege" transfers at Reveal:
 * - Direct steal (+ or negative backfire)
 * - Equal split when multiple players tax the same target
 * - Transitive chains (C -> A -> B)
 * - Cycles (A <-> B) yield 0 pts; targets who left mid-round yield 0 pts without falsely flagging a cycle
 * - Strict 0 score floor applied deterministically from roundStartScore
 */
export function settleTaxTransfers(players: Map<string, InternalPlayer>): {
  taxNotes: Map<string, string>;
  taxEvents: TaxRevealEvent[];
} {
  const taxNotes = new Map<string, string>();
  const taxEvents: TaxRevealEvent[] = [];

  const hasAnyTax = Array.from(players.values()).some((p) => p.taxTargetId !== null);
  if (!hasAnyTax) {
    return { taxNotes, taxEvents };
  }

  const taxersOf = new Map<string, InternalPlayer[]>();
  for (const p of players.values()) {
    if (p.taxTargetId) {
      const list = taxersOf.get(p.taxTargetId) ?? [];
      list.push(p);
      taxersOf.set(p.taxTargetId, list);
    }
  }

  const settledDelta = new Map<string, number>();
  const visitedFromRoots = new Set<string>();

  const propagate = (
    nodeId: string,
    supply: number,
    leaves: InternalPlayer[],
    depth: number
  ) => {
    visitedFromRoots.add(nodeId);
    const taxers = taxersOf.get(nodeId) ?? [];
    if (taxers.length === 0) {
      settledDelta.set(nodeId, (settledDelta.get(nodeId) ?? 0) + supply);
      if (depth > 0) {
        const leafPlayer = players.get(nodeId);
        if (leafPlayer) leaves.push(leafPlayer);
      }
      return;
    }
    settledDelta.set(nodeId, 0);
    const share = Math.trunc(supply / taxers.length);
    for (const t of taxers) {
      propagate(t.id, share, leaves, depth + 1);
    }
  };

  for (const p of players.values()) {
    if (p.taxTargetId === null) {
      const leaves: InternalPlayer[] = [];
      propagate(p.id, p.rawRoundDelta, leaves, 0);

      const directTaxers = taxersOf.get(p.id) ?? [];
      if (directTaxers.length > 0) {
        taxNotes.set(p.id, 'Taxat');
        for (const l of leaves) {
          taxNotes.set(l.id, 'Taxă de Rege');
        }
        const markIntermediates = (uid: string) => {
          for (const t of taxersOf.get(uid) ?? []) {
            if ((taxersOf.get(t.id)?.length ?? 0) > 0) {
              taxNotes.set(t.id, 'Taxat în lanț');
              markIntermediates(t.id);
            }
          }
        };
        markIntermediates(p.id);

        const recipientNames = leaves.map((l) => l.name);
        const formattedNames =
          recipientNames.length <= 1
            ? recipientNames[0] ?? ''
            : `${recipientNames.slice(0, -1).join(', ')} și ${recipientNames[recipientNames.length - 1]}`;
        const isChain = leaves.some((l) => l.taxTargetId !== p.id);

        if (p.rawRoundDelta > 0) {
          const verb =
            recipientNames.length > 1
              ? 'au împărțit'
              : isChain
                ? 'a preluat în lanț'
                : 'a încasat';
          taxEvents.push({
            summary: `Taxă de Rege: ${formattedNames} ${verb} +${p.rawRoundDelta} pct de la ${p.name}!`,
          });
        } else if (p.rawRoundDelta < 0) {
          const verb =
            recipientNames.length > 1 ? 'au împărțit minusul de' : 'a preluat minusul de';
          taxEvents.push({
            summary: `Taxă de Rege: ${formattedNames} ${verb} ${p.rawRoundDelta} pct de la ${p.name}!`,
            isBackfire: true,
          });
        } else {
          const verb = recipientNames.length > 1 ? 'au taxat' : 'a taxat';
          taxEvents.push({
            summary: `Taxă de Rege: ${formattedNames} ${verb} pe ${p.name} (0 pct).`,
          });
        }
      }
    }
  }

  // Distinguish missing targets who left mid-round from true tax cycles
  const cyclePlayers: InternalPlayer[] = [];
  for (const p of players.values()) {
    if (p.taxTargetId !== null && !visitedFromRoots.has(p.id)) {
      settledDelta.set(p.id, 0);
      let cur: string | null = p.taxTargetId;
      const walked = new Set<string>([p.id]);
      let hitMissingTarget = false;
      while (cur) {
        if (!players.has(cur)) {
          hitMissingTarget = true;
          break;
        }
        if (walked.has(cur)) break;
        walked.add(cur);
        cur = players.get(cur)?.taxTargetId ?? null;
      }
      if (hitMissingTarget) {
        taxNotes.set(p.id, 'Ținta a ieșit');
      } else {
        taxNotes.set(p.id, 'Ciclu Taxă');
        cyclePlayers.push(p);
      }
    }
  }
  if (cyclePlayers.length > 0) {
    taxEvents.push({
      summary: `Ciclu Taxă de Rege (${cyclePlayers.map((p) => p.name).join(' ↔ ')}) — 0 pct!`,
      isCycle: true,
    });
  }

  for (const p of players.values()) {
    const delta = settledDelta.get(p.id) ?? 0;
    const finalScore = Math.max(0, p.roundStartScore + delta);
    p.lastRoundPoints = finalScore - p.roundStartScore;
    p.score = finalScore;
  }

  return { taxNotes, taxEvents };
}
