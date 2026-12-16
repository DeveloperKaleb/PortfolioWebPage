import { describe, test, expect } from 'vitest';
import { parsePhoto, distanceOf, photoStars, photoPlace, photoWay, sideOnCamera, photoWords, PHOTO_MAX, PLACED_SNR, PHOTO_VIEW_PLACE, lockedRow, lockWords, towardLines, towardLabel, photoList } from '../../js/photomap.js';
import { photoLink, PHOTO_LINK_MAX, MAP_PAGE } from '../../js/skyphoto.js';
import { DISTANCES } from '../../js/skydistances.js';
import { STARS, STAR_COUNT } from '../../js/skystars.js';
import { NOTABLES } from '../../js/notables.js';
import { projector, TILT_3D } from '../../js/rubinview.js';
import { BLOCK_PC, NEIGHBORHOOD_PC, STREET_PC } from '../../js/starview.js';

/* A sky photo's stars on the Cosmic Address map (owner, 2026-11-30). */

const CASSIOPEIA = [3179, 746, 4427, 6686, 8886]; // Schedar, Caph, Gamma Cas, Ruchbah, Segin
const ORION = [27989, 24436, 25336, 26311, 26727, 25930, 27366]; // Betelgeuse, Rigel, Bellatrix, Alnilam, Alnitak, Mintaka, Saiph

describe('the link from the photo page', () => {
    const matches = [
        { name: 'Schedar', hip: 3179 }, { name: 'Caph', hip: 746 }, { name: 'Jupiter', planet: true, hip: null },
        { name: 'Caph', hip: 746 }, { name: 'HIP 4427', hip: 4427 },
    ];

    test('carries the catalogue numbers only, once each, and no planet', () => {
        const link = photoLink(matches);
        expect(link).toBe(`${MAP_PAGE}?photo=3179.746.4427#rubin-map`);
        expect(link).not.toMatch(/time|lat|lon|jd/i);
    });

    test('is not offered with nothing to show', () => {
        expect(photoLink([{ name: 'Jupiter', planet: true, hip: null }])).toBeNull();
        expect(photoLink([])).toBeNull();
    });

    test('reads back as it was written, and both ends agree on the most it carries', () => {
        const link = photoLink(matches);
        expect(parsePhoto(new URL(link, 'https://x.test').searchParams.get('photo'))).toEqual([3179, 746, 4427]);
        expect(PHOTO_LINK_MAX).toBe(PHOTO_MAX);
    });

    test('anything odd in a link is dropped, not trusted', () => {
        expect(parsePhoto('12.abc.-4.12.0.1234567.99')).toEqual([12, 99]);
        expect(parsePhoto(null)).toEqual([]);
        expect(parsePhoto(Array.from({ length: 300 }, (_, k) => k + 1).join('.'))).toHaveLength(PHOTO_MAX);
    });
});

