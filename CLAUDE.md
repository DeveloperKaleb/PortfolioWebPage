# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

See `NOTES.md` for non-obvious decisions and gotchas from past work on this repo (why
certain CSS/layout choices exist, the manual cache-busting workflow, etc.) — check it
before re-deriving something that's already been debugged once.

`NOTES.md` also carries standing design rules, not only gotchas — constraints on new
work rather than descriptions of old work. Five to know before designing anything they
touch:

- **Colour choices are held to the contrast rules** in `js/contrast.js`, checked against
  both colour-blindness simulations and asserted in `tests/contrast/`. The one exception
  is the decorative landscape in the page margins (`js/stream.js`), which is held to
  reference photographs instead, by the project owner's decision.
- **The Solar System tab has stated goals** ("What the Solar System tab is for" in
  NOTES.md): awe, teaching, famous names in their real place, what is new first, and
  growing without losing the reader. Check new work on the tab against them; where one
  conflicts, raise it with the owner and edit the goals rather than quietly bend them.
- **Any multiplayer is phone to phone, in the same room** - no shared screen, co-presence rewarded by design, plain turn-based play welcome.
- **Sky-photo analysis stands for dark skies** - never draw where stars should be over a
  sky that does not show them; be honest about what light pollution hides, and point
  toward darker skies ("Rule: picture analysis stands for dark skies" in NOTES.md).
- **Nothing named beyond a good human eye** - the sky-photo page names nothing fainter
  than V 7.1 (`EYE_LIMIT` in js/skysolve.js: 10% beyond an 80th-percentile observer
  under a dark sky, sourced in NOTES.md, "Rule: nothing named beyond a good human eye").

## What this is

A static, vanilla HTML/CSS/JS personal portfolio site with no build step. It is deployed as-is via GitHub Pages at `https://developerkaleb.github.io/PortfolioWebPage/` from this repo (`DeveloperKaleb/PortfolioWebPage`). There is no bundler, framework, or transpilation — files are served directly, so any path/script reference must work unmodified in the browser.

## Commands

- After a fresh clone: `npm install` (`node_modules/` is not in git since 2026-12-28; only
  the tests need it)
- Run all tests: `npm test` (runs `vitest`)
- Run a single test file: `npx vitest run tests/routes/routes.test.js`
- Run tests matching a name: `npx vitest run -t "wall collision"`
- Preview the site locally: `npm run dev` (serves the working tree at
  `http://localhost:8123/PortfolioWebPage/`, caching disabled). Add `--open` to launch a
  browser, `-- --port 8124` to move it. This is the only preview that works — see the
  path-conventions gotcha below for why opening `index.html` off the filesystem does not.
  The data repositories, checked out beside this one (`../rubin-data`, `../gaia-stars`),
  are served at `/rubin-data/` and `/gaia-stars/` as GitHub Pages serves them.
- After adding or changing a Mine A Shape! picture in `js/mineshapes.js`: `npm run openings`
  (rewrites `js/mineopenings.js` with the solvable openings and the picture's difficulty
  profile; commit both). The tests fail until it has been run. Add `-- --profile-all` to
  measure difficulty from every opening rather than a sample of five.
- There is no build or lint script defined in `package.json`.

## Path conventions (important gotcha)

Because the site is hosted at the `/PortfolioWebPage/` subpath on GitHub Pages, script/stylesheet references are inconsistent between absolute and relative paths across files:
- `index.html` uses relative paths (`scripts/nav.js`, `./index.js`, `style.css`).
- `entertainment/entertainment.html` and `scripts/nav.js` use paths hardcoded to `/PortfolioWebPage/...` (an absolute path baked into `nav.js` as `basePath`).

This means the site only fully works when served from that exact subpath (as on GitHub Pages) — opening `entertainment.html` from a local file path or a differently-named deployment will break the nav bar and stylesheet links. When editing navigation or adding new top-level pages, keep this `basePath` convention in mind rather than mixing in root-relative paths. `npm run dev` exists precisely to satisfy this constraint locally — see `tools/dev-server.js`.

## Architecture

