/* A sky photo's stars on the Cosmic Address map (owner, 2026-11-30: "renditions of the
 * map ... with the identified stars highlighted like our local stars are", at the level -
 * street, block, neighborhood - that holds them all). NOTES.md, "The photo's stars on the
 * map".
 *
 * The photo page links here with ?photo=<HIP numbers, joined by dots> (photoLink in
 * js/skyphoto.js): star numbers only, never the time or the place. The map loads this module
 * only then, since its catalogue is large.
 *
 * Distances are Hipparcos's new reduction (van Leeuwen 2007), one source for every star.
 * A star is placed only when its parallax is at least five times its error (distance good
 * to about 20%); the rest are shown as a direction and the least distance the measurement
 * allows (two errors), never a guessed point. A star the map already marks as a notable
 * (Betelgeuse, Deneb, Polaris...) takes the notable's distance and source instead, so the
 * map never shows one star in two places. */
import { STARS, STAR_COUNT, STAR_NAMES } from './skystars.js';
import { DISTANCES } from './skydistances.js';
import { skyToMap } from './centauri.js';
import { NOTABLES } from './notables.js';
import { STREET_PC, BLOCK_PC, NEIGHBORHOOD_PC, LY_PER_PARSEC } from './starview.js';

/* The most stars a link may carry: a wide photo names a few dozen. */
export const PHOTO_MAX = 200;
/* Parallax over its error at least this for a point on the map. */
export const PLACED_SNR = 5;

/** The HIP numbers in a ?photo= value, in order, each once; anything else dropped. */
export function parsePhoto(value) {
    const out = [];
    for (const part of String(value ?? '').split('.')) {
        if (!/^\d{1,6}$/.test(part)) continue;
        const hip = Number(part);
        if (hip > 0 && !out.includes(hip)) out.push(hip);
        if (out.length >= PHOTO_MAX) break;
    }
    return out;
}

/* The notable star in a direction (within 0.2 degrees), if any. */
const NOTABLE_STARS = NOTABLES.filter((n) => n.kind === 'star').map((n) => ({ ...n, way: skyToMap(n.ra, n.dec, 1) }));
const notableAt = (way) => NOTABLE_STARS.find((n) => n.way[0] * way[0] + n.way[1] * way[1] + n.way[2] * way[2] > Math.cos(0.2 * Math.PI / 180));

let byHip = null;
const catalogue = () => {
    if (byHip) return byHip;
    byHip = new Map();
    for (let k = 0; k < STAR_COUNT; k++) {
        byHip.set(STARS[4 * k], { ra: STARS[4 * k + 1] / 1000, dec: STARS[4 * k + 2] / 1000, v: STARS[4 * k + 3] / 100 });
    }
    for (let k = 0; k < DISTANCES.length; k += 3) {
        const s = byHip.get(DISTANCES[k]);
        if (s) { s.plx = DISTANCES[k + 1] / 100; s.ePlx = DISTANCES[k + 2] / 100; }
    }
    return byHip;
};

/** Where a parallax (mas) puts a star: { pc } when measured well enough to place, else
    { atLeastPc } (two errors nearer than measured), or nothing known at all. */
export function distanceOf(plx, ePlx) {
    if (!(ePlx > 0) || !Number.isFinite(plx)) return {};
    if (plx / ePlx >= PLACED_SNR) return { pc: 1000 / plx };
    const most = plx + 2 * ePlx;
    return most > 0 ? { atLeastPc: 1000 / most } : {};
}

/** The photo's stars from their HIP numbers: { hip, name, ra, dec, v, pc | atLeastPc,
    absV, way (unit, map frame), at (pc, map frame, placed ones only) }, brightest first.
    Numbers not in the catalogue are left out. */
export function photoStars(hips) {
    const cat = catalogue();
    const out = [];
    for (const hip of hips) {
        const s = cat.get(hip);
        if (!s) continue;
        const way = skyToMap(s.ra, s.dec, 1);
        const notable = notableAt(way);
        const d = notable ? { pc: notable.pc } : distanceOf(s.plx, s.ePlx);
        const star = { hip, name: STAR_NAMES[hip] ?? `HIP ${hip}`, ra: s.ra, dec: s.dec, v: s.v, way, ...d };
        if (d.pc) {
            star.at = way.map((c) => c * d.pc);
            star.absV = s.v - 5 * Math.log10(d.pc / 10);
            if (notable) star.source = notable.source;
            else star.errorPct = Math.round(100 * s.ePlx / s.plx);
        }
        out.push(star);
    }
    return out.sort((a, b) => a.v - b.v);
}