describe('the distances (Hipparcos, van Leeuwen 2007)', () => {
    test('nearly every catalogue star has one', () => {
        const have = new Set();
        for (let k = 0; k < DISTANCES.length; k += 3) have.add(DISTANCES[k]);
        let missing = 0;
        for (let k = 0; k < STAR_COUNT; k++) if (!have.has(STARS[4 * k])) missing++;
        expect(missing / STAR_COUNT).toBeLessThan(0.01);
    });

    test('agree with the notable stars the map takes from the same source', () => {
        const plxOf = (hip) => { for (let k = 0; k < DISTANCES.length; k += 3) if (DISTANCES[k] === hip) return DISTANCES[k + 1] / 100; return null; };
        for (const [id, hip] of [['vega', 91262], ['arcturus', 69673], ['aldebaran', 21421]]) {
            const n = NOTABLES.find((x) => x.id === id);
            expect(1000 / plxOf(hip) / n.pc).toBeCloseTo(1, 2);
        }
    });

    test("a notable star takes the map's own distance and source, so it is never in two places", () => {
        const [betelgeuse] = photoStars([27989]);
        const n = NOTABLES.find((x) => x.id === 'betelgeuse');
        expect(betelgeuse.pc).toBe(n.pc);
        expect(betelgeuse.source).toBe(n.source);
        expect(photoWords([betelgeuse], NEIGHBORHOOD_PC).join(' ')).toMatch(/Betelgeuse, as the map's own note on it says/);
    });

    test(`a star is placed only when its parallax is ${PLACED_SNR} times its error`, () => {
        expect(distanceOf(10, 1)).toEqual({ pc: 100 });
        expect(distanceOf(5, 1)).toEqual({ pc: 200 });
        expect(distanceOf(4, 1)).toEqual({ atLeastPc: 1000 / 6 });
        expect(distanceOf(-1, 0.5)).toEqual({});
        expect(distanceOf(1, 0)).toEqual({});
    });
});

describe('the place that holds them', () => {
    test('Cassiopeia fits the block; Orion needs the neighborhood', () => {
        const cas = photoStars(CASSIOPEIA);
        expect(cas.every((s) => s.pc && s.pc <= BLOCK_PC)).toBe(true);
        expect(photoPlace(cas)).toBe('block');
        expect(photoPlace(photoStars(ORION))).toBe('neighborhood');
    });

    test('Sirius and Procyon alone fit the street', () => {
        expect(photoPlace(photoStars([32349, 37279]))).toBe('both');
    });

    test('nothing placed, or something past the block, is the neighborhood', () => {
        expect(photoPlace([{ v: 1 }])).toBe('neighborhood');
        expect(photoPlace([{ v: 1, pc: 30 }, { v: 2, pc: 2 * NEIGHBORHOOD_PC }])).toBe('neighborhood');
    });
});

describe('the camera, side-on to the photo', () => {
    const view = { cx: 0, cy: 0, cz: 0, scale: 1, sizePx: 0 };
    const ways = [photoWay(photoStars(CASSIOPEIA)), photoWay(photoStars(ORION)), [0, 0, 1], [0, 0, -1], [1, 0, 0], [0.6, -0.48, 0.64]];

    test.each(ways.map((w, k) => [k, w]))('direction %i lies across the picture, at its full length', (_, way) => {
        const cam = sideOnCamera(way, TILT_3D);
        const project = projector(view, cam);
        const [x, y] = project(...way);
        expect(Math.hypot(x, y)).toBeGreaterThan(0.99);
    });

    test('and runs to the right where it can', () => {
        const way = photoWay(photoStars(ORION));
        const [x] = projector(view, sideOnCamera(way, TILT_3D))(...way);
        expect(x).toBeGreaterThan(0.5);
    });
});

describe('the words under the map', () => {
    test('say the nearest and the farthest, and how long their light took', () => {
        const words = photoWords(photoStars(CASSIOPEIA), BLOCK_PC).join(' ');
        expect(words).toMatch(/The 5 stars named in your photo/);
        expect(words).toMatch(/The nearest, Caph, is \d+ light years away/);
        expect(words).toMatch(/years ago/);
        expect(words).toMatch(/van Leeuwen 2007/);
    });

    test('name every star not placed, and say why', () => {
        const stars = [{ name: 'Near', v: 1, pc: 20 }, { name: 'Far', v: 2, pc: 3000 }, { name: 'Loose', v: 3, atLeastPc: 400 }, { name: 'Lost', v: 4 }];
        const words = photoWords(stars, NEIGHBORHOOD_PC).join(' ');
        expect(words).toMatch(/Past this map's edge.*Far \(9,800 light years\)/);
        expect(words).toMatch(/Too far for Hipparcos to measure well.*Loose \(at least 1,300 light years\) and Lost/);
    });
});

describe('photo view: locked on the galactic street about the Sun (owner, 2026-12-11)', () => {
    test('it is the street, the stars within 15.8 light years', () => {
        expect(PHOTO_VIEW_PLACE).toBe('both');
        expect(STREET_PC * 3.261564).toBeCloseTo(15.8, 1);
        expect(lockWords()).toContain('within 15.8 light years');
        expect(lockWords()).toContain('Unlock map');
        expect(lockWords()).toContain('zooming out goes on past the street');
    });

    test('a hover row no longer promises to centre the map, but keeps what a click still does', () => {
        expect(lockedRow(['Click to centre the map on it,', 'and show its orbit and its card'])).toEqual(['Click to show its orbit and its card', '(photo view keeps the Sun in the middle)']);
        expect(lockedRow(['Click to centre the map on it', 'and show its orbit'])).toEqual(['Click to show its orbit', '(photo view keeps the Sun in the middle)']);
        expect(lockedRow(['Click to centre the map on it'])[1]).toBe('unlock the map to centre on this');
        expect(lockedRow(['Click to centre the map on it', ''])[1]).toBe('unlock the map to centre on this');
        expect(lockedRow(['Click to centre the map on them'])[0]).toMatch(/^Photo view/);
    });

    test('every other row is left as it is', () => {
        const row = ['Sirius', 'in your photo'];
        expect(lockedRow(row)).toBe(row);
        expect(lockedRow(['Click to zoom in until they part'])).toEqual(['Click to zoom in until they part']);
    });
});

describe("photo view's globe for the stars the picture cannot show (owner, 2026-12-11)", () => {
    test("the arrow is the average of the unseen stars' directions, and moves as one comes into view", () => {
        const orion = photoStars(ORION);
        const all = photoWay(orion);
        const less = photoWay(orion.filter((s) => s.name !== 'Rigel'));
        expect(Math.hypot(...all)).toBeCloseTo(1, 6);
        expect(all.every((c, k) => Math.abs(c - less[k]) < 1e-9)).toBe(false);
    });

    test('the label: "Toward", then the names separated by commas, never split', () => {
        expect(towardLines(['Vega'])).toEqual(['Toward Vega']);
        const lines = towardLines(['Rigel', 'Betelgeuse', 'Bellatrix', 'Alnilam']);
        expect(lines.join(' ')).toBe('Toward Rigel, Betelgeuse, Bellatrix, Alnilam');
        for (const line of lines) expect(line.length).toBeLessThanOrEqual(18);
        expect(towardLines(['Alpha Centauri A and B'])).toEqual(['Toward', 'Alpha Centauri A and B']);
    });

    test('the words point to the globe only in photo view', () => {
        const stars = photoStars(ORION);
        expect(photoWords(stars, STREET_PC, { globes: true }).join(' ')).toMatch(/the yellow globe at the foot of the map points/);
        expect(photoWords(stars, STREET_PC).join(' ')).not.toMatch(/globe|dashed/);
    });
});

describe('the short globe label (owner, 2026-12-15)', () => {
    test('names the stars while they fit on one line', () => {
        expect(towardLabel(['Rigel'])).toEqual(['Toward Rigel']);
        expect(towardLabel(['Rigel', 'Saiph'])).toEqual(['Toward Rigel and Saiph']);
    });
    test('else says how many', () => {
        expect(towardLabel(['Canopus', 'Capella', 'Rigel', 'Betelgeuse'])).toEqual(['Toward 4 of your stars']);
        expect(towardLabel(['Betelgeuse', 'Aldebaran'], 20)).toEqual(['Toward 2 of your stars']);
    });
});

describe('the list of the photo\'s stars under the map (owner, 2026-12-15)', () => {
    const stars = [
        { hip: 3, name: 'Rigel', v: 0.1, pc: 264 },
        { hip: 1, name: 'Sirius', v: -1.4, pc: 2.64 },
        { hip: 4, name: 'Alnilam', v: 1.7, atLeastPc: 400 },
        { hip: 2, name: 'Wezen', v: 1.8, pc: 490 },
    ];
    test('nearest first, those with no distance last', () => {
        expect(photoList(stars, 1000).map((r) => r.star.name)).toEqual(['Sirius', 'Rigel', 'Wezen', 'Alnilam']);
    });
    test('says where each stands', () => {
        const rows = photoList(stars, 300, { seen: (s) => s.hip === 1, zoomOutHelps: true });
        expect(rows.map((r) => r.state)).toEqual(['shown', 'out', 'past', 'far']);
        expect(rows[0].text).toBe('8.6 light years, on the map');
        expect(rows[1].text).toBe('860 light years: zoom out to see it');
        expect(rows[2].text).toBe("1,600 light years, past this map's edge");
        expect(rows[3].text).toBe('too far for Hipparcos to measure well: at least 1,300 light years');
        expect(photoList(stars, 300, { zoomOutHelps: false })[1].text).toBe('860 light years: turned out of the picture');
    });
});
