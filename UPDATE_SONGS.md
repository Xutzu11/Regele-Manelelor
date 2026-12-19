# `update_songs` — Ghid de actualizare periodică a catalogului

Când utilizatorul cere **„rulează update_songs”** (sau **„adaugă artistul X cu update_songs”**), urmează exact pașii de mai jos. Tot pipeline-ul este **100% incremental**: Gemini procesează **doar** piesele nou descoperite (`= 0`), fără să refacă piesele existente.

---

## 1. Actualizare periodică standard (toți artiștii + piese noi 2025/2026)

Rulează comanda unică din rădăcina proiectului:

```bash
export PATH="$HOME/.fly/bin:$HOME/.local/bin:$PATH"
npm run update:songs
```

Aceasta execută automat, în ordine:
1. `seed-albums.ts` — sincronizează lista oficială de Tematice, Epoci și Artiști în `data/regele.db`.
2. `update-songs.ts` — scanează Deezer pentru toți artiștii din `VERIFIED_ARTISTS` (Top 100 + albume/single-uri + căutări colaborări) și playlist-urile publice (`manele`, `manele noi`, `manele 2025`, `manele 2026`, `trapanele`, `hituri manele`), inserează **doar** piese noi (`is_ai_enriched=0, ai_filtered=0, ai_classified=0`) și actualizează `popularity_rank` în sus pentru hiturile care au crescut.
3. `run1-enrich-songs.ts` — curăță titlurile, generează `aliases` (refrene celebre) și corectează anul/epoca **doar** pe piesele noi.
4. `run3-filter-non-manele.ts` — elimină piese străine / non-manele / instrumentale (95%+ siguranță) **doar** pe piesele noi.
5. `run2-classify-playlists.ts` — leagă determinist Epoci, Artiști (cu word-boundary matching) și Duete + clasifică cu Gemini în cele 6 Tematice (`nunta`, `club`, `lautaresti`, `trapanele`, `duete`, `dragoste`) **doar** pe piesele noi.
6. `stats.ts` — afișează statisticile finale ale catalogului.

---

## 2. Adăugarea sau extinderea unui artist nou

Dacă utilizatorul cere să adaugăm/extindem un artist nou (ex. `Artist X`):
1. **Verifică ID-ul exact Deezer** (`https://api.deezer.com/search/artist?q=...` + verifică `/artist/{id}/top?limit=5` ca să nu existe coliziune cu artiști străini).
2. **Adaugă artistul în 3 locuri:**
   - `scripts/catalog/src/update-songs.ts` → în `VERIFIED_ARTISTS` (cu `deezerId`, `maxAlbums` și, la nevoie, `searchQueries` + `matchTokens`).
   - `scripts/catalog/src/seed-albums.ts` → în `CURATED_ALBUMS` cu `coverImageUrl: '/artists/artist-<slug>.jpg'`.
   - `scripts/catalog/src/run2-classify-playlists.ts` → în `ARTIST_MATCHERS` (cu toate aliasurile relevante).
3. **Rulează rapid doar pentru artiștii noi** (sau full cu `npm run update:songs`):
   ```bash
   npm run seed:albums -w @regele/catalog
   npm run update:ingest -w @regele/catalog -- --only=<key1>,<key2> --no-playlists
   npm run pipeline:new -w @regele/catalog
   npm run stats -w @regele/catalog
   ```
4. **Portret self-hosted obligatoriu:** descarcă portretul artistului în `apps/web/public/artists/artist-<slug>.jpg` (ex. din Deezer `picture_big` sau Wikimedia/sursă verificată) și **verifică vizual imaginea** cu `read_file` ca să fie solo, clară și exact persoana potrivită.

---

## 3. Verificare finală & Deploy (doar la cererea utilizatorului)

1. Verifică build + teste:
   ```bash
   npm run build && npm test
   ```
2. Nu uita: `data/regele.db` este inclus în imaginea Docker. Pentru ca noile piese să apară live pe `https://regelemanelelor.ro`, trebuie:
   - `git add data/regele.db` + fișierele modificate (fără `.env`, `daily.db`, `*-wal`, `*-shm`, `tsconfig.tsbuildinfo`)
   - `git commit` + `git push origin main`
   - `flyctl deploy -a regele-manelelor --ha=false --yes --dns-checks=false`
   - Verificare `https://regelemanelelor.ro/api/health` (numărul nou de piese).
