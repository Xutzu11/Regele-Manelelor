# Regele Manelelor

A mobile-first, real-time Romanian multiplayer music guessing party game — plus a daily single-player challenge (**Maneaua Zilei**). Players listen to 30-second previews of manele tracks, race to identify the song, artist, or release year, and deploy tactical power-ups to claim the crown.

---

## How the Game Works

### Multiplayer Rooms
Create a room with a 4-character code, invite link, or scannable QR code. Before starting, the host chooses:
- **Playlists & Albums:** Full catalog (~8,700+ curated tracks), decades (90s–2020s), thematic playlists (Nuntă, Club, Lăutărești, Trapanele, Duete, Dragoste), or specific artists (multi-select supported).
- **Difficulty:** `Hituri` (top weighted hits), `Mediu`, or `Toate`.
- **Rounds:** `5`, `10`, `20`, or `30` rounds — the final round is always **Runda de Aur (×2 points)**.
- **Audio Mode:**
  - **Mod Boxă (Party / Speaker):** Only the host's device plays music (e.g., on a Bluetooth speaker). Playback keeps running even after the host guesses correctly so everyone else finishes the round.
  - **Mod Online (Remote):** Synchronized playback on every player's phone.

### Game Modes
1. **Simplu** — Pick the song title from 4 choices (plus a safe *Nu știu* pass). Wrong choices carry a `−30%` penalty (score floor `0`); votes are revealed after each round. Includes 2 power-ups (**Doi Ași** and **Sechestru**).
2. **Clasic** — Type the song title freely with smart Romanian fuzzy matching. Includes 4 tactical power-ups (2 helpers + 2 sabotages) and no negative-point penalties.
3. **Haotic** — Every round draws a surprise challenge type from a balanced shuffle bag:
   - Classic Song Guess (typing) / 4-Choice Song Guess
   - Classic Artist Guess (typing, accepts any credited artist) / 4-Choice Artist Guess
   - **Adevărat sau Fals** (symmetric `±1×` stake on title, artist, or release year statements + safe *Nu știu* pass)
   - **Ghicește Anul** (1995–2026 slider scored by proximity; guesses stay hidden until Reveal)
   - **Rundă Fulger** (5 seconds of audio, then 10 seconds to pick from 4 choices; no power-ups)

### Power-Ups (*Șmecherii*)
Players receive 2 tokens per 10 rounds (max 1 power-up per round):
- **Doi Ași** *(Simplu)* — Eliminates 2 wrong choices privately (50/50).
- **Patru Ași** *(Clasic)* — Reveals 4 song title choices privately (1 final pick, no point penalty if wrong).
- **La Ureche** *(Clasic)* — Reveals ~45% of the letters in the title privately.
- **Sechestru** *(Simplu, Clasic & Haotic)* — Locks a rival's controls behind iron bars for 10s (stackable across multiple attackers).
- **Taxă de Rege** *(Clasic & Haotic)* — Secretly claims a rival's round points (supports equal splits, transitive chains `C → A → B`, backfires on negative scores in Haotic, and `0 pt` cancellation on cycles).
- **Mahmureală** *(Haotic)* — Blurs text with dizzy multi-vision visuals and real-time Web Audio distortion (lowpass muffle, cavern echo, stereo pan, pitch wobble) for 15s.
- **Fără Număr!** *(Haotic)* — Floods a rival's screen with 10 dedication pop-ups (5 immediately + 5 after 1s) that must be dismissed to answer.

### Maneaua Zilei (Daily Challenge)
One deterministic track per day (Romania timezone) drawn from the weighted Top 400 hits:
- 3-2-1 audio-preloaded countdown followed by a 30-second guessing window.
- Global daily stats (guess rate, average time, Top 5 fastest players), personal **daily streak**, looping 30s reveal preview, and a 1080×1350 PNG **Share Card** (spoiler-free by default with an optional song-reveal toggle).

### Scoring & Tie-Breaking
- Fast guesses earn **500–1,000 base points** based on remaining time, plus **+100** first-guesser bonus and **+50** streak bonus (3+ in a row), doubled in **Runda de Aur**.
- Podium ties are broken deterministically by: **total score → most correct answers → fastest single guess → lowest total guess time**.

---

## Technical Overview

### Stack
- **Monorepo:** npm workspaces (`packages/shared`, `apps/server`, `apps/web`, `scripts/catalog`) written in TypeScript.
- **Backend:** Node.js 22, Fastify 5, Socket.IO 4, Zod, `better-sqlite3` (read-only song catalog cached in RAM), and PostgreSQL (`pg`) for persistent daily leaderboards, admin sessions (`scrypt`), and user reports.
- **Frontend:** React 19, Vite 6, Tailwind CSS v4, Framer Motion, Web Audio API, Canvas 2D (share card generator), installable PWA (Service Worker + iOS/Android safe-area & `visualViewport` support).

### Key Subsystems
- **Romanian Fuzzy Matching Engine (`packages/shared/src/fuzzy.ts`):** Diacritic folding, parenthetical cleanup, repeated-letter collapsing, Romanian texting phonetics (`tz`, `sh`, `k`), number normalization including feminine/plural inflections (`2`/`doi`/`două`, `1000`/`mie`/`mii`), Damerau-Levenshtein + weighted content-word scoring, artist-instead-of-title detection, and near-miss *"Ești aproape!"* feedback.
- **Audio Pipeline (`apps/server/src/services/audioResolver.ts`, `apps/web/src/lib/`):** Streams official 30s previews directly from Deezer (primary) with validated iTunes RO fallback and in-flight request deduplication (no hosted MP3s). Uses a single shared `AudioContext` across synthesized SFX, a procedural 124 BPM Web Audio taraf podium anthem (`podiumAudio.ts`), and real-time `Mahmureală` DSP (with `AudioBufferSourceNode` handoff on Apple WebKit/iOS to avoid Safari's `createMediaElementSource` bug).
- **Resilient Mobile Realtime (`apps/web/src/hooks/useGameSession.ts`):** Optimistic coalesced lobby settings updates, session-token reconnection, single-tab session takeover protection, and `visibilitychange`/`pageshow` `room:sync` wake-up checks to recover instantly from frozen mobile sockets.

### Project Layout
```text
├── packages/shared/       # Shared Zod schemas, types, avatar system, Romanian fuzzy matcher
├── apps/server/src/
│   ├── db/                # SQLite catalog cache, artist weights, Postgres/SQLite daily & admin stores
│   ├── game/              # RoomManager, GameRoom, taxSettlement, roundHelpers, DailyChallengeService
│   ├── http/ & routes/    # Security headers, cookies, rate limiters, Daily & Admin REST routes
│   ├── services/          # Deezer + iTunes AudioPreviewResolver
│   └── socket/            # Socket.IO room & gameplay event handlers
├── apps/web/src/
│   ├── components/        # Screens (Home, Lobby, Game, Reveal, Podium, Daily, Admin) + subcomponents
│   ├── hooks/             # useGameSession, useVisualViewport, useDailyLoopAudio, usePwaInstall
│   └── lib/               # Web Audio engines, Canvas share card renderer, streak & formatters
└── scripts/catalog/       # Offline Deezer/iTunes ingestion & AI enrichment pipeline
```

### Local Development & Tests
```bash
npm install
npm run dev        # Start Fastify server (:3000) + Vite dev server (:5173)
npm run build      # Type-check & build shared, server, and web
npm test           # Run shared fuzzy + server GameRoom/Daily/Admin test suites
npm run verify:e2e # Run live 2-client Socket.IO & audio preview E2E verification
```