/** The smallest rung of the address that holds every star placed: 'both' (the street),
    'block' or 'neighborhood'; the neighborhood when some lie past it, or none is placed. */
export function photoPlace(stars) {
    const far = Math.max(0, ...stars.filter((s) => s.pc).map((s) => s.pc));
    if (!stars.some((s) => s.pc) || far > BLOCK_PC) return 'neighborhood';
    return far > STREET_PC ? 'block' : 'both';
}

/** The middle of the photo: the mean of its stars' directions, as a unit vector. */
export function photoWay(stars) {
    const sum = [0, 1, 2].map((k) => stars.reduce((t, s) => t + s.way[k], 0));
    const n = Math.hypot(...sum);
    return n > 0 ? sum.map((v) => v / n) : [1, 0, 0];
}

/* The map's 3D camera (projector in js/rubinview.js) looks along (sin turn sin tilt,
   cos turn sin tilt, -cos tilt), with (cos turn, -sin turn, 0) to the right and
   (sin turn cos tilt, cos turn cos tilt, sin tilt) up. */
const camAxes = (turn, tilt) => {
    const [ct, st, cr, sr] = [Math.cos(tilt), Math.sin(tilt), Math.cos(turn), Math.sin(turn)];
    return { into: [sr * st, cr * st, -ct], right: [cr, -sr, 0], up: [sr * ct, cr * ct, st] };
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The camera that sees the photo's direction side-on: the line from the Sun toward the
    photo lies across the picture, running right as nearly as the camera (which has no
    roll) allows, so how far back each star lies is the length of its line. The map's
    projection is parallel, so looking straight along the photo would not give back the
    photo's pattern: the nearest stars would crowd the middle. Of the cameras that do it,
    the one tipped nearest the map's usual 3D tilt (tilt3D). */
export function sideOnCamera(way, tilt3D = 55 * Math.PI / 180) {
    let best = null;
    for (let t = 0; t < 360; t++) {
        for (let p = 1; p < 180; p++) {
            const turn = t * Math.PI / 180, tilt = p * Math.PI / 180;
            const { into, right, up } = camAxes(turn, tilt);
            if (dot(way, right) < 0) continue;
            /* Side-on above all; then near the usual tilt (edge-on crowds the rings into
               lines); then running right rather than up. */
            const score = 20 * dot(way, into) ** 2 + 0.5 * (tilt - tilt3D) ** 2 + 0.3 * dot(way, up) ** 2;
            if (!best || score < best.score) best = { score, turn, tilt };
        }
    }
    return { turn: Math.atan2(Math.sin(best.turn), Math.cos(best.turn)), tilt: best.tilt };
}

/** What the map first frames: the middle of the Sun and the stars placed within edgePc,
    and a radius taking them all in with a margin (both in pc, map frame); null with none
    placed. The place's whole view is a click away ("Whole view"). */
export function photoFrame(stars, edgePc) {
    const placed = stars.filter((s) => s.at && s.pc <= edgePc);
    if (!placed.length) return null;
    const points = [[0, 0, 0], ...placed.map((s) => s.at)];
    const lo = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k])));
    const hi = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k])));
    const centre = lo.map((v, k) => (v + hi[k]) / 2);
    const radius = Math.max(...points.map((p) => Math.hypot(p[0] - centre[0], p[1] - centre[1], p[2] - centre[2])));
    return { centre, radius: Math.min(edgePc, radius * 1.2) };
}

/* Photo view (owner, 2026-12-11): the map opens locked on the galactic street, every star
   within a million AU (15.8 light years), with the Sun in the middle, so turning and zooming
   never lose the Sun's neighbours; picking something shows it without moving the map, and
   going elsewhere waits for "Unlock map". */
export const PHOTO_VIEW_PLACE = 'both';

/** A hover row as it reads in photo view, where nothing centres the map: "Click to centre
    the map on it, and show its orbit and its card" keeps what a click still does. */
export function lockedRow(row) {
    if (!/^Click to centre the map on/.test(row[0])) return row;
    const rest = String(row[1] ?? '').replace(/^and /, '').trim();
    return rest ? [`Click to ${rest}`, '(photo view keeps the Sun in the middle)'] : ['Photo view keeps the Sun in the middle:', 'unlock the map to centre on this'];
}

/** The words above the photo's own, in photo view: what the lock is and how to leave it.
    The street is every system within a million AU; its view reaches a little past that. */
