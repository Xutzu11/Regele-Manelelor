/**
 * Read-only Gemini Genre Audit — Flags songs that are NOT authentic manele
 * (e.g. mainstream Romanian Pop like "Cel mai fericit de pe pământ", pure Trap/Rap,
 * pure traditional Folclor/Populară, Balkan rock/brass, or missed foreign/carol tracks).
 *
 * DOES NOT modify data/regele.db! Writes a categorized report to data/audit-non-manele-report.json.
 */
import dotenv from 'dotenv';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '..', '..', '.env') });
dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY;
const PRIMARY_MODEL = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite-preview';

const BATCH_SIZE = 100;
const CONCURRENCY = 3;

const PURE_CORE_MANELE_ARTISTS = new Set([
  'florin salam',
  'nicolae guta',
  'adrian minune',
  'adrian copilul minune',
  'tzanca uraganu',
  'tzanca',
  'vali vijelie',
  'costel biju',
  'denisa',
  'adi de la valcea',
  'liviu guta',
  'sorin copilul de aur',
  'copilul de aur',
  'ionut cercel',
  'mr. juve',
  'mr juve',
  'susanu',
  'play aj',
  'asu',
  'narcis de la barbulesti',
  'stefan de la barbulesti',
  'cristian rizescu',
  'printesa de aur',
  'liviu pustiu',
  'carmen serban',
  'dan armeanca',
  'cristi dules',
  'florin peste',
  'cocos de la calarasi',
  'blondu de la timisoara',
  'petrica cercel',
  'laura vass',
  'alex pustiu',
  'sorinel pustiu',
  'florin cercel',
  'babi minune',
  'jean de la craiova',
  'bogdan dlp',
  'dani mocanu',
  'iuly neamtu',
  'nikolas sax',
  'leo de la rosiori',
  'babasha',
]);

function strip(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function resolveFromRoot(relOrAbs: string): string {
  if (path.isAbsolute(relOrAbs)) return relOrAbs;
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('scripts', 'catalog'))) {
    return path.resolve(cwd, '..', '..', relOrAbs);
  }
  return path.resolve(cwd, relOrAbs);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

interface CandidateRow {
  id: number;
  title: string;
  artist_display: string;
  album_name: string | null;
  popularity_rank: number;
  globalRankPos: number;
}

interface FlaggedItem {
  id: number;
  category: 'pop' | 'trap_rap' | 'populara_etno' | 'altele';
  confidence: 'high' | 'borderline';
  reason: string;
}

async function auditBatch(
  batch: CandidateRow[],
  modelRef: { current: string }
): Promise<FlaggedItem[]> {
  const compact = batch.map((s) => ({
    id: s.id,
    t: s.title,
    a: s.artist_display,
    alb: s.album_name || undefined,
  }));

  const prompt = `Ești un critic muzical expert în manele românești, pop românesc, trap și muzică populară.
Pentru jocul „Regele Manelelor”, vrem să identificăm piesele care NU sunt manele în adevăratul sens al cuvântului (de ex. piese pop mainstream românesc precum „Rareș - Cel mai fericit de pe pământ”, balade pop, trap/rap pur, muzică populară tradițională pură, rock/lăutărie alternativă, muzică aromână/grecească, colinde, străine).

Analizează lista și SEMNALEAZĂ (include în JSON) piesele care NU sunt manele autentice / trapanele:
Categorii valide ("category"):
- "pop": Pop românesc / Dance / Baladă pop / R&B mainstream (ex: Rareș "Cel mai fericit de pe pământ", Nicole Cherry, Edward Sanda, Andrei Bănuță, Connect-R pop/reggae, Alex Velea pop/R&B, Theo Rose balade/pop fără ritm de manea, Ștefania pop, Smiley, Andra etc.)
- "trap_rap": Trap / Hip-hop / Rap românesc pur, fără melodie/ritm de manea (ex: YNY Sebi, Gheboasă trap pur, Azteca, Ian, Oscar etc.). ATENȚIE: PĂSTREAZĂ (nu semnala) trapanelele adevărate cu linie/voce de manea (Tzancă, Bogdan DLP, Babasha, Costel Biju, Dani Mocanu, Iuly Neamțu, Johny Romano pe stil manea)!
- "populara_etno": Muzică populară tradițională, folclor ardelenesc/bănățean/moldovenesc, horă/sârbă/învârtită, muzică aromână (Pindu), etno-populară (Vlăduța Lupău, Lia Taburcean, Stana Izbașa, Puiu Codreanu, Nicu Paleru populară/pahar pură, Georgiana Lobonț populară pură).
- "altele": Balkan brass/rock (White Mahala, Damian & Brothers), colinde, cântece patriotice, muzică străină, instrumentale, skits.

Nivel de încredere ("confidence"):
- "high": CLAR nu este manea (pop pur, trap pur, populară pură, străină, rock).
- "borderline": hibrid/crossover (pop-manea, petrecere-etno, lăutărească de pahar care merge la chef dar nu e manea clasică).

NU include în răspuns manelele autentice, manelele vechi, manelele lăutărești clasice sau trapanelele veritabile!
Returnează STRICT un JSON array cu obiecte {"id": number, "category": "pop"|"trap_rap"|"populara_etno"|"altele", "confidence": "high"|"borderline", "reason": string scurt în română}. Dacă toate sunt manele autentice, returnează [].

Piese:
${JSON.stringify(compact)}`;

  for (let attempt = 1; attempt <= 4; attempt++) {
    const model = modelRef.current;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(API_KEY!)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90_000);
    try {
      const resp = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
            maxOutputTokens: 16384,
            ...(model.includes('gemini-3') ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
          },
        }),
      });
      clearTimeout(timeout);

      if (resp.status === 429 || resp.status === 503) {
        const waitMs = Math.min(20_000, 3500 * attempt);
        console.log(`  ⏳ ${model} HTTP ${resp.status} (${attempt}/4) — aștept ${(waitMs / 1000).toFixed(1)}s...`);
        await sleep(waitMs);
        if (attempt >= 3 && model !== FALLBACK_MODEL) modelRef.current = FALLBACK_MODEL;
        continue;
      }
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
      const parsed = JSON.parse(cleaned) as FlaggedItem[];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      clearTimeout(timeout);
      if (attempt >= 4) throw err;
      await sleep(2500 * attempt);
    }
  }
  return [];
}

