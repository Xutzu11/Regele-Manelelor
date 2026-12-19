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

export class AudioPreviewResolver {
  private readonly cache = new Map<string, ResolvedAudio>();

  async resolve(song: CatalogSong): Promise<ResolvedAudio | null> {
    const cacheKey = `${song.audioProvider}:${song.externalId}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now() + 30_000) {
      return cached;
    }

    let resolved: ResolvedAudio | null = null;
    if (song.audioProvider === 'deezer') {
      resolved = await this.fetchDeezerTrack(song.externalId, song.externalUrl, song.coverUrl);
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

    // Try fallback provider if primary failed
    if (!resolved && song.fallbackProvider && song.fallbackExternalId) {
      if (song.fallbackProvider === 'itunes') {
        resolved = await this.fetchItunesTrack(
          song.fallbackExternalId,
          song.externalUrl,
          song.coverUrl
        );
      } else if (song.fallbackProvider === 'deezer') {
        resolved = await this.fetchDeezerTrack(
          song.fallbackExternalId,
          song.externalUrl,
          song.coverUrl
        );
      }
    }

    // Last resort: search iTunes RO live by title + artist if Deezer dropped the track
    if (!resolved) {
      resolved = await this.searchItunesFallback(song);
    }

    if (resolved) {
      this.cache.set(cacheKey, resolved);
    }
    return resolved;
  }

  private async fetchDeezerTrack(
    trackId: string,
    defaultExternalUrl: string,
    defaultCover: string | null
  ): Promise<ResolvedAudio | null> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(`https://api.deezer.com/track/${encodeURIComponent(trackId)}`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        preview?: string;
        link?: string;
        album?: { cover_big?: string; cover_medium?: string };
        error?: unknown;
      };
      if (data.error || !data.preview) return null;

      // Guard against corrupt/empty Deezer stubs (e.g. 1s / 16KB silent MP3s like "Antalya"):
      // a normal 30s 128kbps preview is ~480KB; reject anything under 100KB (~6s) so iTunes fallback takes over.
      try {
        const headCtrl = new AbortController();
        const headTimeout = setTimeout(() => headCtrl.abort(), 2500);
        const headResp = await fetch(data.preview, { method: 'HEAD', signal: headCtrl.signal });
        clearTimeout(headTimeout);
        if (!headResp.ok) return null;
        const lenHeader = headResp.headers.get('content-length');
        const contentLength = lenHeader ? Number(lenHeader) : null;
        if (contentLength !== null && Number.isFinite(contentLength) && contentLength < 100_000) {
          return null;
        }
      } catch {
        // If HEAD times out transiently, don't fail the track unnecessarily
      }

      return {
        url: data.preview,
        provider: 'deezer',
        externalUrl: data.link || defaultExternalUrl,
        coverUrl: data.album?.cover_big || data.album?.cover_medium || defaultCover,
        expiresAt: Date.now() + DEEZER_CACHE_TTL_MS,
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
        `https://itunes.apple.com/search?country=ro&entity=song&limit=1&term=${encodeURIComponent(query)}`,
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
        externalUrl: track.trackViewUrl || song.externalUrl,
        coverUrl: track.artworkUrl100
          ? track.artworkUrl100.replace('100x100bb', '600x600bb')
          : song.coverUrl,
        expiresAt: Date.now() + ITUNES_CACHE_TTL_MS,
      };
    } catch {
      return null;
    }
  }
}
