// ---------------------------------------------------------------------------
// Scenery - the paint box. Everything natural in the scene (sky, fog, rock, leaves, water)
// is made here out of noise and brush strokes; no image files are loaded.
//
// Most functions take a "painter": the two canvases of one layer, already set up so that
// drawing uses the scene's own coordinates (see createPainter).
//   painter.ctx    the picture itself
//   painter.glow   its lights, kept apart so they can flicker and be added on top
// Colours are [red, green, blue] arrays, so they can be mixed.
// ---------------------------------------------------------------------------

// ===== NUMBERS =====
export const lerp = (from, to, share) => from + (to - from) * share;
export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const smoothstep = (from, to, value) => {
    const share = clamp((value - from) / (to - from));
    return share * share * (3 - 2 * share);
};
export const mix = (a, b, share) => [
    lerp(a[0], b[0], share), lerp(a[1], b[1], share), lerp(a[2], b[2], share)
];
export const css = (color, alpha = 1) =>
    `rgba(${Math.round(color[0])}, ${Math.round(color[1])}, ${Math.round(color[2])}, ${alpha})`;

// Random numbers that come out the same on every visit, so the scene always looks alike.
export function createRandom(seed) {
    let state = seed >>> 0;
    const next = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.range = (min, max) => min + next() * (max - min);
    next.pick = list => list[Math.floor(next() * list.length)];
    return next;
}

// ===== NOISE =====
const LATTICE = new Float32Array(65536);
{
    const random = createRandom(2027);
    for (let i = 0; i < LATTICE.length; i++) LATTICE[i] = random();
}

// Smooth random hills between 0 and 1. With a period, the pattern repeats sideways after
// that many units, which lets the fog scroll forever without a seam.
export function noise(x, y, period = 0) {
    let column = Math.floor(x);
    const row = Math.floor(y);
    const fx = x - column;
    const fy = y - row;
    let nextColumn = column + 1;
    if (period) {
        column = ((column % period) + period) % period;
        nextColumn = (column + 1) % period;
    }
    const top = (row & 255) << 8;
    const bottom = ((row + 1) & 255) << 8;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = LATTICE[top | (column & 255)];
    const b = LATTICE[top | (nextColumn & 255)];
    const c = LATTICE[bottom | (column & 255)];
    const d = LATTICE[bottom | (nextColumn & 255)];
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

// Noise on top of finer noise: the shape of clouds.
export function cloudNoise(x, y, octaves = 5, period = 0) {
    let sum = 0;
    let strength = 0.5;
    let total = 0;
    for (let i = 0; i < octaves; i++) {
        sum += noise(x, y, period) * strength;
        total += strength;
        strength *= 0.5;
        x = x * 2;
        y = y * 2 + 17.3;
        period *= 2;
    }
    return sum / total;
}

// The same, folded so it has sharp crests: the shape of rock.
export function rockNoise(x, y, octaves = 4) {
    let sum = 0;
    let strength = 0.5;
    let total = 0;
    for (let i = 0; i < octaves; i++) {
        sum += (1 - Math.abs(noise(x, y) * 2 - 1)) * strength;
        total += strength;
        strength *= 0.52;
        x = x * 2.07 + 5.1;
        y = y * 2.07 + 11.7;
    }
    return sum / total;
}

// Flat faces of random brightness with cracks between them: chiselled stone. Writes its
// brightness (0-1) and the distance to the nearest crack into out.
function getFacet(x, y, out) {
    const column = Math.floor(x);
    const row = Math.floor(y);
    let nearest = 9;
    let second = 9;
    for (let j = row - 1; j <= row + 1; j++) {
        for (let i = column - 1; i <= column + 1; i++) {
            const at = ((j & 255) << 8) | (i & 255);
            const dx = i + LATTICE[at] - x;
            const dy = j + LATTICE[(at + 7919) & 65535] - y;
            const distance = dx * dx + dy * dy;
            if (distance < nearest) {
                second = nearest;
                nearest = distance;
                out[0] = LATTICE[(at + 30011) & 65535];
            } else if (distance < second) second = distance;
        }
    }
    out[1] = Math.sqrt(second) - Math.sqrt(nearest);
}

// ===== CANVASES =====
export function createCanvas(width, height) {
    const [w, h] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
    if (typeof document === "undefined") return new OffscreenCanvas(w, h);      // in a worker
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas;
}

const GLOW_SCALE = 0.5;     // lights are soft, so half the resolution is plenty

// box is the whole layer. To paint just a part of it, larger, give a crop and its own cropScale:
// everything is still painted in the same order with the same random numbers, so it matches.
// cache keeps the slow parts between two crops of the same layer.
export function createPainter({ x, y, width, height }, scale, seed, { crop = { x, y, width, height }, cropScale = scale, cache = [] } = {}) {
    const setUp = share => {
        const size = cropScale * share;
        const ctx = createCanvas(crop.width * size, crop.height * size).getContext("2d");
        ctx.setTransform(size, 0, 0, size, -crop.x * size, -crop.y * size);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        return ctx;
    };
    const painter = {
        ctx: setUp(1), glow: setUp(GLOW_SCALE), scale: cropScale, baseScale: scale, x, y, width, height,
        crop, isCloseUp: cropScale > scale * 1.2,
        random: createRandom(seed), cache, rocks: 0
    };
    painter.glow.globalCompositeOperation = "lighter";
    return painter;
}

// Fills a canvas one pixel at a time. getPixel(x, y, out) writes red, green, blue (0-255)
// and alpha (0-1) into out.
export function createTexture(width, height, getPixel) {
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(canvas.width, canvas.height);
    const out = [0, 0, 0, 1];
    let i = 0;
    for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
            out[3] = 1;
            getPixel(x, y, out);
            image.data[i++] = out[0];
            image.data[i++] = out[1];
            image.data[i++] = out[2];
            image.data[i++] = out[3] * 255;
        }
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
}