async function main() {
  if (!API_KEY) {
    console.error('❌ Lipsește GEMINI_API_KEY în .env');
    process.exit(1);
  }

  const dbPath = resolveFromRoot(process.env.DB_PATH || './data/regele.db');
  const sqlite = new Database(dbPath, { readonly: true });

  const all = sqlite
    .prepare(
      'SELECT id, title, artist_display, album_name, popularity_rank FROM songs WHERE is_active = 1 ORDER BY popularity_rank DESC'
    )
    .all() as Array<{
    id: number;
    title: string;
    artist_display: string;
    album_name: string | null;
    popularity_rank: number;
  }>;

  const candidates: CandidateRow[] = [];
  all.forEach((s, idx) => {
    const main = strip(s.artist_display.split(/[&,]|feat\.|ft\./i)[0]);
    if (idx < 500 || !PURE_CORE_MANELE_ARTISTS.has(main)) {
      candidates.push({ ...s, globalRankPos: idx + 1 });
    }
  });

  const byId = new Map(candidates.map((c) => [c.id, c]));
  const batches: CandidateRow[][] = [];
  for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    batches.push(candidates.slice(i, i + BATCH_SIZE));
  }

  console.log(
    `\n🔍 Audit AI read-only (non-manele Pop / Trap / Populară / Altele) pe ${candidates.length} piese (${batches.length} batch-uri)...\n`
  );

  const modelRef = { current: PRIMARY_MODEL };
  const flaggedAll: Array<
    FlaggedItem & {
      title: string;
      artist_display: string;
      album_name: string | null;
      popularity_rank: number;
      globalRankPos: number;
    }
  > = [];

  let cursor = 0;
  let done = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= batches.length) break;
      const batch = batches[idx];
      const t0 = Date.now();
      try {
        const res = await auditBatch(batch, modelRef);
        for (const item of res) {
          const orig = byId.get(item.id);
          if (!orig) continue;
          flaggedAll.push({
            ...item,
            title: orig.title,
            artist_display: orig.artist_display,
            album_name: orig.album_name,
            popularity_rank: orig.popularity_rank,
            globalRankPos: orig.globalRankPos,
          });
        }
        done++;
        console.log(
          `  ✔ Batch ${done}/${batches.length} (${((Date.now() - t0) / 1000).toFixed(1)}s) — semnalate în batch: ${res.length}`
        );
        await sleep(300);
      } catch (err) {
        console.error(`  ❌ Batch #${idx + 1} eșuat:`, (err as Error).message);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, () => worker()));

  flaggedAll.sort((a, b) => a.globalRankPos - b.globalRankPos);

  const outPath = resolveFromRoot('./data/audit-non-manele-report.json');
  fs.writeFileSync(outPath, JSON.stringify(flaggedAll, null, 2), 'utf8');

  const high = flaggedAll.filter((f) => f.confidence === 'high');
  const border = flaggedAll.filter((f) => f.confidence === 'borderline');

  const countByCat = (arr: typeof flaggedAll) => {
    const m: Record<string, number> = { pop: 0, trap_rap: 0, populara_etno: 0, altele: 0 };
    for (const x of arr) m[x.category] = (m[x.category] || 0) + 1;
    return m;
  };

  console.log(`\n✅ Audit read-only finalizat! Raport salvat în: ${outPath}`);
  console.log(`   Total semnalate: ${flaggedAll.length} (HIGH: ${high.length}, BORDERLINE: ${border.length})`);
  console.log(`   HIGH pe categorii:`, countByCat(high));
  console.log(`   BORDERLINE pe categorii:`, countByCat(border));

  console.log('\n=== TOP 300 (MANEAUA ZILEI / MEGA-HITURI) — SEMNALATE ===');
  for (const f of flaggedAll.filter((x) => x.globalRankPos <= 350)) {
    console.log(
      `  [#${String(f.globalRankPos).padStart(3)} | id=${f.id}] [${f.confidence.toUpperCase()}/${f.category}] ${f.artist_display} - ${f.title} (${f.reason})`
    );
  }

  const byArtist = new Map<string, { high: number; border: number; cats: Set<string> }>();
  for (const f of flaggedAll) {
    const a = f.artist_display.split(/[&,]|feat\.|ft\./i)[0].trim();
    if (!byArtist.has(a)) byArtist.set(a, { high: 0, border: 0, cats: new Set() });
    const e = byArtist.get(a)!;
    if (f.confidence === 'high') e.high++;
    else e.border++;
    e.cats.add(f.category);
  }
  console.log('\n=== TOP 25 ARTIȘTI CU PIESE SEMNALATE ===');
  for (const [a, e] of [...byArtist.entries()]
    .sort((x, y) => y[1].high + y[1].border - (x[1].high + x[1].border))
    .slice(0, 25)) {
    console.log(
      `  ${a.padEnd(24)} | high=${String(e.high).padStart(3)} | border=${String(e.border).padStart(3)} | [${[...e.cats].join(', ')}]`
    );
  }

  sqlite.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
