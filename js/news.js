/* What changed this month, in plain words (owner, 2026-12-28: goals 2 and 4, for a reader
 * with no astronomy). The changes file's entries (js/collector.js, diffDigests) become a
 * few short stories: anything on a strange orbit first, then what joined the list, what
 * was measured again, and what left. No H, no method names, no flag labels: those stay on
 * the cards, which every name here opens.
 *
 * It says only what the data does: joining the list is not being discovered, a size worked
 * out from brightness is "about", and an orbit followed for under a year says so. Pure.
 */
import { displayName, sizeOf, longDate } from './rubinview.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const roundTo2 = (x) => Number(x.toPrecision(2)).toLocaleString('en-US');

/* The strange orbits, strangest first: how each reads after an object's name. */
const STRANGE = [
    ['unbound', () => 'is only passing through: its path never closes into an orbit, so it will leave the Sun behind'],
    ['retrograde', () => 'goes round the Sun backwards, the opposite way to Earth'],
    ['extremeOrbit', (o) => `is on an enormous, stretched orbit. At its farthest it is about ${roundTo2(o.a * (1 + o.e))} times as far from the Sun as Earth is`],
    ['detached', () => "never comes near Neptune, so something other than Neptune's pull must have put it where it is"],
    ['highlyInclined', () => "circles the Sun on a steep tilt, more than 40 degrees from the path Earth takes"],
];
/* At most this many are told one by one; the rest join the lists below them. */
export const MAX_STORIES = 2;

/* What a flag coming or going means, after the names. [gained, lost], one object or more. */
export const FLAG_NEWS = {
    disputed: ['Now big enough only if mid-sized worlds could pull themselves round, which scientists disagree about', 'Now big enough even for the scientists who set the bar highest'],
    largeIfDark: ['Could be big, but only if the surface is very dark', 'No longer needs a very dark surface to be judged'],
    extremeOrbit: ['Now looks to be on an enormous, stretched orbit', 'No longer looks to be on such an enormous orbit'],
    detached: ["Now looks to stay out of Neptune's reach", "No longer looks to stay out of Neptune's reach"],
    highlyInclined: ['Now looks to be on a steeply tilted orbit', 'No longer looks to be on such a steep orbit'],
    retrograde: ['Now looks to go round the Sun backwards', 'No longer looks to go round the Sun backwards'],
    uncertainOrbit: ['The orbit is now less certain than it was', 'The orbit is now well known'],
    implausiblyBright: ['Looks too bright to have been missed until now, so the orbit is probably wrong', 'No longer looks impossibly bright'],
    jplDisagrees: ["Rubin and NASA's catalogue now disagree by more than usual", "Rubin and NASA's catalogue now agree"],
    unbound: ['Now looks to be only passing through, not orbiting the Sun', 'Now looks to orbit the Sun after all'],
};

function story(e) {
    const found = e.discovery?.byRubin ? `Found by Rubin on ${longDate(e.discovery.date)}, it` : 'It';
    const [, words] = STRANGE.find(([flag]) => e.flags.includes(flag));
    const days = e.orbitQuality?.arcDays;
    const unsure = !e.flags.includes('uncertainOrbit') ? ''
        : Number.isFinite(days) && days < 365 ? ` It has been followed for only ${plural(Math.round(days), 'day')}, so this may change a lot.`
            : ' Its orbit is still poorly known, so this may change a lot.';
    return `${found} ${words(e.orbit)}.${unsure}`;
}

/* How much more or less light it gives than was thought, from the change in H. */
const lightChange = (c) => {
    const ratio = 10 ** (-0.4 * (c.to - c.from));
    return ratio < 1 ? `${Math.round((1 - ratio) * 100)}% fainter` : `${Math.round((ratio - 1) * 100)}% brighter`;
};

/* The stories, in order: each { lead, text, names }, names being { designation, name,
   note }; nameFirst where the text goes on from the name. */
