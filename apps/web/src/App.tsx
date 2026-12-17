import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  GuessEvaluation,
  JoinSuccessData,
  PlaylistSummary,
  PowerUpType,
  PublicRoomSnapshot,
  RoomActionAck,
  RoomSettings,
} from '@regele/shared';
import {
  clearSession,
  getSocket,
  loadSavedProfile,
  loadSession,
  saveSession,
} from './lib/socket.js';
import { PersistentAudio } from './components/PersistentAudio.js';
import { HomeScreen } from './components/HomeScreen.js';
import { LobbyScreen } from './components/LobbyScreen.js';
import { GameScreen } from './components/GameScreen.js';
import { RevealScreen } from './components/RevealScreen.js';
import { PodiumScreen } from './components/PodiumScreen.js';

interface RoomToast {
  id: number;
  type: 'info' | 'freeze' | 'guess' | 'error';
  text: string;
}

export default function App() {
  const [room, setRoom] = useState<PublicRoomSnapshot | null>(null);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [totalCatalogSongs, setTotalCatalogSongs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<GuessEvaluation | null>(null);
  const [toasts, setToasts] = useState<RoomToast[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);

  const savedProfile = loadSavedProfile();
  const urlRoomCode =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('room')?.toUpperCase() || ''
      : '';

  const pushToast = useCallback((type: RoomToast['type'], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // Load available playlists & song count
  useEffect(() => {
    fetch('/api/playlists')
      .then((r) => r.json())
      .then((data: { playlists?: PlaylistSummary[]; totalSongs?: number }) => {
        if (data.playlists) setPlaylists(data.playlists);
        if (typeof data.totalSongs === 'number') setTotalCatalogSongs(data.totalSongs);
      })
      .catch(() => {});
  }, []);

  // Socket.IO connection & live event listeners
  useEffect(() => {
    const socket = getSocket();

    const onRoomState = (snapshot: PublicRoomSnapshot) => {
      setClockOffsetMs(snapshot.serverNow - Date.now());
      setRoom(snapshot);
      setStarting(false);
      setError(null);
      if (snapshot.phase !== 'playing') {
        setFeedback(null);
      }
    };

    const onToast = (payload: { type: RoomToast['type']; text: string }) => {
      pushToast(payload.type, payload.text);
    };

    const onFeedback = (evaluation: GuessEvaluation) => {
      setFeedback(evaluation);
    };

    const attemptAutoReconnect = () => {
      const saved = loadSession();
      if (!saved) return;
      // If user clicked a DIFFERENT invite link, don't force them back into an old room
      if (urlRoomCode && urlRoomCode !== saved.roomCode) return;

      socket.emit(
        'room:reconnect',
        { roomCode: saved.roomCode, sessionToken: saved.sessionToken },
        (res: RoomActionAck<JoinSuccessData>) => {
          if (!res.ok) {
            clearSession();
          }
        }
      );
    };

    socket.on('room:state', onRoomState);
    socket.on('room:toast', onToast);
    socket.on('guess:feedback', onFeedback);
    socket.on('connect', attemptAutoReconnect);

    if (socket.connected) {
      attemptAutoReconnect();
    }

    return () => {
      socket.off('room:state', onRoomState);
      socket.off('room:toast', onToast);
      socket.off('guess:feedback', onFeedback);
      socket.off('connect', attemptAutoReconnect);
    };
  }, [pushToast, urlRoomCode]);

  const handleCreateRoom = (playerName: string, avatar: string) => {
    setLoading(true);
    setError(null);
    getSocket().emit(
      'room:create',
      { playerName, avatar },
      (res: RoomActionAck<JoinSuccessData>) => {
        setLoading(false);
        if (!res.ok || !res.data) {
          setError(res.error || 'Nu s-a putut crea camera.');
          return;
        }
        saveSession({
          roomCode: res.data.roomCode,
          playerId: res.data.playerId,
          sessionToken: res.data.sessionToken,
          playerName,
          avatar,
        });
        window.history.replaceState({}, '', `/?room=${res.data.roomCode}`);
      }
    );
  };

  const handleJoinRoom = (roomCode: string, playerName: string, avatar: string) => {
    setLoading(true);
    setError(null);
    const saved = loadSession();
    const sessionToken = saved?.roomCode === roomCode ? saved.sessionToken : undefined;

    getSocket().emit(
      'room:join',
      { roomCode, playerName, avatar, sessionToken },
      (res: RoomActionAck<JoinSuccessData>) => {
        setLoading(false);
        if (!res.ok || !res.data) {
          setError(res.error || 'Nu s-a putut intra în cameră.');
          return;
        }
        saveSession({
          roomCode: res.data.roomCode,
          playerId: res.data.playerId,
          sessionToken: res.data.sessionToken,
          playerName,
          avatar,
        });
        window.history.replaceState({}, '', `/?room=${res.data.roomCode}`);
      }
    );
  };

  const handleLeaveRoom = () => {
    getSocket().emit('room:leave');
    clearSession();
    setRoom(null);
    setFeedback(null);
    window.history.replaceState({}, '', '/');
  };

  const handleUpdateSettings = (patch: Partial<RoomSettings>) => {
    getSocket().emit('room:settings', patch, (res: RoomActionAck) => {
      if (!res.ok && res.error) pushToast('error', res.error);
    });
  };

  const handleStartGame = () => {
    setStarting(true);
    setError(null);
    getSocket().emit('room:start', (res: RoomActionAck) => {
      if (!res.ok) {
        setStarting(false);
        setError(res.error || 'Nu s-a putut porni jocul.');
      }
    });
  };

  const handleSubmitGuess = (guess: string) => {
    getSocket().emit('game:guess', { guess }, (res: RoomActionAck) => {
      if (!res.ok && res.error) pushToast('error', res.error);
    });
  };

  const handleUsePowerUp = (type: PowerUpType, targetPlayerId?: string) => {
    getSocket().emit('game:powerup', { type, targetPlayerId }, (res: RoomActionAck) => {
      if (!res.ok && res.error) pushToast('error', res.error);
    });
  };

  const handleSubmitOption = (option: string) => {
    getSocket().emit('game:option', { option }, (res: RoomActionAck) => {
      if (!res.ok && res.error) pushToast('error', res.error);
    });
  };

  const handleNextRound = () => {
    getSocket().emit('room:next-round', (res: RoomActionAck) => {
      if (!res?.ok && res?.error) pushToast('error', res.error);
    });
  };

  const handleReturnLobby = () => {
    getSocket().emit('room:return-lobby', (res: RoomActionAck) => {
      if (!res?.ok && res?.error) pushToast('error', res.error);
    });
  };

  return (
    <div className="bg-royal-velvet relative min-h-[100dvh] w-full overflow-x-hidden">
      {/* Always-mounted Audio Engine — never stops when Host guesses! */}
      <PersistentAudio room={room} />

      {/* Live Royal Toast Notifications */}
      <div className="pointer-events-none fixed inset-x-0 top-14 z-40 flex flex-col items-center gap-1.5 px-4">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.94 }}
              className={`max-w-sm rounded-full border px-4 py-1.5 text-center text-xs font-extrabold shadow-xl backdrop-blur-md ${
                t.type === 'freeze'
                  ? 'border-cyan-300/60 bg-cyan-950/90 text-cyan-100'
                  : t.type === 'guess'
                    ? 'border-[#F5C542]/55 bg-[#1B1030]/92 text-[#FCE38A]'
                    : t.type === 'error'
                      ? 'border-rose-400/60 bg-rose-950/90 text-rose-100'
                      : 'border-white/20 bg-black/80 text-white'
              }`}
            >
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Screen Router by Room Phase */}
      {!room ? (
        <HomeScreen
          initialName={savedProfile.playerName}
          initialAvatar={savedProfile.avatar}
          initialRoomCode={urlRoomCode}
          totalCatalogSongs={totalCatalogSongs}
          loading={loading}
          error={error}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
        />
      ) : room.phase === 'lobby' ? (
        <LobbyScreen
          room={room}
          playlists={playlists}
          starting={starting}
          error={error}
          onUpdateSettings={handleUpdateSettings}
          onStartGame={handleStartGame}
          onLeaveRoom={handleLeaveRoom}
        />
      ) : room.phase === 'countdown' || room.phase === 'playing' ? (
        <GameScreen
          room={room}
          clockOffsetMs={clockOffsetMs}
          feedback={feedback}
          onSubmitGuess={handleSubmitGuess}
          onUsePowerUp={handleUsePowerUp}
          onSubmitOption={handleSubmitOption}
        />
      ) : room.phase === 'reveal' ? (
        <RevealScreen
          room={room}
          clockOffsetMs={clockOffsetMs}
          onNextRound={handleNextRound}
        />
      ) : (
        <PodiumScreen
          room={room}
          onPlayAgain={handleStartGame}
          onReturnLobby={handleReturnLobby}
        />
      )}
    </div>
  );
}
