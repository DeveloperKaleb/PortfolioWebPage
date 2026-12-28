/* Notable objects on the galactic map (owner, 2026-11-19): famous names a reader might
 * wonder "where is that?" about, and examples that fill a gap in what the map teaches (a
 * neutron star, a cluster, a nebula). Each is marked before the pointer comes near, but
 * only once the place's galactic map reaches it (holdsNotable, js/starview.js), and each
 * is a place in "Go to".
 *
 * Most are too bright for Gaia to measure (it was built for faint stars), so they are not
 * in the tiles: their places come from the measurements cited, and where those disagree
 * the words say so. Positions are J2000 sky places (SIMBAD's; the Hyades' is its 515
 * members' mean, Babusiaux et al. 2018) and a distance in parsecs. Checked against the
 * catalogues on 2026-11-19: tools/simbadcheck/report.txt.
 * kind: 'star', 'neutronstar', 'blackhole', 'cluster' or 'nebula'; type: a spectral type
 * for stars ('NS', 'BH', 'CL', 'NEB' otherwise), which "Go to"'s symbol and filter read.
 */
import { BLOCK_PC, NEIGHBORHOOD_PC, lightYears } from './starview.js';
import { BLACK_HOLES } from './blackholes.js';

export const NOTABLES = [
    {
        id: 'vega', found: 'by eye, since antiquity', name: 'Vega', kind: 'star', type: 'A0 V', ra: 279.23473, dec: 38.78369, pc: 7.68,
        where: 'in Lyra', source: 'Hipparcos (van Leeuwen 2007)',
        facts: [
            ['A white star about twice the Sun\'s mass,', 'spinning so fast it bulges at its middle'],
            ['The first star after the Sun to be photographed,', 'in 1850'],
        ],
    },
    {
        id: 'arcturus', found: 'by eye, since antiquity', name: 'Arcturus', kind: 'star', type: 'K1.5 III', ra: 213.91530, dec: 19.18241, pc: 11.26,
        where: 'in Boötes', source: 'Hipparcos (van Leeuwen 2007)',
        facts: [
            ['An orange giant:', 'a star like the Sun grown old, swollen to about 25 times its width'],
            ['The brightest star', 'in the northern half of the sky'],
        ],
    },
    {
        /* Added 2026-12-28: one of the goals' own examples (NOTES.md, goal 3). One of Gaia's
           1% stars itself: its place and parallax are Gaia DR4's (source_id
           2635476908753563008, epoch 2017.5), as saved in tools/gaiastars/raw: 80.2095 mas
           less its tentative bias of -0.0528, so 80.2623 mas. */
        id: 'trappist1', found: 'in 1999, in a survey for cool, faint stars nearby (Gizis et al. 2000); its planets, by the TRAPPIST telescope in Chile and others (Gillon et al. 2016 and 2017)', name: 'TRAPPIST-1', kind: 'star', type: 'M8 V', ra: 346.6269110, dec: -5.0437279, pc: 12.459,
        where: 'in Aquarius', source: "Gaia DR4's parallax, corrected by its tentative bias (Gaia Collaboration, Brown et al. 2026)",
        planets: ['b', 'c', 'd', 'e', 'f', 'g', 'h'],
        facts: [
            ['A red dwarf only a little wider than Jupiter,', 'too faint to see without a large telescope'],
            ['Seven rocky planets, all roughly Earth\'s size,', 'circle closer to it than Mercury does to the Sun'],
            ['Up to four of them', 'may be the right warmth for liquid water'],
        ],
    },
    {
        id: 'aldebaran', found: 'by eye, since antiquity', name: 'Aldebaran', kind: 'star', type: 'K5 III', ra: 68.98016, dec: 16.50930, pc: 20.43,
        where: 'in Taurus', source: 'Hipparcos (van Leeuwen 2007)',
        facts: [
            ['An orange giant', 'about 45 times the Sun\'s width'],
            ['The eye of Taurus.', 'It lies in front of the Hyades, not among them: less than half as far'],
        ],
    },
    {
        id: 'hyades', found: 'by eye, since antiquity', name: 'Hyades', kind: 'cluster', type: 'CL', ra: 67.689, dec: 16.845, pc: 47.5,
        where: 'in Taurus', source: 'Gaia DR2 (Gaia Collaboration, Babusiaux et al. 2018)',
        facts: [
            ['The nearest star cluster:', 'hundreds of stars born together, about 650 million years ago'],
            ['The V of the bull\'s face', 'in Taurus'],
        ],
    },
    {
        id: 'rxj1856', found: "as an X-ray source in the Einstein satellite's slew survey (Elvis et al. 1992); shown with ROSAT to be a lone neutron star (Walter, Wolk & Neuhäuser 1996)", name: 'RX J1856.5−3754', kind: 'neutronstar', type: 'NS', ra: 284.14917, dec: -37.91000, pc: 123,
        where: 'in Corona Australis', source: 'Walter et al. 2010',
        facts: [
            ['A neutron star:', 'the collapsed core of a star that exploded, about 25 km across'],
            ['One of the nearest neutron stars known,', 'glowing in X-rays with its own heat'],
        ],
    },
    {
        id: 'polaris', found: 'by eye, since antiquity', name: 'Polaris', aliases: ['North Star', 'Pole Star'], kind: 'star', type: 'F8 Ib', ra: 37.95456, dec: 89.26411, pc: 133,
        where: 'in Ursa Minor', source: 'Hipparcos (van Leeuwen 2007); 447 by its companion (Bond et al. 2018)',
        farWords: 'About 430 to 450 light years',
        facts: [
            ['The North Star: a yellow supergiant', 'that swells and shrinks every 4 days'],
            ['Almost straight above Earth\'s north pole,', 'so the night sky seems to turn about it'],
        ],
    },
    {
        id: 'pleiades', found: 'by eye, since antiquity', name: 'Pleiades', aliases: ['Seven Sisters', 'M45'], kind: 'cluster', type: 'CL', ra: 56.85, dec: 24.1167, pc: 136,
        where: 'in Taurus', source: 'Gaia DR2 (Gaia Collaboration, Babusiaux et al. 2018)',
        facts: [
            ['The Seven Sisters:', 'over a thousand stars born together, about 100 million years ago'],
            ['The best-known star cluster;', 'six or seven of its stars can be seen by eye'],
        ],
    },
    {
        id: 'betelgeuse', found: 'by eye, since antiquity', name: 'Betelgeuse', kind: 'star', type: 'M2 Iab', ra: 88.79294, dec: 7.40706, pc: 168,
        where: 'in Orion', source: 'its pulsations, 550 ly (Joyce et al. 2020); Hipparcos alone, 500 (van Leeuwen 2007); radio and Hipparcos together, 720 (Harper et al. 2017)',
        farWords: 'About 500 to 720 light years',
        facts: [
            ['A red supergiant: in the Sun\'s place', 'it would swallow the orbits of Mercury, Venus, Earth and Mars'],
            ['Expected to explode as a supernova,', 'though perhaps not for 100,000 years'],
            ['Why so unsure how far:', 'too bright for Gaia, and wider than the shift a parallax measures, with a boiling surface that moves its centre of light'],
            ['A faint companion was reported in 2025;', 'once its orbit is measured, it may settle the distance'],
        ],
    },
    {
        id: 'antares', found: 'by eye, since antiquity', name: 'Antares', kind: 'star', type: 'M1.5 Iab', ra: 247.35192, dec: -26.43200, pc: 170,
        where: 'in Scorpius', source: 'Hipparcos (van Leeuwen 2007)',
        farWords: 'About 550 light years',
        facts: [
            ['A red supergiant', 'about 700 times the Sun\'s width'],
            ['Its name means "rival of Mars",', 'for its colour'],
        ],
    },
    {
        id: 'rigel', found: 'by eye, since antiquity', name: 'Rigel', kind: 'star', type: 'B8 Ia', ra: 78.63447, dec: -8.20164, pc: 265,
        where: 'in Orion', source: 'Hipparcos (van Leeuwen 2007)',
        farWords: 'About 860 light years',
        facts: [
            ['A blue supergiant', 'giving off about 120,000 times the Sun\'s light'],
            ['Orion\'s brightest star,', 'at the corner opposite Betelgeuse'],
        ],
    },
    {
        id: 'velapulsar', found: 'by radio, at Molonglo, Australia (Large, Vaughan & Mills 1968)', name: 'Vela pulsar', kind: 'neutronstar', type: 'NS', ra: 128.83588, dec: -45.17635, pc: 287,
        where: 'in Vela', source: 'its parallax by radio (Dodson et al. 2003)',
        facts: [
            ['A neutron star spinning 11 times a second,', 'sweeping a beam of radio across Earth with each turn'],
            ['Left by a supernova', 'about 11,000 years ago'],
        ],
    },
    {
        id: 'orionnebula', found: 'through a telescope, by Nicolas-Claude Fabri de Peiresc, 26 November 1610 (in his notes, published by Bigourdan in 1916)', name: 'Orion Nebula', aliases: ['M42'], kind: 'nebula', type: 'NEB', ra: 83.82208, dec: -5.39111, pc: 414,
        where: 'in Orion', source: 'its stars\' parallaxes by radio (Menten et al. 2007)',
        facts: [
            ['A cloud of gas where stars are being born,', 'lit by young, hot stars at its heart'],
            ['Seen by eye as the middle "star"', 'of Orion\'s sword'],
        ],
    },
    {
        /* Added 2026-11-19 at the owner's asking. In Gaia's 1% stars itself: its place and
           parallax are Gaia DR4's (source_id 2081900940499099136, epoch 2017.5), as saved in
           tools/gaiastars/raw: 2.2317 mas less its tentative bias of -0.0519, so 2.2837 mas.
           DR3 had 2.2545 mas, 443.6 pc. */
        id: 'tabby', found: "its dips, by Planet Hunters volunteers in the Kepler telescope's data (Boyajian et al. 2016)", name: "Tabby's Star", aliases: ['KIC 8462852', "Boyajian's Star"], kind: 'star', type: 'F3 V', ra: 301.5643153, dec: 44.4568365, pc: 437.9,
        where: 'in Cygnus', source: "Gaia DR4's parallax, corrected by its tentative bias (Gaia Collaboration, Brown et al. 2026)",
        facts: [
            ['KIC 8462852: a star a little hotter than the Sun', 'that dims, now and then, by as much as a fifth'],
            ['Found by volunteers of Planet Hunters', 'in Kepler\'s data, and named for Tabetha Boyajian, who led the study (2016)'],
            ['Once half-jokingly blamed on an alien megastructure;', 'the dips are deeper in blue light than red, as dust makes them (Boyajian et al. 2018)'],
        ],
    },
    {
        id: 'deneb', found: 'by eye, since antiquity', name: 'Deneb', kind: 'star', type: 'A2 Ia', ra: 310.35798, dec: 45.28034, pc: 802,
        where: 'in Cygnus', source: 'its spectrum, 2,600 ly (Schiller & Przybilla 2008); Hipparcos, 1,400 (van Leeuwen 2007); other estimates run to 3,200',
        farWords: 'About 1,400 to 2,600 light years',
        facts: [
            ['A white supergiant,', 'one of the most luminous stars known'],
            ['If it is as far as thought,', 'it gives off nearly 200,000 times the Sun\'s light'],
        ],
    },
];

