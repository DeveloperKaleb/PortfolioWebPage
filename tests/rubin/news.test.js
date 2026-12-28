import { describe, it, expect } from 'vitest';
import { newsStories, newsHeadline, FLAG_NEWS, MAX_STORIES } from '../../js/news.js';
import { FLAGS } from '../../js/flags.js';

const entry = (designation, over = {}) => ({
    designation, name: `(${designation})`, H: 4, sizeFrom: 'brightness', passes: false, flags: ['largeIfDark'],
    orbit: { a: 45, e: 0.1, i: 5 }, orbitQuality: { arcDays: 3000 }, discovery: { date: '2018-09-16', byRubin: false }, ...over,
});
const far = entry('2026 DE92', {
    flags: ['largeIfDark', 'extremeOrbit', 'detached', 'uncertainOrbit'], orbit: { a: 622.76, e: 0.917, i: 24 },
    orbitQuality: { arcDays: 125.7 }, discovery: { date: '2026-02-24', byRubin: true },
});
const book = new Map([far, entry('2022 TW58', { passes: true, flags: ['disputed'], H: 3.59 }), entry('2018 SD29'), entry('x', { name: '136199 Eris (2003 UB313)' })].map((e) => [e.designation, e]));
const fresh = (designation) => ({ designation, what: 'new in digest', passes: book.get(designation).passes, flags: book.get(designation).flags });
const text = (stories) => stories.map((s) => [s.lead, s.text, ...s.names.map((n) => `${n.name} ${n.note}`)].join(' ')).join('\n');

describe("the month's news in plain words", () => {
    it('tells a strange orbit first, with how sure it is, and not again below', () => {
        const stories = newsStories([fresh('2022 TW58'), fresh('2018 SD29'), fresh('2026 DE92')], book);
        expect(stories[0]).toMatchObject({ nameFirst: true, names: [{ name: '2026 DE92' }] });
        expect(stories[0].text).toBe('Found by Rubin on 24 February 2026, it is on an enormous, stretched orbit. At its farthest it is about 1,200 times as far from the Sun as Earth is. It has been followed for only 126 days, so this may change a lot.');
        expect(stories.slice(1).map((s) => s.names.map((n) => n.name))).toEqual([['2022 TW58'], ['2018 SD29']]);
        expect(stories[1].text).toMatch(/Some scientists think/);
        expect(stories[1].names[0].note).toMatch(/^about [\d,]+ km$/);
    });

    it('tells only a few one by one', () => {
        const many = Array.from({ length: 5 }, (_, k) => ({ ...far, designation: `f${k}`, name: `(f${k})` }));
        const stories = newsStories(many.map((e) => ({ designation: e.designation, what: 'new in digest', passes: false, flags: e.flags })), new Map(many.map((e) => [e.designation, e])));
        expect(stories.filter((s) => s.nameFirst)).toHaveLength(MAX_STORIES);
        expect(stories.flatMap((s) => s.names)).toHaveLength(5);
    });

    it('says a higher H as fainter, and credits Rubin only when all are its own', () => {
        const [rubin] = newsStories([{ designation: 'x', what: 'H changed', from: 5.5, to: 5.82, hSource: 'Rubin: r with a typical TNO colour' }], book);
        expect(rubin.text).toBe('Rubin has a newer figure for how bright it is. Fainter usually means smaller.');
        expect(rubin.names[0]).toMatchObject({ name: 'Eris', note: '26% fainter' });
        const [other] = newsStories([{ designation: 'x', what: 'H changed', from: 5.5, to: 5.2, hSource: 'catalogue (JPL)' }], book);
        expect(other.text).toMatch(/^Telescopes have/);
        expect(other.names[0].note).toBe('32% brighter');
    });

    it('has words for every flag, coming and going', () => {
        expect(Object.keys(FLAG_NEWS).sort()).toEqual(Object.keys(FLAGS).sort());
        for (const words of Object.values(FLAG_NEWS)) expect(words).toHaveLength(2);
    });

    it('loses nothing, and never shows the jargon', () => {
        const changes = [
            fresh('2018 SD29'), fresh('2026 DE92'),
            { designation: 'a', what: 'now passes', chance: 0.9 }, { designation: 'b', what: 'no longer passes', chance: 0.7 },
            { designation: 'c', what: 'flags gained', flags: ['jplDisagrees'] }, { designation: 'd', what: 'flags lost', flags: ['uncertainOrbit'] },
            { designation: 'e', what: 'H changed', from: 4, to: 4.3, hSource: 'Rubin via the MPC: g and r (Jester et al. 2005)' },
            { designation: 'f', what: 'left digest' }, { designation: 'g', what: 'new in digest', passes: true, flags: ['implausiblyBright'] },
        ];
        const stories = newsStories(changes, book);
        expect(new Set(stories.flatMap((s) => s.names.map((n) => n.designation)))).toEqual(new Set(changes.map((c) => c.designation)));
        expect(text(stories)).not.toMatch(/\bH \d|MPC|Jester|JPL|flag|digest|perihelion|\bAU\b|undefined|NaN/);
    });
});

describe('the news in a line', () => {
    it('says what joined and how many Rubin found', () => {
        expect(newsHeadline([fresh('2018 SD29'), fresh('2026 DE92')], book)).toBe('2 distant objects joined the list, 1 of them found by Rubin');
        expect(newsHeadline([fresh('2026 DE92')], book)).toBe('1 distant object joined the list, found by Rubin');
        expect(newsHeadline([fresh('2018 SD29')], book)).toBe('1 distant object joined the list');
    });

    it('has something true to say in a quieter month', () => {
        expect(newsHeadline([{ designation: 'x', what: 'H changed' }], book)).toBe('1 distant object measured again');
        expect(newsHeadline([{ designation: 'x', what: 'left digest' }], book)).toBe('1 small change');
        expect(newsHeadline([], book)).toBe('nothing has changed so far');
    });
});
