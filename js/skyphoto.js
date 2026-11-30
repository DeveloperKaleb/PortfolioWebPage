/* Sky photos, step 1: finding the stars in a picture of the night sky, and deciding
 * whether a picture is one. Pure: it takes pixels as arrays, so it is tested on made-up
 * skies. Matching the stars found against a catalogue (plate solving) comes next; see
 * NOTES.md, "Sky photos".
 *
 * Pictures arrive shrunk (MAX_SIDE) so a phone's 12-50 megapixel photo costs tens of
 * megabytes at most, not hundreds.
 */

/** Longest side, in pixels, a photo is shrunk to before it is searched. */
export const MAX_SIDE = 1600;

/** Brightness 0-255 from RGBA bytes (Rec. 709 weights), one Float32 a pixel. */
export function toGray(rgba, width, height) {
    const gray = new Float32Array(width * height);
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
        gray[i] = 0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2];
    }
    return gray;
}

/** The size a photo is drawn at before searching: the same shape, no side over MAX_SIDE. */
export function fitSize(width, height, max = MAX_SIDE) {
    const scale = Math.min(1, max / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function median(values) {
    const sorted = Float32Array.from(values).sort();
    const n = sorted.length;
    return n === 0 ? 0 : n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}

/* A picture cell by cell: each cell's median and its noise (1.4826 x the median absolute
   deviation, which is the standard deviation for Gaussian noise and is not pulled up by
   the stars themselves). Every other pixel of a cell is enough. Run on the photo for the
   sky's level, and on the smoothed photo for the noise a star must beat: measured there
   rather than worked out from the photo's, because shrinking and JPEG leave neighbouring
   pixels' noise alike, so smoothing takes less of it away than it would from a clean
   sensor's. */
const CELL = 48;
function skyGrid(gray, width, height) {
    const cols = Math.ceil(width / CELL), rows = Math.ceil(height / CELL);
    const level = new Float32Array(cols * rows), noise = new Float32Array(cols * rows);
    const sample = [];
    for (let cy = 0; cy < rows; cy++) {
        for (let cx = 0; cx < cols; cx++) {
            sample.length = 0;
            for (let y = cy * CELL; y < Math.min(height, (cy + 1) * CELL); y += 2) {
                for (let x = cx * CELL; x < Math.min(width, (cx + 1) * CELL); x += 2) sample.push(gray[y * width + x]);
            }
            const m = median(sample);
            const mad = median(sample.map((v) => Math.abs(v - m)));
            level[cy * cols + cx] = m;
            // Never under half a grey level: a phone's night sky is often crushed to near
            // black, where the measured noise is nearly nil and a cloud's 2-level ripple
            // (one JPEG rounding step) would pass as a star (the owner's photos, 2026-11-22).
            noise[cy * cols + cx] = Math.max(1.4826 * mad, 0.5);
        }
    }
    return { cols, rows, level, noise };
}

/* The sky's level at a pixel, between the centres of the cells around it, so a sky that
   brightens toward the horizon is followed rather than stepped. */
function skyAt(grid, x, y) {
    const gx = Math.min(Math.max(x / CELL - 0.5, 0), grid.cols - 1);
    const gy = Math.min(Math.max(y / CELL - 0.5, 0), grid.rows - 1);
    const x0 = Math.floor(gx), y0 = Math.floor(gy);
    const x1 = Math.min(x0 + 1, grid.cols - 1), y1 = Math.min(y0 + 1, grid.rows - 1);
    const fx = gx - x0, fy = gy - y0;
    const at = (a, b) => grid.level[b * grid.cols + a];
    return (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
}

/** How a picture looks overall: its median brightness, its noise, and how much is burnt white. */
export function photoStats(gray) {
    const step = Math.max(1, Math.floor(gray.length / 40000));
    const sample = [];
    let white = 0, seen = 0;
    for (let i = 0; i < gray.length; i += step) { sample.push(gray[i]); seen++; if (gray[i] >= 250) white++; }
    return { median: median(sample), white: white / seen };
}

/**
 * The stars in a picture, brightest first: { x, y, flux, peak, size }, x and y to a
 * fraction of a pixel. A star must stand SIGMA noise levels above the sky after a 3x3
 * smoothing, be the brightest point within RADIUS, and be neither a single hot pixel
 * (all its light in one pixel) nor a smear wider than MAX_SIZE (a cloud edge, a lit
 * window, a streetlight's glow), nor wider than COMPACT unless it is bright.
 */
export const SIGMA = 6; // 5 let JPEG noise clumps through on a made-up sky (NOTES.md)
export const RADIUS = 4;
/* 16, not 8: a bright star or planet in a phone photo is a bloated, burnt-out disc (a
   made-up Jupiter at 8 px was thrown away). The Moon (about 12 px at a 26 mm lens) gets
   through and is simply matched to nothing. */
export const MAX_SIZE = 16;
/* Faint stars are points, all the camera's own small size (2.5-3.5 px in the owner's
   phone photos of 2026-11-22, at MAX_SIDE); only a bright one bloats. So a spot wider
   than COMPACT counts only if its peak is at least BLOATED_PEAK (0-255) above the sky.
   Those photos were mostly lit cloud on a near-black sky: its texture came through as
   dozens of wide, faint "stars" (4.8-15.8 px, peaks 2-13) that hid the three real ones. */
export const COMPACT = 6;
export const BLOATED_PEAK = 64;
/* A star is measured out to three times RADIUS, so a wide smear is seen whole rather than
   cut down to star size by the window, and a bloated bright star's light is all counted. */
const MEASURE = 3 * RADIUS;
export function findStars(gray, width, height, { limit = 300 } = {}) {
    const grid = skyGrid(gray, width, height);
    const sky = new Float32Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) sky[y * width + x] = skyAt(grid, x, y);
    const rest = new Float32Array(width * height);
    for (let i = 0; i < rest.length; i++) rest[i] = gray[i] - sky[i];
    // 3x3 mean: one hot pixel drops to a ninth, a star (a few pixels wide) far less.
    const smooth = new Float32Array(width * height);
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            let s = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += rest[(y + dy) * width + x + dx];
            smooth[y * width + x] = s / 9;
        }
    }
    const noise = skyGrid(smooth, width, height);
    const stars = [];
    const edge = MEASURE + 1;
    for (let y = edge; y < height - edge; y++) {
        for (let x = edge; x < width - edge; x++) {
            const i = y * width + x;
            const v = smooth[i];
            if (v < SIGMA * noise.noise[Math.floor(y / CELL) * noise.cols + Math.floor(x / CELL)]) continue;
            let top = true;
            for (let dy = -RADIUS; dy <= RADIUS && top; dy++) {
                for (let dx = -RADIUS; dx <= RADIUS; dx++) {
                    const w = smooth[i + dy * width + dx];
                    if (w > v || (w === v && (dy < 0 || (dy === 0 && dx < 0)))) { top = false; break; }
                }
            }
            if (!top) continue;
            const star = measure(rest, smooth, width, x, y);
            if (!star) continue;
            if (star.size > MAX_SIZE) continue;
            if (star.size > COMPACT && star.peak < BLOATED_PEAK) continue;
            if (star.peak > 0.6 * star.flux) continue;
            stars.push(star);
        }
    }
    stars.sort((a, b) => b.flux - a.flux);
    return stars.slice(0, limit);
}