export function fillShape(ctx, points, fill) {
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
}

export function strokeLine(ctx, points, stroke, width) {
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
}

// Something solid in front of the lights painted so far: hides them, except for a faint shine.
export function coverLights({ glow }, points) {
    glow.save();
    glow.globalCompositeOperation = "destination-out";
    fillShape(glow, points, "rgba(0, 0, 0, 0.9)");
    glow.restore();
}

// The same for a line, such as the ridge or the edge of a roof.
export function coverLightsAlong({ glow }, points, width) {
    glow.save();
    glow.globalCompositeOperation = "destination-out";
    strokeLine(glow, points, "rgba(0, 0, 0, 0.9)", width);
    glow.restore();
}

// A soft round light. Goes on the glow canvas unless another one is given.
export function paintLight(painter, x, y, radius, color, alpha, ctx = painter.glow) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, css(color, alpha));
    light.addColorStop(0.35, css(color, alpha * 0.42));
    light.addColorStop(1, css(color, 0));
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// Air between the visitor and what has been painted so far: tints it, from top to bottom.
export function paintHaze(painter, color, stops) {
    const { ctx, x, y, width, height } = painter;
    const haze = ctx.createLinearGradient(0, stops[0][0], 0, stops[stops.length - 1][0]);
    const top = stops[0][0];
    const span = stops[stops.length - 1][0] - top;
    stops.forEach(([at, alpha]) => haze.addColorStop((at - top) / span, css(color, alpha)));
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = haze;
    ctx.fillRect(x, y, width, height);
    ctx.restore();
}

// ===== SKY =====
const SKY_COLORS = [                // [height on the canvas (0 = top), colour]
    [0, [28, 38, 88]], [0.16, [36, 58, 128]], [0.36, [54, 90, 174]],
    [0.47, [78, 120, 198]], [0.58, [62, 94, 166]], [0.78, [46, 64, 122]], [1, [32, 42, 84]]
];

function getSkyColor(share) {
    const next = SKY_COLORS.findIndex(([at]) => at >= share);
    if (next <= 0) return SKY_COLORS[next === 0 ? 0 : SKY_COLORS.length - 1][1];
    const [from, a] = SKY_COLORS[next - 1];
    const [to, b] = SKY_COLORS[next];
    return mix(a, b, (share - from) / (to - from));
}

