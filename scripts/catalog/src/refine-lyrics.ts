import 'dotenv/config';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export interface OfficialLyricsInput {
  songId: number;
  source: 'lrclib' | 'google_search' | 'none';
  officialLyrics: string | null;
  sourceUrl?: string | null;
  wrongAudio?: boolean;
  notes?: string | null;
}

interface CutRow {
  id: number;
  song_id: number;
  cut_index: number;
  prompt_line: string;
  missing_line: string;
  next_line: string | null;
  section: string;
  cut_at_sec: number;
}

interface SongMeta {
  id: number;
  title: string;
  artist_display: string;
}

interface RefinedCut {
  cutIndex: number;
  promptLine: string;
  missingLine: string;
  nextLine: string | null;
}

interface RefinedSongOutput {
  songId: number;
  lyricsMatchAudio: boolean;
  cuts: RefinedCut[];
}

const MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-3.1-flash-lite-preview',
];
let currentModelIdx = 0;
const BATCH_SIZE = 5;

function cleanPunctuationEnd(s: string): string {
  return s.replace(/[,;]+$/g, '').trim();
}

function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('scripts', 'catalog'))) {
    return path.resolve(cwd, '..', '..', configured);
  }
  return path.resolve(cwd, configured);
}

function ensureColumns(db: Database.Database) {
  const logCols = new Set(
    (db.prepare('PRAGMA table_info(lyric_extraction_log)').all() as Array<{ name: string }>).map(
      (c) => c.name
    )
  );
  if (!logCols.has('lyrics_source')) {
    db.exec("ALTER TABLE lyric_extraction_log ADD COLUMN lyrics_source TEXT DEFAULT 'none'");
  }
  if (!logCols.has('lyrics_verified')) {
    db.exec('ALTER TABLE lyric_extraction_log ADD COLUMN lyrics_verified INTEGER NOT NULL DEFAULT 0');
  }
  if (!logCols.has('lyrics_source_url')) {
    db.exec('ALTER TABLE lyric_extraction_log ADD COLUMN lyrics_source_url TEXT');
  }

  const cutCols = new Set(
    (db.prepare('PRAGMA table_info(song_lyric_cuts)').all() as Array<{ name: string }>).map(
      (c) => c.name
    )
  );
  if (!cutCols.has('lyrics_source')) {
    db.exec("ALTER TABLE song_lyric_cuts ADD COLUMN lyrics_source TEXT DEFAULT 'none'");
  }
  if (!cutCols.has('lyrics_verified')) {
    db.exec('ALTER TABLE song_lyric_cuts ADD COLUMN lyrics_verified INTEGER NOT NULL DEFAULT 0');
  }
}

