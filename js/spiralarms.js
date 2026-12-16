/* The Milky Way's spiral arms on the galactic map (owner, 2026-12-14: "display the arms
 * ... interpolated into some sort of uncertainty display"). Gaia's stars alone show no
 * arms inside the neighborhood: the Sun sits in the Local Arm, and young stars spread
 * nearly evenly to 2,000 pc. The arms are known mostly from radio: gas (21 cm hydrogen
 * and CO), and best of all from masers in regions where massive stars are forming, whose
 * parallaxes radio telescopes measure across the galaxy. Reid, Menten, Brunthaler et al.
 * 2019 (ApJ 885, 131) fitted a log-periodic spiral to each arm's masers, with a "kink"
 * where its pitch angle changes, and an arm width; their Table 2 is ARMS below.
 *
 * The uncertainty is drawn, not hidden: an arm is a band as wide as the fit says (90% of
 * its regions lie inside), solid over the stretch of azimuth where masers were measured,
 * and hatched where the fit is carried on past them (EXTEND_DEG). The masers themselves
 * are dots with their distance error bars (js/masers.js).
 *
 * Frames: the paper's is centred on the Galactic Centre, with the Sun at (0, R0) and
 * azimuth beta 0 toward the Sun, growing the way the galaxy turns. The map's is centred
 * on the Sun (js/centauri.js); galactic coordinates there are x toward the centre, y toward
 * longitude 90 degrees, z toward the galaxy's north pole, all in parsecs. The arms are drawn
 * in the plane z = 0, through the Sun: the Sun's 20 pc or so above the plane is far below
 * an arm's width.
 */
import { galacticToMap, skyToMap } from './centauri.js';
import { MASERS } from './masers.js';

/* The paper's distance to the Galactic Centre, which its fits assume (kpc). */
export const R0_KPC = 8.15;
/* Arms widen outward, 42 pc per kpc (Reid et al. 2014, adopted in the 2019 fits). */
export const WIDTH_GROWTH = 0.042;
/* A band holds 90% of an arm's regions: 1.645 of its Gaussian widths either side. */
export const BAND_SIGMAS = 1.645;
/* How far past its last measured maser an arm is carried on, hatched (degrees of azimuth). */
export const EXTEND_DEG = 40;

/* Reid et al. 2019, Table 2: the azimuth range of the parallax data (from, to), the kink's
   azimuth and radius, the pitch angles before and after it (degrees), and the arm's
   Gaussian width at the kink (kpc). */
export const ARMS = [
    { id: '3kpc', name: '3-kpc Arm', from: 15, to: 18, kink: 15, rKink: 3.52, before: -4.2, after: -4.2, width: 0.18 },
    { id: 'norma', name: 'Norma Arm', from: 5, to: 54, kink: 18, rKink: 4.46, before: -1.0, after: 19.5, width: 0.14 },
    { id: 'scutum', name: 'Scutum–Centaurus Arm', from: 0, to: 104, kink: 23, rKink: 4.91, before: 14.1, after: 12.1, width: 0.23 },
    { id: 'sagittarius', name: 'Sagittarius–Carina Arm', from: 2, to: 97, kink: 24, rKink: 6.04, before: 17.1, after: 1.0, width: 0.27 },
    { id: 'local', name: 'Local Arm', also: 'the Orion Arm', from: -8, to: 34, kink: 9, rKink: 8.26, before: 11.4, after: 11.4, width: 0.31 },
    { id: 'perseus', name: 'Perseus Arm', from: -23, to: 115, kink: 40, rKink: 8.87, before: 10.3, after: 8.7, width: 0.35 },
    { id: 'outer', name: 'Outer Arm', from: -16, to: 71, kink: 18, rKink: 12.24, before: 3.0, after: 9.4, width: 0.65 },
];

const D = Math.PI / 180;
const pitchAt = (arm, beta) => (beta < arm.kink ? arm.before : arm.after);
/* The arm's radius from the Galactic Centre at azimuth beta (degrees), kpc:
   ln(R / Rkink) = -(beta - beta_kink) tan(pitch). */
export const armRadius = (arm, beta) => arm.rKink * Math.exp(-(beta - arm.kink) * D * Math.tan(pitchAt(arm, beta) * D));
/* Its Gaussian width there, kpc. */
export const armWidth = (arm, beta) => arm.width + WIDTH_GROWTH * (armRadius(arm, beta) - arm.rKink);
/* A point of the plane, from the centre's frame (kpc, degrees) to galactic about the Sun (pc). */
export const fromCentre = (rKpc, beta) => [(R0_KPC - rKpc * Math.cos(beta * D)) * 1000, rKpc * Math.sin(beta * D) * 1000, 0];
/* And a galactic point about the Sun (pc) into the map's frame (pc). */
export const toMap = (g) => galacticToMap(g);

/* An arm's band near the Sun: runs of points along it, each with the centre and both
   edges in the map's frame (pc), and whether the run is measured or carried on. Only the
   stretches whose centre comes within reachPc (plus the band's own half width) of the Sun
   are kept, split where they leave it. */
export function armBands(arm, reachPc, { stepDeg = 0.5 } = {}) {
    const runs = [];
    let run = null;
    for (let beta = arm.from - EXTEND_DEG; beta <= arm.to + EXTEND_DEG + 1e-9; beta += stepDeg) {
        const r = armRadius(arm, beta);
        const half = (BAND_SIGMAS * armWidth(arm, beta)) / Math.cos(pitchAt(arm, beta) * D);
        const centre = fromCentre(r, beta);
        const near = Math.hypot(centre[0], centre[1]) <= reachPc + half * 1000;
        const measured = beta >= arm.from && beta <= arm.to;
        if (!near) {
            if (run) runs.push(run);
            run = null;
            continue;
        }
        /* Measured meets carried on: the new run starts at the old one's last point, so the
           two meet without a gap. */
        if (run && run.measured !== measured) {
            runs.push(run);
            run = { measured, points: [run.points.at(-1)] };
        }
        run ??= { measured, points: [] };
        run.points.push({ beta, centre: toMap(centre), inner: toMap(fromCentre(r - half, beta)), outer: toMap(fromCentre(r + half, beta)) });
    }
    if (run) runs.push(run);
    return runs.filter((r) => r.points.length > 1);
}

/* Each maser in the map's frame (pc): where its parallax puts it, and the ends of its
   distance error bar (one sigma of parallax), with its arm. A bar whose far end has no
   parallax left (the error as big as the parallax) stops at farCapPc. */
export function maserPlaces({ farCapPc = 30000, masers = MASERS } = {}) {
    return masers.map((m) => {
        const onMap = (pc) => skyToMap(m.ra, m.dec, pc);
        const pc = 1000 / m.plx;
        const nearPc = 1000 / (m.plx + m.ePlx);
        const farPc = m.ePlx < m.plx ? Math.min(farCapPc, 1000 / (m.plx - m.ePlx)) : farCapPc;
        return { ...m, pc, nearPc, farPc, at: onMap(pc), nearAt: onMap(nearPc), farAt: onMap(farPc), armName: ARMS.find((a) => a.id === m.arm)?.name ?? null };
    });
}
