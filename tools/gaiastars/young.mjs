/* The young stars (owner, 2026-12-14): the hot, luminous stars that still trace the spiral
 * arms they were born in, as star tiles like Gaia's 1% stars (js/startiles.js), for the
 * neighborhood's default view. NOTES.md, "Young stars in the neighborhood".
 *
 *   node tools/gaiastars/young.mjs --fetch     one request to VizieR, saved in raw/
 *   node tools/gaiastars/young.mjs             builds out/young-zari2021/ from it
 *   node tools/gaiastars/names.mjs --dir young-zari2021
 *
 * The stars are the "filtered" sample of Zari et al. 2021, A&A 650, A112 (VizieR
 * J/A+A/650/A112): stars Gaia EDR3 and 2MASS show to be hot and luminous (O, B and early A),
 * chosen in colour and brightness so that dust does not hide them. Each is placed at the
 * authors' distance (d50kin, from Gaia's parallax and the star's motion) and kept only if
 * that distance is known to within 10%: half the 16th-to-84th percentile range, against the
 * distance. Not the 1% of Gaia's own tiles, and the page says so.
 *
 * The ESA archive was down on 2026-12-14; the catalogue came from VizieR's mirror at Harvard.
 * Its TSV pads a short source_id with spaces: read rows with /^ *\d/.
 */
import { createReadStream, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGunzip, gzipSync } from 'node:zlib';
import { gaiaStar, buildTree, makeIndex, encodeTile, encodeIds, cubeOf, tileName, idsName, PER_NODE } from '../../js/startiles.js';

const here = dirname(fileURLToPath(import.meta.url));
const raw = join(here, 'raw', 'zari2021-filtered.tsv.gz');
const VIZIER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=J/A%2BA/650/A112/filtered&-out.max=unlimited&-out=GaiaEDR3,GLON,GLAT,Plx,Gmag,BPmag,RPmag,d16kin,d50kin,d84kin';
/* Wide enough for the next rung, the City (the Orion Arm), as well. */
const ROOT_HALF = 4096;
const WITHIN = 0.1;

if (process.argv.includes('--fetch')) {
    const r = await fetch(VIZIER, { headers: { 'User-Agent': 'portfolio-site-star-tool' } });
    if (!r.ok) throw new Error(`VizieR: HTTP ${r.status}`);
    const text = await r.text();
    mkdirSync(dirname(raw), { recursive: true });
    writeFileSync(raw, gzipSync(text));
    console.log(`saved ${text.split('\n').filter((l) => /^ *\d/.test(l)).length.toLocaleString('en-US')} rows`);
    process.exit(0);
}
if (!existsSync(raw)) throw new Error('nothing saved: run with --fetch first');

/* Galactic to ICRS (the transpose of the usual ICRS-to-galactic matrix, Hipparcos 1997). */
const T = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]];
const raDecOf = (l, b) => {
    const [cl, sl, cb, sb] = [Math.cos(l), Math.sin(l), Math.cos(b), Math.sin(b)];
    const g = [cb * cl, cb * sl, sb];
    const e = [0, 1, 2].map((i) => T[0][i] * g[0] + T[1][i] * g[1] + T[2][i] * g[2]);
    return [((Math.atan2(e[1], e[0]) * 180) / Math.PI + 360) % 360, (Math.asin(e[2]) * 180) / Math.PI];
};

/* Hipparcos numbers, where the 1% build saved them (keyed by DR3 source_id, which is EDR3's). */
const hipOf = new Map();
const hipFile = join(here, 'raw', 'gaia-1pct-hip.csv.gz');
if (existsSync(hipFile)) {
    let first = true;
    for await (const line of createInterface({ input: createReadStream(hipFile).pipe(createGunzip()), crlfDelay: Infinity })) {
        if (first || !line) { first = false; continue; }
        const [id, hip] = line.split(',');
        hipOf.set(id, hip);
    }
}

const stars = [];
let loose = 0, rows = 0;
for await (const line of createInterface({ input: createReadStream(raw).pipe(createGunzip()), crlfDelay: Infinity })) {
    if (!/^ *\d/.test(line)) continue;
    rows++;
    const [id, glon, glat, , g, bp, rp, d16, d50, d84] = line.split('\t').map((s) => s.trim());
    const dKpc = +d50;
    if (!(dKpc > 0) || !(((+d84 - +d16) / 2) / dKpc < WITHIN)) { loose++; continue; }
    const [ra, dec] = raDecOf((+glon * Math.PI) / 180, (+glat * Math.PI) / 180);
    const star = gaiaStar({ ra, dec, parallax: 1 / dKpc, g: +g, bpRp: bp === '' || rp === '' ? null : +bp - +rp });
    star.id = id;
    star.hip = hipOf.get(id) ?? null;
    stars.push(star);
}

const { nodes, outside } = buildTree(stars, { half: ROOT_HALF, perNode: PER_NODE });
const out = join(here, 'out', 'young-zari2021');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
let bytes = 0;
for (const [path, list] of nodes) {
    const tile = encodeTile(list, cubeOf(path, ROOT_HALF));
    writeFileSync(join(out, tileName(path)), tile);
    writeFileSync(join(out, idsName(path)), encodeIds(list));
    bytes += tile.length;
}
const index = makeIndex(nodes, { half: ROOT_HALF, perNode: PER_NODE, source: `Young stars: Zari et al. 2021 (A&A 650, A112), from Gaia DR3 (EDR3) and 2MASS, distance within ${WITHIN * 100}%` });
writeFileSync(join(out, 'index.json'), JSON.stringify(index));
console.log(`${rows.toLocaleString('en-US')} rows; ${loose.toLocaleString('en-US')} over ${WITHIN * 100}%, left out; ${index.stars.toLocaleString('en-US')} stars in ${nodes.size} tiles (${outside} outside the root), ${(bytes / 1e6).toFixed(2)} MB`);
