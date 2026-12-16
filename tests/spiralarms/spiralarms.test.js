import { describe, it, expect } from 'vitest';
import { ARMS, armRadius, armWidth, armBands, maserPlaces, fromCentre, toMap, R0_KPC } from '../../js/spiralarms.js';
import { MASERS } from '../../js/masers.js';
import { skyToMap, SAG_A } from '../../js/centauri.js';

const arm = (id) => ARMS.find((a) => a.id === id);
const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

describe('the arm fits (Reid et al. 2019, Table 2)', () => {
    it('pass through their kink radius at the kink', () => {
        for (const a of ARMS) expect(armRadius(a, a.kink)).toBeCloseTo(a.rKink, 10);
    });
    it('widen outward, 42 pc per kpc', () => {
        const a = arm('perseus');
        expect(armWidth(a, a.kink)).toBeCloseTo(a.width, 10);
        expect(armWidth(a, a.kink - 20)).toBeGreaterThan(a.width);
    });
    it('put the arms where the paper does near the Sun', () => {
        /* Toward the anticentre (azimuth 0): the Local Arm about 380 pc out, Perseus about
           1.9 kpc out; toward the centre, Sagittarius about 1.3 kpc in. */
        expect(armRadius(arm('local'), 0) - R0_KPC).toBeCloseTo(0.38, 1);
        expect(armRadius(arm('perseus'), 0) - R0_KPC).toBeCloseTo(1.92, 1);
        expect(R0_KPC - armRadius(arm('sagittarius'), 0)).toBeCloseTo(1.28, 1);
    });
});

describe('frames', () => {
    it('the Galactic Centre is toward Sagittarius A* on the map', () => {
        const toward = toMap(fromCentre(0, 0)).map((v) => v / (R0_KPC * 1000));
        const sagA = skyToMap(SAG_A.ra, SAG_A.dec, 1);
        expect(apart(toward, sagA)).toBeLessThan(0.002);
    });
    it('the Sun is at the middle', () => {
        expect(Math.hypot(...fromCentre(R0_KPC, 0))).toBeCloseTo(0, 6);
    });
});

describe('armBands', () => {
    it('finds three arms in the neighborhood, Perseus measured throughout', () => {
        const near = ARMS.filter((a) => armBands(a, 2000).length).map((a) => a.id);
        expect(near).toEqual(['sagittarius', 'local', 'perseus']);
        expect(armBands(arm('perseus'), 2000).every((r) => r.measured)).toBe(true);
    });
    it('hatches the Local Arm past its last maser, and the runs meet', () => {
        const runs = armBands(arm('local'), 2000);
        expect(runs.map((r) => r.measured)).toEqual([false, true]);
        expect(runs[1].points[0]).toBe(runs[0].points.at(-1));
    });
    it('keeps every band a band: the edges either side of the middle line', () => {
        for (const a of ARMS) {
            for (const run of armBands(a, 4000)) {
                for (const q of run.points) {
                    expect(apart(q.inner, q.centre)).toBeGreaterThan(0);
                    expect(apart(q.inner, q.centre)).toBeCloseTo(apart(q.outer, q.centre), 6);
                }
            }
        }
    });
});

describe('the masers', () => {
    it('are the whole table, nearly all in an arm', () => {
        expect(MASERS.length).toBe(199);
        expect(MASERS.filter((m) => m.arm).length).toBe(184);
        for (const m of MASERS.filter((x) => x.arm)) expect(ARMS.some((a) => a.id === m.arm)).toBe(true);
    });
    it('place Orion at its parallax, about 1,350 light years', () => {
        const orion = maserPlaces().find((m) => m.alias === 'Orion');
        expect(orion.pc).toBeCloseTo(1000 / orion.plx, 6);
        expect(orion.pc).toBeGreaterThan(400);
        expect(orion.pc).toBeLessThan(430);
        expect(Math.hypot(...orion.at)).toBeCloseTo(orion.pc, 6);
        expect(orion.nearPc).toBeLessThan(orion.pc);
        expect(orion.farPc).toBeGreaterThan(orion.pc);
        expect(orion.armName).toBe('Local Arm');
    });
    it('cap a bar whose parallax error is as big as the parallax', () => {
        const wide = maserPlaces({ masers: [{ name: 'test', ra: 0, dec: 0, plx: 0.05, ePlx: 0.06, arm: null }] })[0];
        expect(wide.farPc).toBe(30000);
        expect(wide.armName).toBe(null);
    });
});
