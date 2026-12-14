/* Fetches Gaia DR4 stars with a parallax error near or under 1% (owner, 2026-12-11), once,
 * and saves them in raw/ (delete the file to fetch again):
 *
 *   node tools/gaiastars/fetch-dr4.mjs [--pieces 400]
 *   node tools/gaiastars/fetch-dr4.mjs --dr3-ids [--pieces 400]
 *
 * --dr3-ids saves raw/gaia-dr4-dr3ids.csv.gz instead: for the same stars, the DR3 source_id
 * of each (gaiadr4.dr3_neighbourhood, probable matches only), so the names and Hipparcos
 * numbers found for DR3's stars (names.mjs, --hip) carry over. DR4 renumbered its sources;
 * 97.6% of a sample kept their DR3 number (2026-12-11).
 *
 * Saves raw/gaia-dr4-1pct.csv.gz: source_id, ra, dec (degrees, epoch J2017.5), parallax,
 * parallax_error, tentative_parallax_bias (mas), phot_g_mean_mag, bp_rp.
 *
 * Asked loosely (parallax_over_error > 90): the site places stars by the parallax less
 * DR4's tentative parallax bias, as the DR4 papers do (owner, 2026-12-11), and the 1% cut
 * is made on that corrected parallax by build.mjs. The bias is mostly negative, so a
 * corrected parallax is mostly the larger and its star the nearer.
 *
 * DR4's random_index is not indexed (a 20,000-row slice of it ran out of time, 2026-12-11),
 * so the pieces are slices of source_id, which is: each source_id is its HEALPix level-12
 * pixel times 2^35, so a slice is a patch of sky. Patches along the Milky Way hold far
 * more stars than the rest, so a piece that runs out of time, or comes back with as many
 * rows as an anonymous query may return (50,000), is asked again as two halves, and those
 * halved again if need be. Each piece is saved as it comes, in raw/parts-dr4/, and never
 * asked for again, so a run cut short picks up where it stopped. One query at a time, a
 * pause between them; the archive is shared.
 */
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGzip, gunzipSync, gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => { const k = process.argv.indexOf(`--${name}`); return k < 0 ? fallback : process.argv[k + 1]; };
const pieces = Number(arg('pieces', 400));
const dr3Ids = process.argv.includes('--dr3-ids');
const raw = join(here, 'raw');
mkdirSync(raw, { recursive: true });
const file = join(raw, dr3Ids ? 'gaia-dr4-dr3ids.csv.gz' : 'gaia-dr4-1pct.csv.gz');
if (existsSync(file)) { console.error(`${file} is already saved; delete it to fetch again.`); process.exit(0); }

const TAP = 'https://gea.esac.esa.int/tap-server/tap/async';
/* HEALPix level 12 has 12 * 4^12 pixels; source_id = pixel * 2^35 + a running number. */
const PIXELS = 201326592n;
const PER_PIXEL = 34359738368n;
/* The most rows an anonymous query returns (the archive's quotas page, 2026-12-11). */
const ROW_CAP = 50000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function ask(query) {
    const body = new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', PHASE: 'RUN', MAXREC: '20000000', QUERY: query });
    const start = await fetch(TAP, { method: 'POST', body, redirect: 'manual' });
    const job = start.headers.get('location');
    if (!job) throw new Error(`Gaia: no job (HTTP ${start.status})`);
    let phase;
    for (;;) {
        await wait(5000);
        phase = (await (await fetch(`${job}/phase`)).text()).trim();
        if (['COMPLETED', 'ERROR', 'ABORTED'].includes(phase)) break;
    }
    if (phase !== 'COMPLETED') throw new Error(`Gaia job ${job} ended ${phase}: ${(await (await fetch(job)).text()).match(/<uws:message><!\[CDATA\[([\s\S]*?)\]\]>/)?.[1] ?? ''}`);
    return (await fetch(`${job}/results/result`)).text();
}

const select = dr3Ids
    ? 'SELECT n.source_id, n.dr3_source_id, n.angular_distance, n.magnitude_difference FROM gaiadr4.dr3_neighbourhood AS n JOIN gaiadr4.gaia_source AS g ON g.source_id = n.source_id WHERE'
    : 'SELECT source_id, ra, dec, parallax, parallax_error, tentative_parallax_bias, phot_g_mean_mag, bp_rp FROM gaiadr4.gaia_source WHERE';
