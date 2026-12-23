import { YEAR_SLIDER_MAX, YEAR_SLIDER_MIN, type PodiumAward } from '@regele/shared';
import type { CatalogSong, ICatalogRepository } from '../db/index.js';
import type { InternalPlayer } from './roomTypes.js';

/**
 * Deterministic player ranking comparator:
 * 1. Highest total score
 * 2. Most correct answers
 * 3. Fastest single correct answer (ms)
 * 4. Lowest total guess time, then alphabetical name
 */
export function comparePlayersForRanking(a: InternalPlayer, b: InternalPlayer): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
  const fastA = a.fastestGuessMs ?? Number.MAX_SAFE_INTEGER;
  const fastB = b.fastestGuessMs ?? Number.MAX_SAFE_INTEGER;
  if (fastA !== fastB) return fastA - fastB;
  const totalA = a.correctCount > 0 ? a.totalGuessMs : Number.MAX_SAFE_INTEGER;
  const totalB = b.correctCount > 0 ? b.totalGuessMs : Number.MAX_SAFE_INTEGER;
  if (totalA !== totalB) return totalA - totalB;
  return a.name.localeCompare(b.name, 'ro');
}

export function computePodiumAwards(
  sorted: InternalPlayer[],
  roundsPlayed: number,
  hasSocialRounds = false
): PodiumAward[] {
  const awards: PodiumAward[] = [];

  const fastest = sorted
    .filter((p) => p.fastestGuessMs !== null)
    .sort((a, b) => (a.fastestGuessMs ?? 999999) - (b.fastestGuessMs ?? 999999))[0];
  if (fastest && fastest.fastestGuessMs !== null) {
    awards.push({
      icon: '⚡',
      title: 'Deget de Aur',
      playerName: fastest.name,
      avatar: fastest.avatar,
      detail: `${(fastest.fastestGuessMs / 1000).toFixed(1)}s`,
    });
  }

  const streaker = [...sorted].sort((a, b) => b.bestStreak - a.bestStreak)[0];
  if (streaker && streaker.bestStreak >= 2) {
    awards.push({
      icon: '🔥',
      title: 'De Neoprit',
      playerName: streaker.name,
      avatar: streaker.avatar,
      detail: `${streaker.bestStreak} la rând`,
    });
  }

  if (hasSocialRounds) {
    const topTrivia = [...sorted].sort(
      (a, b) =>
        b.triviaPoints - a.triviaPoints ||
        b.triviaCorrectCount - a.triviaCorrectCount ||
        b.score - a.score
    )[0];
    if (topTrivia && topTrivia.triviaPoints > 0) {
      awards.push({
        icon: '🎯',
        title: 'Enciclopedie',
        playerName: topTrivia.name,
        avatar: topTrivia.avatar,
        detail: `${topTrivia.triviaPoints.toLocaleString('ro-RO')} pct trivia`,
      });
    }

    const topSocial = [...sorted].sort(
      (a, b) => b.socialPoints - a.socialPoints || b.score - a.score
    )[0];
    if (topSocial && topSocial.socialPoints > 0) {
      awards.push({
        icon: '🎭',
        title: 'Sufletul Mesei',
        playerName: topSocial.name,
        avatar: topSocial.avatar,
        detail: `${topSocial.socialPoints.toLocaleString('ro-RO')} pct social`,
      });
    }
  } else {
    const mostCorrect = [...sorted].sort(
      (a, b) => b.correctCount - a.correctCount || b.score - a.score
    )[0];
    if (mostCorrect && mostCorrect.correctCount > 0) {
      awards.push({
        icon: '🎯',
        title: 'Enciclopedie',
        playerName: mostCorrect.name,
        avatar: mostCorrect.avatar,
        detail: `${mostCorrect.correctCount}/${roundsPlayed} ghicite`,
      });
    }
  }

  return awards;
}

export function buildTrueFalseChallenge(
  song: CatalogSong,
  catalog: ICatalogRepository,
  songPool: CatalogSong[],
  isSingleArtistPool: boolean
): { statement: string; isTrue: boolean } {
  type TemplateKind = 'artist' | 'title' | 'year_compare';
  const templates: TemplateKind[] = ['title'];
  if (!isSingleArtistPool && (song.artists.length > 0 || song.artistDisplay)) {
    templates.push('artist');
  }
  const year = song.releaseYear;
  if (year !== null && year >= YEAR_SLIDER_MIN && year <= YEAR_SLIDER_MAX) {
    templates.push('year_compare');
  }

  const kind = templates[Math.floor(Math.random() * templates.length)];
  const wantTrue = Math.random() < 0.5;

  if (kind === 'artist') {
    if (wantTrue) {
      const artist = song.artists[0] ?? song.artistDisplay;
      return { statement: `Piesa este cântată de ${artist}.`, isTrue: true };
    }
    const fake = catalog.getDistractorArtists(song, songPool, 1)[0];
    if (fake) {
      return { statement: `Piesa este cântată de ${fake}.`, isTrue: false };
    }
    const artist = song.artists[0] ?? song.artistDisplay;
    return { statement: `Piesa este cântată de ${artist}.`, isTrue: true };
  }

  if (kind === 'year_compare' && year !== null) {
    const delta = [2, 3, 4][Math.floor(Math.random() * 3)];
    let useBefore: boolean;
    if (year >= 2024) {
      useBefore = !wantTrue;
    } else if (year <= 1998) {
      useBefore = wantTrue;
    } else {
      useBefore = Math.random() < 0.5;
    }

    if (useBefore) {
      const cutoff = wantTrue
        ? Math.min(YEAR_SLIDER_MAX, year + delta)
        : Math.max(YEAR_SLIDER_MIN, year - delta + 1);
      return {
        statement: `Piesa a apărut înainte de ${cutoff}.`,
        isTrue: year < cutoff,
      };
    }

    const cutoff = wantTrue
      ? Math.max(YEAR_SLIDER_MIN, year - delta)
      : Math.min(YEAR_SLIDER_MAX, year + delta - 1);
    return {
      statement: `Piesa a apărut după ${cutoff}.`,
      isTrue: year > cutoff,
    };
  }

  if (wantTrue) {
    return { statement: `Piesa se numește „${song.title}”.`, isTrue: true };
  }
  const fakeTitle = catalog.getDistractorTitles(song, songPool, 1)[0];
  if (fakeTitle) {
    return { statement: `Piesa se numește „${fakeTitle}”.`, isTrue: false };
  }
  return { statement: `Piesa se numește „${song.title}”.`, isTrue: true };
}
