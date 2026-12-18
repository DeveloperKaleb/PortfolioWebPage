import { describe, test, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

/* CLAUDE.md's rule for js/: every module is free of the DOM, so Vitest can test it without
   a browser, and none keeps a clock or asks the network of its own: the time and any
   request come from the page or the tool that calls it. One check for every module, in
   place of the copies centauri, faredge and light each had. */
const root = resolve(__dirname, '../..');
const modules = readdirSync(resolve(root, 'js')).filter((f) => f.endsWith('.js'));
const code = (file) => readFileSync(resolve(root, 'js', file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/* polite.js is the courtesy layer every request goes through: fetch and the clock are its
   defaults, and the tests pass in fakes. */
const OWN_CLOCK_AND_NETWORK = new Set(['polite.js']);

describe('the pure modules', () => {
    test('there are modules to check', () => {
        expect(modules.length).toBeGreaterThan(40);
    });

    test.each(modules)('%s has no DOM', (file) => {
        expect(code(file)).not.toMatch(/(?<![.\w])document\.|(?<![.\w])window\.|\blocalStorage\b|\bsessionStorage\b/);
    });

    test.each(modules.filter((f) => !OWN_CLOCK_AND_NETWORK.has(f)))('%s keeps no clock and asks no network', (file) => {
        expect(code(file)).not.toMatch(/Date\.now\(|new Date\(\)|\bfetch\(|XMLHttpRequest/);
    });
});