/* A star's width first: the area of the smoothed picture above half the smoothed peak,
   out to MEASURE, read as a circle's diameter (its FWHM, a little widened by the
   smoothing); read that way it is not pulled up by the sky's noise as moments would be.
   Then its centroid and light within a window as wide as it is (RADIUS at least), so a
   bloated bright star's light is all counted and a faint one's window holds little noise. */
function measure(rest, smooth, width, x0, y0) {
    // Square rings outward, stopping at the first with nothing above half: a neighbour
    // further out is not counted into this star.
    const half = smooth[y0 * width + x0] / 2;
    let area = 0;
    for (let d = 0; d <= MEASURE; d++) {
        let ring = 0;
        for (let dy = -d; dy <= d; dy++) {
            for (let dx = -d; dx <= d; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
                if (smooth[(y0 + dy) * width + x0 + dx] > half) ring++;
            }
        }
        if (ring === 0) break;
        area += ring;
    }
    const size = 2 * Math.sqrt(area / Math.PI);
    const r = Math.min(MEASURE, Math.max(RADIUS, Math.ceil(size)));
    let flux = 0, sx = 0, sy = 0, peak = 0, near = 0;
    for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
            const v = rest[(y0 + dy) * width + x0 + dx];
            if (v <= 0) continue;
            flux += v;
            if (v > peak) peak = v;
            // The centre from the middle only, where a neighbour's light cannot reach.
            if (Math.abs(dx) <= RADIUS && Math.abs(dy) <= RADIUS) { near += v; sx += v * dx; sy += v * dy; }
        }
    }
    if (flux <= 0 || near <= 0) return null;
    return { x: x0 + sx / near, y: y0 + sy / near, flux, peak, size };
}