async function refineBatchWithGemini(
  batch: Array<{
    song: SongMeta;
    source: 'lrclib' | 'google_search';
    officialLyrics: string;
    cuts: CutRow[];
  }>
): Promise<RefinedSongOutput[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY lipsește din .env');

  const payloadBlock = batch
    .map((item) => {
      const cutsText = item.cuts
        .map(
          (c) =>
            `    Cut ${c.cut_index} (cut@${c.cut_at_sec}s):
      promptLine: ${JSON.stringify(c.prompt_line)}
      missingLine: ${JSON.stringify(c.missing_line)}
      nextLine: ${JSON.stringify(c.next_line)}`
        )
        .join('\n');
      return `=== SONG #${item.song.id}: "${item.song.title}" — ${item.song.artist_display} (sursă: ${item.source}) ===
  Cut-uri curente (din transcrierea Whisper):
${cutsText}
  Versuri oficiale de referință:
"""
${item.officialLyrics.slice(0, 3200)}
"""`;
    })
    .join('\n\n');

  const prompt = `Ești editor muzical precis pentru jocul românesc „Continuă versul” (manele).
Pentru fiecare piesă de mai jos ai:
1) Cut-urile curente (1, 2 sau 3 cut-uri; promptLine = versul curent chiar înainte de tăietura audio, missingLine = versul următor de ghicit care se aude imediat după tăietură, nextLine = versul de după missingLine).
2) Versurile oficiale de referință (din LRCLIB sau Google Search).

Sarcina ta: compară fiecare cut cu versurile oficiale și rafinează textul în română curată, cu diacritice corecte!

Reguli STRICTE:
1. PĂSTREAZĂ EXACT același interval/vers cântat în audio! NU înlocui missingLine cu un alt vers din altă strofă și NU scurta un vers care acoperă 2 linii scurte consecutive din LRCLIB (ex. dacă missingLine curent este „Am citit în horoscop că astăzi am să te văd”, PĂSTREAZĂ toată fraza, NU o tăia doar la „Am citit în horoscop”!).
2. Corectează erorile fonetice Whisper (ex. „la hile” -> „Ahile”, „Am că știi că-i pleca” -> „Chiar dacă știu că ai pleca”, „pupau-ar tată” -> „pupa-o-ar tata”), greșelile de acord și diacriticele românești (ă, â, î, ș, ț).
3. Dacă un singur cuvânt de la finalul versului anterior a „curs” eronat la începutul lui missingLine (sau invers, ex. „rapid Eu, Angelina...” când versul oficial e „Eu, Angelina, tu al meu Brad Pitt”), curăță-l curat ca missingLine să înceapă cu versul real.
4. Păstrează capitalizarea naturală (literă mare la început de vers) și fără punctuație ciudată la final (fără virgule rătăcite la sfârșit de vers).
5. Verifică: dacă versurile oficiale NU aparțin deloc aceleiași piese/strofe din cut-uri (sunt complet altă melodie), setează "lyricsMatchAudio": false și lasă cut-urile neschimbate.

${payloadBlock}

Răspunde STRICT JSON valid (un array cu exact ${batch.length} obiecte, în aceeași ordine, păstrând exact aceleași cutIndex ca la intrare):
[
  {
    "songId": 123,
    "lyricsMatchAudio": true,
    "cuts": [
      { "cutIndex": 0, "promptLine": "...", "missingLine": "...", "nextLine": "..." }
    ]
  }
]`;

  for (let attempt = 0; attempt < 6; attempt++) {
    const activeModel = MODELS[currentModelIdx];
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${activeModel}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(60_000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      }
    );

    if (res.status === 429) {
      const txt = await res.text().catch(() => '');
      const isDaily = /per day|requests_per_day|GenerateRequestsPerDay/i.test(txt) || /retry in \d+h/i.test(txt);
      if (isDaily) {
        if (currentModelIdx + 1 < MODELS.length) {
          currentModelIdx++;
          console.warn(`  🔄 Daily quota on ${activeModel} -> rotating to ${MODELS[currentModelIdx]}!`);
          continue;
        }
        throw new Error(`DAILY_QUOTA_EXCEEDED: ${txt.slice(0, 240)}`);
      }
      console.warn(`  ⏳ 429 RPM/TPM on ${activeModel}, waiting 25s...`);
      await new Promise((r) => setTimeout(r, 25_000));
      continue;
    }
    if (res.status >= 500 && attempt < 5) {
      console.warn(`  ⏳ HTTP ${res.status} on ${activeModel}, retrying in 8s...`);
      await new Promise((r) => setTimeout(r, 8_000));
      continue;
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Gemini HTTP ${res.status}: ${txt.slice(0, 200)}`);
    }
    const j = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = j.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) throw new Error('Expected JSON array');
    return parsed as RefinedSongOutput[];
  }
  throw new Error('Failed after 3 retries');
}

async function main() {
  const args = process.argv.slice(2);
  let inputFile = '';
  let fromDbUnrefined = false;
  let dropMismatches = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--input' && args[i + 1]) inputFile = args[++i];
    else if (args[i] === '--from-db-unrefined') fromDbUnrefined = true;
    else if (args[i] === '--drop-mismatches') dropMismatches = true;
  }
  if (!inputFile && !fromDbUnrefined) {
    throw new Error('Specify --input <json> or --from-db-unrefined');
  }

  const db = new Database(resolveDbPath());
  db.pragma('journal_mode = WAL');
  ensureColumns(db);

  let inputs: OfficialLyricsInput[];
  if (fromDbUnrefined) {
    const rows = db
      .prepare(
        `SELECT song_id, lrclib_lyrics FROM lyric_extraction_log
         WHERE status = 'ok' AND lyrics_verified = 0 AND lrclib_lyrics IS NOT NULL AND LENGTH(TRIM(lrclib_lyrics)) >= 50
         ORDER BY song_id ASC`
      )
      .all() as Array<{ song_id: number; lrclib_lyrics: string }>;
    inputs = rows.map((r) => ({
      songId: r.song_id,
      source: 'lrclib',
      officialLyrics: r.lrclib_lyrics,
      sourceUrl: 'https://lrclib.net',
    }));
  } else {
    inputs = JSON.parse(fs.readFileSync(path.resolve(inputFile), 'utf8')) as OfficialLyricsInput[];
  }

  const songById = new Map<number, SongMeta>();
  for (const r of db
    .prepare('SELECT id, title, artist_display FROM songs WHERE is_active = 1')
    .all() as SongMeta[]) {
    songById.set(r.id, r);
  }

  const cutsBySong = new Map<number, CutRow[]>();
  for (const c of db
    .prepare('SELECT * FROM song_lyric_cuts ORDER BY song_id ASC, cut_index ASC')
    .all() as CutRow[]) {
    let arr = cutsBySong.get(c.song_id);
    if (!arr) {
      arr = [];
      cutsBySong.set(c.song_id, arr);
    }
    arr.push(c);
  }

  const toRefine: Array<{
    song: SongMeta;
    source: 'lrclib' | 'google_search';
    officialLyrics: string;
    sourceUrl: string | null;
    cuts: CutRow[];
  }> = [];

  const noLyrics: OfficialLyricsInput[] = [];

  for (const inp of inputs) {
    const song = songById.get(inp.songId);
    const cuts = cutsBySong.get(inp.songId);
    if (!song || !cuts || cuts.length === 0) continue;

    if (inp.source === 'none' || !inp.officialLyrics || inp.officialLyrics.trim().length < 25) {
      noLyrics.push(inp);
      db.prepare(
        "UPDATE lyric_extraction_log SET lyrics_source = 'none', lyrics_verified = 0, lyrics_source_url = NULL WHERE song_id = ?"
      ).run(inp.songId);
      db.prepare(
        "UPDATE song_lyric_cuts SET lyrics_source = 'none', lyrics_verified = 0 WHERE song_id = ?"
      ).run(inp.songId);
    } else {
      toRefine.push({
        song,
        source: inp.source,
        officialLyrics: inp.officialLyrics,
        sourceUrl: inp.sourceUrl || null,
        cuts,
      });
    }
  }

  console.log(
    `🔧 Rafinez ${toRefine.length} piese cu versuri oficiale (${noLyrics.length} fără versuri pe LRCLIB/Google)...`
  );

  let verifiedCount = 0;
  let mismatchCount = 0;
  let changedCutsCount = 0;
  const diffs: Array<{
    songId: number;
    title: string;
    source: string;
    cutIndex: number;
    field: string;
    before: string;
    after: string;
  }> = [];
  const mismatchedSongs: Array<{ songId: number; title: string; artist: string; source: string }> = [];

  for (let i = 0; i < toRefine.length; i += BATCH_SIZE) {
    const batch = toRefine.slice(i, i + BATCH_SIZE);
    let out: RefinedSongOutput[];
    try {
      out = await refineBatchWithGemini(batch);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.startsWith('DAILY_QUOTA_EXCEEDED')) {
        console.warn(`\n🛑 ${msg} — opresc rafinarea curat (tot ce s-a procesat până acum este salvat).`);
        break;
      }
      throw err;
    }
    const outMap = new Map(out.map((o) => [Number(o.songId), o]));

    for (const item of batch) {
      const res = outMap.get(item.song.id);
      if (!res || !res.lyricsMatchAudio || !Array.isArray(res.cuts)) {
        mismatchCount++;
        mismatchedSongs.push({
          songId: item.song.id,
          title: item.song.title,
          artist: item.song.artist_display,
          source: item.source,
        });
        if (dropMismatches) {
          db.prepare('DELETE FROM song_lyric_cuts WHERE song_id = ?').run(item.song.id);
          db.prepare(
            "UPDATE lyric_extraction_log SET status = 'skipped_lrclib_mismatch', cuts_count = 0, lyrics_source = 'none', lyrics_verified = 0, reason = 'lrclib_audio_mismatch' WHERE song_id = ?"
          ).run(item.song.id);
        } else {
          db.prepare(
            "UPDATE lyric_extraction_log SET lyrics_source = 'none', lyrics_verified = 0 WHERE song_id = ?"
          ).run(item.song.id);
          db.prepare(
            "UPDATE song_lyric_cuts SET lyrics_source = 'none', lyrics_verified = 0 WHERE song_id = ?"
          ).run(item.song.id);
        }
        continue;
      }

      verifiedCount++;
      const updateCut = db.prepare(`
        UPDATE song_lyric_cuts
        SET prompt_line = ?, missing_line = ?, next_line = ?, lyrics_source = ?, lyrics_verified = 1
        WHERE song_id = ? AND cut_index = ?
      `);

      const tx = db.transaction(() => {
        for (const orig of item.cuts) {
          const ref = res.cuts.find((c) => Number(c.cutIndex) === orig.cut_index);
          const newPrompt = cleanPunctuationEnd(ref?.promptLine || orig.prompt_line);
          const newMissing = cleanPunctuationEnd(ref?.missingLine || orig.missing_line);
          const newNext =
            ref && ref.nextLine !== undefined
              ? ref.nextLine
                ? cleanPunctuationEnd(String(ref.nextLine))
                : null
              : orig.next_line
                ? cleanPunctuationEnd(orig.next_line)
                : null;

          let cutChanged = false;
          if (newPrompt !== orig.prompt_line) {
            diffs.push({
              songId: item.song.id,
              title: item.song.title,
              source: item.source,
              cutIndex: orig.cut_index,
              field: 'prompt',
              before: orig.prompt_line,
              after: newPrompt,
            });
            cutChanged = true;
          }
          if (newMissing !== orig.missing_line) {
            diffs.push({
              songId: item.song.id,
              title: item.song.title,
              source: item.source,
              cutIndex: orig.cut_index,
              field: 'missing',
              before: orig.missing_line,
              after: newMissing,
            });
            cutChanged = true;
          }
          if ((newNext || '') !== (orig.next_line || '')) {
            cutChanged = true;
          }
          if (cutChanged) changedCutsCount++;

          updateCut.run(
            newPrompt,
            newMissing,
            newNext,
            item.source,
            item.song.id,
            orig.cut_index
          );
        }

        db.prepare(
          'UPDATE lyric_extraction_log SET lyrics_source = ?, lyrics_verified = 1, lyrics_source_url = ? WHERE song_id = ?'
        ).run(item.source, item.sourceUrl, item.song.id);
      });
      tx();
    }

    console.log(
      `  [${Math.min(i + BATCH_SIZE, toRefine.length)}/${toRefine.length}] verificate: ${verifiedCount}, nealiniate: ${mismatchCount}, cut-uri rafinate: ${changedCutsCount}`
    );
    if (i + BATCH_SIZE < toRefine.length) {
      await new Promise((r) => setTimeout(r, 4200));
    }
  }

  console.log(`\n✅ FINAL RAFINARE:`);
  console.log(`   Verificate & rafinate: ${verifiedCount}`);
  console.log(`   Fără versuri oficiale: ${noLyrics.length}`);
  console.log(`   Nepotrivire audio/versuri: ${mismatchCount}`);
  console.log(`   Total cut-uri îmbunătățite: ${changedCutsCount} (${diffs.length} modificări câmpuri)`);

  if (mismatchedSongs.length > 0) {
    console.log('\n⚠️ Piese unde versurile găsite NU s-au potrivit cu audio:');
    for (const m of mismatchedSongs) {
      console.log(`   #${m.songId} "${m.title}" — ${m.artist} (${m.source})`);
    }
  }

  console.log('\n📝 Exemple modificări (primele 25):');
  for (const d of diffs.slice(0, 25)) {
    console.log(`   #${d.songId} ${d.title} [cut ${d.cutIndex} ${d.field}]: "${d.before}"  ==>  "${d.after}"`);
  }

  db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
