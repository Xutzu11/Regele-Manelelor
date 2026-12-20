import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  DailyStatusResponse,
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
  saveProfile,
  saveSession,
} from './lib/socket.js';
import { PersistentAudio } from './components/PersistentAudio.js';
import { HomeScreen } from './components/HomeScreen.js';
import { LobbyScreen } from './components/LobbyScreen.js';
import { GameScreen } from './components/GameScreen.js';
import { RevealScreen } from './components/RevealScreen.js';
import { PodiumScreen } from './components/PodiumScreen.js';
import { DailyChallengeScreen } from './components/DailyChallengeScreen.js';
import { ReportProblemButton, type ReportContextSnapshot } from './components/ReportProblemButton.js';
import { AdminPanel } from './components/AdminPanel.js';
import { podiumAudio } from './lib/podiumAudio.js';
import { unlockMobileAudio } from './lib/audioUnlock.js';
import { hangoverAudio } from './lib/hangoverAudio.js';
import { sfx } from './lib/sfx.js';
import { getActiveDailyStreak, recordDailyOutcome } from './lib/dailyStreak.js';

interface RoomToast {
  id: number;
  type: 'info' | 'freeze' | 'guess' | 'error';
  text: string;
}

export default function App() {
  const isAdminRoute =
    typeof window !== 'undefined' &&
    /^\/adminpanel(\/|$)/i.test(window.location.pathname);

  if (isAdminRoute) {
    return <AdminPanel />;
  }

  return <GameApp />;
}