/* The polite answers, by reason. */
export const NOT_SKY = {
    bright: "This looks like a daytime or indoor picture. Star finding works on a photo of the night sky, taken outside after dark. Night mode helps, if your phone has it.",
    // Aim and shoot: the camera is known to be pointing up at the sky, so a bright picture
    // is told as glare (or the camera turning itself up), not as an indoor photo.
    glare: "The picture came out too bright to show stars. Point away from streetlights and lit buildings, at the darkest patch of sky you can see.",
    few: "We couldn't find enough stars in this picture to work out which part of the sky it shows. Clouds, haze or city glow may be hiding them. Try a photo taken outside at night, pointed up at a clear patch of sky, away from streetlights and roof lights if you can. Holding the phone very still (or leaning it on something) helps a lot.",
    unmatched: "We found the stars but couldn't match them to the sky. Some may not be stars at all (thin cloud, lights, planes), or there may be too few real ones to make out a pattern. A clear night works best.",
    slow: "We found the stars but couldn't work out which part of the sky this is in the time we allow. A photo of a clear patch of sky, with more stars in it, may work better.",
    lights: "These look like lights rather than stars: they come in matching pairs, which stars almost never do (a lamp and its reflection in the lens, or two lamps side by side). Point at a patch of sky away from lights and try again.",
};

/* Lights, not stars (owner, 2026-11-27). Pointed at outdoor lights, the owner's phone found
   four "stars" in two tight pairs - each pair a few pixels apart, the same brightness and
   size - and the compass matched them to Rasalhague and Rasalgethi. A lamp and its
   reflection in the lens (or two lamps on one pole) make such twins; real stars that close
   and that alike are rare in a phone photo. So when at least half the spots have a twin,
   nothing is named. */
export const TWIN = { px: 20, peak: 0.85, size: 0.7 };
const twins = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= TWIN.px
    && Math.min(a.peak, b.peak) >= TWIN.peak * Math.max(a.peak, b.peak)
    && Math.min(a.size, b.size) >= TWIN.size * Math.max(a.size, b.size);
/** How many of the spots have a near-identical twin close by. */
export function twinCount(stars) {
    return stars.filter((s, i) => stars.some((t, j) => i !== j && twins(s, t))).length;
}

/* Below this 35 mm-equivalent focal length a photo came from a phone's ultra-wide (0.5x)
   lens: 13-16 mm on current phones, against 23-28 mm for the main lens. The owner's first
   real photos (2026-11-22) were all 12 mm. Its edges bend the sky, which the matching
   does not allow for yet, and it spreads the stars thin. */
export const ULTRA_WIDE_MM = 20;
export const LENS_TIP = "Your phone took this photo with its ultra-wide (0.5×) lens. Switching to 1× before you take it usually catches more stars, and doesn't bend the edges of the picture.";
/** The lens tip for a photo whose EXIF says it came from the ultra-wide lens, else ''. */
export function lensTip(mm35) {
    return mm35 && mm35 < ULTRA_WIDE_MM ? LENS_TIP : '';
}

/** Fewest stars a picture needs before matching is worth trying. */
export const MIN_STARS = 8;
/** Brightest a night sky's median is allowed to be (0-255). Provisional: to be set from real phone photos. */
export const MAX_NIGHT_MEDIAN = 110;

/** Whether a picture is a night sky worth matching: { ok: true } or { ok: false, reason, message }.
    A shot aimed with the phone's sensors (js/skyaim.js) needs only one star. */
