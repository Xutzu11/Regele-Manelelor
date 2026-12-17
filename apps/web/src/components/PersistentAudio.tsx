import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play } from 'lucide-react';
import type { PublicRoomSnapshot } from '@regele/shared';
import { getSharedAudio } from '../lib/audioUnlock.js';

interface PersistentAudioProps {
  room: PublicRoomSnapshot | null;
}

/**
 * Always-mounted audio controller.
 * - Preloads the audio snippet during countdown
 * - Starts playing when phase enters 'playing' and NEVER stops when Host guesses
 * - Softens slightly during 'reveal' so everyone enjoys the revealed chorus
 * - Cleanly stops on 'lobby' / 'podium'
 */
export function PersistentAudio({ room }: PersistentAudioProps) {
  const [muted, setMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const loadedUrlRef = useRef<string | null>(null);
  const startedRoundRef = useRef<number>(0);

  const shouldPlay = Boolean(room?.round?.shouldPlayAudio && room?.round?.audioUrl);
  const audioUrl = room?.round?.audioUrl ?? null;
  const phase = room?.phase ?? 'lobby';
  const roundNumber = room?.round?.roundNumber ?? 0;
  const audioOffsetSec = room?.round?.audioOffsetSec ?? 0;

  useEffect(() => {
    const audio = getSharedAudio();
    const onPlay = () => {
      setIsPlaying(true);
      setAutoplayBlocked(false);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => setIsPlaying(false);

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, []);

  useEffect(() => {
    const audio = getSharedAudio();
    audio.muted = muted;
  }, [muted]);

  useEffect(() => {
    const audio = getSharedAudio();

    if (!shouldPlay || !audioUrl || phase === 'lobby' || phase === 'podium') {
      if (!audio.paused) audio.pause();
      loadedUrlRef.current = null;
      startedRoundRef.current = 0;
      setAutoplayBlocked(false);
      return;
    }

    // Preload new track URL during countdown (or if newly reconnected mid-round)
    if (loadedUrlRef.current !== audioUrl) {
      loadedUrlRef.current = audioUrl;
      audio.pause();
      audio.src = audioUrl;
      audio.load();
    }

    if (phase === 'countdown') {
      audio.pause();
      startedRoundRef.current = 0;
      return;
    }

    if (phase === 'playing') {
      audio.volume = 1;
      if (startedRoundRef.current !== roundNumber) {
        startedRoundRef.current = roundNumber;

        // Calculate synchronized offset if reconnecting or remote mode
        let targetSec = audioOffsetSec;
        if (room?.round?.startedAt && room?.serverNow) {
          const elapsedSec = Math.max(0, (room.serverNow - room.round.startedAt) / 1000);
          if (elapsedSec > 1.2) {
            targetSec = Math.min(27, audioOffsetSec + elapsedSec);
          }
        }

        const startPlayback = () => {
          try {
            if (targetSec > 0 && Number.isFinite(audio.duration || 30)) {
              audio.currentTime = Math.min(targetSec, Math.max(0, (audio.duration || 29) - 1));
            }
          } catch {}
          audio.play().catch(() => {
            setAutoplayBlocked(true);
          });
        };

        if (audio.readyState >= 2) {
          startPlayback();
        } else {
          const onCanPlay = () => {
            audio.removeEventListener('canplay', onCanPlay);
            startPlayback();
          };
          audio.addEventListener('canplay', onCanPlay);
          // Also attempt play directly to preserve mobile gesture trust
          audio.play().catch(() => {
            setAutoplayBlocked(true);
          });
        }
      }
      return;
    }

    if (phase === 'reveal') {
      // Gently lower volume during reveal while letting the chorus finish smoothly
      audio.volume = 0.55;
    }
  }, [shouldPlay, audioUrl, phase, roundNumber, audioOffsetSec, room?.round?.startedAt, room?.serverNow]);

  const handleManualPlay = () => {
    const audio = getSharedAudio();
    audio.muted = false;
    setMuted(false);
    audio
      .play()
      .then(() => setAutoplayBlocked(false))
      .catch(() => {});
  };

  if (!shouldPlay || (phase !== 'playing' && phase !== 'reveal' && phase !== 'countdown')) {
    return null;
  }

  return (
    <div className="fixed top-3 right-3 z-50 flex items-center gap-2">
      {autoplayBlocked && phase === 'playing' && (
        <button
          type="button"
          onClick={handleManualPlay}
          className="btn-gold-24k flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold animate-bounce"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Pornește muzica
        </button>
      )}
      <button
        type="button"
        onClick={() => setMuted((m) => !m)}
        aria-label={muted ? 'Pornește sunetul' : 'Oprește sunetul'}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F5C542]/35 bg-[#160D28]/90 text-[#FCE38A] shadow-lg backdrop-blur-md active:scale-95"
      >
        {muted ? (
          <VolumeX className="h-4 w-4 text-rose-400" />
        ) : (
          <Volume2 className={`h-4 w-4 ${isPlaying ? 'text-[#F5C542]' : 'text-[#E6D5A9]/70'}`} />
        )}
      </button>
    </div>
  );
}