**Three pages, shared nav and styles:**
- `index.html` — homepage/bio.
- `rubin/rubin.html` — the Solar System tab (shown as "Our Cosmic Address" since 2026-11-19,
  "The Solar System" before; the code, path,
  ids and tests still say rubin, like the games' internal names): built around public
  Rubin data, but not only about Rubin - the known worlds, their moons and the large
  outer Solar System objects. `rubin/rubin.js` builds it from
  the latest digest, read from `/rubin-data/` on the same origin (the `rubin-data`
  repo, published with GitHub Pages) - never from a third party. Its words and
  geometry are in `js/rubinview.js`. Preview it locally with
  `?digest=<path>&changes=<path>`; `?place=both|centauri|barnard|luhman16` (and `&zoom=proxima|pair`) opens
  its map away from the Sun, and `&view=3d` (`&turn=` and `&tilt=`, in degrees) opens it in 3D, `&view=galaxy` from above the galaxy (`ABOVE_GALAXY`) (the
  hand-written projection is `projector` in `js/rubinview.js`). Its head preloads every module it imports and asks
  for the digest in an inline script; a new import needs a `modulepreload` line there
  (`tests/rubin/loading.test.js` fails until it has one).
- `entertainment/entertainment.html` — a hub page for seven browser-based toy/game systems (Tetris, Snake, Minesweeper, Sequence, Tic-Tac-Toe, an "Array Grid" color-painting toy, and Pets). Most render into `.butMania` grid containers of `<button>` cells; Minesweeper, Sequence and Tic-Tac-Toe have their own containers. The page opens on a dashboard (Single Player, Multiplayer, Toys). Single Player (`#single`), Multiplayer (`#multi`) and Toys (`#toys`: Finger Paint `#toy` and Pets `#pets`) are hubs of thumbnail cards, and each card shows its section (`.game-view`) full-screen with a Back button to its parent. View switching is a plain URL-hash router: the table of every hash, the section it shows and where Back goes lives in `js/routes.js`, and `entertainment.js` applies it — no routing library. `#tictactoe-pass` is the Tic-Tac-Toe view for two players on one phone.
- `scripts/nav.js` — injects the shared `<nav>` markup into `<header id="global-nav">` on every page and highlights the active link. Any new top-level page needs a `<header id="global-nav">` element and a `<script src="/PortfolioWebPage/scripts/nav.js">` include to get navigation. It also needs a line in `sitemap.xml` (`tests/sitemap` fails until it has one).
- `style.css` — single global stylesheet for every page, including the grid/game board styling (`.butMania`, `#tetrisDisplay`, etc.).

**Display names differ from the names in the code.** The games are called Falling
Polyominos, Snake, Mine Sweeper, Sequence, Tic-Tac-Toe, Finger Paint and Pets on screen, but everything in
the source - ids, classes, hash routes, variables, palettes, test files - still says
tetris, snake, minesweeper, sequence, tictactoe, toy and pets. Renaming those would touch the routes,
every selector and all the tests for no visible gain, so searching the code for a display
name will find nothing. Search for the internal one. Sequence is the one exception: it is
called the same thing in both places, and Tic-Tac-Toe nearly is (`tictactoe`).

**Game/toy logic split (pure logic in `js/`, DOM/state in `entertainment/`):**

The pure layer is fifty-three modules, all free of `document`/DOM calls so they stay testable
under Vitest without a browser:

- `js/logic.js` — grid HTML generation, Snake movement/collision maths, Tetris piece
  definitions and rotation, board masks and shapes, and every game palette. Colours live
  here rather than beside the markup so the contrast rules can be asserted against them.
- `js/contrast.js` — the colour rules: WCAG contrast, colour-blindness simulation, and
  the thresholds everything else is measured against. See NOTES.md before changing a
  colour anywhere.
- `js/strands.js` — boards whose cells can hold more than one piece of track, for maps
  that cross over themselves. Map-agnostic; the Infinity Snake board is its first user.
- `js/minesweeper.js` — Minesweeper rules: mine placement, cascades, flags, chording,
  win/lose. Immutable, so every function returns a new game. A tap on a mine asks
  `js/minesolver.js` whether the guess was forced before it loses.
- `js/minesolver.js` — exact Minesweeper deductions: whether any square is provably
  safe, and the nearest mine layout that spares a forced guess. Held to a size budget by
  its tests. See NOTES.md before touching it.
- `js/mineshapes.js` — Mine A Shape!: pictures whose black squares are the mines, as rows
  of `#` (mine) and `.` (safe), painted by the project owner in Finger Paint.
  `createShapeGame` in `js/minesweeper.js` lays them and opens only where the board can be
  solved without guessing; tests/mineshapes fails any picture that cannot be.
- `js/mineopenings.js` — generated by `npm run openings` (`tools/mine-openings.mjs`), never
  edited by hand: every solvable opening of every picture, with a fingerprint of its rows and
  its difficulty profile. The profile is measured by `tools/mine-difficulty.mjs`, which is
  dev-only and never shipped; nothing about difficulty reaches the player.
- `js/sequence.js` — Sequence rules: the run, the player's answer, the difficulty ramp,
  and one tone per pad. Immutable like Minesweeper, and deliberately free of timers —
  playback timing belongs to the DOM layer, which is what keeps this testable. Sequence
  is the only game that makes sound; see NOTES.md before touching the audio.
- `js/tictactoe.js` — Tic-Tac-Toe rules and its three opponents (Perfect, Good
  and Bad). Immutable and timer-free. The opponent is drawn per game and never
  shown; see NOTES.md before adding anything that could give it away.
- `js/ternilapilli.js` — Terni Lapilli, the Roman variant, played as a mode of the
  Tic-Tac-Toe view: three pieces each, then moves along the 8 lines. Its optimal opponent
  comes from a retrograde solve, because positions repeat. See NOTES.md.
- `js/routes.js` — the Entertainment page's routes: which section each hash shows, its
  title, and where Back goes (a route's parent, never browser history). `tests/routes`
  checks the markup against it.
- `js/pets.js` — Pets: the pixel sprites as data, the room's layout, what counts as a
  stroke and when a bark is due, and the bowls. No timers: the walk, the chomp, the wag
  and the synthesised bark live in `entertainment.js`. See NOTES.md.
- `js/boardzoom.js` — zooming a board too fine to tap: levels counted in cells across,
  where the window sits, the tap-to-zoom rule, and a prediction of cell sizes that
  mirrors the stylesheet so the phone pass mark can be tested. Board-agnostic;
  Minesweeper is its only user. See NOTES.md.
- `js/stream.js` — the page margins on both pages: the mountain stream (channel,
  boulders, log, flow and white water, one frame's colours), the forest floor beside
  it, thicker the further from the water, and a glacial tributary that comes out of
  snow in the right margin and joins the creek on the left. No row may depend on the
  page's length, so the stream matches across pages. `scripts/stream.js` sizes
  page-tall canvases to both margins and animates them. See NOTES.md.
- `js/equilibrium.js` — the first piece of the planned Rubin tab: a cited calibration
  list of icy bodies labelled by whether gravity shaped them, and the fitted curve of
  that chance against diameter. No page uses it yet. See NOTES.md before changing a
  label.
- `js/brightness.js` — turns an object's absolute magnitude into that chance, averaged
  over the albedos measured for TNOs of similar brightness.
- `js/tnoalbedos.js` — generated by `npm run albedos -- <saved page> "<date>"`
  (`tools/tno-albedos.mjs`), never edited by hand: one measured albedo per TNO from
  Johnston's compilation. The tool reads a saved copy of the page, so re-running it
  makes no request.
- `js/orbit.js` — an object's position from JPL orbital elements (two-body), its
  distances, apparent magnitude, whether one Rubin visit could see it, the 100,000 AU
  scope, and the orbit flags. Tested against recorded JPL Horizons values.
- `js/planets.js` — the planets where they really are on a date (JPL's approximate
  elements, valid 1800-2050), for the Rubin tab's map.
- `js/funfacts.js` — one checked fun fact per Known world on the Solar System tab, each
  with its source link.
- `js/moons.js` — the round moons where they are on a date, for the map: circles fitted
  once to JPL Horizons (`npm run moons` refits them), and a lunar series for the Moon.
  See NOTES.md.
- `js/rubinstatus.js` — whether Rubin is observing (Fink nightly alert counts, plus
  rubin-data's hand-edited maintenance.json) and when the Rubin tab next changes.
- `js/light.js` — sunlight on the Solar System tab's map at its real speed: how far light
  has got since the page opened (and since this browser's first visit), what it has passed,
  and each card's Sunlight line, and how soon the light is worth redrawing. No clock of
  its own. See NOTES.md.
- `js/centauri.js` — the far end of the Solar System tab's map: where Alpha Centauri A and
  B and Proxima are on a date, in the map's frame, from their sky positions, parallaxes
  and the pair's orbit, and Luhman 16 AB, two hydrogen tundrs in the view of both systems;
  the three places the map can be; planets' orbits as sizes only.
  Tested against published measurements. See NOTES.md.
- `js/nearstars.js` — generated by `python tools/nearstars/build.py` from saved query results
  beside it, never edited by hand: every other star system within 1,000,000 AU, appended to
  `NEIGHBOURS` in `js/centauri.js`. See NOTES.md, "Out to a million AU".
- `js/milkyway.js` — the sky behind the Solar System map: the camera's directions, the
  galactic place of each point of the picture, and painting `rubin/milkyway.png` (built by
  `python tools/milkyway/build.py` from Gaia star counts that `tools/milkyway/fetch.py`
  fetched once) into an image faded with the map's window.
- `js/spacecraft.js` — science spacecraft on the Solar System map: the hand-kept list (`CRAFT`:
  working or not, and placed either by JPL Horizons or at a body they stay with), where each
  is on a date, the Spacecraft menu's tree state, and merging marks that overlap. Statuses are
  dated (`STATUS_AS_OF`); `unsure` marks any to check first (none since 2026-11-19).
- `js/spacecrafttracks.js` — generated by `npm run spacecraft` (`tools/spacecraft/build.mjs`)
  from what `npm run spacecraft:fetch` saved in `tools/spacecraft/raw/`, never edited by
  hand: each free-flying craft's orbit or positions. See NOTES.md.
- `js/spacecraftfit.js` — turning a craft's Horizons positions into a track (an orbit where
  one fits, else as few positions as will do), and when the collector's monthly refresh is
  due. Used by the hand tool and the collector, never the page; the collector writes
  rubin-data's `spacecraft.json`, which the page reads once a craft is turned on.
- `js/startiles.js` — Gaia's stars as compact binary tiles (8 bytes a star, an octree with
  the most luminous stars highest), for a star layer still to come: turning a Gaia row into
  the map's frame, writing and reading a tile, and building the tree and its index.
  `npm run gaiastars:fetch -- --max-pc 100` then `npm run gaiastars -- --max-pc 100` build
  tiles locally (`tools/gaiastars/`; raw/ and out/ are not committed). See NOTES.md.
- `js/starview.js` — drawing Gaia's star tiles on the map: which tiles a view needs (best
  first, within the place's edge, under a star budget), the brightness cuts that keep the
  picture honest, how each star looks, the star under the pointer and its words, and
  Gaia BH1. The WebGL is `starLayer` in `rubin/rubin.js`. The tiles live in the
  `gaia-stars` repository, published beside the site at `/gaia-stars/` (`STARS_ROOT`);
  `?stars=<folder>` points the page elsewhere, `?stars=off` turns them off. With them come
  the "Galactic block" (250 pc) and "Galactic neighborhood" (2,000 pc) places, the
  neighborhood showing young stars (`YOUNG_ROOT`, Zari et al. 2021) by default, and Gaia BH1
  in "Go to". Each place shows only its own stars. "Go to"'s filter is `GO_KINDS`/`filterSystems` in js/centauri.js. See
  NOTES.md.
- `js/starnames.js` — a star's friendliest name from its catalogue identifiers (proper,
  Bayer, Flamsteed, … HD), for the name files beside the Gaia tiles; built by `npm run
  gaiastars:names`. See NOTES.md, "Star names".
- `js/skyphoto.js` — sky photos: finding the stars in a visitor's photo of the night sky,
  whether a photo is one (politely saying so if not), and the lens and time from its EXIF;
  also `shotLog`, the details of each attempt, and the "Help us calibrate" report built from
  them (`reportBody`, `fitForEmail`, `reportLink`: emailed by the visitor's own mail app).
  Its test page is `rubin/skyphoto.html`, linked from the Solar System tab. See NOTES.md, "Sky photos".
- `js/skyaim.js` — sky photos, aim and shoot: where the phone says its camera points
  (DeviceOrientation, place and sidereal time to a turn of the sky), and naming as few as
  one or two stars with that as a head start, saying how sure it is; also how steady the
  phone is (`turnRate`, `steadiness`). The camera, frame stacking and sensor reading are in
  `rubin/skyphoto.js`. On a phone the page's layout and night mode (red on black after
  dusk) are set before it paints by `rubin/night.js`, a classic script in its head (tested
  in a sandbox); `?layout=phone` previews the phone layout on a computer.
  The Cosmic Address page loads the same script with `data-layout-only` for its phone
  view (`PHONE` in `rubin/rubin.js`; NOTES.md, "The phone view"), never its night mode.
- `js/nightcolors.js` — the sky-photo page's night mode colours, held to the contrast rules.
- `js/skysolve.js` — sky photos: which stars a photo shows (plate solving on the phone, no
  service asked): triangles of found stars matched to the catalogue for each likely lens,
  then a fit of the lens and the pointing. The page runs it in `rubin/skysolve-worker.js`.
- `js/skystars.js` — generated by `npm run skystars` (`tools/skystars/build.mjs`) from what
  `python tools/skystars/fetch.py` saved in `tools/skystars/raw/`, never edited by hand:
  every Hipparcos star brighter than V 6.5 with SIMBAD's friendliest name.
- `js/photomap.js` — a sky photo's named stars on the Cosmic Address map (`?photo=`, linked
  from the photo page by `photoLink` in js/skyphoto.js): their distances, the smallest place
  that holds them, the side-on 3D camera, and the words under the map. Loaded by a dynamic
  import only with `?photo=`. See NOTES.md, "The photo's stars on the map".
- `js/skydistances.js` — generated by `npm run skystars` with js/skystars.js, from what
  `python tools/skystars/fetch.py distances` saved, never edited by hand: the Hipparcos
  parallaxes (van Leeuwen 2007) of js/skystars.js's stars.
- `js/notables.js` — the galactic map's notable objects (Vega, Betelgeuse, the Pleiades,
  Gaia BH1 and the rest): where each is, its words and sources, the place whose map first
  holds it, and its row in "Go to". See NOTES.md.