/* How far, in words: three figures, or a range where the measurements disagree. */
const KIND_WORDS = { star: 'a star', neutronstar: 'a neutron star', blackhole: 'a black hole', cluster: 'a star cluster', nebula: 'a nebula' };

/* The black holes (owner, 2026-12-11): every one Gaia DR4 confirmed (js/blackholes.js)
   within the space Gaia's 1% stars fill on the map, which ends at the neighborhood's edge.
   Their words come from DR4's table only: how far, how heavy, what circles it and how
   often. Gaia BH21 is the nearest known since DR4 (2 December 2026), no longer Gaia BH1. */
export const BLACK_HOLE_REACH_PC = NEIGHBORHOOD_PC;
/* When each was first announced; the rest came with DR4. */
const FOUND = {
    gaiabh1: "in 2022, from the wobble Gaia measured in its star's path (El-Badry et al. 2023, MNRAS 518, 1057)",
    gaiabh2: "in 2023, from the wobble Gaia measured in its star's path (El-Badry et al. 2023, MNRAS 521, 4323)",
    gaiabh3: 'in 2024, in a first look at the data for Gaia DR4 (Gaia Collaboration, Panuzzo et al. 2024, A&A 686, L2)',
};
const DR4_FOUND = "in Gaia DR4, 2026, from its companion's orbit as Gaia measured it (Gaia Collaboration, Mazeh, Panuzzo et al. 2026)";
const COMPANION_WORDS = { star: 'A star', 'white dwarf': 'A white dwarf', 'hot subdwarf': 'A hot subdwarf star' };
const periodText = (days) => (days < 10 ? `${days.toFixed(1)} days` : days < 730 ? `${Math.round(days)} days` : `${(days / 365.25).toFixed(1)} years`);
const sunsText = (m) => Number(m.toPrecision(2)).toString();
export const BLACK_HOLE_NOTABLES = BLACK_HOLES.map((h, k) => ({ ...h, pc: 1000 / h.parallaxMas, nearest: k === 0 }))
    .filter((h) => h.pc <= BLACK_HOLE_REACH_PC)
    .map((h) => {
        const companion = h.companion === 'star' ? 'a star' : `a ${h.companion}`;
        return {
            id: h.id, name: h.name, kind: 'blackhole', type: 'BH', ra: h.ra, dec: h.dec, pc: h.pc,
            rungPc: h.pc <= BLOCK_PC ? BLOCK_PC : NEIGHBORHOOD_PC,
            rows: [
                [h.name, h.nearest ? 'a black hole, the nearest known' : 'a black hole'],
                [`About ${lightYears(h.pc)} light years`, 'from the Sun'],
                [`About ${sunsText(h.massSuns)} times the Sun's mass,`, 'and dark: it gives off no light of its own'],
                [`${COMPANION_WORDS[h.companion]} of about ${sunsText(h.companionSuns)} Suns circles it,`, `once every ${periodText(h.periodDays)}`],
                ['Found:', FOUND[h.id] ?? DR4_FOUND],
                ['How far and how heavy:', "from Gaia DR4 (Gaia Collaboration, Mazeh, Panuzzo et al. 2026), its parallax corrected by DR4's tentative bias"],
            ],
            system: {
                id: h.id, name: h.name, confirmedPlanets: 0, farText: `${lightYears(h.pc)} ly`,
                typeText: `A black hole about ${sunsText(h.massSuns)} times the Sun's mass, and ${companion} circling it${h.nearest ? ': the nearest black hole known' : ''}`,
                members: [{ key: `body:${h.id}`, name: h.name, type: 'BH' }],
            },
        };
    });

