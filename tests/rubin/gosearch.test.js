import { describe, it, expect } from 'vitest';
import { solarPlaces, SAG_A_ROW, sagAText, nothingFound } from '../../js/gosearch.js';
import { mapData, sections } from '../../js/rubinview.js';
import { craftOn } from '../../js/spacecraft.js';
import { SYSTEMS, findSystems } from '../../js/centauri.js';
import { NOTABLE_LIST } from '../../js/notables.js';

const entry = (over) => ({
    H: 3, errH: 0.3, hSource: 'catalogue (JPL)', detections: 0, sizeFrom: 'brightness', chance: 0.9, chanceGrundy: 0.6,
    chanceIfDark: 1, passes: true, flags: [], watch: false, orbit: { a: 45, e: 0.1, i: 5, q: 40.5 }, orbitQuality: null, ...over,
});
const at = (x, y) => ({ r: Math.hypot(x, y), x, y, z: 0, V: 20, detectable: true });
const digest = {
    format: 1, date: '2026-12-28', counts: {},
    entries: [
        entry({ designation: '136199', name: '136199 Eris (2003 UB313)', now: at(80, 52) }),
        entry({ designation: '134340', name: '134340 Pluto (1930 BM)', orbit: { a: 39.5 }, now: at(20.2, -29.3) }),
        entry({ designation: '2026 ED138', name: '(2026 ED138)', flags: ['disputed'], now: at(2.7, -44.6) }),
        entry({ designation: '2026 DE92', name: '(2026 DE92)', passes: false, flags: ['largeIfDark'], now: at(50, 10) }),
    ],
};
const data = mapData(digest);
const rows = solarPlaces({
    planets: data.planets, moons: data.moons, marks: data.marks,
    crafts: craftOn(data.jd, data.planets, data.moons).shown, dark: sections(digest).largeIfDark,
});
const all = [SYSTEMS[0], ...rows, ...SYSTEMS.slice(1), ...NOTABLE_LIST.map((n) => n.system), SAG_A_ROW];
const first = (typed) => findSystems(typed, all)[0];

describe('"Go to" finds a famous name (NOTES.md, goal 3)', () => {
    it.each([
        ['Pluto', 'Pluto'], ['jupiter', 'Jupiter'], ['Eris', 'Eris'], ['earth', 'Earth'], ['mars', 'Mars'],
        ['moon', 'Luna, the Moon'], ['the moon', 'Luna, the Moon'], ['europa', 'Europa'], ['io', 'Io'], ['charon', 'Charon'],
        ['voyager', 'Voyager 1'], ['voyager 2', 'Voyager 2'], ['jwst', 'James Webb Space Telescope'],
        ['ED138', '2026 ED138'], ['2003 UB313', 'Eris'], ['de92', '2026 DE92'],
        ['trappist', 'TRAPPIST-1'], ['TRAPPIST-1e', 'TRAPPIST-1'], ['north star', 'Polaris'], ['Gaia BH1', 'Gaia BH1'],
        ['sagittarius', 'Sagittarius A*'], ['Sgr A*', 'Sagittarius A*'], ['proxima', 'Alpha Centauri'],
    ])('%s', (typed, name) => expect(first(typed)?.name).toBe(name));

    it('gives every row an id of its own', () => {
        expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    });
});

describe('where choosing one goes', () => {
    it('holds the Sun in the picture, or, for a moon, what it circles', () => {
        for (const r of rows.filter((s) => s.kind === 'world' || s.kind === 'object')) {
            expect(r.viewAU).toBeGreaterThan(Math.hypot(r.body.x, r.body.y, r.body.z ?? 0));
        }
        for (const r of rows.filter((s) => s.kind === 'moon')) expect(r.viewAU).toBeGreaterThan(r.body.a);
    });

    it('has a body for everything but a card alone', () => {
        for (const r of rows) expect(Number.isFinite(r.body?.x)).toBe(r.kind !== 'card');
    });

    it('lists only planets, tundrs and named worlds before anything is typed', () => {
        const listed = rows.filter((r) => r.listed).map((r) => r.name);
        expect(listed).toEqual(expect.arrayContaining(['Earth', 'Jupiter', 'Pluto', 'Eris']));
        expect(listed).not.toContain('2026 ED138');
        expect(listed.length).toBeLessThan(15);
    });
});

describe('what cannot be shown is said', () => {
    it('Sagittarius A*: how far, and how far past the map', () => {
        expect(sagAText(6523)).toMatch(/^Sagittarius A\* is 26,670 light years away, about 4 times as far/);
    });

    it('nothing found: why', () => {
        expect(nothingFound('Andromeda ', false)).toBe('"Andromeda" is not on this map. Try a planet, a moon, a spacecraft, a star or a black hole.');
        expect(nothingFound('Pluto', true)).toBe('The filter is hiding "Pluto". Clear it to go there.');
        expect(nothingFound('', false)).toBe('Nothing here matches the filter.');
    });
});