- `js/news.js` — "What changed this month" in plain words: the changes file's entries as a
  few short stories (`newsStories`) and one line (`newsHeadline`). No H, method names or
  flag labels; every flag needs its words in `FLAG_NEWS` (tests check).
- `js/gosearch.js` — what "Go to" finds beyond the star systems: the planets, moons, marked
  objects, spacecraft and card-only objects as rows (`solarPlaces`), Sagittarius A*
  (`SAG_A_ROW`, which only points the way), and the words when nothing is found. See
  NOTES.md, "Go to finds everything by name".
- `js/spiralarms.js` — the Milky Way's spiral arms on the galactic map: Reid et al. 2019's
  arm fits as bands (solid where masers were measured, hatched where the fit is carried
  on), and the masers placed with their distance error bars. See NOTES.md, "Young stars
  and spiral arms in the neighborhood".
- `js/masers.js` — generated by `node tools/spiralarms/build.mjs` (`--fetch` asks VizieR
  again) from Reid et al. 2019's Table 1 saved beside it, never edited by hand: 199
  star-forming regions placed by their masers' parallaxes.
- `js/blackholes.js` — generated by `node tools/blackholes/build.mjs` (`--fetch` asks the
  archive again) from Gaia DR4's black hole table saved beside it, never edited by hand: the
  26 confirmed black holes, corrected parallaxes, masses and orbits. `js/notables.js` marks
  those within `BLACK_HOLE_REACH_PC`. See NOTES.md, "Gaia DR4".
