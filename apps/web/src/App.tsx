import { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { PersistentAudio } from './components/PersistentAudio.js';
import { HomeScreen } from './components/HomeScreen.js';
import { LobbyScreen } from './components/LobbyScreen.js';
import { PartyIntroScreen } from './components/PartyIntroScreen.js';
import { GameScreen } from './components/GameScreen.js';
import { RevealScreen } from './components/RevealScreen.js';
import { PartyRevealScreen } from './components/PartyRevealScreen.js';
import { PodiumScreen } from './components/PodiumScreen.js';
import { PartyPodiumScreen } from './components/PartyPodiumScreen.js';
import { DailyChallengeScreen } from './components/DailyChallengeScreen.js';
import type { DailyCalendarSelection } from './components/daily/DailyCalendarModal.js';
import { ReportProblemButton, type ReportContextSnapshot } from './components/ReportProblemButton.js';
import { AdminPanel } from './components/AdminPanel.js';
import { useVisualViewport } from './hooks/useVisualViewport.js';
import { useGameSession } from './hooks/useGameSession.js';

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
  useVisualViewport();
  const [homeView, setHomeView] = useState<'home' | 'daily'>('home');
  const [dailyInitialSelection, setDailyInitialSelection] =
    useState<DailyCalendarSelection | null>(null);
  const [dailyHideReport, setDailyHideReport] = useState(false);
  const [dailyReportSong, setDailyReportSong] = useState<{ title: string; artist: string } | null>(
    null
  );
  const game = useGameSession();
  const { room, profile, refreshDailyBadge } = game;

  const handleBackFromDaily = useCallback(() => {
    setDailyHideReport(false);
    setDailyReportSong(null);
    setDailyInitialSelection(null);
    setHomeView('home');
    refreshDailyBadge();
  }, [refreshDailyBadge]);

  if (game.sessionReplaced) {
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
              disabled={game.loading}
              onClick={game.handleTakeOverHere}
              className="btn-gold-24k w-full rounded-2xl py-3.5 text-sm font-extrabold uppercase tracking-widest"
            >
              {game.loading ? 'Se reconectează...' : 'Preia aici'}
            </button>
            <button
              type="button"
              onClick={game.dismissSessionReplaced}
              className="w-full rounded-2xl border border-white/12 bg-black/35 py-3 text-xs font-bold text-[#C8B998] hover:text-white"
            >
              Înapoi acasă
            </button>
          </div>
        </div>
      </div>
    );
  }

  const selfPlayer = room?.players.find((p) => p.id === room.selfPlayerId);
  const hasActiveSabotagePill = Boolean(
    room?.phase === 'playing' &&
      selfPlayer &&
      !selfPlayer.hasGuessedCurrent &&
      !selfPlayer.lockedOutCurrent &&
      ((selfPlayer.hangoverUntil && selfPlayer.hangoverUntil > Date.now() + game.clockOffsetMs) ||
        (room.privateState.spamBursts && room.privateState.spamBursts.length > 0))
  );
  const reportContext: ReportContextSnapshot = !room
    ? {
        contextScreen: homeView === 'daily' ? 'daily' : 'home',
        songTitle: homeView === 'daily' ? dailyReportSong?.title : undefined,
        songArtist: homeView === 'daily' ? dailyReportSong?.artist : undefined,
        reporterName: profile.playerName || undefined,
      }
    : {
        contextScreen:
          room.phase === 'lobby' || room.phase === 'party_intro'
            ? 'lobby'
            : room.phase === 'podium'
              ? 'podium'
              : room.phase === 'reveal'
                ? 'reveal'
                : 'playing',
        roomCode: room.code,
        roundNumber: room.round?.roundNumber,
        songTitle:
          room.phase === 'reveal' && !room.reveal?.rouletteReveal
            ? room.reveal?.songTitle
            : undefined,
        songArtist:
          room.phase === 'reveal' && !room.reveal?.rouletteReveal
            ? room.reveal?.artistDisplay
            : undefined,
        reporterName: selfPlayer?.name || profile.playerName || undefined,
      };

  return (
    <div className="app-viewport-shell bg-royal-velvet relative min-h-[100dvh] w-full overflow-x-hidden">
      {/* Always-mounted Audio Engine for multiplayer rooms */}
      {room && <PersistentAudio room={room} />}

      {/* Reconnecting Banner */}
      <AnimatePresence>
        {game.showWakeBanner && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            style={{ top: 'calc(var(--vv-top, 0px) + var(--sat) + 0.75rem)' }}
            className="fixed inset-x-0 z-50 flex justify-center px-4 pointer-events-none"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F5C542]/45 bg-[#160D28]/95 px-4 py-1.5 text-xs font-bold text-[#FCE38A] shadow-xl backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-[#F5C542] animate-ping" />
              Se reconectează...
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live Royal Toast Notifications (slides cleanly below sabotage pills so they never overlap) */}
      <div
        style={{
          top: hasActiveSabotagePill
            ? 'calc(var(--vv-top, 0px) + var(--sat) + 5.75rem)'
            : 'calc(var(--vv-top, 0px) + var(--sat) + 3.5rem)',
        }}
        className="pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center gap-1.5 px-4 transition-[top] duration-200"
      >
        <AnimatePresence>
          {game.toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.94 }}
              className={`max-w-sm rounded-full border px-4 py-1.5 text-center text-xs font-extrabold shadow-xl backdrop-blur-md ${
                t.type === 'freeze'
                  ? 'border-slate-300/45 bg-[#191D28]/95 text-slate-100'
                  : t.type === 'hangover'
                    ? 'border-purple-400/55 bg-[#23103A]/95 text-purple-100'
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
            initialSelection={dailyInitialSelection}
            onHideReportChange={setDailyHideReport}
            onActiveSongChange={setDailyReportSong}
            onBack={handleBackFromDaily}
          />
        ) : (
          <HomeScreen
            initialName={profile.playerName}
            initialAvatar={profile.avatar}
            initialRoomCode={game.initialUrlRoomCode}
            dailyAlreadyPlayed={game.dailyAlreadyPlayed}
            dailyStreak={game.dailyStreak}
            loading={game.loading}
            error={game.error}
            onCreateRoom={game.handleCreateRoom}
            onJoinRoom={game.handleJoinRoom}
            onOpenDaily={(playerName, avatar, selection) => {
              if (playerName) game.updateProfile(playerName, avatar);
              setDailyInitialSelection(selection ?? null);
              setHomeView('daily');
            }}
          />
        )
      ) : room.phase === 'lobby' ? (
        <LobbyScreen
          room={room}
          playlists={game.playlists}
          starting={game.starting}
          error={game.error}
          onUpdateSettings={game.handleUpdateSettings}
          onStartGame={game.handleStartGame}
          onLeaveRoom={game.handleLeaveRoom}
          onKickPlayer={game.handleKickPlayer}
        />
      ) : room.phase === 'party_intro' ? (
        <PartyIntroScreen
          room={room}
          clockOffsetMs={game.clockOffsetMs}
          onStartRounds={game.handleStartPartyIntro}
          onEndGame={game.handleReturnLobby}
        />
      ) : room.phase === 'countdown' || room.phase === 'playing' ? (
        <GameScreen
          room={room}
          clockOffsetMs={game.clockOffsetMs}
          feedback={game.feedback}
          onSubmitGuess={game.handleSubmitGuess}
          onUsePowerUp={game.handleUsePowerUp}
          onSubmitOption={game.handleSubmitOption}
          onSubmitYear={game.handleSubmitYear}
          onSubmitRating={game.handleSubmitRating}
          onGiveUp={game.handleGiveUp}
          onEndGame={game.handleReturnLobby}
        />
      ) : room.phase === 'reveal' ? (
        room.reveal?.partyReveal ? (
          <PartyRevealScreen
            room={room}
            onDistributeSips={game.handleDistributeSips}
            onSkipSips={game.handleSkipPartySips}
            onNextRound={game.handleNextRound}
            onEndGame={game.handleReturnLobby}
          />
        ) : (
          <RevealScreen
            room={room}
            clockOffsetMs={game.clockOffsetMs}
            onNextRound={game.handleNextRound}
            onEndGame={game.handleReturnLobby}
          />
        )
      ) : room.podium?.partySummary ? (
        <PartyPodiumScreen
          room={room}
          starting={game.starting}
          error={game.error}
          onAdvanceFinale={game.handleAdvancePartyFinale}
          onPlayAgain={game.handleStartGame}
          onReturnLobby={game.handleReturnLobby}
        />
      ) : (
        <PodiumScreen
          room={room}
          starting={game.starting}
          error={game.error}
          onPlayAgain={game.handleStartGame}
          onReturnLobby={game.handleReturnLobby}
        />
      )}

      <ReportProblemButton
        context={reportContext}
        hideTrigger={
          room?.phase === 'countdown' ||
          room?.phase === 'party_intro' ||
          (!room && homeView === 'daily' && dailyHideReport)
        }
      />
    </div>
  );
}