export function judgeSky(stats, stars, { minStars = MIN_STARS } = {}) {
    if (stats.median > MAX_NIGHT_MEDIAN) return { ok: false, reason: 'bright', message: NOT_SKY.bright };
    if (stars.length >= 2 && twinCount(stars) * 2 >= stars.length) return { ok: false, reason: 'lights', message: NOT_SKY.lights };
    if (stars.length < minStars) return { ok: false, reason: 'few', message: NOT_SKY.few };
    if (stars.length === 1 && stars[0].peak < LONE_PEAK) return { ok: false, reason: 'few', message: NOT_SKY.few };
    return { ok: true };
}

/* One spot alone is named (by the compass) only if it is bright: a planet or a bright star
   (owner, 2026-11-27). The owner's phone named a lone spot only 6 above the sky "Hamal"
   - barely more than noise, and nothing to check it against. */
export const LONE_PEAK = 40;

/* The camera's exposure, set from the live preview (owner, 2026-11-27). Turned all the way
   up (the most sensitive ISO the camera allows and a quarter-second frame) the owner's
   Pixel 8 Pro showed a city scene at 116-141 of 255 and could not take a sky that was not
   too bright. So while aiming, the preview's median is kept between EXPOSURE.low and
   EXPOSURE.high: the ISO comes down first when it is too bright (the frame stays long,
   gathering light), and the frame lengthens first when too dark, up to the page's limit.
   Under a truly dark sky it simply stays at the top. */
export const EXPOSURE = { low: 25, high: 70 };
/** The next { iso, exposureTime } for a preview median (0-255), within the camera's
    caps { iso: {min, max}, exposureTime: {min, max} } and the page's longest frame; null to
    leave it as it is. Halves or doubles a step, or quarters when far too bright. */
export function nextExposure({ median, iso, exposureTime }, caps, longest) {
    const isoMin = caps.iso?.min ?? iso, isoMax = caps.iso?.max ?? iso;
    const timeMin = caps.exposureTime?.min ?? exposureTime;
    const timeMax = Math.min(caps.exposureTime?.max ?? exposureTime, longest);
    if (median > EXPOSURE.high) {
        const step = median > 160 ? 4 : 2;
        if (iso > isoMin) return { iso: Math.max(isoMin, Math.round(iso / step)), exposureTime };
        if (exposureTime > timeMin) return { iso, exposureTime: Math.max(timeMin, exposureTime / step) };
        return null;
    }
    if (median < EXPOSURE.low) {
        if (exposureTime < timeMax) return { iso, exposureTime: Math.min(timeMax, exposureTime * 2) };
        if (iso < isoMax) return { iso: Math.min(isoMax, Math.round(iso * 2)), exposureTime };
        return null;
    }
    return null;
}

/* What a photo's EXIF says that the search can use: the 35 mm-equivalent focal length
   (tag 0xA405), and when it was taken (DateTimeOriginal, 0x9003, with its time zone,
   OffsetTimeOriginal, 0x9011, when the phone wrote one). Only these are read; nothing
   else in the file is looked at or kept. Returns { mm35, taken } with either missing
   (null) when the file does not say, or is not a JPEG. */
