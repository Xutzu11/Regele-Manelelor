import type { Difficulty, PlaylistSummary } from '@regele/shared';

export interface CatalogSong {
  id: number;
  title: string;
  normalizedTitle: string;
  aliases: string[];
  artistDisplay: string;
  artists: string[];
  releaseYear: number | null;
  era: string | null;
  popularityRank: number;
  audioProvider: 'deezer' | 'itunes';
  externalId: string;
  externalUrl: string;
  fallbackProvider: 'deezer' | 'itunes' | null;
  fallbackExternalId: string | null;
  itunesPreviewUrl: string | null;
  coverUrl: string | null;
}

export interface SongLyricCut {
  id: number;
  songId: number;
  cutIndex: number;
  provider: 'deezer' | 'itunes';
  itunesPreviewUrl: string | null;
  playFromSec: number;
  cutAtSec: number;
  revealEndSec: number;
  lineStartSec: number;
  lineEndSec: number;
  promptLine: string;
  missingLine: string;
  nextLine: string | null;
  section: string;
}

export interface MatchHistoryInput {
  roomCode: string;
  playlistName: string;
  winnerName: string;
  winnerScore: number;
  playerCount: number;
  roundsCount: number;
}

/**
 * Storage-agnostic catalog & match history repository interface.
 * Lets us seamlessly swap local SQLite for Turso (hosted LibSQL) or PostgreSQL/Supabase
 * without touching any game logic or WebSocket handlers.
 */
export interface ICatalogRepository {
  getTotalActiveSongs(): number;
  getPlaylists(): PlaylistSummary[];
  getSongsForSelection(playlistSlugs: string[], difficulty: Difficulty): CatalogSong[];
  getTopSongs(limit: number): CatalogSong[];
  getSongById?(id: number): CatalogSong | null;
  getLyricCutsForSong?(songId: number): SongLyricCut[];
  getLyricSongs?(): Array<{ song: CatalogSong; cuts: SongLyricCut[] }>;
  getSongsByArtistAliases?(aliases: readonly string[]): CatalogSong[];
  getDistractorTitles(excludeSong: CatalogSong, pool: CatalogSong[], count?: number): string[];
  getDistractorArtists(excludeSong: CatalogSong, pool: CatalogSong[], count?: number): string[];
  recordSongOutcome(songId: number, guessedByAnyone: boolean): void;
  recordMatchHistory(entry: MatchHistoryInput): void;
  getPlaylistNames(slugs: string[]): string;
}
