const ARCHIVE_STORAGE_KEY = 'regele_daily_archive_v1';

export interface LocalDailyArchiveEntry {
  guessed: boolean;
  timeMs: number | null;
  playerName?: string;
  avatar?: string;
  playedAt?: number;
}

export type LocalDailyArchiveMap = Record<string, LocalDailyArchiveEntry>;

export function readLocalDailyArchive(): LocalDailyArchiveMap {
  try {
    const raw = localStorage.getItem(ARCHIVE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: LocalDailyArchiveMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !v || typeof v !== 'object') continue;
      const item = v as Partial<LocalDailyArchiveEntry>;
      if (typeof item.guessed !== 'boolean') continue;
      clean[k] = {
        guessed: item.guessed,
        timeMs: typeof item.timeMs === 'number' && Number.isFinite(item.timeMs) ? item.timeMs : null,
        playerName: typeof item.playerName === 'string' ? item.playerName : undefined,
        avatar: typeof item.avatar === 'string' ? item.avatar : undefined,
        playedAt: typeof item.playedAt === 'number' ? item.playedAt : undefined,
      };
    }
    return clean;
  } catch {
    return {};
  }
}

export function getLocalArchiveEntry(dateKey: string): LocalDailyArchiveEntry | null {
  const all = readLocalDailyArchive();
  return all[dateKey] ?? null;
}

/**
 * Records a completed archive (replay) day locally so the calendar displays it in gray
 * and re-opening it shows the replay result + official leaderboard immediately.
 * Never affects live daily streaks or server leaderboards!
 */
export function saveLocalArchiveOutcome(
  dateKey: string,
  entry: Omit<LocalDailyArchiveEntry, 'playedAt'>
): LocalDailyArchiveMap {
  const all = readLocalDailyArchive();
  // Preserve first replay result for this archive date
  if (all[dateKey]) return all;
  const next: LocalDailyArchiveMap = {
    ...all,
    [dateKey]: {
      ...entry,
      playedAt: Date.now(),
    },
  };
  try {
    localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / private browsing restrictions
  }
  return next;
}
