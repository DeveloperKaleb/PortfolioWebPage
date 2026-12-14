/* Builds the star tiles (js/startiles.js) from what fetch.mjs saved, and reports their
 * size. Makes no request.
 *
 *   node tools/gaiastars/build.mjs --max-pc 100 [--per-node 4096] [--root-half 2048]
 *
 *   node --max-old-space-size=8192 tools/gaiastars/build.mjs --dr4 --max-pc 100000
 *
 * --dr4 reads what fetch-dr4.mjs saved (owner, 2026-12-11): a star is kept if its parallax
 * less DR4's tentative bias is over 100 times its error, and placed by that corrected
 * parallax; its ID is DR4's source_id, and its Hipparcos number is carried over from its DR3
 * match (raw/gaia-dr4-dr3ids.csv.gz). Writes out/dr4-<max-pc>pc/.
 *
 * Writes out/<max-pc>pc/: index.json and one r<path>.bin per node. out/ is not committed:
 * the tiles are published from the gaia-stars repository (NOTES.md, "Step 3"), by copying
 * this folder into a new folder there.
 */
import { createReadStream, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGunzip, gzipSync } from 'node:zlib';
import { existsSync } from 'node:fs';
import { gaiaStar, buildTree, makeIndex, encodeTile, encodeIds, cubeOf, tileName, idsName, ROOT_HALF, PER_NODE } from '../../js/startiles.js';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => { const k = process.argv.indexOf(`--${name}`); return k < 0 ? fallback : process.argv[k + 1]; };
const maxPc = Number(arg('max-pc', 100));
const perNode = Number(arg('per-node', PER_NODE));
const half = Number(arg('root-half', ROOT_HALF));
const dr4 = process.argv.includes('--dr4');
const raw = join(here, 'raw');

/* Read a line at a time: the full 1% set is about 440 MB of text, too much to hold as one
   string beside its stars. */
/* With ids (fetch.mjs --ids, then --hip) the stars carry their source_ids and Hipparcos
   numbers, and an ID file is written beside each tile. */
const withIds = dr4 || existsSync(join(here, 'raw', `gaia-1pct-ids-${maxPc}pc.csv.gz`));
const readLines = (file) => createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
const hipOf = new Map();
if (withIds && existsSync(join(here, 'raw', 'gaia-1pct-hip.csv.gz'))) {
    const hipLines = createInterface({ input: createReadStream(join(here, 'raw', 'gaia-1pct-hip.csv.gz')).pipe(createGunzip()), crlfDelay: Infinity });
    let first = true;
    for await (const line of hipLines) {
        if (first || !line) { first = false; continue; }
        const [id, hip] = line.split(',');
        hipOf.set(id, hip);
    }
}
/* DR4: the Hipparcos numbers are DR3's, so look each DR4 star up by its DR3 match. Only the
   matches of Hipparcos stars are kept: the whole match is twelve million pairs. */
if (dr4) {
    const byDr4 = new Map();
    let first = true;
    for await (const line of readLines(join(raw, 'gaia-dr4-dr3ids.csv.gz'))) {
        if (first || !line) { first = false; continue; }
        const [id4, id3] = line.split(',');
        if (hipOf.has(id3)) byDr4.set(id4, hipOf.get(id3));
    }
    hipOf.clear();
    for (const [id4, hip] of byDr4) hipOf.set(id4, hip);
}
const stars = [];
let cols = null, csvBytes = 0, loose = 0;
const lines = readLines(join(raw, dr4 ? 'gaia-dr4-1pct.csv.gz' : `gaia-1pct-${withIds ? 'ids-' : ''}${maxPc}pc.csv.gz`));
for await (const line of lines) {
    if (!line) continue;
    csvBytes += line.length + 1;
    const v = line.split(',');
    if (!cols) { cols = ['ra', 'dec', 'parallax', 'phot_g_mean_mag', 'bp_rp', 'source_id', 'parallax_error', 'tentative_parallax_bias'].map((n) => v.map((h) => h.replace(/"/g, '')).indexOf(n)); continue; }
    const [ra, dec, plx, g, bpRp, sid, err, bias] = cols;
    let parallax = +v[plx];
    if (dr4) {
        parallax -= v[bias] === '' ? 0 : +v[bias];
        if (!(parallax > 100 * +v[err])) { loose++; continue; }
    }
    if (dr4 && 1000 / parallax > maxPc) continue;
    const star = gaiaStar({ ra: +v[ra], dec: +v[dec], parallax, g: +v[g], bpRp: v[bpRp] === '' ? null : +v[bpRp] });
    if (sid >= 0) { star.id = v[sid]; star.hip = hipOf.get(v[sid]) ?? null; }
    stars.push(star);
}

const { nodes, outside } = buildTree(stars, { half, perNode });
const out = join(here, 'out', `${dr4 ? 'dr4-' : ''}${maxPc}pc`);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
let bytes = 0, zipped = 0, depth = 0, idsBytes = 0;
for (const [path, list] of nodes) {
    const tile = encodeTile(list, cubeOf(path, half));
    writeFileSync(join(out, tileName(path)), tile);
    if (withIds) { const idBytes = encodeIds(list); writeFileSync(join(out, idsName(path)), idBytes); idsBytes += idBytes.length; }
    bytes += tile.length;
    zipped += gzipSync(tile, { level: 9 }).length;
    depth = Math.max(depth, path.length);
}
const index = makeIndex(nodes, { half, perNode, source: dr4 ? `Gaia DR4 (epoch J2017.5), parallax less its tentative bias over 100 times its error, within ${maxPc} pc` : `Gaia DR3, parallax error under 1%, within ${maxPc} pc` });
writeFileSync(join(out, 'index.json'), JSON.stringify(index));

const mb = (n) => `${(n / 1e6).toFixed(2)} MB`;
const noColour = stars.filter((s) => s.colour === null).length;
console.log(`${stars.length.toLocaleString('en-US')} stars read, ${outside} outside the root, ${noColour.toLocaleString('en-US')} without a colour`);
console.log(`${nodes.size} tiles, ${depth} levels below the root; root holds ${nodes.get('').length}`);
console.log(`tiles ${mb(bytes)} (${(bytes / index.stars).toFixed(2)} bytes a star), gzipped ${mb(zipped)}; index ${mb(JSON.stringify(index).length)}`);
if (dr4) console.log(`${loose.toLocaleString('en-US')} rows over 1% once corrected, left out`);
console.log(`raw CSV for comparison: ${mb(csvBytes)}`);
if (withIds) console.log(`ID files ${mb(idsBytes)}; ${hipOf.size.toLocaleString('en-US')} Hipparcos numbers known`);
