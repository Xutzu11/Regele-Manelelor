import { computeTitleSimilarity, normalizeRomanian } from '@regele/shared';
import type { CatalogSong } from '../db/index.js';

export interface ResolvedAudio {
  url: string;
  provider: 'deezer' | 'itunes';
  externalUrl: string;
  coverUrl: string | null;
  expiresAt: number;
}

const DEEZER_CACHE_TTL_MS = 10 * 60 * 1000; // Refresh before Deezer's ~15-min token expires
const ITUNES_CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 800;
// A full 30s 128kbps Deezer MP3 preview is ~480KB (~16KB/s).
// Tracks under ~11s (<180KB) are unusable stubs (like 1s silence or 8-9s tail cutoffs);
// tracks under ~22.5s (<360KB) are truncated previews where we prefer a full 30s iTunes preview.
const DEEZER_HARD_MIN_BYTES = 180_000;
const DEEZER_PREFER_ITUNES_BELOW_BYTES = 360_000;

interface DeezerFetchOutcome {
  audio: ResolvedAudio;
  isShortPreview: boolean;
}

export class AudioPreviewResolver {
  private readonly cache = new Map<string, ResolvedAudio>();
  private readonly inFlight = new Map<string, Promise<ResolvedAudio | null>>();

  private pruneExpiredCache(now: number) {
    if (this.cache.size <= MAX_CACHE_ENTRIES / 2) return;
    for (const [k, v] of this.cache.entries()) {
      if (v.expiresAt <= now) {
        this.cache.delete(k);
      }
    }
    // Hard cap oldest entries if still above MAX_CACHE_ENTRIES
    while (this.cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (!oldestKey) break;
      this.cache.delete(oldestKey);
    }
  }

