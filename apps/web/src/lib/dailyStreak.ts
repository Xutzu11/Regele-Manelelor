const STORAGE_KEY = 'regele_daily_streak_v1';

export interface DailyStreakState {
  currentStreak: number;
  bestStreak: number;
  lastGuessedDateKey: string | null;
  lastResultDateKey: string | null;
}

const EMPTY_STREAK: DailyStreakState = {
  currentStreak: 0,
  bestStreak: 0,
  lastGuessedDateKey: null,
  lastResultDateKey: null,
};

/**
 * Current calendar date in Romania timezone (Europe/Bucharest) formatted as YYYY-MM-DD,
 * matching the server's DailyService dateKey.
 */
export function getRomaniaTodayKey(now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Bucharest',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC below
  }
  return now.toISOString().slice(0, 10);
}

/**
 * Returns the previous calendar day (YYYY-MM-DD) using UTC noon arithmetic
 * so DST transitions never skip or duplicate a day.
 */
export function prevDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0) - 86_400_000);
  const py = dt.getUTCFullYear();
  const pm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const pd = String(dt.getUTCDate()).padStart(2, '0');
  return `${py}-${pm}-${pd}`;
}

function readStoredStreak(): DailyStreakState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_STREAK };
    const parsed = JSON.parse(raw) as Partial<DailyStreakState>;
    return {
      currentStreak:
        typeof parsed.currentStreak === 'number' && parsed.currentStreak >= 0
          ? Math.floor(parsed.currentStreak)
          : 0,
      bestStreak:
        typeof parsed.bestStreak === 'number' && parsed.bestStreak >= 0
          ? Math.floor(parsed.bestStreak)
          : 0,
      lastGuessedDateKey:
        typeof parsed.lastGuessedDateKey === 'string' ? parsed.lastGuessedDateKey : null,
      lastResultDateKey:
        typeof parsed.lastResultDateKey === 'string' ? parsed.lastResultDateKey : null,
    };
  } catch {
    return { ...EMPTY_STREAK };
  }
}

function writeStoredStreak(state: DailyStreakState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore private-browsing quota errors
  }
}

/**
 * Returns the user's currently active streak.
 * If the user skipped at least one full day without guessing, currentStreak resets to 0
 * (while preserving bestStreak).
 */
export function getActiveDailyStreak(todayKey?: string): DailyStreakState {
  const stored = readStoredStreak();
  const today = todayKey || getRomaniaTodayKey();
  const yesterday = prevDateKey(today);

  const stillAlive =
    stored.lastGuessedDateKey === today || stored.lastGuessedDateKey === yesterday;

  return {
    ...stored,
    currentStreak: stillAlive ? stored.currentStreak : 0,
  };
}

/**
 * Idempotently records today's Maneaua Zilei outcome in localStorage.
 * Re-opening DailyResultView on the same dateKey will never double-count.
 */
export function recordDailyOutcome(dateKey: string, guessed: boolean): DailyStreakState {
  if (!dateKey) return getActiveDailyStreak();
  const stored = readStoredStreak();

  // Already recorded for this exact day — return stored state unchanged
  if (stored.lastResultDateKey === dateKey) {
    return getActiveDailyStreak(dateKey);
  }

  let next: DailyStreakState;
  if (guessed) {
    const yesterday = prevDateKey(dateKey);
    const currentStreak =
      stored.lastGuessedDateKey === dateKey
        ? Math.max(1, stored.currentStreak)
        : stored.lastGuessedDateKey === yesterday
          ? stored.currentStreak + 1
          : 1;

    next = {
      currentStreak,
      bestStreak: Math.max(stored.bestStreak, currentStreak),
      lastGuessedDateKey: dateKey,
      lastResultDateKey: dateKey,
    };
  } else {
    next = {
      currentStreak: 0,
      bestStreak: stored.bestStreak,
      lastGuessedDateKey: stored.lastGuessedDateKey,
      lastResultDateKey: dateKey,
    };
  }

  writeStoredStreak(next);
  return next;
}

export function formatStreakDays(days: number): string {
  return days === 1 ? '1 zi' : `${days} zile`;
}
