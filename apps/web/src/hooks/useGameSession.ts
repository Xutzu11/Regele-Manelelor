import { useCallback, useEffect, useRef, useState } from 'react';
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
} from '../lib/socket.js';
import { podiumAudio } from '../lib/podiumAudio.js';
import { unlockMobileAudio } from '../lib/audioUnlock.js';
import { hangoverAudio } from '../lib/hangoverAudio.js';
import { sfx } from '../lib/sfx.js';
import { getActiveDailyStreak, recordDailyOutcome } from '../lib/dailyStreak.js';

export interface RoomToast {
  id: number;
  type: 'info' | 'freeze' | 'hangover' | 'guess' | 'error';
  text: string;
}

export function useGameSession() {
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
  const [dailyAlreadyPlayed, setDailyAlreadyPlayed] = useState(false);
  const [dailyStreak, setDailyStreak] = useState(() => getActiveDailyStreak().currentStreak);
  const [profile, setProfile] = useState(() => loadSavedProfile());

  const sessionReplacedRef = useRef(false);
  const verifyConnectionRef = useRef<(() => void) | null>(null);
  const pendingSettingsPatchRef = useRef<Partial<RoomSettings>>({});
  const optimisticSettingsRef = useRef<Partial<RoomSettings> | null>(null);
  const settingsFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightSettingsRef = useRef(0);

  const initialUrlRoomCodeRef = useRef<string>(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('room')?.toUpperCase() || ''
      : ''
  );

  const pushToast = useCallback((type: RoomToast['type'], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const refreshDailyBadge = useCallback(() => {
    setDailyStreak(getActiveDailyStreak().currentStreak);
    fetch('/api/daily/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: DailyStatusResponse | null) => {
        if (!data) return;
        setDailyAlreadyPlayed(Boolean(data.alreadyPlayed));
        if (data.alreadyPlayed && data.result) {
          const updated = recordDailyOutcome(data.result.dateKey, data.result.attempt.guessed);
          setDailyStreak(updated.currentStreak);
        } else {
          setDailyStreak(getActiveDailyStreak(data.dateKey).currentStreak);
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

  // Unlock mobile <audio> + shared Web Audio context on first user gesture anywhere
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

  useEffect(() => {
    if (socketConnected) {
      setShowWakeBanner(false);
      return;
    }
    const timer = setTimeout(() => setShowWakeBanner(true), 1200);
    return () => clearTimeout(timer);
  }, [socketConnected]);

  // Socket.IO connection, auto-reconnect & mobile zombie-socket wake-up check
  useEffect(() => {
    const socket = getSocket();

    let reconnectInFlight = false;
    let reconnectRetryTimer: ReturnType<typeof setTimeout> | null = null;
    const clearReconnectRetry = () => {
      if (reconnectRetryTimer) {
        clearTimeout(reconnectRetryTimer);
        reconnectRetryTimer = null;
      }
    };

    const onRoomState = (snapshot: PublicRoomSnapshot) => {
      clearReconnectRetry();
      setClockOffsetMs(snapshot.serverNow - Date.now());
      sessionReplacedRef.current = false;
      setSessionReplaced(false);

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

    const onFeedback = (evaluation: GuessEvaluation) => setFeedback(evaluation);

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
      podiumAudio.stopAll();
      sessionReplacedRef.current = true;
      setRoom(null);
      setFeedback(null);
      setStarting(false);
      setLoading(false);
      setSessionReplaced(true);
    };

    const onDisconnect = () => {
      clearReconnectRetry();
      reconnectInFlight = false;
      if (settingsFlushTimerRef.current) {
        clearTimeout(settingsFlushTimerRef.current);
        settingsFlushTimerRef.current = null;
      }
      pendingSettingsPatchRef.current = {};
      optimisticSettingsRef.current = null;
      inFlightSettingsRef.current = 0;
      setSocketConnected(false);
      setStarting(false);
      setLoading(false);
    };

    const attemptAutoReconnect = () => {
      setSocketConnected(true);
      if (sessionReplacedRef.current || reconnectInFlight) return;
      const saved = loadSession();
      if (!saved) return;
      const currentUrlRoom =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('room')?.toUpperCase() || ''
          : '';
      if (currentUrlRoom && currentUrlRoom !== saved.roomCode) return;

      clearReconnectRetry();
      reconnectInFlight = true;
      socket.timeout(6_000).emit(
        'room:reconnect',
        { roomCode: saved.roomCode, sessionToken: saved.sessionToken },
        (err: Error | null, res?: RoomActionAck<JoinSuccessData>) => {
          reconnectInFlight = false;
          if (err) {
            if (socket.connected && !sessionReplacedRef.current && loadSession()) {
              reconnectRetryTimer = setTimeout(attemptAutoReconnect, 1_500);
            }
            return;
          }
          if (!res?.ok) {
            clearSession();
            if (currentUrlRoom === saved.roomCode) {
              window.history.replaceState({}, '', '/');
            }
          }
        }
      );
    };

    let syncInFlight = false;
    let lastSyncCheckAt = 0;
    const verifyConnectionOnResume = () => {
      if (document.visibilityState === 'hidden' || sessionReplacedRef.current) return;
      const now = Date.now();
      if (syncInFlight || now - lastSyncCheckAt < 1200) return;
      lastSyncCheckAt = now;

      if (!socket.connected) {
        socket.connect();
        return;
      }

      syncInFlight = true;
      socket.timeout(2500).emit(
        'room:sync',
        (err: Error | null, res?: { ok: boolean; inRoom: boolean }) => {
          syncInFlight = false;
          if (err) {
            setSocketConnected(false);
            socket.disconnect().connect();
            return;
          }
          if (res && !res.inRoom && loadSession()) {
            attemptAutoReconnect();
          }
        }
      );
    };
    verifyConnectionRef.current = verifyConnectionOnResume;

    const onStorageSync = (e: StorageEvent) => {
      if (e.key === 'regele_manelelor_session_v1' && !e.newValue && sessionReplacedRef.current) {
        sessionReplacedRef.current = false;
        setSessionReplaced(false);
        window.history.replaceState({}, '', '/');
      }
    };

    window.addEventListener('storage', onStorageSync);
    document.addEventListener('visibilitychange', verifyConnectionOnResume);
    window.addEventListener('pageshow', verifyConnectionOnResume);
    window.addEventListener('online', verifyConnectionOnResume);

    socket.on('room:state', onRoomState);
    socket.on('room:toast', onToast);
    socket.on('guess:feedback', onFeedback);
    socket.on('room:kicked', onKicked);
    socket.on('room:session-replaced', onSessionReplaced);
    socket.on('disconnect', onDisconnect);
    socket.on('connect', attemptAutoReconnect);

    if (socket.connected) attemptAutoReconnect();

    return () => {
      clearReconnectRetry();
      verifyConnectionRef.current = null;
      window.removeEventListener('storage', onStorageSync);
      document.removeEventListener('visibilitychange', verifyConnectionOnResume);
      window.removeEventListener('pageshow', verifyConnectionOnResume);
      window.removeEventListener('online', verifyConnectionOnResume);
      socket.off('room:state', onRoomState);
      socket.off('room:toast', onToast);
      socket.off('guess:feedback', onFeedback);
      socket.off('room:kicked', onKicked);
      socket.off('room:session-replaced', onSessionReplaced);
      socket.off('disconnect', onDisconnect);
      socket.off('connect', attemptAutoReconnect);
    };
  }, [pushToast]);

  // Stale-phase watchdog: if a timed phase stays past its server deadline (e.g. half-open mobile
  // WebSocket stuck at 0s), proactively sync or recycle the socket instead of waiting on pingTimeout.
  useEffect(() => {
    if (!room || sessionReplaced) return;
    let deadlineMs: number | null = null;
    let graceMs = 3_500;

    if (room.phase === 'countdown' && room.round?.countdownEndsAt) {
      deadlineMs = room.round.countdownEndsAt;
      graceMs = 2_800;
    } else if (room.phase === 'playing' && room.round?.endsAt) {
      deadlineMs = room.round.endsAt;
      const isAiRound =
        room.round.roundType === 'lyric_complete' ||
        room.round.roundType === 'bluff_lyric' ||
        room.round.roundType === 'bluff_title';
      graceMs = isAiRound ? 9_000 : 3_500;
    } else if (
      room.phase === 'reveal' &&
      room.reveal &&
      !room.reveal.manualAdvance &&
      room.reveal.nextRoundAt
    ) {
      deadlineMs = room.reveal.nextRoundAt;
      graceMs = 5_000;
    }

    if (deadlineMs === null) return;

    const syncedNow = Date.now() + clockOffsetMs;
    const initialDelay = Math.max(500, deadlineMs + graceMs - syncedNow);
    let repeatId: ReturnType<typeof setInterval> | null = null;

    const triggerSync = () => verifyConnectionRef.current?.();
    const startTimer = setTimeout(() => {
      triggerSync();
      repeatId = setInterval(triggerSync, 4_500);
    }, initialDelay);

    return () => {
      clearTimeout(startTimer);
      if (repeatId) clearInterval(repeatId);
    };
  }, [
    room?.phase,
    room?.round?.roundNumber,
    room?.round?.countdownEndsAt,
    room?.round?.endsAt,
    room?.round?.roundType,
    room?.round?.lyricGrading,
    room?.round?.bluff?.subPhase,
    room?.reveal?.manualAdvance,
    room?.reveal?.nextRoundAt,
    clockOffsetMs,
    sessionReplaced,
  ]);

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

      getSocket()
        .timeout(8_000)
        .emit('room:settings', patchToSend, (err: Error | null, res?: RoomActionAck) => {
          inFlightSettingsRef.current = Math.max(0, inFlightSettingsRef.current - 1);
          if (inFlightSettingsRef.current === 0 && !settingsFlushTimerRef.current) {
            optimisticSettingsRef.current = null;
          }
          if (!err && res && !res.ok && res.error) pushToast('error', res.error);
          onDone?.();
        });
    },
    [pushToast]
  );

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

  const handleUpdateSettings = (patch: Partial<RoomSettings>) => {
    optimisticSettingsRef.current = { ...(optimisticSettingsRef.current ?? {}), ...patch };
    pendingSettingsPatchRef.current = { ...pendingSettingsPatchRef.current, ...patch };
    setRoom((prev) => (prev ? { ...prev, settings: { ...prev.settings, ...patch } } : prev));

    if (settingsFlushTimerRef.current) clearTimeout(settingsFlushTimerRef.current);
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
    flushPendingSettings(emitStart);
  };

  const emitRoomAction = (event: string, payload?: unknown) => {
    const cb = (res?: RoomActionAck) => {
      if (res && !res.ok && res.error) pushToast('error', res.error);
    };
    if (payload !== undefined) {
      getSocket().emit(event, payload, cb);
    } else {
      getSocket().emit(event, cb);
    }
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

  const dismissSessionReplaced = () => {
    sessionReplacedRef.current = false;
    setSessionReplaced(false);
    window.history.replaceState({}, '', '/');
  };

  const updateProfile = (playerName: string, avatar: string) => {
    if (playerName) {
      saveProfile(playerName, avatar);
      setProfile({ playerName, avatar });
    } else {
      setProfile((p) => ({ ...p, avatar }));
    }
  };

  return {
    room,
    playlists,
    loading,
    starting,
    error,
    feedback,
    toasts,
    clockOffsetMs,
    showWakeBanner,
    sessionReplaced,
    dailyAlreadyPlayed,
    dailyStreak,
    profile,
    initialUrlRoomCode: initialUrlRoomCodeRef.current,
    refreshDailyBadge,
    updateProfile,
    handleCreateRoom,
    handleJoinRoom,
    handleLeaveRoom,
    handleUpdateSettings,
    handleStartGame,
    handleTakeOverHere,
    dismissSessionReplaced,
    handleSubmitGuess: (guess: string) => emitRoomAction('game:guess', { guess }),
    handleUsePowerUp: (type: PowerUpType, targetPlayerId?: string) =>
      emitRoomAction('game:powerup', { type, targetPlayerId }),
    handleSubmitOption: (option: string) => emitRoomAction('game:option', { option }),
    handleSubmitYear: (year: number) => emitRoomAction('game:year', { year }),
    handleSubmitRating: (rating: number) => emitRoomAction('game:rating', { rating }),
    handleDistributeSips: (allocations: Array<{ targetPlayerId: string; sips: number }>) =>
      emitRoomAction('party:distribute-sips', { allocations }),
    handleSkipPartySips: () => emitRoomAction('party:skip-sips'),
    handleStartPartyIntro: () => emitRoomAction('party:intro-start'),
    handleAdvancePartyFinale: () => emitRoomAction('party:finale-next'),
    handleNextRound: () => emitRoomAction('room:next-round'),
    handleReturnLobby: () => emitRoomAction('room:return-lobby'),
    handleKickPlayer: (targetPlayerId: string) => emitRoomAction('room:kick', { targetPlayerId }),
    handleGiveUp: () => emitRoomAction('game:give-up'),
  };
}
