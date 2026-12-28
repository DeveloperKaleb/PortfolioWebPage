# Project Notes

Running notes on non-obvious decisions and gotchas hit while working on this repo.
`CLAUDE.md` covers what the codebase *is*; this covers *why* some things are the way
they are, so nobody re-debugs the same thing twice.

## Array Grid Toy layout (`#toyDisplay` in `style.css`)

`generateGridHtml()` (in `js/logic.js`) wraps each row's buttons in a `<div class="y{row}">`.
That's incompatible with CSS Grid (which `.butMania` uses everywhere else) — Grid treats
each row-wrapper as a single cell, so buttons get squeezed into it and wrap onto multiple
lines instead of laying out horizontally. `#toyDisplay` overrides to a flex column of flex
rows instead, which matches the actual DOM shape.

Buttons there also have `margin: 0` (unlike the shared `.butMania button` rule). Margin
can't shrink the way `flex-shrink` can, so with margin left in it becomes the dominant
fixed cost per button at high column counts and buttons stop shrinking well before the
container is actually full — looks like a "shrink is capped" bug even though it isn't.

Snake and Tetris don't hit either issue: their board-builders (`createStaticBoard`,
`createTetrisBoard`) emit buttons as flat direct children, which Grid handles natively.

## Entertainment hub navigation

`entertainment.html` is a single page with a hash-based view router in `entertainment.js`
(`#tetris` / `#snake` / `#toy`, empty = the hub grid). No routing library, no separate
pages per game — deliberate, to avoid duplicating nav/footer/script-include boilerplate
across more HTML files and to keep `entertainment.js` as the one DOM/state layer for all
three toys/games, matching how it already worked before the hub existed.

**Since 2026-09-11 the routes live in `js/routes.js`**, a pure module with tests. An empty
hash is now a dashboard - Single Player, Multiplayer and Toys - and the old hub is
`#single`. Every existing game link (`#tetris` and the rest) still works. Each route names
the element it shows, its title and its parent, and `tests/routes` checks the markup
against the table both ways: every route's element exists, and every card leads to a
route.

**Back goes to the route's parent, never to browser history.** A visitor who arrived from
a link, or refreshed, has no history on this page, and `history.back()` would take them
off the site. The Back buttons are relabelled for wherever they go ("Back to Single
Player"), including the one in the end-of-game dialog.

**The Toys card opens Finger Paint directly** - the owner's call. With one toy a Toys hub
would be a screen with a single card on it. It gets a hub when the second toy arrives.
**It did, 2026-09-12:** Pets was the second toy, so Toys is now a hub (`#toys`) holding
Finger Paint and Pets.

## Manual cache-busting (`LAST_UPDATED` in `scripts/footer.js`)

Every push needs **two** manual bumps, done together:
1. `LAST_UPDATED` in `scripts/footer.js` (human-readable, drives the footer text).
2. The `?v=YYYYMMDD-HHmm` query string on the `style.css` / `nav.js` / `footer.js` /
   `entertainment.js` tags in both `index.html` and `entertainment.html`.

**Why it's not just one shared JS constant:** a version computed from a JS file's own
contents can't cache-bust that same file's `<script src>` tag — the browser has to fetch
it first, and that fetch has no version on it, so a stale cached copy just hands back a
stale version that "correctly" busts everything else into other stale, previously-cached
copies. Don't try to route this through a single computed constant again; the literal
query string in the HTML is load-bearing.

## GitHub Pages absolute-path gotcha

Already documented in `CLAUDE.md` under "Path conventions" — repeating only because it's
easy to forget when adding a new page: `entertainment.html` and `scripts/nav.js` use
`/PortfolioWebPage/...` absolute paths, so the site only fully works served from that
exact subpath (GitHub Pages), not opened from a local file path or a differently-rooted
static server.

## Verifying changes

- Logic changes (`js/logic.js`): run `npm test` (vitest).
- Appearance-only changes (CSS/layout): the project owner prefers to check these
  themselves in a real browser rather than have Claude drive one — make the change,
  describe what should look different, hand it back.
- Functional/interactive bugs (something doesn't click, doesn't route, throws): worth
  verifying directly (local static server + browser console) rather than guessing from
  reading code alone — a `?v=`/module-import change, for example, is easy to reason about
  wrong on paper but is a 30-second check in a real page load.

## Previewing locally (`npm run dev`)

Use `npm run dev`. Opening `index.html` off the filesystem does *not* work: `nav.js` is
included from the absolute `/PortfolioWebPage/scripts/nav.js`, so under `file://` (or any
static server rooted at the repo) the nav bar and stylesheet 404 and the page renders
unstyled and un-navigable. The site needs to be served from that exact subpath.

`tools/dev-server.js` handles that by mapping the URL prefix onto the repo root — a
request for `/PortfolioWebPage/style.css` is served from `./style.css`. The obvious
alternative is making the folder name on disk match the URL (a symlink, or `mklink /J` on
Windows, since the repo directory is `portfolio-webpage`, not `PortfolioWebPage`). That
works, but it needs setting up and tearing down every time and leaves a stray link behind
if you forget; prefix-mapping needs nothing on disk. If `BASE_PATH` there ever disagrees
with `basePath` in `scripts/nav.js`, the nav breaks — they're one setting in two files.

Responses are sent `Cache-Control: no-store` deliberately. This repo cache-busts by hand
(see above), so a cached preview would quietly show you a stale page and hide the change
you're checking. Refresh is enough; no hard reload.

Flags: `--open` to launch a browser, `-- --port 8124` to move off the default 8123 (note
the extra `--`, which is what makes npm pass the flag through). Port already in use
usually means an older preview is still running.

## Mobile control placement (the thumb-reach rule)

**Rule: on a touch device, every control used mid-game sits below the board, grouped
together within thumb reach.** That means the Start button, the score readout and the
direction pad form one cluster — Start does not stay above the board on mobile.

The source order deliberately puts Start *above* the board, because that's the better
reading order on a desktop where the keyboard does the playing. On a phone that same
order strands Start at the top of the screen while the thumbs are at the bottom, with
the board in between. The fix is `order:` on the flex column under
`@media (pointer: coarse)`, so both layouts come from one DOM.

Two things to keep in mind when extending this to a new game:

- **Scope the container rule with `:not([hidden])`.** The views are hidden with the
  `hidden` attribute, which is nothing but `display: none` from the UA stylesheet. An
  unguarded `display: flex` on `#whatever-system` out-specifies it and reveals every
  view at once — the hub, and all three games stacked down the page.
- **The container needs `align-items: center`.** Flex children stretch to full width
  by default, so without it the buttons go full-bleed and stop looking like buttons.

The Array Grid toy is deliberately *not* reordered: its form generates the grid, so it
has to stay above it. Ordering only applies to `#snake-system` and `#tetris-system`.

## Colour contrast rules (hard rules, enforced by tests)

The original Tetris palette was picked by eye and it did not survive contact with a
red/green colourblind player. Measured against the empty cell it was:

| piece | old colour | contrast | what that means |
|---|---|---|---|
| I | `#035e7b` | **1.07:1** | invisible - the worst of them |
| Z | `#b33939` | **1.31:1** | red on olive, the classic red/green collision |
| S | `#002e2c` | **1.00:1** vs the board background | identical to it |
| J | `#a2a77f` | 3.09:1 | below any usable threshold |

L, O and T were separately a problem: three pale yellows that simulate to within
1.05-1.16 of each other, i.e. one colour as far as a deuteranope is concerned.

**The rules, in `js/contrast.js` and asserted in `tests/contrast/`:**

1. Any game tile clears **4.5:1** against the surface behind it - checked for normal,
   deuteranopic *and* protanopic vision, so the worst of the three has to pass.
2. Two colours a player must tell apart need either a **1.35:1 lightness gap** or a
   **22-unit gap on the CIELAB b\* (blue-yellow) axis**.

Rule 2 is the one that matters and the one that is easy to get wrong. Hue is not a
cue. Red/green colour blindness leaves exactly two things intact: how light a colour
is, and where it sits on the blue-to-yellow axis. So pieces are laid out on those two
axes deliberately - three blues at three different lightnesses, three yellows at three
different lightnesses, plus amber high on the yellow axis.

**Why the empty cell had to change from `#51553a` to `#3b3026`.** Getting seven colours
to 4.5:1 against a mid-olive forces all seven up into a narrow bright band, where they
collapse into each other under simulation - the two rules fight. Darkening the empty
cell creates the room for a lightness ladder. The board's grid lines went the other way
(`#002e2c` to `#51553a`) so they stay visible against the now-dark cells.

**Don't hand-edit a game colour.** `TETRIS_COLORS`, `SNAKE_COLORS` and `BOARD_COLORS`
live in `js/logic.js` rather than beside the rendering code specifically so the tests
can reach them. `npm test` fails on a colour that breaks either rule - verified by
putting the old `#035e7b` back and watching it fail. The one value that is duplicated
is the empty cell: `BOARD_COLORS.emptyCell` for a running game, and the
`#tetrisDisplay button` rule in `style.css` for the board at rest. Change both.

Still open: the pieces are distinguishable but seven colours is a lot to ask of two
axes. If more pieces or toys ever need distinguishing, add a non-colour cue (a border
or inset pattern per type) rather than trying to squeeze in an eighth colour.

## Games must be torn down when their view is left

Hiding a `.game-view` does not stop its `setInterval`. An abandoned game kept playing
itself behind the hidden view, and both games end by calling a **blocking `alert()`**
(`gameOver`, `gameOverTetris`) — so an abandoned Tetris would top out and throw a modal
into the middle of whichever game you had moved on to.

`stopAllGames()` in `entertainment.js` is called from `showView()`, so any view change
clears both intervals and resets both boards. It is deliberately broader than resetting
when the *next* game starts: an abandoned game left sitting on the hub screen would
still tick and still alert.

Clearing `tetrisMatrix` and `activePiece` matters as much as clearing the interval —
without it, returning to Tetris resumes the old stack instead of starting clean.

Anything added here that runs on a timer needs to be torn down in `stopAllGames()` too.

## The Infinity Snake board

A ribbon traced around a **Gerono lemniscate** (`x = cos t`, `y = sin(2t)/2`) — a true
figure-8 with exactly one self-crossing. It is deliberately *not* two lobes placed side
by side: two tangent circles read as something other than an infinity sign, and the
crossing is the thing that makes it one continuous ribbon.

`34 × 18`, **356 playable cells** (Classic is 400, Donut 336), fully connected.

**Inner vs outer wall** matches Donut. After the ribbon is drawn, a flood fill from the
grid edge marks everything it reaches as outer `WALL`; the blank space left over is
enclosed by a lobe and becomes `HOLE`. That is what keeps `gameOver('WALL')` and
`gameOver('HOLE')` meaning the same thing they mean in Donut.

**Orientation** is the horizontal mask transposed, so both orientations have identical
area, rules and difficulty — one mask to tune, not two. It is chosen at game start from
`window.innerWidth >= window.innerHeight` and deliberately does *not* reflow mid-game:
re-laying the grid under a running snake can drop it inside a wall.

**Cell sizing clamps on both axes** (`--snake-cell` in `style.css`). Width alone was
enough while every board was square; the Infinity board is 34 cells on its long axis,
which in portrait becomes 34 *rows* and would run off the bottom of a phone and put the
board under the thumb pad. The `55vh` term prevents that. Measured: a 375×667 phone
resolves to a 194×367px board, well inside the viewport.

**`branches` on each cell is not dead data.** It records which stretches of the curve
pass near that cell; two entries means the cell is part of the self-crossing. Nothing
reads it yet — it is the foundation for the planned over/under layering, where the snake
travels on one strand and passes above or beneath the other. Don't strip it.

Food spawns by collecting the free cells and picking one, rather than guessing at random
until a guess lands. Only 356 of 612 cells are playable here, so rejection sampling
would spin badly, and on a nearly-full board it would never terminate.

## Chrome throttles game timers in a background tab

Script-driven testing of Snake/Tetris from a non-focused tab is unreliable: Chrome
throttles `setInterval` in a hidden tab to roughly once per second, so a game configured
at 150ms per tick runs ~7x slow. This is why an abandoned game appeared not to reach its
own game-over during earlier automated checks — the harness, not the code. Game
behaviour is verified by the project owner in a real, focused browser.

## Strand graphs: boards whose cells overlap (`js/strands.js`)

A normal board is one cell = one place to be. That breaks the moment a map crosses
over itself: the middle of the Infinity board is a cell the snake can occupy on the
upper strand or the lower one, and those are **different places that share
coordinates**.

So a position is a **node** — `(x, y, strand)` — and a board is a graph of nodes, not
a grid. `js/strands.js` is map-agnostic: hand it a mask whose cells list their strands
and it produces the graph. Nothing in it knows what a lemniscate is.

**Every board goes through it**, including Classic and Donut, which are masks whose
cells each carry a single plain strand. One movement path, one collision path, no
"is this a crossing map" branching anywhere.

Three seams for a future map:

- **`link(from, to, direction)`** decides whether neighbouring nodes are the same
  continuous track. The default suits any curve-derived map: points along one strand
  have nearly the same parameter, while strands meeting at a crossing are far apart on
  it. A map built some other way passes its own predicate — that is what keeps this
  general rather than lemniscate-specific.
- **`order(cellNodes)`** decides which strand lies on top. The default sorts by curve
  parameter, so the ordering holds across a whole crossing instead of being decided
  cell by cell — otherwise the snake would surface halfway through going underneath.
- **`branches`** on a mask cell lists one parameter per strand. Empty means a single
  plain strand.

**The rule that makes crossings work:** `stepFrom` returns `null` when nothing
continues the current strand. Turning off the upper strand mid-crossing is therefore
not a blocked move, it is a death — `gameOver('EDGE')`. The graph will not say *why*
it refused, so `failureAt()` reconstructs it from the target cell: off-grid or a
wall/hole reads as it always did, and a target that is *perfectly good track* means
the snake tried to leave its strand.

Self-collision compares the strand too (`isLayeredSelfCollision`), which is what lets
the snake pass over itself instead of crashing into itself.

**Rendering.** Where two segments share a cell only the upper one is drawn — that
occlusion is what reads as over-and-under. The underneath segment uses
`SNAKE_COLORS.bodyUnder`; see the contrast section for why the body was *darkened* to
make room for a lighter under-colour rather than the other way round.

The crossing is outlined (`.cell-overlap`) so it is visible before the snake gets
there. Outline, not fill: a fill light enough to look right pushed the underneath
colour to 4.32:1, below the floor, in the exact place that colour is used. A fill also
would not have shown at all — `drawFrame` writes `background-color` inline every
frame, which out-specifies any stylesheet rule. `box-shadow` has no such conflict.

Food never spawns on a crossing cell: "which strand is it on" has no good answer.

## Curve parameters must be averaged circularly (a bug that shipped)

`buildLemniscateMask` collapses the run of `t` values passing near a cell into one
parameter. That was an arithmetic mean, which is wrong for any cell straddling the
`2π → 0` wrap at the tip of a lobe: the mean of 6.2 and 0.1 is about π, a parameter
pointing at the **opposite end of the curve**.

Consequence: those cells failed the continuity check against their real neighbours, so
the ribbon was **severed at the right-hand tip** — 376 nodes with only 368 reachable.
Driving into it produced `gameOver('EDGE')`, "stepped off the crossing", on track that
was perfectly good. The message was right; the geometry was wrong.

Fixed with `circularMean` in `js/strands.js` (sum unit vectors, take the atan2), and
guarded by three tests in `tests/board/strands.test.js`:

- every node on every board is reachable from every other,
- linked neighbours are within the continuity tolerance on the curve,
- `circularMean` averages across the wrap rather than through the middle.

**The reachability test is the one that matters.** An earlier "walk a lap of the board"
test did not catch this: it steered by a naive turn-whichever-way-continues rule, so it
wandered back to its start without ever crossing the severed tip and passed. It has been
removed — reachability states the property directly instead of hoping a walker stumbles
into the fault.

## Sizing the crossing band

The crossing was 20 cells (6×4) and too cramped to play with. Widening it is *not* a
matter of thickening the ribbon — that inflates the whole play area and makes the map
easier, moving it on the difficulty gradient.

The lever is **`scaleY`**: a flatter figure-8 makes the two strands meet at a shallower
angle, which widens the band where they overlap. Flattening alone shrinks the track, so
`halfWidth` goes up slightly to compensate. `scaleY: 9, halfWidth: 2.6` gives a 32-cell
crossing in an 8×6 band with 352 playable cells, against 20 cells and 356 before — a
much bigger crossing at effectively the same difficulty. The board is 34×14 rather than
34×18, since the flatter curve no longer needs the height.

## Ribbon width and crossing reach are two different numbers

`halfWidth` is the ribbon's own thickness — it decides whether a cell is track at all.
`crossingHalfWidth` (wider) decides how near a *second* stretch of curve has to pass
before the cell counts as shared by two strands.

They were one number, and the mouths of the crossing suffered for it: where the two
strands run alongside each other before their ribbons actually merge, the second strand
sits 2.7–3.2 cells away against a 2.6 ribbon. Those cells were plain track, yet the
player is already committed to a strand there — turning across would kill you with no
outline to warn that anything was going on. Widening `halfWidth` instead would have
thickened the whole ribbon and changed the map's difficulty; this reaches further only
for the question of who shares a cell. The crossing went from 32 cells to 48 with the
play area unchanged at 352.

## Leaving your strand reads differently depending on which strand it is

Same move, opposite physical story. On the upper strand nothing is above you, so
leaving it is a fall — `EDGE`, "Lost Footing: Stepped off the crossing." Underneath,
the strand above is a ceiling and the sides of the gap are walls, so the same move is
running into one — `UNDERPASS`, "Structural Impact: Hit the underpass wall."

`isUnderneath(graph, position)` lives in `js/strands.js` rather than in the DOM layer,
because it answers three questions that must not drift apart: how a segment is drawn,
how leaving the strand reads, and whether the crossing is outlined. It is pure, so it
is unit tested.

## Two markings, doing different jobs

The crossing carries two separate visual cues, and they answer different questions.

**The bold edge is permanent.** `strandEdges` gives the directions in which the upper
strand's band ends, and those sides get a heavy inset border — the knot-diagram
convention, where the strand passing over keeps a continuous outline and the one beneath
is broken by it. It says *where the crossing is, and which strand is on top*, and it is
always drawn, so a route can be planned before arriving.

Written as an inline `box-shadow` when the board is built: it is fixed for a given
board, `drawFrame` only ever touches `background-color`, and a stylesheet rule would
need one class per combination of sides.

**The hatch is conditional.** It paints only under `.is-underneath`, which `drawFrame`
toggles from the **head's** strand each tick — the head is what counts, since once it is
out the far side the player is no longer underneath, whatever the tail is still doing.
It says *you are under something right now*.

The hatch is a `background-image` rather than a `box-shadow`, so it does not fight the
inline edge borders, and it skips cells carrying `.snake-on`, so it never runs across
the snake and eats into the contrast those colours depend on.

Splitting the two was the point: one permanent cue for *where*, one live cue for
*what is happening to you*. An earlier version gated the only marking there was, which
would have left the crossing unannounced until the player was already inside it.

## Touch targets reach past the buttons, and that has a blast radius

Each pad button carries an invisible `::after` reaching 20px further out, so the target
is larger than it looks without the pad growing — the visible size is what keeps the
cross readable. Keyed on `data-action`, so the d-pad and the Tetris row are both covered
without either needing its own rules.

**The reach is bigger along a button's own axis than across it** (`--pad-reach` 20px,
`--pad-perp` 4–8px). A thumb landing beside a button is as common a miss as one landing
short, so both are caught — but across is the direction the neighbours are in, and a
mis-resolved tap is worse than a missed one: it turns you the wrong way rather than not
at all.

How much perpendicular reach fits differs by pad:

- **d-pad** — each button has empty grid cells either side, and opposite arms only begin
  to overlap at 12px. 8px keeps a margin.
- **Tetris row** — rotate and soft-drop are horizontal neighbours splitting a single
  10px gap, so they start contesting the same pixels at 6px. 4px each is the limit.

Those figures are computed from the 64px buttons and 10px gaps, so changing either size
invalidates them.

**The reach is not free space.** The mobile layout stacks the Start row directly above
the pad, and at the 16px gap that row previously used, the UP button's 20px reach landed
on the Start button — the exact accidental tap the disabling below exists to prevent. The
gap is 28px for that reason. Anything that changes the vertical rhythm of the mobile
cluster has to keep the gap above the pad wider than the reach.

## Game config controls lock while a game runs

`setGameControlsEnabled()` disables the mode dropdown and both Start buttons while a game
is running, and releases them on every path out: either game-over, and leaving the view.

Disabled, not hidden. Hiding them would reflow the column mid-game and shift the board
and the pad under the player's thumb — trading an accidental tap for a worse problem.

Two things this prevents: Start silently restarting a good run when a thumb reaches high
on the pad, and a mode change mid-game leaving the snake on a board that no longer exists.

## Touch handling already in place

Worth knowing before adding more: the pads already use `pointerdown` with
`preventDefault()`, `touch-action: none`, `user-select: none` and a transparent
`-webkit-tap-highlight-color`. Between them these cover instant response, no scrolling or
zooming from pad gestures, no text-selection callout and no grey tap flash.

Added later for what those do not reach: `overscroll-behavior: none` on `html` (since
2026-11-18 only on the games page, `html.no-overscroll`, because it also turned off a
phone's pull-down-to-refresh everywhere) for the
rubber-band bounce at the ends of the page (mid-game it reads as the board lurching,
since the pad is tapped rather than dragged), and `touch-action: manipulation` on
`.butMania button` for the double-tap zoom on board cells — which also drops the ~300ms
a browser spends deciding whether a tap was the first of two, so painting the Array Grid
feels immediate. `manipulation` rather than `none` there, because the page still needs
panning and pinch-zoom; never set `user-scalable=no` on the viewport, which would take
pinch-zoom away from anyone who needs it.

## Never dim a control with opacity

`opacity: 0.5` on the disabled Start button and mode dropdown shipped, and the labels
became unreadable — measured at roughly **1.6:1**. Opacity scales the text toward the
background along with everything else, so it destroys exactly the contrast the rules
elsewhere in this file exist to protect.

Disabled state now comes from muted *colours* — `#b9bba4` behind `#2f2a1f`, 7.18:1 —
with the values in `UI_COLORS` in `js/logic.js` and asserted in `tests/contrast/`. The
signal is that the control looks drained, not that its label disappears.

`-webkit-text-fill-color` has to be set alongside `color`: WebKit dims disabled text by
its own rule, which out-ranks a plain `color` declaration.

## The end-of-game dialog is in-page, not alert()

A native `alert()` on a phone forces the browser toolbar back on screen and resets the
scroll position. The visible effect is the nav bar reappearing and the pad scrolling out
of reach, which makes retrying a game slow — you have to scroll back down before you can
play again.

`#game-over` is fixed to the viewport, so nothing behind it moves, and it puts Play Again
under the thumb rather than at the top of the page. `focus({ preventScroll: true })` on
that button matters: a plain `focus()` scrolls its target into view and would reintroduce
the jump this exists to remove.

It needs `:not([hidden])` on the `display: flex` rule for the same reason the game views
do — `display` on a bare selector out-specifies the `hidden` attribute, and the dialog
would never close.

Side benefit: browser dialogs block everything, including the automation used to check
game behaviour. Nothing in the entertainment page calls `alert()` any more.

## Food has a strand, like the snake does

Food was excluded from crossing cells because "which strand is it on" had no answer.
Giving it a strand answers it, and the rest follows from rules that already existed:

- **Placement** is by node, not by cell (`freeNodes`). A crossing cell can hold a snake
  segment on one strand and food on the other — they are not in the same place.
- **Eating** compares the strand as well as the coordinates. Passing over food on the
  strand below does not pick it up; you have to come round and take the lower strand.
- **Underneath** food is drawn in `SNAKE_COLORS.foodUnder`, and the playable cells
  around it get `.peek`, opening a hatched window onto the level below.

That took placements from 304 to **400** — every cell, plus the second strand of each of
the 48 crossing cells. The middle of the board is somewhere to go again, not just
somewhere to pass through.

**The food's own cell is left unhatched**, though the request was for the full 3×3. The
hatch would sit over the one thing on the board the player is hunting for and cut its
contrast; the lighter colour already says it is below, and the ring around it draws the
eye. Hatching the centre is a one-line change if it reads better.

**The window is clipped to real crossing cells** (`overlapCellsAround`). The hatch
means "there is a level below here", so a single-strand cell must never carry it -
it would show room to be underneath that does not exist, and on this board the shading
also reads as where you can travel. Before clipping, 32 of the 48 possible underneath
positions drew an oversized window, up to four cells too many. The stylesheet requires
`.cell-overlap` on `.peek` as well, so the invariant holds even if a caller widens it.

**The lighter colour was tightly constrained.** It has to stay above the 4.5:1 floor and
be at least 1.35× lighter than the normal food to read as a different colour — a window
of 4.50 to 5.16 against white. Both are blue, so the blue-yellow axis cannot separate
them and lightness has to do all the work. `#0070b8` sits at 4.99 and collides with
nothing else on the board. The obvious "just lighten it" candidates all fell through the
floor: `#2f86a8` is only 3.96.

`.peek` shares its hatch with `.is-underneath` — one is a window around underneath food,
the other the whole crossing while the snake's head is below. Both skip `.snake-on`, so
neither ever runs across the snake.

## Passing over your own tail

Handled: `gameStep` uses `isLayeredSelfCollision`, which compares `(x, y, strand)`, so a
head on the upper strand and a tail on the lower one sharing a cell is not a crash. Same
cell *and* same strand still is.

It takes a while to reach. The shortest loop from one strand of a crossing cell back to
the same cell on the other is **24 moves**, so the snake has to be longer than 24
segments for its tail still to be there when the head comes round — roughly score 240.
Longest such loop is 34. Tested on the real board, not just in the abstract, because it
is the kind of thing nobody reaches by hand for a long time.

Two consequences of that situation, both currently by design rather than by decision:

- **The head is hidden if a body segment is above it.** `topOccupant` picks purely by
  layer, so a head on the lower strand under its own body is not drawn. Physically
  right, but the player loses sight of where they are for a move or two.
- **The head has no underneath colour.** `SNAKE_COLORS` has `bodyUnder` but no
  `headUnder`, so a head that is below (and not occluded) looks the same as one on top.
  Being underneath is signalled by the body and the hatch, not the head.

### How the d-pad divides up its space

A cross in a 3×3 grid leaves the four corner cells belonging to no button. With each
button reaching only along its own axis plus a little across, that left a **64px dead
square diagonally out from the centre** — `down` stopped at x=146, `right` stopped at
y=146, and the cell between was nobody's. It is where a thumb lands reaching down and
slightly across, and **no amount of perpendicular expansion reaches it**, because it is
diagonal from both neighbours. Symmetric fuzziness cannot fix a diagonal gap; it took
two rounds of widening before the report "missing *right of* the down button" made the
shape of the hole obvious.

The space is carved up instead, in two pieces per horizontal button:

- **Up and down take their whole row**, exactly the width of the pad (`--pad-band`).
  Anything in the top band is up, anything in the bottom band is down — including the
  corners that used to be dead.
- **Left and right keep a narrow strip** beside the button (`--pad-perp`), then widen
  past the end of the pad into **full-height outer panels** (`--pad-out` wide,
  `--pad-tall` above and below). Out there nothing competes for the space, so there is
  no reason to be stingy with it.

The two pieces of a horizontal button are `::after` (the strip) and `::before` (the
panel), with `right: 100%` pinning the panel's far edge to the button's near edge so
they meet exactly and neither strays into the up/down band.

Reaching down-and-across lands on down; reaching out-and-up past the pad lands on left
or right. Nothing overlaps — verified by computing the rectangles, not by eye.

**The centre of the cross stays dead deliberately.** A tap there is genuinely ambiguous,
and on a d-pad guessing is worse than ignoring: a wrong guess turns you the wrong way.

All of it derives from `--pad-size` and `--pad-gap`, so changing a button size or gap no
longer silently invalidates the reaches — which is how the dead corners hid in the first
place. The Tetris row is untouched: one row, no corner cells.

## Array Grid toy: colours and swipe painting

**The palette lives in `js/logic.js`** (`TOY_COLORS`) rather than beside the markup, so
it can be contrast-checked. That is not academic: the CSS keyword `brown` (`#a52a2a`)
simulates to `#69681e` for a deuteranope, which is indistinguishable from `green` at
`#6a6a12`. Shipping it would have added a colour the project owner cannot tell from one
already there. The coffee brown `#6f4e37` is clear of everything.

`Red`/`Green` do collide, and always have. They predate the contrast rules and are left
alone pending a decision, since changing them changes pictures people already made. The
test pins the collision list to exactly that pair, so a *new* collision fails the suite
rather than shipping quietly.

**Swatches appear twice on purpose.** Each `<option>` is tinted with its own colour and
its label flipped to black or white for legibility — but Safari ignores `<option>`
styling entirely, so the tint cannot be the only cue. The `#colorSwatch` beside the
select is an ordinary element and shows the current colour everywhere.

**Swipe painting** uses `pointerdown`/`pointermove` with a per-stroke set of cells, so
crossing a cell twice in one sweep does not undo it — only a fresh tap toggles. Two
things it needs:

- `document.elementFromPoint`, because a touch pointer keeps reporting the element the
  stroke *started* on. `event.target` cannot say what is under the finger now.
- `touch-action: none` on `#toyDisplay`. `manipulation` on `.butMania button` kills
  double-tap zoom but still lets a drag pan the page, which would fight the stroke. The
  trade is that a drag starting on the grid belongs to the grid and will not scroll.

**The applied colour is kept in `dataset.color`, not read back from the inline style.**
Browsers re-serialise `style.backgroundColor`, so a hex comes back as
`rgb(111, 78, 55)`. Comparing that against the picker's value only worked while every
colour was a CSS keyword; the hex brown would have broken tap-to-undo silently.

## Why the contrast check simulates both deuteranopia and protanopia

`worstCaseContrast` and `areDistinguishable` take the **worse** of the two simulations.
That is a deliberate decision, confirmed 2026-09-07, not an accident of implementation.

The reason is that the two conditions fail on *different* pairs, and a check against
only one would wave the other's failures through. Measured on the toy palette:

| pair | deuteranopia | protanopia |
|---|---|---|
| Red / Green | 1.95 — fine | **1.03 — identical** |
| CSS `brown` / Green | **1.02 — identical** | 1.66 — fine |

Exact opposites. Testing deuteranopia alone would have passed red/green; testing
protanopia alone would have passed CSS brown. Only checking both catches each.

Relaxing to deuteranopia alone was considered, since it is roughly three times more
common (~6% of men against ~2%, with US-wide rates lower than the Northern-European
figures those come from) and would give more palette room. Rejected: protan-type
deficiency is still millions of people in the US, and the site is public.

The cost is usually low. **The way out of a tight spot is the blue-yellow axis**, which
survives both conditions — the shipped brown `#6f4e37` clears the bar that way, with a
b\* gap of 30.8 despite a lightness separation of only 1.24. The rule has genuinely
pinched exactly once, on `foodUnder`, where two blues had to be separated by lightness
alone because hue could not help, leaving a window of 4.50–5.16.

## Gradients are exempt from the distinguishability rule

**Decorative gradients may use colours that are indistinguishable from each other.** The
job of a gradient is the progression across it, not any one band being tellable from its
neighbour — two adjacent stops looking alike is the effect working, not a defect.
Applying the pairwise rule to a gradient's own steps would forbid the technique outright.

The exemption covers the gradient's own colours. It does **not** cover anything drawn on
top of one — text, a glyph, a game piece. Those still have to clear 4.5:1, and against a
gradient they have to clear it at **every stop**, because the background beneath them
changes across the element. `worstCaseOverGradient(color, stops)` in `js/contrast.js` is
that check, and the Minesweeper palette is asserted through it.

In practice that splits surfaces two ways:

- **Nothing read against it** — the Minesweeper board frame, page backgrounds. Free to
  be as decorative as it likes.
- **Something read against it** — the Minesweeper cells. The gradient is fine, but the
  flag glyph and the number tiers are checked against both ends. The tightest is the low
  tier at 4.56:1 against the dark end of the cleared-cell gradient, and the flag at
  4.73:1 against the light end of the canopy.

Keep gradient stops in the palette modules (`MINE_GRADIENTS`) rather than only in CSS,
or there is nothing for the tests to check them against.

## Minesweeper

10×10 with 12 mines (12%, close to the classic beginner density). Rules in
`js/minesweeper.js`, pure and immutable — every function returns a new game rather than
editing one, because a cascade that half-applied itself would be miserable to debug.

**Winning means the board is finished, not merely survived**: every safe square open
AND every mine flagged. Clearing the last safe square used to end it, which stopped the
game while the player still had flags in hand. Both `reveal` and `toggleFlag` can now be
the winning move, so both settle the status.

The flags are not checked for correctness, and do not need to be: a flag can only sit on
a hidden square, so once every safe square is open the only squares left to flag are
mines. The right *count* of flags can only mean the right flags.

One consequence: a player who clears the board but has not flagged everything is still
in play, and can still lose by opening a mine. Before, they would already have won.

The counter is `flagsRemaining`, named for what it counts. It goes down on any flag,
right or wrong - the game must not leak which mistakes the player has made.

**Mines are placed on the first click, not before**, and never on it or beside it. An
opening move that lands on a number, or on a mine, is luck rather than play; a clear
neighbourhood guarantees the first cascade has something to open.

**Numbers use three tiers, not the traditional eight colours.** Eight shades that all
clear 4.5:1 against one light background *and* stay apart from each other under both
colour-blindness simulations do not exist — the same wall the Tetris palette hit at
seven pieces. The digit is the information; the tier conveys rising danger. Lake for 1–2,
cedar for 3–4, basalt for 5+.

**Flagging needs two gestures.** Right-click covers a mouse. A touchscreen has no
equivalent, so there is a Flag mode toggle — a mode you can see, rather than a long-press
you have to be told about. It has to *look* switched on, since there is no other way to
know what the next tap will do.

The board is built once and repainted rather than rebuilt each move: replacing
`innerHTML` would drop the element the player just pressed, which on touch cancels the
gesture mid-tap.

Chording (tapping a satisfied number to open its neighbours) acts on the flags the
player placed, not on where the mines actually are — so a wrong flag loses. That is the
point of it.

## The game must not do the player's thinking

**Nothing in the Minesweeper UI may describe the state of the board.** The status line
says what the controls do; it never says what is under the squares, and never reacts to
what has been revealed, flagged or found.

This got broken almost immediately after it was written. A status message noticed when
every safe square was open and said "Ground cleared. Flag the last mines to finish."
It was meant as a convenience — a player standing on a cleared board should not be told
to keep clearing. But it announced that every remaining hidden square is a mine, which
is the last deduction on the board, handed over for free. Working that out *is* the
game.

The rule it broke is worth stating plainly, because it is not obvious while writing what
feels like a helpful message: **letting the player fail is part of the design.** Room to
be wrong is where the reasoning gets built. A hint that saves someone thirty seconds
also removes the thing they were about to learn.

Concretely, for anything added here later:

- The playing message may depend on **flag mode** — that is the player's own control,
  not information about the board.
- It may not depend on `revealed`, `flagged`, `mines`, or any count derived from them.
- Terminal states (won, lost) may say anything: the game is over, there is nothing left
  to deduce.
- The flag counter is fine as it stands. It shows mines minus flags placed, both of
  which the player already knows, and it deliberately does not know whether a flag is
  correct.

If a message needs a condition on board state to make sense, that is the signal it
should not exist.

## Board sizes, and changing mode from the end-of-game dialog

Minesweeper offers Standard (10×10, 12 mines, 12%) and Large (20×20, 60 mines, 15%).
**Density climbs with size on purpose**: a bigger board at the same density is only
longer, not harder, and what makes a large board interesting is that the deductions get
denser too. 12% is near the classic beginner ratio, 15% near intermediate.

The 20×20 board forced two corrections to the cell-size clamp, both of which were latent
bugs at 10×10:

- **The gaps are now subtracted before dividing.** At 10 columns the 18px they occupy
  disappears into the rounding; at 20 columns it is 38px, enough to push the board off a
  phone.
- **The floor dropped from 22px to 12px.** A floor above what actually fits does not keep
  cells tappable — it just guarantees the board overflows. A 20-wide board on a 375px
  screen lands near 15px a cell: small, but the whole board stays on screen, which beats
  a larger board you have to scroll.

Measured after the fix: 10×10 and 20×20 both fit within 375, 412 and 320px viewports.

**The end-of-game dialog offers a mode change** for any game that has modes — Snake's
board shapes, Minesweeper's sizes. Tetris has none, so the row stays hidden.

It **mirrors the game's own select rather than keeping its own list**: options are copied
from the page's control at show time, and the choice is written back to that control on
Play Again. Every `init` function already reads its mode from there, so that write is all
it takes to switch. Two lists would eventually disagree; there is only one.

The row uses `display` on `:not([hidden])` for the same reason the game views and the
dialog itself do — a bare `display` rule out-specifies the `hidden` attribute and the row
would never hide.

## Duplicate ids, and the patch-script hazard that caused one

Two board-size dropdowns shipped side by side on the Minesweeper page. A script that
inserted markup ran twice: the first run wrote the file and then failed later on, and
the "skip the part already applied" fix-up silently did not match, so the insertion went
in again.

**A duplicate id is silent.** The page renders, `getElementById` returns the first match,
and the second copy sits there looking like a real control while doing nothing. Nothing
in the build complains, because there is no build.

`tests/markup/ids.test.js` now fails on duplicate ids across both pages, on a `<label
for>` pointing at nothing, and on a page whose `?v=` stamps disagree with each other or
with the other page. Verified by reintroducing a duplicate and watching it fail.

The wider lesson for anyone editing these files by script: **an insertion is not
idempotent**. Check the target is absent before writing, or make the search string
include enough context that a second application cannot match.

## "Last updated" can disagree between the two pages for ten minutes

Not a bug, and nothing to fix. GitHub Pages serves HTML with `Cache-Control: max-age=600`
and that is not configurable.

The `?v=` stamps bust `style.css`, `nav.js`, `footer.js` and `entertainment.js`. Nothing
busts the **HTML itself**. So for up to ten minutes after a push, a browser may still
hold the old copy of one page, which references the old `?v=`, which loads the old
`footer.js` out of its own cache — and shows the previous timestamp. The other page, if
fetched after its own ten minutes expired, shows the new one. Hence one page right and
the other wrong, on the same device, at the same moment.

To confirm it is only this, check what the server is actually serving:

    curl -s .../entertainment/entertainment.html | grep -o "footer.js?v=[0-9-]*"
    curl -s .../scripts/footer.js | grep "LAST_UPDATED"

If those agree, the deployment is correct and the phone is holding a stale document.
Waiting it out or a hard refresh clears it.

## The Minesweeper board is deliberately not `.butMania`

Cells rendered at different widths, the right-hand column fattest, digits pushed to the
right, and a horizontal scrollbar under the board. All one cause, and it was **not**
subpixel rounding, which is where I looked first.

`#mineDisplay` carried `class="butMania"` alongside its own id, so it inherited
`.butMania button` — `width: 30px`, `height: 30px`, `margin: 1px`, a yellow border. That
selector scores **(0,1,1)** against `.mine-cell` at **(0,1,0)**, so it won. 30px buttons
were being packed into 14px grid tracks: they overflowed rightward and overlapped, and
each digit *was* centred — in a 30px box of which only the left 14px was visible.

It only showed on the 20×20 board because at 10×10 the track is about 31px and a 30px
button very nearly fits. The bug was there the whole time; the small board hid it.

The board now carries only its id. `.mine-cell` owns all of its own styling, including
`touch-action: manipulation`, which has to be on the cell rather than the board because
`touch-action` applies to the element a gesture *starts* on.

**The general trap:** giving a new component a shared layout class "for consistency"
imports every descendant rule that class carries, and a single-class selector loses to
any of them that also names an element. If a component defines its own layout, give it
its own class and let it own its rules.

## Whole-pixel cell sizes

Kept from the first attempt at the above, because it is right on its own terms even
though it was not the bug. `--mine-cell` is rounded down to whole pixels and the
container width is stated as tracks plus gaps rather than left to `fit-content`, so no
column absorbs leftover slack.

**The rounding sits in an `@supports` block, and has to.** The usual two-declaration
fallback does not work for a custom property: a browser without `round()` still accepts
the declaration, because custom properties take almost any token stream, and only fails
when the value is *used* — leaving `grid-template-columns` invalid and collapsing the
grid entirely. A feature query is the only safe way to do it.

## Sequence: the first sound on the site

Built 2026-09-09, from the idea recorded under "Ideas not yet built" - suggested
2026-09-07 by the project owner's daughter. Her idea specified a **visual and an audio
cue together** on every pad, and that pairing turned out to settle most of the decisions
below rather than being a detail of them.

**The pairing is one code path, not two.** `firePad` in entertainment.js lights the pad
and plays its tone; nothing else does either. Two call sites - one for the machine's
playback, one for the player's own press - would eventually drift, and a drift here is
not cosmetic: it is the game going silent for someone playing by ear, or going dark for
someone playing with the sound off. Keep it single.

**What the pairing buys.** Each channel carries the whole game on its own. Sound off, or
a device with no Web Audio at all, and the lights still say everything; eyes elsewhere,
and the tones do. That is what a player who cannot hear the game needs, and it came free
with the idea instead of being retrofitted, which is the argument for having taken the
idea literally.

**Autoplay policy.** A browser will not let a page make noise before the player has
interacted with it: an `AudioContext` built at load is born suspended and stays suspended
even after a later gesture. So the context is created inside the Start handler - a real
click - and reused for the session. It is also resumed on each use, because coming back
to a backgrounded tab can suspend it again. Browsers cap how many contexts a page may
open, so one is kept rather than one per tone.

**Tones are enveloped, not gated.** Starting and stopping a bare oscillator puts a step
in the waveform, and a step is an audible click on every single pad. Each tone ramps up
over 8ms and decays exponentially to a floor. The floor matters:
`exponentialRampToValueAtTime` is undefined for a target of zero, so the ramp goes to
0.0001, not to 0.

**Why the pitches ascend with pad order.** Pad 1 is the lowest and pad 6 the highest, on
a minor pentatonic. Ascending order is what makes the run followable by ear alone;
pentatonic is what keeps it bearable, since any two of those pitches sit together however
the run orders them, and a run gets replayed from the start every single round.

**The difficulty ramp flattens.** `stepDurationMs` eases from 620ms to 300ms over 14
rounds and then stops. Two things are being asked of the player at once - a longer run
each round, and less time per pad - and only one of them should keep growing. Left to
climb, the tempo would eventually decide the game on reaction speed, which is a different
game. Past the floor the run keeps getting longer and the pace does not, so what ends a
game is recall. That is the intended failure.

**Presses during playback are ignored, not punished.** Hitting a pad while the machine is
still showing the run is being early, not being wrong. Ending a run for it would be
scoring the interface rather than the memory. `pressPad` only acts in the AWAITING state,
so this is a property of the rules, not of the UI, and it is tested.

**The run may repeat a pad.** Deliberate, and tested. A run that never repeated would
leak: after each pad the player could rule that one out for the next.

**Pads take pointerdown, with a guard for keyboard clicks.** `click` waits for the finger
to lift, which is a long time in a game about answering a rhythm. But a keyboard
activation of a `<button>` arrives as a click too, and handling both events unguarded
fires every pad twice. Keyboard clicks are the ones with `detail === 0`; that is the
check. The number keys 1-6 also play the pads, and only while the Sequence view is
visible - those are otherwise ordinary keys.

**Six pads is the palette ceiling, not a design choice.** Same wall the Tetris palette hit
at seven: a seventh colour could not be placed that cleared 4.5:1 on the panel and stayed
distinguishable from the other six under both simulations. The pads are laid out
alternately along lightness and the blue-yellow axis - neighbours in hue separated by
brightness, everything else by the axis red/green colour blindness leaves intact.

**The lit state is a lightness jump, never a hue shift.** This is the one that failed
first. The obvious palette put the pad faces at their brightest, which left the lit state
with nowhere to go: under simulation the flash disappeared, and the flash is the game's
entire visual output. Faces are pitched down the range so lighting one is a real change.
`tests/contrast` asserts it per pad.

**The mechanical look is carried by the housing, not by the colours.** Bezel, moulded
lip, travel on press, a lamp glow thrown onto the panel. Muting the pads to look more
industrial is the move to avoid - desaturating is precisely what breaks the contrast
rules, and the machine reads as a machine from the metal around the lamps instead.

**Leaving the view has to cancel playback by name.** Sequence schedules its steps with
`setTimeout`, not the `setInterval` the other games use, so `stopAllGames` cannot clear it
the same way - it calls `initSequence()`, which clears the pending timer list. An
abandoned run here would be the worst of the four to leave running, being the only one
that makes noise.

## The control bars are themed per game

Until 2026-09-09 the row of selects and buttons above each board was browser default
chrome: identical grey above five games that look nothing alike, and on a dark page the
default select was the brightest thing on screen - louder than the board it belonged to.
Each game's controls now take that game's own palette. Snake and Minesweeper share
Pacific Northwest, Sequence takes the machine's steel, Falling Polyominos takes the deep
teal with the piece colours as accents, Finger Paint takes the site's olive.

**Set with custom properties per view, not five copies of the rules.** Each `.game-view`
states only its colours; the structure is written once. Adding a sixth game means adding
one block of variables. The values live in `CONTROL_THEMES` in js/logic.js and are
asserted in tests/contrast, like every other colour on the site.

**Scoped by control-bar id, not by `.game-view`.** A game view also contains the board,
the touch pads and Sequence's own pads - all of them `<button>` elements with their own
styling. A rule targeting `.game-view button` would have taken every one of them.

**Borders are held to 3:1, not 4.5:1.** A border is an edge, not something read, so the
text floor does not apply - but a control with no visible boundary has no visible shape.
3:1 is the WCAG threshold for a graphic, and the Sequence border failed the first pass at
2.54:1 before being lightened.

**Toggles are checked in their on state.** Flag mode and the sound switch are modes
rather than momentary presses, so "on" has to be legible - a control that lost its
contrast when switched on would be least readable exactly when the state matters most.
Both are asserted.

**The select caret is drawn in CSS, not left to the system.** A native arrow is painted
in the OS's own colour, which on these surfaces ranges from invisible to jarring. Two
linear-gradients make a caret in the control's own text colour, so it follows the theme
with no image file. Two consequences worth knowing: `appearance: none` is required for
it, `background-color` has to be set separately or the `background` shorthand wipes the
caret out, and the disabled rule has to clear `background-image` or the caret stays in
the old text colour on the drained surface.

**`<option>` colours are stated explicitly.** The dropdown list is drawn by the OS, and
an option inheriting a dark surface with dark system text is unreadable. Finger Paint's
colour picker is the exception - it sets per-option colours inline, for the reason
recorded in its own note.

## Hub thumbnails drift, and now there is a test for it

The tiles on the hub are decorative - nothing is read against them, so they are exempt
from the contrast rules. They are not exempt from being honest about what the game looks
like, and by 2026-09-09 two of them were not: the Falling Polyominos and Snake tiles were
written before either palette was rewritten for colour blindness and nobody had gone back
to them. The hub was advertising Falling Polyominos in a red, `#b33939`, that by then
existed nowhere else on the site, and Snake in the old olive. It was spotted by looking
at the cards beside the boards, which is the only way it ever would have been.

`tests/markup/thumbnails.test.js` now parses the `.thumb-*` rules out of style.css and
checks every colour against that game's palette in js/logic.js. Rearranging the cells
stays free; inventing a colour does not. The test was confirmed to fail by putting
`#b33939` back before it was trusted - a drift test that has never been seen to fail is
not yet a test.

**The toy is the loose end.** Finger Paint's grid is styled in the stylesheet rather than
from a palette module, being the one board whose cells never had colour rules to answer
to. Its two surface colours are named in the test file so its paints can still be checked
against TOY_COLORS, which is the half that matters.

**Sequence's tile is reshaped, not just recoloured.** Its board is 2x2 where every other
tile is 4x4, so the CSS restates the grid and drops the twelve spare cells from the
shared markup. The pads run to the edge, leaving the panel showing only as the gaps and
the frame - which is how the real board reads, where the dark is housing rather than
empty cells. If that `nth-child(n+5)` rule is ever lost, twelve stray cells appear rather
than anything failing loudly, so the test pins it.

## Boards ran off the right edge, and why centring was the symptom

Reported 2026-09-10, on mobile: once a board got big enough, it stopped being centred
and ran off the right of the screen. Four separate causes, all of which had shipped, and
one shared mechanism underneath.

**The mechanism.** `margin: auto` cannot centre a block that is wider than its
container - the auto margins compute to zero and the box sits flush against the left
edge, overflowing right. So "centring failed" was never a centring bug. It is what
overflowing looks like, and every fix below is about making the thing fit or giving its
overflow somewhere to go.

**1. Boards were sized against the viewport, not against the column they live in.** The
page column is 90% of the viewport below 720px and a flat 600px above it, but Snake,
Minesweeper, Tetris and the touch pads all divided up `100vw` minus a guessed allowance.
A board budgeting for the whole screen comes out wider than the column, and then cannot
centre in it. Minesweeper's 20x20 board did this in any window under about 900px, so it
was never only a phone problem - it was just easiest to see on one.

They now divide `--board-space`, which is `100cqw` of the `.game-view`. Container query
units measure the container, which is precisely the question being asked, and it tracks
the 720px breakpoint for free rather than restating it.

**The container is the .game-view, never the .wrapper, and that placement is load
bearing.** `container-type: inline-size` applies `contain: layout`, and a
layout-contained element becomes the containing block for its fixed-position
descendants. `#game-over` is `position: fixed` for a reason recorded elsewhere in this
file - a dialog that moves the page under a phone's thumb is the bug it was built to
fix - and it lives inside the wrapper. Containing the wrapper would have silently turned
it into a scrolling dialog. It is a sibling of the views, so containing the views leaves
it alone, and a view's inline size is the column's anyway.

**The vw fallback has to be its own declaration, before the @supports block.** Same trap
as the Minesweeper rounding: a browser with no container units still accepts `100cqw`
inside a custom property, because custom properties take almost any tokens, and only
fails where the value is *used* - which would leave `grid-template-columns` invalid and
collapse the board rather than falling back.

**2. Snake divided the bare width and added the gaps afterwards.** 34 columns means 33px
of gaps plus 8px of frame, added on top of a board that had already spent the whole
screen. Minesweeper had learned this exact lesson on its own 20x20 board; Snake had
not. Both subtract now, before dividing.

**3. `fit-content` boards pushed the page instead of scrolling.** `.butMania` carries
`overflow-x: auto`, but Snake and Tetris override its width with `fit-content` - and a
box that is only ever as wide as its own contents has no overflow to scroll. The
overflow escaped to the page. `max-width: 100%` caps them at the container, which is
what turns the escape back into a scroll inside the board, while `fit-content` still
keeps the frame tight when the board fits.

**4. Centring inside a scroll container hides half the overflow.** `justify-content:
center` overflows a scroll container equally in both directions, and `scrollLeft` stops
at zero, so the left half cannot be reached - the board looks shoved right with its
first columns simply gone. `safe center` falls back to start alignment exactly when it
overflows. The unprefixed value stays first as the fallback.

**5. The Sequence panel had no border-box.** This stylesheet sets `box-sizing` on two
individual rules rather than globally, and the panel mixed `width: min(92vw, 30rem)`
with 18px of padding and a 3px border - a real footprint of 92vw + 42px, about 12px past
the right edge of a 375px phone. It states `border-box` itself now and measures `100%`
of its container rather than the viewport.

**Minesweeper's floor came down from 12px to 10px.** The existing reasoning held - a
floor above what fits does not keep cells tappable, it only guarantees an overflow - but
once the board was measured against the column, 12px had itself become such a floor: a
320px phone needs 11.7px cells to fit the 20x20 board into its 288px column.

`tests/markup/layout.test.js` pins all of it. None of it can be seen without a browser,
but each mistake has a shape in the stylesheet, and that is what the test reads.

## Minesweeper ends in place, and reports the flags

Both changes asked for by the project owner on 2026-09-10, after being caught out twice
by the same thing.

**The end-of-game score counted the wrong thing.** It said how many squares had been
cleared. Clearing squares is the means, not the game: on a board with a big opening
cascade most of them are handed over by one lucky first tap, so the number flattered a
game that had deduced nothing. It reports correctly flagged mines now -
`correctFlagCount` in js/minesweeper.js, beside `misplacedFlagCount`.

Note what those two must never become: a live readout. A running count of correct flags
would hand the player the deduction they are there to make - the same reason
`flagsRemaining` is deliberately unable to tell a right flag from a wrong one, recorded
above. They are the finished game's account, and there is a test that says so.

**The dialog was covering the evidence, so Minesweeper no longer opens it.** Losing
means a deduction went wrong somewhere and the board holds the whole record of it, but
the end-of-game dialog sat on top of exactly that, and the only ways out started a new
game or left the page. Twice this cost the owner the chance to see what he had misread.

The game ends in place instead. The result goes into the status line above the board,
styled as a banner so it carries the weight the dialog would have, and nothing moves.
Everything the dialog offered is already on screen there in this game's own controls:
New Game, and the size to play next. There is nothing to dismiss and nothing to restore.

**How that was arrived at matters more than the answer, because the first two attempts
were both arrangements of the wrong thing.** A Review the board button was added to the
dialog; it was in the wrong place, so it was moved above the mode select; it still read
badly. The tell was there the whole time: a button whose only job is to dismiss the
thing in the way means the thing should not have been in the way. Four options were put
up before this one was picked - among them making the dialog dismissible by tapping
outside, and collapsing it to one primary action with quiet links - and the one chosen
removes the conflict rather than arranging it.

**The dialog is still right for the other four.** Snake, Falling Polyominos and Sequence
end with a board not worth studying, and on a phone their controls have scrolled away
under the pad, which is the problem the dialog was built for. It stays exactly as it
was; only Minesweeper opts out. The `onReview` hook that existed briefly was removed
with it - an unused hook is a guess about the next game, and the reasoning is better
written down here than left as code nobody calls.

**A game that ends in place has to be safe to leave sitting there.** Minesweeper already
was: every cell ignores a tap once the game is over, and the state is immutable. Worth
checking before letting another game end this way.

**A finished board closes its gaps.** The 2px between squares is a third of a 40x40 board's
width, and a Mine A Shape! picture is hard to read through that lattice - the project owner
asked for it on 2026-09-17 after play-testing Octopi. On `is-over` the gap variable goes to
zero and the cells lose their corner radius, so the revealed board reads as one image. Every
board does it, picture or rectangle, won or lost: the end of an ordinary game is a pattern
worth seeing too.

The cell-size budget (`--mine-fit`) still subtracts the gaps it no longer draws. That is
deliberate: cells keep their size when the gaps close, so nothing resizes under the player
and the board simply tightens. The zoom's drag reads the gap from the page rather than
assuming 2px, since a finished board can still be panned.

**Wrong flags are marked, because otherwise there is nothing to read.** A lost board used
to show every flag identically, so the player could see where the mines had been but not
which of their own marks had been wrong - which is the half worth learning from. A flag
that was not on a mine is now a cross in the detonated colours; a flag that was on one
stays a plain flag on unopened ground, since it was right and needs no comment. The mine
that went off and a mistaken flag share those colours deliberately, both being the board
saying where it went against the player: the glyph separates them, a disc against a
cross. Colour is never the difference.

The result line mentions the cross only when there is one on the board. A legend for a
marker that is not there is noise, and on a clean loss there are no misplaced flags to
explain.

**The banner takes the control theme's colours, not a win-green and a lose-red.** Those
are already contrast-checked, and the outcome is carried by the words - putting it on
colour would be putting it on the one channel this site never trusts.

**Nothing steals focus any more.** The status line carries `role="status"`, so the result
is announced when it changes without moving the player anywhere. The `tabindex="-1"` it
briefly needed is gone with the dialog: there is no hidden element left holding focus to
rescue it from.

(These four paragraphs belong to "Minesweeper ends in place". The zoom section below was
once inserted into the middle of it, which carried them further down the file.)

## Zooming the Minesweeper board

Built 2026-09-15, after the project owner's sister found the 20x20 cells too small to
tap. Three designs were weighed - a press-and-hold magnifier, a zoomed window with an
overview, and tap to zoom then tap to play - and what was built is the second, with one
rule taken from the third.

**The goals it was held to**, set by the project owner: tapping a cell is measurably
easier on a phone; there is more than one zoom level; a zoomed view never shows fewer
than 21 cells (5x5, or 25 less its corners if the window were round); and it has to
carry a bigger board, so a 40x40 preset came with it.

**The magnifier was turned down** because it makes a cell bigger to see, not to hit. The
finger still moves across a 14px grid - 6px on the 40x40 board - and a lens only shows
what is under it. It also needed a press-and-hold nobody would know about, which is the
same reason Flag mode is a toggle and not a long press.

**Levels count cells across, not magnification**: 15, 12 and 10. "2x" is a different
window on every board and every phone; "10 across" is the same window everywhere. A
level is only offered when it shows less than the board, so the 10x10 board has none,
and its zoom bar is hidden rather than left sitting there with both buttons disabled.

**They were 10, 7 and 5 for the first day.** Changed by the project owner after playing
with them: 5 across felt dwarfed by the overall map, and the Standard board, 10 across,
is already very easy to tap - so that became the closest level. What it gave up is the
original 44px pass mark: on a 375px phone 10 across is 30px a cell, where 5 across was
62px. The pass mark is now that the closest level is as easy to tap as the Standard
board, which is the judgement the owner made by playing.

Because 15 and 12 across are often still under 24px on a phone, **a tap that zooms goes
straight to the widest level whose cells will clear 24px** (`zoomForTap`, estimated from
the size the cells are now) rather than one step closer. Stepping would have made a tap
on the whole board take two more before one played. The buttons still step through
every level.

**The rule from the third design: a finger's tap on a cell under 24px zooms in on that
spot instead of playing it.** 24px is the WCAG 2.2 minimum target size. On a phone this
makes the 20x20 and 40x40 boards, seen whole, a map: the first tap picks the
neighbourhood, the next plays. Once zoomed in, every tap plays, whatever the cell size:
the project owner found a second zoom from a zoomed view jarring, so there a tap only
ever clears or flags, and a press that slides moves the view. A
mouse and a keyboard are never redirected - both are precise at any size - so on a
desktop the 20x20 board still plays straight from the whole view. Some phones raise a
context menu on a long press. On the whole board that is held to the same rule, so it
cannot flag blind; zoomed in it never flags at all - a long press there is the start of
moving the view.

**Except the opening tap, which plays at any size.** Asked for by the project owner the
same day, on first trying the 40x40 board. Mines are laid after the first square is
opened and never on or beside it, so that tap cannot be the wrong square - it only has to
land somewhere on the board, and zooming in first asked for precision it does not need.
`isOpeningMove` in `js/minesweeper.js` names the moment, and a test opens the huge board
at its corners and edges to keep it true. Flag mode keeps the zoom rule, because a flag
belongs on one particular square, and so does the long press. Until that first tap the
hint does not offer "Tap to zoom in"; the status line's "Tap any square to begin" is
already right.

**The pass mark is predicted, and asserted.** `predictCellSize` in `js/boardzoom.js`
mirrors the stylesheet's sizing, and `tests/markup/layout.test.js` fails if the two
drift. `tests/boardzoom` then checks, on 320, 375 and 412px portrait phones: the closest
level is at least as large as the Standard board's cells; a tap on the whole board never
plays a cell under 24px; one tap on the whole board reaches a level that plays; the whole board still fits
the column. For scale, on a 375px phone the 20x20 board is 14px a cell seen whole, 24px
at 12 across and 30px at 10. Whether it *feels* easier is still a play test; the numbers
are the part a test can hold.

Not covered: a phone on its side. The board budgets 52vh of height, so in landscape even
10 across can come out under 24px - and a zoomed tap plays anyway.

**Only the window's cells exist.** A pan tells the buttons which squares they now stand
for rather than rebuilding them, for the reason the board was never rebuilt per move:
replacing the element under a finger cancels the gesture. They are rebuilt only when a
zoom changes how many there are.

**A drag moves whole cells**, never part of one, so the window is always exactly its
level's size. `touch-action: none` is set only while zoomed - the whole board is never
dragged, and there the page has to scroll as usual. Pointer capture is taken only once a
press has moved 8px: taking it on the way down retargets the click to the board, and no
tap would ever land on a cell.

**The overview** is a canvas of the board in flat colours - `MINE_MINIMAP` in
`js/logic.js`, asserted in `tests/contrast` - with the window outlined in two rings,
lantern and canopy, because lantern alone nearly vanishes over cleared ground (1.2:1).
It shows only what the board already shows, so it stays inside "the game must not do
the player's thinking". It keeps its space while hidden, so zooming in does not push the
board down.

**40x40 has 288 mines, 18%**, continuing the climb: 12%, 15%, 18%, short of the classic
expert board's 20.6%. Seen whole on a 320px phone it needs 4.85px a cell, so the cell
floor came down from 10px to 4px. The earlier reasoning still holds - a floor above what
fits only guarantees an overflow - and no finger is asked to hit a cell that small now.

**Fixed with it: the whole-pixel rounding had stopped applying.** The `@supports` block
from "Whole-pixel cell sizes" had been pasted into the middle of the
`.mine-cell.is-revealed` rule. Under CSS nesting a browser reads that as a rule for
`.mine-cell.is-revealed #mineDisplay`, which matches nothing, so cells had quietly gone
back to fractional widths. It is at the top level again, and a layout test fails if it
is ever nested inside a rule.

## Forgiving forced guesses

Built 2026-09-15. The project owner's point: the bigger the board, the bigger the
disappointment of losing to a guess nothing could have avoided - and on 40x40 that is the
norm rather than bad luck.

**The rule.** A tap on a mine loses if any square could have been proven safe from the
revealed numbers and the mine count. If none could, the guess was forced: the mines move to
the nearest layout that fits every number on screen with that square safe, and the tap
opens as normal. A square that was itself provably a mine has no such layout and still
loses. Nothing on screen says it happened - that would be describing the board.

**It expects every deduction, and only deductions.** `js/minesolver.js` is exact: a square
counts as proven only if it is the same in every layout that fits, which covers every
chain of reasoning a player could use, counting the mines left included. Flags are ignored
- they are claims, not facts. What it does not hold the player to is probability: choosing
the 10% square over the 50% one when nothing is provable is not required. On a big board
the best odds depend on arithmetic nobody does in their head, and losing for that would be
the board's fault again. Decided with the project owner.

**Why not the alternatives.** A hint button breaks "the game must not do the player's
thinking". Dealing only boards that never need a guess works, but is heavy at 40x40 and
changes what boards feel like.

**Measured before building** (Node on a desktop - a phone is slower by a factor nobody has
measured). Positions came from a simulated player that uses only single-number rules,
saved wherever it got stuck: where a person would guess and the rule would run.

| slowest check | 20x20 (337 positions) | 40x40 (1,556 positions) |
|---|---|---|
| as built | 8ms | 57ms, a timer blip - the full analysis took 21ms |

A naive first prototype took 8 seconds, and over 20, on the worst positions of an earlier
batch; grouping squares into boxes and sweeping instead of searching brought both to about
7ms. A stress test of scattered openings, which nobody plays, still reaches seconds - that
is what the time limit is for. Stopping at the first safe square instead of analysing the
whole board saved only about 1.2x: every stretch of frontier has to be swept forwards
either way, because the mine counts it can hold feed the total.

With perfect logic a 20x20 game has 0.3 forced guesses on average (80 of 100 games none)
and a 40x40 game 2.1 (31 of 100 none). Where the single-rule player got stuck, though, a
provable move existed 95% of the time: the rule rarely rescues a player who stopped
reasoning early.

**The time limit is 250ms**: up to 200 for the check, and whatever is left - never under
50 - for moving the mines. If the check runs out, the game still tries to forgive, siding
with the player; decided with the project owner. The accepted cost is that a timed-out
check forgives even where a safe square existed. If moving the mines runs out too, the tap
loses. A background worker was considered and left out until play-testing on a phone shows
a pause.

**Nearest layout, not a fresh one.** Every other stretch of frontier keeps its mine count if
the total allows; the tapped square's own stretch gives way, and the squares touching no
number change by as few mines as the total needs. Inside the re-solved stretch each group
takes the count nearest what it holds now that can still be completed, and existing mines
are kept first. Greedy rather than a guaranteed minimum, which nobody could tell apart -
the point is that flags placed by lucky guesses mostly stay right. A mine the numbers prove
never moves, since no layout that fits could move it.

**Chording is never forgiven.** `chord` opens squares through `reveal` with
`forgive: false`: a chord only reaches a mine through a wrong flag, the player's mistake.

**Nor is anything on a Mine A Shape! board.** Its mines are the picture, and moving them
would break it, so a forced guess there loses. Every picture is required to be solvable
without guessing instead - see "Mine A Shape!".

**Pure, with an injected clock.** The module reads `performance.now()` unless given a `now`,
which is how the tests drive the time limit without waiting for it.

**Size.** 17.1KB, 5.9KB compressed when built - about 4% of the site. The project owner wants
the site kept small, so tests/minesolver holds it under 20KB and 7KB compressed. Raising
those should be a decision, not a side effect.

## Mine A Shape!

Built 2026-09-15, the project owner's idea: a Mine Sweeper board whose mines draw a
picture. Flag every mine and the flags draw it; lose and the revealed mines show it.

**The decisions, all the owner's:**

- **"Shape" is a choice in the board-size menu**, and choosing it renames New Game to
  "Mine A Shape!". No new control, because the control row already wraps on a phone.
- **Pictures are painted in Finger Paint** at the board's size, and shared. The whole
  picture is the board: black squares are mines, white squares are safe. They go into
  `js/mineshapes.js` as rows of `#` (mine) and `.` (safe); only the rows ship.
- **The picture places the mines, so the game opens itself**, rather than the first tap
  placing them: on a random square with no mine on or around it, showing **at least nine
  squares and at most a fifth of the board** (`OPENING_MINIMUM`, `OPENING_SHARE`). The upper
  bound came later, on 2026-09-17, when the bear turned out to have a region covering 166 of
  its 400 squares - opening it handed over 42% of the board at once, which is not the style
  of play this mode is for. It cost no picture: the heart's opening shows 12%, Mine Nonsense
  V1's largest 15%, and the bear kept 24 of its 136 openings, all in small pockets inside the
  face and around the ears. It does restrict future ones, though: a sparse picture tends to
  have one big background region, and if that is its only solvable opening the picture now
  fails and has to be reworked.
- **Every picture has to be solvable without guessing from where it opens.** A forced guess
  on a picture board loses - its mines cannot move without breaking the picture, so the
  forgiveness rule is off there - and a picture that cannot be solved is sent back to be
  reworked rather than shipped. That is why the rule is strict instead of forgiving.
- **The picture's name is the reward for finishing it**: "It was a heart!" on a win only.
  A lost board reads "Better luck next time!" instead - the mines are on show either way, so
  what is withheld is the naming, not the picture. Never named during play. The owner's call
  on 2026-09-17, after play-testing Octopi.
- **No flipping or mirroring.** Tens of pictures are planned, so variety comes from them. A
  picture played before is known, and that is accepted.

**Solvability is checked, not hoped for.** `solvesWithoutGuessing` plays a position to the
end by opening only squares `js/minesolver.js` proves safe; mines need no move of their
own, since the count settles them once every safe square is open. `solvableStarts` lists
every opening from which that succeeds.

**Openings are stored, not worked out per game.** Solving the openings as a game was dealt
took about 60ms for the 20x20 Mine Nonsense V1, and grows with size, so the project owner
asked for them to be stored. `tools/mine-openings.mjs` (`npm run openings`) works out every
picture's solvable openings and rewrites `js/mineopenings.js` whole - never patching it -
with a fingerprint of each picture's rows. `createShapeGame` picks one at random: a lookup.

The tests guard the stored data rather than recompute it, the owner's call so they stay fast
as pictures are added. A fingerprint that no longer matches its picture fails, with a
reminder to re-run the tool; every stored opening is checked to be a quiet square opening
nine or more; and three per picture, chosen from a fixed seed, are solved in full. The tool
has already solved every opening when it wrote the file, and exits with an error for a
picture that has none.

**Built wrong first.** The first version read the heart as the board's outline - the painted
squares were the board, the rest were holes - with random mines on it, and it shipped
(commit 512bc56). The owner had meant the mines. Everything that version needed was taken
out again: holes in `inBounds` and in the solver, invisible grid spaces, and a frame
darkened so the outline read against it. The lesson: ask what each part of a drawing stands
for, in the owner's words, before offering readings of it.

**Fixed along the way: panning a lost board carried its markers.** The zoom reuses buttons
for whichever squares the window shows, and `paintMineCell` set the mine, detonated and
wrong-flag classes but never cleared them. After a loss, panning a zoomed board moved those
marks onto squares that never had them. It clears them first now.

**Difficulty is measured, not guessed.** The project owner's read of the two pictures - the
heart hard but straightforward, Mine Nonsense V1 asking for more invention - matches what
`tools/mine-difficulty.mjs` counts, so it is stored beside the openings and printed by the
tool. It replays a solve and, wherever the simple rules stall, records the weakest technique
that gets moving again: **pair** (one number's squares inside another's), **count** (groups
that cannot overlap using up every mine left), or **deeper** (the solver proves what none of
those explain). The heart needs 2 pair and 3 deeper; Mine Nonsense V1 needs 10, 1 and 3. The
counts barely move between openings - a profile is a property of the picture - so five
openings are sampled, with `--profile-all` when certainty is wanted.

**The mix leans comfortable.** The project owner's call on 2026-09-17, on adding the bear:
the Shape list should be weighted toward pictures that are pleasant to play, with demanding
ones like Mine Nonsense V1 the exception rather than the rule. The bear is 0/0/0 - the simple
rules carry it start to finish - and was added as it stands for exactly that reason. Density
is the main lever: 18% plays gently, while 21-24% starts forcing pair work and counting. A new
picture that profiles high is worth keeping, but not at the cost of the balance.

**The shape has to arrive in pieces, and two fifths is the line.** The project owner's call on
2026-09-18, and the reason cascades are managed at all: the picture is drawn by what stays
hidden, so a cascade clearing most of the safe squares silhouettes the whole shape in a single
click. **This is not what the opening cap does.** The cap governs only the square the game
starts you on, and says nothing about move twelve, when a click on a zero square out in the
background floods its entire region. The measure is the biggest cascade anywhere on the board:
`cascadeProfile` in `tools/mine-difficulty.mjs` collects every distinct region, the tool prints
and stores it, and `tests/mineshapes` fails any picture whose biggest passes 40% of its safe
squares.

One picture predates the standard and is listed in `CASCADE_EXEMPT` in that test, with the
share it sits at - the bear at 50%. The ghost was listed beside it at 73% until the owner
reworked it the same evening, and that is the list clearing itself as designed: the test fails
if an exempted picture no longer needs its exemption, so the rework ended by deleting its
line. Nothing new goes in it.

**It pulls against comfortable play, which is the thing to watch.** Density is what cuts a
board into small regions, so the sparse, gentle pictures are exactly the ones that flood.
Mine Nonsense V1 and Octopi are the best-segmented boards here, biggest cascades of 60 and 77
across seven regions each, precisely because they are busy. The horse is the compromise - five
regions, biggest 97, 29%. The ghost is the worked example: sparse at 13.5% and flooding at 73%
until four mines at the ring's narrow points took it to 22%, at the price of six pair steps.

**None of it reaches the player**, the owner's call: a board that announced its difficulty
would be telling the player something about it before they started, which is the line the
game keeps. The profile is for choosing pictures and for catching a picture whose character
changed after an edit. The tool lives in tools/ so it is never shipped or precached.

**Adding a picture.** Paint it in Finger Paint at the board's size, black for mines, and
share it. It is read square for square and shown back as a grid before it goes into
`SHAPES`. Then `npm run openings`, which also says if the picture cannot be solved from any
opening; commit `js/mineshapes.js` and `js/mineopenings.js` together. tests/mineshapes checks
the rest: rows of `#` and `.` of equal length, no bigger than 40x40, stored openings that
match the rows, and twenty games that each lay exactly the picture.

A picture that fails can often be rescued with a few changes. Mine Nonsense V1 was: the
search for single-square changes, and then for moved glyphs, lives in the session scratchpad
rather than the repo, but the method is simple to redo - flip one square at a time, keep
the ones that still show every number wanted, and rank them by how many safe squares logic
still cannot prove.

## Sequence: two corrections from play

Both reported by the project owner on 2026-09-10, after playing it.

**The end-of-game count was reading the round it died on.** `round` goes up the moment
the machine adds a pad, before the player has repeated anything, so a game lost on the
fourth run had `round === 4` while only three had been seen through - and the dialog
credited the player with the round that beat them. `completedRounds` in js/sequence.js
is the honest count: it agrees with `round` only in the READY state, the gap between
rounds where the run has been repeated in full and the next has not started. Every other
state is mid-round, and mid-round means the current one is not earned.

The session Best was reading the same field and happened to be right, because it is only
ever read on round completion - which is exactly that state. It goes through
`completedRounds` now anyway, so both numbers come from one place rather than one being
correct by luck.

**The live readout still shows the round in progress**, so mid-game it can read
`Round: 4 · Best: 3`. That is deliberate - it says which run you are on - but it does
mean Best trails Round by one during play. If that ever reads as a bug rather than as a
label, the readout is the thing to change, not `completedRounds`.

**A pad press now starts the first round.** There are two ways in as a result, the Start
button and the panel itself, which is what was wanted: on a machine covered in buttons,
pressing one is the obvious thing to try, and being ignored teaches the player the panel
is dead when it is only waiting.

Only from an unstarted game - `isUnstarted`, which is READY with no rounds behind it. A
press between rounds is the same READY status and must not start anything, and a press
after a loss is behind the dialog anyway.

**The order of the two lines that do it is load bearing.** The pressed pad is fired
first and the run is scheduled second. Firing the pad sounds it, which builds the audio
context *inside the press* - `startSequenceRun` asks for the context as well, but it
runs from a timer, outside the gesture, and Safari will not start a context from there.
Reordering them would leave the game silent on iOS while working fine on the desktop it
was tested on.

## Tic-Tac-Toe: an opponent you have to work out

Built 2026-09-10 at the project owner's request. Single player. Each game originally drew
its opponent a third of the time each: **optimal**, **deliberately bad**, or **random**.
**Replaced 2026-09-11 by Perfect, Good and Bad** - see "Opponents: Perfect, Good and Bad"
below. The paragraphs here about the old opponents are kept for the reasoning that still
applies. Rules and opponents in `js/tictactoe.js`; the clock and the board in
`entertainment.js`.

**The opponent is never revealed during play** - not in a game, not at its end. After five
finished games it can be, in aggregate: see "View Results" below. The owner's call,
chosen over revealing it at the end: working out who you are up against is part of the
game. That makes a rule for everything around it: **nothing may vary with the
opponent.** The obvious leaks are closed off deliberately:

- **The reply delay is fixed** (`TICTACTOE_REPLY_MS`). A delay that tracked how long the
  search took would be a tell. Minimax is memoised, so it is instant anyway, but the pause
  is not allowed to depend on that.
- **Messages are identical** for all three. "The opponent is thinking" is said by the
  random player too.
- **The optimal player's opening says nothing.** It picks at random among all equally
  good moves, and from an empty board every move draws with best play - so all nine are
  equal and its first move is uniform, exactly like the random player's. A perfect player
  that always took the centre would give itself away on move one. Tested.

**Optimal** is full minimax, scored so a sooner win is worth more and a later loss costs
less - otherwise it dawdles through won positions, which looks like a mistake to a person
watching. Tested exhaustively: every player line against every optimal choice, from both
sides, and it never loses.

**Deliberately bad** plays at random, except it never takes a win that is sitting there
and never blocks yours. When every open square is one of those it has no choice and
plays one, so a player who refuses to finish a line can still lose to it. The owner chose
this over "tries to lose" (reverse minimax), knowing it is the harder of the two to tell
apart from random - which, with the opponent hidden, is part of the puzzle rather than a
problem.

**Who goes first alternates.** X always moves first; the player swaps between X and O -
but only once the game before had a move in it. Leaving the view or pressing New Game on
an untouched board is not a game played, so it does not use up a turn at going first.

**The tally** (won / drawn / lost) is session-only and counts finished games only. An
abandoned game counts for nothing, which means a losing position can be dodged with New
Game. Accepted: nobody is being ranked.

**It ends in place, like Minesweeper**, with the result as a banner in the status line and
the winning line struck through - a graphite line over the marks, so the win is a shape
and not only a colour. The dialog would cover the one thing worth looking at.

**The reply is scheduled from `showView`, not from `stopAllGames`.** `stopAllGames` runs
before the new view is unhidden, so when the player is O, a fresh game's opening move
scheduled from there would land on a hidden board, or fire behind another game. The
timer also checks the view is visible when it fires.

The hub tile is reshaped to 3x3 the way Sequence's is to 2x2, and pinned by the same kind
of test.

## Terni Lapilli: the Roman variant

Added 2026-09-11 as a mode of the Tic-Tac-Toe view (Classic / Terni Lapilli). Each side
places three pieces, then moves one a step along the board's eight lines - three rows,
three columns, the two long diagonals. Three in a row wins, in either phase. Rules in
`js/ternilapilli.js`, which borrows Classic's lines, marks and opponent choice.

**The rules were chosen from a solve, not from tradition.** Before anything was designed,
all 5,390 reachable positions were solved under each candidate rule set:

| movement | with best play |
|---|---|
| one step along a line | first player wins - **only** by opening in the centre. An edge opening loses, a corner draws |
| one step, centre banned on move one | draw |
| to any empty point | draw, from every opening |

The owner picked stepping along a line with **no centre on the first move**, for two
reasons that both come out of that table. It makes the game a draw with best play, rather
than a win for whoever goes first. And it stops the optimal opponent giving itself away:
with the centre allowed it would open there every time it went first, which the random
opponent does one game in nine. With the ban its opening is always a corner, which random
does half the time - a much weaker tell, and one no rule removes.

**Pass the phone allows the centre** (2026-09-11). Neither reason holds up for two people
on one phone; see "Pass the phone" below.

**Nobody is ever left without a move** unless the game is already over: a player's three
pieces can only all be hemmed in by the three opposing pieces, and those form a line. So
there is no rule for a blocked player, and a test pins that one cannot arise.

**Games can go round forever**, so the same position with the same side to move, for the
third time, is a draw. The game carries the counts (`seen`).

**Optimal is a retrograde solve, not minimax.** Positions repeat, so a recursive search
never bottoms out. The whole position graph is solved backwards from the won positions
once, on first use - instant at this size. Working breadth first gives each win its
shortest distance and each loss its longest, and the optimal player takes the quickest
win and the slowest loss. That is also what makes the repetition rule safe: along a
winning line the distance strictly falls, so no position on it recurs, and the losing
side cannot shelter in a threefold draw. Tested as a property over every won position,
and the never-loses test runs over positions rather than games, since a tree of games
here has no end.

**Bad** means what it means in Classic: never a move that wins, never one that takes away
a win the player had lined up.

**Input is tap to pick up, tap to put down.** The piece in hand gets a ring. The points it
can reach get a large dark dot in place of an empty point's small graphite one, so where it
can go is carried by size as well as colour. Tap the piece again to put it back, or
another of your pieces to swap. A piece with nowhere to go cannot be picked up, since it
would only offer a choice that is not there. No dragging - see the Solitaire note.

**In this mode the board is drawn as the Roman one** - points joined by lines, diagonals
included - because the lines are the movement rules and a grid of squares hides the
diagonals. It is the same element with the same strike-through: the points sit at the
centres of the thirds, which is where the strike's coordinates already point.

**Each mode keeps its own tally**; the alternation of who goes first is shared.

## Opponents do their thinking up front

Raised 2026-09-11 as a memory question, and memory turned out not to be the problem.
Measured in Node, which is close enough to a browser engine for this:

| | kept for the session | built in |
|---|---|---|
| Classic's minimax memo (both sides) | ~930 KB | ~50 ms |
| Terni Lapilli's solve | ~650 KB | ~57 ms |

Neither is noticeable next to what a tab costs anyway, and each is only built if that game
is opened. Terni Lapilli's was 2.2 MB before the solve was changed to keep only each
position's result and distance, dropping the move lists it was worked out from.

**The problem was when it was paid.** Only the optimal opponent ever asks for the search,
so it used to happen during that opponent's first reply, and that reply arrived later than
any other by exactly the build time. That is on top of the fixed pause, not inside it.
That breaks the rule that nothing may vary with the opponent. Here it costs about 60ms;
on a slow phone it could be hundreds. Once per session, but a tell.

Both rules modules now have `prepare()`, and the view calls it when it opens and on New
Game or a mode change: for every game, whoever the opponent is, and never inside a
reply. Afterwards the optimal opponent answers in a quarter of a millisecond, against a
few hundredths for the random one, which vanishes inside a 450ms pause. A test pins that
both modules have every function the view calls, `prepare` included.

**Anything added to an opponent later that takes real time has to be paid the same way:**
up front, for all three.

## View Results: the opponents, in aggregate, after five games

Added 2026-09-11 at the owner's request. The opponent stays hidden in play. Once five
games of a mode are finished, a View Results button appears. Its dialog shows, per opponent,
games played, won, drawn and **winnable**, and opening it clears that mode's record and
score.

**Drawn is there because of the perfect opponent**, and was the owner's catch. It cannot be
beaten, so a draw is the best result available against it. Without the column, a player
holding it every game would see a row of zeros, when in fact every one of those games
went as well as it could.

**Winnable, not "won with perfect play".** The literal version cannot be computed: the
opponent's replies depended on the player's moves, so there is no knowing how it would
have answered different ones. Winnable means that on one of the player's turns, the
position was a forced win: the opponent handed one over. It costs one lookup per turn in
the memo or solve that `prepare()` has already built. It is carried on the game as
`winnable` and stays set once set, since the column counts chances, not conversions.
Every won game is winnable, so it reads as "won 1 of 2 winnable". Against the perfect
opponent it is always 0, which is tested for both modes.

**Five games, counted per mode**, matching the separate scores. The table groups games by
opponent rather than listing them in order. After exactly five, one opponent often has a
single game, so a player can usually match a game to its opponent. Accepted: the grouping
is there for readability, not secrecy.

**Clears on opening, not on closing**, so leaving the page mid-view cannot leave an
already-seen record running on. The panel keeps showing that snapshot until Done or the
next game.

**The rule during play is unchanged.** Nothing a player sees mid-game varies with the
opponent. The per-turn winnable lookup runs for every opponent alike, and inside the
fixed pause.

## Opponents: Perfect, Good and Bad

Changed 2026-09-11 after play-testing, when the owner judged the optimal / bad / random
set poorly built for fun. The spec, as given: **Perfect, Good and Bad** are drawn **20,
40 and 40** games in a hundred, and play the best move **100, 70 and 30** percent of the
time. The rest of the time they play a deliberately suboptimal move.

**What "suboptimal" means.** Every move has a result with best play from there: win, draw
or loss. A mistake is a move with a *worse result* than the best available, such as a
draw where a win was there or a loss where a draw was. A slower win is not a mistake,
since nobody watching would call it one. When a mistake is rolled, it is **any worse move
at random**. The owner chose that over "the smallest mistake" and "the worst move", so
sometimes it is a slip and sometimes a blunder that hands the game over.

**No mistake is rolled where none exists.** If every move leads to the same result, such
as the empty Classic board, a forced move or a lost position, a best move is played and
no roll is spent. So 70 and 30 are rates over the moves where a mistake was possible, and
the tests check them as rates. `pickWithAccuracy` in `js/tictactoe.js` is the one
implementation, and both modes use it.

**Where the first mistake shows up.** Classic's empty board has none, since every opening
draws. Against a centre opening, a corner holds and an edge loses. In Terni Lapilli the
empty board already has one: the edges lose. That weakens further the one opening tell
the centre ban left - Good and Bad open in a corner most or some of the time, just as
Perfect always does.

**`prepare()` stays, for a different reason.** It was added so the perfect opponent's
first reply would not arrive late. Every opponent now reads the search, so that tell is
gone, but a first reply that stalls while the search runs would still be a visible hitch
on a slow phone.

**Winnable still means what it did.** Perfect never hands over a forced win - tested in
both modes - and Good and Bad do. Results are keyed `perfect` / `good` / `bad`, shown as
Perfect, Good and Bad.

## Results are a dialog

Moved 2026-09-11 under the readouts rule below: a table is more than the status line is
for. A native `<dialog>` opened with `showModal()`, styled as a sibling of the end-of-game
panel - the same `UI_COLORS.dialog*` colours and the same scrim.

**Native, not another hand-built overlay**, for three reasons. Esc closes it and focus stays
inside while it is open, which the custom `#game-over` has to do without. Opening it moves
nothing on the page, so none of the phone scrolling problems that ruled out `alert()` come
back. And it sits in the browser's top layer, which matters here: each `.game-view` is a
size container, and a `position: fixed` overlay inside one would be confined to the view.
The top layer is not confined by anything, so the dialog can live beside its board in the
markup.

**A backdrop tap closes it.** The content fills an inner `.tictactoe-results-panel`, so a
click whose target is the `<dialog>` element itself can only have landed on the backdrop.
`::backdrop` inherits from nothing, which is why the scrim colour is written out rather
than taken from a variable.

Clearing on open is unchanged.

## Pass the phone

Built 2026-09-11 as the first multiplayer on the site: Classic and Terni Lapilli for two
people on one device, reached from Multiplayer on the dashboard (`#tictactoe-pass`).

**Player 1 and Player 2, not X and O.** X always moves first and the players take turns
being X, so who starts alternates - the owner's choice. The score follows the players
(Player 1 / Player 2 / Draws) because the marks change hands every game; a score by mark
would stop meaning anything the moment they swap. `playerMark` holds Player 1's mark,
which is what lets the single-player alternation run unchanged - including advancing
only after a game that had a move in it.

**The same view, switched by the route.** `createGame({ players: 2 })` has no opponent:
every turn is a player's, `opponentMove` does nothing, and `outcome` reports the `winner`
by mark. View Results is hidden and the winnable check is skipped, so Terni Lapilli never
builds its solve in this mode and `prepare()` is not called. Scores are kept apart from
single player, per game mode.

**Terni Lapilli allows the centre on the first move here** - the owner's call, 2026-09-11,
after asking whether the ban should carry over. Of its two reasons, one does not apply and
the other is weak for two people on one phone:

- **There is no opponent whose opening could give it away.**
- **The first player's advantage is hard to play, and evens out.** Measured with the
  centre allowed: after X takes it and O defends as well as it can, X wins in 8 more
  plies, but has to find the only winning move, or one of two, on every one of its turns
  - 2 of 7, then 1 of 5, 2 of 5, 1 of 5. And the players swap who is X every game.

The cost is two opening rules under one name, which the status line covers on the first
move ("Place a piece anywhere" here, "any point but the centre" against the computer).
`createGame` sets `centreBan` from `players`. The solve is built with the ban and is never
used in pass the phone, so it does not change.

**Seating is ignored for now.** Two people facing each other across a phone on a table see
the board one way up. The owner chose to leave it until play-testing says otherwise; a
button that flips the board is the fallback.

## Pets

Built 2026-09-12 as the site's second toy: a pixel-art pet in a small room. The first
animal is a yellow Labrador retriever, and the animal select is there for the ones to
come, which is why the toy is called Pets. Rules and sprites are in `js/pets.js`, the
clock and input in `entertainment.js`, and the colours in `PETS_COLORS`.

**The owner's brief:**

- Minimal detail with the pixels clearly visible, but still recognisably a Labrador.
- Petting - touch and stroke on a phone, click and stroke on a desktop - makes the dog rub
  into the hand, then give a gentle, appreciative bark.
- Food and water are given by dragging an icon to the matching bowl.

**Sprites are data.** They are rows of palette keys in `js/pets.js`, drawn as SVG rects
with `shape-rendering="crispEdges"`. Horizontal runs are merged, so a frame is tens of
rects rather than hundreds. The room is 100 × 50 pixels. It began at 52 × 26, then
grew to 60 × 30 when the owner asked for a little more room, with its on-screen limit
raised from 30rem to 34rem. On 2026-09-12 it grew to 100 × 50 to give the dog room to
wander. That time the on-screen size stayed at 34rem, so the dog shrank on screen while
keeping every pixel of its drawing - the owner's call, from 80 × 40, 90 × 45 and 100 × 50.
On a phone a room pixel is now about three screen pixels across, where the pixel look starts
to soften. That was offered as the cost, and chosen. The dog is two layers, head and body, so a pose
moves the head without redrawing the dog - raised toward the hand while petted, lowered
into the bowl while eating.

**The art was looked at before it was built on.** The drafts were rendered to PNG during
the build, and that caught four things no test could:

- a two-pixel nose that read as a beak;
- a collar that read as a square badge;
- an eating pose whose neck stuck up out of the back once the head went down;
- a petting pose that lifted the whole dog, which read as jumping.

Eating now has its own body with the neck sloping down, petting moves only the head, and
the bowls are drawn in front of the dog so a lowered head looks like it is in the bowl.

**The dog fidgets** (2026-09-12). Left alone, it waits a random whole number of seconds,
gets up, walks a random 8 to 24 pixels left or right, sits, and starts a new wait. The
owner chose the distance and the facing from offered options, and the floor - first 10
seconds, then 5.
`FIDGET` in `js/pets.js` holds the numbers, and `fidgetDelayMs` and `fidgetTarget` are
pure and tested.

**The wait is weighted toward short.** The first version drew a flat 10 to 90 seconds, a
ceiling the owner had guessed at; in use it was far too long to watch for. Then it came
from three bands on a 10-second floor: 70% 10-19 seconds, 15% 20-34, 15% 35-45. Later the
same day the owner dropped the floor to 5 seconds and set four bands:

| wait | share |
|---|---|
| 5-9 seconds | 50% |
| 10-24 seconds | 25% |
| 25-34 seconds | 15% |
| 35-45 seconds | 10% |

The bands are whole seconds and meet without overlapping, so each second belongs to
exactly one. The brief's bands share their ends ("5-10", "10-25", "25-35", "35-45"), and
each shared second went to the upper band, as it did the first time. One draw picks the
band by its share, a second picks a second within it, and within a band every second is
equally likely. Tested at the band edges, and as rates: over 20,000 seeded waits each band
lands within two points of its share, and nothing exceeds 45 seconds.

- **Bounds.** A move stays clear of the bowls on the left and keeps the whole dog, tail
  included, inside the right wall. A move that would leave the bounds goes the other way;
  if a full move fits neither way, the dog goes as far as it can toward the side with
  more room. It always ends somewhere new.
- **Facing.** The sprites face left, so walking right is the same drawing mirrored within
  its own box. The dog faces the way it walks and turns back to face left when it sits,
  so petting, the lean and eating all work exactly as drawn.
- **Busy.** A fidget that falls due while the dog is being petted, mid-drag, walking or
  eating is skipped, and a fresh wait begins. While it is moving, a tap on it says it is
  finding a new spot.
- **Home moves with it.** After eating, the dog returns to where it last settled, not to
  where the room first put it.
- **Only while visible.** `showRoute` starts the timer when the Pets view opens, and
  `stopAllGames` clears it along with everything else.

This changes one earlier line: the dog now also gets up to fidget, not only for food or
water.

**The dog rests sitting, and gets up only for food or water** - the owner's call,
2026-09-12, "at this stage". Petting and barking happen sitting down; a filled bowl brings
it to its feet to walk over, and once home it sits again. The state is a `posture` (sit,
stand or down) plus a separate `leaning` flag for a head raised into a stroking hand, so a
lean works in any posture. The sitting body shares the standing body's neck, which is what
lets one head position serve both; its wag lifts the tip of the tail off the floor.

**Petting.** A stroke is travel, not a tap: 24px of movement over the dog while pressed.
The dog stops rubbing once the hand has been still for 450ms. It barks once per stroke:
when the hand lifts after at least 600ms of rubbing, or while still stroking at 2.2s. It
never barks within 2.5s of the last bark, so it cannot be made to yap, and a tap never
barks. All of that is pure and tested (`moveStroke`, `isRubbing`, `barkDue`). While
walking, eating or drinking the dog ignores petting, and the status line says why.

**The dog walks on moving legs, and barks with its mouth** (2026-09-12). Both asked for by
the owner, to close the gap between what the player sees and what they are asked to
believe: that the dog is real.

- **The walk cycle.** Before this the dog slid along on still legs. Walking now cycles
  four frames - a stride, the legs passing, the opposite stride, passing again -
  advancing one frame per two pixels walked, so the legs keep pace with the ground at the
  unchanged speed. The passing frames are the standing body. A stride replaces only the
  legs and feet (rows 13 to 17). Standing, each pair of legs is one post, near leg in fur
  and far leg in shade; a stride splits them, the near legs reaching one way and the far
  legs the other. The head dips a pixel on each stride, the bob of a real gait. Walking
  right mirrors the same frames. At this size the two strides differ mainly in which leg
  is shaded, so they read as a rhythm more than as two distinct poses - worth judging in
  motion before redrawing. Reduced motion has no walk, so it has no leg frames either.
- **The mouth opens once per yip.** It used to open once, for 280ms, across the whole
  double bark. `barkMouthTimes` works out each yip's open and close times from `BARK` -
  the same settings the sound is built from - so the mouth stays in time if the bark
  changes. Between yips the face returns to what it was, happy if still being stroked. A
  `barking` flag covers the whole bark, gaps included, so a stroke ending between yips
  cannot settle the dog halfway through.

**The dog says thank you after a meal** (2026-09-12). When the last bowl is empty, it
stands, waits half a second, double-barks - mouth opening per yip, tail going - waits a
second, then walks home. The pauses were the owner's follow-up: straight after eating and
straight into the walk, the bark wasn't defined enough to read as a thank-you. They began
at a second either side; in use the lead-in felt long, and came down to half a second.
The owner picked "once, at the last bowl" over barking once it was home and sitting, or
after every bowl. So it is one bark per meal whether it ate, drank or both. The dog is
`thanking` meanwhile, and busy like when eating: a stroke gets "The dog is saying thank
you." A bowl filled during the bark is visited before it goes home, and thanked for too.
The bark counts toward the petting cooldown, as every bark does.

**The room is lived in** (2026-09-12). The owner asked for a clear back wall, a window
onto a yard and a plant in a corner; from offered options they chose the back-right corner
for the plant, sky, grass and a fence for the yard, and "clearly reads as a wall" for the
wall. What changed:

- **The wall meets the floor at a skirting board** - an edge line, three rows of painted
  board, an edge line - replacing a one-pixel strip. The floor has a shaded top row and
  two floorboard seams, which give it depth.
- **The window** is a sprite (`WINDOW` in `js/pets.js`), framed in the skirting's paint
  with a sill, above the dog: its sill is lower than the head ever rises, which is tested,
  so the dog never walks in front of it. The first draft had a four-pane window; the
  crossbar cut through the fence and it read as dashes, so it is two panes.
- **The plant** is a leafy canopy in a blue pot (`PLANT`), standing on the floor in front
  of the skirting in the back-right corner. The dog walks in front of it when it fidgets
  that far. The first draft was a snake plant, upright leaves, which read as a cactus.
- **Draw order is back to front:** room, window and plant, then the dog, then the bowls.

**Colour rules for the furnishings.** Everything the dog can walk in front of - board,
seams, leaves and pot - clears 4.5:1 against its outline, as the wall and floor always
have. The furnishings' own one-pixel edges (`sceneLine`) are held to 3:1 instead, as a
graphic, against the wall, the board and the dog's outline. A line can't clear 4.5:1
against the dark outline and 3:1 against the pale wall at once. The yard, the leaves and
the pot must each stay tellable from their neighbours under simulation; shades within
one thing are shading and exempt, as with the decorative gradients. The dog's fur is
close to the leaf green under simulation, which is fine: the outline separates them.

**The room keeps the time of day** (2026-09-12). The device's local clock, no location, no
permission. From offered options the owner chose fixed hours - dawn 6-8, day 8-18, dusk
18-20, night 20-6 - over hours shifting with the season, which would need a guess at the
hemisphere. Dimming the whole room at night was scoped and set aside: it would need a
second palette held to every contrast rule, and the owner would want it to be the
player's choice anyway.

- **The sky.** `PETS_SKIES` in `js/logic.js` recolours the view through the window: a
  pink dawn, the day's blue, an orange dusk, and a dark night with a moon and stars
  (`NIGHT_SKY`). The fence and grass darken with it. The first dawn, a peach, failed
  against the fence under simulation. The first moon sat against the frame and read as
  a notch in it, so it moved into open sky.
- **Drowsy at dusk.** The waits between fidgets double.
- **Asleep at night.** Left alone, the dog lies down, eyes shut, chin on its paws, its back
  rising and falling and Z's drifting up from its head. Opened at night, it is already
  asleep. **Petting wakes it; food and water do not** - the owner's one change to the
  offered design. A bowl filled in the night gets "It will find this when it wakes", and
  once a stroke has woken it, it goes to eat as usual. Awake at night, it dozes off again
  20 seconds after it last settled. In the morning it wakes on its own and finds anything
  left out overnight.
- **The clock** is checked on opening the view and once a minute while it's open, so a room
  left open through the evening goes dark on its own. A tap that never becomes a stroke
  leaves it sleeping.
- **Looking at night by day:** `entertainment.html?time=night#pets` (or `dawn`, `day`,
  `dusk`). It is in the query, not the hash, because the hash is the route.
- **Art.** Of two closed-eye drafts, a line on the eye row read better than one a row
  lower. The small z began with a straight middle stroke and read as an I.
- **Reduced motion.** No breathing and no drifting: it lies still with its Z's in place.

**The fish** (2026-09-12). The second animal, from an idea of the owner's wife, chosen in
the animal select. The owner asked for it built and pushed, liked the flakes, wanted its
fidgets more heavily biased toward short than the dog's, and wanted it to follow the dog's
day and night - and suggested this was the moment to make Pets DRY. What it is:

- **A goldfish in a tank** on a low wooden stand in the middle of the room, below the
  window so the sky stays in view. Lid, air, surface, ten rows of water with weeds, gravel.
  The fish is one sprite of 13 × 7 with four frames: tail fanned, tail folded, mouth open,
  eye shut. It flicks its tail as it swims, and now and then while resting.
- **Holding a finger on the glass** is how to play with it: it swims over mouth-first and
  blows two bubbles, no more often than the dog barks. A mouse pointer resting over the
  tank counts too. (It began as a tap on the glass - see "Tapping the glass" below.)
- **Flakes.** The tray shows a flake shaker in place of the dog's food and water. Dropped on
  the tank, three flakes land on the water around the drop and sink; never more than six.
  The fish goes for the nearest, from the side it is already on, and waits beneath a flake
  still too high to reach. After the last, the thank-you: the same half-second and second
  pauses as the dog's, with three bubbles instead of a bark.
- **Restless.** `FISH_FIDGET`: 70% of waits 2-4 seconds, 20% 5-9, 10% 10-15, never longer.
  It swims 6-20 pixels across, at any height short of the gravel.
- **Day and night as the dog.** Waits double at dusk. At night it sleeps on the gravel, eye
  shut, Z's rising past the tank's lid - which is light for that reason. Nothing wakes it
  until dawn: flakes wait on the bottom and are eaten in the morning, and a finger on the
  glass is not followed. It dozes again 20 seconds after settling.
- **No sound.** The sound switch does nothing for the fish yet; a bubble "blub" was left
  out rather than guessed at.

**What is shared, and how.** In `js/pets.js`: each species says its `habitat` (room or
tank) and where its Z's start; `FIDGET_RULES` gives each its waits and bounds, and
`restDelayMs`, `fidgetTarget` and `zzzFrame` take them as arguments; `SPECIES_ITEMS`,
`SPECIES_TARGETS` and `ITEM_TARGETS` say what each animal is given and where it goes. In
`entertainment.js` the room, the clock, falling asleep and waking, the Z's, the rest timer,
dragging, and the thank-you (`thankThenCarryOn`) are written once; each animal brings its
own drawing, moving, eating and greeting. `petIsFish()` picks between them at the few
places that differ. Changing the animal restarts the view's clock and rests - before the
fish, a change stopped the dog fidgeting until the view was reopened, unnoticed because
there was nothing to change to.

**Colours.** The outline clears the text floor on water, surface, air, lid and both gravel
colours, the eye on the body, and flakes and bubble rings clear 3:1 on the water. The
gravel's shade was lightened from `#a9906a`, a hair under. Exempt, as shading or because
an outline stands between: fins against body, a bubble's shine, the outlined lid against
the wall, and the fish against the weeds.

**Checked without a browser.** There is no DOM library in the project, so the Pets section
of `entertainment.js` was run in Node against a small fake DOM and a fake clock, driving
the fish and the dog through fidgeting, feeding, tapping, stroking, and a night of sleeping,
feeding and waking, and asserting the fish never left its water. The harness lives in the
session scratchpad, not the repo.

**The sleeping collar slants too** (2026-09-12, the owner's catch). When the sleeping pose
was added its collar was drawn as a strip two pixels wide standing upright behind the
lowered head - the shape the awake collar was before it was fixed, and it read as a tag
again. It now follows the awake rule: a two-pixel band with its darker lower edge, slanting
from the nape down toward the throat, the head covering its middle so it wraps behind the
jaw, and the tag hanging below the jaw (`COLLAR_ASLEEP`). The collar test now covers the
sleeping body, and a second test checks what is left showing once the head is drawn over it.

**The collar wraps the neck** (2026-09-12). It began as a one-pixel strip standing up the
neck, and when the owner circled it and asked what it was meant to be, the honest answer
was that it did not read as anything.

Seen from the side, a collar is a band slanting across the neck from the nape down to the
throat. It is now drawn that way:

- two pixels deep, with a darker lower edge to show it curving round;
- a small pale tag at the throat;
- with the head lowered the neck runs the other way, so the band crosses it at the other
  slant.

It is a separate patch over the body (`COLLAR_UPRIGHT`, `COLLAR_LOWERED`) rather than
pixels mixed into each body. Four drafts were rendered and compared: a one-pixel slant
looked broken, and a steeper band read as a sash. A test checks that the collar spans
several rows and columns in every posture, so it cannot shrink back into a strip.

**The petting face is its own head sprite**, added 2026-09-12 when the owner asked for more
detail than a closed-eye line. The eyes squint shut in upturned arcs, the mouth hangs open,
and a two-pixel tongue shows over the jaw: a panting smile. Three drafts were rendered and
compared. A closed-mouth smile was too subtle at this size, and a version that also lifted
the brow and swept the ear back was dropped because the brow read as a crack in the skull.
The tongue is decoration rather than something to find, so it is held to
distinguishability from the fur, the light fur, the mouth and the outline under both
simulations, not to a contrast floor.

**The bark is synthesised, not recorded.** The site loads nothing from anywhere else, and
a recording would be the first binary asset in the precache.

**It was chosen by ear, over four rounds of listening** (2026-09-12). Two attempts in code
came first:

- **A toot.** A sawtooth swept through a low-pass: a note, not a dog.
- **A big dog's bark.** Built sample by sample, with a hard onset, a pitch that jumps and
  falls, noise for rasp, a soft clipper for growl and band-pass formants for a throat. A
  bark, but the wrong dog. The owner pointed out that online pet dogs almost all have
  high, raspy barks that echo very slightly.

From there, drafts were rendered to WAV files for the owner to audition, ten at a time,
each changing one thing from a starting point:

1. Ten high, raspy barks with a slight echo. **Picked: a very short, high yip.**
2. Ten double yips built on it. **Picked: both yips higher, with the second rising.**
3. Ten experiments on that. **Picked: the second yip clipped short.**
4. Ten experiments on the clip. **Picked: the harder clip, 75ms.**

So a bark is now a call: `YIP` played twice, the second 60ms after the first, 8% faster
(and so higher) and clipped to 75ms, with a slight echo over the whole call - a repeat
every 70ms, each a fifth as loud and a little duller. Clipping shortens a yip's release
along with its length, which is why the second yip snaps off. `BARK` holds all of it.

**The page plays exactly what was picked.** The noise is seeded with the values the pick
was auditioned with. The small random change of speed each bark used to have was removed,
because it shifted the pitch away from what was chosen. The echo's damping is set as a
frequency rather than a per-sample constant, so it sounds the same at a browser's sample
rate as in the 44.1kHz audition files.

Being pure, it is tested for its shape: two yips you can hear apart with a dip between
them, a second yip higher and shorter than the first, an echo that trails off into silence,
silent ends, and the same samples every time. Whether it sounds right is for a listener,
which is what the audition was.

The scripts that rendered each round of drafts are not in the repo. If the bark is
revisited, the quickest route is the same one: render options to WAV and pick by ear.

**Dragging.** Pointer events, with `touch-action: none` on the two items and the dog only,
so a swipe anywhere else still scrolls the page.

- **The copy that follows the finger is appended to `<body>`, not the view.** Each
  `.game-view` is a size container, and that confines `position: fixed` inside it.
- **The drop target** is the bowl whose box the pointer is in, with 24px of slack; where
  the slack around the two bowls overlaps, the nearer centre wins. Only the right bowl
  is highlighted, with a dashed outline - a shape, not a colour.
- **Wrong moves get a hint.** A drop on the wrong bowl, or a tap without a drag, says what
  to do in the status line.
- **From a keyboard,** activating an item fills its bowl directly (a click with
  `detail === 0`, as in Sequence).

**Tapping the glass** (2026-09-12). The owner wants the toy to keep to good aquarium
manners: tapping on a tank frightens fish. Tapping the glass therefore gets the player a
time out, and the fish's greeting moved from a tap to a held finger.

- **What counts, the owner's definition.** A tap is a touch or click of under a second.
  Two in quick succession - the second starting within a second of the first ending - scare
  the fish. One on its own is forgiven. A long press is never a tap, and ends a run of taps:
  long presses are for playing. `GLASS` and `noteGlassPress` in `js/pets.js`, tested.
- **The time out.** The player is sent to the Entertainment dashboard, and a native dialog
  says "You scared the fish. Irresponsible owners get a time out." For a minute the Pets
  card on Toys is disabled, in the disabled control colours with a dashed edge - never
  opacity - showing the seconds left. It locks Pets as a whole, the dog included.
- **It can't be skipped.** The end of the time out is stored in the browser, so a reload
  doesn't clear it (the owner's pick), and `showRoute` sends any route into Pets - a link,
  a reload, Back - to Toys instead, replacing the history entry so Back doesn't loop. If
  storage is unavailable, it lasts as long as the page.
- **Playing instead.** Holding a finger on the glass, or resting a mouse pointer over it,
  brings the fish over, mouth first; it turns toward the finger only once the finger is
  beyond its body, so it doesn't flip with every pixel. Two bubbles, on the bark's cooldown.
  It follows only while resting or wandering, not while it eats or says thank you.
- **Night.** Nothing wakes the fish now - the owner chose dawn only over letting flakes
  wake it. Taps on a sleeping fish's glass count all the same.
- **The cursor** over the tank is the default arrow; a pointing hand invited tapping.

**The dog has a bed** (2026-09-12). The owner's ask: a bed behind the food; the dog walks
back to it to sleep, and forward from it to the bowls when woken and fed. The first time an
animal walks away from the player rather than across.

- **No shrinking.** The owner left it open whether the dog should get smaller at the back.
  It doesn't: the bed spot is nine pixels further back on a fourteen-pixel floor, which in
  true perspective is about a pixel off a 28-pixel dog, and a pixel sprite can't be scaled
  that little without its pixels going uneven. Depth comes from the dog standing higher up
  the floor and the bowls being drawn in front of it.
- **Where.** Against the back wall behind the bowls, drawn behind the dog as the fish's tank
  is behind the fish. A first draft two rows deeper ran its front rim into the bowls, which
  then read as the bed's feet; the bed now ends above them with floor between.
- **Walking in depth.** `walkStep` moves a pixel along whichever way is further and keeps
  the other on the straight line from where the walk set off, so the dog drifts back evenly
  as it goes. The first version measured that line from wherever the dog was at each step:
  rounding held it on the front row until the last few pixels, and it stepped back in a
  lump. Each step was still one pixel and it still arrived, so the tests passed; a render
  partway along caught it, and the test now checks every step against the line.
  The dog now has a `y` of its own, like the fish, and a `home` point instead of an x.
- **Night.** When it dozes off, it walks to its bed first (busy: "The dog is going to bed.")
  and lies down there; opened at night, it is already asleep on it. Petting wakes it on the
  bed; food put out then sends it forward to eat, and it comes back to its bed and dozes off
  again. By day it gets up and fidgets forward into its usual bounds, and never goes back to
  bed. Food put out while it is on its way to bed is eaten first.
- **Fabric.** Teal, of four tried against the rules: slate's shade fell under the text floor
  for the outline, rose could not be told from the floorboards under simulation, and teal
  and lavender both passed.

**It turns to face the bowl before eating** (2026-09-12, the owner's catch). The dog faces
the way it walks, and after the food bowl it walks right to the water - so it arrived
facing right and drank from thin air beside the bowl. Eating is drawn facing left, and
`dogXForBowl` puts the muzzle over the bowl only that way round, so `startEating` now turns
it left first. The smoke harness checks the food-then-water order for exactly this.

**Eating.** A filled bowl sends the dog over a pixel at a time. It eats head down, chomping,
while the bowl empties through three levels, then goes on to the other bowl if that has
anything in it, or home. It all runs on timers, so `stopAllGames` resets it, including
removing any copy left mid-drag.

**Colour.** One value failed the first measurement: the water against its own bowl at
1.47:1, under the 3:1 floor for a graphic. The water was darkened and the bowl lightened,
and it now reaches 4.58:1. The outline clears 4.5:1 on the wall, the floor, the tray and
the water bowl; the eye and nose clear it on the fur. Food and water, and their two bowls,
are distinguishable under both simulations.

**Reduced motion.** No walking steps (the dog is simply at the bowl), no chomping, no
swinging tail and no lean. The happy face still shows when petted, the tail still goes up, and
the bark still sounds - those carry the response, not the movement.

## Rule: in-game readouts are one or two lines

**The status line and readouts around a board carry short messages only - one or two
lines.** Stated by the project owner 2026-09-11, after play-testing View Results, whose
table first opened in place above the Tic-Tac-Toe board and read awkwardly there.

Anything longer or structured - a table, a summary, a set of choices - goes in a dialog.
A banner result like Minesweeper's ("Detonated. 9 of 12 mines correctly flagged.") is
within the rule. A results table is not.

This does not undo the reasons Minesweeper and Tic-Tac-Toe end in place: a short result
beside a board worth studying still belongs there. The rule is about how much goes in the
readout, not about whether a game ends in place.

## Ideas not yet built

Kept with dates and attribution so they can be prioritised later rather than
rediscovered. Nothing here is committed to; it is a record of what was suggested and
when.

### Suggested 2026-09-12, by the project owner's wife

**A fish, as a second animal in Pets — BUILT 2026-09-12, see "The fish" under Pets.** The animal select in the Pets
view was built for exactly this, but a fish would not fit the dog's mould as-is: it would
live in a tank rather than walk the room, petting has no obvious fish equivalent (a tap on
the glass, perhaps), and feeding would be flakes dropped in rather than a bowl. Worth
designing as its own thing rather than a reskin of the dog.

### Suggested 2026-09-11, by the project owner

**A dog toy — BUILT 2026-09-12, on screen as Pets.** A cute dog you can feed, pet and play with. The likely next toy after
Finger Paint, and the point at which the dashboard's Toys card gets a hub instead of
opening Finger Paint directly. Not a current priority.

**Ashi**, as a third mode alongside Classic and Terni Lapilli. As described: very like
Terni Lapilli, except that pieces may not move diagonally. Not planned for any
particular session.

Notes for whoever picks it up, from building Terni Lapilli:

- **Confirm the rules before building.** Traditional games on this board go by several
  names, and descriptions differ on details such as how many pieces each side has. Two
  questions to settle: do diagonal lines still count as three in a row, or only rows and
  columns? And does the first-move centre ban still apply?
- **Re-run the solve before choosing anything.** That is how Terni Lapilli's rules were
  picked (see its section above), and removing the diagonals changes the answers. The
  centre drops from eight neighbours to four and a corner from three to two, so who wins
  from which opening has to be worked out again.
- **"Nobody is ever left without a move" may stop being true.** In Terni Lapilli it holds
  only because hemming in all three of a player's pieces forces the opposing pieces into
  a line. With fewer neighbours per point, that may no longer follow, and the mode would
  need a rule for a blocked player. The existing reachability test is the check.
- **Most of the machinery carries over.** `js/ternilapilli.js` builds its neighbours from
  the lines, so a board without diagonal moves is mainly a different neighbour table (and
  a different line list, if diagonals stop winning). The retrograde solve, `prepare()`,
  the winnable flag and View Results all work unchanged, and the view already switches
  modes through one set of rules calls.

### Suggested 2026-09-08, by the project owner

**Splitting the site in two** - a personal site for his own work, and a separate games
site. Not decided, and explicitly a later question, but recorded because it changes what
other decisions are worth making. The photo question above is one of them: a games site
has no reason to carry a family photograph at all, which would settle it by structure
rather than by caching policy.

### Suggested 2026-09-07, by the project owner's daughter

Both came out of the same session that produced the Infinity Snake board and
Minesweeper, several of her ideas from which *were* built.

**Sequence memory game — BUILT 2026-09-09, on screen as Sequence.** The Simon-style kind:
a set of items, each with its own sound. The game plays a sequence, giving a **visual and
an audio cue together** each time an item is used, and the player has to reproduce the
order. The pairing of the two cues was specifically part of the idea, not an
embellishment — it was preserved, and it is what most of the decisions in "Sequence: the
first sound on the site" above turn on. Left here rather than deleted so the idea keeps
its attribution.

What that turned into: the pure rules are in `js/sequence.js`, the audio and the clock
in `entertainment/entertainment.js`. Autoplay policy, the mute control and the
deaf-accessible question were all real and are all answered in the section above.

**Solitaire.** Klondike presumably, though the variant was not specified — worth asking
before building.

Notes for whoever picks it up: the rules are pure and very testable, but this is the
first thing on the site needing **drag and drop**, which runs straight into the touch
work in this file. `touch-action: none` on a draggable area is required for dragging and
also stops the page scrolling, and a tall card layout on a phone needs to scroll. A
tap-to-select-then-tap-to-place scheme avoids that entirely and is usually kinder on
touch than dragging — worth considering before reaching for drag.

## Rule: multiplayer is phone to phone, in the same room

**Any multiplayer built here has to favour being in the same room.** First stated by the
project owner 2026-09-07, on the view that the industry's drift toward remote-by-default
play has been a loss. **Revised 2026-09-11** to drop the shared screen it originally
required: playing phone to phone in person is far rarer than it should be, and that is
the gap to fill.

Note the shape of it: **reward** co-presence, not **prevent** remote. Anything on the web
can be played over a video call if people are determined, and effort spent trying to stop
that is effort wasted on the wrong problem.

The rule, in the owner's approved wording:

> **Phone to phone, in the same room.** No shared screen: it adds cost and setup, whether
> for us or for the player. Each phone may show the game, so co-presence has to be
> rewarded by the design — boards that span phones, private information and table talk,
> simultaneous reveals — not by a screen. Joining is a QR exchange between the phones,
> and play runs over the local network with no relay.

**Plain turn-based play is welcome, and not a lesser case.** Two people across a table,
taking turns on their own phones, is exactly the in-person play that has become rare.
Tic-Tac-Toe is a good first test game: its small turn-based messages make it the right
thing to prove the connection with. The co-presence ideas above make multiplayer better;
they are not a bar a game must clear before it can have multiplayer at all. *Would two
people in the same room have a better time than two on a call?* is still worth asking of
every design - as a direction to push in, not a gate. (The original version of this rule
failed any design that scored "about the same". That clause is gone, because it would
have turned away exactly the turn-based play this revision wants.)

**Passing one phone counts.** Two people taking turns on a single device is in person by
nature and has no joining step, so the QR exchange below applies only once play spans
two phones. Pass the phone is the first multiplayer built here (2026-09-11) - see its own
section.

What that means in practice:

- **Why no shared screen.** A TV or laptop showing the game costs money, and its setup
  falls on someone: an app for us to build, or a player navigating a browser on a TV. The
  price of dropping it is that every phone shows the game, which is why co-presence has to
  come from the design rather than the hardware.
- **Joining happens between the phones.** One phone shows a QR code carrying its connection
  details; the other scans it and shows a reply code; the first scans that, and the two
  talk directly. No room server, and nothing from outside the site. It works because both
  devices have cameras - the version with a TV needed the TV to scan, which is what made
  it impractical. Costs to plan for: an in-page QR scanner (the browser's built-in
  detector is missing from iOS Safari, so a vendored library), a camera prompt on each
  phone, and connection codes that may be too dense to scan from a screen. **Prototype
  and measure that density before designing anything else.**
- **Same Wi-Fi is the strongest in-person bias.** Direct connections generally only work
  on one network, so a friend across town cannot join even holding a valid code: being
  together falls out of how it works rather than being a restriction bolted on. A code
  that changes often, or dies once used, adds to it. The price is that guest, hotel and
  some dorm networks block device-to-device traffic, so that failure needs a message that
  says so plainly rather than looking like a bug.
- **Lean on what only co-presence gives you.** Reading a face, talking over each other,
  reacting out loud, passing a phone around, laying two phones side by side. Mechanics built
  on those are better in person because of what they are, not because the remote version
  was hobbled.
- **Local network only.** No relay server, no accounts, no matchmaking with strangers.
  **Open question for the owner:** whether a signalling-only room server counts as a
  relay. It would cut joining to one scan with the phone's own camera app, but it needs
  server code, so it waits on the move to Cloudflare hosting.
- **No spectator-proofing, no anti-cheat.** Both assume adversaries. Someone reaching the
  network over a VPN could join, and that is fine. This is a game for a living room.

The rule is a constraint on design, not a feature to implement. It applies to anything
multiplayer added later, including ideas already recorded below.

### Suggested 2026-09-11, by the project owner

**An Entertainment dashboard offering Single Player and Multiplayer**, with Multiplayer
entered through the phone-to-phone QR exchange above. Scoped, not planned. Tic-Tac-Toe is
the likely first game, as the test bed for the connection. **The dashboard itself was
built the same day**, with pass the phone as its first multiplayer; the phone-to-phone
exchange is still to come.

### Suggested 2026-09-07, by the project owner

**Multiplayer using phones as controllers**, with a laptop or TV as the shared screen.
**Superseded 2026-09-11** by phone to phone under the revised rule above, and kept for its
attribution. The connection question it raised - how two devices find each other from a
static site with no server, when WebRTC still needs signalling from somewhere - now has a
candidate answer: the two-way QR exchange. The D-pad work in this file is still most of
what a phone needs for games with directional input.

## The Bridge board

From a sketch by the project owner, 2026-09-07. A squared-off arena with a bite out of
the middle of each edge, a bridge running top to bottom, the ground passing left to right
beneath it, and a hole through the middle of the deck.

```
 .......      .......
 .....==========.....
 .....##########.....
 ......########......
  ......##oo##......
 ......########......
 .....##########.....
 .....==========.....
 .......      .......
```

`#` deck over ground · `=` ramp · `o` hole through the deck · `.` open ground

### The corners are square on purpose

The arena began as a circle with wavy sides, which left a **three-square protrusion in
each corner**. Play-testing found the problem: food landing in one had to be fetched down
a narrow dead end and backed out of, and it got worse when the pocket sat beside an
entrance to the bridge, where a wrong line costs the run. That made the Bridge play
*harder than Infinity* — and by a kind of demand no other map makes. Infinity is
constrained everywhere and asks for commitment; a pocket asks for precise routing in one
spot, which is a different and less interesting difficulty.

So the corners are filled out to the edge and only the notches remain: every part of the
arena is now approachable from two directions, and nothing traps. The notches shape the
space without costing anything.

The lesson generalises — **a narrow dead end is worth more difficulty than its size
suggests**, especially next to something that already demands precision. Look for them
when adding a map, and prefer shapes where every region can be entered and left by
different routes.

464 nodes. It is the first **open arena** — every other map
is a track you follow. Off the deck you can wander anywhere, and only the outer wall and
the hole will kill you.

### Three levels, not a curve

Every other map derives its strands from a curve, and the default continuity rule handles
them. **This one has no curve.** Its strands are levels: ground `0`, ramp `0.6`, deck `1`,
joined by `linkByLevel(0.6)` — the `link` seam the tooling was built with, used in anger
for the first time.

Ground and deck are 1.0 apart, so they never connect: **you cannot climb onto the bridge
from underneath.** Ramps sit between and reach both.

**The ramp's 0.6 is not arbitrary.** Put it halfway at 0.5 and stepping off it is a tie —
0.5 to the deck, 0.5 to the ground — resolved by whichever strand happens to be listed
first, which is meaningless. At 0.6 the deck is nearer, so walking down a ramp puts you on
the bridge, as walking down a ramp should. The spacing carries the meaning.

### The hole is an absence, not a feature

The gap in the deck is a deck cell **with no deck strand**. Everything follows from that,
with no special cases anywhere:

- A snake on the deck finds nothing continuing its level and falls. `failureAt` reports
  `FALL` — "Fall damage is real." — because a gap square is perfectly good ground, so the
  only way to fail entering one is to have been up on the deck.
- A snake on the ground walks straight through, because its own level is untouched.
- **It is lit as it passes.** Under the deck a cell has two strands and `isUnderneath` is
  true, so the snake draws in the underneath colour. In the gap the cell has one strand,
  `isUnderneath` is false, and it draws normal — then shaded again beyond. Daylight
  through the hole, and not a line of rendering code: it falls out of the model.

The deck's bold outline and the crossing hatch come free from the same machinery the
Infinity board uses, which is why the rendered board matches the sketch's heavy edges
around the deck and around the hole.

### Where it sits on the difficulty gradient

Aimed between Donut and Infinity, and closer to the easy end. The arena is open and forgiving, and
the bridge is optional — you can play the whole board without ever going up. That is a
different axis from Infinity's constrained ribbon rather than a step below it, and worth
a verdict from play rather than from the node count.

### The deck is an hourglass, and the ends are abutments

Both from play-testing, and both corrections to my first reading of the sketch.

**The deck is broad where it meets the ground and drawn in at the waist** — `halfEnd: 4.5`
down to `halfMid: 2.5`, parabolic between, 10 squares wide at either end and 6 through
the middle. I built it the other way round first, barrel rather than hourglass, from
misreading which way the drawn curves bowed. Wide ends make it easy to get onto and
easy to leave; the pinch is the part that asks something of you, and it sits where the
hole is.

The taper is measured across **the raised deck**, not the whole band, so the widest
point lands where the deck begins rather than out on the approach. `inBand` is also
clamped to the band's own rows: without that the widening runs away past the ends of the
bridge and swallows the scraps of ground in the arena's corners.

**A ramp is reached from beside it, or head-on from past the end of the bridge — never
from underneath.** That is the abutment. Without it the underside had no wall at all: a
snake could walk the length of the underpass, reach the far end and climb straight out,
and nothing down there could kill it but the perimeter. That is what the first
play-test found.

The first attempt at the rule was too blunt — it blocked *every* vertical step between
ground and ramp, including the legitimate approach onto the ramp's outer end, which
stranded the corner scraps of ground with no way onto the board. Both moves are the same
pair of levels, so only the geometry separates them:

```js
if (step.y === 0) return true;                              // from the side
const ground = from.param === GROUND ? from : to;
return ground.y < deckTop || ground.y > deckBottom;         // past the end, not beneath
```

Which is why the rule is built from the mask rather than being a constant, and why
`buildBridgeMask` returns `deckTop` and `deckBottom` alongside the cells.

It reports as `UNDERPASS` — "Structural Impact: Hit the underpass wall" — which is what
an abutment is. **The reachability test is what caught the over-blocking**, and is worth
running against any change to a link rule: a rule that is too permissive makes a boring
map, but one that is too strict silently strands part of the board.

### Death messages on the Bridge, and the mode order

Three ways to die that are the Bridge's own, told apart by the square being moved into
rather than by the map being asked which one it is:

| square | reported | message |
|---|---|---|
| a gap in the deck | `FALL` | "Fall damage is real." |
| a ramp, approached from underneath | `ABUTMENT` | "Endings are hard." |
| outside the arena | `WALL` | the usual perimeter message |

Both of the first two work because **the square identifies the death**. A gap is good
ground, so the only way to fail entering one is to have been on the deck. A ramp can be
walked onto from the side or from past the end of the bridge, so the only way to be
refused one is to have come at it from underneath. Neither needs the game to track how
the snake got there.

The mode dropdown is ordered **Classic, Donut, Bridge, Infinity** — by how hard they
play, not by when they were built. Bridge sits third: harder than Donut because the
crossing and the hole ask something of you, much easier than Infinity because the arena
is open and the bridge is optional. See the difficulty-gradient note above.

## Food occludes by layer, like everything else

A snake passing under a surface used to paint over food sitting on top of it. The snake
was simply drawn after the food and overwrote the cell, so it won regardless of which of
the two was actually on top.

Segments already occlude each other by layer — that is what makes a crossing read as
over-and-under. The food was just not part of that comparison. It is now: where a snake
segment shares a cell with the food, the higher layer is drawn.

So a snake underneath leaves food on the deck visible, and a snake on the deck still
covers food underneath. It compares layers rather than always yielding to the food,
because both directions are real.

Worth stating why it mattered beyond looking wrong: it hid the one thing the player is
steering toward, at exactly the moment they could not reach it anyway — so it read as
the food having vanished rather than as the snake being beneath it.

### Where the Bridge's difficulty ended up

Confirmed by play 2026-09-08, after squaring off the corners: it sits between Donut and
Infinity, and the hard part is **food tucked into the inside of the deck's curve at
either end**. That is the right place for it — the pinch is a consequence of the shape
rather than an obstacle added to make the map harder, and it is a demand for commitment
rather than for precise routing down a dead end, which is what the corner pockets used
to be.

One structural difference from Infinity worth knowing. On Infinity the shortest loop from
one strand back to the other is **24 moves**, so the snake cannot pass over itself until
roughly score 240. On the Bridge it is **4 moves** — near the ends of the deck the ground
beside the bridge is close enough to go up, along and back under almost immediately — so
the over/under mechanic is reachable from about five segments.

That is a large part of why the Bridge reads as the friendlier map despite sharing the
machinery: its signature move is available from the first few seconds, where Infinity
holds it back until the snake is long.

## Snake wears the Pacific Northwest palette too

Snake and Minesweeper now share a world: pale lichen for open ground, evergreen for
what cannot be crossed, deep canopy behind the board.

| | |
|---|---|
| open ground | `#e6e9dc` Lichen |
| blocked ground | `#35543f` → `#2a4232` Evergreen, a gradient |
| head | `#16241a` Deep Canopy |
| body / underneath | `#2c5418` Fern / `#4c6b34` Sunlit Fern |
| food / underneath | `#204c7c` Lake / `#286890` Shallows |

**Moving off white forced the whole ladder darker.** The old colours sat right on the
4.5:1 floor against white — `bodyUnder` at 4.98, `foodUnder` at 4.99 — so tinting the
ground at all pushed both under it. Lighter-means-underneath fights a light background,
and the room has to come from darkening what sits on top. That is the second time this
has come up; it is a property of the metaphor, not a one-off.

**Blocked ground gets the gradient, open ground does not.** Nothing is ever drawn on
blocked ground — the snake and the food only occupy open ground — so it is free to be
decorative. Open ground stays flat because the crossing hatch is a `background-image`
and a gradient there would be competing for the same slot. Blocked cells are also no
longer repainted every frame, since they never change.

**Food and blocked ground are almost the same lightness** — 1.04:1 — and are told apart
on the blue-yellow axis, which survives both kinds of colour blindness. What keeps the
food findable is its 6.9:1 against the pale ground it actually sits on.

Two older tests were removed as part of this: they measured the snake against `#ffffff`,
which stopped being the board's colour. They still passed, because the colours clear the
floor on white too — which is exactly what makes a stale test worth deleting rather than
leaving. It was no longer checking the thing its name claimed.

## Display names are not the names in the code

On screen the games are **Falling Polyominos**, **Snake**, **Mine Sweeper** and **Finger
Paint**. In the source they are still `tetris`, `snake`, `minesweeper` and `toy` — ids,
classes, hash routes, variables, palettes, test files, all of it.

Renaming the internals would touch every selector, the hash routes, the palettes and
all nine test files, and change nothing a player sees. So the mapping stays, and it is
written down in CLAUDE.md as well: **searching the codebase for a display name will find
nothing.** Search for the internal one.

Only the markup carries the display names — eight strings in
`entertainment/entertainment.html`. No player-visible string in the JavaScript names a
game, which is why the rename was contained to one file.

## The site loads nothing from anywhere else

`normalize.css` used to come from cdnjs. It is now `vendor/normalize.css`, served from
this repo, and both pages point at it with the usual `?v=` stamp.

It was the only third-party subresource on the site, and it carried three separate
problems for 1.9KB of CSS:

- **Every visitor's browser contacted Cloudflare**, which saw their IP and the referring
  page — a third party on a personal site that gained nothing by being there.
- **The bytes were not integrity-checked.** There was no `integrity` attribute, so the
  pages applied whatever the CDN returned. CSS cannot run scripts, so the blast radius is
  smaller than a compromised `<script>`, but it can still hide or overlay content.
- **It failed with no network**, taking the reset with it — the one thing a page of
  offline games ought to survive.

Vendored rather than deleted, deliberately: removing it would change how the pages look
in ways that need checking element by element, while vendoring is identical by
construction — the same bytes, from your own origin. The MIT licence header is kept in
the file, which is the condition for redistributing it.

`tests/markup/ids.test.js` now fails on any stylesheet, script, image or media loaded
from another origin, so a CDN link cannot quietly come back. Verified by putting the old
one back and watching it fail. Footer links to GitHub and LinkedIn are untouched: those
are somewhere the reader chooses to go, not something the page fetches for them.

The practical upshot is that the site is now **entirely self-contained** — which is what
makes offline play a matter of caching files rather than a matter of dependencies.

## Offline play: the service worker

`sw.js` precaches the site's files — 15 files, 259KB as of 2026-09-11 (13 files and 448KB,
photo included, when this was first written) — so a device that has visited once
works with no network. Registered by `scripts/offline.js`, included on both pages.

**Documents are network-first, everything else cache-first.** That split is the whole
safety design. Assets carry `?v=` stamps, so a cache hit is never a stale hit — the URL
changes when the contents do. Documents are the exception because the HTML is what
*names* the current stamps: fetching it from the network first means anyone with a
connection always lands on the newest build, and the cache is only the fallback for
being offline.

**`VERSION` in `sw.js` must be bumped with every push**, alongside `LAST_UPDATED` and
the `?v=` stamps. It is the most consequential of the manual bumps: the others go stale
for ten minutes, while a service worker caches until told otherwise. A `VERSION` left
behind pins an old build on every device that has visited, with no obvious way for its
owner to clear it. The cache is named after `VERSION`, and a new name is what deletes
the old files — so if it drifts, nothing is ever retired. `tests/markup/ids.test.js`
fails if it disagrees with the pages.

`skipWaiting()` and `clients.claim()` are there for the same reason: a worker that waits
for every tab to close is a worker that keeps serving the old build.

**The precache is fetched with `cache: 'reload'`** (2026-11-18). Without it, `addAll`
went through the browser's HTTP cache, which GitHub Pages lets keep a file for 10
minutes. The unstamped modules (`js/*.js`) visited within those 10 minutes went into the
new versioned cache as they were before the push, and stayed until the next push. The
owner's computer showed the new footer (1:57 PM) with the previous `js/rubinview.js`,
while their phone, which hadn't visited in between, was right.

**It does not register on localhost.** `tools/dev-server.js` sends `Cache-Control:
no-store` so an edit shows on the next refresh, and a worker serving assets from its own
cache would quietly undo that — you would edit `style.css`, reload, and see the previous
version with nothing to explain why.

Verified by stopping the dev server and reloading: nav, stylesheet, both game boards,
the modules and the footer all came back with nothing listening on the port.

**If it ever needs killing**, push an `sw.js` whose `install` calls
`self.registration.unregister()`. Deleting the file is not enough — browsers keep the
worker they already have.

### The family photo is not precached

Deliberate, and worth keeping deliberate.

Caching it would expose nothing a visit does not already - a browser stores it in the
ordinary HTTP cache either way, sandboxed to this origin. But a service worker holds it
far longer and more purposefully, on the device of everyone who has ever opened the
page. And it buys nothing for the reason the worker exists: offline play means the
games, and the entertainment page never references the photo.

Leaving it out took the precache from 448KB to **168KB** when this was written (**259KB** by
2026-09-11, after Tic-Tac-Toe, Terni Lapilli and the dashboard, against about 550KB if the
photo were still in it), at no cost to anything anyone
wanted offline. The home page still loads without a network; the picture hides itself
rather than showing a broken-image icon.

Both photos in the repo were checked for embedded metadata and have none - no EXIF, no
GPS, no camera model or timestamp. That is the failure mode that actually harms people
and it is absent, but it is worth re-checking before adding any new photo.

**The real exposure was never the cache.** The photo is on a public site and in a public
repo, and the superseded one from before the swap is still retrievable from history in
commit `0eabb87`. Deleting a file does not remove it from history; that needs a rewrite,
which breaks every existing clone. Worth doing deliberately if ever wanted, not as a
side effect of a caching decision.

### What stops caches like this filling up a phone

Quotas and eviction, not restraint. Browsers cap what one origin may store and evict
least-recently-used data when disk runs short; storage is best-effort unless a site
asks for persistence, which this one does not. Measured on a desktop Chrome: this site
used **448KB against a 10GB quota** when measured, about 0.004%; the precache is 259KB as of
2026-09-11. Safari is stricter still and clears script-writable storage, service worker
included, after roughly a week without a visit.

## Where the memory goes

Measured 2026-09-11, in Node, for the game logic only - JavaScript memory, not the page
itself.

| | kept in memory | when |
|---|---|---|
| Core modules: logic, contrast, strands | ~410 KB | always, from page load |
| The other game modules and the router | ~160 KB | always, from page load |
| Snake boards | ~160 KB each, up to ~1.3 MB | each board built stays cached for the visit (`graphCache` in `js/logic.js`) |
| Tic-Tac-Toe Classic opponent memo | ~930 KB | after opening single-player Classic |
| Terni Lapilli solve | ~650-700 KB | after opening single-player Terni Lapilli |
| Pass the phone | nothing extra | there is no opponent |

At most about 3.5 MB, and only with every Snake board opened in both orientations plus
both single-player Tic-Tac-Toe modes.

**The Terni Lapilli solve has a brief peak of a few MB while it builds.** Repeated runs read
either about 650 KB or about 2.7 MB, depending on whether garbage collection had yet
reclaimed the move lists the solve is worked out from. What stays is the smaller figure.

**Not measured: the page itself**, and that is where the real weight probably is. Every
board is made of buttons, and Finger Paint's size fields allow 200 × 200 - 40,000 buttons,
very likely more than everything in the table combined. If the page ever feels heavy on an
older phone, look there first, and measure it in a real browser (the DevTools Memory tab)
before changing anything.

## The stream and forest floor in the margins

The margins of both pages, Home and Entertainment, show a pixel-art mountain creek seen
from above down the left, and forest floor down the right. The layout and colours live in `js/stream.js` (pure, tested
in `tests/stream`), and the canvases live in `scripts/stream.js`. It sits in the
gutters, never under text.

**The landscape is exempt from the colour rules**, by the project owner's decision
(2026-10-01). That covers contrast and colour-blind distinguishability alike, the waters
included: nothing is read against it, and what it has to do is look real. Its colours
are held to reference photographs where that matters, as with the glacial water below,
not to `js/contrast.js`. Do not add `areDistinguishable` or contrast-rule assertions
for it.

- **One landscape.** The page column hides the ground between the two margins. The
  right margin shows what lies a page-width away from the stream: the forest floor's
  density is `forestDensity` of the real distance in pixels from the stream's right
  bank at that row, counting the hidden column (`FOREST_RAMP`, 1100 to 1500px). Just
  past the column it is bare, with olive patches showing through. Further out come
  needles and ferns, then mushrooms, and stumps only near full density. A wider screen
  reaches further, so it shows more, and the stream's bends shift it as you scroll.
  The project owner chose this reading over two others (by margin width, or by the
  stream's bends alone).
- **As tall as the page, scrolled by the browser.** `#landscape` is absolutely
  positioned, the height of the body (which is the whole page: no margin, and a
  min-height of the viewport), so scrolling travels down the stream with no redraw on
  scroll. It clips the canvases, which round up to whole blocks. Without the clip, that
  rounding would lengthen the page, which would trigger a refit, which would lengthen
  it again. A ResizeObserver on the body refits when the page changes height (the photo
  arriving, or on Entertainment every change of view), which lays the stream out again.
- **Nothing in the layout depends on the page's length.** A row is the same on every
  page at every length. The log sits a set distance down (360-540px), not a fraction of
  the height, and the layout runs `BEYOND` the last row, so a boulder or fern just past
  the bottom edge still reaches up into it. That is what makes the stream match across
  the two pages, and what stops it reshuffling when a page grows. It only extends at
  the bottom. It used to place the log by fraction, and the log jumped when the photo
  loaded. `tests/stream` compares a short page against a long one row by row.
- **Kept, not rebuilt, between the pages.** The project owner wanted the landscape to
  persist while the middle changes. Merging the pages into one was considered and
  turned down: it would change the URLs, nav, routes, offline cache and path
  conventions, and put all the game code on the homepage. The stream code is about
  25KB beside the Entertainment page's 400KB, and it is cached after the first visit.
  Instead, four things make two pages look like one:
  - The layout matches on both pages (above).
  - The margins are the same width on both. `scrollbar-gutter: stable` on `html`
    reserves the scrollbar's room on every page. Before it, Home (which scrolls) was
    about 15px narrower than the Entertainment dashboard (which does not) on Windows,
    so the column sat about 8px apart. The stream is laid out to the margin's width, so
    one block of difference gave a visibly different stream.
  - The water runs on the wall clock (`clock` in `scripts/stream.js`), so the ripples
    carry on rather than restart. It wraps once a day, a whole number of cycles.
  - A cross-document view transition (`@view-transition` in style.css) keeps
    `#landscape` in place while the column crossfades. The stream script is
    `blocking="render"` so the landscape is drawn before the new page's first frame is
    captured. Without that it could fade out and pop back in. The project owner checks
    how it looks in a browser; no test can. Browsers without cross-document
    transitions (Firefox, when this was written) just load the page as before, and
    it is off under reduced motion.
- **It keeps running during games.** The estimate, not measured, is 1-2ms per frame at
  12fps, well under what Snake or Falling Polyominos would feel. If a game ever
  stutters on desktop, pausing the stream during play is the first thing to try.
- **Only the rows on screen are redrawn** each frame (`renderFrame`'s from/to band, plus
  a row either side). The whole stream is drawn once at the start, so rows scrolled in
  between frames are never blank. The forest floor is animated too, since the
  tributary crosses it.
- **Sizing.** One canvas pixel per cell, scaled up by `BLOCK` (6px) with
  `image-rendering: pixelated`. Each canvas is a whole number of blocks laid flush
  against the page column, and any part-block spills off the screen edge rather than
  being stretched, because uneven scaling makes uneven pixels. The margins are the same
  width, so both show or neither does: below `MIN_COLS` (12) cells, about 72px, which
  covers phones.
- **Why the water is two layers.** Each cell's streak pattern moves at the local speed.
  One pattern moving faster mid-channel than at the edges shears apart over time, so
  two copies run half a cycle (`CYCLE`) apart. Each resets while the other one is
  showing, and they are blended so the contrast does not dip halfway (a flow map, as
  games do it).
- **Three shades per water cell plus foam**, all precomputed in `createStream`, so a
  frame is a lookup and the pixels stay crisp instead of being smoothly blended. It runs
  at 12fps, stops in a background tab (requestAnimationFrame), and shows a single frame
  under `prefers-reduced-motion`.
- **The tributary, not a fork.** The project owner first planned a fork into the right
  margin, then chose a tributary instead. A smaller glacial stream comes down out of
  snow near the top of the right margin, runs behind the page column, and joins the
  creek from the right. It follows the one-landscape rule: a straight line (with a
  gentle meander) up and to the right from the junction at 30 degrees below the
  horizontal, so where it crosses each margin comes from the geometry, not from being
  placed there.
  - **Where it is.** The junction is `JUNCTION_PX` (900px) down, below the log, which
    was the owner's choice over putting it on the first screen and moving the log. At
    30 degrees the tributary crosses the right margin's page edge 150-300px down, and a
    wide screen reaches the top right corner. On the left it shows for only 20-80px,
    between the page edge and the creek.
  - **What the cross current does**, all below the junction on its side: the milky
    water shoots partway across, then is bent downstream and runs down the right side,
    spreading and fading over about 500px. A foam seam runs where the two waters meet.
    The creek's fastest water (`fast` in `channelAt`) is shoved towards the far bank,
    which is cut back into a bulge. The creek widens with the added water. There is an
    eddy turning back upstream in the downstream corner, with a ring of scum riding
    round it, and a gravel bar (`TERRAIN.BAR`) in the slack water below it. Random
    boulders are kept out of the whole stretch so it reads on its own.
  - **The corner boulder.** Where the tributary's lower bank meets the creek's right
    bank, the two straight-ish banks come to a sharp point. The project owner pointed
    out that water would wear that away quickly, so it is not believable bare. A big
    boulder (`cornerRock`) sits on it, placed from the geometry (`tip`, the first row
    below the junction where the cell past the creek's bank is no longer tributary), so
    it lands on the point at every margin width. It takes the tributary's water on its
    upstream face. It is kept apart from `boulders`, which stay out of the confluence.
  - **Glacial water**, the owner's choice over tannin brown or no difference.
    `glacial` per cell is how much of it the water holds. It is calibrated to
    photographs, not to the colour rules: the colours were sampled from public-domain
    and CC-licensed Wikimedia Commons photos of three clear-against-glacial confluences.
    | Confluence | Contrast |
    |---|---|
    | The Otta, Norway | 1.33:1 |
    | The Kenai meeting the Russian, Alaska | 1.57:1 |
    | The Rhone meeting the Arve, Geneva | 2.07:1 |

    The first version was milky and hid 80% of the bed. It came out at 2.05:1, the
    Rhone and Arve figure: two big rivers, one unusually silty. On a creek the owner
    found it unrealistic. It is now turquoise (`#3c9c9c`) over 45% of the bed
    (`GLACIAL_OPACITY`), so it meets the creek at 1.46:1 at full strength and 1.34:1 as
    a plume. The difference is mostly hue, as in the photos: at the Kenai both waters
    carry nearly the same red, and the glacial water carries far more blue and green.
    The bed shows through it, and the two waters shade into each other over a widening
    band rather than meeting at an edge, because no photo shows a hard edge. The foam
    seam is kept small, near the junction only, because no photo shows one at all.
    `tests/stream/tributary.test.js` holds the contrast between the Otta and the Kenai
    (`GLACIAL_REFERENCE`).
  - **Snow**, which the owner asked for so the milky water reads as meltwater. It lies
    around the tributary's upstream end: `snowCover` of how far up the tributary a cell
    is (measured along its line, `SNOW_RAMP`), thinning away from the water. The first
    version measured only across the page and put snow down the whole outer strip of
    the margin. `SNOW_RAMP` starts early enough that a narrow margin still shows drifts.
  - **Flow has a direction now.** Each water cell has `flowX`/`flowY`, and the streaks
    are laid along it, measured from the junction so that the coordinates are small
    where the direction turns. Rock foam and wakes follow the direction too, so the same
    code serves boulders in the creek and rocks in the tributary.
  - **It has its own random stream** (`seed + 101`), so adding it left the log and
    upstream boulders where they were.

## The Rubin tab: equilibrium calibration (`js/equilibrium.js`)

The first piece of a planned third tab: a tool that digests public Rubin data (via the
alert brokers; the project owner has no Rubin data rights) looking for outer Solar System
objects large enough to have at least an **80% chance of having been shaped by their own
gravity**. Nothing on the site uses it yet.

- **The meaning of "in hydrostatic equilibrium" is the owner's choice: shaped by its own
  gravity at some point.** Moons whose shapes froze after their spin changed (Iapetus,
  Mimas, Quaoar's odd ellipsoid) count as yes. The strict sense, in equilibrium today,
  was rejected: only Pluto, Europa, Ganymede and Triton are confirmed, so it would put
  the cutoff near 2,000 km, and the moons fail it because of tidal history, which a
  distant body on its own does not have.
- **No published curve exists**, so one is fitted (the owner's choice over reading
  Brown's tiers as percentages or taking Grundy's 900 km). It is a logistic in
  log-diameter over a cited list of icy bodies.
- **Labels come from shape or interior evidence, never from size**, or the fit would be
  circular. Large bodies with no measured shape (Gonggong, Sedna, Orcus) are uncertain.
  Uncertain bodies stay in the list with their reasons and are left out of the fit.
  Moon diameters are from JPL's satellite physical parameters table, and the rest from
  Wikipedia's compiled list, checked against the named primary papers.
- **Result: 80% at about 445 km** (bootstrap 348-478 km). That is in Brown's "probably"
  tier, above the 2006 icy assumption (400 km), and well below Grundy et al. (900-1000
  km). The test pins it at 435-455 km so the list cannot move it unnoticed.
- **The ridge is negligible on purpose.** Mimas (rounded, 396 km) being smaller than
  Proteus (irregular, 416 km) is the only overlap, and it is what keeps the best slope
  finite. A ridge claims the transition is gradual and moves the answer: 497 km at 0.01,
  598 km at 0.1. Choosing it would be choosing the answer. It exists only to steady
  bootstrap draws that lose that overlap.
- **The open question that decides the answer.** Every distant object with a definite
  label is over 1,000 km, so the cutoff comes entirely from icy moons (a moons-only fit
  gives the same 445 km). Labelling the five low-density mid-sized TNOs as Grundy et al.
  read them (Uni, Gǃkúnǁʼhòmdímà, Varda, Salacia, Varuna as not shaped) moves it to about
  940 km (764-1052). Whether cold mid-sized TNOs behave like icy moons is an open
  scientific question.
- **The filter uses both readings** (the owner's choice, over filtering on 940 km or
  ignoring the dispute). Grundy's reading is data, a `grundy: 'no'` field on the five
  entries, applied by `READINGS.grundy`. `assessDiameter` passes on the evidence reading
  (80% at about 445 km) and marks a pass `disputed` when Grundy's reading would fail it.
  The digest is meant to record those flags, so it shows what the dispute affects
  rather than hiding either side.

### From brightness to chance (`js/brightness.js`, `js/tnoalbedos.js`)

Rubin measures an object's absolute magnitude H, never its size. Diameter is
1329 km / sqrt(albedo) x 10^(-H/5), so the chance from the calibration fit is averaged
over the albedos the object plausibly has.

- **Albedos come from Johnston's compilation, not JPL.** The plan said JPL's records,
  but JPL's small-body database has measured albedos for only 12 TNOs, and none of the
  dwarf planets. Johnston's compilation of TNO and Centaur diameters, albedos and
  densities (johnstonsarchive.net, archived at NASA PDS, doi:10.26033/y5sn-4t02) is the
  standard one. `tools/tno-albedos.mjs` chooses one measurement per object (measured,
  visual band, most direct method, then latest), keeps only TNOs, and writes 121 of
  them to `js/tnoalbedos.js` with the page's date. It reads a saved copy of the page
  and makes no request.
- **Albedos are taken from objects of similar brightness**, because albedo is tied to
  size: the dwarf planets average about 0.77, the median TNO about 0.13. Averaging over
  all TNOs would treat a bright object as dark and so far larger than it is. A test
  checks that the data still shows this link.
- **Weighted by a bell curve in H, not a hard window.** The first version took every
  albedo inside a window that widened in steps. Five dark objects entering at H 3.25
  made a fainter object score higher than a brighter one. Every measurement now counts,
  weighted by closeness in H. The width is the distance to the 10th-nearest, but never
  under 0.5 mag, so it is narrow where the data is dense. A test walks H from -1.5 to 8
  in 0.05 steps and fails on any rise.
- **Wide at the bright end.** So few objects are as bright as Eris that the curve there
  spans about +-4.7 mag and pulls in dark albedos. That makes bright objects look
  bigger than they are, which only matters for objects that pass anyway.
- **The cutoff is at H of about 4.1** on the evidence reading, pinned by a test. Objects
  from about H 2.5 to 4.1 pass but are flagged disputed (Varuna, H 3.7, is 88% against
  Grundy's 55%). Every known dwarf planet passes, undisputed.
- **H uncertainty** is folded in with three-point Gauss-Hermite quadrature.
- **H is visual.** Rubin measures H in its own bands, so the collector must convert a
  Rubin H to V before calling `assessH`. That conversion is not built yet.
- **Large if dark** (added at the owner's request). The averaged chance is a bet on what
  is typical, and at faint H nearly every measured object is small, so a large dark
  body would be averaged away. That is the out-of-place case the project most wants to
  find. At albedo 0.04, a body up to about 1,000 km fails. So `assessH` also returns
  `ifDark`, the chance if the body were as dark as the darkest TNOs measured
  (`darkAlbedo`, the 5th percentile of the snapshot, about 0.035). A failure that would
  pass under that assumption gets the `largeIfDark` flag. The flag runs from H 4.1,
  where passing stops, to about H 6. It never loosens the filter, it only records.
  Rubin alone mostly cannot settle the question. That takes a thermal measurement, an
  occultation or a moon.
- **Flags are named and defined once** in `FLAGS` (`brightness.js`), each with the label
  and explanation the digest and tab will show: `disputed` only on a pass, `largeIfDark`
  only on a fail. The orbit step is meant to add its flags to the same table (unusually
  distant, highly inclined, retrograde). An out-of-place body would likely show in its
  orbit too, so an object flagged both `largeIfDark` and for its orbit is the one most
  worth watching. A test fails if `assessH` raises a flag `FLAGS` does not define.

### Orbits (`js/orbit.js`, `js/flags.js`, `js/verdict.js`)

- **Two-body motion from JPL's elements** (heliocentric ecliptic J2000), with Kepler's
  equation for elliptic and unbound orbits. A parabolic orbit is refused rather than
  approximated. It ignores the planets' pull. Against JPL Horizons, which includes
  it, the distances agree to 0.0003 AU near the elements' epoch and 0.007 AU three
  years out, and the magnitudes to 0.001. The values are recorded in
  `tests/orbit/fixtures.js` (fetched 2026-10-02), so the tests never call JPL. Two
  deliberate breakages, a flipped rotation sign and a wrong mean-motion exponent, both
  failed them. The collector refreshes the elements, so the drift never grows far.
- **JPL's API rounds elements to 3 significant figures by default.** Ask for
  `full-prec=1`. At 3 figures Sedna's position is visibly off.
- **Earth** comes from the Astronomical Almanac's low-precision solar coordinates, turned
  back to J2000. That is plenty for objects tens of AU away.
- **Detectable** means one Rubin visit could see it: V minus a typical TNO colour
  (V - r = 0.4) within r = 24.7, the single-visit depth in Ivezic et al. (2019). The
  collector should use measured colours where Rubin has them.
- **Scope:** an object beyond 100,000 AU (`SCOPE_AU`) never passes.
- **Orbit flags**, in the shared table `js/flags.js`:
  - `extremeOrbit`: a > 150 AU and q > 30 AU, the extreme-TNO definition of Trujillo &
    Sheppard (2014).
  - `detached`: q > 50 AU, the Sednoid cut.
  - `highlyInclined`: i > 40 degrees. This is a convention, not a published line, and
    should be tuned once the collector has the TNO population.
  - `retrograde`: i > 90 degrees, replacing `highlyInclined`.
  - `unbound`: e >= 1.
  Like the brightness flags, they never change whether an object passes.
- **`assessObject`** (`js/verdict.js`) is what the collector will call per object. Its
  `watch` is true for a failing object flagged both `largeIfDark` and for its orbit:
  the out-of-place case.

### Source clients (`js/polite.js`, `js/sources.js`)

- **Fink's fitted table (SSoFT) is useless for distant objects.** Its fit needs a range
  of phase angles, which TNOs never show. Gonggong has a row, but with no H and fit code
  4 (failure). So H is computed from Rubin's individual detections, fetched from Fink's
  `/api/v1/sso`. Each detection carries a flux (nJy, AB), the distances from Sun and
  Earth, and the phase angle. It is reduced to 1 AU and zero phase with H-G, G = 0.15,
  then averaged per band, weighted, with an uncertainty that is the larger of the
  statistical error and the scatter, floor 0.05. Visual H uses Jester et al. (2005)
  when g and r are both present. Otherwise it uses r plus a typical TNO colour (0.4),
  with 0.15 mag added to the uncertainty. With neither, it falls back to the catalogue
  H, at +-0.3. Gonggong gives 2.17 +- 0.16 against 2.34 published. JPL's catalogue says
  1.82, which is why Rubin's own photometry is preferred.
- **Coverage is thin so far.** On 2026-10-02 Fink had Rubin detections of Gonggong (7,
  in r, i and z), but none of Eris, Sedna, Makemake or Haumea.
- **Packed designations.** Fink resolves designations through IMCCE's Quaero, and a
  plain number can fail. It failed for Quaoar (50000), rejecting the whole batch with
  an HTTP 400 that names the object. Requests use MPC packed designations
  (`packDesignation`), and `fetchDetections` sets an unresolvable object aside and asks
  again for the rest. Fink detections are joined to JPL objects by provisional
  designation (`r:designation` against the brackets in JPL's full name).
- **Only bright-enough objects are asked about.** JPL lists 7,293 TNOs. Fink is asked
  only about those with catalogue H <= 7.5 (`FINK_H_LIMIT`), in batches of 100 with 12
  of Fink's 144 columns. The flags stop near H 6, and catalogue H can be half a
  magnitude out.
- **JPL:** a count-only query first, so an unchanged week is one tiny request. Then
  pages of 2,500 at `full-prec=1`. Its list query rounds too, without that.
- **Courtesy layer:** one request in flight, a 5 s gap per host, a 200-request budget per
  run (retries count), up to 3 retries on 429/5xx honouring Retry-After up to an hour,
  otherwise exponential backoff from 10 s. It never retries a refusal or an over-size
  response (50 MB cap, enforced while streaming). The timeout covers headers and body.
  The User-Agent names the project with a contact. Two deliberate breakages (no gap, no
  queue) each failed a test.
- **Machine note:** on the owner's machine, Git Bash's `curl` fails TLS verification for
  JPL. Node's `fetch` works, and it is what the clients use.

### The collector (`js/collector.js`, `tools/rubin-collect.mjs`, the `rubin-data` repo)

The layout and cadence were approved by the project owner (2026-10-02). The data repo is
named `rubin-data` (public), separate from the site so the site repo never gets automated
commits. Its README and workflow are templated in `tools/rubin-data-template/`.

- **A run:** read `state.json`. Do JPL's count, and fetch the full list when the count moved
  or the month turned. Ask Fink once a month. Assess every TNO with `assessObject` on the
  run date. Write `inputs/YYYY-MM/{tnos,detections}.json`, `digest/YYYY-MM.json`,
  `digest/latest.json`, `changes/YYYY-MM.json` and `state.json`. Weekly runs in the same
  month overwrite that month's digest and changes. Changes are always measured against
  the previous month's digest.
- **Cadence:** a weekly GitHub Action (Mondays 06:00 UTC) plus a manual trigger. A quiet
  week is 1 request. A Fink month is JPL's pages plus one Fink request per 100 objects
  with catalogue H <= 7.5.
- **Inputs are kept every month** (about 1 MB), so any future filter can be re-run over
  the whole history. The owner chose this over storing only on change.
- **The digest records only interesting objects:** passes, near misses (chance >= 0.5),
  large-if-dark, and watch. That deviates slightly from "anything flagged" in the
  proposal. Orbit flags alone are left out, because hundreds of faint, small TNOs have
  unusual orbits. They are all in the inputs. The digest is ranked passes, then watch,
  then large-if-dark, then by chance.
- **Provenance:** every digest records the site commit, the fitted cutoffs, the albedo
  snapshot's date, the dark albedo, the thresholds, the detection limit, and where its
  inputs came from, so any month can be reproduced after the filter changes.
- **Failure:** if JPL fails, the run throws and writes nothing, and state is unchanged. If
  Fink fails, it is noted in the digest. The month's photometry falls back to the latest
  stored detections, or the catalogue, and Fink is tried again next week (state is not
  marked as fetched).
- **Format:** JSON with one array entry per line (`stringifyLines`), so the data repo's
  history shows one changed line per changed object.
- **Safety:** `tools/rubin-collect.mjs` runs on recorded responses unless given `--live`.
  The tests run whole collector runs in a temporary folder, against the recordings.

### The first live run, and what it changed (2026-10-02)

Run locally into a scratch folder before the scheduled job was enabled. It took 7m43s
and 66 requests (4 to JPL, 62 to Fink), and assessed 7,294 of 7,296 TNOs. Every known
dwarf planet passed undisputed. Passes ran to H 4.02, the disputed band was H 3.09-4.02
(26 objects, including Grundy's five), and large-if-dark was H 4.05-5.91 (377).

It also found four problems, all fixed:

1. **Fink's rejections come in more than one wording.** "... for the object 50000 ..."
   was handled. "K11Uf3H is not a valid name or number ..." was not, and it failed the
   Fink stage outright, throwing away every batch already fetched, so the digest had no
   Rubin photometry. `rejectedIn` now finds whichever of the batch's names the message
   mentions, as a whole word. `fetchDetections` skips a batch it cannot explain and
   carries on. If it must stop, it returns what it has. The collector keeps partial
   detections, notes them, and marks the month fetched only when every batch came back.
   Name rejections are routine: about 28 in that run.
2. **45 recent discoveries could not be packed**, because their cycle count is 620 or
   more. The MPC's extended format is now implemented, from the MPC documentation, and
   checked against its examples.
3. **Measured albedos are used when they exist.** Salacia failed at 78% on its averaged
   catalogue H, though its albedo is measured. `assessObject` now looks up
   `js/tnoalbedos.js` by number or provisional designation and, for the 121 measured
   objects, sizes from the measurement (`sizeFrom: 'measured'`), with no large-if-dark
   question. Salacia's chosen measurement (Johnston, K25a: H 4.12, albedo 0.041) gives
   984 km, larger than the 838 km in the calibration list's source. They are separate
   uses, and Salacia is uncertain in the calibration list, so it is not in the fit.
4. **Fresh orbits are flagged.** 2026 RY158, a 2026 discovery with q = 11 AU, retrograde,
   and H 4.06, was on the watch list. JPL's `data_arc` and `condition_code` (the MPC's
   U) are now fetched. Under 365 days of arc, or U >= 6, raises `uncertainOrbit` (kind
   `quality`). Such an object keeps its other flags but is not watched on their
   strength. These lines are conventions, to tune against the data.

## The tab's name: Our Cosmic Address (owner, 2026-11-19)

Shown as "Our Cosmic Address" (nav, title, heading) since 2026-11-19; it was "The Solar
System" until the map reached the nearest stars. Picked from three ideas Claude offered
because it carries on the address-like ladder the views are named by (planet, Solar
System, then street, block, neighbourhood and city: see "The address ladder" below). The subtitle, "Everything
near Earth, where it really is right now, from the Moon to Sagittarius A*", ends at
Sagittarius A* by the owner's choice: a nod to those who know it, a lead for the curious, and
far enough out that the map can grow without it changing. The code, ids and paths still say
rubin, and NOTES.md still calls it the Solar System tab. The old heading, "Large worlds at
the edge of the Solar System", became the start of the intro ("Also here: ...", worded so
it still reads if the map fails to load).

The map comes first (owner, 2026-11-19), straight under the heading, since it is what the
name promises; its heading is now "Where everything is now" (was "Where they are now",
when "they" were the large worlds). The Rubin intro, status line and sections follow it.
This replaces the section order approved on 2026-10-02 (below), in which the map was third.

## What the Solar System tab is for (owner, 2026-11-19)

*Drafted by Claude from things the owner has said; the owner kept it as written
(2026-11-19), to be edited as conflicts turn up. Check new work against it.*

**Who it is for:** a curious visitor with no training in astronomy.

**What it should do for them:**

1. **Inspire awe.** Real distances, real speeds, real places: light crosses the map at the
   speed of light, and nothing is sped up, shrunk or moved for effect without the page
   saying so.
2. **Teach.** Every number comes with plain words for what it means and where it came
   from. A reader should be able to leave knowing something true they did not know.
3. **Put famous names in their real place.** Many places people have heard of
   (TRAPPIST-1, Betelgeuse, the Pleiades, the Voyagers) are hard to place without real
   work. The page should let anyone find one by name and see where it is compared with
   Earth, zooming out as far as that takes: in the end, far enough to see where it sits
   in the Milky Way.
4. **Show what is new, first.** Rubin's data as it arrives, and slow trends (like the
   far edge's bunching) that the page can show before the press does.
5. **Grow without losing the reader.** *(Claude's addition, from the owner saying the page
   is likely to grow a lot.)* New layers are optional (off by default, like Spacecraft),
   and the page stays fast and readable on a phone however much is added.

**The phone view (owner, 2026-11-24).** The owner asked for a strong phone-only view,
keeping the map and all it can do, and took three stages: (1) the map first, as a maps app
has it; (2) every section below as a one-line headline that opens; (3) phone versions of
the heavy parts (the far edge's explanations table as cards, readable history chart, one
picker). Computers keep the page exactly as it is. On a phone 390 px wide the page was
about 10,000 px long, the map shared its column with four rows of buttons and 1,000 px
of text, and the far edge alone was 3,300 px.
- **How a phone is told:** `rubin/night.js` (the sky-photo page's head script) loaded with
  `data-layout-only` sets `html.phone` before the page paints (a coarse pointer, or
  `?layout=phone` to preview it), and never turns night mode on here. `PHONE` in
  `rubin/rubin.js` reads the class.
- **Stage 1, the map:** edge to edge (`PHONE_MAP_GUTTER`); + and − on its corner; under it
  Go to (its list opens upward, over the map, clear of the keyboard; 16 px text so an
  iPhone does not zoom) and Filter, then Places (Solar System - added 2026-11-27 as the way
  back in once zoomed out, and as a button on a computer too - then Galactic street,
  block, neighborhood, in a menu), Whole map, Flat or 3D, Show, Spacecraft and full screen. Every menu opens as a
  sheet from the foot of the screen. The same buttons and handlers as on a computer,
  only rearranged, so nothing the map does is lost. The light ruler and this visit's light
  stay; the first visit's light, the ruler's note and the caption (with "How to read the
  map") fold into "About this map", the key under the map. In full screen the sizes box is
  shortened to 120 px so the map takes the screen's width.
- **Stage 2, the sections:** each section below the map is one line, its heading and a
  few words of what is in it ("8 changes", "33 known, 39 likely", "286 objects"), opened
  with a tap (`foldSections`, `headline` in `rubin/rubin.js`; the heading becomes a button
  with `aria-expanded`). "What changed this month" moves first. The far edge's line gives
  only its count ("18 extreme orbits, measured each week"), never the bunching: its
  honesty rules keep the count and the bias warning beside that number. The "likely"
  count is the chips under Likely, not the status line's total, which also counts the
  passes already among the known worlds. Picking a body on the map or in the map's table
  opens its section before scrolling to the card (`openFold`). On a phone 390 px wide the
  page went from about 10,000 px to 2,400 with everything folded.
- **Stage 3, the heavy parts:** the far edge's "What could explain it" is a card for
  each explanation (its name, "Predicts:" with the source, "This page measures:") instead
  of three columns squeezed into 1,150 px. Its history chart is drawn 360 wide on a phone
  (640 on a computer), so its words are near their intended size, with a year every four
  and a shorter axis title; the caption opens with the trend ("In hindsight the bunching
  was strongest in 2016, at 0.66 with 13 objects, and is 0.38 with 18 now"), its count
  beside each figure. Each picker is a full-width search box (16 px, Select all and Clear
  beside it) over one row of names that scrolls sideways, in place of a scrolling block.
- **Text sizes (owner, 2026-11-24: "the text on mobile is still all too small"):** set
  from the published guidance: Apple's iPhone body text defaults to 17 pt (smallest 11 pt),
  Material's body text is 16 sp, and Lighthouse's old legibility check failed text under
  12 px. On a phone the page's text is 17 px (as on the sky-photo page); tables, names and
  legends 16 px; source links and small notes 15 px; the footer 14 px. Words in the
  drawings are at least 13 px as shown: 14 px on the map, whose names now take more room
  when placed (`PHONE_LABEL` in `js/rubinview.js`, so fewer fit until you zoom in), and
  the method chart is drawn 360 wide like the history chart (it showed its words at about
  6 px). Before: 14.4 px tables and names, and chart words of 6 to 11 px.
- Seen only at 390 px in a frame on a computer (the browser tool cannot be a phone): no
  real touch, pinch, keyboard or iPhone full screen tried.

**Rules it keeps while doing that** (decided already; see their sections): Rubin is the
source of truth; data from the same origin only; the far edge's honesty rules; science
spacecraft only (commercial maybe later); the contrast rules in `js/contrast.js`.

**Notes on goal 3, for later.** The map now ends at a million AU (15.8 light years).
TRAPPIST-1 is about 40.7 light years away (12.5 parsecs, about 2.6 million AU), so
reaching it means going about 2.6 times past that edge. Showing it within the Milky Way
means another factor of over a thousand (the galaxy's disk is about 100,000 light years
across, and the Sun is about 26,000 from its centre). The sky behind the map
(`js/milkyway.js`) already places the galaxy's directions, and SagA's arrow points to its
centre, so some of the frame exists. Not planned yet.

**What goal 3 is pushing against (owner, 2026-11-19).** The usual way a place is given is
an astronomer's: "Gaia BH1, the nearest known black hole, is 1,560 light years away in the
constellation Ophiuchus." That is a direction in Earth's sky and a distance, left for the
reader to put together; a constellation is only where to look from here, not a place in
the galaxy, and the two halves mean nothing until combined. The owner finds this kind of
statement maddening as a layman. The page should do the combining itself: take the sky
position and the distance together and show the place - where it sits in the Milky Way
compared with the Sun, toward or away from the centre, above or below the disk, in which
arm - and say it in those words, with the constellation, if given at all, only as "seen
from Earth, it lies in the direction of ...". Gaia BH1 and TRAPPIST-1 are the owner's
two examples.

The test of it, in the owner's words of intent: someone wonders "Where is Gaia BH1?",
comes to this site, and can see it well - find it by name and be shown where it is,
not told. That is where the page is meant to end up; build toward it.

**The address ladder (owner, 2026-11-19).** The views outward from the Sun are named like
an address, each real (the Sun lies in it, or nearly), each about ten times the last, and
each filled from a source that suits its size, so measured and modelled stay apart:

| Level | What it is | Reaches | Filled from |
|---|---|---|---|
| Home | the Solar System | ~1,000 AU | the map as it is |
| Street | the nearest stars ("Galactic street", today's view) | ~5 pc (1,000,000 AU) | the 48 systems in `js/nearstars.js` and `js/centauri.js` |
| Block | the Local Bubble | ~50 to 250 pc | its walls from a published 3D dust map; the Gaia tiles |
| Neighbourhood | the solar neighbourhood, the Radcliffe Wave in view | ~1,000 pc | the Gaia tiles (the 1% stars reach ~1,300 pc) |
| City | the Orion Arm | ~6,000 pc long | a drawn model of the arm, with landmarks (Orion Nebula, Cygnus X) |
| Country, perhaps | the Milky Way | ~30,000 pc | the galaxy model; Sagittarius A* |

Choices behind it: the owner first proposed Local Bubble, Radcliffe Wave and Orion Arm for
block, neighbourhood and city. Claude suggested renaming the nearest-stars view (then
"Galactic block") to street, since the bubble is 10 to 50 times bigger, and taking "the
solar neighbourhood" (astronomers' own term for roughly the kiloparsec about the Sun) as
the neighbourhood, with the Radcliffe Wave as its landmark, since the wave is a thin
ribbon a few hundred parsecs off that does not contain the Sun. The owner agreed. Only
"Galactic street" exists so far; TRAPPIST-1 (12.5 pc) falls just past the street, Gaia BH1
(about 480 pc) inside the neighbourhood.

**Gaia's stars, if we build toward them (planned with the owner, 2026-11-19; not started).**
How many Gaia DR3 stars have a good distance (counted from the archive 2026-11-19; the error
is the parallax's): under 1% 5.8 million, 2% 16.4 million, 5% 48.9 million, 10% 98.3
million, 20% 192.2 million, of 1.81 billion sources (about 1.47 billion with a parallax).
All of them cannot be served from GitHub Pages (about 1 GB a site): tens of GB even packed.
The build order agreed:

1. **A compact binary tile format** (built 2026-11-19: `js/startiles.js`, below): about 8 bytes a star (position as three 16-bit
   numbers from its tile's corner, a byte of brightness, a byte of colour), in tiles by
   place and level of detail, so a visitor downloads only what is on screen. At 8 bytes,
   16 million stars is about 130 MB, 49 million about 390 MB, 98 million about 790 MB.
2. **A WebGL layer under the existing SVG map** (built 2026-11-19, preview only: below) for dense stars: SVG slows past ten
   thousand marks or so. Positions centred on the view before they reach the GPU, whose
   numbers are only 32-bit.
3. **A separate data repository**, like rubin-data, replaced wholesale rather than keeping
   history (rebuilding hundreds of MB would bloat git), served from the same origin.
4. **WebAssembly only if profiling asks for it.** It speeds code, not data size; JavaScript
   with typed arrays decodes fast enough, and WebGL does the drawing. It would also bring a
   compiler into a site that has no build step.

**What the best of it covers (counted 2026-11-19).** The 5.8 million stars with a parallax
error under 1% lie within: 326 light years 4%, 980 light years 36%, 1,630 light years 71%,
2,280 light years 93%, 3,260 light years 99.9% (the farthest about 4,200). So a 1% layer is
the Sun's surroundings in sharp detail, not the galaxy: about 0.002% to 0.006% of its 100
to 400 billion stars, about 0.3% of its disk seen from above, reaching a tenth of the way
to the centre. It is not complete even there, since faint red dwarfs only get a 1%
distance close by (roughly three quarters of the stars within 326 light years, Claude's
estimate). Gaia BH1, at 1,560 light years, falls inside it. Further out, the spiral arms
and the centre, the page would show the drawn model of the galaxy; which is measured and
which is modelled is a line the honesty rules ask the page to show. Gaia's error is almost
all along the line of sight, so an uncertain star is a streak pointing at the Sun, not a
round blur; past about 20% error, 1/parallax misleads and a catalogue such as Bailer-Jones's
should give the distance.

**Step 1, the tile format (`js/startiles.js`, built 2026-11-19).** The decisions:

- **Frame and units:** the map's (Sun-centred, ecliptic J2000), in parsecs; Gaia's 2016.0
  positions, drift since ignored. `skyToMap` in `js/centauri.js` does the turn, shared.
- **An octree about the Sun**, root half-size `ROOT_HALF` = 2048 pc (the 1% stars reach
  about 1,300 pc). Each node keeps up to `PER_NODE` = 4096 of the most luminous (lowest
  absolute G) stars in its cube not taken above; the rest go to its eight children. So the
  root alone is the brightest stars everywhere, and depth adds the faint ones where the
  view is close. Ties keep input order, so builds repeat exactly.
- **8 bytes a star:** x, y, z as 16-bit numbers across the node's cube (error at most
  half/65535: 0.03 pc, 6,500 AU, in the root, halving each level); absolute G in eighths of
  a magnitude from -8; BP-RP in fortieths from -1, 255 for none. Brightest first in a tile.
  No header: a tile is only stars, and `index.json` lists every node as [path, count]
  pairs (pairs, because an object would sort paths "0" to "7" first, as numbers).
- **No compression.** On real stars gzip saved only 6% (packed numbers look random), not
  worth a decompression step in the page.
- **No per-star distance error yet.** The 1% stars do not need one; a broader set would,
  drawn as a streak toward the Sun, and would need a format 2 (`FORMAT`).

**First real trial (2026-11-19):** the 243,700 stars within 100 pc with parallax error
under 1% (one Gaia query, 18.4 MB of CSV): 161 tiles, 7 levels deep, 1.95 MB, exactly 8
bytes a star. Every star read back from the files matched its brightness and colour bytes,
and none was further off than the bound (worst 6,446 AU, in the root). By that rate the
whole 1% set, 5.8 million stars, would be about 47 MB. Built locally only
(`tools/gaiastars/raw/`, `out/`, both ignored by git) until step 3 gives them a home.

**The whole 1% set (2026-11-19).** 5,837,823 stars (the 335 Gaia has no G for are left
out), fetched in 30 pieces by `random_index` (`--pieces 30`): an anonymous Gaia job may run
only 60 seconds, which the whole set does not fit, nor did three of the 30 pieces on the
day, so a piece that runs out is asked again in halves. Saved as a 209 MB gzipped CSV (442
MB of text). Built in under a minute (`node --max-old-space-size=8192`, the build reads a
line at a time): **4,610 tiles, 46.7 MB, exactly 8 bytes a star**, index 70 KB; gzip
would save 2%. Every star read back from the files matched, none past the bound. By level:

| Level | Tiles (full) | Stars | Position error up to |
|---|---|---|---|
| 0 | 1 (1) | 4,096 | 6,446 AU |
| 1 | 8 (8) | 32,768 | 3,223 AU |
| 2 | 16 (8) | 33,368 | 1,611 AU |
| 3 | 56 (28) | 150,718 | 806 AU |
| 4 | 180 (104) | 513,706 | 403 AU |
| 5 | 792 (309) | 1,954,682 | 201 AU |
| 6 | 2,422 (149) | 2,641,853 | 101 AU |
| 7 | 1,135 (0) | 506,632 | 50 AU |

Things to weigh in step 2: only 16 of level 2's 64 cubes hold anything, as the stars reach
about 1,300 pc of the root's 2,048 (a smaller root would leave some out); and tiles average
10 KB, many under 4 KB at level 7, so the page may want to ask for a node's children
together rather than one request each.

**Which named regions the 1% stars fall in (owner asked, 2026-11-19).** Rough, since only
distance was used and these regions are shapes, not spheres. Counts by distance from the
Sun: 4.6 pc 39 stars, 9.2 pc 242, 50 pc 37,476 (0.64%), 100 pc 243,700 (4.17%), 150 pc
638,284 (10.93%), 250 pc 1,595,027 (27.32%), 500 pc 71.29%, 1,000 pc 99.90%.

- **Local Interstellar Cloud** (9.2 pc across, the Sun near its edge): at most about 40 to
  240 stars, 0.001% to 0.004%, likely the low end; many of the nearest stars (Alpha
  Centauri among them) are in neighbouring clouds.
- **Local Bubble** (about 50 pc toward the galactic centre to 250 pc in a few directions,
  open toward the galactic poles): about 5% to 15%, perhaps 300,000 to 600,000 stars. A
  real count needs a published 3D map of it.
- **Radcliffe Wave** (2,700 pc long, a thin ribbon of gas and young stars): not computed;
  likely a few percent at most, the 1% stars being mostly old and spread evenly. A real
  count needs its published 3D shape (Alves et al. 2020).
- **Orion Arm** (about 1,000 pc wide, the Sun inside): taking it as a straight band through
  the Sun toward galactic longitude 77 degrees (Cygnus), 71% of the stars lie within 250 pc
  of its line and 96% within 500 pc; so very roughly 70% to 95%, the rest in the gaps
  between arms. Straight band and the Sun's place across its width are both assumptions.

Drawn from published 3D models, these regions would let the map answer questions like this
with counts, not brackets: goal 3.

**Step 2, the WebGL layer (built 2026-11-19).** `js/starview.js` (pure) and `starLayer` in
`rubin/rubin.js`. A preview at first, seen only with `?stars=<folder of tiles>`; since step
3 (below) on for everyone, from `STARS_ROOT`. `?stars=<folder>` still points it elsewhere
(a new build under `tools/gaiastars/out/`, say), and `?stars=off` turns it off. The
decisions:

- **Three layers in a frame** (`.rubin-map-frame`): the Milky Way is now the frame's
  background, Gaia's stars a canvas over it, the map's SVG on top, clear, taking every
  click. The frame took over the SVG's width and centring. A canvas inside the SVG
  (foreignObject) was passed over: Safari places it wrongly under transforms.
- **The map's own projection in the shader.** Each tile's centre is placed relative to the
  view's middle in full precision on the page; only stars' offsets within their tile go to
  the GPU (32-bit). Works flat and in 3D.
- **Each place its own stars** (owner, 2026-11-19): the Block shows Gaia's stars within
  250 pc of the Sun, the Neighborhood those within 1,000 pc, the Street and nearer none of
  Gaia's, only their marks; past a place's edge the Milky Way picture stands in for the
  rest. Only tiles reaching inside the place's edge are fetched. (The first try drew a ball
  about the view's middle instead; the owner's rule is plainer and replaced it.)
- **The same kinds of star everywhere** (`magLimitOf`, `frontierOf`): Gaia's 1% stars are
  not spread evenly - near the Sun it caught even dim red dwarfs, far off only bright
  stars - so drawn all together they made a white ball about the Sun that was only how
  Gaia measures, the kind of picture that would mislead. Two cuts: stars fainter than Gaia
  could measure to 1% at the place's edge are left out (absolute G about 6.4 in the Block,
  4.3 in the Neighborhood, from DR3's parallax errors); and where the star budget ran out
  part way down a level of tiles, stars fainter than the faintest of the tiles left short
  are left out too, which also cured square steps in the picture. Zooming in loads deeper
  tiles and the second cut eases.
- **Dimmed when crowded** (`glowOf`): every star's light is scaled by how many share each
  pixel, so a crowded view is a field of stars and not a glare over the map's marks. Set by
  eye at one star in eight pixels over the disc they fill.
- **Tiles best first** (`tilesToDraw`): the largest on screen first, children while a
  tile is wider than 48 px, at most 400,000 stars; up to 6 fetches at once; tiles not
  wanted are let go past 1.2 million stars held.
- **Not inside the street:** stars within a million AU of the Sun are skipped, the 48
  systems being drawn there already as marks; Gaia's stars begin at the street's edge.
- **How a star looks** (`lookOf`, `tintOf`): size 1 to 3 px and opacity by absolute
  magnitude, added together as light; colour from BP-RP, blue-white to orange-red. These
  are the stars' own colours, roughly, not a palette carrying meaning, so they were not
  run through the contrast rules - the owner may want to rule on that.
- **The preview's places:** "Galactic block (preview)", 250 pc, and "Galactic neighborhood
  (preview)", 1,000 pc, the next rung, added for Gaia BH1; the hatching is not drawn in
  either.
- **Pointing at a star** (`nearestStar`, `starRows`): a mouse over a star, or a tap, shows
  how far it is, how much light it gives off against the Sun, its colour in words, and
  "a giant" or "a white dwarf" where colour and brightness put it off the run of stars like
  the Sun (rough lines on Gaia's colour-brightness chart). A map mark under the pointer
  wins. Checked once a frame at most.
- **Stars that look pickable, and are** (owner, 2026-11-19: "they should brighten up to an
  implied selectability as your cursor gets within a certain distance", and a click did
  nothing): stars within `NEAR_PX` (48 px) of the pointer brighten and grow in the shader,
  the nearer the more (`nearness`), and the pointer becomes a hand over one within
  `PICK_PX` (10 px, up from 6). A click or tap picks it: the map glides to centre on it, a
  ring marks it, named "A star, 383 light years", its details on hover, and a click on the
  ring lets it go. To keep the pointer cheap, the star layer plans (tiles, cuts, dimming)
  only when the view changes and repaints alone as the pointer moves. The ring names keep
  clear of the picked star's name and Gaia BH1's.
- **The star in focus** (owner, 2026-11-19: "I don't like how uniformly dim the Gaia
  stars are"): Gaia's stars are brighter the nearer they are, in 3D, to whatever the map
  is centred on - a star picked, a notable object, a place from "Go to", the Sun
  otherwise (`focus` in rubin.js, set by `centreOn`, cleared by `goTo`). `focusGlow`: 1 at
  it, a half at `focusReachPc` (a sixth of the place's edge: about 140 light years in the
  block), falling to the crowding dimness beyond. Centred on anything more than 20 light
  years past the street's edge (`streetFades`, about 36 light years from the Sun), the
  street's star marks fade to faint unnamed dots (`.is-background`); the Sun keeps its
  mark and name, to say where home is. A notable object picked draws no note beside it:
  "orbits the galaxy, far off this map" sat on its name.
- **The selected star's own street** (owner, 2026-11-19: the stars nearest the selected
  star "should appear exactly like the Galactic Street stars do... highlighted with a name
  ... it's okay if it's just the bland designation"): for any star in focus outside our
  street (`hasOwnStreet`; owner, later the same day: not only once ours fades), every Gaia 1% star within 15.8 light years of the star in focus, the
  nearest 30, is drawn as our street's stars are - a cream disc, sized by brightness
  (`markPxOf`), named - and the star layer leaves them out (`ownStreet` in the shader).
  Between 15.8 and 36 light years (Vega's, say) both streets are drawn, ours bright; a
  star of ours is never marked twice. Its tiles are asked for again when the index arrives
  and whenever a download slot frees: a page opened on Vega asked before the index was in,
  and the view's own tiles can take all six slots.
  `nodesNear` finds the tiles about it at every level, loaded whatever the brightness
  cut, so faint neighbours are there too; `streetAbout` picks the stars. A click on one
  centres the map on it, and its street is drawn instead: star to star. Names come from
  ID files beside the tiles (`r<path>.ids`, `encodeIds`/`decodeIds` in js/startiles.js:
  each star's Gaia DR3 source_id, and its Hipparcos number where Gaia's best-neighbour
  table gives one), fetched only for the tiles about a selected star; until they are
  published, "A star". Far off the street is emptier than it truly is - Gaia measured only
  the brighter stars there to 1% - and each hover says so. Building them: `npm run
  gaiastars:fetch -- --max-pc 100000 --pieces 40 --ids`, then `-- --hip`, then `npm run
  gaiastars -- --max-pc 100000`; if the rebuilt .bin tiles match the published ones byte
  for byte, only the .ids files need adding to gaia-stars. Published 2026-11-19 (gaia-stars
  ffbdd54): the rebuild matched byte for byte, and 500 sampled IDs re-encoded to exactly
  their stars.
- **Star names** (owner, 2026-11-19, asked whether stars 20-30 ly out had older names than
  Gaia's): beside each tile, `r<path>.names.json` (`js/starnames.js`; built by `npm run
  gaiastars:names -- --max-pc 100000` from `tools/gaiastars/raw/names/`) gives the stars
  that have one their friendliest name: proper > Bayer > Flamsteed > Wolf/Ross > GJ >
  variable > HD > LHS; the page falls back on HIP, then Gaia DR3, and the hover adds the
  catalogue number ("Also"). 62,682 named. Sources, saved once: HD from VizieR I/239 at
  Harvard; SIMBAD through its IDIA mirror (simbad.idia.ac.za; Strasbourg offline after a
  CDS cybersecurity incident, 2026-11-18), two queries: every Gaia DR3 star's NAME and "* "
  identifiers, and within 100 ly the GJ/Wolf/Ross/LHS/HD/V* ones. SIMBAD's NAMEs include
  catalogue numbers ("SAO 237920B"); `nameOf` drops those. A folder without name files
  still works: the page shows catalogue numbers.
- **First recorded** (owner, 2026-11-19): each street star's card gives the oldest
  catalogue it is in (`firstRecord`, `FIRST_RECORDS` in js/starnames.js; `r<path>.first.json`
  beside the tiles), from SIMBAD's identifiers (plus a third query, BD/CD/CPD names of
  Gaia stars nearer than 1 kpc) and Hipparcos; none older, Gaia's own. It is the oldest
  catalogue, not the first sighting: a naked-eye star was seen long before. The notables
  say how each was found (`found`, js/notables.js). The owner asked that nothing be
  "strictly from memory": every particular was checked on 2026-11-19, and two were wrong
  and fixed (the Córdoba survey ran to 1932, not 1914; Palomar plates are the 2002
  revision of LHS, not Luyten's 1979 original). Sources: BD, HEASARC's catalogue page
  (78 mm telescope, visual) and Wikipedia's Durchmusterung; CD, the Córdoba volumes as
  cited in NASA NTRS 19850016738; CPD, Britannica; HD, Wikipedia's Henry Draper Catalogue
  and Cannon 1918, AnHar 92; Wolf and Ross, Wikipedia's Max Wolf and Frank Elmore Ross;
  LHS, HEASARC's revised LHS page; Bayer, Linda Hall Library's Uranometria exhibit;
  Flamsteed, Britannica's Historia Coelestis Britannica; Lacaille, St Andrews MacTutor and
  SAAO's ASSA page on his catalogue; Hipparcos, the catalogue itself (ESA 1997, VizieR
  I/239). Notables: RX J1856.5-3754, Walter, Wolk & Neuhäuser 1996, Nature 379, 233, and
  Elvis et al. 1992 (via arXiv astro-ph/0111339); Vela pulsar, Large, Vaughan & Mills 1968,
  Nature 220, 340; Orion Nebula, SEDS's M42 page; Tabby's Star, Boyajian et al. 2016,
  MNRAS 457, 3988; Gaia BH1, El-Badry et al. 2023.
- **Notable objects only inside the map drawn** (owner, 2026-11-19; `holdsNotable`): a
  notable object such as Gaia BH1 is marked before the pointer comes near, but only once
  the place's galactic map reaches it - Gaia BH1 (477 pc) in the neighborhood and its own
  view, not the block (250 pc) or nearer. Before, the block could show it near its edge,
  and a click on it tried to centre the map on something outside the block. Turning
  "Gaia's stars" off does not hide it: it goes with the place, not the stars.
- **The notable objects** (owner, 2026-11-19; `js/notables.js`): fourteen, chosen by the
  owner from a proposed list - famous names a reader might wonder "where is that?" about,
  and examples that fill a gap (a neutron star, clusters, a nebula). In the block: Vega,
  Arcturus, Aldebaran, the Hyades, RX J1856.5-3754, Polaris, the Pleiades, Betelgeuse,
  Antares; from the neighborhood: Rigel, the Vela pulsar, the Orion Nebula, Gaia BH1,
  Deneb. Each is a place in "Go to", its view `notableViewPc` across. Marks: a star a dot,
  a neutron star a small ring, a black hole a ring dark inside, a cluster or nebula a
  dashed circle (not a point). Most are too bright for Gaia, so their distances are from
  Hipparcos or the papers cited in each one's hover and the tab's Sources; where the
  measurements disagree the hover gives the range. Betelgeuse, asked about by the owner:
  550 ly by its pulsations (Joyce et al. 2020), 500 by Hipparcos alone, 720 by radio and
  Hipparcos together (Harper et al. 2017) - too bright for Gaia, and its disc, about nine times wider than its
  parallax, has a boiling surface that moves its centre of light. The companion reported
  in 2025 may one day give an orbital parallax; the hover says so. Adding one: an entry in
  `NOTABLES`, a test line in `tests/rubin/notables.test.js`, and its source in the Sources.
  Tabby's Star (KIC 8462852), added 2026-11-19 at the owner's asking, is the fifteenth and
  the first that is also one of Gaia's 1% stars: its place and parallax are Gaia DR3's
  own. So its own street would find its Gaia dot beside the notable's mark; the nearest
  star within 0.25 pc of the centre counts as the centre itself, and only that one, so a
  close companion keeps its mark.
- **Checked against the catalogues, 2026-11-19** (`tools/simbadcheck/`: `sample.mjs`,
  `fetch.py`, `check.py`, the answers in `raw/`, the result in `report.txt`). SIMBAD was
  down (Strasbourg and its Harvard mirror), so against what it draws on: Gaia DR3 from
  ESA's archive, and Hipparcos, Babusiaux et al. 2018's cluster members and the ATNF
  pulsars from VizieR's Harvard mirror. A seeded random 1,000 of the tiles' 5.84 million
  stars all match a Gaia DR3 star within the tiles' rounding (under 0.3% wrong at 95%);
  all 37 neighbours placed from Gaia agree with it by source_id (three wide companions
  take their primary's parallax, by design); the notable stars' places are within 0.02"
  of Hipparcos's carried to 2000, and their distances agree except where the hover
  already says the measurements disagree: Betelgeuse (Hipparcos 153 pc, we use 168) and
  Deneb (Hipparcos 433 pc, we use 802). The Hyades' centre was 1.3 degrees (1.1 pc) from
  its members' mean; the Pleiades' 0.24. Spectral types agree with Hipparcos's. Then, by
  the owner's choice: Betelgeuse's range became 500 to 720 ly and Deneb's 1,400 to 2,600,
  each with the Hipparcos figure in its hover, and the Hyades moved to its members' mean.
- **Kinds they brought** (`starKind`, `GO_KINDS`): giants (luminosity class II-III) and
  supergiants (I), coloured by spectral letter; clusters ('CL') and nebulae ('NEB'), shape
  'cloud', drawn dark with a ring in "Go to" like a remnant. The filter has lines for each.
  At the block's whole view Vega and Arcturus sit a few pixels from the Sun, so their
  names give way to its; zooming in shows them.
- **Gaia BH1** (owner's test, "Where is Gaia BH1?"): a ring, dark inside, at its place
  1,560 light years out (El-Badry et al. 2023; Gaia DR3 4373465352415301632's sky place and
  parallax), named, with its story on hover; click centres on it. Its companion star, in
  Gaia's 1% set, sits under the mark. It is found by searching "Go to" (owner, 2026-11-19:
  searching, not an arrow - the "Toward Gaia BH1" globe it first had was taken out). Its
  place there (`GAIA_BH1_SYSTEM`) is a view 100 pc about it with the neighborhood's stars
  (`starsPc`: a place's stars can reach further than its own view); the rings, about the
  Sun, read its distance off, and the Toward Earth and Toward SagA globes show the way home
  and to the galaxy's centre. In the list its symbol is a dark band ringed in white (black
  holes and neutron stars have no spectral type: `starKind('BH')`, `'NS'`) over its star's
  yellow.
- **Go to finds everything by name** (owner, 2026-12-28, from a review against the goals:
  goal 3 says "let anyone find one by name", but Pluto, Jupiter, the Moon, Voyager and
  TRAPPIST-1 all found nothing). `js/gosearch.js` adds rows for the planets and tundrs,
  round moons, marked objects, spacecraft and the objects with only a card. Choosing one
  picks it, as a click on it would, and shows it from a view wide enough to hold the Sun
  (`solarViewAU`) or, for a moon, its parent. A craft is turned on for the visit, not
  saved. With nothing typed the list stays short (planets, tundrs, named worlds that
  pass, systems, notables); the rest are found by typing. With the filter on only star
  systems are searched, and an empty result says the filter is hiding the name.
  Sagittarius A* cannot be shown (26,670 light years, about four times the neighborhood's
  edge), so it goes to the neighborhood from above the galaxy, where the "Toward SagA"
  arrow is, and says how far. TRAPPIST-1 joined the notables, placed by Gaia DR4.
- **"Go to"'s filter** (owner, 2026-11-19; `GO_KINDS`, `filterSystems` in js/centauri.js):
  a Filter menu beside the box, by kind - white stars, yellow, orange and red dwarfs; white
  dwarfs, neutron stars, black holes; Hydrogen Tundrs on their own (not those orbiting a
  star) - and "Has confirmed planets". A system shows if it holds any kind ticked (all,
  none ticked) and, with planets ticked, has a confirmed planet. Each line says how many
  places it holds; a kind none holds (neutron stars, so far) is listed, greyed, since what
  is not near us teaches too. The box's placeholder and the button say when it is on.

What the Neighborhood shows: the stars thin out about 2,000 light years out, short of its
3,260 light-year edge - as far as Gaia measured any to 1%. Turned in 3D, they gather in a
slanted band: the Milky Way's disc, tilted against the plane of Earth's orbit the map is
drawn in. Dragging there took 17.6 ms a step.

Measured in the preview: the whole Block view fetched 100 tiles (3.1 MB); at 8x zoom, 218
in all. Dragging in 3D took 18.4 ms of work a step with the stars and 13.4 ms without (the
automation tab's own frame rate is throttled, so it cannot be read off that). The AU rings
made a grey disc at block scale (the spacing stopped at 500,000 AU, so sixty rings crowded
in); since 2026-11-19 the spacing goes on past the street in light years (10, 20, 50, 100
...; `LIGHT_YEAR_RINGS` in js/rubinview.js) and those rings are labelled "200 light years".
The street keeps its AU rings, so the two scales meet at the street's edge. Light years
over parsecs: the Gaia BH1 caption that started this ("1,560 ly") and most public writing
use them.

**Step 3, the tiles' home (2026-11-19): the gaia-stars repository.** Like rubin-data: its
own public repository, `DeveloperKaleb/gaia-stars`, published with GitHub Pages at
`developerkaleb.github.io/gaia-stars/`, so on the site's own origin and nothing third-party
sees a visitor (`STARS_ROOT`, `/gaia-stars/dr3-1pct`). The decisions:

- **A folder per selection**, `dr3-1pct/`: a 2% set, a later data release or a new format
  goes beside it, and the page moves when it is ready; the old one never changes under it.
- **Its own repository, not this one:** 47 MB of tiles would weigh down every clone of the
  site, and rebuilding them is replacing them wholesale.
- **Tiles marked binary** (`.gitattributes`, `*.bin binary`): this machine converts line
  endings, and git took two tiles for text (they hold no zero byte). Nothing was changed
  going in, but a tile with a carriage return in it would have been, and checking one out
  on Windows would have been. Marked before the first push, so no tile was ever stored
  wrong.
- **Credited** as ESA asks, in the repository's README and the tab's Sources: Gaia data
  are CC BY-SA 3.0 IGO, and the tiles, made from them, are shared under the same licence.
- **The service worker leaves them alone** (`sw.js`): cache-first would have kept every
  tile a visitor saw, up to 47 MB, until the next push. The browser's own cache has them
  (GitHub Pages: ten minutes). The worker is not registered on localhost
  (`scripts/offline.js`), so this is checked on the live site, not in the preview.
- **`npm run dev` serves the data repositories** from the folders beside this one, at the
  same paths (`/rubin-data/`, `/gaia-stars/`), so the preview needs no `?digest=` or
  `?stars=` when they are checked out there.
- **Out of preview:** the places are "Galactic block" and "Galactic neighborhood"; Show has
  "Gaia's stars"; "AU rings" became "Distance rings", since past the street they are in
  light years; and the map's own description says what the stars are and what they leave
  out.

To rebuild them: `npm run gaiastars:fetch` and `npm run gaiastars` (above), then copy
`tools/gaiastars/out/<max-pc>pc/` into a new folder of `../gaia-stars/`, push that, and
point `STARS_ROOT` at it.

Pointing at a star in the whole Neighborhood checks every star of the tiles under the
pointer: about 10 ms for its 221,000, brightness tested before anything is projected.

Still to do: a note in the picture of where Gaia's 1% stars end.


## The Rubin tab (`rubin/rubin.html`, `rubin/rubin.js`, `js/rubinview.js`)

"Rubin" is a placeholder name; the owner may rename the tab. The sections were approved by
the owner (2026-10-02): a status line, then likely shaped by gravity, worth watching,
where they are now (a map), what changed this month, could be large if dark, how it works
(a chart), and sources. Latest month only, for now.

- **Cards show only for objects the reader picks** (the owner's change, 2026-10-02: a card
  per object took up too much of the page). Each card section has toggle chips, one per
  object, with Select all and Clear. A section with more than `FILTER_FROM` (24) objects
  also gets a filter box, and a long chip list scrolls in its own box. Clicking an object
  on the map, or its name in the map's table, toggles its card and scrolls to it (an
  instant jump under reduced motion). All of these toggle one shared selection, keyed by
  designation via `data-object`, so a chip, its map mark and its table row cannot
  disagree. Selected marks get a bright ring, and a selected chip fills solid, so it
  reads by fill as well as colour. Cards are built once, on first selection, and kept, so
  an opened flag explanation stays open. Nothing is selected on arrival.

- **Data from the same origin, never a third party.** The tab reads
  `/rubin-data/digest/latest.json` and `/rubin-data/changes/<month>.json`. That is the
  `rubin-data` repo published with GitHub Pages, served from developerkaleb.github.io
  beside this site. The first plan was raw.githubusercontent.com, which would have broken
  "The site loads nothing from anywhere else": a third party seeing every visitor. The
  service worker fetches `/rubin-data/` network-first, because it has no ?v= stamp and
  cache-first would pin an old digest. rubin.js also keeps the last digest in
  localStorage for offline visits. `tests/rubin` fails if the URL stops being
  same-origin. **This needs GitHub Pages switched on for rubin-data.**
- **The chart** is the chance of having been shaped by gravity against diameter (log
  scale). It shows both readings, the 80% line, the two cutoffs labelled directly, and
  the calibration bodies as dots: rounded along the top, irregular along the bottom.
  A crosshair shows both readings at any diameter.
- **The map** shows passes (filled circle), disputed passes (hollow circle) and watched
  objects (diamond, in the third colour) seen from above, with the Sun at the centre,
  rings every 50 AU and the planets' orbits.
- **Both have a legend, a table view, 24px hover and focus targets, and the same details
  on keyboard focus.** Data reaches the DOM through textContent only.
- **Colours** (`RUBIN_COLORS`, js/rubincolors.js, mirrored in style.css and asserted in
  tests/contrast) clear 4.5:1 worst-case on the page brown, and the three series are
  pairwise distinguishable. On the dataviz skill's validator they pass CVD separation
  (12.3 all-pairs), the normal-vision floor (18.2) and chroma. They deliberately exceed
  its lightness band (0.48-0.67 for dark mode), which assumes a near-black surface:
  inside it, every candidate fell below the site's 4.5:1 on this brown, and the site's
  rule wins.
- **Displayed sizes are capped estimates.** A size shown from brightness uses the
  weighted median albedo of objects within 1 magnitude (`SIZE_WIDTH`). Uncapped, the
  bright end takes in dark albedos and made Eris, from H alone, about 6,500 km instead
  of 2,326. The filter's verdicts keep the uncapped average, which only matters for
  objects that pass anyway.
- **Preview locally** with `npm run dev`, then
  `/PortfolioWebPage/rubin/rubin.html?digest=dev-digest.json&changes=dev-changes.json`.
  The dev files are rebuilt from a scratch collector run and are git-ignored.

### The confirmation run (2026-10-02)

The second live run, after the four fixes: 13m17s and 92 requests. Fink completed (3,430
asked, detections for 151, 53 names Fink did not recognise, 0 batches skipped, 0
unpackable). 43 objects passed, Salacia among them at 984 km measured, and 2026 RY158
dropped off the watch list as an uncertain orbit. Leleakuhonua also dropped off: its
occultation-measured albedo (0.21) makes it about 220 km, which settles the
large-if-dark question.

- **Orbit uncertainty is common**, not a threshold error: 3,161 TNOs (43%) have orbits
  from less than a year of observations, and a quarter from under 43 days. These are
  mostly recent survey discoveries. Among H <= 6, about 24% are flagged.
- **Catalogue H looks too bright.** All 9 objects with Rubin photometry came out
  0.16-0.39 mag fainter than JPL's catalogue H (mean about 0.3), never brighter. For
  Gonggong, the published 2.34 sides with Rubin's 2.17 over the catalogue's 1.82. If
  this holds as more objects get Rubin data, the catalogue-H objects (most of them) are
  judged a little generously, and a measured offset could correct them. Revisit with
  more data before acting.

### Who discovered it (MPC), and what the setup cannot see

- **Discovery circumstances come from the MPC's observations API** (`get-obs`). Each
  object's discovery observation is the one with an asterisk in column 13 of the
  80-column format, with the date in columns 16-32 and the observatory code in 78-80.
  Gonggong comes out as Palomar (675), 2007-07-17. **Rubin's code is X05**, "Simonyi
  Survey Telescope, Rubin Observatory", confirmed against the MPC's obscodes API, so
  "found by Rubin" means the discovery observation is X05. JPL's query API has no
  discovery fields.
- **The API is one object per request and returns the whole observation history**, so it
  is used sparingly. Only objects in the digest are asked about, never all 7,296. Each is
  asked once and kept in rubin-data's `discovery.json`, because discovery never changes.
  At most `DISCOVERY_PER_RUN` (40) are asked per weekly run, most interesting first, so
  the first backfill of about 376 spreads over ten weekly runs. An object the MPC cannot
  answer for is tried again the next month, not every week. Observatory names are asked
  once per code. The counts therefore grow run by run during the backfill (38, then 77, then 116
  after the first three runs on 2026-10-02, with 7 found by Rubin), and "found by Rubin"
  rises with them. That is the queue being worked through, not answers changing; a known
  object is never asked again.
- **It wants a GET with a JSON body**, and refuses POST (405). Node's fetch refuses a body
  on a GET, so `liveFetch` in tools/rubin-collect.mjs sends those through node:https,
  streamed into a standard Response so the courtesy layer's size cap and timeout still
  apply. Checked live against Gonggong through the real code path.
- **What the setup is not sensitive to.** Everything starts from JPL's TNO list, so:
  (1) Rubin detections not yet linked into an orbit are invisible, and could not be
  sized anyway, having no distance. That was out of scope from the start. (2) Objects
  designated but not yet at JPL are a short gap, about a day. (3) Objects JPL does not
  class as TNO (centaurs, comets) are outside the query. (4) Objects whose names Fink
  cannot resolve are still assessed, on catalogue H. The setup notices Rubin's finds
  once they have an orbit and a designation.

## Rubin is the source of truth (owner's direction, 2026-10-02)

Rubin runs for at least ten years, and the tab treats it as the source of truth, as far
as possible. JPL and the others are validation and fallback. The owner chose to keep
objects Rubin has not yet measured, labelled "Not yet confirmed by Rubin", and to use
Rubin's predicted positions and velocities as its view of the orbit.

| | Source of truth | Validation / fallback |
|---|---|---|
| Brightness (H) | Rubin's photometry, where Rubin has measured it | JPL catalogue H, labelled, with a recorded difference |
| Orbit, where it is now | Rubin's own position and velocity at its latest detection | JPL's elements, kept beside Rubin's for the cross-check |
| Who is seen | Rubin's monthly list (Fink SSoFT, 3 columns, ~750 KB) | JPL's class says which objects are distant, since Rubin can't yet |
| Discovery | MPC, where Rubin is X05 | - |
| Measured size | Unchanged: thermal and occultation measure the diameter itself, and the albedo is derived from it. Rubin's H does not override a measured diameter. | |

- **Rubin's orbit records** (`r:helio_x/y/z`, `r:helio_vx/vy/vz` in each detection) are
  in AU and km/s in the equatorial frame (ICRS). They were checked against JPL for
  Gonggong: 0.0007 AU in position and 0.0005 km/s in velocity. `rubinState` turns the
  latest record into elements (`elementsFromState`). For Gonggong that gives a = 66.871
  against JPL's 66.867. These are Rubin's own predictions, from the MPC orbit its
  observations feed into, not an independent fit. Orbits fitted from Rubin's sky
  positions alone are a later step, once arcs span several seasons.
- **Orbit quality** for the `uncertainOrbit` flag still comes from the MPC's U and arc,
  because Rubin's state vector inherits that orbit's reliability. Rubin's own observing
  span is shown separately.
- **The catalogue offset.** Over the 50 objects Rubin had measured, its H runs 0.35 mag
  fainter than JPL's catalogue (median, range -0.07 to +0.81). The brightness
  cross-check is judged against that median, measured afresh each month once at least 10
  objects are available (`catalogueOffset`). Otherwise it would flag the catalogue's
  general bias as individual disagreements: raw, 9 of 50 crossed 0.5 mag, and after the
  offset none do. The offset is recorded in each digest (`catalogue`) and stated on the
  tab, because over ten years it becomes a finding in its own right.
- **`jplDisagrees`** (kind `validation`) is raised when Rubin and JPL differ beyond
  `VALIDATION`: H by 0.5 mag beyond the offset, distance now by 0.1 AU, semi-major axis
  by 5%, or inclination by 1 degree.

### Gentleness, revised the same day

On 2026-10-02 the full monthly collection ran three times (two test runs and the first
live run): about 250 Fink requests in a day, each run sequential with 5 s gaps. That was
setup only. From now on:
- **Rubin's list first.** One ~750 KB request a month says which objects Rubin has seen,
  and only those go to Fink for detections. In the confirmation run, 151 of 3,430 bright
  TNOs had any detections, so this takes a Fink month from about 88 requests to about 5.
  The seen TNOs are kept in `inputs/<month>/rubin-seen.json`, so quiet weeks reuse them.
- **Names Fink's lookup failed on are left alone for 3 months** (`fink-unresolved.json`).
  Each one would otherwise cost an extra batch request every month.
- **No usage guidance has been published by Fink.** The limits are ours. The owner may
  email the Fink team later to ask what pattern they prefer.

### Map zoom, real planets, and a landscape that copes with a growing page (2026-10-02)

- **The planets are where they really are** on the digest's date (`js/planets.js`): JPL's
  "Approximate Positions of the Planets" (Standish), Table 1, elements and rates per
  century, mean ecliptic J2000, valid 1800-2050, so through the survey. Against JPL
  Horizons on 2026-10-02, Jupiter is within 0.024 degrees and 0.002 AU, and Neptune
  within 0.008 degrees and 0.001 AU. That is recorded in tests/rubin/mapzoom.test.js.
  Each planet's orbit is drawn as its real ellipse, sampled in mean anomaly. A planet is
  drawn once its orbit is 6 px across on screen and labelled at 26 px, so at the whole
  map the inner planets do not pile up on the Sun. Planets are context, in the muted
  colour, with no new series colour.
- **Zoom** is a view (pixels per AU, centre in AU) and everything is redrawn from it, so
  marks keep their size. From the whole map to 400x (about Mercury's orbit). Zooming
  holds the point under the pointer still, and zooming fully out re-centres on the Sun.
  Distance rings re-space to round numbers, about four across the view. Controls: + / -
  / Whole map, a two-finger pinch, Ctrl + scroll (a laptop trackpad pinch arrives this
  way), a double-click to zoom in, and drag to pan. Plain scrolling stays the page's,
  so the map never traps it. At the whole map a finger drag scrolls the page
  (`touch-action: pan-y`); zoomed in, it pans the map. A press that moves under 4 px is
  a click (it toggles a card) and one that moves further is a drag, whose click is
  swallowed. A double-click on an object does not zoom. The maths (`initialView`,
  `zoomAt`, `panBy`, `toScreen`, `toWorld`, `ringSpacing`) is pure and tested.
- **The landscape is built in chunks and never shrunk** (`BUILD_CHUNK_ROWS`, 500 rows =
  3,000 px, in scripts/stream.js). The owner worried about the stream once pages could
  grow on every click. Correctness was already safe, because no row depends on page
  length. Cost was the problem: every height change rebuilt the whole landscape, about
  250 ms at 7,000 px and over a second at 45,000 px, so each card toggle stuttered. Now
  it rebuilds only when the page outgrows its spare length or the width changes. A
  shorter page clips the longer build, which #landscape already does. A short page such
  as the homepage now builds 3,000 px up front, about 40 ms more at first paint.

### Rubin's observing status and the next update (`js/rubinstatus.js`)

The tab says whether Rubin is observing, and when the page and its Rubin data next
change. Both sources were the owner's choice (2026-10-02):
- **Detected:** Fink's nightly alert counts (`/api/v1/statistics`, the year's
  `f:night,f:alerts`, about 4 KB, one request a run). Rubin observes at every phase of the
  Moon, so `OFF_SKY_NIGHTS` (4) quiet nights in a row count as off-sky. The counts cannot
  say why, or for how long.
- **Announced:** `maintenance.json` in rubin-data, hand-edited from Rubin's forum. It
  gives the reason and, when known, the end. Its format is in the rubin-data README.
- **Rubin's forum moved** from community.lsst.org to www.rubin.community (301 redirects).
- **What it found on day one:** Fink has no Rubin alerts after the night of 14 July 2026.
  The forum explains it. A major winter storm was announced on 15 July, with evacuation
  and up to 3 m of snow on Cerro Pachon, and the road and power were damaged. Recovery
  followed, then planned "pre-storm" maintenance from 14 September (camera
  refrigeration). As of 25 September Rubin was still off-sky, expecting "a matter of a
  few weeks". rubin-data's maintenance.json was seeded with one window from 2026-07-15,
  no end.
- **The schedule:** the collector is set for every Monday at 06:00 UTC, so the page
  refreshes weekly. GitHub starts it late (9 to 19 hours in the six runs to 2026-12-28),
  so the page says "usually by evening (UTC)", not an hour, and names today's run
  until its data arrives or 24 hours pass (`awaitedRun`). New Rubin data arrives with the
  first run that is in a month not yet pulled **and** comes after Rubin has sent alerts since the last pull (`shouldPullFink`, with
  `state.lastPullNight`). So no Fink requests are made while Rubin is off-sky, and data
  arrives within a week of its return. The tab shows a date for it only when an end is
  announced. The notice is worked out when the page is viewed, so the night count and
  the next run are always current.
- **A quiet week is three small requests:** JPL's count, Fink's nightly counts, and the
  forum's News list.
- **Rubin's return closes an open-ended window** (`closeWindows`). A window in
  maintenance.json with no end would otherwise count as active for ever, and the notice
  would go on saying Rubin was in maintenance after it had come back. The first night
  with alerts after a window's start ends it the night before (`closedBy: "alerts"`). An
  end entered by hand is respected. For `RETURNED_DAYS` (21) afterwards, the notice says
  when Rubin returned. Detection lags by up to a week, the same as the data.
- **The latest status post** comes from the forum's News category as JSON
  (www.rubin.community/c/news/7.json, a Discourse forum). The newest unpinned post whose
  title matches `STATUS_TITLE` (Summit technical progress, Operations Update, Observatory
  Status, recovery, storm, downtime, maintenance) becomes the notice's link. Nothing is
  read from the prose, so no date can be misread. The fallback is the window's own link.
  **Renamed posts (owner, 2026-11-27):** back on sky, Rubin titled its posts "LSST weekly
  update", "Rubin Status November 17", "Rubin is back to the LSST", so the page went on
  showing 23 October's "Summit technical progress" for a month. `STATUS_TITLE` now also
  takes weekly update, status, back on sky and back to the LSST; and as a safety net for
  the next rename, if Rubin's newest news post is more than `NEWER_NEWS_DAYS` (14) newer
  than the post found, the notice adds "Rubin has posted newer news since, most recently
  on ...: see Rubin's news", linking the News page (owner chose this over a fixed list
  alone, or showing the newest news whatever it is).
- **The last pull, for data from before it was recorded.** The first live run pulled
  Fink before `state.lastPullNight` existed, so the next month would have pulled with
  "history unknown" even with nothing new. A run with `finkFetchedMonth` but no
  `lastPullNight` fills it in as the night before the stored detections were fetched
  (`pullNightFrom`): everything earlier was already in Fink. It is not taken from the latest
  stored detection, because none of our objects need have been seen on Rubin's last
  night, and a test caught that first version pulling anyway.
- **GitHub disables scheduled workflows** in public repos after 60 days without commits.
  rubin-data commits every week (state.json records each run), so a long maintenance
  period does not stop the schedule.

### The map flattens height (2026-10-02)

The map is seen from above the plane of Earth's orbit, so it shows distance along that
plane. The owner noticed 2014 UN225 labelled 43.7 AU but drawn between the 20 and 30 AU
rings. Its orbit is tilted 53 degrees and it is near the top of it: 26.3 AU along the
plane, 34.9 AU below it. 2015 BP519 is similar (37% shorter on the map), and a few others
are 22-26% shorter. The tooltip and the map's table now give both, once an object is
`PLANE_NOTE_AU` (1 AU) or more out of the plane (`planeText`). The collector records
`now.z` from 2026-10-05. Before that only the height's size is known, so the text says
"out of it" rather than above or below. The owner wants a side (edge-on) view later; it
is not a priority.

### What the site calls a planet (owner's stance, 2026-10-02)

A standing rule for all copy: the site passively holds that anything gravitationally
rounded, with a surface, and without fusion in its core is a planet. So Pluto, Eris and
the Rubin tab's passes are planets, and the four giants are deliberately not (no
surface; the owner has no name for them yet). "Passively" means the site uses the words
and never argues the point. So: no "dwarf planet" in visible copy (paper titles in
citations stay as published); the eight bodies on the map are "the IAU's eight
planets", attributed rather than endorsed; and "the plane of the planets" is "the plane
of Earth's orbit", which is also the accurate name for the ecliptic frame the orbits
use. The section headings still say "shaped by their own gravity", because that is
what is measured.

**Tundrs (owner's term, 2026-10-02).** The four giants are *tundrs*: Jupiter and Saturn
are Hydrogen Tundrs, Uranus and Neptune Water Tundrs. *Tundr* is Old Norse for tinder,
"ready but never lit" - chosen from a list of fire words; the dialog adds that they never
nearly were stars, because "failed star" is the phrase scientists push back on. The
qualifiers name what each is mostly made of, never where it formed: the owner rejected
gas/ice because "ice" describes ingredients by the form they took in the cold, the same
location-dependence they object to in the popular definition of planet. The map's legend,
hover details and caption use the words. Wherever "tundr" appears it is a button
(`tundrWord` in rubin/rubin.js) opening the `#rubin-tundr` dialog in rubin/rubin.html,
written in the site's voice (owner's choice). A click on a giant on the map first opened it too; since the known-world cards, it shows the giant's card instead, whose "tundr" opens the dialog.
The giants keep the planets' dot (owner's choice), so no new colour needed checking.
Which body is which lives in `TUNDRS` in js/rubinview.js. How much of the water tundrs is
water rather than rock is unsettled, and the dialog says so.

**Named objects are labelled on the map (2026-10-02).** The owner noticed Pluto looked
missing: it was plotted, but only planets had name labels, so under the site's stance the
map named Mercury and not Pluto. Now every object with a proper name (`properName`) is
labelled when there is room. `placeLabels` in js/rubinview.js keeps labels greedily in
priority order (planets and tundrs first, then largest size), dropping any that would
overlap a kept label or leave the map; zooming in spreads the dots and more names appear.
Designation-only objects are not labelled. The label box is estimated (12px text, ~7px a
character), not measured, so the rule stays pure and testable.

### NASA's images on the cards (2026-10-02)

The owner asked for a link to every NASA image of each object. NASA has no such page:
its image library is a free-text search that mixes real pictures with artist's concepts
(Eris returned 2 results, one a painting; Quaoar's only result was a Sedna size-comparison
artwork), and Photojournal's target filter covers few of these objects. Of the passes,
only Pluto has close-up images. So, by the owner's choice, cards carry a **checked list**,
`NASA_IMAGES` in js/rubinview.js, keyed by designation: Pluto (NASA's Pluto page, which
links its New Horizons gallery), Eris and Dysnomia, Sedna, Makemake and its moon, Gonggong
and its moon (all Hubble), and Quaoar (New Horizons, 2016). Every other card says "None
released by NASA yet". Haumea, Orcus, Varda and Salacia have telescope images, but none
NASA released, so they are left out. Researched with 13 one-off, spaced searches of
images-api.nasa.gov and a load check of each link. Add an entry by hand when NASA
releases a new image; nothing fetches this automatically.

### The known worlds get cards (2026-10-02)

The owner wanted NASA's images for the planets as well, which meant cards for them. By the
owner's choices: all eight (planets and tundrs), in their own "Known worlds" row at the top
of the gravity section (renamed "Shaped by their own gravity", with Rubin's objects below
under "Likely, from Rubin's data"), and a click on any of them on the map shows its card,
like every other object. `KNOWN_WORLDS` / `knownWorlds` in js/rubinview.js: measured
equatorial diameters from NASA's Planetary Fact Sheet (the tundrs' at the 1-bar level),
distance from the Sun on the digest's date (js/planets.js), discovery for Uranus and
Neptune, and science.nasa.gov/<name>/ for images (each checked to load). Their designations
are `world:<Name>`, which no minor planet's can clash with. `buildPicker` takes a
`group` so one section can hold two pickers.

### Implausibly bright objects (2026-10-05)

The owner ran the numbers past Gemini, which balked at 2026 RY158. Vetting (5 one-off
requests): JPL lists H 4.06 on the MPC's orbit from 19 observations over 11 days (10-21
Sept 2026), condition code 7, no uncertainties, 1.07" RMS; a 435 AU, e 0.975, i 95 degree
orbit. The MPC knows the designation (K26RF8Y) but get-obs returned no observations, so the
observed magnitudes could not be checked. Our maths reproduces JPL's numbers correctly:
H 4.06 at 13.6 AU means V 15.8 at discovery - only 1.4 mag fainter than Pluto, which
surveys would have found decades ago. The likely story: an 11-day arc cannot fix distance,
the fit chose a far orbit, and H (and so the ~1000 km size) came from that distance.
Note that V on the tab is our prediction from JPL's H and orbit, not a measurement.

The owner chose a brightness sanity check over a minimum arc. `implausiblyBright`
(js/verdict.js, `IMPLAUSIBLE_V` = 19): an object with an uncertain orbit predicted
brighter than V 19 is flagged, never passes, is not counted as large-if-dark or a near
miss, and `sections` leaves it off every list. It stays in the digest with the flag, so
the record shows why. Gaia covers the whole sky to about 20.7 and Pan-STARRS and Catalina
go fainter, so 19 leaves a margin. Re-assessing all 7,296 catalogue objects offline on
2026-10-05 flagged only RY158; the next brightest uncertain orbit was V 21.4.

### Known worlds, read literally (2026-10-05)

The owner reads "Known worlds" literally: every body known to be shaped by its gravity, not
only the planets and tundrs. The test is the calibration list's own evidence
(js/equilibrium.js): bodies marked `shaped: 'yes'` other than moons - Pluto, Eris,
Haumea, Makemake, Quaoar and Ceres (`KNOWN_SHAPES`). Moons (17 icy ones in the list, plus
the Moon and Io) are left for a later step, by the owner's choice. The five from the digest
move up from the likely row (owner's choice) and keep their full Rubin cards, with a
"Planet" line like the planets' cards; `sections` returns them as `known`, `mapData`
still draws them. Bodies the list calls uncertain (Gonggong, Sedna, Orcus...) stay likely.
Ceres is not a TNO, so it is not in the digest: it is a world card like the planets, placed
on the map from JPL's orbit recorded on 2026-10-05 (`CERES_ELEMENTS`, two-body;
`worldsOn`), labelled once zoomed in as the planets are. Its size is the mean diameter
(939.4 km, Dawn), the planets' the equatorial one. The row runs outward from the Sun
(`knownRow`).

On the same day the owner removed the tundr cards' aside "no surface, so not a planet here":
asides that justify the site's terms read as defensive. State the terms plainly; the tundr
dialog is the one place the reasoning lives.

**Earth's moon is Luna (owner, 2026-10-05).** "Moon" + "Planet" read awkwardly on its card. To the
owner a moon is what a body does (orbits a planet) and a planet what it is, so a moon can be both;
"Luna" is its name, as Titan and Io are theirs. Its image link keeps NASA's name for the page
("NASA's Moon page"). In js/moons.js the key is `Luna`.

**Round moons join Known worlds (2026-10-05).** Planets by the owner's definition.
`KNOWN_MOONS` in js/rubinview.js: the calibration list's 17 shaped moons plus the Moon and
Io (rocky, so absent from that icy list, but certainly round); a test keeps the list in step
with the calibration. Each card gives mean diameter, what it orbits, distance from the Sun
(its parent's), discovery as usually credited, and its NASA page (all 19 checked to load on
2026-10-05; Jupiter's moons live under /jupiter/jupiter-moons/). Each follows its parent in
the row, innermost first, so the row is 33 long and gets the name filter. Moons have no map
mark: at the map's scale a moon sits on its parent.

### Moons on the map (2026-10-05)

The owner wanted each round moon visible once zoomed in far enough. Two things made it work:

- **Zoom.** `MAP_ZOOM.max` went from 400 to 50,000. At 400x the Moon is about a pixel from
  Earth and Charon nothing; moons are drawn once their orbit is `MOON_DRAW_PX` (8 px) across
  on screen, which is about 490x for Callisto, 2,400x for the Moon and 47,000x for Charon.
  The distance rings stay centred on the Sun, so at that zoom none is in view.
- **Where they are.** The map shows everything where it really is on the digest's date, and
  moons move fast (Io laps Jupiter in 1.8 days). By the owner's choice the orbits were
  recorded once, not asked for every week: `tools/moon-orbits.mjs` (`npm run moons`) made
  one Horizons request per moon, 5 s apart, for its position and velocity from its parent on
  2026-10-05 and a year later. js/moons.js turns that into a circle (radius, plane, direction,
  and the mean period that joins the two dates); the number of whole turns in between is
  settled with each moon's known period - an osculating period picked the wrong count for
  Io, Mimas, Enceladus and Titan. Checked on 2026-04-05, a date the fit never saw (recorded in
  tests/moons/fixtures.js): within 1.2 degrees for most, 5-7 degrees for Mimas (its slow
  resonance with Tethys), Titan and Iapetus (eccentric orbits). The Moon is too disturbed by
  the Sun for a circle; it uses the standard low-precision lunar series (within 0.3 degrees on
  all three dates). Errors grow slowly; rerun the tool every few years.

A moon's dot works like any other: a click shows its card. Charon is drawn around the
digest's Pluto, so it waits until Pluto is in the digest.

**Yearly moon refit (owner, 2026-10-05).** The scheduled collector refits every moon once the
fit in use is a year old (`moonsDue`, `MOON_REFIT_DAYS` = 365): one Horizons request per moon
(18, through the courtesy layer, so 5 s apart, once a year), the same three dates as the tool
(`moonFitTimes`). `fitMoons` refuses the whole refit if any moon is missing or misses its
held-back check by more than `MOON_FIT_LIMIT_DEG` (10 degrees; the worst today is 6.8), and the
previous fit stays. A good refit is saved as rubin-data's moons.json and carried in the digest
as `digest.moons` ({ epoch, orbits }); the map uses it, falling back to the fit built into
js/moons.js for older digests. Yearly is ample: Titan's and Iapetus's error comes from
eccentricity and does not grow, and the rest drift by a degree or two a year. Luna is never
refitted. `npm run moons` now shares the same code and only updates the built-in fallback.
The dry run answers Horizons from tests/moons/fixtures.js whatever dates are asked.

### Too bright for Rubin (2026-10-05)

The owner asked whether Rubin sees the round moons. It does not usefully: they are far brighter
than a visit can measure, sit in their planets' glare, and (Charon) are closer to their parent
than the seeing; and Fink matches by MPC designation, which planetary moons lack. So moon cards
carry no Rubin line - a permanent "not seen" would mislead, and an explanation would be the
kind of aside the owner rejects.

Pluto raised the same question. Rubin's saturation, as published: r 15.8 for a 15 s exposure in
0.7" seeing (LSST Science Book, ch. 3; u 14.7, g 15.7, i 15.8, z 15.3, y 13.9), about 0.7-0.8 mag
fainter for the single 30 s exposures Rubin now takes (arXiv:2111.10172), so about 16.5 - all
pre-LSSTCam estimates (Rubin forum "Saturation limits", 2026-09-24), varying with seeing. Rubin's
alerts can still carry saturated detections (flagged, from one saturated pixel up), so the risk
was the collector preferring clipped Rubin photometry for Pluto.

`RUBIN_SATURATION` (js/orbit.js, r 16, between the two figures) and `tooBrightForRubin`: an
object predicted brighter keeps its catalogue H whatever Rubin reports (`choosePhotometry` takes
the run's `jd`), its entry records `rubin.tooBright`, and its card says "Too bright for Rubin to
measure" instead of "Rubin's measurements not yet public". The card also works it out from `now.V`, so
older digests say it too. Only Pluto (r ~14.7) is caught; Makemake and Haumea (~16.7-16.9) are
just clear and may saturate in poor seeing. Revisit the limit once Rubin publishes measured
values.

### Fallback broker: ALeRCE's TAP service (researched 2026-10-05; nothing built)

Every broker gets the same Rubin alert stream, so a second broker adds no measurements, only
load; Fink stays the one source. If Fink goes down or changes its API, the fallback is
**ALeRCE's TAP service** (`https://tap.alerce.online/tap`, IVOA TAP/ADQL, sync endpoint
`/tap/sync`, no account). ALeRCE staff said on the Rubin forum (19 Aug 2026) that its Python
client and REST API do not support Solar System queries - TAP only. Its direct database access
is being retired (frozen 7 July 2026, off around October 2026), so TAP is the supported path.

Checked with one metadata query (TAP_SCHEMA.columns) on 2026-10-05:
- `alerce_tap.lsst_ss_detection`: `measurement_id`, `ssobjectid`, `designation`, phase angle,
  helio/topo range and range rate, and `helio_x/y/z`, `helio_vx/vy/vz` - the same
  Rubin-predicted state the site takes from Fink (`r:helio_*`) as Rubin's orbit.
- `alerce_tap.lsst_ss_object`: per-object, per band `<band>_h`, `_herr`, `_g12`, `_nobs`,
  `_slope_fit_failed`, plus `arc`, `nobs`, `firstobservationmjdtai` - Rubin's own phase fits
  (Fink's SSoFT fits fail for TNOs; whether these do is unchecked).
- `alerce_tap.lsst_mpc_orbits`: MPC orbits by `designation` / packed provisional designation.
- Fluxes per detection would come from `alerce_tap.lsst_detection`, joined on `measurement_id`
  (not inspected).

One ADQL query can ask about a whole list of designations (`WHERE designation IN (...)`), so a
fallback stays a handful of requests a month. What ALeRCE lacks is Fink's monthly list of
objects Rubin has seen and its nightly alert counts: `lsst_ss_object` could stand in for the
first; the observing notice would fall back to maintenance.json alone. The others, as of
2026-10: Lasair stores Rubin's Solar System tables but has built nothing on them and needs a
token; ANTARES looks up by Rubin's ssObjectId only, not designation; Babamul is invitation-only;
AMPEL runs user code; Pitt-Google needs a Google Cloud account.

### The tab is "The Solar System" (owner, 2026-10-05)

Renamed from the placeholder "Rubin": it is built to capture Rubin data but is not only about
Rubin (planets, tundrs, moons, JPL and NASA sources). Only the visible name changed - the nav
label and the page title. The path (rubin/rubin.html), ids (#nav-rubin, .rubin-*), modules,
tests and the rubin-data repo keep "rubin", like the games' internal names (CLAUDE.md), so no
link, route or test moves.

### The map is wider than the column (owner, 2026-10-05)

The owner wanted the map's importance shown by size: at least a quarter wider than the text.
It is 750px (125% of the 600px column), reaching about 75px into each margin, with the page
colour behind it so the stream and forest stop cleanly at its edges (owner's choice over
letting the landscape show through). It is centred with `left: 50%` and a transform, since a
block wider than its container cannot centre with auto margins, and being positioned it paints
over #landscape (which has no z-index). On narrower screens it is the screen's width less 16px
each side. The drawing is made at the size shown (`mapSizeFor`, measured once when drawn), not
stretched from the old fixed 440 units, so labels stay 12px; the legend, controls and caption
stay column-width.

**Revised the same day: a soft vignette, not black.** Pure black was too harsh on the eyes. Of four
options (vignette, warm near-black, night navy, brown with a frame), the owner chose the vignette:
`RUBIN_COLORS.space` is now #17120e, a warm near-black in the page's own hue, solid to 70% of the
radius (60%, then 80%, then 70% the same day at the owner's requests), then easing into the brown along
a smoothstep curve in six in-between stops evenly spaced over the outer 30%, rather than a straight blend and fading to the page brown at the map's edges (`radial-gradient`, closest-side), so there is no
hard square edge. Every read colour passes on both ends of the fade (worst case on #17120e: text 14.3,
evidence 8.1, grundy 7.9, watch 13.4; the brown end is the page, already asserted). The paragraph
below is the first version.

**The map's background is black (owner, 2026-10-05).** The page brown behind the map read as
more page; black reads as space. `RUBIN_COLORS.space` (#000000) is the map's background, and
the rings round filled marks and the fill of hollow ones use it on the map (`mark(..., ground)`),
while legend swatches, which sit on the page, keep the brown. Every read colour gains contrast
on black (worst case: text 16.3:1, evidence 9.2:1, watch 15.2:1); tests/contrast now asserts
them against space as well as the page. The grid rings rise from 1.6:1 to 2.7:1, so they show a
little more.

### Fun facts on the Known worlds (2026-10-05)

The owner asked for a fun fact per known object, unusual enough to surprise someone who knows
these bodies, with a small source link (owner's choices: the 33 Known worlds only; link shown).
js/funfacts.js holds them by card name; each card shows "Fun fact:" under its facts with
"Source: <name>". Every fact was checked against its linked page on 2026-10-05, preferring
NASA, ESA, NOAA, journals and the Planetary Society; three cite Wikipedia (Tethys's density,
Flamsteed's 34 Tauri, Messina Chasmata). Two first choices were swapped because a good source
did not support them: Triton's future break-up (NASA's page does not say it; geysers at -235 C
instead) and Tethys's trojans (NASA's page covers Dione's; Dione got that fact). Common facts
were avoided on purpose (Saturn floating, Venus's day longer than its year). Tests check every
Known world has one, each fits a card (170 characters), and none says "dwarf planet".

### "Rubin's measurements not yet public" (owner, 2026-11-09)

The card label for objects without Rubin photometry was "Not yet confirmed by Rubin". It read
wrong on 2026 ED138, which Rubin itself discovered (MPC station X05, 2026-03-04): the owner
asked how Rubin could not have confirmed its own find. The label only ever meant that no Rubin
measurements had reached the public data the tab reads (Fink), so it now says that. Nothing
else changed: `rubin.confirmed` and the counts keep their names.

Why ED138 has no Fink detections, checked 2026-11-09 (not a collector gap):
- Fink looks names up with IMCCE's Quaero. Quaero returns nothing for 2026 ED138 or 2026
  EE138 (it does know 2026 EA2), so Fink rejects both names and cannot link alerts to them.
- Neither is on Fink's Rubin list (62,780 objects, only 110 with 2026 designations).
- The collector loses no history: Fink's sso endpoint returns every detection each time, and
  the November fetch went back to 2026-05-22. ED138's discovery images are from March, before
  any Rubin detection Fink holds, so they reached the MPC by Rubin's own route, not alerts.
Once Quaero ingests the designation, Fink should start linking it; the monthly list will
then pick it up with no change here.

Superseded 2026-11-11: the name lookup is not the real reason, and waiting would not have
fixed it. See the next section.

### Rubin's measurements by a second route: the Minor Planet Center (owner, 2026-11-11)

The owner asked whether objects Fink has nothing for (2026 ED138 above all) could be reached
by another identifier or another broker. Neither: the fix is a second source.

**Why no broker has them.** Rubin makes an alert only where it has a template image of that
sky to subtract, and in the survey's first year much of the sky has none. ED138 was found in
Rubin's direct-image catalogues, not in alerts (Rubin forum, topics 12877 and 12892; arXiv
2610.38693 section 9.2). Every broker reads the same alert stream, so none has it: a position
search of Fink at ED138's place on 2026-07-11 returned nothing, and it is in neither Fink's
bulk file nor its list. Fink rejects the name too, but that is beside the point. The gap
closes "over months (or at worst a year)" as templates are built. Rubin's own archive holds
the data, for data-rights holders only; its announcement says "Only the MPC observations are
public."

**What works.** The MPC answer the collector already asked for (who discovered each object)
also holds Rubin's observations of it: station X05, with magnitude, band (Lu Lg Lr Li Lz Ly)
and error. They were being thrown away. Now:
- `mpcObsRequest` asks for the table format (ADES_DF) beside the 80-column one;
  `parseRubinObservations` keeps Rubin's rows; `reportedBandH` turns them into H per band
  with distances from the JPL orbit (the rows have none), and the usual `visualH` follows.
- **Order of preference:** alerts (Fink), then the MPC, then the catalogue. Alerts stay first
  because they carry Rubin's own distances, quality flags and orbit. When templates reach
  these objects, Fink takes over with no change here.
- **One count** (the owner's choice): either route makes an object "confirmed by Rubin".
  `rubin.via` is `alerts` or `MPC`, `counts.confirmedViaMpc` says how many came by the
  MPC, and each card's Brightness line names the route. `hSource` reads "Rubin via the MPC:
  ..." and still starts with "Rubin", which is what the rest of the code tests.
- The orbit stays JPL's by this route (it is fitted to those same observations), so
  `orbitFrom` is 'JPL' and the cross-check compares brightness only.
- **Kept in rubin-data's `mpc-rubin.json`**, like discovery.json, so a month the MPC cannot
  be reached uses what was there. Asked again monthly where the MPC has Rubin observations or
  Rubin found the object, every three months otherwise, never again once alerts cover it; at
  most `MPC_PER_RUN` (80) a run, passes first. The first fill of about 390 objects takes
  about five weekly runs. Observations fetched in a run are used in that run: the digest is
  worked out a second time when any changed.

Checked against the live MPC on 2026-11-11: ED138's 30 Rubin observations give H_V 3.07 +-
0.04 (discovery paper 3.19 +- 0.04, MPC 2.93); Gonggong's 51 give 2.27 (published 2.34, from
Fink 2.17); 2026 EE138 4.14; 2025 NE552 4.74 (r only).

**What it does not fix.** The MPC only has what Rubin has reported. On 2026-11-11 it had no
Rubin observations of Eris, Makemake or Sedna and three of Quaoar (July 2025); Fink has none
of them either. Those keep "Rubin's measurements not yet public", which is true.

**Rejected:** the Asteroid Institute's export of every Rubin observation at the MPC
(b612.ai/rubin-mpc-downloads): about 1 GB, and they ask that it not be downloaded routinely.
Other brokers (ALeRCE, Lasair, ANTARES): same alert stream, same gap.

**Fink's name lookup, a smaller fix.** An object Fink rejects in packed form now gets one
request of its own by provisional designation before it is called unresolved: "2002 LM60"
resolves where 50000 did not. It matters little now that only objects on Fink's own list are
asked about (November 2026: 87 asked, none rejected). The 162 names in fink-unresolved.json
date from before that. Fink's API was answering 502 when this was to be tried live, so it is
tested against a fake network only.

## Sunlight on the map, at its real speed (owner, 2026-11-11)

Asked for something on the Solar System tab to inspire awe. When the page opens, a ring of
light leaves the Sun on the map and grows at the true speed of light at the map's true
scale: 499 seconds to Earth, about four hours to Neptune, most of a day to cross the map.
Nothing is sped up; the slowness is the point. The logic is `js/light.js` (pure, no clock:
the page passes the times in), the drawing is `drawLight` in `rubin/rubin.js`.

- **Two rings (owner's choice).** A solid one for light that left when this page opened, and
  a dotted one for light that left when this browser first opened the tab. The first time
  is kept in localStorage under `rubin-first-visit`, in the visitor's browser only, and the
  page says so. Nothing is sent anywhere. With storage blocked there is one ring and no
  mention of remembering. The second ring appears once the older light has a minute's lead.
- **The ruler under the map.** (Since 2026-11-13 it runs on to Alpha Centauri and is no
  longer hidden from screen readers: see "The ruler runs to Alpha Centauri" below.) The map is about a hundred AU across and a week-old ring is
  over a thousand AU out, so both lights are also marked on a logarithmic ruler from
  0.001 AU to the page's 100,000 AU limit (`SCOPE_AU`), which light takes 1.58 years to
  reach. The first visit's mark is hollow and its ring dotted, so the two are told apart
  without colour. Both use `RUBIN_COLORS.text`; no colour was added.
- **The words carry it.** The rings and ruler are `aria-hidden` decoration; the sentences
  under the map say the same (how long ago it left, how far, what it has passed, what is next, how long to the
  limit) and are not a live region, so a screen reader is not interrupted every tick.
- **Motion.** (Since 2026-11-13 only as often as it would look different: see "The Solar
  System tab's speed" below.) Redrawn four times a second; every ten seconds for a visitor who asked for
  reduced motion; not at all while the tab is hidden. The rings sit on their own layer so
  the marks are not rebuilt under a pointer.
- **"Find the light"** zooms on the Sun until this visit's ring fills about a third of the
  map (in the first minutes the ring is smaller than the Sun's dot on the whole map).
- **Each card has a Sunlight line**: the time from the Sun to the object, and from the
  object back to Earth, which is how old our view of it is. Distances are the true ones
  (x, y, z) on the digest's date. A moon uses its parent's position.
- The ring meets a dot on the map slightly before the sentence says the light reaches that
  object when the object is far out of the plane: the map is a projection, the sentence
  uses the true distance.

## What shaped the far edge? (owner, 2026-11-12)

A section in progress: a weekly record of whether the most distant orbits point the same
way, which is what the case for an unseen planet rests on. The owner wants the tab to show
things before the press does; a headline discovery can only be tied, but a statistic that
drifts as Rubin adds objects is something the tab can show first. The design, with the
owner's answers written into it, is the Claude Doc "The far edge: design for a new Solar
System tab section" (https://claude.ai/artifact/CTnyrXvtggnZN8Trr8U6vt).

Built: the arithmetic and the page's words (`js/faredge.js`), the collector's part, and the
section on the page (`drawFarEdge` in `rubin/rubin.js`), which stays hidden until a digest
carries `farEdge`.

- **The page: a dial, the numbers in sentences, the history, four explanations, the
  published results.** The dial puts each orbit in the direction its long axis points,
  turned as the map is, with the orbit's size on a log scale outward (`DIAL`); the arrow is
  the mean direction and its length is the bunching, so a longer arrow is a tighter herd.
  The ring labels run along 225 degrees, the emptiest side today. The explanations table has
  fixed column shares and a wrapping source link: with the site's usual one-line source
  link the third column was pushed off a phone's screen.
- **Chrome's screenshots through the extension kept timing out on this page** (the map
  redraws four times a second). What worked: headless Edge with `--screenshot`, a tall
  `--window-size` and `--virtual-time-budget=6000`, against `npm run dev` and a preview
  digest passed with `?digest=`.

- **Who counts is fixed and dated (`CUTS`, 2026-11-12), and taken from the papers exactly.**
  Extreme: Brown & Batygin 2021, multi-opposition, 150 < a < 1000 AU, q > 42 AU. Sedna-like:
  Chen et al. 2025, a > 200, q > 60. Wide comparison: a > 150, q > 30. The first draft's
  "250 and 42" matched no paper (it mixed the 2016 and 2021 rules); the trial showed the
  answer swings with the cut (37% against 11%), so they are never tuned. A change restarts
  the history and the digest's notes say so.
- **Orbits about the centre of mass, worked out here.** The catalogue's Sun-centred orbits
  wobble for bodies this far out (Sedna: 544 AU by the catalogue, 506 about the centre of
  mass; 2021 RR205 crosses the 1000 AU cut between the two). `aboutCentre` moves the origin
  using the planets' places (js/planets.js) and masses, and matches JPL Horizons to 0.02 AU
  for six objects (tests/rubin). So the section makes no request at all: it uses the TNO
  list the collector already fetches. The design had planned about 60 Horizons requests a
  week, which the run's budget of 200 could not have spared in an MPC-heavy week.
- **The year found is read from the designation**, not JPL's first observation, which counts
  archive images found afterwards (2012 VP113's first observation is 2007).
- **The bunching test** is the Rayleigh test with Zar's approximation for the chance, checked
  in the tests against 40,000 random draws at five sample sizes. No figure under five
  objects.
- **The digest carries the section** (`digest.farEdge`), so the page needs no second file
  and the offline copy has it. rubin-data keeps `far-edge.json`: the cuts' date, last run's
  extreme group (to name who joins), and the history, which only grows - a week already
  recorded is never recomputed.
- **Honesty rules, held by tests where a test can:** no odds for any explanation; a bunching
  figure never without its count, a chance never without the warning that the test ignores
  where telescopes looked; the hindsight backfill kept apart from the weekly points.
- **Found on the way:** in hindsight the extreme group was most bunched in 2016, the year
  the planet was proposed (0.66, 13 objects), and is 0.38 with today's 18.
- **The standing reservation, not to be forgotten (owner, 2026-11-12):** the test ignores
  where and when telescopes looked, so the bunching figure and its chance are weaker than
  they look. Surveys point at particular patches of sky in particular seasons, and that
  alone can make orbits seem to line up; it is what the two "consistent with random" papers
  argue. The page says so beside every chance, but saying so is not fixing it. This is the
  limit most worth lifting: it needs a model of each survey's pointings and depth (Rubin
  publishes its own, which is the realistic way in), and until then the page must not give
  odds or be read as a rival to the published analyses.
- **Not yet reconciled:** the passing-star paper (Pfalzner et al. 2024) gives backwards
  orbits as 0.15% of trans-Neptunian objects now; JPL's TNO class with trusted orbits gives
  1.0% (39 of 3,892), so the definitions differ. Sedna-like agrees (0.10%, 4 objects). The
  page therefore says the paper counts differently and that what matters is whether the
  shares rise (`sharesText`).

## The Solar System tab's speed (performance review, 2026-11-13)

Measured on the live page before changing anything (one warm load in Chrome, files from
the service worker): the HTML arrived at 0.42 s, the modules came in three rounds ending at
1.23 s, and the digest was not asked for until 1.26 s, arriving at 1.52 s. The wait was a
queue, not a weight. Three changes, none of which alters what a visitor sees:

- **The head says what the page needs.** `rubin.html` has a `modulepreload` line for every
  module its two module scripts import, at any depth, and one inline script that asks for
  the digest before anything else; `rubin.js` takes that answer (`window.rubinEarly`) when
  the address matches and asks itself otherwise. On the local server the digest request
  moved from about 230 ms to about 25 ms after the page, and the modules finished at about
  70 ms instead of 205.
  - `<link rel="preload" as="fetch">` was the obvious tool and was not used: whether a
    preload is reused by a `fetch` with `cache: 'no-cache'` differs between browsers, and a
    miss downloads the 262 KB digest twice. The inline script cannot double up.
  - The inline script sits above the stylesheets on purpose. Below them it would wait for
    them to load before running.
  - It is the site's only inline script. A file of its own would have been one more
    request to wait for, which is the thing being removed.
  - `tests/rubin/loading.test.js` works out the real import graph and fails if the preload
    list drifts from it either way, or if the inline address or timeout drift from
    `rubin.js`. **A new import on this page needs a new line in the head.**
- **The colours have a file of their own** (`js/rubincolors.js`). The tab used to import
  `js/logic.js` (39 KB, the games' rules and palettes) and through it `js/strands.js`
  (10 KB) for eight colours: 49 KB of about 240 KB of script. `logic.js` does not re-export
  them, so the Entertainment page loads nothing extra either.
- **The light is redrawn only when it would look different** (`lightTickMs`, js/light.js).
  It was rebuilt four times a second, ruler and all, even with the map scrolled away.
  - The ruler's fixed parts and each light's ring and mark are made once and moved; an
    attribute or sentence is written only if it changed.
  - Four times a second is kept while anything drawn moves a quarter of a pixel a second
    or more (the ring when zoomed in on the Sun; the ruler's mark for about the first two
    minutes of a visit) or while a distance is still in kilometres. After that the next
    drawing is booked for the moment the words' next whole second shows, so the seconds
    still tick exactly as before, at a quarter of the work.
  - Nothing runs while the map is out of view (IntersectionObserver on the section) or the
    tab is hidden; coming back draws at once.
  - Measured: with the map off screen, no DOM changes at all (before: 4 rebuilds a second,
    always). Ten minutes into a visit at the whole map, one drawing a second.
- **To see the full-motion behaviour on a machine with reduced motion switched on** (this
  one): in the page, replace `window.matchMedia` with one that answers false for the
  reduced-motion query, then `import('/PortfolioWebPage/rubin/rubin.js?x=1')` to run the
  page's script afresh. Shifting `Date.now` forward ages the visit without waiting.
- **Looked at and left alone, because they measured fine:** a map redraw on pan or zoom is
  4.3 ms for about 240 elements; saving the digest for offline visits is about 3 ms; the
  margin landscape already paints only the rows on screen; the four table views built
  inside closed `<details>` cost a few milliseconds and lazy-building them would add moving
  parts.

## The ruler runs to Alpha Centauri (owner, 2026-11-13)

The owner asked how much further the page could look, and whether zooming the map out to
four light years would show anything. It would not: everything ever seen in the Solar
System is within about 200 AU and the next star is about 270,000 AU away, so on a map that
wide all of it is under a pixel. The ruler under the map carries the idea instead.

- **Two poles, logarithmic from each** (`rulerFraction`, `fromStarFraction`, js/light.js).
  From the left each step is ten times further from the Sun; from the right, ten times
  further from the far pole. The scales meet halfway, so the ruler opens out near each end
  and squeezes the gap. It shows distance from a pole, never direction.
- **The far pole is the centre of gravity of Alpha Centauri A and B**, by the owner's
  choice, not Proxima: Proxima is nearer to us but orbits that pair, so it sits on the
  ruler at its 12,947 AU from them. The first build had Proxima as the pole and was
  changed the same day.
- **Hatched from 1,000 AU from the Sun to Proxima**, the outermost known body of the other
  system. Hovering or focusing the hatching says, in the owner's words and capitals, "More
  science needed (MOSTLY BIGGER TELESCOPES)" (`UNSEEN_TEXT`; a test holds it to the
  letter). The same words end the note under the ruler, so they do not depend on hover.
  The hatching is a texture in `RUBIN_COLORS.muted`, 24px tall; no colour was added.
- **The ruler is no longer `aria-hidden`**, because the hatching can be focused; it is a
  labelled group, and its lines, names and light marks take no pointer events so they
  never sit between a pointer and the hatching.
- **Why 1,000 AU.** Nothing has been seen while it was that far out. Bodies whose orbits
  reach thousands of AU (Sedna, long-period comets) are found near the Sun, and reflected
  sunlight fades with the fourth power of distance: a Neptune at 1,000 AU is about at
  Rubin's limit, a Pluto there a hundred times too faint. Infrared surveys have ruled out
  anything Saturn-sized or larger out to about 10,000 AU.
- **Figures and sources:** Alpha Centauri A and B at 274,700 AU, from the orbital parallax
  of 750.81 mas (Akeson et al. 2021); Proxima 12,947 +/- 260 AU from them (Kervella et al.
  2017 - its orbit in that paper was later corrected by the authors, the present
  separation was not). Proxima's planets are not marked: with the pole at A and B they
  cannot be told from Proxima itself. (The ruler's figure for Proxima became 12,050 AU
  the same day, to agree with the map: see the next section.)
- **Not done, and discussed:** a band showing the smallest thing we would have seen by now
  at each distance, which would move as Rubin reports; marks for the heliopause, the
  Voyagers and the Oort cloud's supposed extent. Each needs its figures checked first.
- **The light sentences still stop at the page's own limit**, 100,000 AU. Only the ruler
  goes further; a first-visit light older than 1.58 years keeps moving along it.

## The map goes to Alpha Centauri (owner, 2026-11-13)

The ruler could only place Proxima by distance, and the owner pointed out that everything
else on the tab is where it really is. A line has no room for direction, so the fix was the
map: the same map now reaches the nearest star system, with its stars in their true places.

- **Three places** (`places`, js/centauri.js): the Sun, as before; Alpha Centauri; and
  "Both systems", pulled back until the two are in one picture. A "Go to" row of three
  buttons is always there with the current one marked, so keyboard focus is never left on
  a button that has gone. At Alpha Centauri two more appear: "Zoom on" Proxima, and A and B.
- **The stars are computed, not placed by hand** (`centauriOn`). A and B's centre of
  gravity and Proxima come from their sky positions, drift and parallaxes, turned into the
  map's frame; A and B from their orbit about each other (Akeson et al. 2021). Checks in
  tests/rubin/centauri.test.js: the pair's separation on the sky matches published
  measurements for 2016, 2019 and 2020; closest approach comes out at 11.2 AU in 2035;
  the system lies at ecliptic longitude 239 degrees and 43 degrees south.
- **Proxima is about 12,050 AU from the pair, not the 12,947 usually quoted.** That figure
  (Kervella et al. 2017) used an older, smaller parallax for A and B. With Akeson's
  parallax and Gaia DR3's for Proxima the two positions are 12,054 AU apart. The ruler's
  constant was changed to match, and a test keeps ruler and map within 100 AU.
- **Flattened like everything else.** The map looks down on the plane of Earth's orbit and
  Alpha Centauri is 43 degrees below it, so it is drawn 3.0 light years out along the plane
  though it is 4.34 away; tooltips and the table give both, as for tilted orbits.
- **Planets as sizes only** (`PLANET_ORBITS`). Proxima b and d, and the unconfirmed
  candidate at A, are dashed circles of the right radius about their star. Nobody has
  measured how those orbits are tilted or where the planets are along them as seen from
  above, so no planet dot is drawn and the caption says so. Proxima c is left out: disputed,
  and not confirmed by the 2025 NIRPS work.
- **Which way B is from A along our line of sight** follows the usual convention for an
  orbit fitted with velocities (the node given is where B moves away from us). The
  published sky positions cannot check that sign; if it were wrong, A and B would be
  mirrored front to back, a few AU.
- **The view has a home** (`initialView` takes a centre; js/rubinview.js). Zooming all the
  way out returns to the home of the place the map is at, and dragging is held to that
  neighbourhood. At the Sun this is exactly the old behaviour.
- **Travelling** (`glideView`, `journeyView`). The scale changes evenly as a ratio and the
  centre moves in step with how much is in view, so the place being left stays in the
  picture until the end and the destination is in it from the start. Sun to Alpha Centauri
  goes by way of the both-systems view, five seconds; other moves 1.8. Timed by the clock,
  so a slow device drops frames, not time. Reduced motion: no animation, the map is simply
  there. Pinch, scroll and the zoom buttons are ignored while travelling.
- **Things 270,000 AU away must not be drawn.** At the far end the Sun is hundreds of
  millions of pixels off the picture, and browsers draw shapes that far away badly. So the
  Sun's own map is skipped unless it is near the picture, rings are only those that cross
  it (`ringRadii`), and rings centre on whichever star is nearest the middle (rings about a
  star 12,000 AU away crossed the Proxima close-up as a row of straight lines).
- **One dot for a whole system.** Pulled back, all 60-odd objects of the Sun's map would
  land on one pixel with sixty tooltips; below 14px the Sun is drawn as a single star mark
  saying so, and Alpha Centauri likewise.
- **Hatching on the map** (`unseenHoles`): everything beyond 1,000 AU from the Sun, with
  clearings of 40 AU about the pair (their widest reach) and 0.1 AU about Proxima (its
  planets). It carries the owner's words on hover and focus. Finer and fainter than the
  ruler's, because it covers most of the picture.
  It once was clipped to a round window; since 2026-11-18 it runs to the square's edges
  (see "The map is the whole square" below).
- **Both systems is seen from the Sun** (owner, 2026-11-14): the view is centred on the
  Sun, so the rings are about it, with Alpha Centauri out near the edge. (Its smaller
  dark window, `dark` in `places`, went with the window itself on 2026-11-18.)
- **Luhman 16 AB** (owner, 2026-11-14): asked whether other stars fall in the view of both
  systems, the answer was one - two brown dwarfs, 6.5 light years away but 54
  degrees below the plane, so drawn 3.8 light years out, inside the picture. Barnard's Star
  (5.96 ly) lands just off its bottom edge; Wolf 359, WISE 0855-0714, Lalande 21185 and
  Sirius well outside. Drawn as a fainter dot, with a 4 AU clearing in the hatching, a row
  in the stars table, and a line in the caption. Parallax from Lazorenko & Sahlmann 2018;
  position and drift from Wikipedia's infobox (see js/centauri.js).
- **Brown dwarfs are tundrs** (owner, 2026-11-14). By the site's definition (round, no
  surface, no fusion going on) Luhman 16 A and B are Hydrogen Tundrs, the heaviest kind.
  Considered and rejected: a fourth kind of body for them. The reasoning: from Jupiter's
  mass to about 80 times it these bodies are built alike (no surface, about Jupiter's size,
  held up by electron pressure, slowly cooling); the deuterium burning above about 13
  Jupiter masses is brief and leaves them the same kind of body, and the 13 line is a
  convention; the real change is at the star line, where hydrogen burning sustains itself.
  So: planets have a surface, tundrs have neither surface nor sustained fusion, stars have
  sustained fusion - each a test of what a body is now. The dialog gained a paragraph, "Up
  to the star line", saying the heaviest smoulder when young and are usually called brown
  dwarfs; "never lit" became "never lit as a star". The map's details name the usual term
  once, so it can be looked up. Masses about 35 and 29 Jupiters (Bedin et al. 2024; first
  written as 34 and 28 from earlier work).
- **"Both systems" became "Nearest bodies"** (owner, 2026-11-14), since the view now holds
  Luhman 16 too. Its id and `?place=both` are unchanged, so links keep working. The owner
  expects Barnard's Star to join it eventually; it lands about 110px below the picture's
  bottom edge at 750px, so the view would need pulling back by about a third.
- **"Nearest bodies" became "Galactic block", then "Galactic street"** (owner, 2026-11-19,
  the same day: the block went to the Local Bubble in the address ladder, under goal 3), with a "Galactic
  neighbourhood" view likely to follow further out. The id is still `both`, so
  `?place=both` links keep working; older notes below still say "Nearest bodies".
- **Barnard's Star, and a list of places** (owner, 2026-11-14). Barnard's Star joined the
  map (Gaia DR3; 5.96 ly, 28 degrees above the plane, drifting about 19 AU a year), with
  its four planets as orbit sizes (periods from Basant et al. 2025, sizes by Kepler's law
  at 0.162 Suns, matching c's published 0.0274 AU). The nearest-bodies view pulls back to
  hold it (radius from the farthest body, now 360,000 AU). "Go to" became a list of the
  bodies, nearest first - The Sun, Alpha Centauri, Barnard's Star, Luhman 16 - showing the
  one the map is at, beside the "Nearest bodies" button, which is pressed while there and
  the list then reads "Choose a body". Each body has its own place (`places`), so
  `?place=barnard|luhman16` work too. Luhman 16's place is 10 AU across its 4 AU clearing:
  one dot, since where the two tundrs are on their orbit is not drawn. The list's arrow is
  drawn in the text colour, as the games' lists do. A system now becomes one dot below
  20px, not 14, or Alpha Centauri came out as two dots with one name in the pulled-back
  view.
- **Toward SagA** (owner, 2026-11-14). In the nearest-bodies view an arrow in the lower
  right corner points along the plane toward Sagittarius A*, labelled in the owner's word,
  "Toward SagA"; its details say what it is (the supermassive black hole at the centre of
  the Milky Way, 26,670 light years, 4.3 million Suns - GRAVITY 2019 and 2022; position
  Reid & Brunthaler 2004). It is a direction, not a place, so it sits in the corner: on the
  line from the Sun it would land on Barnard's Star, which lies within 5 degrees of the
  same way. `towardSagA` in js/centauri.js.
- **Luhman 16 A and B apart** (owner, 2026-11-14: "I don't see any separation ever"). They
  were one dot because no orbit was in the code. Now their orbit is from Bedin et al. 2024
  table 3 (the MCMC fit; table 2, the paper's main fit, did not come out of the PDF as
  text): 25.5 years, 3.43 AU, e 0.33, periastron 2018.0. The paper's barycentre, drift and
  parallax replace the earlier ones (6.51 ly now). Drawn like Alpha Centauri - one dot
  until 12px apart, then two on their paths - using the same orbit code (`pairOn`,
  `binaryOffset(year, orbit)`). Which node is which is assumed as for Alpha Centauri. Their
  own view is now 6 AU across, so the pair fills it.
- **`?place=both|centauri` and `&zoom=proxima|pair`** open the map there. Added so the far
  views could be photographed with headless Edge (which cannot click), and kept because a
  link straight to Alpha Centauri is a fair thing to want.
- **Known rough edges:** the light rings are circles about the Sun in the map's plane, so a
  first-visit ring more than three years old would cross Alpha Centauri's flattened
  position before the light truly arrives. The stars are shown where they are on the
  digest's date, not where their four-year-old light shows them. The journey's frame rate
  was not measured: the automation tab throttles animation to about one frame a second.

## The map in 3D (owner, 2026-11-16)

"Flat" and "3D" buttons above the map. The owner chose hand-written 3D over three.js:
the scene is dots, rings and paths with no meshes or lighting, so a library (about 650 KB,
roughly the tab's whole code again) would have bought nothing. The 3D costs a few KB.

- **One projection for both.** `projector(view, cam)` in js/rubinview.js: a turn about the
  plane's pole, then a tilt of the plane away from the reader. Flat is `FLAT` (no turn, no
  tilt) and lands every point exactly where `toScreen` did, so the flat map is unchanged;
  tests/rubin/threed.test.js holds that. Everything the map draws goes through it.
- **Parallel, not perspective.** Scale is the same at every depth, so the AU rings still
  measure, a ring in the plane becomes an ellipse (squashed by the cosine of the tilt), and
  a ball stays a circle of the same size: the light's edge, and the clear zones about each
  star in the hatching (`unseenHoles` takes the projector). Perspective would make distances
  read differently by depth across a picture spanning 8 orders of magnitude.
- **Drop lines.** In 3D a dashed line runs from each star and each listed object to the
  plane of the rings (the plane through the star the rings are about, parallel to Earth's),
  with a tick at its foot: above or below the plane at a glance. Planets and moons have none:
  they are near enough the plane that the lines would be noise.
- **Heights.** Planet and Ceres orbit paths now carry z, so tilted orbits are drawn tilted.
  Moons are fitted as circles in the plane (js/moons.js), so they are drawn in the plane
  through their parent. Each place has `cz`, the height its home turns about, and
  `radius3D`, a fit to true distances: turned the right way, Luhman 16 (6.51 ly, 5.3 of them
  below the plane) would otherwise leave the nearest-bodies picture. The tests turn that
  view all the way round at four tilts and check every body stays in.
- **Control.** In 3D a drag (one finger on a phone) turns and tips the map instead of
  moving it, so in 3D the picture takes every touch (`touch-action: none`); the page still
  scrolls from anywhere else. Zooming keeps to the middle, since a point in the picture is
  not one place on the map. The picture takes the arrow keys and is focusable only in 3D.
  The tilt goes all the way round (owner, 2026-11-16: it first stopped at 85 degrees):
  through edge-on, where the rings are lines, to the plane seen from below, upside down. The
  switch tips the map over in 0.7 s, or at
  once for reduced motion; going back to flat also turns north back to the top, the short
  way round. At the
  whole view the switch refits; zoomed in, it keeps the zoom.
- **Rings in 3D** reach further (`ringRadii`'s stretch), since a ring too wide to cross the
  picture side to side can cross it top and bottom. Only the rings that would cross the flat
  picture are named, or their names stacked up the top.
- **SagA's arrow** turns with the map and takes in the 5.6 degrees it lies below the plane;
  its label moves above it in 3D, where it can point any way.
- **`&view=3d`** (and `&turn=`, `&tilt=`, in degrees) open the map in 3D, for headless screenshots.
- **Not done:** marks are not sorted by depth (overlaps are rare at these sizes); a pair
  turned edge-on to the reader becomes one dot, as it would look; the flat map's "along the
  plane" wording in the details stays, since the details give both distances anyway.

## The map stuck zoomed on a phone (owner, 2026-11-16)

On a Pixel 8 Pro the map could get stuck zoomed, with swipes on it zooming instead of
moving or scrolling, in flat and 3D, seemingly after a finger left the map. The map counts
fingers by pointerdown and pointerup on the picture. Each redraw during a pinch replaces the
shapes under the fingers, and Android Chrome can then deliver a finger's pointerup where
the picture never hears it. The map went on counting that finger, so every later
one-finger touch was the second finger of a pinch.

Now the picture captures both fingers of a pinch (not a single tap, or a tap on a mark
would no longer reach the mark), listens for pointerup and pointercancel on the whole
window, and clears its count at the first finger of every new touch (`isPrimary`), so a
lost finger cannot outlive its gesture. Checked with simulated touches (a pointerup on the
page body, and one never sent at all); not yet on the phone itself. Zoomed in, or in 3D, a
swipe on the map still moves it rather than scrolling the page, by design; in flat,
"Whole map" gives the page back its swipe.

## Picking a body on the map (owner, 2026-11-16)

Owner's request: clicking an object on the map selects it, and selecting does two things:
the map centres on the object, not on its system's centre of gravity, and its orbit is
drawn if it is known; if it is not, the map says so.

- **Centring** (`centredOn` in js/rubinview.js) keeps the zoom and moves the middle,
  including its height (`cz`), so zooming and 3D turning go about the picked body. It
  glides over 0.6 s (instant with reduced motion), and any pan, pinch or zoom stops it
  where it is. It stays within the reach a drag is allowed (`clampView`). "Whole map"
  stays enabled while the middle is off home, even at the widest zoom.
- **Rubin's objects:** the path comes from `orbitPath` (js/orbit.js), which needs the node
  (om) and the argument of perihelion (w). The collector has always fetched these but
  did not keep them; it does now (`orbit.om`, `orbit.w`, 3 decimals). The digest's rounded
  elements would put the path a little off the mark at deep zoom, so the path is moved to
  run exactly through the object's position, with points packed close on either side.
  An object flagged `uncertainOrbit` (an arc under a year, or U of 6 or more) gets no
  path but the note "orbit not yet known", and its hover text gives the sightings, the
  arc and U. A digest without om and w says "orbit with the next update".
- **Planets, tundrs and moons:** their existing orbit is drawn bright.
- **Stars** (which have no cards) are now pickable too:
  - A and B, and Luhman 16 A and B: their paths about their centre of gravity. A pair's
    or system's single dot shows both paths, or "orbit too small to see from here".
  - Proxima: "orbit about A and B known only roughly", about 550,000 years (Kervella et
    al. 2017). Not drawn, since our parallaxes put it ~12,050 AU from A and B, which such
    an orbit would not match.
  - The Sun and Barnard's Star: "orbits the galaxy, far off this map".
- A click on the map no longer scrolls the page to the card; the card still appears in
  its section. The map's table still scrolls to it, and now centres the map too.

## The map in full screen (owner, 2026-11-18)

A "Full screen" button in the map's controls puts the map and its controls (the
`.rubin-map-stage`) on the whole screen. Esc, the button ("Exit full screen"), or the
browser's own way out brings it back. The legend, ruler and light text stay on the page.

- **Same view:** the map is drawn again at the new size (`resize`, `resizedView`), keeping
  the zoom, middle, place, 3D turn and picked bodies. A journey under way jumps to its
  end, and a glide to a picked body stops where it is.
- **Size:** the map stays round and square, as large as fits (`fullScreenSizeFor`). The
  controls go above it, or in a 240px column beside it, whichever leaves the map larger.
  Beside wins on a desktop (913px on a 1920 x 945 window) and on a phone held sideways;
  above wins on a phone held upright. Turning the phone or resizing the window fits it
  again. The ruler keeps the size it was made at (`RULER_SIZE`).
- **Where true full screen is refused:** an iPhone's Safari (no element full screen) or
  an iframe. The stage instead fills the window (`position: fixed`), and the page behind
  stops scrolling (`html.rubin-filling`, which also drops the reserved scrollbar gutter).
- **Touches and tooltip:** in full screen every drag belongs to the map, since there is no
  page to scroll. The tooltip moves into the stage while filling, since only what is
  inside the full-screen element is drawn.
- **Checked:** in Chrome, with the window-filling path (the automation's clicks could not
  start true full screen) at 1920 x 945, 412 x 860, 860 x 400, and turning between the last
  two. Not yet checked: true full screen on a phone.

## Barnard's Star's planets, and Proxima's orbit (owner, 2026-11-18)

**Barnard's Star.** The owner wanted to see its four planets and how close in they are.
"Go to Barnard's Star" already showed them, but a body picked in the Nearest bodies view
(360,000 AU across) could only be zoomed in to about 8 AU across.
- `maxZoomOf` lets any view zoom in until 0.005 AU from the middle to the edge
  (`DEEPEST_AU`): 72,000,000× in the Nearest bodies view. Views at the Sun keep the old
  limit of 50,000×.
- Barnard's Star's whole view now reaches 0.45 AU. Mercury's orbit about the Sun (0.387
  AU) is drawn about the star for scale, with the four planets bunched in the middle.
- "Zoom on: The four planets" (0.045 AU) and "Barnard d, the innermost" (0.021 AU) step
  in. In a link: `?place=barnard&zoom=planets|innermost`.

**Proxima's orbit.** The owner's rule: a star orbiting another star shows its orbit when
picked. The Sun and Barnard's Star orbit no star, so they keep their note.
- Source: Kervella, Thévenin & Lovis 2017 (A&A 598, L7). Kervella has since written that
  the angles in their table 3 are in the Galactic frame, not comparable with A and B's
  orbit (Centauri Dreams, 2023-11-24), with a revised orbit to come.
- So the orbit is worked out from the paper's table B.1 instead: Proxima's position and
  velocity relative to A and B, in Galactic coordinates. The PDF text loses minus signs,
  so U was checked as the difference of the stars' own U (−29.390 − −29.291 = −0.099).
  This reproduces the paper's results: a = 8,670 AU, e = 0.49, 548,000 years, near
  apastron (12,950 AU).
- Today's Gaia DR3 parallaxes put Proxima 12,050 AU from A and B. So the path is turned
  6° and shrunk 7% about A and B's centre, which runs it through Proxima's dot
  (`proximaOrbit`). It is drawn dashed because the orbit is rough.

## The light after a phone locks (owner, 2026-11-18)

Two reports from the owner's phone.

**The ring left the Sun.** In full screen, after a lock and unlock, the "this visit" ring
sat beside whatever was picked, even stars far from the Sun.
- Cause: the light was drawn only by its own timer. That timer stops while the section
  counts as off screen, and in full screen the section can count as off screen. So the
  map moved and the ring stayed where it was last drawn.
- Fix: every redraw of the map now draws the light too (`runLight({ always: true })`), and
  in full screen the timer never stops for being off screen.
- Seen only on the phone; the automation cannot start true full screen.

**The ring started again.** A locked phone often throws the tab away and reloads it
later (which also leaves full screen). The visit's start time is now kept in
sessionStorage for that tab, so a reload carries on the same light. A new tab is a new
visit.

## Sizes side by side (owner, 2026-11-18)

The owner felt the map gave no sense of size; of three ideas they chose this one first.
The map itself cannot show size: even Jupiter is far less than a pixel at the whole map.
So the two bodies picked last (`pickOrder` in `drawMap`; `LINEUP_PICKS`, the owner's cap)
are drawn under the map beside familiar bodies, all to one scale. Each gets a sentence
against the familiar body nearest it, and a second pick is compared with the first. The maths and words are `sizeLineup`, `lineupText` and
`sizeRange` in `js/rubinview.js`, tested in `tests/rubin/sizes.test.js`.

- **Which familiar bodies.** The two from `SIZE_REFERENCES` (the Sun, Jupiter, Earth, the
  Moon, Ceres) nearest the newest pick in size by ratio (owner: bias to the newest), and Earth as well wherever it leaves every disc
  at least 4px across. A body is never compared with itself. Anything under 2px is drawn
  as a 2px dot and the panel says it is smaller still.
- **Estimated sizes show their range.** The solid disc is the size if the surface is as
  bright as all but a tenth of objects about as bright; the dashed ring is the size if it
  is as dark as the darkest tenth. The scale fits the ring. "About" in the caption is
  the usual size (`sizeOf`, the same as the cards).
- **Stars.** Radii are sourced in `STAR_SIZES`. Luhman 16's tundrs are not measured, only
  modelled, so they are drawn as a range and the panel says so. A system picked as one
  dot (Alpha Centauri, A and B, Luhman 16 AB) shows all its members.
- **Full screen.** The panel sits under the map, or at the foot of the controls when they
  stand beside it. Stacked, it has a fixed height (`min(30vh, 240px)`), so a pick never
  has to fit the map again.
- **Directly measured diameters win.** `sizeOf` takes a distant object's diameter from the
  calibration list (`js/equilibrium.js`, each one cited) where the list has it, ahead of
  the digest's, which is worked out from H and a measured albedo. For Pluto that took in
  Charon's light and gave 2,018 km against New Horizons' 2,377 (owner asked for the fix,
  2026-11-18). It changes twelve objects' sizes on the cards, the table and the panel,
  among them Makemake 1,667 to 1,430 km and Sedna 1,040 to 906 km. The filter's chances
  are the collector's and are unchanged.
- **Four discs at most, each body once** (owner, 2026-11-18). `lineupSubjects` keeps each
  body in its newest pick only (Proxima, then Alpha Centauri as a whole, had shown Proxima
  twice), the last two picks, and room for one familiar body; the older pick's members
  give way first. The familiar bodies fill what is left: nearest first, then Earth.

## Toward Earth (owner, 2026-11-18)

Centred on another star system - the middle of the map over 10,000 AU from the Sun
(`ELSEWHERE_AU`) with the Sun out of the picture - the map shows a "Toward Earth" arrow in
the bottom-left corner beside "Toward SagA" in the bottom-right, which until then showed
only in the nearest-bodies view. Both are drawn by `arrow` in `render`; the Earth arrow
points from the middle of the map back to the Sun (from that far, Earth and the Sun are
one point), and in 3D takes in how far it lies out of the plane.

## Out to a million AU: "Go to" every system (owner, 2026-11-18)

The owner wants the map to hold everything known out to 1,000,000 AU (15.8 light years),
under the rules already used for the four systems. That is about 40 more systems, from the
10 parsec census (Reylé et al. 2021, A&A 650, A201). Their decisions: show candidate
planets (labelled unconfirmed); keep the ruler from the Sun to Alpha Centauri; list every
system in "Go to", found by typing, each with a symbol for its stars' types.

Planned in three stages. (1) "Go to" and the list of systems. (2) Places, drawing and
hatching worked out from the list rather than written per system. (3) The data for the
rest.

**Stage 1 (done).** `SYSTEMS` in `js/centauri.js` lists the systems nearest first, each
member with its mark's key and spectral type. "Go to" is a text box with the list under
it (an ARIA combobox: arrows, Enter, Escape), narrowed by `findSystems`, which matches
system and member names ignoring case and punctuation ("proxima" finds Alpha Centauri).
Each option has:
- a symbol (`starSymbol` in `rubin/rubin.js`): a disc for one star, cut into one wedge per
  member for several, each wedge with its own hover;
- the name, whose hover gives the whole system's type (`systemTypeText`);
- the distance.

Colour and shape come from `starKind`. Red, orange, yellow, white and pink
(`STAR_TYPE_COLORS` in `js/rubincolors.js`) are held to the contrast rules in
`tests/rubin/systems.test.js`. Stars are filled, tundrs are rings, white dwarfs are a dot
in a ring. Phones have no hover, so each option's spoken label carries the same words.

The symbol became a cap at the left end of each row (owner, 2026-11-18, from a sketch):
24 by 34 pixels, one band per member from the top, each band textured for its type
(`CAP_TEXTURES`): fine granulation for yellow, coarser for orange, starspots for red,
cloud bands for tundrs, dense grain for white dwarfs, a faint sheen for other white
stars. The texture repeats what the colour says, for anyone who cannot tell the colours
apart. Stars are dark marks on the colour; tundrs and white dwarfs are the colour on dark,
each band outlined so two dark bands read as two. The patterns and the cap's clip are
drawn once in a hidden SVG (`ensureCapDefs`) that every symbol refers to by id.

**Stage 3 (done).** `js/nearstars.js` holds the other 44 systems within 1,000,000 AU
(parallax over 206.265 mas): 60 stars and tundrs and 41 planets, appended to `NEIGHBOURS`.
It is generated, not hand-edited: `python tools/nearstars/build.py` rewrites it from the
saved query results beside it (Gaia DR3 and Hipparcos from the Gaia archive, 2MASS K
magnitudes, the NASA Exoplanet Archive) and a hand table in the script. Rerunning it makes
no request. What to know:
- SIMBAD was down (404) on 2026-11-18, so the census is Gaia DR3 plus Hipparcos for bright
  stars Gaia lacks (Sirius A, Procyon, Kruger 60, Ross 614), plus Wikipedia infobox values
  with their sources for EZ Aquarii and four tundrs too faint for Gaia. Spectral types
  were not checked against SIMBAD then. **Checked 2026-11-20** (SIMBAD's IDIA mirror;
  answers saved in `tools/nearstars/simbad-types-near.csv` and `-notables.csv`): of 75
  types on the map, about 55 agreed, 13 differed by about a subclass and now take
  SIMBAD's with its reference (listed in build.py's header; Polaris F8 Ib in
  js/notables.js), and 5 have no SIMBAD type of their own. **To do, owner's request: hand
  check these types against recent papers or RECONS later.** SIMBAD shows one study per
  star, some from the 1980s, and types differ between studies by a subclass or so.
- The 2MASS crossmatch in the Gaia archive gives wrong, faint matches for these
  fast-moving stars, so `ks.py` moves each star back to 2000.0 and takes the brightest
  source within 8 arcseconds.
- Red dwarfs' sizes come from Mann et al. 2015's radius and K-magnitude relation, held at
  the ends of its range (M_K 4.6 to 9.8) with a wider spread. The size panel says how each
  unmeasured size was had (`estimatedBy`: brightness, typical, catalogue, models, light).
- Sirius and Procyon are pairs on their Bond et al. orbits. Sirius's centre of gravity is
  tied to Gaia's B (2016) and Hipparcos's A (1991). The orbit alone put A within 1.2"
  of Hipparcos, which is why both are used.
- Close pairs and triples without orbits in hand are `groups`: one mark always, with the
  separation in words. Wide companions (61 Cygni B, Struve 2398 B, Groombridge 34 B,
  Epsilon Indi B) have their own measured places and share their primary's parallax.
  Pairs whose two Gaia parallaxes are poor (RUWE over 4) share the mean.
- The Exoplanet Archive's `sy_dist` is wrong for some hosts (GJ 411, GJ 273, Gl 725 B),
  so planets were matched by parallax. Planets it flags as disputed are candidates.
- The "Nearest bodies" view now reaches 1,080,000 AU. There the Sun's 1,000 AU clearing is
  under a pixel, so the picture is hatched throughout.
- A single star with no planets gets a view out to Mercury's orbit, drawn for scale.

**The SagA and Earth arrows sit in globes (owner, 2026-11-18).** Each arrow is drawn in a
small glass globe (radius 30 px) in its bottom corner, so in 3D it's clear where it points:
- The ring round the globe's middle is the plane of Earth's orbit: the near half solid,
  the far half dashed and seen through the glass.
- The arrow runs from the centre to the globe's surface and turns with the map. It fades
  the more it points away from the reader (`skyBasis(cam).forward` from js/milkyway.js
  gives the depth). Pointing straight out of the picture it is a dot; straight in, a
  cross.
- A dashed line drops from the tip to the plane, and a dotted one runs from the centre to
  that foot, showing how far above or below the plane the way lies.

Each hover adds the angle above or below the plane. A first try drew arrows that point
away behind the glass. That hid SagA's arrow in the flat view, where it is only 6° below
the plane, so arrows are now always drawn over the glass.

**AU rings: a Show checkbox, and every ring named (owner, 2026-11-18).** "AU rings" in
Show turns the rings and their labels off. Before, a label only went at the top of its
ring, so it went missing whenever that top was outside the picture, which was common for
rings bigger than the map or about a star off to one side. In 3D the wider rings were
left unnamed on purpose. `ringLabelSpot` (js/rubinview.js) now starts at the top and
works round the ring both ways in 3.75° steps. It takes the first point whose label fits
in the picture, right of the point or else left of it, without touching a ring label
already placed. Past 12 rings (tipped near edge-on there can be 60), only every 2nd, 5th,
10th or 20th ring from the star is named. A ring the 3D ring list includes but that never
enters the square gets no name, since it isn't visible.

**Unstamped modules are fetched network-first (2026-11-18).** After the push that removed
the window, the owner's browser showed no Milky Way. The old service worker still answered
the first visit: the page and `rubin.js?v=` came new from the network, but cache-first gave
that new script the old `js/milkyway.js`, whose `paintSky` still expected a window size.
Every pixel's alpha came out NaN, which draws as nothing. A reload fixed it. The same kind
of mismatch happened with `js/rubinview.js` earlier that day. `sw.js` now fetches
everything under `js/` network-first, keeping the copy for offline use, like the digest.
This only helps once the new worker is installed, so the first visit after that push could
still mix files one last time.

**The map is the whole square (owner, 2026-11-18).** The round window, dark in the middle
and fading to the page's brown, became less useful as the map grew, and the Milky Way now
gives the depth it was for. The map's ground is the dark (#17120e) to the square's edges.
The Milky Way and the hatching fill it too. Gone with it: `dark` in `places`, the window's
radius (`--map-window`) and its growing and shrinking over a journey, the hatching's round
clip, and the sky's fade (`windowFade`).

**The Milky Way behind the map (owner, 2026-11-18: "additional perspective when removing
the lines").** The whole map lies deep inside the galaxy's disk (about 1,000 ly thick, the
map 31 ly across), so the galaxy can't be drawn to scale behind it. What is drawn is the
sky beyond the map, looking the way the camera looks, through a pretend lens 90° wide.
Flat, that is the sky toward the south ecliptic pole (galactic 276°, −30°): the band runs
along one side, and the Large Magellanic Cloud shows near the middle, as it really sits
there. In 3D it turns with the map. Panning and zooming don't move it, since the sky is
at infinity.
- Data: one Gaia DR3 query (`tools/milkyway/fetch.py`): a 2% random sample (random_index),
  G < 18, counted in half-degree cells of galactic l and b. Kept as `counts.csv.gz`.
  The first run stopped at the archive's default 50,000 rows, so it asks with MAXREC now.
- `tools/milkyway/build.py` (plain Python) writes `rubin/milkyway.png`, 720×360 grey,
  about 150 KB. Each cell is divided by its area, softened over about 1°, and taken on a
  log scale. The dust lanes are where Gaia counts fewer stars.
- `js/milkyway.js` paints it as an image set in `--map-sky` over the map's ground
  (`--map-ground` in style.css). It is redone only when the turn or tilt changes, at 160 px, in about 6 ms on the desktop. Turning the
  camera's directions into galactic coordinates once per paint cut that from 23 ms.
- The faint end (EMPTY, 35% of the grey) counts as empty sky, so the map stays dark away
  from the band. STRONGEST (0.42) caps the glow. These are the knobs to iterate on.
- "Milky Way" is the first checkbox in Show. The picture is not precached: the site
  keeps pictures out of the service worker (tests/markup/ids.test.js).

**One control bar (owner, 2026-11-18, idea 1 of three offered).** The controls above the
map are one bar in three groups, spaced apart so a narrow screen wraps a group at a time:
- Go to and Nearest bodies;
- −, + and Whole view;
- Flat/3D, "Show ▾" and full screen as a four-corner icon (aria-label says which way).

"Show" opens a small menu: Hatching, Plane lines (3D) and Find the light (at the Sun only).
More layers can go there later. The menu closes on Escape (focus goes back to the button),
on a click or tap outside, or when focus leaves it. Beside the map in full screen it opens
in place, since that panel scrolls. Under the bar sit the readout and the "Zoom on" steps.

**Hatching and plane lines can be turned off (owner, 2026-11-18).** These are checkboxes
in the Show menu. "Hatching" covers where nothing has been seen. "Plane lines" covers the
dashed drops to the plane; it is greyed out in the flat view, where those lines don't
exist. Both start on. The choice is kept in this browser's localStorage
(`rubin-map-shown`) where storage allows, and only true or false values are read back.
The light ruler's own hatching is not affected.

**Planets, said everywhere (owner, 2026-11-18).** Each "Go to" row with planets shows a
small ring with a planet on it. Beside it is the confirmed count, with "+n?" for
candidates (dashed ring if there are only candidates). Its hover names them; the row's
spoken label says the same. Every star, pair, group and whole-system hover on the map has
a planets line from `planetSummary` in `js/centauri.js`, "No planets known yet" included.
That line names each planet by what tells it apart in its system ("d", or "A b" where
several stars have planets). Barnard's Star's own hover row no longer counts its planets,
so they are not counted twice.

**Close pairs on their orbits (owner, 2026-11-18).** Luyten 726-8 (BL and UV Ceti), Wolf
424, Kruger 60 and Ross 614 are now pairs. Their orbits come from Wikipedia's infoboxes,
with the papers those cite. The pages were read gently, as the owner asked: six pages,
one at a time, each once. `tools/nearstars/check_pairs.py` compares the first two orbits
with Gaia, which measured both stars of each in 2016; they agree to 0.02". Its first run
came out exactly half a turn wrong, which showed that A and B had been labelled the wrong
way round in Gaia. Luyten 726-8 A is the brighter star; Wolf 424's two are near equal, so
the orbit decides. Kruger 60's published ω is for A, so it is turned half round. The
centres of gravity of Luyten 726-8 and Wolf 424 come from both Gaia places, weighted by
mass. Kruger 60 and Ross 614 have only Hipparcos's single place, which may sit up to an
arcsecond off: that moves each pair as a whole by about 4 AU, but not apart. These still
stay groups:
- EZ Aquarii: A is itself a 3.8-day pair.
- Epsilon Indi Ba and Bb: the page gives no periastron date.
- SCR 1845-6357: no orbit is known.
- GJ 1245: B's orbit is loose. The page's footnote for A and C's size also has a slip:
  0.8267" at 214.6 mas is 3.85 AU, not the 36.77 AU it prints.

**Stage 2 (done).** Every system beyond the Sun is one entry in `NEIGHBOURS` in
`js/centauri.js`: its sky place, members (type, size, mark size, hover rows, table blurb,
own sky place for a wide companion), pairs on a known orbit, planets and "Zoom on" steps
(`rungs`, which are also the `&zoom=` names). Everything else comes from it:
- `systemOn` puts a system on a date: centre, each member, each pair with its paths, the
  members on no known orbit (`lone`), how far it reaches, and `forScale` (Mercury's orbit,
  for a single star whose planets all lie inside it).
- `places` gives each system a view (`reachOf`): several marks, their reach plus a quarter;
  a pair alone, half again its clearing; a single star, Mercury's orbit or its planets.
  Rounded up to two figures (`roundUp`). The four old systems get exactly their old views
  (15,000 / 0.45 / 6 AU), held by a test.
- The hatching clearings (`seenNearOf`, `seenNearOfPair`) use a member's or pair's own
  figure where given, else a rule: a pair's widest apart plus a tenth; a star's planets
  plus 30%, never under 0.05 AU. Only lone members and pairs get clearings: a clearing
  inside another would be hatched again by the even-odd fill.
- `SYSTEMS` ("Go to"), `PLANET_ORBITS`, `STAR_SIZES` (the size panel), and in
  `rubin/rubin.js` `PICKABLE`, the marks, the distance rings, the zoom rows, the `&zoom=`
  link and the stars table (one row per member) are all built from the list. A test fails
  if `rubin.js` names a system's mark or place again.

Small visible changes from generating the text: a pair's hover gives how often its two
round each other, Alpha Centauri B's widest separation in the table is the drawn orbit's
35.4 AU rather than the published 35.6, Luhman 16's table has a row for each tundr, and
Proxima's hover puts its orbit line before its distances. Proxima's dashed orbit is still
its own calculation (`proximaOrbit`), switched on by `roughOrbit`; the caption under the
map still describes the four systems by name, for stage 3 to rewrite.

## Human spacecraft on the map (owner, 2026-11-19)

**What the owner asked for.** Every human spacecraft, working and not, shown selectively.
It lives under its own menu, "Spacecraft ▾", apart from Show (which is how the map looks),
with two branches, Active and Inactive, both off by default. Scope (owner's choice of
three): each craft beyond Earth orbit as its own mark, and Earth-orbit satellites as two
counts at Earth. Each branch has a box for the lot (checked, unchecked or partly) and a ▸
that opens a box per craft. Choices are remembered in `localStorage` (`rubin-map-craft`,
a list of ids; unknown ids are dropped).

**Where the data comes from.**
- `CRAFT` in `js/spacecraft.js` is kept by hand: name, agency, launch year, working or not,
  a line about it, and where it is: `horizons` (a JPL Horizons id, for craft that fly free
  about the Sun) or `at` (a place it stays with: Earth, L1, L2, Luna, Venus, Mars, Jupiter,
  Ceres). Statuses are as of `STATUS_AS_OF`; `unsure: true` marks those to check first
  (Juno, Mars Odyssey, MAVEN, Spektr-RG on 2026-11-19).
- Left out on purpose: craft that landed (rovers, landers, Rosetta on its comet), craft
  destroyed or burned up, rocket stages.
- **Science craft only (owner, 2026-11-19).** No craft that is primarily commercial with no
  scientific purpose: Starman's Tesla Roadster was taken out, and so were the Earth-orbit
  counts (17,400 working and 2,900 dead on 2026-11-19, from CelesTrak), which are mostly
  commercial - Starlink alone is over half - and which no catalogue to hand sorts by
  purpose. Government craft whose mission is not mainly research stay, by the owner's
  choice: MarCO-A and B (relay tests), SWFO-L1 and DSCOVR (space weather). A new craft
  goes on the list only if it was sent to do science.
  The owner may add commercial spacecraft down the line (said 2026-11-19); for now they
  are out of scope. A suggestion (Claude's, not the owner's): if they come, they would want their own branch of the menu rather
  than mixing into the science lists, and a source that sorts satellites by purpose
  before any Earth-orbit count comes back.
- **Refreshed monthly by the collector (owner, 2026-11-19).** Once a calendar month the
  weekly run asks Horizons for every free-flying craft's next 400 days (`fetchCraftTrack`
  in `js/sources.js`, fitted by `buildTrack` in `js/spacecraftfit.js`) and writes
  rubin-data's `spacecraft.json`: `tracks` (each with the date it was `fetched`), `asked`
  (the month each craft was last asked about) and `complete` (the last month every craft
  was). Two trims (owner, 2026-11-19, after asking where the collector's requests go):
  only craft that steer are asked about (`craftToAsk`: 16 of the 29 free-flying ones on
  2026-11-19); any built into the site as a plain orbit, coasting or placed from a last
  known orbit, is not, since a new track would say the same. A craft that starts steering
  again needs its built-in track rebuilt to be asked again. And nothing is asked in the
  run that pulls Fink's month (`spacecraftDue`), which alone can use the whole 200-request
  budget (it did on 2026-11-02); the craft go the week after. If the run's request
  budget runs out, what came back is kept and the month finishes the next week; a craft
  that gets nothing keeps its last track. The page fetches the file only once a reader
  turns a craft on (`?spacecraft=path` points a preview at a local one), uses its tracks
  over the built-in ones, and falls back to those if it cannot. A craft's hover says when
  its path was fetched.
- The built-in tracks are the fallback: `npm run spacecraft:fetch` (`tools/spacecraft/fetch.mjs`) asks Horizons for each
  free-flying craft's position from the Sun every 5 days, 2026-01-01 to 2031-01-01, cut to
  what Horizons holds (it says where its track starts and ends, and the tool asks once
  more inside that). All through
  `js/polite.js`, 5 s apart; each answer is saved in `tools/spacecraft/raw/` and never
  asked for again (delete a file to refetch it). `raw/major-bodies.txt` is Horizons's list
  of ids, fetched once, for finding a new craft's id.
- `npm run spacecraft` (`tools/spacecraft/build.mjs`) writes `js/spacecrafttracks.js`: for
  each craft a plain orbit about the Sun where one fits every 5-day position (within
  0.0005 AU, or 0.02% of its distance), which holds at any date; otherwise positions every
  5-80 days, the widest step a cubic still matches to 0.0002 AU (or 0.01%). Positions run
  out where the fetched track does: the craft is then listed greyed in the menu and not
  drawn, unless the monthly file has it. Several active craft's Horizons tracks end in
  2027 (and MMX's in December 2026); the monthly refresh covers that, so the built-in
  ones need refetching only now and then (and for new craft added to `CRAFT`).

**How it is drawn.** Free craft at their positions; craft at a place are drawn 11 px down
and right of that body, so the body and its name (up and right) stay clear. Working craft are filled, dead ones hollow
and fainter (shape and colour both). Marks within 16 px merge into one with a count: its
hover lists them, and a click zooms until they part, or, for craft all at one body (which
never part), centres there. A single craft picked shows its path (dashed): its orbit, two
years either side, or its fetched track. Only drawn while the Sun's own map is drawn.

## The map shows the moment it is looked at (owner, 2026-11-19)

The map used to draw everything for the digest's date, which moves on only on Mondays, so
it could be six days behind (Earth moves about 7 degrees a week; the Moon a quarter turn).
Now `drawMap` takes the moment the page opens (`mapMoment`, `MAP_DAY`) and draws the
planets, moons, Ceres, the star systems and the spacecraft for it; the caption says "as
you opened this page, on" that date. The cards below the map, the far-edge chart and the
status line still go by the digest's date.

The digest's objects move too: since 2026-11-19 the collector writes `orbit.exact` on each
entry (a, e, i, om, w at full precision, plus ma and epoch; the rounded ones the cards show
are unchanged), and `mapEntry` in `js/rubinview.js` moves each object along it to that
moment, keeping the digest's brightness and the rest. An entry without `exact` (any digest
written before that) stays where the digest put it, and its hover says "Shown where it
was on" the digest's date. `mapData(digest)` with no `jd` still gives the digest's date, as
the tests expect.

How current each kind of thing is, as of 2026-11-19 (the owner asked): the digest's objects
are recomputed every week from orbits JPL refreshes monthly; the spacecraft tracks monthly;
the moons' fits yearly (the digest carries none yet, so the built-in fit of 2026-11-02 is
used); the planets, Ceres and the stars are never updated and need not be, being drawn from
models good for decades. What is not truly where it is drawn: craft placed from a last
known orbit (11), craft at L1 and L2 (12, drawn at the point; they loop up to about a
million km round it), and objects whose orbits are flagged uncertain.

**Where the collector's requests go (checked 2026-11-19).** The budget is 200 a run
(`COURTESY.maxRequests`), a safety valve against a runaway loop; hitting it only delays
the rest a week. Recorded runs: 2026-11-02 used all 200 (Fink's monthly pull: about 84
batches of 100 for 8,341 objects, plus follow-ups), 11-09 24 (the rest of it), 11-16 87
(80 MPC lookups, its per-run limit), and quiet weeks 3 to 13. Spacecraft add 16 a month,
in the week after Fink's. The owner kept the cap: raising it would stretch the Fink run
(200 took 27 minutes) toward the workflow's 60-minute limit.

## Trimming the tab's text (owner, 2026-11-23)

The owner asked for a read of all the site's text for length, holding that being thorough
is a virtue when the information is dense, but that restating the same thing is not.
The home page, Entertainment, the cards and the section intros were judged fine. Three
changes on the Solar System tab:
- **The map caption** (about 800 words in one block, a manual for every control) is now
  a two-sentence lead with the rest under "How to read the map" (a `details`, styled as
  "The map as a table"), in five paragraphs, each thing said once. Left to the ruler's
  note above: Alpha Centauri's distance, Proxima, and what the hatching means. The two
  light paragraphs no longer both end with the time to the outer limit: it is said on the
  first visit's light when there is one.
- **What changed this month** *(replaced 2026-12-28, "The news in plain words" below)*
  (72 lines, 30 of them "... no longer qualifies") was `changeLines`: passing changes and flags one line each, the rest gathered (brightness
  revisions one line per method). Also fixed: "X is now differs from jpl" - flags now read
  "X gained a flag: Differs from JPL".
- **The far edge's two figures** are one sentence pair with the warning once
  (`bunchingPairText`), still each with its count and each chance beside the warning, as
  its tests require; separate sentences when the counts differ.

## The news in plain words, and first (owner, 2026-12-28)

From the review against the goals. Goal 4 is "show what is new, first", but on a computer
the news was three and a half screens down; goal 2 is plain words, but it said "2
brightnesses revised (Rubin via the MPC: g and r (Jester et al. 2005)): 2002 KX14, H 4.71 to
4.95". Now:
- **Where:** straight after the map, which stays first (owner, 2026-11-19), with one line
  above the map leading to it (`#rubin-news`; not on a phone, where the news already heads
  the sections with its own line).
- **Words** (`js/news.js`): up to two objects on strange orbits told one by one, then short
  groups - probably round, could be big, measured again, left the list - each name opening
  its card. H changes are said as light, "26% fainter": a size would be a guess where the
  size was measured another way. Method names and flags stay on the cards.
- **Kept honest:** joining the list is not being discovered (most were found years ago;
  Rubin's own finds are counted from the MPC's discoverer), an orbit marked uncertain says
  how short a time it was followed, "probably round" says some scientists disagree when
  any is disputed, and an object leaves "usually" for size, since the changes file does not
  record why.

## Rule: picture analysis stands for dark skies (owner, 2026-11-23)

**All analysis of visitors' sky pictures must support dark-sky advocacy.** The owner's
words: "I want all picture analysis to be strictly dark sky advocacy supporting."

What it rules out: anything that makes a light-polluted sky look whole, such as drawing
where the stars *should* be over a photo that does not show them ("expected but not
found" marks, filled-in star fields, constellation figures drawn through missing stars).
These hide the loss that the photo records. The 2026-11-22 idea of marking bright stars
the matching expected but did not find is dropped for this reason. (Constellation lines
drawn only between stars actually found would need the owner's say first.)

What it favours: being honest about what a sky shows and why fewer stars show than
should; pointing visitors toward darker skies. The owner suggested a "nearest dark sky to
you" feature, not yet designed (it would need a sourced list of dark-sky places, and the
visitor's location used on the phone only).

Checked against what exists on 2026-11-23, nothing needed to change: the matching uses the
stars it expected internally (`solveAimed`'s cost) but never draws them; the "too few
stars" message already names city glow as a cause.

## Rule: nothing named beyond a good human eye (owner, 2026-11-30)

**The sky-photo page never names an object more than 10% fainter than an 80th-percentile
observer can see under a truly dark sky: V 7.1** (`EYE_LIMIT` in js/skysolve.js;
`skyObjects` drops anything fainter, and tests/rubin/skysolve.test.js fails if the
catalogue or a planet on any date 2000-2050 is fainter).

The owner first asked for 10% beyond the most capable eyes, then chose the 80th
percentile. How 7.1 was reached:
- The usual darkest-sky naked-eye limit is about V 6.5 (Wikipedia, "Apparent magnitude",
  https://en.wikipedia.org/wiki/Apparent_magnitude).
- Observers spread nearly as a bell curve about it: half-width at half-maximum 0.75 mag
  over 314 observations (Schaefer 1990, PASP, as cited by "Analysis of Seven Years of
  Globe at Night Data", JAAVSO 42, 219, https://www.aavso.org/sites/default/files/jaavso/v42n1/219.pdf;
  Globe at Night's own data spread wider, about 1.0). So sigma 0.64 mag, and the 80th
  percentile 0.84 sigma above: 7.04.
- "10% beyond" read as 10% less light (the owner's choice of the two readings offered),
  0.11 mag: 7.15, rounded down to 7.1. The other reading (magnitude x 1.1) was not used.
- The best recorded eye, O'Meara's 8.4 against the sky (Schaefer 1990, as cited by
  Crumey 2014, https://arxiv.org/pdf/1405.4209), is about 1 observer in 700.
- Caveat: Schaefer's spread mixes eyesight with sky, experience and coarse self-reports;
  Schaefer 1990 itself was not read, only works citing it. With the wider Globe at Night
  spread the figure would be 7.3; 7.1 is the cautious one.

On 2026-11-30 nothing needed to change: the catalogue stops at V 6.5 and the planets at
Uranus (about 5.7). It rules out, for example, adding Neptune (about 7.8) or a deeper
catalogue.

## Sky photos (owner, 2026-11-22)

The owner asked whether a visitor on a phone could photograph the night sky and be told
which stars are in it, working only on night-sky photos and saying so politely otherwise.
Three ways were weighed: send the photo to Astrometry.net's solver (photos leave the site,
slow, and an API key cannot be kept secret on GitHub Pages); solve on the phone, using its
compass, tilt, place and time as a head start; or skip the photo and show what the phone
points at. The owner chose the second. The photo never leaves the phone.

**Memory (the owner asked).** A photo is shrunk to `MAX_SIDE` (1,600 px) before anything
else, so one search holds a canvas and a few Float32 copies of 1,600 x 1,200: tens of MB at
the peak, freed after. The catalogue for step 2 (naked-eye stars, about 9,000 to V 6.5) is
about 100 KB.

**Step 1, done: finding the stars** (`js/skyphoto.js`, tested on made-up skies in
`tests/rubin/skyphoto.test.js`; test page `rubin/skyphoto.html`, linked from nowhere yet).
- The sky's level is the median of 48 px cells, followed smoothly between cell centres,
  so a sky brightening toward the horizon is not mistaken for stars.
- A star is the brightest point within 4 px of a 3x3-smoothed picture, at least `SIGMA`
  (6) noise levels above the sky. The noise is measured on the smoothed picture itself:
  JPEG and the shrinking leave neighbouring pixels' noise alike, so working it out from
  the photo's (a third of it, for independent pixels) came out too low and let noise
  clumps through. At 5, a made-up JPEG sky gave 10 such clumps; at 6, none, and 59 of its
  60 stars.
- Width is the area above half the smoothed peak, as a circle's diameter. Moments were
  tried first and were pulled up by the sky's noise across the measuring window, losing
  real stars. Rejected: wider than `MAX_SIZE` (8 px: cloud edges, lit windows, the Moon),
  and a single hot pixel (over 60% of the light in one pixel).
- `judgeSky`: a median brighter than `MAX_NIGHT_MEDIAN` (110 of 255) is "a daytime or
  indoor picture"; fewer than `MIN_STARS` (8) is "couldn't find enough stars". **Both
  numbers are provisional** until real phone photos are tried; night mode brightens a
  city sky a lot.
- About 0.2 s for a 1,600 x 1,067 picture on the desktop.
- The test page shows the size, sky level and time after the count; that is for testing.

**Step 1, changed in step 2.** `MAX_SIZE` is 16 px, not 8: a made-up Jupiter (a burnt-out
disc) was thrown away as a smear. A star's width is counted in square rings outward,
stopping at the first ring with nothing above half (so a neighbour is not counted in);
its light is summed over a window as wide as it is, and its centre from the middle 9 x 9
only. `readExif` reads only the 35 mm-equivalent focal length and when the photo was
taken.

**Step 2, done 2026-11-22: naming them** (`js/skysolve.js`, `js/skystars.js`,
`rubin/skysolve-worker.js`; tests in `tests/rubin/skysolve.test.js`).
- **The catalogue.** Every Hipparcos star brighter than V 6.5 (8,785; VizieR I/239,
  Harvard mirror), positions at J1991.25 not moved for proper motion (under a pixel for all
  but a handful). Names from SIMBAD's IDIA mirror by `bestName` (js/starnames.js): 4,047
  named, every star brighter than magnitude 3 among them. A first query that kept only
  stars with a V flux in SIMBAD lost some bright ones (Algieba); the saved one has no
  brightness filter. `npm run skystars` rebuilds; `fetch.py` makes the two requests.
- **The planets** come from the site's own `js/planets.js` and `earthAt`, turned to
  geocentric equatorial. Tested against JPL Horizons (Jupiter and Venus, 2026-11-22 03:00
  UT, saved in `tools/skystars/raw/`): both within 0.1 degrees. Their magnitudes (rough
  V(1,0), no phase or rings) only rank them among the stars and are never shown.
- **Not the phone's sensors, for now.** The plan was a compass head start. The search
  turned out fast enough without one (a real sky solves in well under a second here), and
  without sensors it also works on photos picked from the gallery, and over plain http.
  Sensors stay an option if real phones prove slow.
- **How.** For each likely lens (the photo's EXIF 35 mm figure first, else `GUESS_MM`:
  main cameras 22-32 mm stepped 5%, ultra-wides, zooms), the photo's pixels become
  directions, and triangles of the 10 brightest found stars are looked up among pairs of
  the brightest catalogue objects (as many as would put twice the photo's star count in its
  field), same handedness. The first side may be out by the lens guess; it sets the scale,
  and the other two sides must agree to 0.6%. A candidate turn (Horn's quaternion method)
  must line up 40% of the 10 brightest stars, then of the 30 brightest, then is refined:
  lens and turn fitted to every lined-up star (golden section on f), three rounds, a
  tolerance of a few pixels.
- **Judged.** Accepted only if it lines up half of the 20 brightest found stars to under
  2.5 px rms. A pairing is dropped when the found star is over 1.75 magnitudes brighter
  than its object should be (a plane by a faint star); looking fainter is allowed up to 4,
  because bright objects burn out (a made-up Jupiter came out 1.8 short and was being
  dropped).
- **Speed.** Made-up photos of Orion, the Big Dipper, Cassiopeia and Scorpius solve in well
  under a second each, every star named right; a made-up city sky of 8 objects (Jupiter,
  Mars, Regulus and five stars) plus a plane in 0.1 s. Random dots, which match nothing,
  take about 5.5 s on this computer to give up; a phone is slower, so the search gives up
  at `SOLVE.budgetMs` (20 s) with a polite message. Profiling took that case from 58 s:
  typed pair arrays shared between lens guesses, the first-side scale fixing the other
  two, a cube grid for nearby objects looking only where the tolerance reaches, and
  dropping a guess after a few misses.
- **The page** runs the search in a module worker, so it stays usable. Matched stars get a
  white ring and name (planets gold), placed right, left, above or below where free.

**First real photos (owner, 2026-11-22, three shots at 1:10 AM local).** All said "couldn't
match them to the sky". Run through the same code here (decoded with System.Drawing,
shrunk to 1,205 x 1,600; the photos were not committed, as they show the owner's house):
- The sky was mostly lit cloud, and the phone had crushed it to near black (medians 1-2
  of 255). Each photo held only about three real stars: sharp dots 2.5-3.5 px wide, peaks
  13-30 above the sky.
- The finder took cloud texture for stars: 56, 23 and 8 "stars", nearly all wide and
  faint (4.8-15.8 px, peaks 2-13), plus the roofline's lights. So the photos passed
  `judgeSky` and the matching failed, with a message that blamed cropping and editing.
- All three came from the ultra-wide lens (EXIF 35 mm figure 12).

**What changed.** A spot wider than `COMPACT` (6 px) counts only if its peak is at least
`BLOATED_PEAK` (64) above the sky, because faint stars are points and only bright ones
bloat. The smoothed noise floor went from 0.25 to 0.5 grey levels: on a crushed sky, a
2-level ripple (one JPEG rounding step) had passed as 6 noise levels. The three photos now
find 7, 4 and 3, the real stars among them, and each says "couldn't find enough stars"
(the message now names clouds, haze and city glow). A photo whose EXIF says it came from
the ultra-wide lens (`ULTRA_WIDE_MM`, under 20 mm) gets `LENS_TIP`, asking for 1×, after
every failure message but the daytime one. The no-match and gave-up messages no longer
blame editing (`NOT_SKY.unmatched`, `NOT_SKY.slow`). The test "cloud texture on a
near-black sky" mimics these photos. Unchecked: whether a bright planet in a real phone
photo is ever wider than 6 px with a peak under 64; if one is, it is now dropped.

**Aim and shoot (owner, 2026-11-23).** The owner pointed out that "too few stars" only
happens because the phone's sensors were not used; this is the sensors-as-head-start plan
from the start, dropped in step 2 while the pattern search was fast enough on clear skies.
`js/skyaim.js`, tested in `tests/rubin/skyaim.test.js`; the page's "Aim and shoot" button.
- **Why a shot in the page, not a gallery photo:** the compass has to be read when the
  picture is taken. The cost: a page's camera cannot use Night mode, so about a second of
  video frames (`STACK_MS`) is averaged instead, unaligned, so the phone must be held
  still. Where Chrome lets a page set them, the longest exposure and highest ISO are asked
  for (`brighten`); focus is left to the camera (to do: infinity focus, if it hunts).
- **Where the phone points:** DeviceOrientation's alpha, beta, gamma (the W3C spec's
  Rz Rx Ry order and frames) turned to the horizon, then to the sky by the local sidereal
  time (GMST by the USNO's approximation, 280.46061837 + 360.98564736629 x days from
  J2000) and the latitude; precession left out (0.4 degrees). Chrome on Android sends
  `deviceorientationabsolute`; Safari's `webkitCompassHeading` is used as alpha = 360 -
  heading. **Unchecked on a real phone:** the Safari heading when the phone is held
  upright, the screen-angle direction in landscape (portrait is the safe way to hold
  it), and whether the video frames arrive upright. Magnetic, not true, north (Madison's
  declination is about 3 degrees, inside the tolerance).
- **Matching:** found pairs against pairs of the 150 brightest objects that could be in
  the picture, each near where the phone puts it (25 degrees for compass and tilt error,
  `AIM.maxTurn`), the same distance apart to within the lens guess (`fSlack` 0.15; 0.25
  let Castor and Dubhe pass for Castor and Alioth). Other stars must then land within
  0.35 degrees and agree in brightness. Answers are weighed: matches less 0.3 x (bright
  objects it puts in the picture that were not found + brightness disagreement + how far
  it turns the phone's reading).
- **How sure, said on the page:** 'sure' (4+ matched, few spots left over), 'likely' (2+,
  at most one left over), 'guess' (one star, or more spots unexplained; names get a "?").
  Made-up shots, 300 each, compass 15 degrees out: one star right 79% (a guess); two stars
  98%; three stars with one false spot and 30% of stars hidden by cloud 96% right, a wrong
  answer called likely or sure in 1-2 of 300 cases at most. Under 0.15 s.
- With six or more stars the pattern search runs first (5 s budget, main-camera lenses),
  as it does not trust the compass. A sure answer stores the measured lens in this
  browser (`skyphoto-lens`), so later shots start from it.
- **First real test (owner, 2026-11-23, evening).** Two things went wrong. (1) Shoot never
  finished and the preview slowly turned white. Not seen on the phone itself, so the cause
  is a best reading: `brighten` asked for the camera's *maximum* exposure, which on some
  phones is seconds a frame; frames then crawl in (the stack waits for two) and the
  picture saturates. Now: exposure held to 1/4 s (`MAX_EXPOSURE`, exposureTime counts
  100 µs), a frame count shown while it stacks, and a give-up after 6 s (`STACK_GIVE_UP`)
  that uses the frames so far or says the camera sent none. (2) Pointed at the ground, it
  called the picture daytime. True to the rule but unhelpful: Shoot now refuses below 10
  degrees (`MIN_ALTITUDE`, from the tilt alone: `cameraAltitude` in js/skyaim.js) and says
  to tilt up; and a bright aim-and-shoot picture is called glare (`NOT_SKY.glare`), never
  daytime, since the visitor is plainly out under the sky trying. If the next test still turns
  white, the ISO request (still the maximum) is the next suspect.
- **The details of each attempt (owner, 2026-11-23).** So the next failure is measured, not
  guessed: every attempt keeps a plain-text log (`shotLog` in js/skyphoto.js), always on,
  folded under the result as "Something look wrong? Details to share", with a Copy button
  and a line asking the visitor to send it to Kaleb. Thrown away by the next attempt or by
  leaving; nothing is sent by the page. It holds: page stamp, browser, screen, cores and
  memory, and the phone's model where Chrome gives it (`userAgentData`; its agent line hides
  the model, and Safari never gives one); the page being hidden (screen locked, another
  app), the camera muted or ended by the phone, and uncaught errors on the page or in the
  worker; the
  camera's capabilities, what was asked, any refusal and the settings after; the first
  event of each sensor type and counts; location as accuracy and latitude to a whole degree
  only; the preview's brightness, exposure and aim every 2 s (10 s after a minute); every
  stacked frame's gap, presentedFrames and brightness; the background, the brightest spots
  and the verdict; and the solver's route, time, confidence, and on a match how far the
  answer was from the compass (`offBy`) and the lens from its guess (`lensVsGuess`), which
  is how the compass tolerance and the 26 mm guess get checked on real phones. Never a
  picture, a file name or a finer place. At most `LOG_MAX` (400) lines.
- **Help us calibrate (owner, 2026-11-24).** The folded details became a "Help us
  calibrate" button and a two-step dialog: why (I saw a problem, with a box to describe it;
  or Sending to help with calibration), then what is in the report in plain words
  (`reportContents`) with the full text behind "Show everything", then **Send by email**: a
  mailto: link to `REPORT_TO` (the address the home page's contact links already show)
  under the fixed subject `REPORT_SUBJECT`, "Sky photo calibration report", so reports can
  be filtered. Owner's choice: email to him, not a form service (no third party sees the
  report) and not the share sheet. A Copy fallback shows when no email app opens.
  - **Location to 0.1 degree** (about 11 km), latitude and longitude (owner, 2026-11-24).
    The phone already works with its exact place; the report needs it only to re-run a
    shot, where 0.1 degree is far inside the compass's 25. Finer adds nothing for
    calibration and points at where the photo was taken, often home.
  - **Enough to re-run a shot here:** the 60 brightest spots' x, y, peak and size; the
    time (JD to 1e-6) and, for aim and shoot, the phone's turn and lens guess; on a match
    the answer's turn and lens and each name's position.
  - **Fitting an email** (`fitForEmail`, `REPORT_MAX_ENCODED` 16,000 encoded characters,
    as some desktop mail apps cut long links): the preview readings are thinned first
    (first and last two kept, the gap marked), then the frames, and only then is the end
    cut, and the dialog says so.
- **False sure answers from few spots, found and fixed (2026-11-24).** Testing the dialog,
  twelve made-up dots on a near-regular grid were "6 stars matched" as faint Orion stars
  (3.7-4.8) by the pattern search, while that answer put Rigel, Betelgeuse, the belt and
  eleven more stars brighter than 3.5 inside the picture, none found. Not a grid quirk:
  **25 of 30 random fields of 12 dots got an answer**; 1 of 30 at 20 dots. The search only
  asked whether the found spots lined up with something (half the brightest 20, to 2.5
  px), and with few spots and 15 lenses x 120 triangles some chance turn always does.
  Two checks in `refine` (js/skysolve.js `BRIGHT_CHECK`, tested in tests/rubin/skysolve):
  - **Bright stars accounted for:** catalogue stars 0.3 mag or more brighter than the
    faintest matched one, inside the matched stars' convex hull (so a roof or trees over
    part of the picture excuse what they cover), must be at least half seen.
  - **Brightness order:** the spots' and stars' brightness ranks must agree (Spearman 0.3
    or more); burnt-out bright stars still keep their rank.
  - Sweeps (scratch scripts, made-up skies at 800x600, 26 mm): random fields of 9-15 dots
    2 answers in 180 (was ~25 in 30); real skies to mag 3-4.8 (8-30 stars, half with a
    cloud edge, fake spots) 96 of 100 named, as before; harsher (a cloud mid-picture and a
    quarter of stars lost) 91 of 100, from 95. A share of 0.6 lost 17 of 76 harsh skies,
    so 0.5. No real sky was ever named wrongly in any sweep. The aim-and-shoot search
    (js/skyaim.js) has its own missing-star cost and is unchanged.
- **Phones and the dark (owner, 2026-11-24).** Pitched four ideas; the owner took night
  mode and the full-screen shooter, with less text on phones and tap-target fixes folded in,
  and accepted large differences between what phones and computers are served.
  - **Night mode** (`rubin/night.js`, colours `js/nightcolors.js`): dim red on black,
    because white and blue light undo dark adaptation (20-30 minutes to regain) and red
    barely touches it. On by itself on a phone once the Sun is 6 degrees down (its own
    low-precision Sun, tested against Madison's noon heights and November dusk), at the
    place aim and shoot saved (0.1 degree, this phone only), else at the time zone's
    longitude and 40 N. The button's choice lasts 12 hours. Pure red text fails the
    contrast floor for protanopes (4.18); `#ff4a2a` clears 5.24. The camera's view and the
    photo are shown grey and multiplied by pure red (`.skyphoto-view::after`): a CSS colour
    filter tried first left bright parts orange and yellow.
  - **Why a classic script in the head:** night mode and the phone layout (`html.phone`)
    must be decided before the page paints, or a phone at night flashes the day colours
    and the computer layout. It also reads `?layout=phone|wide`, which is how the phone
    layout was checked on a computer (the browser tool cannot fake a touch screen).
  - **Phone layout:** one line and "How it works" folded instead of the subtitle; Aim and
    shoot first, full width; text 17 px (the report box 16, below which iOS zooms in);
    answers in plain words, at most eight names ("and 63 more": a rich photo named 71, a
    wall of text) with the numbers under "Technical details", open on a computer.
  - **The shooter:** on a phone aim and shoot fills the screen at the tap (full screen
    where the browser allows; iPhones do not for a div, the fixed layer covers anyway).
    The top bar keeps clear of the front camera (owner, 2026-11-24: its words were partly
    under it on their Android phone): skyphoto.html's viewport has `viewport-fit=cover`
    so the browser reports the cut-out (`env(safe-area-inset-*)`), and the bar's top
    padding is that plus 0.75rem, never under 3rem for a phone that reports nothing;
    the buttons keep clear of the gesture bar the same way.
  - **Exposure from the preview (owner, 2026-11-27).** The first try under a night sky
    (Pixel 8 Pro, Chrome 158) could not take the sky: the camera was turned all the way
    up (ISO 10,666, a quarter-second frame) and a city scene showed at 116-141 of 255, so
    the sky most likely came out too bright (MAX_NIGHT_MEDIAN 110; that attempt sent no
    report). Now, while aiming, every 0.9 s the preview's median is kept between 25 and
    70 (`nextExposure`, js/skyphoto.js): the ISO comes down first (by 4 when over 160,
    else by 2), then the frame shortens; when too dark the frame lengthens to 2,500 (the
    page's limit), then the ISO goes up. Held during the shot; each step is logged
    ("exposure set"). Only where the camera lets a page set them. Untested on a real
    night sky.
  - **Lights, not stars (owner, 2026-11-27).** Pointed at outdoor lights, the same phone
    found four spots in two tight pairs (7 and 13 px apart, matching peaks and sizes) and
    the compass "named" them Rasalhague and Rasalgethi (shown as a guess). Now when at
    least half the spots have a twin (within 20 px, peaks within 15%, sizes within 30%:
    `TWIN`, `twinCount`), `judgeSky` answers "lights" and nothing is named.
  - **Second night test, three shots (owner, 2026-11-27):** the sky came out at 57-62 of
    255 at full ISO, inside the band, so the exposure rightly stayed put; but 1, 0 and 0
    spots were found. The phone was turning 0.7-2.7 degrees a second when Shoot was
    pressed and the 4 frames (1.3 s) were added without lining them up: 10-30 px of smear
    at 21 px a degree. Autofocus was left on (continuous) in the dark. And a lone spot only
    6 above the sky was "named" Hamal by the compass. Owner chose all three fixes:
    - **Steady shutter:** Shoot waits until the phone turns under 0.5 degrees a second for
      1 s (SETTLE_RATE, SETTLE_MS), saying "Hold still…" then "Steady… keep still"; after
      8 s it says to lean the phone on something and keeps the camera up for another try.
    - **Frames lined up** by the phone's own reading at each frame (`frameTurn`,
      `addAligned` in js/skyaim.js): each frame is turned back to where the first
      pointed before it is added, nearest pixel, each pixel averaged over the frames that
      cover it; the picture is matched with the first frame's aim. About 45 ms a frame on
      a desktop. The stack is now 2 s (was 1.2 s).
    - **Focus fixed far:** manual focus at the camera's farthest distance (5.9 m on the
      Pixel 8 Pro, as Chrome reports it); every exposure step re-asks for it, since each
      applyConstraints replaces the last.
    - **Shorter frames, twice the time** (owner's choice, same evening, after asking why
      stillness is still needed if frames are lined up: lining up fixes drift between
      frames, not the smear within one). Frames are now at most a tenth of a second
      (MAX_EXPOSURE 1000, was 2500), the stack runs 4 s (was 2), and the steady shutter
      takes 1 degree a second (was 0.5): about 2 px of smear in a frame. How many frames
      a phone manages in 4 s (and so how much light is gathered) depends on how fast it
      lines each one up; the reports' frame lines show it.
    - **Keep the steady moments** (owner, same evening: "I really don't want to expect
      much of users keeping their phone still"). The steady shutter is gone: Shoot
      starts a 1 s self-timer (the thumb's jolt), then gathers frames for 5 s whatever
      the hand does. Each frame's turn since the last is measured from the sensors
      (`frameRate`); frames under `KEEP_RATE` (2 degrees a second, about 4 px of smear
      in a tenth of a second, above the sensors' own flicker) go into one sum, the rest
      into another, each lined up once. With fewer than 5 steady frames both are used
      and the page says the shot may be blurred. The report's frame lines give each
      frame's rate and whether it was kept; "stacked" gives the counts.
    - **Shown brightened, Save image, calibrate closes** (owner, 2026-11-28, from a chat
      on their phone):
      - A night sky is shown asinh-stretched with its black point at each colour's
        median (`stretchForDisplay`), and max-pooled by however many times the browser
        will shrink it (`maxFilter`, at full size so rings and names still land).
        Display only: findStars and the solver use the photo as taken. A not-sky
        photo is shown as it was. The page says it was brightened and that the glow is
        taken out, so a darkened sky never passes for a dark one (the dark-skies rule).
      - "Save image" after a solve: the stretched picture (not pooled) at its working
        size, rings, names, and a caption band (`saveCaption`: local time, field
        centre, the stars, "brightened"; `SAVE_CAPTION` contrast-tested). A PNG
        download; on an iPhone or iPad the share sheet. No location in it.
      - Help us calibrate: the page cannot know an email was sent (mailto). If the
        page loses focus or is hidden within 1.5 s of "Send by email", the email app
        opened: the window closes and a thank-you shows for 8 s. If not, it stays open
        with "No email app opened? Copy the report".
    - **Out of testing** (owner, 2026-11-30): the "New, still being tested" link on Our
      Cosmic Address is now a button, "Name the stars in your sky", in the sky-photo
      page's button colours; "(test)" and "A test:" are gone from the page. Help us
      calibrate stays. Its noindex was removed the same day, so search engines may list it.
    - **A sitemap** (owner, 2026-11-30): `sitemap.xml` at the repo's root lists the four
      pages (tests/sitemap checks it against every .html page and that none is
      noindex). No lastmod, since every push bumps every page. A robots.txt pointing to
      it would have to be at developerkaleb.github.io/robots.txt, the root of a
      user-site repository that does not exist, so search engines find it only when
      it is submitted in Google Search Console or Bing Webmaster Tools (the owner's to
      do; Google retired its ping address in 2023).
    - **Star names kept apart** (owner, 2026-11-30, from a saved Cassiopeia photo:
      Ruchbah's name was missing, Chi Cas's name sat by Ruchbah's ring, "Mu Andromedae"
      covered Almach's ring). `placeLabels` in js/skyphoto.js, brightest first: eight
      places beside the star, then sixteen ways out at four further distances with a
      short line back to it. A name covers no other name, line or ring; beside its
      star it must be nearer that star than any other; further out no other star may
      be close. With no place left, the fainter name is the one dropped (the saved
      picture's caption still lists every star). On the owner's field at its scale,
      31 of 32 names fit (Gorgonea Tertia, at the edge, does not).
    - **A lone spot is named only if bright** (peak at least `LONE_PEAK`, 40, above the
      sky); otherwise "not enough stars".
  - **Night mode no longer reddens the picture** (owner, 2026-11-27: "I don't like night
    mode making the picture red at all"): the camera's view and the photo keep their own
    colours; only the page around them is red. NIGHT_COLORS.tint is gone. Before that
    (by design): on that test the picture of white
    lights came out very red. The Night mode button turns it off for 12 hours.
    Over the view: the status, "Tilt up N°" or "Aimed N° up", and Steady / Nearly steady
    / Hold still from `turnRate` (degrees a second over 0.6 s, in steps of 0.1 s so
    sensor flicker is not shaking; thresholds 0.25 and 1, a first guess, logged in the
    calibration report at Shoot and over the stack for tuning). Cancel left, a round Shoot
    centre. The screen is kept awake (Wake Lock) while the camera is up, the likely cause
    of a stall being the page hidden; a 60 ms buzz when the shot is taken (not on iPhones).
    The view is `contain`, not `cover`: everything shown is what is shot.
  - Controls everywhere now take the site's button colours (teal and cream) instead of the
    browser's white, and the disabled ones its disabled colours, never opacity.
  - **Unchecked on a real phone:** all of it. The browser tool could not shrink its window,
    so the phone layout was seen at desktop width via `?layout=phone`; no real camera,
    compass or vibration; the red layer over a live camera, full screen on Android, and the
    wake lock are untried.

**Still to do:** a real photo of a clear sky, ideally at 1×, to check the solver itself
and `MAX_NIGHT_MEDIAN`; a first real aim-and-shoot test (see the unchecked list above);
lens distortion is not fitted (fine for main cameras, maybe not ultra-wides).


## The photo's stars on the map (owner, 2026-11-30)

The owner asked for a sky photo to become "renditions of the map on the main page with the
identified stars highlighted like our local stars are", at the level (street, block,
neighborhood) needed to hold every star seen. Of three ways (a link opening the map in 3D;
the same, flat; a small map inside the photo page and its saved picture) the owner chose
the first.

- **The link:** "See these stars on the map", beside Save image, once a photo is named
  for sure or likely (not on a compass's best guess). It opens the Cosmic Address page in a
  new tab, so the photo stays, as `rubin.html?photo=<HIP numbers joined by dots>#rubin-map`
  (`photoLink` in js/skyphoto.js). Only catalogue numbers: no time, no place, so a shared
  link gives nothing away. Planets have no number and are left out: on these maps they sit
  at the Sun. At most 200 stars.
- **Distances:** Hipparcos, the new reduction (van Leeuwen 2007, VizieR I/311), one
  request (`python tools/skystars/fetch.py distances`), built into `js/skydistances.js`
  by `node tools/skystars/build.mjs`; the same source as the notables' distances, which
  the tests check. A star is placed only when its parallax is at least 5 times its
  error (`PLACED_SNR`, about 20%). Otherwise it is a dashed line along its direction from
  the least distance the measurement allows (two errors) to the map's edge, and so is a
  star placed past the edge; never a guessed point. A star the map already marks as a
  notable (Betelgeuse, Deneb, Polaris, Rigel...) takes the notable's distance and source
  instead (within 0.2 degrees), so it is never drawn in two places - the first look had
  two Betelgeuses, Hipparcos's 152 pc and the notable's 168 - and the words say so.
- **The place:** the smallest rung holding every placed star (`photoPlace`): the street
  only for the likes of Sirius and Procyon alone; Cassiopeia the block; Orion (Rigel
  260 pc) the neighborhood. There is no city yet, so anything farther is a dashed line.
- **The view: side-on, not looking along the photo.** Claude first offered a view that
  started looking out along the camera's direction "so at first it matches the photo",
  then found the map's 3D is a parallel projection (no perspective): looking along the
  photo, each star lands at distance times angle from the middle, so the near ones crowd
  the centre and the pattern is lost. So the map opens side-on to the photo's direction
  (`sideOnCamera`): the way the photo looked runs across the picture, to the right where
  the camera allows (it has no roll), each star on a faint line from the Sun, so the lines'
  lengths are the depth. Told the owner; a true view from the Sun would need a
  perspective camera, which the map does not have.
- **The marks:** as the selected star's street is drawn (cream disc sized by luminosity,
  `markPxOf`, named, brighter names first), a click centring on the star; a notable the
  photo shows too (Vega, Betelgeuse) is drawn once, as the photo's. Under the map, the
  words (`photoWords`): how many, the nearest and farthest and how long their light took,
  every star not placed and why; and "Clear the photo's stars", which also takes `photo`
  out of the address.
- The map page loads `js/photomap.js` (and the catalogue) only with `?photo=`, by a
  dynamic import, so the page's preloads and service worker list stay as they were.

**An idea, not built (owner, 2026-11-30):** Hank Green has a video whose idea is "all of
the stars you can see are weird". The owner thinks that is a bit overstated but appears to
hold up, and would like the site to highlight it somehow - "weird" meaning anything from
exceptionally to just pretty uncommon (most stars are faint red dwarfs; the naked-eye ones
are mostly the luminous few, seen from far off). Not ready for build options yet; the
photo's stars on the map (luminosity, distance) are a natural place for it later. Any
claim shown would need sources, like every fact on the site.

## Photo view: the photo's stars, locked on the street (owner, 2026-12-11)

The owner asked for the map opened from a sky photo to stop jumping into the full map and
instead open "locked on the community of stars within 15 lys", centred on the Sun, so the
reader can move about without the map recentring or leaving the local stars, clearly marked
as locked, with a prominent way to unlock it from "photo view".

- **Where:** always the galactic street (`PHOTO_VIEW_PLACE` in js/photomap.js), every
  system within a million AU (15.8 light years), whole view, the Sun in the middle, in 3D
  side-on to the photo (`sideOnCamera`, as before). This replaces opening on the smallest
  place holding every star (`photoPlace`, still in the module and its tests, now unused by
  the page) and framing on them (`photoFrame`, likewise). Most stars bright enough to
  photograph lie past the street; the globe below points to them.
- **Locked:** `centreOn` and `goTo` do nothing; Go to, its Filter, the four place buttons
  (the phone's Places menu) are disabled. Turning, zooming, Flat/3D, Whole view, Show,
  Spacecraft and full screen all work. Picking still shows an orbit, card or size, without
  moving the map; a crowd's "zoom in until they part" zooms where the map is. Hover rows that
  promise centring are reworded (`lockedRow`, through `rowWords` in rubin/rubin.js).
- **Marked:** a 4px outline in the watch colour inside the map's frame, and a badge on its
  top-left corner, "Photo view: locked", with a filled "Unlock map" button (the phone's zoom
  buttons are on the right). Above the photo's words, `lockWords` says what the lock is.
- **Unlocked:** everything works again and the photo's stars stay; the words under the map
  follow wherever it goes (each place's edge). "Back to photo view" locks it again;
  "Clear the photo's stars" ends it. Reloading the link opens photo view again.
- **The photo's stars stand out (owner, 2026-12-11, same day):** each placed star wears a
  ring in the watch yellow, the lock's colour, and in photo view the street's other stars
  fade to the background, unnamed and without their lines down to the plane, as when the
  map is centred on a far star. The photo's Sirius is drawn over the street's own.
- **A globe, not dashed lines (owner, same day):** the dashed stubs at the edge are gone.
  In photo view the photo's stars the picture does not show - past the street, too far for
  Hipparcos, or turned or zoomed out of the picture - share one globe like SagA's at the
  map's foot, left, its arrow and label in the photo's yellow: "Toward" and their names,
  brightest first, separated by commas (`towardLines`). The arrow is the average of their
  directions from here (`photoWay`), so bringing one into view takes it off the list and
  moves the arrow. A first build gave each cluster of directions its own globe; the owner
  asked for the one average instead.
  Unlocked, stars past the edge are not drawn at all, only listed under the map.

## Gaia DR4 (owner, 2026-12-11)

Gaia DR4 came out on 2 December 2026 (66 months of data against DR3's 34; positions at
epoch J2017.5, DR3's were J2016.0). The owner asked for it on the site: the 1% stars with
DR4's better distances, and the black holes, where DR4 changed the nearest one known.

- **Corrected parallaxes (owner's choice):** DR4 gives each star a `tentative_parallax_bias`
  (mas), and its black hole paper uses parallax less that bias. At the site's farthest 1%
  stars the correction is a few percent of the distance, more than the 1% the site states,
  so the site uses the corrected parallax everywhere, makes the 1% cut on it, and says so,
  calling the correction tentative as ESA does. The bias is mostly negative, so most stars
  come out a little nearer.
- **The archive (2026-12-11):** anonymous queries still work. DR4's `random_index` is not
  indexed (even a 20,000-row slice ran out of the 60 seconds), so `tools/gaiastars/
  fetch-dr4.mjs` slices by `source_id`, which is (HEALPix level-12 pixel times 2^35), and
  halves any slice that times out or reaches 50,000 rows. ADQL there still has no CASE.
  A sample of eight sky patches had twice DR3's stars under 1% (42,270 against 21,056), so
  the DR4 set should be about 11.7 million stars, against DR3's 5.8 million.
- **Black holes (owner's rule):** every black hole DR4 confirmed within the space the 1%
  stars fill. `gaiadr4.bh_two_body_orbit` holds the paper's 126 entries (Gaia Collaboration,
  Mazeh, Panuzzo et al. 2026, arXiv 2612.04279); its confidence level 1 is the 26 black holes,
  2 and 3 candidates. Saved as `tools/blackholes/bh_two_body_orbit.csv`, built into
  `js/blackholes.js`. Gaia BH21, about 650 light years (199 pc), with a white dwarf, is the
  nearest known and lies in the Galactic block; Gaia BH1 is now 473 pc (it was 477) and 8.7
  Suns (El-Badry et al. had 9.6). The map's stars end at the neighborhood's edge (1,000 pc),
  so `BLACK_HOLE_REACH_PC` is that for now: ten black holes. DR3's 1% stars reached about
  1,300 pc; DR4's will reach farther, and if they do, whether the neighborhood grows to hold
  them (and the black holes out there) is the owner's call.
- **The words** come from the table only: distance, mass, what circles it (the table's notes
  name a white dwarf and two hot subdwarfs; otherwise "a star"), its period, when found
  (BH1 2022, BH2 2023, BH3 2024, the rest DR4) and the source. The old Gaia BH1 lines about
  its star being Sun-like and as far out as Mars came from El-Badry et al. and are gone.
  Note: the table's notes give BH3's paper as "2023 A&A 686, L2"; it is Panuzzo et al. 2024.
- **The nearest systems (js/nearstars.js)** take DR4 where it measured a star cleanly (RUWE
  under 1.4, or an orbit solution): 30 stars, their parallax errors three to five times
  smaller and their distances moved mostly under 0.1%. Close pairs DR4 fits badly (Luyten
  726-8, Wolf 424, Sirius B, Epsilon Indi B) keep DR3 and the published parallaxes; Struve
  2398 and Groombridge 34 have no parallax in DR4's main table (only acceleration solutions)
  and keep DR3. A wide companion still takes its primary's parallax: give 61 Cygni B its own
  and the line-of-sight noise puts it 130 AU from A instead of 110 (tests/rubin/systems).
- **Size on GitHub Pages:** DR3's set is 126 MB in gaia-stars (a separate Pages site; 1 GB
  limit); DR4's should be about twice that. Both sit side by side only until the switch.
  Visitors load the tiles in view under the star budget, so bandwidth does not grow with it.

### The neighborhood stretched to 2,000 pc (owner, 2026-12-14)

The owner's call, asked above: a neighborhood is a subunit of the city (the galaxy) drawn
about us, so it reaches as far as Gaia's 1% stars do, and takes the black holes in that space.

- **The DR4 tiles** (`node --max-old-space-size=8192 tools/gaiastars/build.mjs --dr4 --max-pc
  100000`, then `names.mjs --dr4`): 12,421,974 stars (DR3: 5,837,823), 10,114 tiles, 99 MB
  of tiles and 100 MB of ID files; 264 MB in all with the name files. 993,509 rows fell over
  1% once corrected and were left out. 58,092 stars named; 403,058 of DR3's 481,045 stars with
  identifiers matched a DR4 star in the set.
- **How far they reach** (stars per 100 pc shell): 1.5 million at 400 pc, 360,000 at 1,000,
  104,000 at 1,300, 3,600 at 2,000, none past 2,300. So `NEIGHBORHOOD_PC` is 2,000: 21 black
  holes (Gaia BH21 in the block, twenty in the neighborhood, BH2 and BH3 among them); BH7, 2,118
  pc out, is just past it.
- **The brightness cut** (`magLimitOf`): DR4's median parallax error on its 1% stars is 0.0088
  mas at G 13, 0.0186 at 15, 0.049 at 17: DR3's 1.58 times a magnitude from half its floor. So
  `PARALLAX_FLOOR_MAS` is 0.0075 and `COMPLETE_TO_PC` 1,200 (was 600). The block now shows stars
  to absolute G 9.6 (was 8.1); the neighborhood to 2.8. Past about 1,300 pc the stars thin as
  Gaia's do, so the outer black holes (BH5, BH8, BH14) sit in sparse sky: that is the data.
- Unnamed stars are called "Gaia DR4 <id>", from the tiles' own index (`releaseOf`), so
  `?stars=` pointed at the DR3 folder still says DR3. Tabby's Star is placed by DR4 (437.9 pc).
- **To go live, in this order:** copy `tools/gaiastars/out/dr4-100000pc` to gaia-stars as
  `dr4-1pct` and push it there first; then push the site, whose `STARS_ROOT` names
  `/gaia-stars/dr4-1pct`. Pushed the other way round, the map has no stars until the tiles land.
  Keep `dr3-1pct` until the site has run on DR4 for a while; both fit (126 + 264 MB of 1 GB).

### Young stars and spiral arms in the neighborhood (owner, 2026-12-14)

The neighborhood looked like "a blob of light": the 1% stars fill a ball around the Sun,
and arms are young-star and gas features. Two layers were added, both unpushed until the
owner says push (young tiles go to gaia-stars as `young-zari2021` first, then the site).

- **Young stars** (`tools/gaiastars/young.mjs`): Zari et al. 2021's OBA "filtered" sample
  from VizieR's Harvard mirror (J/A+A/650/A112; ESA's TAP was down, GAVO too slow), kept
  where the d16-d84 spread is under 10% of the distance: 322,678 stars, 2.6 MB of tiles.
  The neighborhood shows them by default ("Young stars only" in Show; the owner: the
  default should not show dimmer stars, as truer to life). Drawn as soft uniform dots,
  no spotlight, every tile in view (`descendPx: 0`). Even so, inside 2,000 pc young stars
  spread almost evenly: the Sun is in the Local Arm, and Sagittarius and Perseus only
  start at the rim.
- **Spiral arms** (`js/spiralarms.js`, `js/masers.js` from `tools/spiralarms/build.mjs`):
  Reid et al. 2019's log-periodic fits (Table 2, typed in: VizieR has only Table 1) and
  their 199 masers. A band holds 90% of an arm's regions (1.645 sigma, width growing 42 pc
  per kpc); solid over the azimuth range of measured masers, hatched with the map's
  "not yet seen" pattern for EXTEND_DEG (40) beyond. pdftotext scrambles Table 2's
  columns: read by tangency (Norma 327.5, Sct 306.1, Sgr 285.6) and the text (Outer's
  kink at 18 degrees); Local's kink is 9, Perseus's 40. Arms are drawn from the
  neighborhood out, clipped to the place's edge, in the plane through the Sun. Maser
  arm codes CtN and CrN (not in the paper's legend) are taken as Centaurus and Carina.
- **The flat view squashes all of it**: it looks down on Earth's orbit, about 60 degrees
  off the galaxy's plane. Face-on is `&view=3d&turn=90&tilt=60.2`.

### From above the galaxy (owner, 2026-12-15)

A third button beside Flat and 3D, shown only in galactic places (block, neighborhood):
3D with the camera looking down the galaxy's north pole (`ABOVE_GALAXY` in
js/rubinview.js, computed by `cameraFacing` from `galacticToMap([0, 0, 1])`: turn 90.0,
tilt 60.2). Pressed while the camera is within a degree of it; a drag makes it plain 3D
again. In that view the distance rings lie in the galaxy's plane (circles; in Earth's
plane they stretched to twice the distance named), the drop lines to Earth's plane are
left out, and the "Toward SagA" globe shows. `?view=galaxy` opens it. The galactic centre
comes out to the right: the camera has only turn and tilt, no roll, so up can't be chosen.

### Photo view zooms out past the street (owner, 2026-12-15)

Locked photo view used to stop at the galactic street's whole view (15.8 light years),
so most of a photo's stars sat in the "Toward" globe. Now a view may carry `minZoom`
(`minZoomOf` in js/rubinview.js; 1 unless set): photo view sets it so the map zooms out
until the photo's farthest measured star (plus a tenth, at most 2,000 pc) is in the
picture, and its stars are drawn out to there (`photoEdgePc`). Stars join the map as
they come into view and leave the globe. Unlocking puts the street's usual limit back.

### The photo's stars listed under the map (owner, 2026-12-15)

A big photo's names crowded the map's side in the "Toward" globe's label. Now the
globe says "Toward N of your stars" unless its names fit one line (`towardLabel`), and
every star of the photo is listed under the map (`photoList` in js/photomap.js),
nearest first, with where it stands as the map turns and zooms: on the map, zoom out to
see it, turned out of the picture, past this map's edge, or too far to measure. Locked,
a name zooms out about the Sun until its star is in, and marks it (dashed ring, named
first); unlocked, it centres the map on it. Lines from the Sun are drawn only to stars in
the picture: with the wider zoom, lines to every star off the picture fanned off the map.