/* Every notable, ready for the map and "Go to": its distance, the place (rung) whose map
   first holds it, its hover rows, and its row in "Go to". The black holes are among them. */
export const NOTABLE_LIST = [
    ...NOTABLES.map((n) => {
        const far = n.farWords ?? `About ${lightYears(n.pc)} light years`;
        return {
            ...n,
            rungPc: n.pc <= BLOCK_PC ? BLOCK_PC : NEIGHBORHOOD_PC,
            rows: [
                [n.name, KIND_WORDS[n.kind]],
                [far, `from the Sun, ${n.where}`],
                ...n.facts,
                ['Found:', n.found],
                ['How far:', `from ${n.source}`],
            ],
            system: {
                id: n.id, name: n.name, aliases: [...(n.aliases ?? []), ...(n.planets ?? []).map((p) => `${n.name} ${p}`)],
                confirmedPlanets: n.planets?.length ?? 0,
                planets: (n.planets ?? []).map((p) => ({ name: `${n.name} ${p}`, status: 'confirmed' })),
                farText: n.farWords ? `~${n.farWords.replace(/^About /, '').replace(/ light years$/, '')} ly` : `${lightYears(n.pc)} ly`,
                typeText: `${n.name}: ${KIND_WORDS[n.kind]}, ${n.where}`,
                members: [{ key: `body:${n.id}`, name: n.name, type: n.type }],
            },
        };
    }),
    ...BLACK_HOLE_NOTABLES,
].sort((a, b) => a.pc - b.pc);

/* A notable's own view in "Go to": about it, wide enough to hold the Sun too where it is
   near (so Vega is seen beside us), up to 100 parsecs about the far ones. */
export const notableViewPc = (pc) => Math.min(100, Math.max(15, pc * 0.4));