// Night sky with clouds that catch the light on the side facing the moon.
export function paintSky(box, scale, moon) {
    const width = Math.round(box.width * scale);
    const height = Math.round(box.height * scale);
    const getDensity = (x, y) => {
        const warp = cloudNoise(x * 0.0021 + 3, y * 0.004 + 8, 3) - 0.5;
        return cloudNoise(x * 0.0034 + warp * 1.5, y * 0.0072 + warp * 1.1, 6);
    };
    return createTexture(width, height, (px, py, out) => {
        const x = box.x + px / scale;
        const y = box.y + py / scale;
        const dx = moon.x - x;
        const dy = moon.y - y;
        const distance = Math.hypot(dx, dy * 1.15) || 1;
        const glow = Math.exp(-distance / 130);
        const wideGlow = Math.exp(-distance / 430);
        const base = getSkyColor(clamp(y / 1080));

        // The clouds open up around the moon and close in towards the edges.
        const density = getDensity(x, y);
        const opening = 0.13 * Math.exp(-distance / 330);
        const cover = smoothstep(0.39 + opening, 0.6 + opening, density) * (1 - smoothstep(520, 760, y) * 0.75);
        const towardsMoon = getDensity(x + dx / distance * 26, y + dy / distance * 26);
        const rim = clamp((density - towardsMoon) * 7 + 0.1) * (0.34 + wideGlow * 1.3);

        const violet = clamp((x - 900) / 1300);
        const dark = [38 + violet * 10, 46 - violet * 4, 98];
        const lit = [126 + glow * 90, 168 + glow * 70, 240];
        // A warm bank of cloud low on the left, as if a town was lit up behind it.
        const warm = Math.exp(-(((x - 235) / 210) ** 2) - (((y - 300) / 95) ** 2)) * (0.35 + density * 0.7);

        for (let i = 0; i < 3; i++) {
            const open = base[i] + wideGlow * [4, 40, 62][i] + glow * [40, 76, 66][i];
            const cloud = lerp(dark[i], lit[i], clamp(rim)) + glow * 34;
            out[i] = lerp(open, cloud, cover * 0.86) + warm * [104, 86, 26][i];
        }
    });
}

// ===== FOG =====
// A strip of cloud that repeats sideways and fades out at its top and bottom.
export function createFog({ color, light, cover = 0.42, seed = 0, width = 768, height = 256 }) {
    const PERIOD = 5;
    const getDensity = (u, v) => {
        const warp = cloudNoise(u, v + seed + 40, 3, PERIOD) - 0.5;
        return cloudNoise(u + warp * 0.9, v * 1.15 + seed + warp * 0.8, 6, PERIOD);
    };
    return createTexture(width, height, (x, y, out) => {
        const u = x / width * PERIOD;
        const v = y / height * 2.4;
        const density = getDensity(u, v);
        const edge = Math.sin(Math.PI * y / height);
        const above = getDensity(u - 0.05, v - 0.1);
        const shade = clamp((density - above) * 3.4 + 0.42);
        for (let i = 0; i < 3; i++) out[i] = lerp(color[i], light[i], shade);
        out[3] = smoothstep(cover, cover + 0.4, density) * edge ** 1.15;
    });
}

