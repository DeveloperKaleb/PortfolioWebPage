import { describe, it, expect } from 'vitest';
import { NOTABLE_LIST, notableViewPc, BLACK_HOLE_REACH_PC } from '../../js/notables.js';
import { BLACK_HOLES } from '../../js/blackholes.js';
import { SYSTEMS, kindsOf, filterSystems, starKind, GO_KINDS, memberTypeText } from '../../js/centauri.js';
import { holdsNotable, BLOCK_PC, NEIGHBORHOOD_PC, STREET_PC } from '../../js/starview.js';

const byId = Object.fromEntries(NOTABLE_LIST.map((n) => [n.id, n]));

describe('the notable objects', () => {
    it('are the fifteen chosen and the black holes, each with an id of its own', () => {
        expect(NOTABLE_LIST.filter((n) => n.kind !== 'blackhole').map((n) => n.id).sort()).toEqual([
            'aldebaran', 'antares', 'arcturus', 'betelgeuse', 'deneb', 'hyades',
            'orionnebula', 'pleiades', 'polaris', 'rigel', 'rxj1856', 'tabby', 'trappist1', 'vega', 'velapulsar',
        ]);
        expect(new Set(NOTABLE_LIST.map((n) => n.id)).size).toBe(NOTABLE_LIST.length);
        const systemIds = new Set(SYSTEMS.map((s) => s.id));
        for (const n of NOTABLE_LIST) expect(systemIds.has(n.id)).toBe(false);
    });

    it('all lie past the street, and inside the neighborhood', () => {
        for (const n of NOTABLE_LIST) {
            expect(n.pc).toBeGreaterThan(STREET_PC);
            expect(n.pc).toBeLessThanOrEqual(NEIGHBORHOOD_PC);
        }
    });

    it('are marked in the block or only from the neighborhood, by where they are', () => {
        for (const id of ['vega', 'arcturus', 'trappist1', 'aldebaran', 'hyades', 'rxj1856', 'polaris', 'pleiades', 'betelgeuse', 'antares', 'gaiabh21']) {
            expect(byId[id].rungPc).toBe(BLOCK_PC);
            expect(holdsNotable(BLOCK_PC, byId[id].pc)).toBe(true);
        }
        for (const id of ['rigel', 'velapulsar', 'orionnebula', 'gaiabh1', 'tabby', 'deneb']) {
            expect(byId[id].rungPc).toBe(NEIGHBORHOOD_PC);
            expect(holdsNotable(BLOCK_PC, byId[id].pc)).toBe(false);
            expect(holdsNotable(NEIGHBORHOOD_PC, byId[id].pc)).toBe(true);
        }
    });

    it("say where their distances disagree, Betelgeuse's above all", () => {
        const text = byId.betelgeuse.rows.flat().join(' ');
        expect(text).toContain('500 to 720 light years');
        expect(text).toContain('van Leeuwen 2007');
        expect(text).toContain('Joyce et al. 2020');
        expect(text).toContain('Harper et al. 2017');
        expect(byId.betelgeuse.system.farText).toBe('~500 to 720 ly');
        expect(byId.deneb.system.farText).toBe('~1,400 to 2,600 ly');
        expect(byId.vega.system.farText).toBe('25 ly');
        expect(byId.tabby.system.farText).toBe('1,430 ly');
    });

    it('each have their own view, holding the Sun too when near', () => {
        expect(notableViewPc(byId.vega.pc)).toBeGreaterThan(byId.vega.pc);
        expect(notableViewPc(byId.gaiabh1.pc)).toBe(100);
    });
});