export function readExif(bytes) {
    const none = { mm35: null, taken: null };
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b[0] !== 0xff || b[1] !== 0xd8) return none;
    let p = 2;
    while (p + 4 < b.length && b[p] === 0xff) {
        const marker = b[p + 1], size = (b[p + 2] << 8) | b[p + 3];
        if (marker === 0xe1 && String.fromCharCode(...b.subarray(p + 4, p + 8)) === 'Exif') return readTiff(b, p + 10, size - 8) ?? none;
        if (marker === 0xda) break;
        p += 2 + size;
    }
    return none;
}
function readTiff(b, start, length) {
    const end = Math.min(b.length, start + length);
    const little = b[start] === 0x49;
    const u16 = (o) => (o + 2 > end ? 0 : little ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
    const u32 = (o) => (o + 4 > end ? 0 : little ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
    const ascii = (o, n) => String.fromCharCode(...b.subarray(o, Math.min(o + n, end))).replace(/\0.*$/, '');
    const entries = (ifd) => {
        const at = start + ifd, n = u16(at), out = new Map();
        for (let k = 0; k < n && at + 2 + 12 * k + 12 <= end; k++) {
            const e = at + 2 + 12 * k;
            out.set(u16(e), { type: u16(e + 2), count: u32(e + 4), at: e + 8 });
        }
        return out;
    };
    const ifd0 = entries(u32(start + 4));
    const exifPtr = ifd0.get(0x8769);
    if (!exifPtr) return null;
    const exif = entries(u32(exifPtr.at));
    const value = (tag) => {
        const e = exif.get(tag);
        if (!e) return null;
        if (e.type === 3) return u16(e.at);
        if (e.type === 2) return ascii(e.count > 4 ? start + u32(e.at) : e.at, e.count);
        return null;
    };
    const mm = value(0xa405);
    const when = value(0x9003), zone = value(0x9011);
    let taken = null;
    const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(when ?? '');
    if (m) {
        const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${/^[+-]\d\d:\d\d$/.test(zone ?? '') ? zone : ''}`;
        const d = new Date(iso);
        if (!Number.isNaN(d.getTime())) taken = d;
    }
    return { mm35: mm > 0 ? mm : null, taken };
}

/* ---- The details of one attempt (owner, 2026-11-23) ----
   What the page asked the camera and sensors for, what it got, frame by frame, and what the
   analysis made of it, as plain text the visitor can copy and send if something went wrong.
   Kept only in the page: thrown away by the next attempt or by leaving. No picture, and no
   place finer than a whole degree of latitude. */

/** Lines kept per attempt; a long wait with the camera open must not grow without end. */
export const LOG_MAX = 400;

/** One value as the log writes it: numbers to 4 figures, {min, max} as a range, lists
    joined, nothing as "none". */
export function logValue(v) {
    if (v == null) return 'none';
    if (typeof v === 'number') return Number.isFinite(v) ? String(Number.isInteger(v) ? v : Number(v.toPrecision(4))) : String(v);
    if (Array.isArray(v)) return `[${v.map(logValue).join(', ')}]`;
    if (typeof v === 'object') {
        if ('min' in v && 'max' in v) return `${logValue(v.min)}-${logValue(v.max)}`;
        return `{${Object.entries(v).map(([k, x]) => `${k} ${logValue(x)}`).join(', ')}}`;
    }
    return String(v);
}

/** One line: seconds since the attempt began, what happened, and its figures. */
export function logLine(seconds, what, fields = {}) {
    const parts = Object.entries(fields).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${logValue(v)}`);
    return `${seconds.toFixed(2).padStart(7)} s  ${what}${parts.length ? `: ${parts.join(', ')}` : ''}`;
}

/** A log for one attempt. now() is in milliseconds (performance.now on the page). */
export function shotLog(now) {
    const start = now();
    const lines = [];
    let dropped = 0;
    return {
        add(what, fields) {
            if (lines.length < LOG_MAX) lines.push(logLine((now() - start) / 1000, what, fields));
            else dropped++;
        },
        text() {
            return dropped ? `${lines.join('\n')}\n(${dropped} more lines not kept)` : lines.join('\n');
        },
    };
}

/** Mean brightness 0-255 of RGBA bytes, from every step-th pixel: cheap enough per frame. */
export function meanBrightness(rgba, step = 97) {
    let sum = 0, n = 0;
    for (let p = 0; p < rgba.length; p += 4 * step) { sum += 0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2]; n++; }
    return n ? sum / n : 0;
}

/* ---- Help us calibrate (owner, 2026-11-24) ----
   The details of an attempt, sent by the visitor's own email app (a mailto: link: the site
   has no server, and no third party sees the report), to the address the home page's
   contact links already show, under one subject so reports are easy to find and filter.
   The visitor is shown exactly what will be sent before their email app opens. */
export const REPORT_TO = 'kalajholt@gmail.com';
export const REPORT_SUBJECT = 'Sky photo calibration report';
/** Why the visitor is sending, as the dialog offers it and the report says it. */
export const REASONS = { problem: 'I saw a problem', calibration: 'Sending to help with calibration' };
/** The longest body, URL-encoded, put in a mailto: link. Phones' mail apps take far more,
    but some desktop ones cut long links short; repeated lines are thinned to fit first. */
export const REPORT_MAX_ENCODED = 16000;

/** The email's body: why, the visitor's own words if any, then the details. */
export function reportBody({ reason, words = '', logText }) {
    const head = [`Why: ${REASONS[reason] ?? reason}`];
    if (words.trim()) head.push(`What they saw: ${words.trim()}`);
    return `${head.join('\n')}\n\n--- Details ---\n${logText}\n`;
}

/** What a report holds, in plain words, read from its details: for step 2 of the dialog. */
export function reportContents(logText) {
    const has = (re) => re.test(logText);
    const out = ['Your reason, and your words if you wrote any', 'Your phone and browser (the model where the browser gives it)'];
    if (has(/ file: /)) out.push("The photo's size and lens (not the photo itself, or its name)");
    if (has(/ camera can do: | camera opened: /)) out.push('What the camera was asked for and what it did, frame by frame');
    if (has(/ first deviceorientation/)) out.push('Where the phone said it was pointing (compass and tilt)');
    if (has(/ location: /)) out.push('Your location to about 11 km (0.1°), and its accuracy');
    if (has(/ stars found /)) out.push('Where the stars were found in the picture, and how bright (positions only, no picture)');
    if (has(/ matching: /)) out.push('Which stars it named, and how sure it was');
    if (has(/ unexpected error| crashed| failed| could not /)) out.push('Any errors along the way');
    out.push('No picture, no file name, and no location finer than 0.1°');
    return out;
}

const encodedLength = (s) => encodeURIComponent(s).length;

/* Keeps the first and last `keep` of the lines matching `re`, the rest replaced by a note
   where they were. */
function thin(lines, re, keep, word) {
    const at = lines.map((l, i) => (re.test(l) ? i : -1)).filter((i) => i >= 0);
    if (at.length <= 2 * keep + 1) return lines;
    const drop = new Set(at.slice(keep, at.length - keep));
    const out = [];
    lines.forEach((l, i) => {
        if (!drop.has(i)) out.push(l);
        else if (i === at[keep]) out.push(`(${drop.size} ${word} lines left out to fit in an email)`);
    });
    return out;
}

/** The details made to fit an email: the preview's repeated readings thinned first, then
    the frames, and only then cut short at the end. Says whether anything was left out. */
export function fitForEmail(logText, budget = REPORT_MAX_ENCODED) {
    let lines = logText.split('\n');
    if (encodedLength(logText) <= budget) return { text: logText, cut: false };
    for (const [re, keep, word] of [[/ s {2}preview: /, 2, 'preview'], [/ s {2}frame: /, 3, 'frame'], [/ s {2}preview: /, 0, 'preview']]) {
        lines = thin(lines, re, keep, word);
        if (encodedLength(lines.join('\n')) <= budget) return { text: lines.join('\n'), cut: true };
    }
    const end = '(cut short here: the rest did not fit in an email)';
    while (lines.length > 1 && encodedLength([...lines, end].join('\n')) > budget) lines.pop();
    return { text: [...lines, end].join('\n'), cut: true };
}

/** The mailto: link for a report. */
export function reportLink(body) {
    return `mailto:${REPORT_TO}?subject=${encodeURIComponent(REPORT_SUBJECT)}&body=${encodeURIComponent(body)}`;
}

/* ---- The picture as shown and saved (owner, 2026-11-28) ----
   Display only: the stars are found and named from the photo as taken, never from this. */

/** Each colour's median, the sky's own level (most of a night photo is sky). */
export function skyLevel(rgba) {
    const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
    for (let i = 0; i < rgba.length; i += 4) { hist[0][rgba[i]]++; hist[1][rgba[i + 1]]++; hist[2][rgba[i + 2]]++; }
    const half = rgba.length / 8;
    return hist.map((h) => { let n = 0; for (let v = 0; v < 256; v++) { n += h[v]; if (n >= half) return v; } return 255; });
}

/* An asinh stretch with its black point at the sky's level: faint stars brought up a long
   way, bright ones kept from turning flat white, and colours kept (the stretch is worked
   out on the brightness and each colour scaled by the same amount). */
export const STRETCH = 12;
export function stretchForDisplay(rgba, { beta = STRETCH, sky = skyLevel(rgba) } = {}) {
    const out = new Uint8ClampedArray(rgba.length);
    const range = Math.max(1, 255 - Math.min(...sky));
    const norm = Math.asinh(beta);
    for (let i = 0; i < rgba.length; i += 4) {
        const r = Math.max(0, rgba[i] - sky[0]) / range;
        const g = Math.max(0, rgba[i + 1] - sky[1]) / range;
        const b = Math.max(0, rgba[i + 2] - sky[2]) / range;
        const l = (r + g + b) / 3;
        const k = l > 0 ? Math.asinh(beta * l) / (norm * l) : 0;
        out[i] = Math.round(Math.min(1, r * k) * 255);
        out[i + 1] = Math.round(Math.min(1, g * k) * 255);
        out[i + 2] = Math.round(Math.min(1, b * k) * 255);
        out[i + 3] = 255;
    }
    return out;
}

/* Each pixel the brightest of the k-by-k block around it, so when the browser shrinks the
   picture by k to fit the screen (averaging k-by-k blocks), a one-pixel star keeps its
   brightness rather than fading into the sky: max-pooling, at the picture's own size, so
   the rings and names drawn over it still land on their stars. */
export function maxFilter(rgba, width, height, k) {
    if (k < 2) return rgba;
    const lo = Math.floor((k - 1) / 2), hi = k - 1 - lo;
    const across = new Uint8ClampedArray(rgba.length);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const from = Math.max(0, x - lo), to = Math.min(width - 1, x + hi);
            for (let c = 0; c < 3; c++) {
                let m = 0;
                for (let s = from; s <= to; s++) m = Math.max(m, rgba[(y * width + s) * 4 + c]);
                across[(y * width + x) * 4 + c] = m;
            }
            across[(y * width + x) * 4 + 3] = 255;
        }
    }
    const out = new Uint8ClampedArray(rgba.length);
    for (let y = 0; y < height; y++) {
        const from = Math.max(0, y - lo), to = Math.min(height - 1, y + hi);
        for (let x = 0; x < width; x++) {
            for (let c = 0; c < 3; c++) {
                let m = 0;
                for (let s = from; s <= to; s++) m = Math.max(m, across[(s * width + x) * 4 + c]);
                out[(y * width + x) * 4 + c] = m;
            }
            out[(y * width + x) * 4 + 3] = 255;
        }
    }
    return out;
}