// Beams of moonlight: brighter and darker wedges around a centre, fading outwards.
export function createRays(size, color, seed) {
    return createTexture(size, size, (x, y, out) => {
        const dx = x - size / 2;
        const dy = y - size / 2;
        const distance = Math.hypot(dx, dy) / (size / 2);
        const angle = (Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1;
        const beam = smoothstep(0.46, 0.86, cloudNoise(angle * 32, seed, 3, 32));
        out[0] = color[0];
        out[1] = color[1];
        out[2] = color[2];
        out[3] = beam * smoothstep(0.02, 0.2, distance) * (1 - smoothstep(0.25, 1, distance)) * 0.75;
    });
}

// Falling water: a soft veil with brighter bands in it. It repeats from top to bottom, so it can
// flow forever; the pattern is there twice, which lets any part of it be cut out in one piece.
export function createWaterfall() {
    const width = 96;
    const height = 256;
    const PERIOD = 4;
    return createTexture(width, height * 2, (x, y, out) => {
        const along = (y % height) / height * PERIOD;
        const veil = cloudNoise(along * 2, x * 0.055 + 9, 4, PERIOD * 2);
        const thread = cloudNoise(along, x * 0.17, 3, PERIOD);
        const edge = Math.min(1, Math.sin(Math.PI * (x + 0.5) / width) * 1.5);
        const foam = smoothstep(0.36, 0.8, thread);
        out[0] = lerp(92, 206, foam);
        out[1] = lerp(116, 222, foam);
        out[2] = lerp(184, 252, foam);
        out[3] = clamp(0.3 + smoothstep(0.2, 0.7, veil) * 0.35 + foam * 0.5) * smoothstep(0.08, 0.8, edge * (0.45 + veil * 0.8));
    });
}

// A puff of spray, for where the water lands.
export function createSpray() {
    const SIZE = 128;
    return createTexture(SIZE, SIZE, (x, y, out) => {
        const distance = Math.hypot(x - SIZE / 2, y - SIZE / 2) / (SIZE / 2);
        const density = cloudNoise(x * 0.045, y * 0.045 + 60, 4);
        out[0] = 150;
        out[1] = 172;
        out[2] = 226;
        out[3] = clamp(1 - distance) ** 1.3 * smoothstep(0.2, 0.7, density);
    });
}

// A single billowing cloud, bright where the moon (upper left) reaches it.
export function createCloud() {
    const WIDTH = 256;
    const HEIGHT = 160;
    const getDensity = (x, y) => {
        const warp = cloudNoise(x * 0.018 + 4, y * 0.024 + 31, 3) - 0.5;
        const reach = Math.hypot((x - WIDTH / 2) / (WIDTH / 2), (y - HEIGHT * 0.56) / (HEIGHT * 0.5));
        return cloudNoise(x * 0.026 + warp * 1.6, y * 0.034 + 80 + warp * 1.3, 5) + 0.34 - reach * 0.62;
    };
    return createTexture(WIDTH, HEIGHT, (x, y, out) => {
        const density = getDensity(x, y);
        const light = clamp((density - getDensity(x - 7, y - 9)) * 3.2 + 0.5);
        out[0] = lerp(84, 186, light);
        out[1] = lerp(108, 208, light);
        out[2] = lerp(178, 248, light);
        const rim = Math.min(x, y, WIDTH - 1 - x, HEIGHT - 1 - y);
        out[3] = smoothstep(0.34, 0.66, density) * smoothstep(0, 14, rim);
    });
}

// ===== ROCK =====
// Breaks the straight lines of an outline up into crags: short straight edges of uneven length.
function roughen(outline, amount, seed) {
    const random = createRandom(Math.round(seed * 1013));
    const points = [];
    outline.forEach(([x0, y0], i) => {
        const [x1, y1] = outline[(i + 1) % outline.length];
        const length = Math.hypot(x1 - x0, y1 - y0) || 1;
        for (let along = 0; along < length; along += random.range(0.35, 1.5) * amount) {
            const push = along ? random.range(-0.32, 0.42) * amount : 0;
            const share = along / length;
            points.push([
                lerp(x0, x1, share) + (y1 - y0) / length * push,
                lerp(y0, y1, share) - (x1 - x0) / length * push
            ]);
        }
    });
    return points;
}

function blur(values, width, height, radius) {
    const pass = (source, count, length, step, stride) => {
        const result = new Float32Array(source.length);
        for (let line = 0; line < count; line++) {
            const start = line * stride;
            let sum = 0;
            for (let i = -radius; i <= radius; i++) sum += source[start + clamp(i, 0, length - 1) * step];
            for (let i = 0; i < length; i++) {
                result[start + i * step] = sum / (radius * 2 + 1);
                sum += source[start + Math.min(length - 1, i + radius + 1) * step]
                    - source[start + Math.max(0, i - radius) * step];
            }
        }
        return result;
    };
    let result = values;
    for (let i = 0; i < 2; i++) {
        result = pass(result, height, width, 1, width);
        result = pass(result, width, height, width, 1);
    }
    return result;
}

const LEFT_LIGHT = [-0.8, -0.6];

// Works out the colour of a crag at any spot. domeAt gives how deep inside the outline a spot is,
// reliefAt the bumps of the stone; reach is how wide the edges lean, step the distance the slopes
// are measured over.
function createRockShader({
    seed = 1, light = LEFT_LIGHT, grain = 0.017, tall = 0.5, contrast = 1, shadow, middle, lit, moss = [40, 58, 54],
    mossAmount = 0.5, fade = null, fadeRise = [0, 0], fadeRight = null
}, { domeAt, reliefAt, reach, step }) {
    const facet = [0, 0];
    const litMoss = [moss[0] * 1.9, moss[1] * 1.9, moss[2] * 1.6];
    return (x, y, out, extraShade = 0) => {
        // Which way the surface leans, from how the mask thins out towards the edges.
        const leanX = (domeAt(x - 2 * step, y) - domeAt(x + 2 * step, y)) * -reach * 0.42;
        const leanY = (domeAt(x, y - 2 * step) - domeAt(x, y + 2 * step)) * -reach * 0.42;
        const facing = -(leanX * light[0] + leanY * light[1]);
        const relief = reliefAt(x, y);
        const bump = relief - reliefAt(x + Math.sign(light[0]) * 2 * step, y - step);
        const crack = smoothstep(0.5, 0.3, relief);
        const jag = (relief - 0.5) * 1.1;
        getFacet(x * grain * 1.7 + jag + seed * 5, y * grain * 1.7 * tall + jag + x * grain * 0.35, facet);
        const chisel = (facet[0] - 0.5) * 0.5 - smoothstep(0.09, 0, facet[1]) * 0.16;
        const shade = clamp(0.4 + facing * 0.8 * contrast + chisel * contrast + bump * 2.6 * contrast - crack * 0.24 + extraShade);

        let color = shade < 0.5 ? mix(shadow, middle, shade * 2) : mix(middle, lit, shade * 2 - 1);
        const growth = smoothstep(0.62 - mossAmount * 0.34, 0.8 - mossAmount * 0.3,
            cloudNoise(x * 0.013 + seed * 2, y * 0.017, 4) + clamp(leanY) * 0.4 - facing * 0.1);
        color = mix(color, mix(moss, litMoss, shade), growth * 0.8);
        out[0] = color[0];
        out[1] = color[1];
        out[2] = color[2];
        out[3] = 1;
        if (fade) {
            const wobble = (cloudNoise(x * 0.012, y * 0.02 + seed, 4) - 0.5) * 60;
            const rise = Math.max(0, x - fadeRise[0]) * fadeRise[1];
            out[3] *= 1 - smoothstep(fade[0], fade[1], y + wobble + rise);
        }
        if (fadeRight) {
            const wobble = (cloudNoise(x * 0.02 + seed, y * 0.014, 4) - 0.5) * 70;
            out[3] *= 1 - smoothstep(fadeRight[0], fadeRight[1], x + wobble);
        }
    };
}

function getRelief(x, y, { seed = 1, grain = 0.017, tall = 0.5 }) {
    const bend = (noise(x * 0.012 + seed, y * 0.012) - 0.5) * 0.9;
    return rockNoise(x * grain + bend + seed * 3.7, y * grain * tall + bend * 0.5, 5);
}

// The picture of a crag, without its brush strokes. The slow part: it works out every pixel.
function createRock(painter, options) {
    const { outline, rough = 14, seed = 1, volume = 36 } = options;
    const RESOLUTION = Math.min(0.62, painter.baseScale * 0.6);
    const points = roughen(outline, rough, seed);
    const left = Math.max(painter.x, Math.min(...points.map(([x]) => x)) - 4);
    const top = Math.max(painter.y, Math.min(...points.map(([, y]) => y)) - 4);
    const right = Math.min(painter.x + painter.width, Math.max(...points.map(([x]) => x)) + 4);
    const bottom = Math.min(painter.y + painter.height, Math.max(...points.map(([, y]) => y)) + 4);
    const width = Math.ceil((right - left) * RESOLUTION);
    const height = Math.ceil((bottom - top) * RESOLUTION);
    if (width < 2 || height < 2) return null;

    const maskCtx = createCanvas(width, height).getContext("2d", { willReadFrequently: true });
    maskCtx.setTransform(RESOLUTION, 0, 0, RESOLUTION, -left * RESOLUTION, -top * RESOLUTION);
    fillShape(maskCtx, points, "#fff");
    const maskData = maskCtx.getImageData(0, 0, width, height).data;
    const mask = new Float32Array(width * height);
    const relief = new Float32Array(width * height);
    for (let i = 0; i < mask.length; i++) {
        mask[i] = maskData[i * 4 + 3] / 255;
        if (mask[i]) relief[i] = getRelief(left + (i % width) / RESOLUTION, top + Math.floor(i / width) / RESOLUTION, options);
    }
    const reach = Math.max(2, Math.round(volume * RESOLUTION));
    const dome = blur(mask, width, height, reach);
    const read = values => (x, y) => values[
        clamp(Math.round((y - top) * RESOLUTION), 0, height - 1) * width + clamp(Math.round((x - left) * RESOLUTION), 0, width - 1)];
    const shadeAt = createRockShader(options, { domeAt: read(dome), reliefAt: read(relief), reach, step: 1 / RESOLUTION });
    const texture = createTexture(width, height, (px, py, out) => {
        const inside = mask[py * width + px];
        if (!inside) { out[3] = 0; return; }
        shadeAt(left + px / RESOLUTION, top + py / RESOLUTION, out);
        out[3] *= inside;
    });

    // Read the finished colours back from a copy, so the layer itself stays fast to draw.
    const copy = createCanvas(width, height).getContext("2d", { willReadFrequently: true });
    copy.drawImage(texture, 0, 0);
    const { data } = copy.getImageData(0, 0, width, height);
    return { texture, data, dome, points, reach, left, top, width, height, scale: RESOLUTION };
}

// The same picture for one part of the crag, with finer stone: for a closer look.
const ROCK_DETAIL_MAX = 1.9;            // pixels per unit; the brush strokes on top are sharper still
function createRockDetail({ crop, scale }, options, rock) {
    const left = Math.max(crop.x, rock.left);
    const top = Math.max(crop.y, rock.top);
    const right = Math.min(crop.x + crop.width, rock.left + rock.width / rock.scale);
    const bottom = Math.min(crop.y + crop.height, rock.top + rock.height / rock.scale);
    if (right - left < 1 || bottom - top < 1) return null;

    // In between the pixels of the coarse picture, blend them.
    const domeAt = (x, y) => {
        const px = clamp((x - rock.left) * rock.scale, 0, rock.width - 1.001);
        const py = clamp((y - rock.top) * rock.scale, 0, rock.height - 1.001);
        const [column, row] = [Math.floor(px), Math.floor(py)];
        const i = row * rock.width + column;
        return lerp(lerp(rock.dome[i], rock.dome[i + 1], px - column),
            lerp(rock.dome[i + rock.width], rock.dome[i + rock.width + 1], px - column), py - row);
    };
    const reliefAt = (x, y) => getRelief(x, y, options);
    const shadeAt = createRockShader(options, { domeAt, reliefAt, reach: rock.reach, step: 1 / rock.scale });
    const detail = Math.min(ROCK_DETAIL_MAX, scale);
    const texture = createTexture((right - left) * detail, (bottom - top) * detail, (px, py, out) => {
        const x = left + (px + 0.5) / detail;
        const y = top + (py + 0.5) / detail;
        if (domeAt(x, y) < 0.02) { out[3] = 0; return; }
        const roughness = (noise(x * 0.42 + 7, y * 0.24) - 0.5) * 0.16 + (noise(x * 1.1, y * 0.6 + 3) - 0.5) * 0.1;
        shadeAt(x, y, out, roughness);
    });
    return { texture, left, top, width: right - left, height: bottom - top };
}

// A crag, lit from one side. The outline gives it volume, rock noise gives it cracks, and a
// layer of brush strokes in its own colours makes it look painted. It can fade away downwards
// (fade: [from, to]) or to the right (fadeRight), into the mist or into the rock behind it.
// fadeRise: [x, slope] lets the mist climb higher from x on.
export function paintRock(painter, options) {
    const { ctx, random, cache } = painter;
    const rock = cache[painter.rocks] ??= createRock(painter, options) ?? "empty";
    painter.rocks++;
    if (rock === "empty") return;
    const { light = LEFT_LIGHT, strokes = 1 } = options;
    const { texture, data, dome, left, top, width, height, scale: RESOLUTION } = rock;
    ctx.save();
    ctx.imageSmoothingQuality = "high";
    if (painter.isCloseUp) {
        const detail = createRockDetail(painter, options, rock);
        if (detail) {
            ctx.save();
            ctx.beginPath();
            rock.points.forEach(([x, y]) => ctx.lineTo(x, y));
            ctx.clip();
            ctx.drawImage(detail.texture, detail.left, detail.top, detail.width, detail.height);
            ctx.restore();
        }
    } else ctx.drawImage(texture, left, top, width / RESOLUTION, height / RESOLUTION);
    painter.glow.globalCompositeOperation = "destination-out";
    painter.glow.drawImage(texture, left, top, width / RESOLUTION, height / RESOLUTION);
    painter.glow.globalCompositeOperation = "lighter";

    const count = Math.round(width * height / 34 * strokes);
    for (let n = 0; n < count; n++) {
        const px = Math.floor(random() * width);
        const py = Math.floor(random() * height);
        const i = (py * width + px) * 4;
        const alpha = data[i + 3] / 255;
        if (alpha < 0.25 || dome[py * width + px] < 0.3) continue;
        const x = left + px / RESOLUTION;
        const y = top + py / RESOLUTION;
        const brightness = random.range(0.82, 1.24);
        const length = random.range(3, 13);
        const lean = random.range(-0.45, 0.35) + light[0] * 0.25;
        strokeLine(ctx, [[x, y], [x + lean * length, y + length]],
            css([data[i] * brightness, data[i + 1] * brightness, data[i + 2] * brightness], alpha * (painter.isCloseUp ? 0.34 : 0.5)),
            random.range(1, 3.6));
    }
    ctx.restore();
}

// Flat ground seen from above: grass with patches of worn paving, painted in flat dabs. With
// paving at 1 it is stone all over. slabs: { size, tilt } adds the joints between paving slabs;
// tilt is how far they drop per unit to the right.
export function paintGround(painter, points, { top = [92, 106, 132], bottom = [44, 62, 64], paving = 0.5, slabs = null } = {}) {
    const { ctx, random, scale } = painter;
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const [left, right, high, low] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const wash = ctx.createLinearGradient(0, high, 0, low);
    wash.addColorStop(0, css(top));
    wash.addColorStop(0.5, css(mix(top, mix(bottom, [70, 96, 78], 0.5), 0.6)));
    wash.addColorStop(1, css(bottom));
    ctx.save();
    ctx.shadowColor = css(mix(top, bottom, 0.6));
    ctx.shadowBlur = 8 * scale;
    fillShape(ctx, points, wash);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.clip();
    const count = (right - left) * (low - high) / 55;
    for (let i = 0; i < count; i++) {
        const x = random.range(left, right);
        const y = random.range(high, low);
        const isStone = paving >= 1 || (noise(x * 0.018, y * 0.05) > 1 - paving && y < lerp(high, low, 0.6));
        ctx.fillStyle = css(mix(isStone ? [122, 136, 172] : [58, 82, 66], isStone ? [82, 94, 128] : [96, 116, 84], random()), 0.4);
        ctx.beginPath();
        ctx.ellipse(x, y, random.range(3, 13), random.range(0.8, 2.4), 0, 0, Math.PI * 2);
        ctx.fill();
    }
    if (slabs) {
        const { size, tilt } = slabs;
        const flat = size * 0.42;           // seen from low down, so they look much shorter than wide
        const lines = [];
        for (let y = high - (right - left) * tilt; y < low + flat; y += flat) lines.push([[left, y], [right, y + (right - left) * tilt]]);
        for (let x = left - (low - high); x < right + (low - high); x += size) lines.push([[x + (low - high) * 0.5, high], [x - (low - high) * 0.5, low]]);
        lines.forEach(line => strokeLine(ctx, line, "rgba(38, 44, 84, 0.42)", 0.8));
        lines.forEach(line => strokeLine(ctx, line.map(([x, y]) => [x + 0.5, y + 0.8]), "rgba(186, 198, 240, 0.16)", 0.6));
    }
    ctx.restore();
}

// ===== PLANTS =====
// A smooth curve through a list of points. Works for any number of values per point.
function smoothPath(points) {
    const STEPS = 7;
    const at = i => points[clamp(i, 0, points.length - 1)];
    const line = [];
    for (let i = 0; i < points.length - 1; i++) {
        const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        for (let step = 0; step < STEPS; step++) {
            const t = step / STEPS;
            line.push(p1.map((_, axis) => 0.5 * (2 * p1[axis] + (p2[axis] - p0[axis]) * t
                + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t
                + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t ** 3)));
        }
    }
    line.push(at(points.length - 1));
    return line;
}

// A trunk or branch through a list of points. It bends smoothly and gets thinner towards its end.
export function paintBranch(painter, points, thick, thin, { bark = [24, 26, 42], shine = [112, 124, 164], side = -1 } = {}) {
    const { ctx } = painter;
    const line = smoothPath(points);
    const edge = (dir, share = 1) => line.map(([x, y], i) => {
        const [ax, ay] = line[Math.max(0, i - 1)];
        const [bx, by] = line[Math.min(line.length - 1, i + 1)];
        const length = Math.hypot(bx - ax, by - ay) || 1;
        const half = lerp(thick, thin, (i / (line.length - 1)) ** 0.8) / 2 * dir * share;
        return [x + (by - ay) / length * half, y - (bx - ax) / length * half];
    });
    fillShape(ctx, [...edge(1), ...edge(-1).reverse()], css(bark));
    // Light along one side, with the grain of the bark showing as a thinner line.
    fillShape(ctx, [...edge(side, 0.92), ...edge(side, 0.3).reverse()], css(mix(bark, shine, 0.6)));
    strokeLine(ctx, edge(side, -0.25), css(mix(bark, shine, 0.25)), Math.max(0.5, thin * 0.3));
}

// A flat cushion of pine needles: moonlit on top, dark and nearly straight underneath.
export function paintNeedles(painter, { x, y, width, height, dark, middle, light }) {
    const { ctx, random } = painter;
    const count = Math.round(width * height * 0.42);
    for (let i = 0; i < count; i++) {
        const across = random.range(-1, 1);
        const dome = Math.sqrt(1 - across * across) * (0.72 + 0.28 * noise(across * 3 + x, y * 0.1));
        const up = random.range(-0.22, 1) * dome;
        const shade = clamp(up * 0.85 - across * 0.12 + random.range(-0.22, 0.22));
        ctx.strokeStyle = css(shade < 0.5 ? mix(dark, middle, shade * 2) : mix(middle, light, shade * 2 - 1), 0.9);
        ctx.lineWidth = random.range(0.8, 1.7);
        const px = x + across * width / 2;
        const py = y - up * height;
        const lean = across * 3 + random.range(-2.4, 2.4);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + lean, py - random.range(1.5, 4.5));
        ctx.stroke();
    }
}