describe('the kinds they bring', () => {
    it('tell giants and supergiants from dwarfs, in their own colours', () => {
        expect(starKind('K1.5 III')).toMatchObject({ colour: 'orange', giant: 'giant' });
        expect(starKind('M2 Iab')).toMatchObject({ colour: 'red', giant: 'supergiant' });
        expect(starKind('B8 Ia').words).toMatch(/^a blue supergiant/);
        expect(starKind('F7 Ib').words).toMatch(/^a yellow supergiant/);
        expect(starKind('K1.5 III').words).toMatch(/^an orange giant/);
        expect(starKind('K1 V').giant).toBeUndefined();
        expect(starKind('M5.5 Ve').giant).toBeUndefined();
        expect(starKind('G2 V').words).toMatch(/yellow dwarf/);
    });

    it('give clusters and nebulae words of their own, without a spectral type', () => {
        expect(memberTypeText({ type: 'CL' })).toMatch(/^a star cluster/);
        expect(memberTypeText({ type: 'NEB' })).toMatch(/^a nebula/);
    });

    it('can each be filtered for in "Go to"', () => {
        const systems = NOTABLE_LIST.map((n) => n.system);
        const ids = (kinds) => filterSystems(systems, { kinds: new Set(kinds) }).map((s) => s.id).sort();
        expect(ids(['supergiant'])).toEqual(['antares', 'betelgeuse', 'deneb', 'polaris', 'rigel']);
        expect(ids(['giant'])).toEqual(['aldebaran', 'arcturus']);
        expect(ids(['cluster'])).toEqual(['hyades', 'pleiades']);
        expect(ids(['nebula'])).toEqual(['orionnebula']);
        expect(ids(['neutronstar'])).toEqual(['rxj1856', 'velapulsar']);
        /* Every DR4 black hole within the neighborhood's 2,000 pc (owner, 2026-12-14): Gaia BH7, 2,118 pc out, is not. */
        expect(ids(['blackhole'])).toEqual(['gaiabh1', 'gaiabh11', 'gaiabh12', 'gaiabh14', 'gaiabh16', 'gaiabh17', 'gaiabh18', 'gaiabh19', 'gaiabh2', 'gaiabh20', 'gaiabh21', 'gaiabh22', 'gaiabh23', 'gaiabh24', 'gaiabh25', 'gaiabh26', 'gaiabh3', 'gaiabh4', 'gaiabh5', 'gaiabh6', 'gaiabh8']);
        expect(ids(['white'])).toEqual(['tabby', 'vega']);
        expect(ids(['red'])).toEqual(['trappist1']);
        expect(filterSystems(systems, { planets: true }).map((s) => s.id)).toEqual(['trappist1']);
        const offered = new Set(GO_KINDS.map((k) => k.id));
        for (const s of systems) for (const k of kindsOf(s)) expect(offered.has(k)).toBe(true);
    });
});

describe('the black holes, from Gaia DR4 (owner, 2026-12-11)', () => {
    const holes = NOTABLE_LIST.filter((n) => n.kind === 'blackhole');

    it('are every confirmed one out to the neighborhood edge, nearest Gaia BH21', () => {
        expect(BLACK_HOLE_REACH_PC).toBe(NEIGHBORHOOD_PC);
        expect(holes).toHaveLength(BLACK_HOLES.filter((h) => 1000 / h.parallaxMas <= NEIGHBORHOOD_PC).length);
        const nearest = holes.reduce((a, b) => (a.pc < b.pc ? a : b));
        expect(nearest.id).toBe('gaiabh21');
        expect(nearest.pc).toBeCloseTo(199, 0);
        expect(nearest.rows[0][1]).toBe('a black hole, the nearest known');
        for (const h of holes) if (h !== nearest) expect(h.rows[0][1]).toBe('a black hole');
    });

    it("use DR4's corrected parallaxes and masses: Gaia BH1 is about 1,540 light years and 8.7 Suns now", () => {
        expect(byId.gaiabh1.rows[1][0]).toBe('About 1,540 light years');
        expect(byId.gaiabh1.rows[2][0]).toBe("About 8.7 times the Sun's mass,");
        expect(byId.gaiabh21.rows[3][0]).toMatch(/^A white dwarf/);
        expect(byId.gaiabh6.rows[3][0]).toMatch(/^A hot subdwarf star/);
        for (const h of holes) expect(h.rows.at(-1)[1]).toMatch(/Gaia DR4/);
    });

    it('say when each was first found', () => {
        expect(byId.gaiabh1.rows[4][1]).toMatch(/^in 2022/);
        expect(byId.gaiabh3.rows[4][1]).toMatch(/^in 2024/);
        expect(byId.gaiabh21.rows[4][1]).toMatch(/^in Gaia DR4, 2026/);
    });
});