export function newsStories(changes, byDesignation = new Map()) {
    const of = (what) => changes.filter((c) => c.what === what);
    const named = (c, note = '') => ({ designation: c.designation, name: byDesignation.has(c.designation) ? displayName(byDesignation.get(c.designation)) : c.designation, note });
    const sized = (c) => named(c, byDesignation.has(c.designation) ? sizeOf(byDesignation.get(c.designation)).text : '');
    const out = [];
    const add = (lead, text, names = []) => out.push({ lead, text, names });

    const fresh = of('new in digest');
    const doubtful = fresh.filter((c) => c.flags.includes('implausiblyBright'));
    const believed = fresh.filter((c) => !doubtful.includes(c));
    const rankOf = (c) => STRANGE.findIndex(([flag]) => c.flags.includes(flag));
    const strange = believed.filter((c) => rankOf(c) >= 0 && byDesignation.has(c.designation)).sort((a, b) => rankOf(a) - rankOf(b)).slice(0, MAX_STORIES);
    for (const c of strange) out.push({ lead: 'A strange orbit:', text: story(byDesignation.get(c.designation)), names: [named(c)], nameFirst: true });

    const rest = believed.filter((c) => !strange.includes(c));
    const big = [...rest.filter((c) => c.passes), ...of('now passes')];
    /* "Disputed" is most of them: said here, since "probably" is only one side of it. */
    const disputed = big.some((c) => byDesignation.get(c.designation)?.flags.includes('disputed'));
    if (big.length) add(`${big.length} probably round:`, `On the latest numbers, big enough for gravity to have pulled into a ball.${disputed ? ' Some scientists think worlds of middling size never quite manage it.' : ''}`, big.map(sized));
    const maybe = rest.filter((c) => !c.passes);
    if (maybe.length) add(`${maybe.length} that could be big:`, 'New to the list, but only as maybes. A dark surface makes a big world look small, so these need a closer look.', maybe.map((c) => named(c)));
    if (doubtful.length) add(`${doubtful.length} to be checked:`, 'Too bright to have been missed until now, so the orbit is probably wrong. Kept off the lists until someone looks again.', doubtful.map((c) => named(c)));
    const small = of('no longer passes');
    if (small.length) add(`${small.length} no longer probably round:`, 'On the latest numbers, not big enough to be likely.', small.map((c) => named(c)));

    const again = of('H changed');
    if (again.length) {
        const who = again.every((c) => c.hSource?.startsWith('Rubin')) ? 'Rubin has' : 'Telescopes have';
        const fainter = again.filter((c) => c.to > c.from).length;
        const meaning = fainter === again.length ? 'Fainter usually means smaller.' : fainter ? 'Fainter usually means smaller, and brighter bigger.' : 'Brighter usually means bigger.';
        add(`${again.length} measured again:`, `${who} a newer figure for how bright ${again.length === 1 ? 'it is' : 'they are'}. ${meaning}`, again.map((c) => named(c, lightChange(c))));
    }

    for (const [k, what] of ['flags gained', 'flags lost'].entries()) {
        const byFlag = new Map();
        for (const c of of(what)) for (const f of c.flags) byFlag.set(f, [...(byFlag.get(f) ?? []), c]);
        for (const [flag, list] of byFlag) if (FLAG_NEWS[flag]) add(`${FLAG_NEWS[flag][k]}:`, '', list.map((c) => named(c)));
    }

    const gone = of('left digest');
    if (gone.length) add(`${gone.length} left the list:`, 'Usually because newer measurements suggest a smaller size.', gone.map((c) => named(c)));
    return out;
}

/* The news in one line, for the way to it from the top of the page. */
export function newsHeadline(changes, byDesignation = new Map()) {
    const fresh = changes.filter((c) => c.what === 'new in digest');
    if (fresh.length) {
        const byRubin = fresh.filter((c) => byDesignation.get(c.designation)?.discovery?.byRubin).length;
        const found = !byRubin ? '' : byRubin === fresh.length ? ', found by Rubin' : `, ${byRubin} of them found by Rubin`;
        return `${plural(fresh.length, 'distant object')} joined the list${found}`;
    }
    const again = changes.filter((c) => c.what === 'H changed').length;
    if (again) return `${plural(again, 'distant object')} measured again`;
    return changes.length ? plural(changes.length, 'small change') : 'nothing has changed so far';
}