export function lockWords() {
    return `Photo view: the map is held on the galactic street, every star within ${Number((STREET_PC * LY_PER_PARSEC).toFixed(1))} light years, with the Sun in the middle. Turn it and zoom it as you like: zooming out goes on past the street until every star of your photo with a measured distance is in view. Picking a star shows it without moving the map. "Unlock map" frees it to go anywhere.`;
}

/** Photo view's globe (owner, 2026-12-11), for the photo's stars the picture cannot show:
    its label, "Toward" and their names separated by commas, in lines of about
    width characters (a name is never split). */
export function towardLines(names, width = 18) {
    const lines = [];
    let line = 'Toward';
    names.forEach((name, k) => {
        const word = k < names.length - 1 ? `${name},` : name;
        if (`${line} ${word}`.length <= width) line = `${line} ${word}`;
        else { lines.push(line); line = word; }
    });
    lines.push(line);
    return lines;
}

const lightYears = (pc) => Number((pc * LY_PER_PARSEC).toPrecision(2)).toLocaleString('en-US');

/** Photo view's globe label, short (owner, 2026-12-15: the list of names crowded the
    map's side): the names themselves while they fit in one line of width characters,
    else how many, since every star is listed under the map. */
export function towardLabel(names, width = 30) {
    const named = `Toward ${list(names)}`;
    return named.length <= width ? [named] : [`Toward ${names.length} of your stars`];
}

/** Each of the photo's stars, for the list under the map (owner, 2026-12-15): nearest
    first, those with no distance last, each with where it stands on the map now. seen
    says whether a placed star is in the picture; zoomOutHelps whether zooming out
    further is possible. */
export function photoList(stars, edgePc, { seen = () => false, zoomOutHelps = false } = {}) {
    const order = [...stars].sort((a, b) => (a.pc ?? Infinity) - (b.pc ?? Infinity) || a.v - b.v);
    return order.map((s) => {
        if (!s.pc) {
            return { star: s, state: 'far', text: s.atLeastPc ? `too far for Hipparcos to measure well: at least ${lightYears(s.atLeastPc)} light years` : 'too far for Hipparcos to measure' };
        }
        const ly = `${lightYears(s.pc)} light years`;
        if (s.pc > edgePc) return { star: s, state: 'past', text: `${ly}, past this map's edge` };
        if (seen(s)) return { star: s, state: 'shown', text: `${ly}, on the map` };
        return zoomOutHelps
            ? { star: s, state: 'out', text: `${ly}: zoom out to see it` }
            : { star: s, state: 'out', text: `${ly}: turned out of the picture` };
    });
}
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** The words under the map: what it shows, the nearest and farthest, how long their light
    took, and every star it could not place, and why. */
export function photoWords(stars, edgePc, { globes = false } = {}) {
    const placed = stars.filter((s) => s.pc && s.pc <= edgePc).sort((a, b) => a.pc - b.pc);
    const out = [];
    const count = stars.length === 1 ? 'The star' : `The ${stars.length} stars`;
    const own = stars.filter((s) => s.source).map((s) => s.name);
    out.push(`${count} named in your photo, where they really are. Side by side on your sky, each lies along its line from the Sun, at its distance as Hipparcos measured it (van Leeuwen 2007)${own.length ? `; ${list(own)}, as the map's own ${own.length === 1 ? 'note on it says' : 'notes on them say'}` : ''}.`);
    if (placed.length > 1) {
        const [near, far] = [placed[0], placed.at(-1)];
        out.push(`The nearest, ${near.name}, is ${lightYears(near.pc)} light years away; the farthest placed, ${far.name}, ${lightYears(far.pc)}. The light in your photo left them ${lightYears(near.pc)} to ${lightYears(far.pc)} years ago.`);
    } else if (placed.length === 1) {
        out.push(`${placed[0].name} is ${lightYears(placed[0].pc)} light years away: the light in your photo left it ${lightYears(placed[0].pc)} years ago.`);
    }
    /* In photo view the globe on the map points to the rest; otherwise they are only listed. */
    const way = globes ? ', where the yellow globe at the foot of the map points' : '';
    const beyond = stars.filter((s) => s.pc && s.pc > edgePc);
    if (beyond.length) out.push(`Past this map's edge${way}: ${list(beyond.map((s) => `${s.name} (${lightYears(s.pc)} light years)`))}.`);
    const loose = stars.filter((s) => !s.pc);
    if (loose.length) out.push(`Too far for Hipparcos to measure well, so only their direction is known${globes ? ', where the yellow globe points' : ''}: ${list(loose.map((s) => (s.atLeastPc ? `${s.name} (at least ${lightYears(s.atLeastPc)} light years)` : s.name)))}.`);
    return out;
}