  async resolve(song: CatalogSong): Promise<ResolvedAudio | null> {
    const now = Date.now();
    const cacheKey = `${song.audioProvider}:${song.externalId}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > now + 30_000) {
      return cached;
    }
    if (cached) {
      this.cache.delete(cacheKey);
    }

    const existingPromise = this.inFlight.get(cacheKey);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = this.resolveUncached(song, cacheKey).finally(() => {
      this.inFlight.delete(cacheKey);
    });
    this.inFlight.set(cacheKey, promise);
    return promise;
  }

  private async resolveUncached(song: CatalogSong, cacheKey: string): Promise<ResolvedAudio | null> {
    let resolved: ResolvedAudio | null = null;
    let shortDeezerFallback: ResolvedAudio | null = null;

    if (song.audioProvider === 'deezer') {
      const dz = await this.fetchDeezerTrack(song.externalId, song.externalUrl, song.coverUrl);
      if (dz) {
        if (dz.isShortPreview) {
          shortDeezerFallback = dz.audio;
        } else {
          resolved = dz.audio;
        }
      }
    } else if (song.audioProvider === 'itunes') {
      if (song.itunesPreviewUrl) {
        resolved = {
          url: song.itunesPreviewUrl,
          provider: 'itunes',
          externalUrl: song.externalUrl,
          coverUrl: song.coverUrl,
          expiresAt: Date.now() + ITUNES_CACHE_TTL_MS,
        };
      } else {
        resolved = await this.fetchItunesTrack(song.externalId, song.externalUrl, song.coverUrl);
      }
    }

    // Try fallback provider if primary failed or returned a truncated <22.5s Deezer preview
    if (!resolved && song.fallbackProvider && song.fallbackExternalId) {
      if (song.fallbackProvider === 'itunes') {
        resolved = await this.fetchItunesTrack(
          song.fallbackExternalId,
          song.externalUrl,
          song.coverUrl
        );
      } else if (song.fallbackProvider === 'deezer') {
        const dzFb = await this.fetchDeezerTrack(
          song.fallbackExternalId,
          song.externalUrl,
          song.coverUrl
        );
        if (dzFb && !dzFb.isShortPreview) {
          resolved = dzFb.audio;
        } else if (dzFb && !shortDeezerFallback) {
          shortDeezerFallback = dzFb.audio;
        }
      }
    }

    // Last resort (or upgrade from truncated Deezer clip): search iTunes RO live for a full 30s preview
    if (!resolved) {
      resolved = await this.searchItunesFallback(song);
    }

    // Only fall back to a medium-short Deezer clip (11s..22.5s) if iTunes had no match at all
    if (!resolved && shortDeezerFallback) {
      resolved = shortDeezerFallback;
    }

    if (resolved) {
      this.cache.set(cacheKey, resolved);
      this.pruneExpiredCache(Date.now());
    }
    return resolved;
  }

  private async fetchDeezerTrack(
    trackId: string,
    defaultExternalUrl: string,
    defaultCover: string | null,
    attempt = 0
  ): Promise<DeezerFetchOutcome | null> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(`https://api.deezer.com/track/${encodeURIComponent(trackId)}`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (resp.status === 429 && attempt < 1) {
        await new Promise((r) => setTimeout(r, 400 + Math.floor(Math.random() * 250)));
        return this.fetchDeezerTrack(trackId, defaultExternalUrl, defaultCover, attempt + 1);
      }
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        preview?: string;
        link?: string;
        album?: { cover_big?: string; cover_medium?: string };
        error?: { code?: number; message?: string };
      };
      if (data.error?.code === 4 && attempt < 1) {
        // Deezer Quota limit exceeded (50 req / 5s) — brief jittered retry once before falling back to iTunes
        await new Promise((r) => setTimeout(r, 450 + Math.floor(Math.random() * 250)));
        return this.fetchDeezerTrack(trackId, defaultExternalUrl, defaultCover, attempt + 1);
      }
      if (data.error || !data.preview) return null;

      // Guard against corrupt/truncated Deezer tail stubs (e.g. Antalya 1s/16KB, Bambolera 8s/127KB, Formula 1 9s/144KB)
      let isShortPreview = false;
      try {
        const headCtrl = new AbortController();
        const headTimeout = setTimeout(() => headCtrl.abort(), 2500);
        const headResp = await fetch(data.preview, { method: 'HEAD', signal: headCtrl.signal });
        clearTimeout(headTimeout);
        if (!headResp.ok) return null;
        const lenHeader = headResp.headers.get('content-length');
        const contentLength = lenHeader ? Number(lenHeader) : null;
        if (contentLength !== null && Number.isFinite(contentLength)) {
          if (contentLength < DEEZER_HARD_MIN_BYTES) {
            return null;
          }
          if (contentLength < DEEZER_PREFER_ITUNES_BELOW_BYTES) {
            isShortPreview = true;
          }
        }
      } catch {
        // If HEAD times out transiently, don't fail the track unnecessarily
      }

      return {
        audio: {
          url: data.preview,
          provider: 'deezer',
          externalUrl: data.link || defaultExternalUrl,
          coverUrl: data.album?.cover_big || data.album?.cover_medium || defaultCover,
          expiresAt: Date.now() + DEEZER_CACHE_TTL_MS,
        },
        isShortPreview,
      };
    } catch {
      return null;
    }
  }

  private async fetchItunesTrack(
    trackId: string,
    defaultExternalUrl: string,
    defaultCover: string | null
  ): Promise<ResolvedAudio | null> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(trackId)}&country=ro`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        results?: Array<{
          previewUrl?: string;
          trackViewUrl?: string;
          artworkUrl100?: string;
        }>;
      };
      const track = data.results?.[0];
      if (!track?.previewUrl) return null;
      return {
        url: track.previewUrl,
        provider: 'itunes',
        externalUrl: track.trackViewUrl || defaultExternalUrl,
        coverUrl: track.artworkUrl100
          ? track.artworkUrl100.replace('100x100bb', '600x600bb')
          : defaultCover,
        expiresAt: Date.now() + ITUNES_CACHE_TTL_MS,
      };
    } catch {
      return null;
    }
  }

  private async searchItunesFallback(song: CatalogSong): Promise<ResolvedAudio | null> {
    try {
      const query = `${song.artistDisplay} ${song.title}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(
        `https://itunes.apple.com/search?country=ro&entity=song&limit=5&term=${encodeURIComponent(query)}`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        results?: Array<{
          trackName?: string;
          artistName?: string;
          previewUrl?: string;
          trackViewUrl?: string;
          artworkUrl100?: string;
        }>;
      };
      const results = data.results ?? [];
      if (results.length === 0) return null;

      const expectedArtists = [song.artistDisplay, ...song.artists]
        .map((a) => normalizeRomanian(a, false))
        .filter(Boolean);

      let bestTrack: (typeof results)[number] | null = null;
      let bestCombined = 0;

      for (const candidate of results) {
        if (!candidate.previewUrl || !candidate.trackName) continue;
        const titleSim = computeTitleSimilarity(candidate.trackName, song.title);
        if (titleSim < 0.72) continue;

        const candArtistNorm = normalizeRomanian(candidate.artistName ?? '', false);
        let artistSim = 0;
        if (candArtistNorm) {
          for (const exp of expectedArtists) {
            if (candArtistNorm.includes(exp) || exp.includes(candArtistNorm)) {
              artistSim = Math.max(artistSim, 0.95);
            } else {
              artistSim = Math.max(artistSim, computeTitleSimilarity(candArtistNorm, exp));
            }
          }
        }
        if (artistSim < 0.65) continue;

        const combined = titleSim * 0.6 + artistSim * 0.4;
        if (combined > bestCombined) {
          bestCombined = combined;
          bestTrack = candidate;
        }
      }

      if (!bestTrack?.previewUrl) return null;
      return {
        url: bestTrack.previewUrl,
        provider: 'itunes',
        externalUrl: bestTrack.trackViewUrl || song.externalUrl,
        coverUrl: bestTrack.artworkUrl100
          ? bestTrack.artworkUrl100.replace('100x100bb', '600x600bb')
          : song.coverUrl,
        expiresAt: Date.now() + ITUNES_CACHE_TTL_MS,
      };
    } catch {
      return null;
    }
  }
}