const where = dr3Ids
    ? "g.parallax_over_error > 90 AND g.phot_g_mean_mag IS NOT NULL AND n.probable_match = 'true'"
    : 'parallax_over_error > 90 AND phot_g_mean_mag IS NOT NULL';
const idColumn = dr3Ids ? 'g.source_id' : 'source_id';
const rowsOf = (csv) => csv.split('\n').filter(Boolean).length - 1;

/* Pixels [lo, hi): asked whole, or in halves when too slow or too many. */
async function askRange(lo, hi, depth = 0) {
    let csv = null;
    try {
        csv = await ask(`${select} ${idColumn} >= ${lo * PER_PIXEL} AND ${idColumn} < ${hi * PER_PIXEL} AND ${where}`);
    } catch (error) {
        if (!/Maximum execution time|timeout|aborted/i.test(error.message) || depth >= 8 || hi - lo < 2n) throw error;
        console.error(`  ran out of time; asking again in two halves`);
    }
    if (csv !== null && rowsOf(csv) < ROW_CAP) return csv;
    if (csv !== null) {
        if (depth >= 8 || hi - lo < 2n) throw new Error(`Pixels ${lo}-${hi} still hold ${ROW_CAP} or more rows`);
        console.error(`  ${rowsOf(csv)} rows, at the cap; asking again in two halves`);
    }
    await wait(3000);
    const mid = (lo + hi) / 2n;
    const a = await askRange(lo, mid, depth + 1);
    await wait(3000);
    const b = await askRange(mid, hi, depth + 1);
    const [head, ...rowsA] = a.split('\n').filter(Boolean);
    const [headB, ...rowsB] = b.split('\n').filter(Boolean);
    if (headB !== head) throw new Error('Halves have different headers');
    return `${head}\n${[...rowsA, ...rowsB].join('\n')}\n`;
}

const parts = join(raw, dr3Ids ? 'parts-dr4-dr3ids' : 'parts-dr4');
mkdirSync(parts, { recursive: true });
const partFile = (k) => join(parts, `part-${String(k).padStart(4, '0')}.csv.gz`);
const began = Date.now();
let fetched = 0;
for (let k = 0; k < pieces; k++) {
    if (existsSync(partFile(k))) continue;
    const lo = PIXELS * BigInt(k) / BigInt(pieces), hi = PIXELS * BigInt(k + 1) / BigInt(pieces);
    const csv = await askRange(lo, hi);
    writeFileSync(partFile(k), gzipSync(csv));
    fetched++;
    const minutes = (Date.now() - began) / 60000;
    console.error(`Piece ${k + 1} of ${pieces}: ${rowsOf(csv)} stars (${minutes.toFixed(1)} min so far)`);
    await wait(3000);
}

/* Join them, the header once, written piece by piece (the whole set is more text than one
   string may hold), and say how far the 1% stars reach once corrected. */
let header = null, rows = 0, onePct = 0, farthestPc = 0;
const gz = createGzip();
const done = new Promise((resolve, reject) => { const out = createWriteStream(file); gz.pipe(out); out.on('finish', resolve); out.on('error', reject); });
const put = (text) => (gz.write(text) ? Promise.resolve() : new Promise((r) => gz.once('drain', r)));
for (let k = 0; k < pieces; k++) {
    const lines = gunzipSync(readFileSync(partFile(k))).toString('utf8').split('\n').filter(Boolean);
    if (header === null) { header = lines[0]; await put(`${header}\n`); }
    if (lines[0] !== header) throw new Error(`Piece ${k} has a different header`);
    const cols = header.split(',').map((h) => h.replace(/"/g, ''));
    const [p, e, b] = ['parallax', 'parallax_error', 'tentative_parallax_bias'].map((n) => cols.indexOf(n));
    for (const line of dr3Ids ? [] : lines.slice(1)) {
        const v = line.split(',');
        const corrected = +v[p] - (v[b] === '' ? 0 : +v[b]);
        if (corrected / +v[e] > 100) { onePct++; farthestPc = Math.max(farthestPc, 1000 / corrected); }
    }
    await put(`${lines.slice(1).join('\n')}\n`);
    rows += lines.length - 1;
}
gz.end();
await done;
rmSync(parts, { recursive: true, force: true });
console.error(`Saved ${rows} stars to ${file}`);
if (!dr3Ids) console.error(`Under 1% once corrected: ${onePct}; the farthest ${farthestPc.toFixed(0)} pc (${(farthestPc * 3.261564).toFixed(0)} light years)`);