/* The named stars on the Cosmic Address map, where they really are (js/photomap.js reads
   the link; owner, 2026-11-30). Only their catalogue numbers go in it, never the photo's
   time or place, so a shared link gives nothing away. Planets have none: they are in the
   Solar System, at the Sun on that map's scale. */
export const MAP_PAGE = '/PortfolioWebPage/rubin/rubin.html';
export const PHOTO_LINK_MAX = 200;
export function photoLink(matches) {
    const hips = [...new Set(matches.filter((m) => !m.planet && Number.isInteger(m.hip) && m.hip > 0).map((m) => m.hip))].slice(0, PHOTO_LINK_MAX);
    return hips.length ? `${MAP_PAGE}?photo=${hips.join('.')}#rubin-map` : null;
}

/** The saved picture's caption: when, where in the sky, and which stars, in lines. */
export const SAVE_CAPTION = { text: '#ffffff', background: '#000000' };
export function saveCaption({ when, centre, matches, unsure = false }) {
    const pad = (n) => String(n).padStart(2, '0');
    const zone = -when.getTimezoneOffset();
    const at = `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())} ${pad(when.getHours())}:${pad(when.getMinutes())}`
        + ` (UTC${zone >= 0 ? '+' : '−'}${pad(Math.floor(Math.abs(zone) / 60))}:${pad(Math.abs(zone) % 60)})`;
    const hours = ((centre.ra / 15) % 24 + 24) % 24;
    let h = Math.floor(hours), m = Math.round((hours - h) * 60);
    if (m === 60) { h = (h + 1) % 24; m = 0; }
    const tenths = Math.round(centre.dec * 10) / 10; // so -0.04 reads +0.0, not −0.0
    const dec = `${tenths < 0 ? '−' : '+'}${Math.abs(tenths).toFixed(1)}°`;
    const mark = unsure ? '?' : '';
    const named = [...matches].sort((a, b) => a.mag - b.mag).filter((s) => !/^HIP /.test(s.name)).map((s) => `${s.name}${mark}`);
    const others = matches.length - named.length;
    const stars = [named.join(', '), others && `${others} catalogue ${others === 1 ? 'star' : 'stars'}`].filter(Boolean).join(', and ');
    return [
        `${at} · centre RA ${h}h ${pad(m)}m, Dec ${dec}`,
        `${unsure ? 'A best guess: ' : ''}${stars}`,
        'Stars named by developerkaleb.github.io/PortfolioWebPage (brightened to show faint stars)',
    ];
}

