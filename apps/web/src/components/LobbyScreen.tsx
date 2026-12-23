import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  CircleHelp,
  Copy,
  Crown,
  Disc3,
  Flame,
  Headphones,
  Hourglass,
  Layers,
  LogOut,
  PartyPopper,
  Play,
  QrCode,
  Scale,
  Star,
  Volume2,
  Wine,
  WineOff,
  X,
  Zap,
} from 'lucide-react';
import {
  computeStartingTokens,
  getMaxPlayersForMode,
  type Difficulty,
  type GameMode,
  type PlaylistSummary,
  type PublicRoomSnapshot,
  type RoomSettings,
  type RoundsCount,
} from '@regele/shared';
import { GoldCrownLogo } from './GoldCrownLogo.js';
import { HowToPlayModal } from './HowToPlayModal.js';
import { PlayerAvatar } from './PlayerAvatar.js';
import { PlaylistIcon } from './RoyalIcons.js';
import { copyTextToClipboard } from '../lib/formatters.js';
import { unlockMobileAudio } from '../lib/audioUnlock.js';
import { sfx } from '../lib/sfx.js';
import { podiumAudio } from '../lib/podiumAudio.js';

interface LobbyScreenProps {
  room: PublicRoomSnapshot;
  playlists: PlaylistSummary[];
  starting: boolean;
  error: string | null;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onKickPlayer: (targetPlayerId: string) => void;
}

const CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'Toate' },
  { id: 'mood', label: 'Tematice' },
  { id: 'era', label: 'Epoci' },
  { id: 'artist', label: 'Artiști' },
];

const GAME_MODES: Array<{
  id: GameMode;
  label: string;
  Icon: typeof Crown;
  description: ReactNode;
}> = [
  {
    id: 'classic',
    label: 'Clasic',
    Icon: Disc3,
    description: (
      <>
        Ghicește <span className="font-bold text-[#FCE38A]">numele piesei</span> și folosește
        strategic <span className="font-bold text-[#FCE38A]">șmecherii</span>.
      </>
    ),
  },
  {
    id: 'chaotic',
    label: 'Suprem',
    Icon: Crown,
    description: (
      <>
        Fiecare rundă e o <span className="font-bold text-[#FCE38A]">surpriză</span>: ghicește{' '}
        <span className="font-bold text-[#FCE38A]">piesa</span>,{' '}
        <span className="font-bold text-[#FCE38A]">artistul</span>,{' '}
        <span className="font-bold text-[#FCE38A]">versul</span> sau{' '}
        <span className="font-bold text-[#FCE38A]">anul</span>.
      </>
    ),
  },
  {
    id: 'party',
    label: 'Party',
    Icon: PartyPopper,
    description: (
      <>
        Runde <span className="font-bold text-[#FCE38A]">muzicale</span> și{' '}
        <span className="font-bold text-[#FCE38A]">sociale</span>:{' '}
        <span className="font-bold text-[#FCE38A]">dă guri</span> și umple{' '}
        <span className="font-bold text-[#FCE38A]">Paharul Regelui</span>!
      </>
    ),
  },
];