- `js/rubincolors.js` — the Solar System tab's eight chart and map colours, apart from the
  games' palettes in `logic.js` so the tab does not load the games' code. Held to the
  contrast rules like the rest.
- `js/faredge.js` — What shaped the far edge?: which of the most distant orbits count, how
  bunched their directions are, and the section the digest carries (built by the collector
  from JPL's list, with no request of its own). Held to honesty rules by its tests: no odds,
  the count and the bias warning always beside the number. Also the section's sentences and
  the dial's geometry; `drawFarEdge` in `rubin/rubin.js` draws it. See NOTES.md.
- `js/flags.js` — every flag the Rubin digest can raise, with the words it shows.
- `js/verdict.js` — the whole verdict on one object: brightness and orbit together.
- `js/polite.js` — the courtesy layer every Rubin data request goes through: one at a
  time, gaps, budgets, backoff, Retry-After, size caps. `fetch`, `sleep` and `now` are
  passed in, so it is tested with a fake network and clock.
- `js/sources.js` — the JPL, Fink and MPC clients and the photometry that turns Rubin
  detections into a visual H. Rubin's measurements come by two routes: its alerts (Fink)
  and its own observations as reported to the MPC, for objects the alerts have not
  reached. Tested against recorded responses; never calls a live service in tests.
- `js/collector.js` — the collector's logic: what a run fetches, one H per object, the
  digest and the changes. `tools/rubin-collect.mjs` does the files and fetching around
  it (`npm run collect -- --data <dir>`; a dry run on recorded data unless `--live`).
  The scheduled run is a GitHub Action in the separate `rubin-data` repo; its template
  is `tools/rubin-data-template/`.

`entertainment/entertainment.js` is the DOM/state layer for every game and the toy:
rendering, game loops (`setInterval`), input handling and score/status UI. It imports
the modules above as ES modules (loaded via `<script type="module">`).

Tests in `tests/` import the pure modules directly. Those are the files to edit when
changing game rules; keep them pure.

When making changes, edit the pure module and `entertainment/entertainment.js` together.