/* ---- Where the star names go (owner, 2026-11-30) ----
   The owner's Cassiopeia photo lost Ruchbah's name (its four places were taken by
   brighter neighbours' names), "Mu Andromedae" was written over Almach's ring, and Chi
   Cas's name sat beside Ruchbah's ring as if it were Ruchbah's. So, brightest first:
   eight places round the star (right, left, above, below, then the diagonals), then
   sixteen ways out at four distances further, with a short line back to the star. A name may cover no other
   name, line or ring. Next to its star it must also be nearer its own star than any
   other; further out its line says whose it is, and no other star may be close to it.
   A name with no place at all is left out (the caption still lists it). */
const PLACE_DIRECTIONS = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 1], [-1, -1], [-1, 1]];
// Further out, every 22.5 degrees (a crowded patch needs the in-between ways out too).
const FAR_DIRECTIONS = Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)])
    .map(([c, s]) => [Math.abs(c) < 1e-9 ? 0 : c, Math.abs(s) < 1e-9 ? 0 : s]);
const boxGap = ([x0, y0, x1, y1], px, py) => Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(y0 - py, 0, py - y1));
const boxesMeet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
function lineMeetsBox([ax, ay, bx, by], box) {
    for (let t = 0; t <= 1; t += 0.05) if (boxGap(box, ax + (bx - ax) * t, ay + (by - ay) * t) === 0) return true;
    return false;
}
/** items: {x, y, w} (the star, its name's width), brightest first. Returns, for each, the
    name's left-middle point {x, y}, its box, and a line [x1, y1, x2, y2] or null; or null. */
