/* What "Go to" finds beyond the star systems (owner, 2026-12-28: goal 3, "let anyone find
 * one by name"; typing "Pluto" had found nothing). The Solar System's own things - the
 * planets and tundrs, the round moons, the objects marked on the map, the spacecraft -
 * and the objects that only have cards, as rows like the systems' (SYSTEMS in
 * js/centauri.js); and Sagittarius A*, which the map cannot reach but can point to.
 *
 * With nothing typed the list stays short (`listed`: planets, tundrs and named worlds);
 * the rest are found by typing. Pure: no DOM.
 */
import { SAG_A } from './centauri.js';
import { displayName, properName, au } from './rubinview.js';

/* The Moon is Luna on this site; everyone looks for it as the Moon. */
const CALLED = { Luna: 'Luna, the Moon' };
const ALIASES = { Luna: ['The Moon', 'Moon'] };

const CRAFT_AT = { L1: 'near Earth', L2: 'near Earth', Luna: 'at the Moon' };
const CRAFT_ALIASES = { jwst: ['JWST', 'Webb'], osirisApex: ['OSIRIS-REx'] };

/* How far about a body its view reaches, in AU: enough to hold the Sun too, so it is seen
   compared with home (as notableViewPc does for the stars). */
export const solarViewAU = (body) => Math.hypot(body.x, body.y, body.z ?? 0) * 1.25;
/* About a moon, enough to hold what it circles. */
export const moonViewAU = (moon) => moon.a * 1.6;
/* About a craft that stays by Earth or the Moon, enough to hold Earth and the Moon. */
const NEAR_EARTH_AU = 0.016;

/* The rows, in list order: planets and tundrs, marked objects nearest first, moons, craft,
   objects with only a card. Each: id, name, aliases, far (its distance or place, in a few
   words), kind, key (what picking it picks), body and viewAU (none for a card alone). */
export function solarPlaces({ planets, moons, marks, crafts, dark = [] }) {
    const row = (kind, key, name, far, extra) => ({ id: `solar-${key.replace(/[^\w-]/g, '-')}`, kind, key, name, far, members: [], aliases: [], listed: false, ...extra });
    const fromSun = (b) => Math.hypot(b.x, b.y, b.z ?? 0);
    return [
        ...planets.map((p) => row('world', `world:${p.name}`, p.name, au(fromSun(p)), { body: p, viewAU: solarViewAU(p), listed: true })),
        ...[...marks].sort((a, b) => fromSun(a.entry.now) - fromSun(b.entry.now)).map(({ entry, kind }) => row('object', entry.designation, displayName(entry), au(entry.now.r), {
            markKind: kind, aliases: [entry.designation, entry.name], body: entry.now, viewAU: solarViewAU(entry.now), listed: kind === 'passes' && Boolean(properName(entry)),
        })),
        ...moons.map((m) => row('moon', `world:${m.name}`, CALLED[m.name] ?? m.name, `orbits ${m.parent}`, { aliases: ALIASES[m.name] ?? [], body: m, viewAU: moonViewAU(m) })),
        ...crafts.map((c) => row('craft', `craft:${c.item.id}`, c.item.name, c.place ? CRAFT_AT[c.place] ?? `at ${c.place}` : au(fromSun(c)), {
            active: c.item.active, aliases: CRAFT_ALIASES[c.item.id] ?? [], body: c, viewAU: CRAFT_AT[c.place] ? NEAR_EARTH_AU : solarViewAU(c),
        })),
        ...dark.map((e) => row('card', e.designation, displayName(e), 'card only', { aliases: [e.designation, e.name] })),
    ];
}

/* The centre of the galaxy, last in the list: far past the map's edge, so choosing it shows
   the way there instead. */
export const SAG_A_ROW = {
    id: 'sagittariusa', name: 'Sagittarius A*', confirmedPlanets: 0, listed: true, wayOnly: true,
    aliases: ['SagA', 'Sgr A*', 'centre of the Milky Way', 'center of the Milky Way', 'centre of the galaxy', 'center of the galaxy', 'galactic centre', 'galactic center'],
    farText: `${SAG_A.lightYears.toLocaleString('en-US')} ly`,
    typeText: `The supermassive black hole at the centre of the Milky Way, about ${SAG_A.millionSuns} million times the Sun's mass`,
    members: [{ key: 'body:sagittariusa', name: 'Sagittarius A*', type: 'BH' }],
};

/* Said under the map once it points there. edgeLy: how far the map shown reaches. */
export function sagAText(edgeLy) {
    const times = Math.round(SAG_A.lightYears / edgeLy);
    return `Sagittarius A* is ${SAG_A.lightYears.toLocaleString('en-US')} light years away, about ${times.toLocaleString('en-US')} times as far as this map reaches. The arrow marked "Toward SagA" points the way.`;
}

/* When nothing is found: why, and what to try. hidden: whether the filter is what hid it. */
export function nothingFound(typed, hidden) {
    const name = typed.trim();
    if (!name) return 'Nothing here matches the filter.';
    if (hidden) return `The filter is hiding "${name}". Clear it to go there.`;
    return `"${name}" is not on this map. Try a planet, a moon, a spacecraft, a star or a black hole.`;
}