export function LobbyScreen({
  room,
  playlists,
  starting,
  error,
  onUpdateSettings,
  onStartGame,
  onLeaveRoom,
  onKickPlayer,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [catFilter, setCatFilter] = useState(() => {
    const slugs = room.settings.playlistSlugs;
    if (!slugs.length || slugs.includes('toate-piesele')) return 'all';
    const first = playlists.find((p) => slugs.includes(p.slug));
    if (!first) return 'all';
    if (first.category === 'artist') return 'artist';
    if (first.category === 'era') return 'era';
    return 'mood';
  });

  const self = room.players.find((p) => p.id === room.selfPlayerId);
  const isHost = Boolean(self?.isHost);
  const { settings } = room;
  const maxPlayers = getMaxPlayersForMode(settings.gameMode ?? 'classic');
  const tooManyPlayers = room.players.length > maxPlayers;

  // Keep non-host players' visible album category tab synced in real time with Host's selection
  useEffect(() => {
    if (isHost) return;
    const slugs = settings.playlistSlugs;
    if (!slugs.length) return;
    if (slugs.includes('toate-piesele')) {
      setCatFilter('all');
      return;
    }
    const first = playlists.find((p) => slugs.includes(p.slug));
    if (!first) return;
    if (first.category === 'artist') setCatFilter('artist');
    else if (first.category === 'era') setCatFilter('era');
    else setCatFilter('mood');
  }, [isHost, settings.playlistSlugs, playlists]);

  const inviteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?room=${room.code}` : '';

  const filteredPlaylists = useMemo(() => {
    return playlists.filter((pl) => {
      if (catFilter === 'all') return pl.slug === 'toate-piesele';
      if (catFilter === 'era') return pl.category === 'era';
      if (catFilter === 'mood') return pl.category === 'mood' || pl.category === 'curated';
      if (catFilter === 'artist') return pl.category === 'artist';
      return false;
    });
  }, [playlists, catFilter]);

  const handleCategoryChange = (nextCat: string) => {
    if (nextCat === catFilter) return;
    setCatFilter(nextCat);
    if (!isHost) return;
    if (nextCat === 'all') {
      onUpdateSettings({ playlistSlugs: ['toate-piesele'] });
    } else {
      onUpdateSettings({ playlistSlugs: [] });
    }
  };

  const togglePlaylist = (slug: string) => {
    if (!isHost) return;
    if (slug === 'toate-piesele') {
      onUpdateSettings({ playlistSlugs: ['toate-piesele'] });
      return;
    }
    const current = settings.playlistSlugs.filter((s) => s !== 'toate-piesele');
    const exists = current.includes(slug);
    const next = exists ? current.filter((s) => s !== slug) : [...current, slug];
    onUpdateSettings({ playlistSlugs: next });
  };

  const handleCopyInvite = async () => {
    // On mobile phones, prefer native Web Share sheet (opens WhatsApp/Messenger in 1 tap!)
    const isTouchMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (isTouchMobile && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Regele Manelelor',
          text: `Hai la Regele Manelelor! Cod cameră: ${room.code}`,
          url: inviteUrl,
        });
        return;
      } catch (err) {
        // User intentionally dismissed the share sheet — do not fall through to copy toast
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    if (await copyTextToClipboard(inviteUrl)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const tokenCount = computeStartingTokens(settings.roundsCount, true);

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col px-4 pb-[calc(var(--sab)+7rem)] pt-safe-3">
      {/* Minimal Top Bar */}
      <div className="mb-4 flex items-center justify-between pr-12">
        <GoldCrownLogo compact />
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHowToPlayOpen(true)}
            title="Cum se joacă?"
            aria-label="Cum se joacă?"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F5C542]/28 bg-black/30 text-[#FCE38A]/85 transition-colors hover:border-[#F5C542]/60 hover:text-[#FFF4C2] active:scale-95"
          >
            <CircleHelp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-black/30 px-3 text-xs font-semibold text-[#C8B998]/80 hover:border-rose-400/40 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Ieși
          </button>
        </div>
      </div>

      <HowToPlayModal open={howToPlayOpen} onClose={() => setHowToPlayOpen(false)} />

      {/* Unified Room Code + Players Card */}
      <div className="card-royal-glow mb-4 rounded-3xl p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#E6D5A9]/60">
              Cod Cameră
            </span>
            <div className="font-royal text-3xl font-black leading-tight tracking-[0.24em] text-gold-24k">
              {room.code}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQr((s) => !s)}
              className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-all active:scale-95 ${
                showQr
                  ? 'border-[#F5C542] bg-[#F5C542]/25 text-[#FCE38A]'
                  : 'border-[#F5C542]/30 bg-black/35 text-[#FCE38A]'
              }`}
            >
              <QrCode className="h-4 w-4" />
              QR
            </button>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-[#F5C542]/30 bg-black/35 px-3 text-xs font-bold text-[#FCE38A] active:scale-95"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copiat' : 'Invită'}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {showQr && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="mt-3.5 flex flex-col items-center rounded-2xl border border-[#F5C542]/25 bg-black/45 p-3.5">
                <div className="rounded-xl bg-white p-2.5">
                  <QRCodeSVG value={inviteUrl} size={156} bgColor="#FFFFFF" fgColor="#12091E" />
                </div>
                <p className="mt-2 text-[11px] text-[#E6D5A9]/75">
                  Scanează cu telefonul pentru a intra direct.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Compact Players Strip */}
        <div className="mt-3.5 border-t border-[#F5C542]/15 pt-3">
          <div className="mb-2 flex items-center justify-between text-[11px] font-bold">
            <span className="uppercase tracking-wider text-[#E6D5A9]/70">Jucători</span>
            <span
              className={`tabular-nums ${
                tooManyPlayers ? 'text-rose-300' : 'text-[#FCE38A]/80'
              }`}
            >
              {room.players.length}/{maxPlayers}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {room.players.map((p) => (
              <span
                key={p.id}
                className={`inline-flex items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-2.5 text-xs font-bold ${
                  p.id === room.selfPlayerId
                    ? 'border-[#F5C542]/55 bg-[#F5C542]/15 text-[#FCE38A]'
                    : !p.isConnected
                      ? 'border-rose-400/30 bg-rose-950/30 text-[#C8B998]/60'
                      : 'border-white/10 bg-black/35 text-[#FBF7EE]'
                }`}
              >
                <PlayerAvatar avatar={p.avatar} size={24} />
                <span>{p.name}</span>
                {p.isHost && <Star className="h-3 w-3 fill-[#F5C542] text-[#F5C542]" />}
                {isHost && !p.isHost && (
                  <button
                    type="button"
                    onClick={() => onKickPlayer(p.id)}
                    title={`Scoate pe ${p.name}`}
                    className={`ml-0.5 rounded-full p-0.5 transition-colors ${
                      !p.isConnected
                        ? 'text-rose-300 hover:bg-rose-500/25'
                        : 'text-[#C8B998]/45 hover:bg-white/10 hover:text-rose-300'
                    }`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Streamlined Settings Card (Only Essentials) */}
      <div className="card-royal mb-4 rounded-3xl p-4 space-y-4">
        {/* Row 0: Game Mode Selector (Clasic / Suprem / Party) + Integrated Caption & Party Toggle */}
        <div>
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#E6D5A9]/75">
            Mod Joc
          </span>
          <div className="rounded-xl border border-white/8 bg-black/40 p-1">
            <div className="grid grid-cols-3 gap-1">
              {GAME_MODES.map(({ id, label, Icon }) => {
                const active = (settings.gameMode ?? 'classic') === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ gameMode: id })}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-bold transition-all ${
                      active
                        ? 'border border-[#F5C542]/50 bg-[#F5C542]/22 text-[#FCE38A]'
                        : 'text-[#C8B998]/70 hover:text-[#FBF7EE]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {label}
                  </button>
                );
              })}
            </div>
            <div
              className={`mt-1 flex min-h-[2.75rem] items-center border-t border-white/[0.06] px-2 py-1.5 ${
                settings.gameMode === 'party' ? 'justify-between gap-2.5' : 'justify-center'
              }`}
            >
              <p
                className={`font-medium leading-snug text-[#D8C9A4]/75 ${
                  settings.gameMode === 'party'
                    ? 'text-left text-[11px] sm:text-xs'
                    : 'text-center text-[11.5px] sm:text-xs text-balance'
                }`}
              >
                {settings.gameMode === 'party' && settings.partyDrinking === false ? (
                  <>
                    Distracție la masă cu runde{' '}
                    <span className="font-bold text-[#FCE38A]">muzicale</span> și{' '}
                    <span className="font-bold text-[#FCE38A]">sociale</span>,{' '}
                    <span className="font-bold text-[#FCE38A]">fără alcool</span>.
                  </>
                ) : (
                  (
                    GAME_MODES.find((m) => m.id === (settings.gameMode ?? 'classic')) ??
                    GAME_MODES[0]
                  ).description
                )}
              </p>
              {settings.gameMode === 'party' && (
                <div
                  role="group"
                  aria-label="Cu alcool sau fără alcool"
                  className="relative grid shrink-0 grid-cols-2 rounded-xl border border-white/10 bg-black/55 p-0.5"
                >
                  <motion.span
                    aria-hidden="true"
                    initial={false}
                    animate={{ x: settings.partyDrinking !== false ? 0 : '100%' }}
                    transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                    className={`pointer-events-none absolute top-0.5 left-0.5 h-[calc(100%-4px)] w-[calc(50%-2px)] rounded-[10px] border shadow-sm transition-colors duration-200 ${
                      settings.partyDrinking !== false
                        ? 'border-[#F5C542]/55 bg-[#F5C542]/24 shadow-[#F5C542]/20'
                        : 'border-emerald-400/50 bg-emerald-500/20 shadow-emerald-400/15'
                    }`}
                  />
                  <button
                    type="button"
                    disabled={!isHost}
                    title="Cu alcool"
                    aria-label="Cu alcool"
                    aria-pressed={settings.partyDrinking !== false}
                    onClick={() => onUpdateSettings({ partyDrinking: true })}
                    className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-[10px] transition-colors ${
                      settings.partyDrinking !== false
                        ? 'text-[#FCE38A]'
                        : 'text-[#C8B998]/45 hover:text-[#FBF7EE]'
                    }`}
                  >
                    <Wine className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={!isHost}
                    title="Fără alcool"
                    aria-label="Fără alcool"
                    aria-pressed={settings.partyDrinking === false}
                    onClick={() => onUpdateSettings({ partyDrinking: false })}
                    className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-[10px] transition-colors ${
                      settings.partyDrinking === false
                        ? 'text-emerald-300'
                        : 'text-[#C8B998]/45 hover:text-[#FBF7EE]'
                    }`}
                  >
                    <WineOff className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 1: Rounds + Audio Mode */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#E6D5A9]/75">
                Runde
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#F5C542]/85">
                <Zap className="h-3 w-3 text-[#F5C542]" />
                {tokenCount} {tokenCount === 1 ? 'șmecherie' : 'șmecherii'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/40 p-1 border border-white/8">
              {([5, 10, 20, 30] as RoundsCount[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onUpdateSettings({ roundsCount: r })}
                  className={`rounded-lg py-2.5 text-sm font-extrabold transition-all ${
                    settings.roundsCount === r
                      ? 'bg-[#F5C542]/22 text-[#FCE38A] border border-[#F5C542]/50'
                      : 'text-[#C8B998]/70 hover:text-[#FBF7EE]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#E6D5A9]/75">
                Muzică
              </span>
              <span className="text-[11px] text-[#C8B998]/60">
                {settings.audioMode === 'party' ? 'Doar gazda' : 'Toate telefoanele'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/40 p-1 border border-white/8">
              <button
                type="button"
                disabled={!isHost}
                onClick={() => onUpdateSettings({ audioMode: 'party' })}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-bold transition-all ${
                  settings.audioMode === 'party'
                    ? 'bg-[#F5C542]/22 text-[#FCE38A] border border-[#F5C542]/50'
                    : 'text-[#C8B998]/70 hover:text-[#FBF7EE]'
                }`}
              >
                <Volume2 className="h-4 w-4" />
                Boxă
              </button>
              <button
                type="button"
                disabled={!isHost}
                onClick={() => onUpdateSettings({ audioMode: 'remote' })}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-bold transition-all ${
                  settings.audioMode === 'remote'
                    ? 'bg-[#F5C542]/22 text-[#FCE38A] border border-[#F5C542]/50'
                    : 'text-[#C8B998]/70 hover:text-[#FBF7EE]'
                }`}
              >
                <Headphones className="h-4 w-4" />
                Online
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Difficulty (zero emojis — crisp gold vector icons) */}
        <div>
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#E6D5A9]/75">
            Nivel Piese
          </span>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/40 p-1 border border-white/8">
            {(
              [
                { id: 'hits', label: 'Hituri', Icon: Flame },
                { id: 'medium', label: 'Mediu', Icon: Scale },
                { id: 'all', label: 'Toate', Icon: Layers },
              ] as Array<{ id: Difficulty; label: string; Icon: typeof Flame }>
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                disabled={!isHost}
                onClick={() => onUpdateSettings({ difficulty: id })}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-bold transition-all ${
                  settings.difficulty === id
                    ? 'bg-[#F5C542]/22 text-[#FCE38A] border border-[#F5C542]/50'
                    : 'text-[#C8B998]/70 hover:text-[#FBF7EE]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Album / Playlist Selection */}
        <div className="pt-1">
          <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-[#E6D5A9]/75">
            Album / Playlist
          </span>

          <div className="mb-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleCategoryChange(c.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                  catFilter === c.id
                    ? 'bg-[#F5C542] text-[#140B02]'
                    : 'border border-white/10 bg-black/35 text-[#C8B998]/80'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {catFilter === 'all' ? (
            /* Single full-width royal card for "Toate Piesele" */
            <div className="space-y-2">
              {filteredPlaylists.map((pl) => {
                const selected = settings.playlistSlugs.includes(pl.slug);
                return (
                  <button
                    key={pl.slug}
                    type="button"
                    disabled={!isHost}
                    onClick={() => togglePlaylist(pl.slug)}
                    className={`flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-all ${
                      selected
                        ? 'border-[#F5C542] bg-gradient-to-r from-[#F5C542]/18 via-[#F5C542]/10 to-black/40 shadow-md shadow-[#F5C542]/15'
                        : 'border-white/10 bg-black/35 hover:border-[#F5C542]/40'
                    }`}
                  >
                    <PlaylistIcon slug={pl.slug} name={pl.name} large />
                    <div className="min-w-0 flex-1">
                      <div className="font-royal text-sm sm:text-base font-extrabold tracking-wide text-[#FCE38A]">
                        {pl.name}
                      </div>
                    </div>
                    {selected && (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5C542]/20 text-[#F5C542]">
                        <Check className="h-4 w-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : catFilter === 'artist' ? (
            /* 3-column circular portrait grid so every artist's full name fits without truncation */
            <div className="grid grid-cols-3 gap-2">
              {filteredPlaylists.map((pl) => {
                const selected = settings.playlistSlugs.includes(pl.slug);
                return (
                  <button
                    key={pl.slug}
                    type="button"
                    disabled={!isHost}
                    onClick={() => togglePlaylist(pl.slug)}
                    className={`flex flex-col items-center justify-start rounded-2xl border px-1.5 py-2.5 text-center transition-all ${
                      selected
                        ? 'border-[#F5C542] bg-[#F5C542]/16 shadow-sm shadow-[#F5C542]/20'
                        : 'border-white/8 bg-black/30 hover:border-[#F5C542]/40'
                    }`}
                  >
                    <div className="relative">
                      {pl.coverImageUrl ? (
                        <img
                          src={pl.coverImageUrl}
                          alt={pl.name}
                          loading="lazy"
                          className={`h-14 w-14 sm:h-16 sm:w-16 rounded-full object-cover transition-all ${
                            selected
                              ? 'ring-2 ring-[#F5C542] shadow-[0_0_16px_rgba(245,197,66,0.35)]'
                              : 'border border-[#F5C542]/45'
                          }`}
                        />
                      ) : (
                        <PlaylistIcon slug={pl.slug} name={pl.name} large />
                      )}
                      {selected && (
                        <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#140B02] bg-[#F5C542] text-[#140B02] shadow">
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <span
                      className={`mt-2 w-full text-center text-[11px] sm:text-xs font-bold leading-snug ${
                        selected ? 'text-[#FCE38A]' : 'text-[#FBF7EE]'
                      }`}
                    >
                      {pl.name}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {filteredPlaylists.map((pl) => {
                const selected = settings.playlistSlugs.includes(pl.slug);
                return (
                  <button
                    key={pl.slug}
                    type="button"
                    disabled={!isHost}
                    onClick={() => togglePlaylist(pl.slug)}
                    className={`flex items-center gap-2 rounded-2xl border px-2.5 py-2.5 text-left transition-all ${
                      selected
                        ? 'border-[#F5C542] bg-[#F5C542]/16 shadow-sm shadow-[#F5C542]/15'
                        : 'border-white/8 bg-black/30 hover:border-[#F5C542]/35'
                    }`}
                  >
                    <PlaylistIcon
                      slug={pl.slug}
                      name={pl.name}
                      coverImageUrl={pl.coverImageUrl}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold leading-tight text-[#FBF7EE]">
                        {pl.name}
                      </div>
                    </div>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#F5C542]" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {(error || tooManyPlayers) && (
        <div className="mb-3 rounded-2xl border border-rose-500/40 bg-rose-950/60 px-4 py-2.5 text-center text-xs font-semibold text-rose-200">
          {tooManyPlayers
            ? `Modul Party suportă maxim ${maxPlayers} jucători. Scoate ${room.players.length - maxPlayers} sau schimbă modul!`
            : error}
        </div>
      )}

      {/* Pinned Minimal Bottom CTA */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#F5C542]/15 bg-[#0A0614]/92 px-4 pt-3 pb-safe-3 backdrop-blur-lg">
        <div className="mx-auto max-w-xl">
          {isHost ? (
            <button
              type="button"
              disabled={starting || settings.playlistSlugs.length === 0 || tooManyPlayers}
              onClick={() => {
                unlockMobileAudio();
                sfx.unlock();
                podiumAudio.unlock();
                onStartGame();
              }}
              className="btn-gold-24k flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-sm font-extrabold uppercase tracking-widest"
            >
              <Play className="h-4.5 w-4.5 fill-current" />
              {starting
                ? 'Se încarcă...'
                : settings.playlistSlugs.length === 0
                  ? 'Alege un album'
                  : 'Începe Jocul'}
            </button>
          ) : (
            <div
              onClick={() => {
                unlockMobileAudio();
                sfx.unlock();
                podiumAudio.unlock();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#F5C542]/25 bg-[#150C26]/80 py-3.5 text-xs font-bold uppercase tracking-wider text-[#FCE38A]"
            >
              <Hourglass className="h-4 w-4 animate-pulse text-[#F5C542]" />
              Așteptăm gazda să pornească jocul...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
