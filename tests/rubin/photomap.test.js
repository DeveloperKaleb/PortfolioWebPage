import { describe, test, expect } from 'vitest';
import { parsePhoto, distanceOf, photoStars, photoPlace, photoWay, sideOnCamera, photoWords, PHOTO_MAX, PLACED_SNR } from '../../js/photomap.js';
import { photoLink, PHOTO_LINK_MAX, MAP_PAGE } from '../../js/skyphoto.js';
import { DISTANCES } from '../../js/skydistances.js';
import { STARS, STAR_COUNT } from '../../js/skystars.js';
import { NOTABLES } from '../../js/notables.js';
import { projector, TILT_3D } from '../../js/rubinview.js';
import { BLOCK_PC, NEIGHBORHOOD_PC } from '../../js/starview.js';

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
        const stars = [{ name: 'Near', v: 1, pc: 20 }, { name: 'Far', v: 2, pc: 2000 }, { name: 'Loose', v: 3, atLeastPc: 400 }, { name: 'Lost', v: 4 }];
        const words = photoWords(stars, NEIGHBORHOOD_PC).join(' ');
        expect(words).toMatch(/Past this map's edge.*Far \(6,500 light years\)/);
        expect(words).toMatch(/Too far for Hipparcos to measure well.*Loose \(at least 1,300 light years\) and Lost/);
    });
});