export function placeLabels(items, { size, ring, width, height }) {
    const gap = ring + size * 0.3;
    const reaches = [gap, gap + size * 1.2, gap + size * 2.4, gap + size * 3.6, gap + size * 5];
    const boxes = [], lines = [];
    return items.map((it, i) => {
        for (const [level, d] of reaches.entries()) {
            for (const [ux, uy] of level ? FAR_DIRECTIONS : PLACE_DIRECTIONS) {
                const k = level === 0 && ux && uy ? 0.75 : 1;
                const ax = it.x + d * ux * k;
                const ay = it.y + d * uy * k;
                const x = ux > 0.3 ? ax : ux < -0.3 ? ax - it.w : ax - it.w / 2;
                const y = uy > 0.3 ? ay + size / 2 : uy < -0.3 ? ay - size / 2 : ay;
                const box = [x - 2, y - size / 2 - 2, x + it.w + 2, y + size / 2 + 2];
                if (box[0] < 0 || box[1] < 0 || box[2] > width || box[3] > height) continue;
                if (boxes.some((b) => boxesMeet(b, box)) || lines.some((l) => lineMeetsBox(l, box))) continue;
                const own = boxGap(box, it.x, it.y);
                const clash = items.some((o, j) => j !== i && (boxGap(box, o.x, o.y) < ring + 2
                    || (level === 0 ? boxGap(box, o.x, o.y) <= own : boxGap(box, o.x, o.y) < gap)));
                if (clash) continue;
                let line = null;
                if (level > 0) {
                    // From the edge of the star's ring to the nearest edge of its name.
                    const nx = Math.max(box[0], Math.min(it.x, box[2])), ny = Math.max(box[1], Math.min(it.y, box[3]));
                    const len = Math.hypot(nx - it.x, ny - it.y);
                    line = [it.x + (nx - it.x) * (ring + 1) / len, it.y + (ny - it.y) * (ring + 1) / len, nx, ny];
                    if (boxes.some((b) => lineMeetsBox(line, b))) continue;
                    if (items.some((o, j) => j !== i && boxGap([Math.min(line[0], line[2]), Math.min(line[1], line[3]), Math.max(line[0], line[2]), Math.max(line[1], line[3])], o.x, o.y) < ring && lineMeetsBox(line, [o.x - ring, o.y - ring, o.x + ring, o.y + ring]))) continue;
                    lines.push(line);
                }
                boxes.push(box);
                return { x, y, box, line };
            }
        }
        return null;
    });
}
