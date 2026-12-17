# 👑 Regele Manelelor

Joc multiplayer mobile-first în limba română unde prietenii se întrec să ghicească manele din fragmente audio de 30 de secunde, folosesc power-up-uri tactice și luptă pentru titlul de **Regele Manelelor**.

## ✨ Funcționalități Principale
- **Multiplayer în timp real (WebSockets / Socket.IO):** Camere cu cod de 4 caractere, **Cod QR** și link de invitație, reconectare automată pe telefon dacă blochezi ecranul.
- **Mod Boxă & Mod Online:**
  - 🔊 **Mod Boxă (Același loc):** Doar dispozitivul gazdei redă muzica, iar **muzica nu se oprește când ghicește gazda** — continuă până termină toți sau expiră timpul.
  - 🎧 **Mod Online (La distanță):** Redare sincronizată pe telefonul fiecărui jucător.
- **Potrivire inteligentă pentru limba română (Fuzzy Matching):** Ignoră diacriticele, greșelile de tastare, prescurtările (`am av multe fmei` / `am multe femei` → *Am avut multe femei*), detectează dacă ai scris artistul în loc de piesă și îți spune când **🔥 Ești aproape!**.
- **Power-up-uri (2 jetoane / 10 runde):**
  - 🧊 **Blochează 10s** — îngheață tastatura unui rival pentru 10 secunde (cu protecție anti-spam).
  - 🎤 **Cine Cântă?** — îți arată privat numele artistului.
  - 🔤 **Indiciu Litere** — dezvăluie ~45% din literele titlului.
  - 🎯 **4 Variante** — 4 opțiuni din același playlist/epocă (**1 click final!**).
- **Audio fără reclame & zero MP3-uri găzduite:** Streaming direct din preview-urile oficiale **Deezer** (primar) + **iTunes RO** (backup) prin Track ID-uri permanente, cu link de atribuire pe ecranul de dezvăluire.
- **Design Royal Velvet & 24K Gold:** Optimizat pentru tastatura virtuală de pe mobil, PWA (*Add to Home Screen*), podium animat 3 → 2 → 1 cu confetti și fanfară regală.

---

## 🏗️ Arhitectură Modulară (Monorepo)

```text
regelemanelelor/
├── packages/shared/     # Tipuri comune, validare Zod, motorul Romanian Fuzzy Matcher + teste
├── apps/server/         # Fastify + Socket.IO + Room Engine + ICatalogRepository (SQLite) + Audio Resolver
├── apps/web/            # React 19 + Vite + Tailwind CSS v4 + Framer Motion (PWA 24K Gold)
├── scripts/catalog/     # Ingest Deezer/iTunes, 2-pass Gemini AI curation, Export/Import JSON
├── data/                # SQLite DB (regele.db) & snapshot portabil (catalog-snapshot.json)
├── Dockerfile           # Container de producție (serverul servește automat și frontend-ul!)
└── fly.toml             # Config gata de deploy pe Fly.io (regiunea otp București)
```

> **Portabilitate bază de date:** Toate interogările DB sunt izolate în interfața `ICatalogRepository` (`apps/server/src/db/repository.ts`). Poți rula local pe SQLite, poți face deploy cu volum persistent pe Fly.io/Hetzner, sau poți migra oricând la o bază de date online (**Turso / LibSQL** sau **Supabase / PostgreSQL**) folosind `npm run catalog:export` / `catalog:import` fără să modifici logica jocului.

---

## 🚀 Pornire Locală & Testare cu Prietenii

### 1. Instalare & Populare Catalog
```bash
npm install
npm run catalog:ingest      # Descarcă mii de manele de pe Deezer + iTunes RO (cu popularity rank)
npm run catalog:stats       # Vezi statistici pe epoci și playlist-uri
```

### 2. Rulare în modul Dev (sau Producție)
```bash
# Dezvoltare (server :3000 + web :5173 cu hot-reload)
npm run dev

# SAU producție pe un singur port (:3000 — ideal pentru Wi-Fi & Tunnel!)
npm run build
npm start
```

### 3. Joacă cu prietenii pe același Wi-Fi
Pornește serverul (`npm run build && npm start`). În consolă îți apare adresa locală (ex: `http://192.168.1.42:3000`). Deschide-o pe telefon, creează camera și lasă prietenii să scaneze **Codul QR** din lobby!

### 4. Joacă cu prietenii de la distanță (direct de pe laptop, GRATUIT)
Cu serverul pornit pe portul `3000`, deschide un al doilea terminal și rulează:
```bash
chmod +x scripts/tunnel.sh
./scripts/tunnel.sh 3000
```
Primești instant un link public `https://....trycloudflare.com` care merge pe 4G/5G oriunde!

---

## ✨ Pipeline AI în 2 Pași (Google Gemini — Offline, Cost \$0 în timpul jocului)

1. Generează o cheie gratuită la [Google AI Studio](https://aistudio.google.com/apikey) și pune-o în `.env`:
   ```bash
   cp .env.example .env
   # Editează .env și completează GEMINI_API_KEY=...
   ```
2. **Rularea #1 — Curățare piese, alias-uri de refren & anul original:**
   ```bash
   npm run catalog:ai-enrich -- --limit=500
   ```
3. **Rularea #2 — Clasificare many-to-many în playlist-uri/albume (`playlist_songs`):**
   ```bash
   npm run catalog:ai-classify -- --limit=2000
   ```
4. **Export snapshot portabil (pentru deploy / migrare cloud DB):**
   ```bash
   npm run catalog:export
   ```

---

## 🌍 Deploy în Producție (Fly.io / Docker + Domeniu Propriu)

### Opțiunea 1: Fly.io (~2–3 \$/lună, server în București `otp`)
```bash
fly launch --no-deploy
fly volumes create regele_data --region otp --size 1
fly deploy
fly certs add regelemanelelor.ro   # SSL gratuit pentru domeniul tău
```

### Opțiunea 2: Orice VPS (Hetzner / DigitalOcean) cu Docker
```bash
docker compose up -d --build
```

---

## 🧪 Teste Automate
```bash
npm test
```