// A mass of leaves: dark clumps first, then lighter dabs on the side facing the moon and,
// if there is a lamp nearby, warm ones on the side facing that.
export function paintLeaves(painter, {
    x, y, width, height, clumps = 20, leaf = 3, dark, middle, light, warm = null, lamp = null, moon = [-0.5, -0.8],
    ground = 0
}) {
    const { ctx, random } = painter;
    const dab = (dx, dy, size, color, alpha) => {
        ctx.fillStyle = css(color, alpha);
        ctx.beginPath();
        ctx.ellipse(dx, dy, size, size * random.range(0.45, 0.8), random.range(-0.9, 0.9), 0, Math.PI * 2);
        ctx.fill();
    };
    const spots = Array.from({ length: clumps }, () => {
        const angle = random() * Math.PI * 2;
        const distance = Math.sqrt(random()) * 0.84;
        return {
            x: x + Math.cos(angle) * distance * width / 2,
            y: y + Math.sin(angle) * distance * height / 2,
            radius: Math.min(width, height) * random.range(0.13, 0.25)
        };
    }).sort((a, b) => b.y - a.y);        // lower ones first, so the lit tops overlap them

    // Shade underneath, so the leaves sit on what is behind them instead of floating over it.
    spots.forEach(spot => {
        const shade = ctx.createRadialGradient(spot.x, spot.y + leaf, 0, spot.x, spot.y + leaf, spot.radius * 1.5);
        shade.addColorStop(0, css(dark, ground));
        shade.addColorStop(1, css(dark, 0));
        ctx.fillStyle = shade;
        ctx.fillRect(spot.x - spot.radius * 1.5, spot.y - spot.radius * 1.5, spot.radius * 3, spot.radius * 3.2);
    });

    spots.forEach(spot => {
        const count = Math.min(150, Math.max(10, Math.round((spot.radius / leaf) ** 2 * 1.7)));
        for (let i = 0; i < count; i++) {
            const angle = random() * Math.PI * 2;
            const distance = Math.sqrt(random()) * spot.radius * 1.12;
            const dx = Math.cos(angle) * distance;
            const dy = Math.sin(angle) * distance * 0.78;
            const facing = (dx * moon[0] + dy * moon[1]) / spot.radius;
            const height01 = i / count;             // later dabs lie on top and get more light
            const shade = clamp(facing * 0.75 + height01 * 0.55 + random.range(-0.2, 0.2));
            let color = shade < 0.5 ? mix(dark, middle, shade * 2) : mix(middle, light, shade * 2 - 1);
            if (warm && lamp) {
                const near = 1 - clamp(Math.hypot(spot.x + dx - lamp.x, spot.y + dy - lamp.y) / lamp.radius);
                if (random() < near * 1.3) color = mix(color, warm, clamp(near * 1.2) * random.range(0.5, 1));
            }
            dab(spot.x + dx, spot.y + dy, leaf * random.range(0.7, 1.5), color, 0.92);
        }
    });
}