function GameApp() {
  const [room, setRoom] = useState<PublicRoomSnapshot | null>(null);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<GuessEvaluation | null>(null);
  const [toasts, setToasts] = useState<RoomToast[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [socketConnected, setSocketConnected] = useState(() => getSocket().connected);
  const [showWakeBanner, setShowWakeBanner] = useState(false);
  const [sessionReplaced, setSessionReplaced] = useState(false);
  const sessionReplacedRef = useRef(false);
  const pendingSettingsPatchRef = useRef<Partial<RoomSettings>>({});
  const optimisticSettingsRef = useRef<Partial<RoomSettings> | null>(null);
  const settingsFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightSettingsRef = useRef(0);
  const [homeView, setHomeView] = useState<'home' | 'daily'>('home');
  const [dailyAlreadyPlayed, setDailyAlreadyPlayed] = useState(false);
  const [dailyStreak, setDailyStreak] = useState(() => getActiveDailyStreak().currentStreak);
  const [profile, setProfile] = useState(() => loadSavedProfile());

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

  // Load available playlists + check if today's Maneaua Zilei was already played from this IP
  const refreshDailyBadge = useCallback(() => {
    setDailyStreak(getActiveDailyStreak().currentStreak);
    fetch('/api/daily/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: DailyStatusResponse | null) => {
        if (data) {
          setDailyAlreadyPlayed(Boolean(data.alreadyPlayed));
          if (data.alreadyPlayed && data.result) {
            const updated = recordDailyOutcome(
              data.result.dateKey,
              data.result.attempt.guessed
            );
            setDailyStreak(updated.currentStreak);
          } else {
            setDailyStreak(getActiveDailyStreak(data.dateKey).currentStreak);
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch('/api/playlists')
      .then((r) => r.json())
      .then((data: { playlists?: PlaylistSummary[] }) => {
        if (data.playlists) setPlaylists(data.playlists);
      })
      .catch(() => {});
    refreshDailyBadge();
  }, [refreshDailyBadge]);

  // Unlock mobile <audio> + Web Audio contexts on user gestures anywhere in the app
  // (iOS Safari/PWA requires touchend/click in addition to pointerdown to reliably unlock AudioContext!)
  useEffect(() => {
    const unlockAll = () => {
      unlockMobileAudio();
      sfx.unlock();
      podiumAudio.unlock();
      hangoverAudio.unlockContext();
    };
    window.addEventListener('pointerdown', unlockAll, { capture: true, passive: true });
    window.addEventListener('touchend', unlockAll, { capture: true, passive: true });
    window.addEventListener('click', unlockAll, { capture: true, passive: true });
    window.addEventListener('keydown', unlockAll, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAll, true);
      window.removeEventListener('touchend', unlockAll, true);
      window.removeEventListener('click', unlockAll, true);
      window.removeEventListener('keydown', unlockAll, true);
    };
  }, []);

  // Delay showing cold-start connecting banner by 1.2s so fast connections never flash
  useEffect(() => {
    if (socketConnected) {
      setShowWakeBanner(false);
      return;
    }
    const timer = setTimeout(() => setShowWakeBanner(true), 1200);
    return () => clearTimeout(timer);
  }, [socketConnected]);

  // Socket.IO connection & live event listeners
  useEffect(() => {
    const socket = getSocket();

    const onRoomState = (snapshot: PublicRoomSnapshot) => {
      setClockOffsetMs(snapshot.serverNow - Date.now());
      sessionReplacedRef.current = false;
      setSessionReplaced(false);

      // Protect Host's rapid consecutive clicks from being overwritten by stale earlier server broadcasts
      const hasPendingOptimistic =
        snapshot.phase === 'lobby' &&
        optimisticSettingsRef.current !== null &&
        (inFlightSettingsRef.current > 0 || settingsFlushTimerRef.current !== null);

      const mergedSnapshot = hasPendingOptimistic
        ? {
            ...snapshot,
            settings: { ...snapshot.settings, ...optimisticSettingsRef.current },
          }
        : snapshot;

      if (!hasPendingOptimistic) {
        optimisticSettingsRef.current = null;
      }

      setRoom(mergedSnapshot);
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

    const onKicked = (payload: { reason?: string }) => {
      clearSession();
      podiumAudio.stopAll();
      sessionReplacedRef.current = false;
      setSessionReplaced(false);
      setRoom(null);
      setFeedback(null);
      window.history.replaceState({}, '', '/');
      pushToast('error', payload?.reason || 'Ai fost scos din cameră.');
    };

    const onSessionReplaced = () => {
      // Another tab took over this player's session — detach cleanly without clearing localStorage
      podiumAudio.stopAll();
      sessionReplacedRef.current = true;
      setRoom(null);
      setFeedback(null);
      setStarting(false);
      setLoading(false);
      setSessionReplaced(true);
    };

    const onDisconnect = () => {
      setSocketConnected(false);
      setStarting(false);
      setLoading(false);
    };

    const attemptAutoReconnect = () => {
      setSocketConnected(true);
      // Never auto-steal the session back from another active tab on background Wi-Fi reconnect!
      if (sessionReplacedRef.current) return;
      const saved = loadSession();
      if (!saved) return;
      // If user clicked a DIFFERENT invite link, don't force them back into an old room
      if (urlRoomCode && urlRoomCode !== saved.roomCode) return;

      socket.timeout(10_000).emit(
        'room:reconnect',
        { roomCode: saved.roomCode, sessionToken: saved.sessionToken },
        (err: Error | null, res?: RoomActionAck<JoinSuccessData>) => {
          if (err) return; // Network timeout — Socket.IO will retry on next reconnect
          if (!res?.ok) {
            clearSession();
            if (urlRoomCode === saved.roomCode) {
              window.history.replaceState({}, '', '/');
            }
          }
        }
      );
    };

    const onStorageSync = (e: StorageEvent) => {
      // If another tab explicitly left the room and cleared the session, dismiss stale "SESIUNE MUTATĂ"
      if (e.key === 'regele_manelelor_session_v1' && !e.newValue && sessionReplacedRef.current) {
        sessionReplacedRef.current = false;
        setSessionReplaced(false);
        window.history.replaceState({}, '', '/');
      }
    };
    window.addEventListener('storage', onStorageSync);

    socket.on('room:state', onRoomState);
    socket.on('room:toast', onToast);
    socket.on('guess:feedback', onFeedback);
    socket.on('room:kicked', onKicked);
    socket.on('room:session-replaced', onSessionReplaced);
    socket.on('disconnect', onDisconnect);
    socket.on('connect', attemptAutoReconnect);

    if (socket.connected) {
      attemptAutoReconnect();
    }

    return () => {
      window.removeEventListener('storage', onStorageSync);
      socket.off('room:state', onRoomState);
      socket.off('room:toast', onToast);
      socket.off('guess:feedback', onFeedback);
      socket.off('room:kicked', onKicked);
      socket.off('room:session-replaced', onSessionReplaced);
      socket.off('disconnect', onDisconnect);
      socket.off('connect', attemptAutoReconnect);
    };
  }, [pushToast, urlRoomCode]);

  const handleCreateRoom = (playerName: string, avatar: string) => {
    setLoading(true);
    setError(null);
    getSocket()
      .timeout(10_000)
      .emit(
        'room:create',
        { playerName, avatar },
        (err: Error | null, res?: RoomActionAck<JoinSuccessData>) => {
          setLoading(false);
          if (err || !res?.ok || !res.data) {
            setError(
              err
                ? 'Conexiunea a durat prea mult. Încearcă din nou.'
                : res?.error || 'Nu s-a putut crea camera.'
            );
            return;
          }
          saveSession({
            roomCode: res.data.roomCode,
            playerId: res.data.playerId,
            sessionToken: res.data.sessionToken,
            playerName,
            avatar,
          });
          setProfile({ playerName, avatar });
          window.history.replaceState({}, '', `/?room=${res.data.roomCode}`);
        }
      );
  };

  const handleJoinRoom = (roomCode: string, playerName: string, avatar: string) => {
    setLoading(true);
    setError(null);
    const saved = loadSession();
    const sessionToken = saved?.roomCode === roomCode ? saved.sessionToken : undefined;

    getSocket()
      .timeout(10_000)
      .emit(
        'room:join',
        { roomCode, playerName, avatar, sessionToken },
        (err: Error | null, res?: RoomActionAck<JoinSuccessData>) => {
          setLoading(false);
          if (err || !res?.ok || !res.data) {
            setError(
              err
                ? 'Conexiunea a durat prea mult. Încearcă din nou.'
                : res?.error || 'Nu s-a putut intra în cameră.'
            );
            return;
          }
          saveSession({
            roomCode: res.data.roomCode,
            playerId: res.data.playerId,
            sessionToken: res.data.sessionToken,
            playerName,
            avatar,
          });
          setProfile({ playerName, avatar });
          window.history.replaceState({}, '', `/?room=${res.data.roomCode}`);
        }
      );
  };

  const handleLeaveRoom = () => {
    if (settingsFlushTimerRef.current) {
      clearTimeout(settingsFlushTimerRef.current);
      settingsFlushTimerRef.current = null;
    }
    pendingSettingsPatchRef.current = {};
    optimisticSettingsRef.current = null;
    inFlightSettingsRef.current = 0;
    getSocket().emit('room:leave');
    clearSession();
    podiumAudio.stopAll();
    sessionReplacedRef.current = false;
    setSessionReplaced(false);
    setRoom(null);
    setFeedback(null);
    window.history.replaceState({}, '', '/');
  };

  const flushPendingSettings = useCallback(
    (onDone?: () => void) => {
      if (settingsFlushTimerRef.current) {
        clearTimeout(settingsFlushTimerRef.current);
        settingsFlushTimerRef.current = null;
      }
      const patchToSend = pendingSettingsPatchRef.current;
      if (Object.keys(patchToSend).length === 0) {
        onDone?.();
        return;
      }
      pendingSettingsPatchRef.current = {};
      inFlightSettingsRef.current += 1;

      getSocket().emit('room:settings', patchToSend, (res: RoomActionAck) => {
        inFlightSettingsRef.current = Math.max(0, inFlightSettingsRef.current - 1);
        if (inFlightSettingsRef.current === 0 && !settingsFlushTimerRef.current) {
          optimisticSettingsRef.current = null;
        }
        if (!res.ok && res.error) pushToast('error', res.error);
        onDone?.();
      });
    },
    [pushToast]
  );

  const handleUpdateSettings = (patch: Partial<RoomSettings>) => {
    // Accumulate rapid clicks cleanly so UI updates in 0ms and never flickers back to stale broadcasts
    optimisticSettingsRef.current = {
      ...(optimisticSettingsRef.current ?? {}),
      ...patch,
    };
    pendingSettingsPatchRef.current = {
      ...pendingSettingsPatchRef.current,
      ...patch,
    };

    setRoom((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        settings: { ...prev.settings, ...patch },
      };
    });

    if (settingsFlushTimerRef.current) {
      clearTimeout(settingsFlushTimerRef.current);
    }
    settingsFlushTimerRef.current = setTimeout(() => {
      settingsFlushTimerRef.current = null;
      flushPendingSettings();
    }, 45);
  };

  const handleStartGame = () => {
    setStarting(true);
    setError(null);
    const emitStart = () => {
      getSocket()
        .timeout(15_000)
        .emit('room:start', (err: Error | null, res?: RoomActionAck) => {
          if (err || !res?.ok) {
            setStarting(false);
            setError(
              err
                ? 'Serverul nu a răspuns la timp. Încearcă din nou.'
                : res?.error || 'Nu s-a putut porni jocul.'
            );
          }
        });
    };

    // Ensure any coalesced rapid click is applied on the server BEFORE starting the match
    flushPendingSettings(emitStart);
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

  const handleSubmitYear = (year: number) => {
    getSocket().emit('game:year', { year }, (res: RoomActionAck) => {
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

  const handleKickPlayer = (targetPlayerId: string) => {
    getSocket().emit('room:kick', { targetPlayerId }, (res: RoomActionAck) => {
      if (!res?.ok && res?.error) pushToast('error', res.error);
    });
  };

  const handleGiveUp = () => {
    getSocket().emit('game:give-up', (res: RoomActionAck) => {
      if (!res?.ok && res?.error) pushToast('error', res.error);
    });
  };

  const handleTakeOverHere = () => {
    const saved = loadSession();
    if (!saved) {
      sessionReplacedRef.current = false;
      setSessionReplaced(false);
      return;
    }
    setLoading(true);
    getSocket()
      .timeout(10_000)
      .emit(
        'room:reconnect',
        { roomCode: saved.roomCode, sessionToken: saved.sessionToken },
        (err: Error | null, res?: RoomActionAck<JoinSuccessData>) => {
          setLoading(false);
          if (err) {
            pushToast('error', 'Conexiunea a durat prea mult. Încearcă din nou.');
            return;
          }
          if (!res?.ok) {
            clearSession();
            sessionReplacedRef.current = false;
            setSessionReplaced(false);
            window.history.replaceState({}, '', '/');
            pushToast('error', res?.error || 'Camera s-a închis.');
          }
        }
      );
  };

  if (sessionReplaced) {
    return (
      <div className="bg-royal-velvet flex min-h-[100dvh] flex-col items-center justify-center px-4">
        <div className="card-royal-glow w-full max-w-sm rounded-3xl p-6 text-center">
          <h2 className="font-royal text-lg font-extrabold tracking-wider text-gold-24k">
            SESIUNE MUTATĂ
          </h2>
          <p className="mt-2 text-sm text-[#E6D5A9]/80">
            Ești conectat deja în alt tab. Poți juca dintr-un singur tab odată.
          </p>
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={handleTakeOverHere}
              className="btn-gold-24k w-full rounded-2xl py-3.5 text-sm font-extrabold uppercase tracking-widest"
            >
              {loading ? 'Se reconectează...' : 'Preia aici'}
            </button>
            <button
              type="button"
              onClick={() => {
                sessionReplacedRef.current = false;
                setSessionReplaced(false);
                window.history.replaceState({}, '', '/');
              }}
              className="w-full rounded-2xl border border-white/12 bg-black/35 py-3 text-xs font-bold text-[#C8B998] hover:text-white"
            >
              Înapoi acasă
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-royal-velvet relative min-h-[100dvh] w-full overflow-x-hidden">
      {/* Always-mounted Audio Engine for multiplayer rooms — never stops when Host guesses! */}
      {room && <PersistentAudio room={room} />}

      {/* Render Cold-Start / Reconnecting Pill */}
      <AnimatePresence>
        {showWakeBanner && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed inset-x-0 top-safe-3 z-50 flex justify-center px-4 pointer-events-none"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F5C542]/45 bg-[#160D28]/95 px-4 py-1.5 text-xs font-bold text-[#FCE38A] shadow-xl backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-[#F5C542] animate-ping" />
              Se conectează la masa regală...
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live Royal Toast Notifications */}
      <div className="pointer-events-none fixed inset-x-0 top-safe-14 z-40 flex flex-col items-center gap-1.5 px-4">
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
        homeView === 'daily' ? (
          <DailyChallengeScreen
            playerName={profile.playerName}
            avatar={profile.avatar}
            onBack={() => {
              setHomeView('home');
              refreshDailyBadge();
            }}
          />
        ) : (
          <HomeScreen
            initialName={profile.playerName}
            initialAvatar={profile.avatar}
            initialRoomCode={urlRoomCode}
            dailyAlreadyPlayed={dailyAlreadyPlayed}
            dailyStreak={dailyStreak}
            loading={loading}
            error={error}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onOpenDaily={(playerName, avatar) => {
              if (playerName) {
                saveProfile(playerName, avatar);
                setProfile({ playerName, avatar });
              } else {
                setProfile((p) => ({ ...p, avatar }));
              }
              setHomeView('daily');
            }}
          />
        )
      ) : room.phase === 'lobby' ? (
        <LobbyScreen
          room={room}
          playlists={playlists}
          starting={starting}
          error={error}
          onUpdateSettings={handleUpdateSettings}
          onStartGame={handleStartGame}
          onLeaveRoom={handleLeaveRoom}
          onKickPlayer={handleKickPlayer}
        />
      ) : room.phase === 'countdown' || room.phase === 'playing' ? (
        <GameScreen
          room={room}
          clockOffsetMs={clockOffsetMs}
          feedback={feedback}
          onSubmitGuess={handleSubmitGuess}
          onUsePowerUp={handleUsePowerUp}
          onSubmitOption={handleSubmitOption}
          onSubmitYear={handleSubmitYear}
          onGiveUp={handleGiveUp}
          onEndGame={handleReturnLobby}
        />
      ) : room.phase === 'reveal' ? (
        <RevealScreen
          room={room}
          clockOffsetMs={clockOffsetMs}
          onNextRound={handleNextRound}
          onEndGame={handleReturnLobby}
        />
      ) : (
        <PodiumScreen
          room={room}
          onPlayAgain={handleStartGame}
          onReturnLobby={handleReturnLobby}
        />
      )}

      {/* Floating discreet red Report Problem button (always bottom-right, hidden only during 3-2-1 countdown) */}
      {(() => {
        const selfPlayer = room?.players.find((p) => p.id === room.selfPlayerId);
        const reportContext: ReportContextSnapshot = !room
          ? {
              contextScreen: homeView === 'daily' ? 'daily' : 'home',
              reporterName: profile.playerName || undefined,
            }
          : {
              contextScreen:
                room.phase === 'lobby'
                  ? 'lobby'
                  : room.phase === 'podium'
                    ? 'podium'
                    : room.phase === 'reveal'
                      ? 'reveal'
                      : 'playing',
              roomCode: room.code,
              roundNumber: room.round?.roundNumber,
              songTitle: room.phase === 'reveal' ? room.reveal?.songTitle : undefined,
              songArtist: room.phase === 'reveal' ? room.reveal?.artistDisplay : undefined,
              reporterName: selfPlayer?.name || profile.playerName || undefined,
            };
        return (
          <ReportProblemButton
            context={reportContext}
            hideTrigger={room?.phase === 'countdown'}
          />
        );
      })()}
    </div>
  );
}
