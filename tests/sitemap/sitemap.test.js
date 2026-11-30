/* The sitemap (owner, 2026-11-30) lists every page of the site, and only pages that exist
   and do not ask search engines to stay away. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';
import { describe, it, expect } from 'vitest';

const root = resolve(__dirname, '../..');
const SITE = 'https://developerkaleb.github.io/PortfolioWebPage/';
const SKIP = new Set(['node_modules', 'vendor', 'tools', 'tests', '.git', '.preview', 'coverage']);

function pages(dir) {
    return readdirSync(dir).flatMap((name) => {
        const path = resolve(dir, name);
        if (statSync(path).isDirectory()) return SKIP.has(name) ? [] : pages(path);
        return name.endsWith('.html') ? [relative(root, path).split(sep).join('/')] : [];
    });
}
const listed = [...readFileSync(resolve(root, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const urlOf = (page) => SITE + (page === 'index.html' ? '' : page);

describe('the sitemap', () => {
    it('lists every page', () => {
        const all = pages(root);
        expect(all.length).toBeGreaterThanOrEqual(4);
        for (const page of all) expect(listed).toContain(urlOf(page));
    });
    it('lists nothing else, and no page in it asks not to be indexed', () => {
        const byUrl = new Map(pages(root).map((p) => [urlOf(p), p]));
        for (const url of listed) {
            expect(byUrl.has(url)).toBe(true);
            expect(readFileSync(resolve(root, byUrl.get(url)), 'utf8')).not.toMatch(/noindex/i);
        }
    });
});
